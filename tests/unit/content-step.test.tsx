import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { writeAt } from '../../src/builder/content/FieldEditor';
import { ContentStep, patchContent } from '../../src/builder/pages/ContentStep';
import { PhotosStep, readyToReview } from '../../src/builder/pages/PhotosStep';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { content, design, examples } from '../../src/builder/state';
import { rootedPath, sectionProgress } from '../../src/builder/content/SectionForm';
import { renderBody } from '../../src/site/generator/render';
import type { Content } from '../../src/site/spec/content';
import { validateContent } from '../../src/site/spec/validate';
import { previewDocument } from '../../src/shared/preview/context';
import { all, decode, labelled, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The wording step as tests/e2e/content.spec.ts finds it, read from the markup instead of from a browser: by role, by
 * name and by label. It also holds two things the browser spec cannot show on its own: that a value a visitor typed is
 * text in the step and in the preview, and where the business name is shown on the page (the reading that corrected the
 * plan's first test, issue #195).
 */

const QUESTIONS: [string, string][] = [['Do you deliver?', 'Yes, within 5 km.'], ['Are you open on Sunday?', 'Yes, from 9.'], ['Can I book ahead?', 'Yes, by phone.']];
/** A value with a quote and a tag in it, as a visitor may type one. */
const TYPED = '<b>Northside</b> & "friends"';

/** How the step writes one field: the business under `site`, a section under its id. */
const patched = (current: Content, where: string, value: unknown): Content =>
  where.startsWith('site.') ? (writeAt(current, where, value) as Content) : { ...current, sections: writeAt(current.sections, where, value) as Content['sections'] };

/** The wording of a blank design with every fact that is needed: the business name and three questions. */
const complete = (): Content => {
  let current = ruleExamples(blankDesign());
  current = patched(current, 'site.businessName', 'Northside Café');
  QUESTIONS.forEach(([question, answer], at) => {
    current = patched(current, `faq.items.${at}.question`, question);
    current = patched(current, `faq.items.${at}.answer`, answer);
  });
  return current;
};

const page = (): Markup => parse(render(<ContentStep />));
const button = (root: Markup, name: string): Markup => roles(root, 'button').find((one) => named(one) === name)!;
const status = (root: Markup): string => text(roles(root, 'status')[0]!);

beforeEach(() => {
  design.value = blankDesign();
  content.value = ruleExamples(design.value);
  examples.value = content.value;
});

describe('the wording step', () => {
  it('has a control under its label for a fact, with its hint as the placeholder and nothing in it', () => {
    const root = page();
    const [phone] = labelled(root, 'Phone', true);
    expect(labelled(root, 'Phone', true)).toHaveLength(1);
    expect(phone!.name).toBe('input');
    expect(phone!.attrs.placeholder).toBe('Your phone number');
    expect(phone!.attrs.value ?? '').toBe('');
    // A fact says nothing beside its hint (issue #234): there is no tag for it.
    expect(text(root)).not.toContain('Your own answer');
  });

  it('has a control for a marketing line that starts with its example, its limit and a way to clear it', () => {
    const root = page();
    const headlines = labelled(root, 'Headline', true);
    expect(headlines).toHaveLength(1);
    expect(headlines[0]!.attrs.value).toBe('Done right, the first time.');
    expect(headlines[0]!.attrs.maxlength).toBe('90');
    expect(text(root)).toContain('Example. Edit it, or keep it and we will go over it with you.');
    // One quiet line under the field: the tag "Example" and "Clear" in the same line, never alone; the field is described by the sentence.
    const note = all(root, (one) => one.attrs.class === 'b-field-note').find((one) => buttons(one).includes('Clear Headline'))!;
    expect(text(all(note, (one) => one.attrs.class === 'b-tag')[0]!)).toBe('Example');
    expect(buttons(note)).toEqual(['Clear Headline']);
    expect(headlines[0]!.attrs['aria-describedby']).toBe('f-hero-headline-example');
  });

  it('has the business name, the only fact a blank design cannot do without', () => {
    expect(labelled(page(), 'Business name', true)[0]!.attrs.value).toBe('');
  });

  it('gives every section a group under its own name, and no list a group of its own', () => {
    const root = page();
    expect(all(root, (one) => one.name === 'fieldset').map((one) => named(one))).toEqual(['Your business', 'Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
    // A list with a name would be read by `getByLabel` for the fields of its items, as "Questions" is for "Question".
    expect(roles(root, 'group').map((one) => named(one))).toEqual(['Your business', 'Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
    expect(roles(root, 'group').find((one) => named(one) === 'FAQ')!.attrs.id).toBe('form-faq');
  });

  it('writes each field where it stands in the whole wording, and nowhere else', () => {
    expect(rootedPath('site', 'businessName')).toBe('site.businessName');
    expect(rootedPath('hero', 'headline')).toBe('hero.headline');
    const before = ruleExamples(blankDesign());
    const worded = patchContent(before, 'hero.headline', 'Coffee the way you like it.');
    expect(worded.sections['hero']).toMatchObject({ headline: 'Coffee the way you like it.' });
    expect(worded.site).toBe(before.site);
    expect(worded.sections['faq']).toBe(before.sections['faq']);
    const named_ = patchContent(worded, 'site.businessName', 'Northside Café');
    expect(named_.site.businessName).toBe('Northside Café');
    expect(named_.sections['hero']).toBe(worded.sections['hero']);
    const asked = patchContent(named_, 'faq.items.0.question', 'Do you deliver?');
    expect(asked.sections['faq']).toMatchObject({ items: [{ question: 'Do you deliver?' }] });
    expect(before.sections['faq']).toMatchObject({ items: [] });
    expect(before.site.businessName).toBe('');
  });

  it('lists the questions a list may be given, and starts the questions empty', () => {
    const root = page();
    const faq = roles(root, 'group').find((one) => named(one) === 'FAQ')!;
    expect(labelled(faq, 'Question')).toHaveLength(0);
    expect(buttons(faq)).toContain('Add a question');
    expect('disabled' in button(faq, 'Add a question').attrs).toBe(false);
  });

  it('shows the fields of an item once it is in the list, and nothing else is found for their labels', () => {
    content.value = patched(content.value, 'faq.items.0.question', 'Do you deliver?');
    content.value = patched(content.value, 'faq.items.0.answer', 'Yes.');
    const root = page();
    // As the spec and its helper look the fields up: `getByLabel('Question').last()` must be the input, never a button.
    const found = (label: string): string[] => labelled(root, label).map((one) => one.name);
    expect(found('Question')).toEqual(['input']);
    expect(found('Answer')).toEqual(['textarea']);
  });

  it('says what is missing, and will not go on until it is filled', () => {
    const root = page();
    expect(status(root)).toMatch(/^Your wording needs 2 more answers\.$/);
    // The way on is the bar's action on the photos step, and it is closed while anything is missing.
    expect(readyToReview(content.value, design.value)).toBe(false);
    content.value = complete();
    const filled = page();
    expect(status(filled)).toBe('Your wording is complete.');
    expect(readyToReview(content.value, design.value)).toBe(true);
    expect(validateContent(content.value, design.value)).toEqual([]);
  });

  it('says for each section whether it is finished or what it still needs', () => {
    const blank = sectionProgress(content.value, design.value);
    expect(blank.map((row) => [row.name, row.finished])).toEqual([
      ['Your business', false], ['Header', true], ['Hero', true], ['FAQ', false], ['Contact and booking', true], ['Footer', true],
    ]);
    expect(blank.find((row) => row.id === 'site')!.needed).toEqual(['Business name is needed.']);
    expect(blank.find((row) => row.id === 'faq')!.needed).toEqual(['Add at least 3 questions.']);
    expect(sectionProgress(complete(), design.value).every((row) => row.finished)).toBe(true);
  });

  it('has a short list of anchors at the top, one for each form, that jump to it', () => {
    const root = page();
    const forms = all(root, (one) => one.name === 'fieldset').map((one) => one.attrs.id);
    const list = all(root, (one) => one.name === 'nav' && one.attrs['aria-label'] === 'Forms')[0]!;
    const anchors = all(list, (one) => one.name === 'a');
    expect(anchors.map((one) => one.attrs.href)).toEqual(forms.map((id) => `#${id}`));
    expect(anchors.map((one) => text(one))).toEqual(['Your business', 'Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
    expect(all(root, (one) => one.name === 'nav' && one.attrs['aria-label'] === 'Forms')).toHaveLength(1);
    // The list of what is missing jumps to the same forms.
    expect(all(root, (one) => one.name === 'a' && (one.attrs.href ?? '').startsWith('#form-')).length).toBeGreaterThan(anchors.length);
  });

  it('draws a counter only once a value is at its limit', () => {
    const counts = (root: Markup): string[] => all(root, (one) => one.attrs.class === 'b-count').map(text);
    expect(counts(page())).toEqual([]);
    content.value = patched(content.value, 'hero.headline', 'x'.repeat(90));
    expect(counts(page())).toEqual(['90/90']);
  });

  it('holds no photo field: those are the photos step, which holds nothing else', () => {
    // The picker itself is loaded by the page (tests/unit/photos.test.tsx holds it): drawn in Node, a photo field says that it is one.
    const words = page();
    expect(text(words)).not.toContain('photos cannot be added yet');
    const photos = parse(render(<PhotosStep />));
    expect(text(photos).split('photos cannot be added yet').length - 1).toBe(2);
    expect(labelled(photos, 'Business name')).toHaveLength(0);
    expect(roles(photos, 'textbox').length).toBe(0);
    expect(all(photos, (one) => one.name === 'fieldset').map((one) => named(one))).toEqual(['Your business', 'Hero']);
  });
});

describe('what a visitor types is text', () => {
  const escaped = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  it('in the step: the value reads back as it was typed, and it makes no element', () => {
    content.value = patched(content.value, 'site.businessName', TYPED);
    content.value = patched(content.value, 'hero.headline', TYPED);
    const root = page();
    const written = labelled(root, 'Business name', true)[0]!.attrs.value!;
    // In an attribute "<", "&" and a quote are written as entities, so nothing in the value can open a tag or end the value.
    expect(written).not.toContain('<');
    expect(written).not.toContain('"');
    expect(decode(written)).toBe(TYPED);
    expect(decode(labelled(root, 'Headline', true)[0]!.attrs.value!)).toBe(TYPED);
    expect(all(root, (one) => one.name === 'b')).toHaveLength(0);
  });

  it('in the preview: the same, in the document the frame is given', () => {
    content.value = patched(content.value, 'site.businessName', TYPED);
    content.value = patched(content.value, 'hero.headline', TYPED);
    const document = previewDocument({ design: design.value, content: content.value, examples: examples.value });
    expect(document).toContain(escaped(TYPED));
    expect(document).not.toContain('<b>Northside</b>');
  });
});

describe('where the business name is shown, on the reference layouts', () => {
  it('by the header and the footer only, which stand outside <main>: so the inside of <main> does not hold it', () => {
    const wording = patched(ruleExamples(blankDesign()), 'site.businessName', 'Northside Café');
    const body = renderBody({ design: blankDesign(), content: wording, mode: 'preview', ctx: { mode: 'preview', href: (target) => target, photoSrc: () => 'x', placeholderSrc: (shape) => shape } });
    const open = '<main id="main">';
    const inside = body.slice(body.indexOf(open) + open.length, body.lastIndexOf('</main>'));
    expect(body.includes('Northside Café')).toBe(true);
    expect(inside.includes('Northside Café')).toBe(false);
  });
});

const buttons = (root: Markup): string[] => roles(root, 'button').map((one) => named(one));
