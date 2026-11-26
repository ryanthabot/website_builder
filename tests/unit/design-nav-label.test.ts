import { describe, expect, it } from 'vitest';
import { validateDesign, type Catalog } from '../../src/site/spec/design';

// The navigation label of a section. design.test.ts is the test the plan gives Task 1.2, so it is left as the plan
// gives it. This file holds what was added later: a label that is empty, or only spaces, is refused.
// An empty label used to pass, and the navigation then wrote a link with no text for that section.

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

describe('validateDesign: the navigation label of a section', () => {
  it('refuses a label that is empty', () => {
    expect(errorsOf(designWith(''))).toEqual([REFUSED]);
  });

  it('refuses a label that is only spaces', () => {
    expect(errorsOf(designWith('   '))).toEqual([REFUSED]);
  });

  // Issue #50. The refusal stands, as the project manager decided on 2026-11-26, so a label a reader cannot see at
  // all is refused the same way. Before, only `trim()` decided, and it keeps a zero-width space: the label counted
  // as set, and the navigation got a link with no visible text.
  it('refuses a label made only of characters a reader cannot see', () => {
    expect(errorsOf(designWith('\u200B'))).toEqual([REFUSED]);
  });

  it('still refuses a label of more than 24 characters, and says it the same way', () => {
    expect(errorsOf(designWith('x'.repeat(25)))).toEqual([REFUSED]);
  });

  it('accepts a label of 24 characters', () => {
    expect(errorsOf(designWith('x'.repeat(24)))).toEqual([]);
  });

  it('keeps a good label as it was typed', () => {
    const result = validateDesign(designWith('Questions'), catalog);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.design.sections[2]).toEqual({ id: 'faq', type: 'faq', layout: 1, navLabel: 'Questions' });
  });
});
