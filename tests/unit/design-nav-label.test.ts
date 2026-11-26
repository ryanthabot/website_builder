import { describe, expect, it } from 'vitest';
import { validateDesign, type Catalog } from '../../src/site/spec/design';

// The navigation label of a section. design.test.ts is the test the plan gives Task 1.2, so it is left as the plan
// gives it. This file holds what was added later: a label that is empty, or only spaces, is refused (#38, #43).
// An empty label used to pass, and the navigation then wrote a link with no text for that section.
//
// Issue #50. The refusal stands, as the project manager decided on 2026-11-26, and it covers a label made only of
// characters a reader cannot see. Before, only `trim()` decided, and it keeps a zero-width space: such a label
// counted as set, and the navigation got a link with no visible text. The design format asks `isBlank` now, the one
// rule for a blank text.
//
// The first block is what was there: a label that is empty, or only spaces, is refused, with the message as it was.
// The second block holds the known-bad examples, one for each kind of invisible character. Each must be refused for
// that one reason: one error, at one path. The third block makes sure that the refusal stops there: a label with an
// invisible character beside visible ones is accepted and kept as it was typed, and the length is still that of the
// label as it was typed.

const catalog: Catalog = {
  layouts: { layoutsOf: (type) => (type === 'faq' ? [1, 2] : [1]) },
  themeIds: ['sunlit'],
  presetIds: ['teal-sun'],
};
const base = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' } };
const section = (type: string) => ({ id: type, type, layout: 1 });
/** A design of four sections. The third is the FAQ, which is called `navLabel` in the navigation when that is given. */
const designWith = (navLabel?: string) => ({
  ...base,
  sections: [
    section('header'),
    section('hero'),
    navLabel === undefined ? section('faq') : { ...section('faq'), navLabel },
    section('footer'),
  ],
});
const errorsOf = (input: unknown) => {
  const result = validateDesign(input, catalog);
  return result.ok ? [] : result.errors.map((error) => `${error.code} at ${error.path}: ${error.message}`);
};
const REFUSED = 'BAD_ID at sections.2.navLabel: A navigation label is 1 to 24 characters.';

/** The design validateDesign returns, when it returns one. */
const returned = (input: unknown) => {
  const result = validateDesign(input, catalog);
  expect(result.ok).toBe(true);
  if (result.ok) return result.design;
  throw new Error('unreachable');
};

describe('validateDesign: the navigation label of a section', () => {
  it('refuses a label that is empty', () => {
    expect(errorsOf(designWith(''))).toEqual([REFUSED]);
  });

  it('refuses a label that is only spaces', () => {
    expect(errorsOf(designWith('   '))).toEqual([REFUSED]);
  });

  it('still refuses a label of more than 24 characters, and says it the same way', () => {
    expect(errorsOf(designWith('x'.repeat(25)))).toEqual([REFUSED]);
  });

  it('accepts a label of 24 characters', () => {
    expect(errorsOf(designWith('x'.repeat(24)))).toEqual([]);
  });

  it('keeps a good label as it was typed', () => {
    expect(returned(designWith('Questions')).sections[2]).toEqual({ id: 'faq', type: 'faq', layout: 1, navLabel: 'Questions' });
  });
});

/**
 * Kinds of text a reader cannot see, each with what it is. `trim()` keeps every one of them, so before issue #50 each
 * of them counted as a label. A byte order mark on its own is trimmed, as a space is, so it comes in the last one.
 */
const INVISIBLE: [kind: string, label: string][] = [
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

describe('a navigation label made only of characters a reader cannot see', () => {
  // One test for each kind, so that a kind which stops being refused is named. Each is refused as an empty label is.
  for (const [kind, label] of INVISIBLE) {
    it(`refuses a label made only of ${kind}`, () => {
      expect(errorsOf(designWith(label))).toEqual([REFUSED]);
    });
  }

  it('is built on characters that trim() keeps, so each example above passed before the rule', () => {
    for (const [kind, label] of INVISIBLE) {
      expect(label.trim().length, kind).toBeGreaterThan(0);
    }
  });
});

describe('everything else is as it was', () => {
  it('keeps a label with an invisible character beside visible ones, as it was typed', () => {
    const typed = 'Que\u200Bstions';
    expect(returned(designWith(typed)).sections[2]).toEqual({ id: 'faq', type: 'faq', layout: 1, navLabel: typed });
  });

  it('measures the length as the label was typed: 24 characters with an invisible one among them pass, and 25 are refused', () => {
    const atTheLimit = `${'x'.repeat(23)}\u200B`;
    const tooLong = `${'x'.repeat(24)}\u200B`;
    expect([atTheLimit.length, tooLong.length]).toEqual([24, 25]);
    expect(returned(designWith(atTheLimit)).sections[2]?.navLabel).toBe(atTheLimit);
    expect(errorsOf(designWith(tooLong))).toEqual([REFUSED]);
  });

  it('still refuses a label that is not text, and one that is not given as text', () => {
    expect(errorsOf(designWith(42 as unknown as string))).toEqual([REFUSED]);
    expect(errorsOf(designWith(null as unknown as string))).toEqual([REFUSED]);
  });
});
