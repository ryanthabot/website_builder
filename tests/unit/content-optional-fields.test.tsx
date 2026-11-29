import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { writeAt } from '../../src/builder/content/FieldEditor';
import { BESIDE_A_LIST, besideAfter, besideOf, isBeside } from '../../src/builder/content/ListEditor';
import { ContentStep, patchContent } from '../../src/builder/pages/ContentStep';
import { PhotosStep, readyToReview } from '../../src/builder/pages/PhotosStep';
import { ruleExamples } from '../../src/builder/blank';
import { content, design, examples } from '../../src/builder/state';
import { rootedPath, sectionProgress } from '../../src/builder/content/SectionForm';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { validateContent } from '../../src/site/spec/validate';
import { all, decode, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * Issue #217, the wording step. The six optional names of the content format are drawn from their rules (B.2), as every
 * field is: a Date under each paragraph of the story, the Owner's name, a Group under each item of the features, and a
 * list of Places with the fields of a place. The two photographs (a step's, a location's) are the photos step's.
 *
 * Read here from the markup, as `content-step.test.tsx` reads the step: each field is a control under its label, a typed
 * value reads back as text, an empty field is allowed, the list of what is missing asks for none of them, every control
 * is one the tool's stylesheet gives 44px, and a date stays with its paragraph when the paragraph moves.
 */

/** A value with a quote and a tag in it, as a visitor may type one. */
const TYPED = '<b>Ada</b> & "co"';

/** The design of every reading: the reference header and footer, and the four sections that waited for a field. */
const withFields = (): Design => ({
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'about', type: 'about', layout: 5 },
    { id: 'process', type: 'process', layout: 10 },
    { id: 'features', type: 'features', layout: 6 },
    { id: 'location', type: 'location', layout: 9 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
});

/** How the step writes one field: the business under `site`, a section under its id. */
const patched = (current: Content, where: string, value: unknown): Content =>
  where.startsWith('site.') ? (writeAt(current, where, value) as Content) : { ...current, sections: writeAt(current.sections, where, value) as Content['sections'] };

const page = (): Markup => parse(render(<ContentStep />));
const photos = (): Markup => parse(render(<PhotosStep />));
/** The form of one section of the wording step, by the name the section is given. */
const form = (root: Markup, name: string): Markup => roles(root, 'group').find((one) => named(one) === name)!;
/** The controls a form holds, in order, by the label a reader is given for each. */
const controls = (root: Markup): string[] => all(root, (one) => ['input', 'textarea', 'select'].includes(one.name)).map((one) => `${one.name}:${named(one, root)}`);
const fields = (root: Markup): string[] => all(root, (one) => one.attrs['data-field'] !== undefined).map((one) => one.attrs['data-field']!);
/** What the step says is still needed, for each form. */
const needed = (): Record<string, string[]> => Object.fromEntries(sectionProgress(content.value, design.value).map((row) => [row.id, row.needed]));

beforeEach(() => {
  design.value = withFields();
  content.value = patched(ruleExamples(design.value), 'site.businessName', 'Northside Café');
  examples.value = patched(ruleExamples(design.value), 'site.businessName', '');
});

describe('the wording step draws the six names from their rules', () => {
  it('gives every section its group: the four that waited for a field among them', () => {
    expect(roles(page(), 'group').map(named)).toEqual(['Your business', 'Header', 'About', 'How it works', 'Features', 'Location', 'Footer']);
  });

  it("puts a Date under each paragraph, a text field with its hint as the placeholder and nothing in it", () => {
    const about = form(page(), 'About');
    // The fields that are not in a list come first, in the order of the rules; then the lists, a date under its paragraph.
    expect(fields(about).slice(0, 2)).toEqual(['heading', 'ownerName']);
    expect(fields(about).indexOf('dates.0')).toBe(fields(about).indexOf('paragraphs.0') + 1);
    const [date] = labelled(about, 'Date', true);
    expect(labelled(about, 'Date', true)).toHaveLength(1);
    expect(date!.name).toBe('input');
    expect(date!.attrs.type).toBe('text');
    expect(date!.attrs.placeholder).toBe('Year, month and day');
    expect(date!.attrs.maxlength).toBe('20');
    expect(date!.attrs.value ?? '').toBe('');
    expect(date!.attrs.id).toBe('f-about-dates-0');
    // A list of dates is never a list of its own: there is no "Add a date".
    expect(roles(about, 'button').map(named)).not.toContain('Add a date');
    expect(isBeside('dates')).toBe(true);
    expect(BESIDE_A_LIST.dates).toBe('paragraphs');
  });

  it('shows a date as the visitor typed it, until it is a date and after, and never corrects it', () => {
    for (const typed of ['Marc', 'March 2012', '2012-03-14', 'soon', ' 14 mar 2012 ']) {
      content.value = patched(content.value, 'about.dates', [typed]);
      const field = labelled(form(page(), 'About'), 'Date', true)[0]!;
      expect(decode(field.attrs.value!), typed).toBe(typed);
    }
    // An empty date is taken away altogether, and the field is empty again.
    content.value = patched(content.value, 'about.dates', ['']);
    expect(labelled(form(page(), 'About'), 'Date', true)[0]!.attrs.value ?? '').toBe('');
    expect(validateContent(content.value, design.value).filter((one) => one.path.startsWith('dates'))).toEqual([]);
  });

  it('adds a paragraph under the last one, and gives it an empty date; a date is never a list of its own', () => {
    content.value = patched(content.value, 'about.dates', ['2012']);
    content.value = patched(content.value, 'about.paragraphs', ['We started with one van.', 'We moved to a workshop.']);
    const about = form(page(), 'About');
    expect(labelled(about, 'Date', true).map((one) => one.attrs.value)).toEqual(['2012', '']);
    // Each date stands under its own paragraph, inside the paragraph's item and after its textarea.
    const items = all(about, (one) => one.attrs.class === 'b-item' && all(one, (two) => two.attrs['data-field'] === 'paragraphs.0' || two.attrs['data-field'] === 'paragraphs.1').length > 0);
    expect(items).toHaveLength(2);
    expect(items.map((item) => all(item, (one) => one.attrs['data-field'] !== undefined).map((one) => one.attrs['data-field']))).toEqual([['paragraphs.0', 'dates.0'], ['paragraphs.1', 'dates.1']]);
  });

  it("puts the Owner's name under the story: a text field with its hint, empty until the visitor types", () => {
    const about = form(page(), 'About');
    const [owner] = labelled(about, "Owner's name", true);
    expect(labelled(about, "Owner's name", true)).toHaveLength(1);
    expect(owner!.name).toBe('input');
    expect(owner!.attrs.placeholder).toBe('Your name, as the owner signs it');
    expect(owner!.attrs.maxlength).toBe('60');
    expect(owner!.attrs.value ?? '').toBe('');
    // The label names one control alone: no other field of the page is found for it.
    expect(controls(page()).filter((one) => one.endsWith(":Owner's name"))).toEqual(["input:Owner's name"]);
  });

  it('puts a Group under each item of the features, with the hint of a group', () => {
    content.value = patched(content.value, 'features.items', [{ icon: 'check', title: 'Dust sheets down' }, { icon: 'check', title: 'Clean up after', group: 'At your home' }]);
    const features = form(page(), 'Features');
    expect(labelled(features, 'Group', true).map((one) => one.attrs.value ?? '')).toEqual(['', 'At your home']);
    expect(decode(labelled(features, 'Group', true)[0]!.attrs.placeholder!)).toBe('Such as "At your home"');
    expect(labelled(features, 'Group', true)[0]!.attrs.maxlength).toBe('40');
    // With no item there is no group to fill, and the list says so in its own words.
    content.value = patched(content.value, 'features.items', []);
    expect(labelled(form(page(), 'Features'), 'Group', true)).toHaveLength(0);
    expect(needed().features!.join(' ')).not.toMatch(/group/i);
  });

  it("offers a list of Places, and a place's fields once one is added: its name, its address and the way there, and the rows of its hours", () => {
    const empty = form(page(), 'Location');
    expect(roles(empty, 'button').map(named)).toContain('Add a place');
    expect(labelled(empty, 'Place name', true)).toHaveLength(0);
    content.value = patched(content.value, 'location.places', [{ name: 'Bakertown', address: '4 Mill Lane, Bakertown', hours: [{ days: 'Monday to Friday', time: '9 to 5' }] }]);
    const location = form(page(), 'Location');
    // The fields of the place follow those of the section, and a row of its hours comes with the place.
    expect(fields(location)).toEqual(['heading', 'showAddress', 'showHours', 'note', 'directionsUrl', 'places.0.name', 'places.0.address', 'places.0.directionsUrl', 'places.0.hours.0.days', 'places.0.hours.0.time']);
    expect(labelled(location, 'Place name', true).map((one) => one.attrs.value)).toEqual(['Bakertown']);
    expect(labelled(location, 'Place address', true).map((one) => one.attrs.value)).toEqual(['4 Mill Lane, Bakertown']);
    expect(labelled(location, 'Directions link', true).map((one) => one.attrs.placeholder)).toEqual(['https://']);
    expect(labelled(location, 'Days', true).map((one) => one.attrs.value)).toEqual(['Monday to Friday']);
    expect(labelled(location, 'Hours', true).map((one) => one.attrs.value)).toEqual(['9 to 5']);
    expect(roles(location, 'button').map(named)).toContain('Add a row');
    // The way there of the section itself is still its own field, with its own label.
    expect(labelled(location, 'Link for directions', true)).toHaveLength(1);
  });

  it('writes each field where it stands in the whole wording, and nowhere else', () => {
    expect(rootedPath('about', 'dates.0')).toBe('about.dates.0');
    const before = content.value;
    const worded = patchContent(before, 'about.dates.0', '2012');
    expect((worded.sections.about as { dates?: string[] }).dates).toEqual(['2012']);
    expect(worded.sections.location).toBe(before.sections.location);
    const placed = patchContent(worded, 'location.places.0.name', 'Bakertown');
    expect((placed.sections.location as { places?: { name?: string }[] }).places).toEqual([{ name: 'Bakertown' }]);
    // Before either was written, each list was there and empty, as every list of a blank design is.
    expect((before.sections.location as { places?: unknown[] }).places).toEqual([]);
    expect((before.sections.about as { dates?: unknown[] }).dates).toEqual([]);
  });
});

describe('what a visitor types is text', () => {
  it('in each of the new fields: the value reads back as it was typed, and it makes no element', () => {
    content.value = patched(content.value, 'about.ownerName', TYPED);
    content.value = patched(content.value, 'about.dates', [TYPED]);
    content.value = patched(content.value, 'features.items', [{ icon: 'check', title: 'Dust sheets down', group: TYPED }]);
    content.value = patched(content.value, 'location.places', [{ name: TYPED, address: TYPED }]);
    const root = page();
    const written = [labelled(form(root, 'About'), "Owner's name", true)[0]!, labelled(form(root, 'About'), 'Date', true)[0]!, labelled(form(root, 'Features'), 'Group', true)[0]!, labelled(form(root, 'Location'), 'Place name', true)[0]!, labelled(form(root, 'Location'), 'Place address', true)[0]!];
    for (const field of written) {
      // In an attribute "<", "&" and a quote are written as entities, so nothing in the value can open a tag or end the value.
      expect(field.attrs.value, field.attrs.id).not.toContain('<');
      expect(decode(field.attrs.value!), field.attrs.id).toBe(TYPED);
    }
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
  });

  it('a name with markup in it is shown as text, in the value of its field and as no element', () => {
    content.value = patched(content.value, 'location.places', [{ name: '<b>Bakertown</b>' }]);
    const root = page();
    const field = labelled(form(root, 'Location'), 'Place name', true)[0]!;
    // In an attribute "<" and "&" are written as entities, so nothing in the value can open a tag.
    expect(field.attrs.value).not.toContain('<');
    expect(decode(field.attrs.value!)).toBe('<b>Bakertown</b>');
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
    expect(text(root)).not.toContain('Bakertown');
  });
});

describe('the list of what is missing', () => {
  it('asks for none of the six names while each is blank, and the step is finished without them', () => {
    content.value = patched(content.value, 'features.items', [{ icon: 'check', title: 'Dust sheets down' }, { icon: 'check', title: 'A clean home' }, { icon: 'check', title: 'A fixed price' }]);
    content.value = patched(content.value, 'location.places', [{}]);
    const missing = needed();
    expect(missing.about).toEqual([]);
    expect(missing.process).toEqual([]);
    expect(missing.features).toEqual([]);
    expect(missing.location).toEqual([]);
    expect(sectionProgress(content.value, design.value).every((row) => row.finished)).toBe(true);
    expect(readyToReview(content.value, design.value)).toBe(true);
    expect(text(roles(page(), 'status')[0]!)).toBe('Your wording is complete.');
  });

  it('asks for a date that is no date, in the words of the check, and for nothing else of the six', () => {
    content.value = patched(content.value, 'about.dates', ['soon']);
    expect(needed().about).toEqual(['Date is a year (2012), a year and a month (2012-03) or a full date (2012-03-14).']);
    expect(sectionProgress(content.value, design.value).find((row) => row.id === 'about')!.finished).toBe(false);
  });
});

describe('the photographs are the photos step', () => {
  it("the wording step holds no photo field of a step or of a place, and the photos step holds both", () => {
    expect(text(page())).not.toContain('photos cannot be added yet');
    const step = photos();
    // The business, for its logo; the story, for its photo; the steps and the location for the two fields of issue #217.
    expect(roles(step, 'group').map(named)).toEqual(['Your business', 'About', 'How it works', 'Location']);
    // The logo, the photo of the story, two steps and one location: one photograph each.
    expect(text(step).split('photos cannot be added yet').length - 1).toBe(5);
    expect(roles(step, 'textbox')).toHaveLength(0);
    expect(labelled(step, 'Business name')).toHaveLength(0);
  });
});

describe('a date stays with its paragraph', () => {
  it('the list beside another after a move: the same move at the same place, and a place with no date stays empty', () => {
    const dates = ['2012', '2014-03'];
    // A move changes two neighbouring places. The first paragraph moves down under the second, and each date goes with
    // its paragraph.
    expect(besideAfter(dates, 2, 0, 'down')).toEqual(['2014-03', '2012']);
    // The second moves up: the same two places change.
    expect(besideAfter(dates, 2, 1, 'up')).toEqual(['2014-03', '2012']);
    // A paragraph with no date changes places with one that has a date, and the date goes with its paragraph.
    expect(besideAfter(['2012', '2014-03', ''], 3, 1, 'down')).toEqual(['2012', '', '2014-03']);
    // ... and the empty place the other leaves at the end is left out.
    expect(besideAfter(['', '2014-03'], 2, 1, 'up')).toEqual(['2014-03']);
    // A move that is not one, the last paragraph down, changes nothing.
    expect(besideAfter(dates, 2, 1, 'down')).toEqual(dates);
    // Nothing of the list given is changed.
    expect(dates).toEqual(['2012', '2014-03']);
  });

  it('after a removal the dates after it come back one place, and the empty places at the end are left out', () => {
    expect(besideAfter(['2012', '2014-03'], 2, 0, 'remove')).toEqual(['2014-03']);
    expect(besideAfter(['2012', '2014-03', ''], 3, 1, 'remove')).toEqual(['2012']);
    expect(besideAfter(['2012'], 1, 0, 'remove')).toEqual([]);
    // An empty date in the middle stays, so the dates after it keep their paragraphs.
    expect(besideAfter(['2012', '', '2018'], 3, 0, 'remove')).toEqual(['', '2018']);
  });

  it('after a paragraph is added nothing moves, and a date with no paragraph at its number is left out', () => {
    expect(besideAfter(['2012', '2014-03'], 2, 2, 'add')).toEqual(['2012', '2014-03']);
    expect(besideAfter(['2012', '2014-03', '2018'], 2, 2, 'add')).toEqual(['2012', '2014-03']);
    // Where nothing stood beside the list and nothing does now, nothing is written.
    expect(besideAfter([], 2, 2, 'add')).toEqual([]);
    expect(besideAfter([undefined, null], 2, 2, 'add')).toEqual([]);
    // The reading says a list that keeps a date at the place of the paragraph that left.
    expect(besideAfter(['2012', '2014-03'], 2, 0, 'remove')).not.toEqual(['2012', '2014-03']);
  });

  it('finds the list beside another where one stands beside it, and nothing elsewhere', () => {
    const lists = { paragraphs: { min: 1, max: 3 }, dates: { min: 0, max: 3 }, items: { min: 0, max: 3 } };
    expect(besideOf('paragraphs', lists, { paragraphs: ['One van.'], dates: ['2012'] })).toEqual({ name: 'dates', items: ['2012'] });
    expect(besideOf('paragraphs', lists, { paragraphs: ['One van.'] })).toEqual({ name: 'dates', items: [] });
    expect(besideOf('paragraphs', lists, { dates: 'not a list' })).toEqual({ name: 'dates', items: [] });
    expect(besideOf('items', lists, {})).toBeUndefined();
    expect(besideOf('dates', lists, {})).toBeUndefined();
    expect(besideOf('paragraphs', { paragraphs: lists.paragraphs }, {})).toBeUndefined();
  });

  it('draws each date under its paragraph, from the list beside the paragraphs', () => {
    content.value = patched(content.value, 'about.paragraphs', ['One van.', 'A workshop.', 'A second van.']);
    content.value = patched(content.value, 'about.dates', ['', '2014-03']);
    const about = form(page(), 'About');
    expect(labelled(about, 'Date', true).map((one) => one.attrs.value ?? '')).toEqual(['', '2014-03', '']);
  });
});

// ---------- Every control is the tool's own ----------

const ROOT = process.cwd();
const cssOf = (path: string): string => readFileSync(`${ROOT}/${path}`, 'utf8');

/** The `min-height` a stylesheet gives a selector, by a rule written on it alone or in a list. */
function minHeightOf(css: string, selector: string): string | undefined {
  let found: string | undefined;
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(selector)) return;
    for (const node of rule.nodes) if (node.type === 'decl' && node.prop === 'min-height') found = node.value.trim();
  });
  return found;
}

