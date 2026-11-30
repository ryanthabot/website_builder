import { catalog } from '../../site/contract/catalog';
import type { Content, PhotoRef, SectionContent, SiteContent } from '../../site/spec/content';
import { nextSectionId, validateDesign, type ColourChoice, type Design, type DesignError, type SectionInstance, type SectionType } from '../../site/spec/design';
import { SECTION_RULES } from '../../site/spec/schema';
import type { Examples, Starter } from '../../site/starters/types';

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

/** A starting design as the builder holds it: the design, the wording, which starts as the examples, the examples themselves, and the sample photographs the wording names. */
export interface AppliedStarter {
  design: Design;
  content: Content;
  examples: Content;
  /** Every sample photograph the wording names, with the id each is known by. The builder keeps each file in its photo store under that id (`keepSamples`, issue #350). */
  samples: SampleUse[];
}

/** A sample photograph a starting design uses: its name in the sample set, and the id its wording knows it by. */
export interface SampleUse {
  photoId: string;
  sample: string;
  alt: string;
  focus?: { x: number; y: number };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isFocus = (value: unknown): value is { x: number; y: number } => isObject(value) && Number.isFinite(value.x) && Number.isFinite(value.y);

/**
 * The examples of a starting design with every sample photograph made a photo of the wording (issue #350): each takes
 * an id of its own, as a photo the visitor adds does, and is written down for the builder to keep under that id. Two
 * slots that name one photograph are two photos. The examples are never changed.
 */
function withSamples(given: Examples, samples: SampleUse[]): Content {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (!isObject(value)) return value;
    if (typeof value.sample === 'string') {
      const photo: PhotoRef = { photoId: crypto.randomUUID(), alt: typeof value.alt === 'string' ? value.alt : '', ...(isFocus(value.focus) ? { focus: value.focus } : {}) };
      samples.push({ photoId: photo.photoId, sample: value.sample, alt: photo.alt, ...(photo.focus ? { focus: photo.focus } : {}) });
      return photo;
    }
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, walk(inner)]));
  };
  return walk(given) as Content;
}

/**
 * A copy of the wording without the photographs whose ids are given: each slot that held one is left empty, as a slot the visitor never filled.
 * A photograph may be the item of a list itself, as the photos of a gallery are (issue #352): its place in the list is left as the
 * photo picker leaves one it empties, and the list keeps its length, so the wording asks for it there.
 */
export function withoutPhotos(given: Content, ids: readonly string[]): Content {
  const lost = new Set(ids);
  const isLost = (value: unknown): boolean => isObject(value) && typeof value.photoId === 'string' && lost.has(value.photoId);
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map((item) => (isLost(item) ? undefined : walk(item)));
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, isLost(inner) ? undefined : walk(inner)]));
  };
  return walk(given) as Content;
}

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

/**
 * Applies a starting design: its design, with its example wording and no facts. The starter itself is never changed.
 * A sample photograph of its examples (issue #350) is made a photo of the wording under an id of its own, and named
 * in `samples` for the builder to keep; one that is left empty stays empty.
 */
export function applyStarter(starter: Starter): AppliedStarter {
  const design = checked({ ...starter.design, starter: starter.id });
  design.starter = starter.id;
  const samples: SampleUse[] = [];
  const examples = withLists(withSamples(starter.examples, samples), design);
  return { design, content: structuredClone(examples), examples, samples };
}
