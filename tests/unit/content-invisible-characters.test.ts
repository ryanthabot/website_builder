import { describe, expect, it } from 'vitest';
import type { Content, CtaContent, FaqContent, GalleryContent, HeroContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50. "Nothing typed" was `trim()`, and `trim()` keeps characters a reader cannot see. So a required heading, a
// list item, a button's label and a photo's description made only of a zero-width space passed as wording, and the page
// showed a heading with nothing in it. One rule decides now that a text is blank (`isBlank`, in design.ts): the format
// characters and the variation selectors are dropped, and the rest is trimmed. validateContent asks it wherever it
// used to trim.
//
// The first block holds the known-bad examples: one test for each kind of invisible character, at every place a
// required text can have. Each must be reported once, as REQUIRED at its own path, and must stop the design from being
// sent. The last block makes sure that the refusal stops there: wording with an invisible character beside visible
// ones is accepted and is not rewritten, the length is still that of the text as typed, and an optional field is still
// left out when nothing readable is in it.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'gallery', type: 'gallery', layout: 1 },
    { id: 'cta', type: 'cta', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const button = { label: 'Get a quote', target: '#footer' };
const photo = (photoId: string): { photoId: string; alt: string } => ({ photoId, alt: 'A job we finished last month' });
const answers = (): FaqContent['items'] => ['Yes.', 'No.', 'On Sundays.'].map((answer) => ({ question: 'Is it so?', answer }));

/** Wording that has nothing wrong with it. A new copy each time, so that no test changes another's. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Done right, the first time.', primaryButton: button },
    faq: { heading: 'Questions', items: answers() },
    gallery: { photos: [photo('one'), photo('two')] },
    cta: { heading: 'Ready to start?', button },
    footer: {},
  },
});

/** One place a required text can have: where it is, what the issue about it says, and how a test writes in it and reads it back. */
interface Place {
  /** What the field is, for the name of a test. */
  name: string;
  sectionId: string;
  path: string;
  /** The message of the issue when nothing readable is in the field. */
  said: string;
  put: (content: Content, text: string) => void;
  read: (content: Content) => unknown;
}

const PLACES: Place[] = [
  {
    name: 'the business name', sectionId: 'site', path: 'businessName', said: 'Business name is needed.',
    put: (content, text) => { content.site.businessName = text; },
    read: (content) => content.site.businessName,
  },
  {
    name: 'a section heading', sectionId: 'faq', path: 'heading', said: 'Heading is needed.',
    put: (content, text) => { (content.sections['faq'] as FaqContent).heading = text; },
    read: (content) => (content.sections['faq'] as FaqContent).heading,
  },
  {
    name: 'a required long text', sectionId: 'faq', path: 'items.0.answer', said: 'Answer is needed.',
    put: (content, text) => { (content.sections['faq'] as FaqContent).items[0]!.answer = text; },
    read: (content) => (content.sections['faq'] as FaqContent).items[0]!.answer,
  },
  {
    name: 'the hero headline', sectionId: 'hero', path: 'headline', said: 'Headline is needed.',
    put: (content, text) => { (content.sections['hero'] as HeroContent).headline = text; },
    read: (content) => (content.sections['hero'] as HeroContent).headline,
  },
  {
    name: "a button's label", sectionId: 'cta', path: 'button', said: 'Button needs words on it.',
    put: (content, text) => { (content.sections['cta'] as CtaContent).button = { ...button, label: text }; },
    read: (content) => (content.sections['cta'] as CtaContent).button.label,
  },
  {
    name: "a photo's description", sectionId: 'gallery', path: 'photos.0', said: 'Photo needs a description for people who cannot see it.',
    put: (content, text) => { (content.sections['gallery'] as GalleryContent).photos[0] = { photoId: 'one', alt: text }; },
    read: (content) => (content.sections['gallery'] as GalleryContent).photos[0]!.alt,
  },
  {
    name: 'a photo id', sectionId: 'gallery', path: 'photos.1', said: 'Photo is needed.',
    put: (content, text) => { (content.sections['gallery'] as GalleryContent).photos[1] = { photoId: text, alt: 'The team at work' }; },
    read: (content) => (content.sections['gallery'] as GalleryContent).photos[1]!.photoId,
  },
];

/**
 * Kinds of text a reader cannot see, each with what it is. `trim()` keeps every one of them, so before issue #50 each
 * of them passed as wording. A byte order mark on its own is trimmed, as a space is, so it comes in the last one.
 */
const INVISIBLE: [kind: string, text: string][] = [
  ['a soft hyphen', '\u00AD'],
  ['a zero-width space', '\u200B'],
  ['a zero-width non-joiner', '\u200C'],
  ['a zero-width joiner', '\u200D'],
  ['a left-to-right mark', '\u200E'],
  ['a right-to-left mark', '\u200F'],
  ['a right-to-left embedding', '\u202B'],
  ['a word joiner', '\u2060'],
  ['an invisible separator', '\u2063'],
  ['a left-to-right isolate', '\u2066'],
  ['an Arabic letter mark', '\u061C'],
  ['a variation selector', '\uFE0F'],
  ['a variation selector of the supplement', '\u{E0100}'],
  ['spaces, a byte order mark and two of the others, mixed', ' \u200B\uFEFF\u00AD '],
];

/** The complete wording with `text` in `place`, and nothing else changed. */
const withText = (place: Place, text: string): Content => {
  const content = full();
  place.put(content, text);
  return content;
};

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a required field that holds only characters a reader cannot see', () => {
  it('finds nothing wrong with the wording every test here starts from', () => {
    expect(reported(full())).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  // One test for each kind, so that a kind which stops being reported is named.
  for (const [kind, text] of INVISIBLE) {
    it(`is reported as needed at its own path when it is made only of ${kind}, and that blocks sending`, () => {
      for (const place of PLACES) {
        const content = withText(place, text);
        expect(validateContent(content, design), place.name).toEqual([
          { sectionId: place.sectionId, path: place.path, code: 'REQUIRED', message: place.said },
        ]);
        expect(isBlocking(validateContent(content, design)), place.name).toBe(true);
      }
    });
  }

  it('is built on characters that trim() keeps, so each example above passed before the rule', () => {
    for (const [kind, text] of INVISIBLE) {
      expect(text.trim().length, kind).toBeGreaterThan(0);
    }
  });
});

describe('everything else is as it was', () => {
  it('accepts a required field with an invisible character beside visible ones, and the wording is not rewritten', () => {
    for (const place of PLACES) {
      const typed = `Northside\u200BCafé`;
      const content = withText(place, typed);
      expect(reported(content), place.name).toEqual([]);
      expect(isBlocking(validateContent(content, design)), place.name).toBe(false);
      // The same string, character for character: nothing was dropped from the wording.
      expect(place.read(content), place.name).toBe(typed);
    }
  });

  it('measures the length as the text was typed: the most characters pass, and one invisible character more is still too long', () => {
    // 60 is the most a business name may have.
    const atTheLimit = `${'x'.repeat(59)}\u200B`;
    const tooLong = `${'x'.repeat(60)}\u200B`;
    expect([atTheLimit.length, tooLong.length]).toEqual([60, 61]);
    expect(reported(withText(PLACES[0]!, atTheLimit))).toEqual([]);
    expect(reported(withText(PLACES[0]!, tooLong))).toEqual(['TOO_LONG site:businessName']);
  });

  it('a field that is not text is still reported as not text', () => {
    const content = full();
    content.site.businessName = 42 as unknown as string;
    expect(reported(content)).toEqual(['BAD_FORMAT site:businessName']);
  });

  it('an optional field made only of characters a reader cannot see is still not reported, and does not block sending', () => {
    // The validator reports nothing for an optional line. The form of Task 3.4 can strip the characters as a visitor types.
    const content = full();
    content.site.tagline = '\u200B';
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });
});