/** Every class a stylesheet names in one of its selectors. */
function classesIn(css: string): Set<string> {
  const out = new Set<string>();
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) for (const found of selector.matchAll(/\.([a-zA-Z0-9_-]+)/g)) out.add(found[1]!);
  });
  return out;
}

describe('every control of the new fields is the tool\'s own', () => {
  it('is a field input or a tool button, each of 44px at least by the tool\'s stylesheet, and wears a class the stylesheet knows', () => {
    content.value = patched(content.value, 'features.items', [{ icon: 'check', title: 'Dust sheets down' }]);
    content.value = patched(content.value, 'location.places', [{ name: 'Bakertown', hours: [{ days: 'Monday', time: '9 to 5' }] }]);
    const root = page();
    const tool = cssOf('src/builder/tool/tool.css');
    const known = classesIn(tool);
    /** Whether a field is one of the six names', by where it stands. */
    const isNew = (path: string | undefined): boolean => path !== undefined && /^(dates\.\d+|ownerName|items\.\d+\.group|places\.\d+([.-]|$))/.test(path);
    /** The controls of the new fields: those of the fields themselves, the tools of the items that hold one, and the buttons that add such an item. */
    const newFields = all(root, (one) => isNew(one.attrs['data-field']));
    const newItems = all(root, (one) => one.attrs.class === 'b-item' && all(one, (two) => isNew(two.attrs['data-field'])).length > 0);
    const adders = all(root, (one) => one.name === 'button' && /^Add a (place|paragraph|item|row)$/.test(named(one)));
    const controls = [...newFields.flatMap((field) => all(field, (one) => ['input', 'textarea'].includes(one.name))), ...newItems.flatMap((item) => all(item, (one) => one.name === 'button')), ...adders];
    const wrong: string[] = [];
    for (const control of controls) {
      const name = named(control, root);
      if (control.name === 'button') {
        if (!control.attrs.class.split(/\s+/).includes('b-btn')) wrong.push(`the button "${name}" is no button of the tool`);
      } else {
        const parent = all(root, (one) => one.children.includes(control))[0];
        if (parent?.attrs.class !== 'b-field') wrong.push(`the field "${name}" is not inside a field of the tool`);
      }
      if ('style' in control.attrs) wrong.push(`"${name}" carries a style of its own`);
      for (const class_ of (control.attrs.class ?? '').split(/\s+/).filter(Boolean)) if (!known.has(class_)) wrong.push(`the class "${class_}" of "${name}" is in no rule of the tool's stylesheet`);
    }
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the new fields, the tools of their items and the buttons that add one.
    expect(newFields.map((one) => one.attrs['data-field'])).toEqual(expect.arrayContaining(['dates.0', 'ownerName', 'items.0.group', 'places.0.name', 'places.0.hours.0.days']));
    expect(newItems.length).toBeGreaterThanOrEqual(4);
    expect(adders.map(named)).toEqual(expect.arrayContaining(['Add a place', 'Add a row']));
    expect(controls.length).toBeGreaterThan(20);
    // The stylesheet gives the tool's least height to a field's input and textarea and to a button, and that height is 44px.
    for (const selector of ['.b-field > input', '.b-field > textarea', '.b-btn']) expect(minHeightOf(tool, selector), selector).toBe('var(--b-tap)');
    expect(cssOf('src/builder/tool/tokens.css')).toMatch(/--b-tap: 44px;/);
    // The reading says a control outside a field.
    expect(minHeightOf('.b-other > input { min-height: 1px; }', '.b-field > input')).toBeUndefined();
  });
});
