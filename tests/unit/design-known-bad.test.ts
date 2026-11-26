import { describe, expect, it } from 'vitest';
import { validateDesign, type Catalog } from '../../src/site/spec/design';

// Issue #45. Five conditions of the design format had no known-bad design in the run: a design that is a list, a
// section that is not an object, no colour choice at all, and another key next to a preset or next to a brand
// colour. No test gave any of the five designs, so a condition could stop refusing one and no test went red.
//
// The five tests here give the known-bad design of each, in the order the issue lists them. Each is refused for that
// one reason, and each expects one error: one code, at one path. The first test makes sure that the design the
// others are built from is accepted.

const catalog: Catalog = {
  layouts: { layoutsOf: (type) => (type === 'faq' ? [1, 2] : [1]) },
  themeIds: ['sunlit', 'bold'],
  presetIds: ['teal-sun'],
};
const base = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' } };
const s = <T extends string>(type: T, layout = 1, id: string = type) => ({ id, type, layout });
const sections = [s('header'), s('faq'), s('cta'), s('footer')];

/** Every error of a design, as its code and its path. Nothing, when the design is accepted. */
const errorsOf = (input: unknown) => {
  const result = validateDesign(input, catalog);
  return result.ok ? [] : result.errors.map(({ code, path }) => ({ code, path }));
};

describe('validateDesign on known-bad designs', () => {
  it('accepts the design every other test here starts from', () => {
    const design = { ...base, sections };
    expect(validateDesign(design, catalog)).toEqual({ ok: true, design });
  });

  it('reports a design that is a list: NOT_AN_OBJECT at ""', () => {
    expect(errorsOf([])).toEqual([{ code: 'NOT_AN_OBJECT', path: '' }]);
  });

  it('reports a section that is not an object: BAD_ID at sections.1', () => {
    // The other three sections are right, and the list still has four.
    expect(errorsOf({ ...base, sections: [s('header'), 'faq', s('cta'), s('footer')] })).toEqual([
      { code: 'BAD_ID', path: 'sections.1' },
    ]);
  });

  it('reports a design with no colour choice: BAD_COLOURS at colours', () => {
    expect(errorsOf({ v: 1, theme: 'sunlit', sections })).toEqual([{ code: 'BAD_COLOURS', path: 'colours' }]);
  });

  it('reports another key next to the preset: BAD_COLOURS at colours', () => {
    expect(errorsOf({ ...base, colours: { preset: 'teal-sun', other: 1 }, sections })).toEqual([
      { code: 'BAD_COLOURS', path: 'colours' },
    ]);
  });

  it('reports another key next to the brand colour: BAD_COLOURS at colours', () => {
    // The same colour choice with no other key is accepted.
    const allowed = { ...base, colours: { brand: '#2ec4b6' }, sections };
    expect(validateDesign(allowed, catalog).ok).toBe(true);
    expect(errorsOf({ ...base, colours: { brand: '#2ec4b6', other: 1 }, sections })).toEqual([
      { code: 'BAD_COLOURS', path: 'colours' },
    ]);
  });
});
