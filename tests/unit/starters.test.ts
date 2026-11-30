import { describe, expect, it } from 'vitest';
import { applyStarter } from '../../src/builder/state/actions';
import { INDUSTRIES, STARTERS } from '../../src/site/starters';
import { validateDesign } from '../../src/site/spec/design';
import { catalog } from '../../src/site/contract/catalog';
import { SECTION_RULES, SITE_RULES } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';

const TEN = ['auto', 'beauty', 'creative-events', 'food', 'health', 'home-services', 'pets', 'professional', 'retail', 'teaching'];

describe('the starting designs', () => {
  it('cover the ten industries with two each', () => {
    expect(INDUSTRIES.map((i) => i.id).sort()).toEqual(TEN);
    for (const id of TEN) expect(STARTERS.filter((s) => s.industry === id).length, id).toBeGreaterThanOrEqual(2);
  });

  it('are valid designs that use layouts which exist', () => {
    for (const starter of STARTERS) expect(validateDesign(starter.design, catalog), starter.id).toMatchObject({ ok: true });
  });

  it('hold marketing lines and interface text, so that every gap is a missing fact', () => {
    // True when an issue is about a fact: a fact field, or a list that holds only facts.
    const aboutAFact = (starter: (typeof STARTERS)[number], issuePath: string, sectionId: string): boolean => {
      const fields = sectionId === 'site'
        ? SITE_RULES
        : SECTION_RULES[starter.design.sections.find((s) => s.id === sectionId)!.type].fields;
      const field = fields.find((x) => x.path === issuePath.replace(/\.\d+\./g, '.*.'));
      if (field) return field.kind === 'fact';
      return !fields.some((x) => x.path.startsWith(`${issuePath}.`) && x.kind !== 'fact');
    };
    // (Issue #350.) The wording is read as the builder holds it once the design is chosen: the examples may name a
    // sample photograph of the library's set in a photo slot, and `applyStarter` makes each a photo of the wording.
    for (const starter of STARTERS) {
      for (const issue of validateContent(applyStarter(starter).content, starter.design)) {
        expect(aboutAFact(starter, issue.path, issue.sectionId), `${starter.id} ${issue.sectionId}:${issue.path}`).toBe(true);
      }
    }
  });

  it('give an example for every marketing line and every button', () => {
    for (const starter of STARTERS) {
      for (const section of starter.design.sections) {
        for (const field of SECTION_RULES[section.type].fields) {
          if (field.kind === 'fact' || field.path.includes('*')) continue;
          // (Issue #236.) A path is read through its parts, as validateContent reaches it: "fields.message" is not one key.
          const value = field.path.split('.').reduce<unknown>((at, key) => (typeof at === 'object' && at !== null ? (at as Record<string, unknown>)[key] : undefined), starter.examples.sections[section.id]);
          // A switch is given when it is true or false: the example of its rule may be "false" (B.2), as a form that asks for no date.
          expect(field.type === 'boolean' ? typeof value === 'boolean' : Boolean(value), `${starter.id} ${section.id}:${field.path}`).toBe(true);
        }
      }
    }
  });

  it('never contain a review, a guarantee or a credential', () => {
    expect(STARTERS.flatMap((s) => s.design.sections).some((section) => section.type === 'reviews')).toBe(false);
    for (const starter of STARTERS) {
      for (const section of starter.design.sections) {
        expect((starter.examples.sections[section.id] as Record<string, unknown>).badges, starter.id).toBeUndefined();
      }
    }
  });
});
