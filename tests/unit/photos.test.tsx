import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import PhotoPicker, { draggedFocus, hiddenBy } from '../../src/builder/content/PhotoPicker';
import { writeAt } from '../../src/builder/content/FieldEditor';
import { sectionProgress } from '../../src/builder/content/SectionForm';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { ContentStep } from '../../src/builder/pages/ContentStep';
import { PhotosStep, readyToReview } from '../../src/builder/pages/PhotosStep';
import {
  LONGEST_SIDE, MAX_BYTES, MAX_FILE_BYTES, PHOTO_MESSAGES, PhotoError, QUALITIES, isSmallPhoto, looksLikePhoto, photoOf, preparePhoto, type Encoder, type PreparedPhoto,
} from '../../src/builder/photos/process';
import { MAX_PHOTOS, draftPhotos, dropPhoto, keepPhoto, photo, photoCount, photoUrl, restorePhotos, roomFor, setMaxPhotos } from '../../src/builder/photos/store';
import { content, design, examples } from '../../src/builder/state';
import type { Content } from '../../src/site/spec/content';
import { previewDocument } from '../../src/shared/preview/context';
import { all, decode, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The photos of Task 3.5 as tests/e2e/photos.spec.ts finds them, and what that spec cannot show: each step of the
 * work the browser does with a photo, the five messages of the plan, the most photos one design may hold, what is
 * kept in the browser, and that a description a visitor types is text here and in the preview.
 * The browser's own work (reading a file, writing a WebP) stands behind an encoder, so it is doubled here.
 */

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const WEBP = [...'RIFF'.split('').map((c) => c.charCodeAt(0)), 0, 0, 0, 0, ...'WEBP'.split('').map((c) => c.charCodeAt(0))];
const HELLO = [...'hello'.split('').map((c) => c.charCodeAt(0))];
const fileOf = (type: string, head: number[]): Blob => new Blob([new Uint8Array(head)], { type });

/** The browser's work with a photo, written down: a photo of one size, which it reads or cannot read, written as files of a size that may depend on the quality and on what is written (a master, or a thumbnail of 320px). */
function doubleBrowser(given: { width: number; height: number; read?: boolean; webp?: boolean; size?: number | ((quality: number, width: number, height: number) => number) }) {
  const writes: { width: number; height: number; type: string; quality: number }[] = [];
  const reads: (ImageBitmapOptions | undefined)[] = [];
  const encoder: Encoder = {
    async decode(_file, options) {
      reads.push(options);
      if (given.read === false) throw new Error('The source image could not be decoded.');
      return { width: given.width, height: given.height, close: () => undefined } as ImageBitmap;
    },
    format: async () => (given.webp === false ? 'image/jpeg' : 'image/webp'),
    async encode(_source, width, height, type, quality) {
      writes.push({ width, height, type, quality });
      // A browser that cannot write WebP answers a file of another type, so it is not what was asked for.
      if (type === 'image/webp' && given.webp === false) return null;
      const bytes = typeof given.size === 'function' ? given.size(quality, width, height) : (given.size ?? 1000);
      return new Blob([new Uint8Array(bytes)], { type });
    },
  };
  return { encoder, writes, reads };
}

const prepared = (bytes = 10): PreparedPhoto => ({ blob: new Blob([new Uint8Array(bytes)], { type: 'image/webp' }), thumb: new Blob(['thumb'], { type: 'image/webp' }), width: 1600, height: 1200, bytes });

/** The wording with one field written, at `where` as it stands in the whole wording: "site.logo", "hero.photo", "gallery.photos.0". */
const patched = (current: Content, where: string, value: unknown): Content =>
  where.startsWith('site.') ? (writeAt(current, where, value) as Content) : { ...current, sections: writeAt(current.sections, where, value) as Content['sections'] };

const page = (): Markup => parse(render(<ContentStep />));

/** The wording with a gallery on the page, holding the photos named: a second repeatable section, before the contact. */
const galleryOf = (wording: Content, ids: string[]): Content => {
  design.value = { ...blankDesign(), sections: [...blankDesign().sections.slice(0, 4), { id: 'gallery', type: 'gallery', layout: 1 }, ...blankDesign().sections.slice(4)] };
  return { ...wording, sections: { ...wording.sections, gallery: { heading: 'Our work', photos: ids.map((photoId) => ({ photoId, alt: '' })) } } };
};

const kept: string[] = [];
const add = (size = 10): string => {
  const id = keepPhoto(prepared(size));
  kept.push(id);
  return id;
};

beforeEach(() => {
  design.value = blankDesign();
  content.value = ruleExamples(design.value);
  examples.value = content.value;
});

afterEach(() => {
  for (const id of kept.splice(0)) dropPhoto(id);
  setMaxPhotos(MAX_PHOTOS);
});

describe('the plan\'s five messages', () => {
  it('are the plan\'s words', () => {
    expect(PHOTO_MESSAGES).toEqual({
      notPhoto: 'That file is not a photo. Please choose a JPG, PNG or WebP.',
      cannotRead: "This photo's format can't be read here. Please export it as JPG and try again.",
      tooLarge: 'Please choose a photo under 12 MB.',
      small: 'This photo is small. It may look blurry on a wide screen.',
      tooMany: 'That is the most photos one website can hold. Remove one to add another.',
    });
  });
});

describe('preparePhoto', () => {
  it('shrinks a photo to its longest side, writes it once as WebP at 0.82, and makes a thumb of 320', async () => {
    const browser = doubleBrowser({ width: 4000, height: 3000 });
    const made = await preparePhoto(fileOf('image/jpeg', JPEG), browser.encoder);
    expect(browser.writes).toEqual([
      { width: 1600, height: 1200, type: 'image/webp', quality: 0.82 },
      { width: 320, height: 240, type: 'image/webp', quality: 0.82 },
    ]);
    expect(made.width).toBe(1600);
    expect(made.height).toBe(1200);
    expect(made.bytes).toBe(1000);
    expect(made.blob.type).toBe('image/webp');
    expect(made.thumb.type).toBe('image/webp');
    expect(LONGEST_SIDE).toBe(1600);
  });

  it('reads the file the right way up', async () => {
    const browser = doubleBrowser({ width: 800, height: 600 });
    await preparePhoto(fileOf('image/jpeg', JPEG), browser.encoder);
    expect(browser.reads).toEqual([{ imageOrientation: 'from-image' }]);
  });

  it('leaves a small photo its size, and never enlarges its thumb', async () => {
    const browser = doubleBrowser({ width: 300, height: 200 });
    const made = await preparePhoto(fileOf('image/png', PNG), browser.encoder);
    expect(browser.writes.map((one) => [one.width, one.height])).toEqual([[300, 200], [300, 200]]);
    expect(isSmallPhoto(made)).toBe(true);
  });

  it('drops the quality in steps while the file is over 400 KB, and stops at the first that fits', async () => {
    // The master alone is over its most at the first qualities; the thumbnail comes out small, so it is written once (Task 3.8).
    const browser = doubleBrowser({ width: 6000, height: 4000, size: (quality, width) => (width <= 320 ? 1000 : quality > 0.7 ? MAX_BYTES + 1 : MAX_BYTES) });
    const made = await preparePhoto(fileOf('image/jpeg', JPEG), browser.encoder);
    expect(browser.writes.map((one) => one.quality)).toEqual([0.82, 0.74, 0.66, 0.82]);
    expect(made.bytes).toBe(MAX_BYTES);
  });

  it('never goes below 0.6', async () => {
    const browser = doubleBrowser({ width: 6000, height: 4000, size: (_quality, width) => (width <= 320 ? 1000 : MAX_BYTES + 1) });
    const made = await preparePhoto(fileOf('image/jpeg', JPEG), browser.encoder);
    expect(browser.writes.map((one) => one.quality)).toEqual([0.82, 0.74, 0.66, 0.6, 0.82]);
    expect(QUALITIES).toEqual([0.82, 0.74, 0.66, 0.6]);
    expect(made.bytes).toBe(MAX_BYTES + 1);
  });

  it('writes JPEG when the browser cannot write WebP', async () => {
    const browser = doubleBrowser({ width: 4000, height: 3000, webp: false });
    const made = await preparePhoto(fileOf('image/jpeg', JPEG), browser.encoder);
    expect(browser.writes.every((one) => one.type === 'image/jpeg')).toBe(true);
    expect(made.blob.type).toBe('image/jpeg');
  });

  it('refuses a file that is not a photo, before anything is read', async () => {
    const browser = doubleBrowser({ width: 640, height: 480 });
    await expect(preparePhoto(fileOf('text/plain', HELLO), browser.encoder)).rejects.toThrow(new PhotoError(PHOTO_MESSAGES.notPhoto));
    expect(browser.reads).toHaveLength(0);
  });

  it('refuses a photo over 12 MB before anything is read', async () => {
    const browser = doubleBrowser({ width: 640, height: 480 });
    const big = new Blob([new Uint8Array(MAX_FILE_BYTES + 1)], { type: 'image/jpeg' });
    await expect(preparePhoto(big, browser.encoder)).rejects.toThrow(new PhotoError(PHOTO_MESSAGES.tooLarge));
    expect(browser.reads).toHaveLength(0);
    expect(MAX_FILE_BYTES).toBe(12 * 1024 * 1024);
  });

  it('says of a photo the browser cannot read that it cannot be read here', async () => {
    const browser = doubleBrowser({ width: 640, height: 480, read: false });
    await expect(preparePhoto(fileOf('image/heic', [...[0, 0, 0, 0x18], ...'ftypheic'.split('').map((c) => c.charCodeAt(0))]), browser.encoder)).rejects.toThrow(
      new PhotoError(PHOTO_MESSAGES.cannotRead),
    );
  });

  it('takes a small photo, and only says it is small', () => {
    expect(isSmallPhoto({ width: 300, height: 200 })).toBe(true);
    expect(isSmallPhoto({ width: 1600, height: 320 })).toBe(false);
    expect(isSmallPhoto({ width: 6000, height: 200 })).toBe(true);
  });
});

describe('whether a file is a photo at all', () => {
  it('by what the browser says of it, and by its first bytes when it says nothing', () => {
    expect(looksLikePhoto('image/png', new Uint8Array(PNG))).toBe(true);
    expect(looksLikePhoto('image/heic', new Uint8Array(12))).toBe(true);
    expect(looksLikePhoto('', new Uint8Array(JPEG))).toBe(true);
    expect(looksLikePhoto('', new Uint8Array(PNG))).toBe(true);
    expect(looksLikePhoto('', new Uint8Array(WEBP))).toBe(true);
    expect(looksLikePhoto('', new Uint8Array(HELLO))).toBe(false);
    expect(looksLikePhoto('text/plain', new Uint8Array(HELLO))).toBe(false);
    expect(looksLikePhoto('application/pdf', new Uint8Array(JPEG))).toBe(true);
  });
});

describe('a master the browser kept', () => {
  it('is given its thumb and its size, and is not written again', async () => {
    const browser = doubleBrowser({ width: 1600, height: 1200 });
    const master = new Blob(['kept'], { type: 'image/webp' });
    const made = await photoOf(master, browser.encoder);
    expect(made.blob).toBe(master);
    expect(made.thumb.size).toBe(1000);
    expect(made).toMatchObject({ width: 1600, height: 1200, bytes: 4 });
    expect(browser.writes.map((one) => [one.width, one.height])).toEqual([[320, 240]]);
  });
});

describe('the photos of one visit', () => {
  it('are kept under an id nobody can guess, and read from one address each time', () => {
    const id = add();
    expect(id).toMatch(/^[\w-]{36}$/);
    expect(add()).not.toBe(id);
    expect(photo(id)).toMatchObject({ width: 1600, height: 1200, bytes: 10 });
    const url = photoUrl(id)!;
    expect(url).toMatch(/^blob:/);
    expect(photoUrl(id)).toBe(url);
    dropPhoto(id);
    expect(photo(id)).toBeUndefined();
    expect(photoUrl(id)).toBeUndefined();
  });

  it('count every photo of the wording, wherever it stands', () => {
    expect(photoCount(content.value)).toBe(0);
    let wording = patched(content.value, 'site.logo', { photoId: 'a', alt: '' });
    wording = patched(wording, 'hero.photo', { photoId: 'b', alt: '' });
    expect(photoCount(wording)).toBe(2);
    expect(photoCount(galleryOf(wording, ['c', 'd']))).toBe(4);
  });

  it('make room for one more until the design holds the most', () => {
    setMaxPhotos(3);
    const withLogo = patched(content.value, 'site.logo', { photoId: 'logo', alt: '' });
    expect(roomFor(galleryOf(withLogo, ['a']))).toBe(true);
    expect(photoCount(galleryOf(withLogo, ['a', 'b']))).toBe(3);
    expect(roomFor(galleryOf(withLogo, ['a', 'b']))).toBe(false);
    setMaxPhotos(MAX_PHOTOS);
    expect(roomFor(galleryOf(withLogo, ['a', 'b']))).toBe(true);
    expect(MAX_PHOTOS).toBe(30);
  });

  it('keep in the draft the photos the wording uses, with their description and their point in frame, and no other', () => {
    const used = add();
    add();
    let wording = patched(content.value, 'hero.photo', { photoId: used, alt: 'A bright kitchen', focus: { x: 20, y: 80 } });
    const inDraft = draftPhotos(wording);
    expect(Object.keys(inDraft)).toEqual([used]);
    expect(inDraft[used]!.file.size).toBe(10);
    expect(inDraft[used]).toMatchObject({ alt: 'A bright kitchen', focus: { x: 20, y: 80 } });
    wording = patched(wording, 'hero.photo', undefined);
    expect(draftPhotos(wording)).toEqual({});
  });

  it('come back from a draft under the same ids', async () => {
    const browser = doubleBrowser({ width: 1600, height: 1200 });
    await restorePhotos({ 'kept-1': { file: new Blob(['master'], { type: 'image/webp' }), alt: 'Was typed', focus: { x: 10, y: 10 } } }, browser.encoder);
    expect(photo('kept-1')).toMatchObject({ width: 1600, height: 1200, bytes: 6 });
    expect(photoUrl('kept-1')).toMatch(/^blob:/);
    dropPhoto('kept-1');
  });
});

describe('the photo picker, as tests/e2e/photos.spec.ts finds it', () => {
  it('offers one way to add a photo under its own name, and asks for nothing else until there is one', () => {
    const root = parse(render(<PhotoPicker label="Photo" value={undefined} onChange={() => undefined} />));
    const [control] = labelled(root, 'Add a photo');
    expect(labelled(root, 'Add a photo')).toHaveLength(1);
    expect(control!.name).toBe('input');
    expect(control!.attrs.type).toBe('file');
    expect(control!.attrs.accept).toContain('image/');
    expect(labelled(root, 'Photo description')).toHaveLength(0);
    expect(roles(root, 'alert')).toHaveLength(0);
  });

  it('names the way to add a logo "Add a logo", so that one name finds one picker', () => {
    const root = parse(render(<PhotoPicker label="Logo" value={undefined} onChange={() => undefined} />));
    expect(labelled(root, 'Add a logo')).toHaveLength(1);
    expect(labelled(root, 'Add a photo')).toHaveLength(0);
  });

  it('shows the photo from the browser, asks for its description with what was typed, and offers to remove it', () => {
    const id = add();
    const root = parse(render(<PhotoPicker label="Photo" value={{ photoId: id, alt: 'A bright kitchen' }} onChange={() => undefined} />));
    const [description] = labelled(root, 'Photo description');
    expect(labelled(root, 'Photo description')).toHaveLength(1);
    expect(description!.name).toBe('input');
    expect(description!.attrs.value).toBe('A bright kitchen');
    expect(all(root, (one) => one.name === 'img')[0]!.attrs.src).toBe(photoUrl(id));
    expect(roles(root, 'button').map((one) => named(one))).toEqual(['Remove photo']);
    expect(labelled(root, 'Add a photo')).toHaveLength(1);
    expect(roles(root, 'alert')).toHaveLength(0);
  });

  it('gives the point in frame two sliders, which is the way to move it without dragging', () => {
    const id = add();
    const sliders = (value: { photoId: string; alt: string; focus?: { x: number; y: number } }): string[] => {
      const root = parse(render(<PhotoPicker label="Photo" value={value} onChange={() => undefined} />));
      return [...labelled(root, 'Horizontal position'), ...labelled(root, 'Vertical position')].map((one) => `${one.attrs.type}:${one.attrs.value}`);
    };
    expect(sliders({ photoId: id, alt: '' })).toEqual(['range:50', 'range:50']);
    expect(sliders({ photoId: id, alt: '', focus: { x: 20, y: 80 } })).toEqual(['range:20', 'range:80']);
    const centred = parse(render(<PhotoPicker label="Photo" value={{ photoId: id, alt: '', focus: { x: 20, y: 80 } }} onChange={() => undefined} />));
    expect(all(centred, (one) => one.name === 'img')[0]!.attrs.style).toContain('object-position:20% 80%');
  });
});

describe('dragging the photo', () => {
  it('says how much of it is out of the frame on each side', () => {
    expect(hiddenBy({ width: 1600, height: 1200 }, { width: 400, height: 300 })).toEqual({ x: 0, y: 0 });
    const wide = hiddenBy({ width: 1600, height: 1200 }, { width: 400, height: 400 });
    expect(wide.x).toBeCloseTo(400 / 3);
    expect(wide.y).toBe(0);
    const tall = hiddenBy({ width: 1200, height: 1600 }, { width: 400, height: 300 });
    expect(tall.x).toBe(0);
    expect(tall.y).toBeCloseTo(700 / 3);
  });

  it('moves the point that stays in frame as the photo is dragged, and no further than its edges', () => {
    expect(draggedFocus({ x: 50, y: 50 }, { x: 100, y: 0 }, { x: 400, y: 0 })).toEqual({ x: 25, y: 50 });
    expect(draggedFocus({ x: 50, y: 50 }, { x: 0, y: 100 }, { x: 0, y: 200 })).toEqual({ x: 50, y: 0 });
    expect(draggedFocus({ x: 50, y: 50 }, { x: -100, y: 0 }, { x: 400, y: 0 })).toEqual({ x: 75, y: 50 });
    expect(draggedFocus({ x: 50, y: 50 }, { x: 9999, y: -9999 }, { x: 400, y: 200 })).toEqual({ x: 0, y: 100 });
    expect(draggedFocus({ x: 20, y: 80 }, { x: 50, y: 50 }, { x: 0, y: 0 })).toEqual({ x: 20, y: 80 });
  });
});

describe('a photo needs its description', () => {
  it('is one more answer the photos step needs, and the way on stays closed', () => {
    content.value = patched(content.value, 'hero.photo', { photoId: 'p-1', alt: '' });
    const photos = (): Markup => parse(render(<PhotosStep />));
    // The photos step (issue #234) counts it; the wording step does not.
    expect(roles(photos(), 'status').map((one) => text(one))[0]).toBe('Your photos need 1 more answer.');
    expect(roles(page(), 'status').map((one) => text(one))[0]).toBe('Your wording needs 2 more answers.');
    expect(readyToReview(content.value, design.value)).toBe(false);
    expect(sectionProgress(content.value, design.value).find((row) => row.id === 'hero')!.needed).toEqual(['Photo needs a description for people who cannot see it.']);
    content.value = patched(content.value, 'hero.photo', { photoId: 'p-1', alt: 'A bright kitchen' });
    expect(roles(photos(), 'status').map((one) => text(one))[0]).toBe('Your photos are ready.');
  });
});

describe('what a visitor types is text', () => {
  const TYPED = '<b>Kitchen</b> & "bright"';

  it('the description reads back as it was typed in the picker, and makes no element', () => {
    const id = add();
    const root = parse(render(<PhotoPicker label="Photo" value={{ photoId: id, alt: TYPED }} onChange={() => undefined} />));
    const written = labelled(root, 'Photo description')[0]!.attrs.value!;
    expect(written).not.toContain('<');
    expect(decode(written)).toBe(TYPED);
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
  });

  it('and is what the preview says the photo shows, as text', () => {
    const wording = patched(ruleExamples(blankDesign()), 'hero.photo', { photoId: 'p-1', alt: TYPED });
    const document = previewDocument({ design: blankDesign(), content: wording, examples: examples.value, photoUrl: () => 'blob:http://localhost/one' });
    // The renderer writes "<", "&" and a quote as entities, so nothing in the description can open a tag or end the attribute.
    expect(document).toContain('alt="&lt;b>Kitchen&lt;/b> &amp; &quot;bright&quot;"');
    expect(document).not.toContain('<b>Kitchen</b>');
    expect(document).toMatch(/<img[^>]+src="blob:/);
  });
});
