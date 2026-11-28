import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { ApiError } from '../../src/shared/api';
import { BUTTON_LABEL_MAX, ButtonEditor, targetOptions } from '../../src/builder/content/ButtonEditor';
import { FieldEditor, FormContext, type FormScope } from '../../src/builder/content/FieldEditor';
import { IconPicker } from '../../src/builder/content/IconPicker';
import { ListEditor, moveItem, removeAllowed, removeItem } from '../../src/builder/content/ListEditor';
import { priceOf } from '../../src/builder/content/PriceEditor';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { QUALITIES, THUMB_MAX_BYTES, photoOf, preparePhoto, type Encoder } from '../../src/builder/photos/process';
import { sentenceFor } from '../../src/builder/pages/SendStep';
import { DRAFT_DAYS } from '../../src/builder/state/draft';
import { content, design } from '../../src/builder/state';
import { ICON_NAMES } from '../../src/site/icons';
import type { Design } from '../../src/site/spec/design';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { all, labelled, named, parse, roles, text, type Markup } from './builder-markup';
import { readPlan, section } from './plan-read';

/**
 * The phone and accessibility pass of Task 3.8, for what a unit test can hold (issue #226, rule 7): the controls of
 * the wording step that no test held (where a button may go, the price editor, the icon picker, a list's move, remove
 * and maximum), the thumbnail the page writes again while it is over what the server takes, and the days the page
 * keeps a draft, which are the server's. The rest of the pass is in tests/e2e/phone.spec.ts and tests/e2e/journey.spec.ts.
 */

const SERVER = 'The server wrote this.';

// The form is drawn from the state of a blank design, as the wording step draws it.
beforeEach(() => {
  design.value = blankDesign();
  content.value = ruleExamples(design.value);
});

/** A form that writes down what each control patches. */
function form(): FormScope & { patched: [string, unknown][] } {
  const patched: [string, unknown][] = [];
  return { patched, onPatch: (path, value) => void patched.push([path, value]), examples: {}, design: design.value, site: content.value.site, key: 'hero', faults: {} };
}
/** One field, drawn as the wording step draws it: the editor its rule asks for. */
const drawn = (scope: FormScope, rule: FieldRule, value: unknown): Markup =>
  parse(render(<FormContext.Provider value={scope}><FieldEditor rule={rule} path={rule.path} value={value} /></FormContext.Provider>)).children[0]!;

