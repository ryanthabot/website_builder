import { describe, expect, it } from 'vitest';
import type { Button, Content, PhotoRef } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #45. Two photo values got the wrong report from validateContent.
//
// 1. A photo that is there and is not an object (text, a number or a list) was reported as missing: REQUIRED. The
//    server keeps in a draft whatever is only missing (plan.md, Task 4.3 and J.1), so a draft stored it, and the
//    preview then read `photoId` and `alt` off a string. The form never makes such a value. It is BAD_FORMAT, which
//    the server refuses, so nothing is stored.
// 2. A photo id of only spaces passed, where an empty id is REQUIRED. Every text is trimmed before it is checked,
//    since #14. The id is checked the same way.
//
// The tests of each bad value put it at every place a photo can have: a field of the site, a field of a section, a
// field inside an item of a list, and an item of a list. Each place must give one issue: one code, at one path, with
// a message that names the field. Each must stop the design from being sent. The first test makes sure that the
// wording they all start from has nothing wrong with it.
//
// The last two tests are what is known good at the limits. A check that refuses too much is as wrong as one that
// refuses too little: 24 characters on a button pass where 25 are TOO_LONG, and a list at its maximum passes where
// one item more is TOO_MANY.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'gallery', type: 'gallery', layout: 1 },
    { id: 'cta', type: 'cta', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const button: Button = { label: 'See our work', target: '#gallery' };

/** A photo with the given id. */
const photo = (photoId: string): PhotoRef => ({ photoId, alt: 'A job we finished last month' });

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside', logo: photo('logo') },
  sections: {
    header: {},
    hero: { headline: 'Work done properly.', primaryButton: button, photo: photo('hero') },
    offers: { heading: 'Our services', items: [{ name: 'Pie', price: { kind: 'quote' }, photo: photo('pie') }] },
    gallery: { photos: [photo('one'), photo('two')] },
    cta: { heading: 'Ready to start?', button },
    faq: {
      heading: 'Questions',
      items: ['When can you start?', 'Do you charge to travel?', 'Is your work guaranteed?'].map((question) => ({
        question,
        answer: 'Ask us and we will say.',
      })),
    },
    footer: {},
  },
});

/** Every place a photo can have: the section (or "site"), the path of the photo, and what the form calls it there. */
const PLACES = [
  ['site', 'logo', 'Logo'],
  ['hero', 'photo', 'Photo'],
  ['offers', 'items.0.photo', 'Photo'],
  ['gallery', 'photos.1', 'Photo'],
] as const;

/** Puts `value` at `path`, as "items.0.photo", inside wording whose types are not looked at. */
function put(root: unknown, path: string, value: unknown): void {
  const [head, ...rest] = path.split('.');
  const record = root as Record<string, unknown>;
  if (rest.length === 0) record[head!] = value;
  else put(record[head!], rest.join('.'), value);
}

/** Wording that is complete except that the photo at `place` is `value`. */
const withPhoto = ([sectionId, path]: (typeof PLACES)[number], value: unknown): Content => {
  const content = full();
  put(sectionId === 'site' ? content.site : content.sections[sectionId], path, value);
  return content;
};

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a photo in the wording', () => {
  it('finds nothing wrong with the wording every test here starts from', () => {
    expect(reported(full())).toEqual([]);
  });

  for (const [value, kind] of [['p1', 'text'], [5, 'a number'], [[], 'a list']] as const) {
    it(`reports a photo that is ${kind} as BAD_FORMAT at its path`, () => {
      for (const place of PLACES) {
        const [sectionId, path, label] = place;
        // The value is there, so it is not missing. It is not a photo either.
        const issues = validateContent(withPhoto(place, value), design);
        expect(issues, `${sectionId}:${path}`).toEqual([{ sectionId, path, code: 'BAD_FORMAT', message: `${label} is a photo.` }]);
        expect(isBlocking(issues)).toBe(true);
      }
    });
  }

  for (const [photoId, kind] of [['', 'empty'], ['   ', 'spaces only']] as const) {
    it(`reports a photo whose id is ${kind} as REQUIRED at its path`, () => {
      for (const place of PLACES) {
        const [sectionId, path, label] = place;
        const issues = validateContent(withPhoto(place, { photoId, alt: 'The team at work' }), design);
        expect(issues, `${sectionId}:${path}`).toEqual([{ sectionId, path, code: 'REQUIRED', message: `${label} is needed.` }]);
        expect(isBlocking(issues)).toBe(true);
      }
    });
  }

  it('lets 24 characters on a button through, and reports 25 as TOO_LONG at cta:button', () => {
    const allowed = 'Book a visit with us now';
    const tooLong = 'Book a visit with us soon';
    expect([allowed.length, tooLong.length]).toEqual([24, 25]);
    const content = full();
    content.sections['cta'] = { heading: 'Ready to start?', button: { ...button, label: allowed } };
    expect(reported(content)).toEqual([]);
    content.sections['cta'] = { heading: 'Ready to start?', button: { ...button, label: tooLong } };
    expect(reported(content)).toEqual(['TOO_LONG cta:button']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('lets a list at its maximum through, and reports one item more as TOO_MANY at gallery:photos', () => {
    // 24 photos are allowed.
    const photos = (count: number): PhotoRef[] => Array.from({ length: count }, (_, i) => photo(`photo-${i + 1}`));
    const content = full();
    content.sections['gallery'] = { photos: photos(24) };
    expect(reported(content)).toEqual([]);
    content.sections['gallery'] = { photos: photos(25) };
    expect(reported(content)).toEqual(['TOO_MANY gallery:photos']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});
