import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { addableTypes } from '../../src/builder/controls/AddSection';
import { ColourPanel } from '../../src/builder/controls/ColourPanel';
import { listboxKey } from '../../src/builder/controls/ThemeMenu';
import { BAR_STEP, barPlaces, barTops } from '../../src/builder/preview/SectionControls';
import { DesignStep } from '../../src/builder/pages/DesignStep';
import { blankDesign } from '../../src/builder/blank';
import { design, device } from '../../src/builder/state';
import { addSection, setColours, setLayout } from '../../src/builder/state/actions';
import { LAYOUTS, layoutsOf } from '../../src/site/contract/catalog';
import { SECTION_NAMES, type LayoutMeta } from '../../src/site/contract/section';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { COLOUR_PRESETS } from '../../src/site/tokens/presets';
import { all, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The design step as tests/e2e/design.spec.ts finds it, read from the markup instead of from a browser: by role, by
 * name and by label. A browser spec is the gate for the step's behaviour; this holds its parts to what that spec looks
 * up, and to the two rules of a listbox and of a bar that can be worked out without a page.
 */

// No layout of a repeatable type exists until Task 2.2 (Stage 2 runs at the same time), and the step reads the catalog,
// so it is lent `cta-1` for this file alone, as tests/unit/actions.test.ts does.
const lent = 'cta-1';
const before = LAYOUTS.get(lent);
const lentMeta: LayoutMeta = { type: 'cta', layout: 1, name: 'Lent for a test', description: 'A layout the catalog is lent, so that a section can be added.', band: 'tint', behaviours: [], slots: [], density: 'many' };
beforeAll(() => LAYOUTS.set(lent, { default: () => null, meta: lentMeta, css: '' }));
afterAll(() => {
  if (before) LAYOUTS.set(lent, before);
  else LAYOUTS.delete(lent);
});

const faqLayouts = (): number => layoutsOf('faq').length;
const page = (): Markup => parse(render(<DesignStep />));
/** The groups that are a section's bar: the device toggle is a group of its own. */
const group = (root: Markup, name: string): Markup => roles(root, 'group').find((one) => named(one) === name)!;
const buttons = (node: Markup): string[] => roles(node, 'button').map((one) => named(one));

beforeEach(() => {
  design.value = blankDesign();
  device.value = 'desktop';
});

describe('the design step', () => {
  it('draws one group per section, named after the section, in the order of the page', () => {
    const bars = roles(page(), 'group').map((one) => named(one)).filter((name) => name.endsWith(' section'));
    expect(bars).toEqual(['Header section', 'Hero section', 'FAQ section', 'Contact and booking section', 'Footer section']);
  });

  it('says in each group which layout is showing, out of the layouts the library holds', () => {
    const faq = group(page(), 'FAQ section');
    expect(faqLayouts()).toBeGreaterThanOrEqual(2);
    expect(text(roles(faq, 'status')[0]!)).toMatch(new RegExp(`^Layout 1 of ${faqLayouts()}`));
  });

  it('gives every section its arrows, and only a section that can move or go the other controls', () => {
    const root = page();
    expect(buttons(group(root, 'FAQ section'))).toEqual(['Previous layout', 'Next layout', 'Move up', 'Move down', 'Remove section']);
    expect(buttons(group(root, 'Header section'))).toEqual(['Previous layout', 'Next layout']);
    expect(buttons(group(root, 'Footer section'))).toEqual(['Previous layout', 'Next layout']);
  });

  it('does not offer to move the first section of the page up, nor the last one down', () => {
    const root = page();
    const byName = (node: Markup, name: string): Record<string, string> => roles(node, 'button').find((one) => named(one) === name)!.attrs;
    expect('disabled' in byName(group(root, 'Hero section'), 'Move up')).toBe(true);
    expect('disabled' in byName(group(root, 'Hero section'), 'Move down')).toBe(false);
    expect('disabled' in byName(group(root, 'Contact and booking section'), 'Move down')).toBe(true);
    expect('disabled' in byName(group(root, 'FAQ section'), 'Move up')).toBe(false);
  });

  it('says the layout an arrow moved to', () => {
    design.value = setLayout(design.value, 'faq', 2);
    expect(text(roles(group(page(), 'FAQ section'), 'status')[0]!)).toMatch(/^Layout 2 of /);
  });

  it('has the theme button, the colours button, the three widths and the add button', () => {
    const root = page();
    const theme = roles(root, 'button').find((one) => named(one) === 'Theme: Sunlit')!;
    expect(theme.attrs['aria-haspopup']).toBe('listbox');
    for (const name of ['Colours', 'Add a section', 'Next: your wording']) expect(buttons(root)).toContain(name);
    const radios = roles(root, 'radio');
    expect(radios.map((one) => named(one, root))).toEqual(['Desktop', 'Tablet', 'Phone']);
    expect(radios.map((one) => 'checked' in one.attrs)).toEqual([true, false, false]);
  });

  it('sets the width of the frame from the device', () => {
    const width = (): string => all(page(), (one) => one.name === 'iframe')[0]!.attrs.style!;
    expect(width()).toBe('width:100%;');
    device.value = 'tablet';
    expect(width()).toBe('width:768px;');
    device.value = 'phone';
    expect(width()).toBe('width:390px;');
  });
});

describe('the colours', () => {
  const panel = (): Markup => parse(render(<ColourPanel open />));
  const presets = (root: Markup): Markup[] => roles(root, 'button').filter((one) => 'aria-pressed' in one.attrs);
  const pressed = (root: Markup): string[] => presets(root).filter((one) => one.attrs['aria-pressed'] === 'true').map((one) => named(one));

  it('shows every preset as a button, and the one in use as pressed', () => {
    const root = panel();
    expect(presets(root).map((one) => named(one))).toEqual(COLOUR_PRESETS.map((preset) => preset.name));
    expect(pressed(root)).toEqual(['Teal and sun']);
  });

  it('has an input of type colour for the brand colour, and one for the highlight colour', () => {
    const [brand] = labelled(panel(), 'Brand colour', true);
    const [highlight] = labelled(panel(), 'Highlight colour', true);
    expect(brand!.name).toBe('input');
    expect(brand!.attrs.type).toBe('color');
    expect(brand!.attrs.value).toBe('#2ec4b6');
    expect(highlight!.attrs.type).toBe('color');
  });

  it('shows a brand colour of the visitor as their own, and no preset as pressed', () => {
    design.value = setColours(design.value, { brand: '#c02663' });
    const root = panel();
    expect(labelled(root, 'Brand colour', true)[0]!.attrs.value).toBe('#c02663');
    expect(pressed(root)).toEqual([]);
  });

  it('says the contrast of the text, and that it passes, from resolveColourSet', () => {
    const line = all(panel(), (one) => one.name === 'p').map(text).find((one) => one.startsWith('Text contrast '));
    expect(line).toMatch(/^Text contrast \d+\.\d:1\. Passes\.$/);
  });
});

describe('the keys of a listbox', () => {
  it('move down and up, and go round at each end', () => {
    expect(listboxKey('ArrowDown', 0, 3).active).toBe(1);
    expect(listboxKey('ArrowDown', 2, 3).active).toBe(0);
    expect(listboxKey('ArrowUp', 0, 3).active).toBe(2);
    expect(listboxKey('ArrowRight', 1, 3).active).toBe(2);
    expect(listboxKey('ArrowLeft', 1, 3).active).toBe(0);
    expect(listboxKey('Home', 2, 3).active).toBe(0);
    expect(listboxKey('End', 0, 3).active).toBe(2);
  });

  it('choose on Enter and Space, close on Escape, and leave the rest alone', () => {
    expect(listboxKey('Enter', 1, 3)).toEqual({ active: 1, choose: true, close: true });
    expect(listboxKey(' ', 1, 3)).toEqual({ active: 1, choose: true, close: true });
    expect(listboxKey('Escape', 1, 3)).toEqual({ active: 1, choose: false, close: true });
    expect(listboxKey('Tab', 1, 3)).toEqual({ active: 1, choose: false, close: false });
    expect(listboxKey('a', 1, 3)).toEqual({ active: 1, choose: false, close: false });
  });
});

describe('the sections that can be added', () => {
  it('are the types not on the page, and the repeatable ones', () => {
    const blank = blankDesign();
    const offered = addableTypes(blank);
    for (const section of blank.sections) {
      expect(offered.includes(section.type)).toBe(['offers', 'features', 'gallery', 'cta'].includes(section.type));
    }
    expect(offered).toContain('cta');
    expect(offered).toEqual(SECTION_TYPES.filter((type) => offered.includes(type)));
  });

  it('still name a repeatable type when the page has one', () => {
    const withCta = addSection(design.value, 'cta');
    expect(addableTypes(withCta)).toContain('cta');
    expect(addableTypes(withCta)).not.toContain('faq');
  });
});

describe('where the bars stand', () => {
  const rect = (id: string, top: number, height: number) => ({ id, top, height });
  const scrolled = [rect('header', -200, 80), rect('hero', -120, 500), rect('faq', 380, 200), rect('contact', 580, 400), rect('footer', 980, 300)];
  const height = 600;
  const last = height - BAR_STEP;

  it('a bar never leaves the frame, and no two bars cover each other', () => {
    for (const narrow of [true, false]) {
      const tops = barTops(scrolled, height, narrow);
      for (const [at, top] of tops.entries()) {
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top).toBeLessThanOrEqual(last);
        if (at > 0) expect(top).toBeGreaterThanOrEqual(tops[at - 1]! + BAR_STEP);
      }
    }
  });

  it('on a wide preview a bar is over its section, and a section out of view has its bar at the edge of the frame', () => {
    expect(barTops(scrolled, height, false)).toEqual([0, BAR_STEP, 380, 504, 552]);
    expect(barTops([rect('a', 0, 100), rect('b', 100, 100)], height, false)).toEqual([0, 100]);
  });

  it('on a narrow preview a bar is under its section', () => {
    expect(barTops([rect('a', 0, 100), rect('b', 100, 100)], height, true)).toEqual([100, 200]);
  });

  // ---------- a page with more sections than the frame has room for (issue #226, rule 7) ----------
  describe('a page with more sections than the frame has room for', () => {
    const each = 150;
    const tall = 450;
    const pageOf = (count: number, scrolled: number) => Array.from({ length: count }, (_, at) => rect(`s${at}`, at * each - scrolled, each));
    /** Whether any part of a section can be seen in the frame. On a wide preview a section whose top left the frame has its bar at the top edge, as one out of view has. */
    const seen = (one: { top: number; height: number }, narrow: boolean): boolean => (narrow ? one.top < tall && one.top + one.height > 0 : one.top >= 0 && one.top < tall);
    const inside = (tops: number[], one: { top: number; height: number }, narrow: boolean, at: number, what: string): void => {
      if (!seen(one, narrow)) return;
      expect(tops[at], `${what}: section ${at}, its top at ${one.top}px in the frame`).toBeGreaterThanOrEqual(0);
      expect(tops[at], `${what}: section ${at}, its top at ${one.top}px in the frame`).toBeLessThanOrEqual(tall - BAR_STEP);
    };

    it('keeps a place of its own for every bar while the bars fit one apart in the frame', () => {
      // Nine bars take 432px of 450px: they fit, and none covers another.
      const rects = pageOf(9, 700);
      for (const narrow of [true, false]) {
        expect(barPlaces(rects, tall, narrow).map((one) => one.edge)).toEqual(Array.from({ length: 9 }, () => undefined));
        const tops = barTops(rects, tall, narrow);
        tops.forEach((top, at) => {
          expect(top).toBeGreaterThanOrEqual(0);
          expect(top).toBeLessThanOrEqual(tall - BAR_STEP);
          if (at > 0) expect(top).toBeGreaterThanOrEqual(tops[at - 1]! + BAR_STEP);
        });
      }
    });

    it('says at which edge a bar waits only once the bars do not fit, and never for a section in view', () => {
      const narrow = true;
      const rects = pageOf(14, 1500);
      const places = barPlaces(rects, tall, narrow);
      rects.forEach((one, at) => {
        const edge = one.top >= tall ? 'below' : one.top + one.height <= 0 ? 'above' : undefined;
        expect(places[at]!.edge).toBe(edge);
        inside(places.map((place) => place.top), one, narrow, at, 'fourteen sections');
      });
      // The bars out of view share an edge, behind the last of them.
      expect(places.filter((one) => one.edge === 'above').every((one) => one.top === 0)).toBe(true);
      expect(places.filter((one) => one.edge === 'below').every((one) => one.top === tall - BAR_STEP)).toBe(true);
    });

    for (const count of [14, 20]) {
      for (const narrow of [true, false]) {
        it(`${count} sections on a ${narrow ? 'narrow' : 'wide'} frame: a section in view keeps its bar inside the frame`, () => {
          let looked = 0;
          for (let scrolled = 0; scrolled <= count * each; scrolled += 25) {
            const rects = pageOf(count, scrolled);
            const tops = barTops(rects, tall, narrow);
            rects.forEach((one, at) => {
              if (!seen(one, narrow)) return;
              looked++;
              inside(tops, one, narrow, at, `${count} sections, scrolled ${scrolled}px`);
            });
          }
          expect(looked).toBeGreaterThan(100);
        });
      }
    }
  });
});

// The name of every section type is a word a visitor reads, so none is empty: the bars and the list of sections to
// add are named from them.
it('every section type has a name', () => {
  for (const type of SECTION_TYPES) expect(SECTION_NAMES[type].trim()).not.toBe('');
});