describe('where a button may go', () => {
  const blank = blankDesign();

  it('is every section of the page by its name, in the order of the page', () => {
    expect(targetOptions(blank, { businessName: '' })).toEqual([
      { value: '#header', label: 'Header' },
      { value: '#hero', label: 'Hero' },
      { value: '#faq', label: 'FAQ' },
      { value: '#contact', label: 'Contact and booking' },
      { value: '#footer', label: 'Footer' },
    ]);
  });

  it('numbers a type that is on the page more than once, and leaves the others as they are', () => {
    const twice: Design = { ...blank, sections: [...blank.sections.slice(0, 4), { id: 'offers', type: 'offers', layout: 1 }, { id: 'offers-2', type: 'offers', layout: 1 }, blank.sections[4]!] };
    const options = targetOptions(twice, { businessName: '' });
    expect(options.filter((one) => one.label.startsWith('Offers'))).toEqual([
      { value: '#offers', label: 'Offers (1)' },
      { value: '#offers-2', label: 'Offers (2)' },
    ]);
    expect(options.filter((one) => !one.label.startsWith('Offers')).map((one) => one.label)).toEqual(['Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
  });

  it('offers the phone number and the email address only once they are typed, trimmed, each with its own scheme', () => {
    expect(targetOptions(blank, { businessName: '', phone: '   ', email: '' }).map((one) => one.label)).not.toContain('Phone number');
    expect(targetOptions(blank, { businessName: '', phone: ' +1 555 0100 ', email: ' jo@example.com ' }).slice(5)).toEqual([
      { value: 'tel:+1 555 0100', label: 'Phone number' },
      { value: 'mailto:jo@example.com', label: 'Email address' },
    ]);
  });

  it('are the options of the button editor, "Choose" first, and a target that is none of them is kept', () => {
    const scope = form();
    const rule: FieldRule = { path: 'primaryButton', kind: 'interface', type: 'button', label: 'Main button', example: 'Get a quote', required: true };
    const known = drawn(scope, rule, { label: 'Get a quote', target: '#hero' });
    const select = all(known, (one) => one.name === 'select')[0]!;
    expect(all(select, (one) => one.name === 'option').map((one) => [one.attrs.value, text(one)])).toEqual([
      ['', 'Choose'],
      ['#header', 'Header'],
      ['#hero', 'Hero'],
      ['#faq', 'FAQ'],
      ['#contact', 'Contact and booking'],
      ['#footer', 'Footer'],
    ]);
    expect(all(select, (one) => one.name === 'option' && 'selected' in one.attrs).map((one) => one.attrs.value)).toEqual(['#hero']);
    // A web address a starting design gave is not one of the choices, and is not lost.
    const kept = drawn(scope, rule, { label: 'More', target: 'https://example.com/' });
    expect(all(kept, (one) => one.name === 'option').map((one) => one.attrs.value)).toEqual(['https://example.com/', '', '#header', '#hero', '#faq', '#contact', '#footer']);
    expect(all(kept, (one) => one.name === 'option').map((one) => text(one)).slice(0, 2)).toEqual(['https://example.com/', 'Choose']);
  });

  it('counts the words on a button to the most it may hold, and names its two controls', () => {
    const rule: FieldRule = { path: 'primaryButton', kind: 'interface', type: 'button', label: 'Main button', example: 'Get a quote', required: true };
    const root = drawn(form(), rule, { label: 'x'.repeat(BUTTON_LABEL_MAX), target: '#hero' });
    const words = labelled(root, 'Main button: words on it', true)[0]!;
    expect(words.attrs.maxlength).toBe(String(BUTTON_LABEL_MAX));
    expect(words.attrs.value).toBe('x'.repeat(BUTTON_LABEL_MAX));
    expect(text(all(root, (one) => one.name === 'span' && one.attrs.class === 'b-count')[0]!)).toBe(`${BUTTON_LABEL_MAX}/${BUTTON_LABEL_MAX}`);
    expect(labelled(root, 'Main button: where it goes', true)[0]!.name).toBe('select');
  });

  it('for a link that goes somewhere alone, draws no field for words', () => {
    const rule: FieldRule = { path: 'links.*.target', kind: 'interface', type: 'target', label: 'Link', example: '#hero' };
    const target = drawn(form(), rule, '#hero');
    expect(labelled(target, 'words on it')).toHaveLength(0);
    expect(labelled(target, 'Link: where it goes', true)[0]!.name).toBe('select');
    // And drawn with ButtonEditor itself, the editor is the same.
    const direct = parse(render(<ButtonEditor id="x" rule={rule} value={{ label: '', target: '#faq' }} design={design.value} site={content.value.site} targetOnly onPatch={() => undefined} />));
    expect(labelled(direct, 'words on it')).toHaveLength(0);
    expect(all(direct, (one) => one.name === 'option' && 'selected' in one.attrs).map((one) => one.attrs.value)).toEqual(['#faq']);
  });
});

describe('the price editor', () => {
  const rule: FieldRule = { path: 'price', kind: 'fact', type: 'price', label: 'Price' };
  const CHOICES = ['A price', 'A range', 'From', 'Priced on request'];

  it('keeps what was typed when the choice changes, and gives each choice the shape it needs', () => {
    expect(priceOf('fixed', undefined)).toEqual({ kind: 'fixed', amount: '' });
    expect(priceOf('range', undefined)).toEqual({ kind: 'range', low: '', high: '' });
    expect(priceOf('quote', undefined)).toEqual({ kind: 'quote' });
    expect(priceOf('range', { kind: 'fixed', amount: '12' })).toEqual({ kind: 'range', low: '12', high: '' });
    expect(priceOf('fixed', { kind: 'range', low: '10', high: '20' })).toEqual({ kind: 'fixed', amount: '10' });
    expect(priceOf('from', { kind: 'range', low: '10', high: '20' })).toEqual({ kind: 'from', amount: '10' });
    // The top of a range is kept while the choice is a range again.
    expect(priceOf('range', { kind: 'range', low: '10', high: '20' })).toEqual({ kind: 'range', low: '10', high: '20' });
  });

  it('draws four choices, and only the inputs of the one chosen', () => {
    const fixed = drawn(form(), rule, { kind: 'fixed', amount: '12' });
    expect(fixed.name).toBe('fieldset');
    expect(text(all(fixed, (one) => one.name === 'legend')[0]!)).toBe('Price');
    expect(roles(fixed, 'radio').map((one) => named(one, fixed))).toEqual(CHOICES);
    expect(roles(fixed, 'radio').filter((one) => 'checked' in one.attrs).map((one) => named(one, fixed))).toEqual(['A price']);
    expect(all(fixed, (one) => one.name === 'input' && one.attrs.type === 'text').map((one) => one.attrs['aria-label'])).toEqual(['Price: amount']);
    const range = drawn(form(), rule, { kind: 'range', low: '10', high: '20' });
    expect(all(range, (one) => one.name === 'input' && one.attrs.type === 'text').map((one) => [one.attrs['aria-label'], one.attrs.value])).toEqual([['Price: from', '10'], ['Price: to', '20']]);
    const quote = drawn(form(), rule, { kind: 'quote' });
    expect(all(quote, (one) => one.name === 'input' && one.attrs.type === 'text')).toHaveLength(0);
    expect(roles(quote, 'radio').filter((one) => 'checked' in one.attrs).map((one) => named(one, quote))).toEqual(['Priced on request']);
  });

  it('takes as digits only, with a name a reader hears for each amount', () => {
    const from = drawn(form(), rule, { kind: 'from', amount: '9' });
    const input = all(from, (one) => one.name === 'input' && one.attrs.type === 'text')[0]!;
    expect([input.attrs.inputmode, input.attrs.maxlength, input.attrs['aria-label']]).toEqual(['decimal', '9', 'Price: amount']);
  });

  it('has a way to take the price away only where none is needed, and says what it removes', () => {
    const optional: FieldRule = { ...rule, required: false };
    const root = drawn(form(), optional, { kind: 'fixed', amount: '12' });
    expect(roles(root, 'button').map((one) => named(one))).toEqual(['Remove the price']);
    // A price the rules need has no way to be taken away.
    expect(roles(drawn(form(), { ...rule, required: true }, { kind: 'fixed', amount: '12' }), 'button')).toHaveLength(0);
    expect(roles(drawn(form(), optional, undefined), 'button')).toHaveLength(0);
  });

  it('is drawn for a rule of the library: a price of the pricing section', () => {
    const price = SECTION_RULES.pricing.fields.find((one) => one.type === 'price');
    expect(price?.path).toBe('plans.*.price');
    const root = drawn(form(), { ...price!, path: 'plans.0.price' }, { kind: 'fixed', amount: '25' });
    expect(root.attrs['data-field']).toBe('plans.0.price');
    expect(all(root, (one) => one.name === 'input' && one.attrs.type === 'text')).toHaveLength(1);
  });
});

describe('the icon picker', () => {
  const rule: FieldRule = { path: 'icon', kind: 'interface', type: 'icon', label: 'Icon', example: 'check' };

  it('is a radio group named by its label, with one radio for each icon of the library, the chosen one checked', () => {
    const root = drawn(form(), rule, 'star');
    const group = all(root, (one) => one.attrs.role === 'radiogroup')[0]!;
    expect(group.attrs['aria-labelledby']).toBeDefined();
    expect(text(all(root, (one) => one.attrs.id === group.attrs['aria-labelledby'])[0]!)).toBe('Icon');
    const radios = all(group, (one) => one.name === 'input' && one.attrs.type === 'radio');
    expect(radios.map((one) => one.attrs.value)).toEqual([...ICON_NAMES]);
    expect(radios.filter((one) => 'checked' in one.attrs).map((one) => one.attrs.value)).toEqual(['star']);
    expect(new Set(radios.map((one) => one.attrs.name)).size).toBe(1);
    // Each choice says the icon's name, so a reader of the page hears what it is.
    expect(all(group, (one) => one.name === 'label').map((one) => text(one))).toEqual([...ICON_NAMES]);
    expect(ICON_NAMES.length).toBeGreaterThan(10);
  });

  it('is marked when a save the server refused named it, and nothing is chosen when the value is none', () => {
    const scope = form();
    scope.faults[rule.path] = { id: 'the-fault', text: 'Change this and try again.' };
    const root = drawn(scope, rule, undefined);
    const group = all(root, (one) => one.attrs.role === 'radiogroup')[0]!;
    expect([group.attrs['aria-invalid'], group.attrs['aria-describedby']]).toEqual(['true', 'the-fault']);
    expect(all(group, (one) => 'checked' in one.attrs)).toHaveLength(0);
    expect(text(root)).toContain('Change this and try again.');
  });

  it('is drawn for a rule of the library, and names what it chose', () => {
    const icon = SECTION_RULES.features.fields.find((one) => one.type === 'icon');
    expect(icon?.path).toBe('items.*.icon');
    const patched: unknown[] = [];
    const scope = { ...form(), onPatch: (_path: string, value: unknown) => void patched.push(value) };
    const root = parse(render(<FormContext.Provider value={scope}><IconPicker id="i" rule={icon!} value="leaf" onChoose={(name) => patched.push(name)} /></FormContext.Provider>));
    expect(all(root, (one) => one.attrs.role === 'radiogroup')[0]!.attrs['aria-labelledby']).toBe('i-label');
    expect(text(root)).toContain('leaf');
  });
});

describe('a list: move, remove, and the most it may hold', () => {
  const rule = SECTION_RULES.faq.lists.items!;

  it('is the list of questions of the FAQ, as its rules give it', () => {
    expect(rule).toEqual({ min: 3, max: 12, itemLabel: 'Question' });
  });

  it('moves an item one place up or down, and nowhere when it is at the end', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 9, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], -1, 1)).toEqual(['a', 'b', 'c']);
    // The list given is never changed, and the one it answers is another.
    const items = ['a', 'b'];
    const moved = moveItem(items, 0, 1);
    expect(items).toEqual(['a', 'b']);
    expect(moved).toEqual(['b', 'a']);
    expect(moved).not.toBe(items);
  });

  it('removes the item at a place, and nothing for a place that is not one', () => {
    expect(removeItem(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
    expect(removeItem(['a', 'b', 'c'], 9)).toEqual(['a', 'b', 'c']);
    expect(removeItem(['a', 'b', 'c'], -1)).toEqual(['a', 'b', 'c']);
  });

  it('lets an item be removed above the least, not at it, and again below it, since what is needed is said by the progress of the step', () => {
    expect(removeAllowed(rule.min + 1, rule.min)).toBe(true);
    expect(removeAllowed(rule.min, rule.min)).toBe(false);
    expect(removeAllowed(rule.min - 1, rule.min)).toBe(true);
  });

  /** The list of the FAQ, drawn as the wording step draws it. */
  const list = (items: unknown[]): Markup => {
    const editor = <ListEditor rulePath="items" rule={rule} fields={SECTION_RULES.faq.fields} lists={SECTION_RULES.faq.lists} path="items" value={items} />;
    return parse(render(<FormContext.Provider value={form()}>{editor}</FormContext.Provider>)).children[0]!;
  };
  const add = (root: Markup): Markup => roles(root, 'button').find((one) => named(one).startsWith('Add a'))!;
  const tools = (root: Markup, name: string): Markup[] => roles(root, 'button').filter((one) => named(one) === name);

  it('switches off "Add" at the most, and says the most nowhere else', () => {
    const words = Array.from({ length: rule.max - 1 }, (_, at) => ({ question: `Q${at}`, answer: `A${at}` }));
    expect('disabled' in add(list(words)).attrs).toBe(false);
    expect(named(add(list(words)))).toBe(`Add a ${rule.itemLabel!.toLowerCase()}`);
    const full = list([...words, { question: 'Last', answer: 'A' }]);
    expect('disabled' in add(full).attrs).toBe(true);
    // Nothing is switched off for a value that is not a list: the list is then empty.
    expect('disabled' in add(list('not a list' as unknown as unknown[])).attrs).toBe(false);
  });

  it('moves each item up and down, but not the first up nor the last down, and removes by the rule', () => {
    const atLeast = Array.from({ length: rule.min }, (_, at) => ({ question: `Q${at}`, answer: `A${at}` }));
    const root = list(atLeast);
    expect(all(root, (one) => one.name === 'li')).toHaveLength(rule.min);
    const up = tools(root, 'Move this one up');
    const down = tools(root, 'Move this one down');
    expect(up).toHaveLength(rule.min);
    expect(up.map((one) => 'disabled' in one.attrs)).toEqual([true, ...Array.from({ length: rule.min - 1 }, () => false)]);
    expect(down.map((one) => 'disabled' in one.attrs)).toEqual([...Array.from({ length: rule.min - 1 }, () => false), true]);
    // At its least, nothing is removed; one more, and each can be.
    expect(tools(root, 'Remove this one').map((one) => 'disabled' in one.attrs)).toEqual(Array.from({ length: rule.min }, () => true));
    const more = list([...atLeast, { question: 'More', answer: 'A' }]);
    expect(tools(more, 'Remove this one').map((one) => 'disabled' in one.attrs)).toEqual(Array.from({ length: rule.min + 1 }, () => false));
    const fewer = list(atLeast.slice(1));
    expect(tools(fewer, 'Remove this one').map((one) => 'disabled' in one.attrs)).toEqual(Array.from({ length: rule.min - 1 }, () => false));
  });

  it('names nothing a reader would look a field up by, so the questions are found by "Question" alone', () => {
    const root = list([{ question: 'Q', answer: 'A' }]);
    // No role of its own: a name would be read by `getByLabel` for the item's fields, as "Questions" is for "Question".
    expect(all(root, (one) => one.attrs.role !== undefined)).toHaveLength(0);
    expect(roles(root, 'button').map((one) => named(one))).toEqual(['Move this one up', 'Move this one down', 'Remove this one', 'Add a question']);
    expect(labelled(root, 'Question')).toHaveLength(1);
  });
});

