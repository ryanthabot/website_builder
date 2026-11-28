import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { addableTypes } from '../../src/builder/controls/AddSection';
import { ColourPanel } from '../../src/builder/controls/ColourPanel';
import { listboxKey } from '../../src/builder/controls/ThemeMenu';
import { Toolbar } from '../../src/builder/preview/Toolbar';
import { BAR_HEIGHT, BAR_INSET, barTop, nearestSection, SectionControls } from '../../src/builder/preview/SectionControls';
import { DesignStep } from '../../src/builder/pages/DesignStep';
import { Icon } from '../../src/builder/shell/Icon';
import { blankDesign } from '../../src/builder/blank';
import { content, design, device } from '../../src/builder/state';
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
/** The drawings the page's icons point at and hold nowhere: each `use` whose `href` is no symbol of the page. */
const missingSymbols = (root: Markup): string[] =>
  all(root, (one) => one.name === 'use')
    .map((one) => one.attrs.href ?? '')
    .filter((href) => all(root, (symbol) => symbol.name === 'symbol' && symbol.attrs.id === href.slice(1)).length === 0);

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
    // The way to the next step is the bar's action (issue #234), not the step's: tests/unit/steps.test.tsx holds it.
    for (const name of ['Colours', 'Add a section']) expect(buttons(root)).toContain(name);
    const radios = roles(root, 'radio');
    // Each radio is named with what it sets, so that "Phone" alone is never found for it, and it never for the field.
    expect(radios.map((one) => named(one, root))).toEqual(['Desktop width', 'Tablet width', 'Phone width']);
    expect(radios.map((one) => 'checked' in one.attrs)).toEqual([true, false, false]);
  });

  it('every control of the toolbar is a button or a radio with a name', () => {
    const toolbar = all(page(), (one) => one.attrs.class === 'b-toolbar')[0]!;
    const controls = all(toolbar, (one) => one.name === 'button' || (one.name === 'input' && one.attrs.type === 'radio'));
    expect(controls.map((one) => named(one, toolbar).trim())).toEqual(['Theme: Sunlit', 'Colours', 'Desktop width', 'Tablet width', 'Phone width', 'Add a section']);
  });

  it('with a pointer that can hover, draws a floating bar for each section; on a phone nothing floats and at most one bar stands', () => {
    const bars = (root: Markup): string[] => all(root, (one) => one.attrs['data-section-id'] !== undefined).map((one) => one.attrs['data-section-id']!);
    const frame = { design: design.value, content: content.value, mode: 'edit' as const };
    const hover = parse(render(<SectionControls oneBar={false} {...frame} />));
    expect(bars(hover)).toEqual(['header', 'hero', 'faq', 'contact', 'footer']);
    expect(all(hover, (one) => (one.attrs.class ?? '').includes('b-sec-float'))).toHaveLength(5);
    const phone = parse(render(<SectionControls oneBar {...frame} />));
    expect(all(phone, (one) => (one.attrs.class ?? '').includes('b-sec-float'))).toHaveLength(0);
    // The one bar is the section's that is nearest the top of the frame, which is known once the frame is measured: there is never more than one.
    expect(bars(phone).length).toBeLessThanOrEqual(1);
  });

  it('every icon of the step has its drawing: each of its `use` points at a symbol the page holds', () => {
    expect(missingSymbols(page())).toEqual([]);
    // Known-bad: an icon drawn with no sprite beside it is reported.
    expect(missingSymbols(parse(render(<Icon name="star" />)))).toEqual(['#i-star']);
  });

  it('the caret of the lists that open (the theme, a section to add) is drawn by the toolbar row itself', () => {
    const root = page();
    // Two lists open from the row, and both show a caret that points at the drawing the row holds.
    expect(all(root, (one) => one.name === 'use' && one.attrs.href === '#i-chevron-right')).toHaveLength(2);
    expect(all(root, (one) => one.name === 'symbol' && one.attrs.id === 'i-chevron-right')).toHaveLength(1);
    // The row alone, mounted without the preview: its carets still have their drawing.
    const row = parse(render(<Toolbar />));
    expect(missingSymbols(row)).toEqual([]);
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
  const height = 600;
  const page = [rect('header', 0, 80), rect('hero', 80, 500), rect('faq', 580, 200), rect('contact', 780, 400), rect('footer', 1180, 300)];
  const scrolled = (by: number) => page.map((one) => ({ ...one, top: one.top - by }));

  it('with a pointer that can hover, a bar floats over the top corner of its section, and never leaves the frame', () => {
    expect(barTop(rect('a', 0, 100), height)).toBe(BAR_INSET);
    expect(barTop(rect('b', 100, 100), height)).toBe(100 + BAR_INSET);
    // A section whose top left the frame: its bar waits at the top corner of the frame.
    expect(barTop(rect('c', -200, 500), height)).toBe(BAR_INSET);
    // A section that begins at the bottom edge: its bar stays inside the frame.
    expect(barTop(rect('d', 590, 200), height)).toBe(height - BAR_HEIGHT - BAR_INSET);
  });

  it('a section that is wholly out of the frame has no bar, and a frame too short for a bar keeps it at its top', () => {
    expect(barTop(rect('above', -300, 100), height)).toBeUndefined();
    expect(barTop(rect('below', 600, 100), height)).toBeUndefined();
    expect(barTop(rect('a', 0, 100), 20)).toBe(BAR_INSET);
  });

  it('on a phone, the one bar is for the section whose top is nearest the top of the frame, above it or below it', () => {
    expect(nearestSection(page)).toBe('header');
    expect(nearestSection(scrolled(41))).toBe('hero');
    expect(nearestSection(scrolled(600))).toBe('faq');
    // Near the end of the page the last section is the nearer one, though the one before it still covers the top.
    expect(nearestSection(scrolled(1090))).toBe('footer');
    expect(nearestSection([])).toBeUndefined();
    // A site's header sticks to the top of the frame, and is always as near as can be: once the frame is scrolled past half of it, it is passed over.
    expect(nearestSection([rect('header', 0, 80), rect('hero', 79, 500), rect('faq', 579, 200)])).toBe('header');
    expect(nearestSection([rect('header', 0, 80), rect('hero', 39, 500), rect('faq', 539, 200)])).toBe('hero');
    // A section brought to the very top of the frame is as near as the header that sticks there: the section wins.
    expect(nearestSection([rect('header', 0, 80), rect('hero', -620, 620), rect('faq', 0, 200)])).toBe('faq');
  });
});

// The name of every section type is a word a visitor reads, so none is empty: the bars and the list of sections to
// add are named from them.
it('every section type has a name', () => {
  for (const type of SECTION_TYPES) expect(SECTION_NAMES[type].trim()).not.toBe('');
});
