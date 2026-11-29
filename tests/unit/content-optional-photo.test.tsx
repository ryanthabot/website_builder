import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { writeAt } from '../../src/builder/content/FieldEditor';
import { ContentStep } from '../../src/builder/pages/ContentStep';
import { PhotosStep } from '../../src/builder/pages/PhotosStep';
import { ruleExamples } from '../../src/builder/blank';
import { content, design, examples } from '../../src/builder/state';
import { sectionProgress } from '../../src/builder/content/SectionForm';
import { rulesOf } from '../../src/builder/content/rules';
import type { Content, PhotoRef } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { all, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * Issue #303, the photos step. The photo of a contact section and of a footer section is drawn from its rule (B.2), as
 * every photo is, and on the one layout that draws it: contact-7 and footer-9. No other layout of the two sections is
 * offered a photo, which it would take and never draw. A photo the wording already holds keeps its control on any
 * layout, so that it can be seen to and taken away: the step never lists an answer it offers no way to give.
 *
 * Read here from the markup, as `content-step.test.tsx` reads the wording step: the groups the step gives its forms,
 * the fields each form holds by their path, and what the list of what is missing says.
 */

/** The design of every reading: the reference header and hero, a contact section and a footer, on the layouts given. */
const withLayouts = (contact: number, footer: number): Design => ({
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'contact', type: 'contact', layout: contact },
    { id: 'footer', type: 'footer', layout: footer },
  ],
});

/** How the step writes one field: a section under its id. */
const patched = (current: Content, where: string, value: unknown): Content => ({ ...current, sections: writeAt(current.sections, where, value) as Content['sections'] });
const page = (): Markup => parse(render(<ContentStep />));
const photos = (): Markup => parse(render(<PhotosStep />));
/** The form of one section, by the name the section is given, or nothing where the step draws none. */
const form = (root: Markup, name: string): Markup | undefined => roles(root, 'group').find((one) => named(one) === name);
/** The fields a form holds, by their path. */
const fields = (root: Markup): string[] => all(root, (one) => one.attrs['data-field'] !== undefined).map((one) => one.attrs['data-field']!);
/** The photo fields of a form, or none where there is no form. */
const photosOf = (root: Markup, name: string): string[] => {
  const one = form(root, name);
  return one ? fields(one).filter((path) => path === 'photo') : [];
};
/** A photo the visitor chose, as the picker writes one. */
const CHOSEN: PhotoRef = { photoId: 'a-chosen-photo', alt: 'The workshop' };

beforeEach(() => {
  design.value = withLayouts(7, 9);
  content.value = patched(ruleExamples(design.value), 'site.businessName', 'Northside Café');
  examples.value = patched(ruleExamples(design.value), 'site.businessName', '');
});

describe('the photos step offers a photo to contact-7 and to footer-9', () => {
  it('gives each of the two a form with one photo field, beside the business and the hero', () => {
    const step = photos();
    expect(roles(step, 'group').map(named)).toEqual(['Your business', 'Hero', 'Contact and booking', 'Footer']);
    expect(photosOf(step, 'Contact and booking')).toEqual(['photo']);
    expect(photosOf(step, 'Footer')).toEqual(['photo']);
    // The logo, the photo of the hero and the two of issue #303: one photograph each.
    expect(text(step).split('photos cannot be added yet').length - 1).toBe(4);
    expect(roles(step, 'textbox')).toHaveLength(0);
  });

  it('and to no other layout of the two sections: for the other nine of each, the step draws no form for it', () => {
    for (const [type, name, drawn] of [['contact', 'Contact and booking', 7], ['footer', 'Footer', 9]] as const) {
      for (const layout of Array.from({ length: 10 }, (_, at) => at + 1)) {
        design.value = type === 'contact' ? withLayouts(layout, 9) : withLayouts(7, layout);
        const step = photos();
        expect(photosOf(step, name), `${type}-${layout}`).toEqual(layout === drawn ? ['photo'] : []);
        if (layout !== drawn) expect(form(step, name), `${type}-${layout}`).toBeUndefined();
        // So that this does not pass by reading nothing: the form is there for the layout that draws the photo.
        if (layout === drawn) expect(roles(step, 'group').map(named), `${type}-${layout}`).toContain(name);
      }
    }
  });

  it('the wording step holds none of them', () => {
    expect(text(page())).not.toContain('photos cannot be added yet');
    for (const name of ['Contact and booking', 'Footer']) expect(fields(form(page(), name)!).filter((path) => path === 'photo'), name).toEqual([]);
  });
});

describe('a photo the wording holds keeps its control', () => {
  it('on a layout that draws none, the form of the section stays with its photo field, and the photos step alone is asked for what it needs', () => {
    design.value = withLayouts(1, 1);
    // Nothing is held: no form for either section.
    expect(photosOf(photos(), 'Contact and booking')).toEqual([]);
    expect(photosOf(photos(), 'Footer')).toEqual([]);
    // A photo added on contact-7, kept after the section changed to contact-1, with no description yet.
    content.value = patched(content.value, 'contact.photo', { ...CHOSEN, alt: '' });
    const step = photos();
    expect(roles(step, 'group').map(named)).toEqual(['Your business', 'Hero', 'Contact and booking']);
    expect(photosOf(step, 'Contact and booking')).toEqual(['photo']);
    expect(photosOf(step, 'Footer')).toEqual([]);
    // What it needs is asked for by the photos step, where its control is, and by no other.
    const byStep = (part: 'words' | 'photos'): Record<string, string[]> => Object.fromEntries(sectionProgress(content.value, design.value, part).map((row) => [row.id, row.needed]));
    expect(byStep('photos').contact).toEqual(['Photo needs a description for people who cannot see it.']);
    expect(byStep('words').contact).toEqual([]);
    expect(byStep('words').footer).toEqual([]);
    expect(byStep('photos').footer).toEqual([]);
    // The rules the step draws are the rules of the section with the two that name a layout kept or left out; without the
    // wording, every rule of the section is kept, as a message at a field is found by.
    expect(rulesOf('contact', design.value, content.value.sections.contact)!.fields.map((one) => one.path)).toContain('photo');
    expect(rulesOf('footer', design.value, content.value.sections.footer)!.fields.map((one) => one.path)).not.toContain('photo');
    expect(rulesOf('footer', design.value)!.fields.map((one) => one.path)).toContain('photo');
  });

  it('an empty photo is asked by no step', () => {
    const missing = sectionProgress(content.value, design.value).filter((row) => row.id === 'contact' || row.id === 'footer');
    for (const row of missing) expect(row.needed, row.id).toEqual([]);
    // With a photo and its description, nothing is needed either.
    content.value = patched(content.value, 'footer.photo', CHOSEN);
    expect(sectionProgress(content.value, design.value).find((row) => row.id === 'footer')!.needed).toEqual([]);
  });
});