// The server refuses a thumbnail above 300 KB (PR #218). Task 3.5 says a thumbnail is made the same way as the photo:
// written again at a lower quality while the file is over what is allowed.
describe('a thumbnail that is over what the server takes', () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0];
  const file = new Blob([new Uint8Array(JPEG)], { type: 'image/jpeg' });
  /** A browser that writes a master of 1,000 bytes and a thumbnail of the size `thumb` says for a quality. */
  const browser = (thumb: (quality: number) => number) => {
    const writes: { width: number; quality: number }[] = [];
    const encoder: Encoder = {
      decode: async () => ({ width: 4000, height: 3000, close: () => undefined }) as ImageBitmap,
      format: async () => 'image/webp',
      encode: async (_source, width, _height, type, quality) => {
        writes.push({ width, quality });
        return new Blob([new Uint8Array(width <= 320 ? thumb(quality) : 1000)], { type });
      },
    };
    return { encoder, writes };
  };
  const thumbs = (writes: { width: number; quality: number }[]) => writes.filter((one) => one.width <= 320).map((one) => one.quality);

  it('is 300 KB, as the server refuses', () => {
    expect(THUMB_MAX_BYTES).toBe(300 * 1024);
  });

  it('is written once while it fits', async () => {
    const made = browser(() => THUMB_MAX_BYTES);
    const photo = await preparePhoto(file, made.encoder);
    expect(thumbs(made.writes)).toEqual([QUALITIES[0]]);
    expect(photo.thumb.size).toBe(THUMB_MAX_BYTES);
  });

  it('is written again at a lower quality, and stops at the first that fits', async () => {
    const made = browser((quality) => (quality >= 0.8 ? THUMB_MAX_BYTES + 1 : THUMB_MAX_BYTES - 1));
    const photo = await preparePhoto(file, made.encoder);
    expect(thumbs(made.writes)).toEqual([0.82, 0.74]);
    expect(photo.thumb.size).toBe(THUMB_MAX_BYTES - 1);
    // The master is written as before.
    expect(made.writes.filter((one) => one.width > 320).map((one) => one.quality)).toEqual([0.82]);
  });

  it('never goes below the last quality: after four tries the smallest is kept', async () => {
    const made = browser(() => THUMB_MAX_BYTES + 1);
    const photo = await preparePhoto(file, made.encoder);
    expect(thumbs(made.writes)).toEqual([0.82, 0.74, 0.66, 0.6]);
    expect(QUALITIES).toHaveLength(4);
    expect(photo.thumb.size).toBe(THUMB_MAX_BYTES + 1);
  });

  it('is written the same way for a master a draft kept, which is not written again', async () => {
    const made = browser((quality) => (quality > 0.8 ? THUMB_MAX_BYTES + 1 : THUMB_MAX_BYTES));
    const photo = await photoOf(file, made.encoder);
    expect(thumbs(made.writes)).toEqual([0.82, 0.74]);
    expect(photo.blob).toBe(file);
    expect(made.writes.filter((one) => one.width > 320)).toHaveLength(0);
  });

  it('and where the server still refuses it, the page says the photo is too large', () => {
    const sentence = sentenceFor(new ApiError(413, 'too-large', { message: SERVER }), 'photo');
    expect(sentence).toMatch(/photo/i);
    expect(sentence).toMatch(/smaller/);
    expect(sentence).not.toContain(SERVER);
  });
});

describe('the days a draft is kept in the browser', () => {
  it('are the days the server keeps a draft that was never sent, in the plan and in the vision', () => {
    // Task 4.2's own sentence, read through the one reader of the plan: the plan is never opened whole by a test.
    const cleanup = section(readPlan(), /^### Task 4\.2: /).lines.find((line) => line.startsWith('- **Cleanup.**'));
    const days = Number(/deletes drafts not updated for (\d+) days/.exec(cleanup ?? '')?.[1]);
    expect(days).toBeGreaterThan(0);
    const vision = readFileSync(join(process.cwd(), 'vision.md'), 'utf8');
    const said = Number(/Drafts that are never sent, and their photos, are deleted after (\d+) days/.exec(vision)?.[1]);
    expect(said).toBe(days);
    expect(DRAFT_DAYS).toBe(days);
  });
});
