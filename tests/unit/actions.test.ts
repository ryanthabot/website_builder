import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InvalidDesign, addSection, applyStarter, moveSection, removeSection, setColours, setLayout, setTheme } from '../../src/builder/state/actions';
import { blankDesign } from '../../src/builder/blank';
import { testStarter } from '../fixtures/starter';
import { LAYOUTS } from '../../src/site/contract/catalog';
import type { LayoutMeta } from '../../src/site/contract/section';

// No layout of a repeatable type exists until Task 2.2 (Stage 2 runs at the same time), and the actions read the
// catalog, so it is lent `cta-1` for this file alone, as Task 1.8's test lends one that writes links.
const lent = 'cta-1';
const before = LAYOUTS.get(lent);
const meta: LayoutMeta = { type: 'cta', layout: 1, name: 'Lent for a test', description: 'A layout the catalog is lent, so that a section can be added.', band: 'tint', behaviours: [], slots: [], density: 'many' };
beforeAll(() => LAYOUTS.set(lent, { default: () => null, meta, css: '' }));
afterAll(() => {
  if (before) LAYOUTS.set(lent, before);
  else LAYOUTS.delete(lent);
});

const design = blankDesign();
const ids = (d: typeof design) => d.sections.map((s) => s.id);

describe('the design actions', () => {
  it('start from a blank design built on the reference layouts', () => {
    expect(ids(design)).toEqual(['header', 'hero', 'faq', 'contact', 'footer']);
  });

  it('change one layout and nothing else', () => {
    const next = setLayout(design, 'faq', 2);
    expect(next.sections.find((s) => s.id === 'faq')!.layout).toBe(2);
    expect(next.sections.find((s) => s.id === 'hero')).toEqual(design.sections.find((s) => s.id === 'hero'));
  });

  it('refuse a layout that does not exist, and leave the design as it was', () => {
    // No layout has this number: Appendix L gives each type ten, and faq-9 is one of them since Task 2.2.
    expect(() => setLayout(design, 'faq', 11)).toThrow(InvalidDesign);
    expect(design.sections.find((s) => s.id === 'faq')!.layout).toBe(1);
  });

  it('never remove the header or the footer, and never go below four sections', () => {
    expect(ids(removeSection(design, 'header'))).toEqual(ids(design));
    expect(ids(removeSection(design, 'footer'))).toEqual(ids(design));
    const four = { ...design, sections: design.sections.filter((s) => s.id !== 'faq') };
    expect(() => removeSection(four, 'hero')).toThrow(InvalidDesign);
  });

  it('add a section before the footer, and number a second one', () => {
    const once = addSection(design, 'cta');
    expect(ids(once)).toEqual(['header', 'hero', 'faq', 'cta', 'contact', 'footer']);
    expect(ids(addSection(once, 'cta'))).toEqual(['header', 'hero', 'faq', 'cta', 'cta-2', 'contact', 'footer']);
    expect(() => addSection(design, 'faq')).toThrow(InvalidDesign);
  });

  it('move a section up and down, but never the header or the footer', () => {
    expect(ids(moveSection(design, 'contact', 'up'))).toEqual(['header', 'hero', 'contact', 'faq', 'footer']);
    expect(ids(moveSection(design, 'header', 'down'))).toEqual(ids(design));
    expect(ids(moveSection(design, 'hero', 'up'))).toEqual(ids(design));
  });

  it('set the theme and the colours, and refuse an unknown theme', () => {
    expect(setTheme(design, 'bold').theme).toBe('bold');
    expect(() => setTheme(design, 'nope')).toThrow(InvalidDesign);
    expect(setColours(design, { brand: '#2ec4b6' }).colours).toEqual({ brand: '#2ec4b6' });
  });

  it('apply a starting design with its example wording and no facts', () => {
    const applied = applyStarter(testStarter);
    expect(applied.design.starter).toBe('test/1');
    expect(applied.content.sections['faq']).toEqual(applied.examples.sections['faq']);
    expect(applied.content.site).toEqual({ businessName: '' });
  });
});
