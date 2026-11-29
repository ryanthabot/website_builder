import { existsSync, readdirSync } from 'node:fs';
import { WORDS } from '../../src/builder/marks';
import { iconSymbols } from '../../src/site/icons';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { buildPreviewStyles, rolesAsStyle } from '../../src/site/generator/styles';
import { renderBody, renderSection } from '../../src/site/generator/render';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { SECTION_NAMES } from '../../src/site/contract/section';
import { getTheme, THEMES } from '../../src/site/themes';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { MARKS_CSS } from '../../src/site/spec/marks';

export { type ProjectFile } from '../../src/site/generator/project';

export const WIDTHS = [320, 340, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
export { LAYOUTS, THEMES, SECTION_NAMES, type FixtureSize };

/**
 * The phone of the wording a sheet shows (issue #265): a number, so that what stands as a link on a real page is a link
 * on the sheet, as the call button of footer-7 and of footer-10. 555 0100 to 555 0199 are reserved for fiction, so no
 * business is called by it. The fixture of the sweep keeps "Test phone 0", which a test of main holds it to.
 */
export const SHEET_PHONE = '+1 416 555 0134';

/** A stand-in photo the browser can draw, so a sweep needs no photo file. */
const STAND_IN = (width: number): string =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

/** Where the example photographs of the sheets are, and how a frame of a sheet names one: a page of the gallery and a sheet served by `serveGallery` both answer it. */
const PHOTOGRAPHS = 'artifacts/sheets-photos';
const PHOTO_URL = '../../__photo';
/** The example photographs by their number, 1, 2, ...: `scripts/sheets-photos.mjs` fetches them under artifacts/, which is never committed. None on CI. */
const photographs = (): string[] => (existsSync(PHOTOGRAPHS) ? readdirSync(PHOTOGRAPHS).filter((file) => /^\d+\.jpg$/.test(file)).sort((one, other) => Number(one) - Number(other)) : []);

/**
 * The page of one layout. `look` is how it stands:
 *
 * - `alone`, the page of the sweep and of the gallery: the layout is the one section of its design, and a flat square
 *   stands in every photo slot, so a sweep needs no photo file. A reading of the sweep was measured on this page.
 * - `sheet`, for the sheets the owner signs (issue #265): the layout stands where it stands on the example page, with
 *   every section type in page order, so that a header's menu has its links and its button somewhere to go; its phone is
 *   a number; and a photograph stands in every photo slot, taken by the slot's number from the example photographs.
 *   Where there is none, the page's own quiet placeholder is drawn, as a visitor sees it in the builder (issue #235).
 *   The layout is drawn alone, on its own band.
 */
export function layoutDocument(layout: string, themeId: string, size: FixtureSize, look: 'alone' | 'sheet' = 'alone'): string {
  const mod = LAYOUTS.get(layout)!;
  const theme = getTheme(themeId)!;
  const sections: Design['sections'] =
    look === 'alone'
      ? [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }]
      : SECTION_TYPES.map((type) => ({ id: type, type, layout: type === mod.meta.type ? mod.meta.layout : 1 }));
  const design = {
    v: 1 as const,
    theme: themeId,
    colours: { preset: theme.colours.preset } as const,
    sections,
  };
  const content = buildFixtureContent(design, size);
  const found = photographs();
  const placeholder = (shape: string, width: number): string => `/placeholders/placeholder-${shape}-${width}.webp`;
  const photograph = (photoId: string): string => {
    const at = Number(/(\d+)$/.exec(photoId)?.[1]) % found.length;
    return `${PHOTO_URL}/${found[at]}`;
  };
  if (look === 'sheet') {
    content.site.phone = SHEET_PHONE;
    // Two layouts read a photo that the content format carries for no section of their own (B.1 gives a footer and a contact
    // section no photo): the photo strip of footer-9 and the photograph of contact-7. The fixture is built from the rules of
    // the format, so it leaves both undefined. The sheet gives each section's content a photograph, so that the owner sees
    // what each layout draws with one. The number at the end of the id chooses the photograph.
    for (const [type, at] of [['footer', 0], ['contact', 3]] as const) {
      const section = sections.find((one) => one.type === type)!;
      const words = content.sections[section.id] as Record<string, unknown>;
      if (words.photo === undefined) words.photo = { photoId: `p-${type}-photo-${at}`, alt: `A test photo for the ${type}'s photo` };
    }
  }
  // The section of the layout, as renderBody would place it: a header and a footer stand alone, and the rest inside <main>.
  const drawn = (): string => {
    const section = sections.find((one) => one.type === mod.meta.type)!;
    const html = renderSection(
      {
        design,
        content,
        mode: 'preview',
        ctx: {
          mode: 'preview',
          href: (target: string) => target,
          photoSrc: (id: string, shape: string, width: number) => (found.length > 0 ? photograph(id) : placeholder(shape, width)),
          placeholderSrc: placeholder,
          // No slot of the fixture's wording is empty, so the marks hold no wording: only the words of a photo slot, which a slot without a photograph shows.
          marks: { photo: WORDS.photo, wording: { site: { businessName: '' }, sections: {} } },
        },
      },
      section,
    );
    return section.type === 'header' || section.type === 'footer' ? html : `<main id="main">${html}</main>`;
  };
  const body =
    look === 'alone'
      ? renderBody({
          design,
          content,
          mode: 'preview',
          ctx: { mode: 'preview', href: (target: string) => target, photoSrc: (_id, shape, width) => STAND_IN(width), placeholderSrc: (shape, width) => STAND_IN(width) },
        })
      : drawn();
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  const roles = rolesAsStyle(resolveColourSet(design.colours, theme.base).roles);
  // A sheet draws what the builder draws for what is empty (issue #235), and its page runs no script: nothing in it waits to be revealed.
  const styles = look === 'alone' ? buildPreviewStyles().join('\n') : `${buildPreviewStyles().join('\n')}\n${MARKS_CSS}\n.js [data-reveal]{opacity:1;translate:none}`;
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId}"${look === 'sheet' ? ' data-sheet' : ''} style="${roles}">`,
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${layout} on ${themeId}</title><style>${styles}</style></head>`,
    `<body><svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${iconSymbols(icons)}</svg>`,
    body,
    '</body></html>',
  ].join('\n');
}

/**
 * The script of a sheet's page (issue #265). It gives each frame the height of its layout, and only once the fonts and
 * every image of the frame are drawn: an image that waits to come near the screen is loaded first, as a frame far down a
 * sheet never comes near it, and every face of the fonts is asked for by name, as a frame that was never on the screen
 * asks for none. Then the frame is marked `data-ready`, which the tool that takes the picture waits for. It does the
 * same again when the width of a frame changes. A frame is 1,400px tall until then, and scrolls on its own.
 */
const SHEET_SCRIPT = `
for (const frame of document.querySelectorAll('iframe[title]')) {
  // A frame is never shorter than its own height, so it is made short first and the layout is measured then.
  const size = () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    frame.style.height = '1px';
    frame.style.height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight) + 'px';
  };
  const draw = () => {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    // A frame whose layout is not in its frame yet is drawn when it has loaded.
    if (!doc || !win || !doc.documentElement || !doc.documentElement.hasAttribute('data-sheet')) return;
    // The faces of the fonts are made when a frame is first laid out, and a frame far down a sheet is not laid out until it is asked.
    void doc.documentElement.offsetHeight;
    for (const img of doc.images) img.loading = 'eager';
    Promise.all([
      doc.fonts.ready,
      ...[...doc.fonts].map((face) => face.load().catch(() => undefined)),
      ...[...doc.images].map((img) => img.decode().then(() => undefined, () => undefined)),
    ]).then(() => {
      size();
      frame.setAttribute('data-ready', '');
    });
    win.addEventListener('resize', size);
    new win.ResizeObserver(size).observe(doc.documentElement);
  };
  frame.addEventListener('load', draw);
  draw();
}
`;

/** One page that stacks every layout of a section type, with its name above it, each in a frame as tall as the layout. */
export function sheetDocument(themeId: string, type: string): string {
  const layouts = [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`));
  const blocks = layouts.map((key) => {
    const page = layoutDocument(key, themeId, 'default', 'sheet').replace(/"/g, '&quot;');
    return `<section style="padding:24px 0"><h2 style="font:600 18px system-ui;padding:0 16px 8px">${key}: ${LAYOUTS.get(key)!.meta.name}</h2><iframe title="${key}" data-sheet="${key}" srcdoc="${page}" style="width:100%;height:1400px;border:1px solid #ccc"></iframe></section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${themeId} ${type}</title></head><body style="margin:0;background:#fff">${blocks.join('\n')}<script>${SHEET_SCRIPT}</script></body></html>`;
}

/**
 * What is wrong with a sheet as its page shows it, one line per fault. Runs in the sheet page, which holds each of its
 * layouts in a frame of its own origin. Empty when every layout is whole, and drawn after the sheet waited for the
 * fonts and for every image (issue #265).
 */
export function sheetFaults(): string[] {
  const faults: string[] = [];
  const frames = [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')];
  if (frames.length === 0) return ['the sheet holds no layout'];
  for (const frame of frames) {
    const key = frame.title;
    const doc = frame.contentDocument;
    if (!doc) {
      faults.push(`${key}: its frame holds no document`);
      continue;
    }
    if (!frame.hasAttribute('data-ready')) faults.push(`${key}: the sheet did not wait for its fonts and its images`);
    if (doc.fonts.status !== 'loaded') faults.push(`${key}: its fonts are ${doc.fonts.status}`);
    for (const img of doc.images) {
      if (!img.complete || img.naturalWidth === 0) faults.push(`${key}: an image is not drawn: ${img.getAttribute('src')}`);
    }
    const content = Math.ceil(Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight));
    if (frame.clientHeight < content) faults.push(`${key}: the frame is ${frame.clientHeight}px tall and the layout ${content}px, so its bottom is cut off`);
  }
  return faults;
}

/** What `bareWords` is given: the example links of a menu, the digits of the phone, the words of a header's button, and the layouts whose call button stands only with a number. */
export interface SheetWords {
  links: string[];
  phone: string;
  button: string;
  call: string[];
}

/**
 * What stands as bare words on a sheet where a link stands on a real page (issue #265): one line per fault, empty when
 * all is right. Runs in the sheet page. A header's menu lists the example links of `links`, in page order; a button is
 * a `<button>` or a link with its `href`; the phone is a link that dials it; and each layout of `call` holds its button.
 */
export function bareWords(given: SheetWords): string[] {
  const faults: string[] = [];
  const digits = (text: string): string => text.replace(/\D/g, '');
  for (const frame of [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')]) {
    const key = frame.title;
    const doc = frame.contentDocument;
    if (!doc) continue;
    for (const el of doc.querySelectorAll('.ui-btn')) {
      if (el.tagName !== 'BUTTON' && !(el.tagName === 'A' && el.getAttribute('href'))) faults.push(`${key}: a button is neither a button nor a link`);
    }
    if (!doc.querySelector('.ui-btn') && (doc.body.textContent ?? '').includes(given.button)) faults.push(`${key}: the words of its button stand as bare words`);
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      if (digits(text).includes(given.phone) && !(node.parentElement?.closest('a[href^="tel:"]'))) faults.push(`${key}: its phone number stands as bare words`);
    }
    // The lists of the menu, and not the button a phone's menu holds among them.
    if (key.startsWith('header-')) {
      const nav = doc.querySelector('nav[aria-label="Primary"]');
      if (nav) {
        const labels = [...new Set([...nav.querySelectorAll('.ui-nav a')].map((a) => (a.textContent ?? '').trim()))];
        if (labels.join('|') !== given.links.join('|')) faults.push(`${key}: its menu lists ${labels.length} links (${labels.join(', ')}), and not the ${given.links.length} example links`);
      }
    }
    if (given.call.includes(key) && !doc.querySelector('.ui-btn')) faults.push(`${key}: its call button is not drawn`);
  }
  return faults;
}

/** How far the page scrolls sideways, and what sticks out. Runs in the page. */
export function measure(): { overflow: number; offenders: string[] } {
  const width = document.documentElement.clientWidth;
  const clipped = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };
  const offenders: string[] = [];
  for (const el of document.querySelectorAll('body *')) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.right > width + 0.5 && !clipped(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
  }
  return { overflow: document.documentElement.scrollWidth - width, offenders: [...new Set(offenders)].slice(0, 5) };
}
