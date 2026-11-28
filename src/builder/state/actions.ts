import { catalog } from '../../site/contract/catalog';
import type { Content, SectionContent, SiteContent } from '../../site/spec/content';
import { nextSectionId, validateDesign, type ColourChoice, type Design, type DesignError, type SectionInstance, type SectionType } from '../../site/spec/design';
import { SECTION_RULES } from '../../site/spec/schema';
import type { Starter } from '../../site/starters/types';

/**
 * A design an action was asked for that is not a valid design. `errors` says what is wrong, as `validateDesign` does.
 * The design given is never changed.
 */
export class InvalidDesign extends Error {
  constructor(public readonly errors: DesignError[]) {
    super(errors.map((error) => error.message).join(' '));
    this.name = 'InvalidDesign';
  }
}

/** The design as an action leaves it. Nothing is given back until it is a valid design. */
function checked(candidate: unknown): Design {
  const result = validateDesign(candidate, catalog);
  if (!result.ok) throw new InvalidDesign(result.errors);
  return result.design;
}

/** Changes the layout of one section, and nothing else. A section that is not there is left alone. */
export function setLayout(design: Design, sectionId: string, layout: number): Design {
  if (!design.sections.some((section) => section.id === sectionId)) return design;
  return checked({ ...design, sections: design.sections.map((section) => (section.id === sectionId ? { ...section, layout } : section)) });
}

/** Removes one section. The header and the footer are never removed, and a design never goes below four sections. */
export function removeSection(design: Design, sectionId: string): Design {
  const section = design.sections.find((one) => one.id === sectionId);
  if (!section || section.type === 'header' || section.type === 'footer') return design;
  return checked({ ...design, sections: design.sections.filter((one) => one.id !== sectionId) });
}

/**
 * Adds a section of a type on its first layout. It goes before the contact section, which stays the last section of the
 * page, and before the footer when the design has none. A second one of a repeatable type is numbered.
 */
export function addSection(design: Design, type: SectionType): Design {
  const section: SectionInstance = { id: nextSectionId(design.sections, type), type, layout: 1 };
  const contact = design.sections.findIndex((one) => one.type === 'contact');
  const cut = contact === -1 ? design.sections.length - 1 : contact;
  return checked({ ...design, sections: [...design.sections.slice(0, cut), section, ...design.sections.slice(cut)] });
}

/** Moves one section one place up or down. The header stays first and the footer last. */
export function moveSection(design: Design, sectionId: string, direction: 'up' | 'down'): Design {
  const at = design.sections.findIndex((section) => section.id === sectionId);
  const last = design.sections.length - 2;
  const to = direction === 'up' ? at - 1 : at + 1;
  if (at < 1 || at > last || to < 1 || to > last) return design;
  const sections = [...design.sections];
  [sections[at], sections[to]] = [sections[to]!, sections[at]!];
  return checked({ ...design, sections });
}

export function setTheme(design: Design, theme: string): Design {
  return checked({ ...design, theme });
}

export function setColours(design: Design, colours: ColourChoice): Design {
  return checked({ ...design, colours });
}

/** A starting design as the builder holds it: the design, the wording, which starts as the examples, and the examples themselves. */
export interface AppliedStarter {
  design: Design;
  content: Content;
  examples: Content;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The wording of a starter as the builder holds it: every section of the design is there, and every list of a section is a list. */
function withLists(given: Content | undefined, design: Design): Content {
  const site = { ...(given?.site ?? {}), businessName: given?.site.businessName ?? '' } as SiteContent;
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const one: Record<string, unknown> = isObject(given?.sections[section.id]) ? { ...(given!.sections[section.id] as Record<string, unknown>) } : {};
    for (const key of Object.keys(SECTION_RULES[section.type].lists)) {
      if (!key.includes('.*.') && !Array.isArray(one[key])) one[key] = [];
    }
    sections[section.id] = one as SectionContent;
  }
  return { site, sections };
}

/** Applies a starting design: its design, with its example wording and no facts. The starter itself is never changed. */
export function applyStarter(starter: Starter): AppliedStarter {
  const design = checked({ ...starter.design, starter: starter.id });
  design.starter = starter.id;
  const examples = withLists(starter.examples, design);
  return { design, content: structuredClone(examples), examples };
}
