import { describe, expect, it } from 'vitest';
import { nextSectionId, validateDesign, type Catalog } from '../../src/site/spec/design';

const catalog: Catalog = {
  layouts: { layoutsOf: (type) => (type === 'faq' ? [1, 2] : [1]) },
  themeIds: ['sunlit', 'bold'],
  presetIds: ['teal-sun'],
};
const base = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' } };
const s = <T extends string>(type: T, layout = 1, id: string = type) => ({ id, type, layout });
const codes = (input: unknown) => {
  const result = validateDesign(input, catalog);
  return result.ok ? [] : result.errors.map((e) => e.code);
};

describe('validateDesign', () => {
  it('accepts a valid design and returns it unchanged', () => {
    const input = { ...base, sections: [s('header'), s('hero'), s('faq', 2), s('footer')] };
    expect(validateDesign(input, catalog)).toEqual({ ok: true, design: input });
  });

  it('refuses anything that is not an object with version 1', () => {
    expect(codes(null)).toEqual(['NOT_AN_OBJECT']);
    expect(codes({ ...base, v: 2, sections: [] })).toContain('BAD_VERSION');
  });

  it('requires at least 4 sections and at most 20', () => {
    expect(codes({ ...base, sections: [s('header'), s('footer')] })).toContain('TOO_FEW_SECTIONS');
    const many = [s('header'), ...Array.from({ length: 19 }, (_, i) => s('cta', 1, `cta-${i + 1}`)), s('footer')];
    expect(codes({ ...base, sections: many })).toContain('TOO_MANY_SECTIONS');
  });

  it('requires the header first and the footer last', () => {
    expect(codes({ ...base, sections: [s('hero'), s('header'), s('faq'), s('footer')] })).toContain('HEADER_NOT_FIRST');
    expect(codes({ ...base, sections: [s('header'), s('footer'), s('faq')] })).toContain('FOOTER_NOT_LAST');
    expect(codes({ ...base, sections: [s('hero'), s('faq'), s('cta'), s('reviews')] })).toEqual(
      expect.arrayContaining(['MISSING_HEADER', 'MISSING_FOOTER']),
    );
  });

  it('allows one header and one footer only', () => {
    expect(codes({ ...base, sections: [s('header'), s('header', 1, 'header-2'), s('faq'), s('footer')] })).toContain(
      'NOT_REPEATABLE',
    );
  });

  it('refuses a non-repeatable type twice and allows a repeatable one', () => {
    expect(codes({ ...base, sections: [s('header'), s('faq'), s('faq', 1, 'faq-2'), s('footer')] })).toContain(
      'NOT_REPEATABLE',
    );
    expect(codes({ ...base, sections: [s('header'), s('cta'), s('cta', 1, 'cta-2'), s('footer')] })).toEqual([]);
  });

  it('refuses an unknown type, layout, theme and preset', () => {
    expect(codes({ ...base, sections: [s('header'), s('blog'), s('faq'), s('footer')] })).toContain('UNKNOWN_TYPE');
    expect(codes({ ...base, sections: [s('header'), s('faq', 7), s('cta'), s('footer')] })).toContain('BAD_LAYOUT');
    expect(codes({ ...base, theme: 'nope', sections: [s('header'), s('faq'), s('cta'), s('footer')] })).toContain(
      'UNKNOWN_THEME',
    );
    expect(
      codes({ ...base, colours: { preset: 'nope' }, sections: [s('header'), s('faq'), s('cta'), s('footer')] }),
    ).toContain('BAD_COLOURS');
  });

  it('accepts custom colours only as #rrggbb', () => {
    const sections = [s('header'), s('faq'), s('cta'), s('footer')];
    expect(codes({ ...base, colours: { brand: '#2ec4b6' }, sections })).toEqual([]);
    expect(codes({ ...base, colours: { brand: '#2EC4B6', highlight: '#f9d45c' }, sections })).toEqual([]);
    // Both cases are taken, and the colour is stored in lower case.
    const upper = { ...base, colours: { brand: '#2EC4B6', highlight: '#F9D45C' }, sections };
    expect(validateDesign(upper, catalog)).toEqual({
      ok: true,
      design: { v: 1, theme: 'sunlit', colours: { brand: '#2ec4b6', highlight: '#f9d45c' }, sections },
    });
    expect(codes({ ...base, colours: { brand: 'teal' }, sections })).toContain('BAD_COLOURS');
    expect(codes({ ...base, colours: { brand: '#2ec4b6', highlight: 'yellow' }, sections })).toContain('BAD_COLOURS');
  });

  it('refuses a duplicate id and a malformed id', () => {
    expect(codes({ ...base, sections: [s('header'), s('faq', 1, 'same'), s('cta', 1, 'same'), s('footer')] })).toContain(
      'DUPLICATE_ID',
    );
    expect(codes({ ...base, sections: [s('header'), s('faq', 1, 'Faq 1!'), s('cta'), s('footer')] })).toContain('BAD_ID');
  });

  it('collects every error, not only the first', () => {
    const result = validateDesign({ ...base, theme: 'nope', sections: [s('footer')] }, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('nextSectionId', () => {
  it('uses the type, then the type and a number', () => {
    expect(nextSectionId([], 'cta')).toBe('cta');
    expect(nextSectionId([s('cta')], 'cta')).toBe('cta-2');
    expect(nextSectionId([s('cta'), s('cta', 1, 'cta-2')], 'cta')).toBe('cta-3');
  });

  it('keeps the starter field and drops unknown fields', () => {
    const input = { ...base, sections: [s('header'), s('faq'), s('cta'), s('footer')], starter: 'plumbing/1', extra: 1 };
    const result = validateDesign(input, catalog);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.design).toEqual({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, starter: 'plumbing/1', sections: input.sections });
  });
});
