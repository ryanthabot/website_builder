// The design format. This file is public API: a saved design must keep working after any change.

export const SECTION_TYPES = [
  'header', 'hero', 'trust', 'offers', 'about', 'process', 'features',
  'gallery', 'pricing', 'reviews', 'location', 'faq', 'cta', 'contact', 'footer',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** The only section types that may appear more than once in a design. */
export const REPEATABLE_TYPES: readonly SectionType[] = ['offers', 'features', 'gallery', 'cta'];

export const DESIGN_LIMITS = { minSections: 4, maxSections: 20, layoutsPerType: 10 } as const;

export interface SectionInstance {
  /** Unique in a design: 1 to 24 characters, a to z, 0 to 9 and dashes. */
  id: string;
  type: SectionType;
  layout: number;
  /** Overrides the section's name in the navigation. Left out for the default. */
  navLabel?: string;
}

export type ColourChoice = { preset: string } | { brand: string; highlight?: string };

export interface Design {
  v: 1;
  sections: SectionInstance[];
  theme: string;
  colours: ColourChoice;
  /** The starting design this was made from, when it was. */
  starter?: string;
}

export interface LayoutIndex {
  layoutsOf(type: SectionType): readonly number[];
}

export interface Catalog {
  layouts: LayoutIndex;
  themeIds: readonly string[];
  presetIds: readonly string[];
}

export type DesignErrorCode =
  | 'NOT_AN_OBJECT' | 'BAD_VERSION' | 'TOO_FEW_SECTIONS' | 'TOO_MANY_SECTIONS' | 'BAD_ID' | 'DUPLICATE_ID'
  | 'UNKNOWN_TYPE' | 'BAD_LAYOUT' | 'MISSING_HEADER' | 'MISSING_FOOTER' | 'HEADER_NOT_FIRST' | 'FOOTER_NOT_LAST'
  | 'NOT_REPEATABLE' | 'UNKNOWN_THEME' | 'BAD_COLOURS';

export interface DesignError {
  code: DesignErrorCode;
  path: string;
  message: string;
}

export type DesignResult = { ok: true; design: Design } | { ok: false; errors: DesignError[] };

const ID_RE = /^[a-z0-9-]{1,24}$/;
/** The shape of a colour, as a design writes one. It is defined here once: `isHex` in `src/site/tokens/colour.ts` reads a colour set through it. */
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const fail = (code: DesignErrorCode, path: string, message: string): DesignError => ({ code, path, message });

/**
 * Characters a reader cannot see: every format character (the soft hyphen, U+200B to U+200F, U+2060 to U+2064, the
 * byte order mark and the others) and the variation selectors. `trim()` removes only the byte order mark among them.
 */
const INVISIBLE_RE = /[\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu;

/**
 * Whether a text is blank: nothing a reader can see is left in it. The characters above are dropped and the rest is
 * trimmed, so a text of only zero-width spaces counts as nothing, as a text of only spaces does. The validators ask
 * this wherever they used to trim to decide that. A text that is not blank is used as it was typed.
 */
export const isBlank = (text: string): boolean => text.replace(INVISIBLE_RE, '').trim() === '';

export function validateDesign(input: unknown, catalog: Catalog): DesignResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: [fail('NOT_AN_OBJECT', '', 'A design must be an object.')] };
  }
  const raw = input as Record<string, unknown>;
  const errors: DesignError[] = [];
  if (raw.v !== 1) errors.push(fail('BAD_VERSION', 'v', 'This design was saved in an older or newer format.'));

  const types = new Set<string>(SECTION_TYPES);
  const ids = new Set<string>();
  const sections: SectionInstance[] = [];
  const listed = Array.isArray(raw.sections) ? raw.sections : [];

  listed.forEach((entry: unknown, index: number) => {
    const path = `sections.${index}`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(fail('BAD_ID', path, 'A section must be an object.'));
      return;
    }
    const { id, type, layout, navLabel } = entry as Record<string, unknown>;

    if (typeof id !== 'string' || !ID_RE.test(id)) {
      errors.push(fail('BAD_ID', `${path}.id`, 'A section id is 1 to 24 letters, digits and dashes.'));
    } else if (ids.has(id)) {
      errors.push(fail('DUPLICATE_ID', `${path}.id`, `Two sections share the id "${id}".`));
    } else {
      ids.add(id);
    }

    if (typeof type !== 'string' || !types.has(type)) {
      errors.push(fail('UNKNOWN_TYPE', `${path}.type`, `"${String(type)}" is not a section type.`));
      return;
    }
    if (typeof layout !== 'number' || !Number.isInteger(layout) || !catalog.layouts.layoutsOf(type as SectionType).includes(layout)) {
      errors.push(fail('BAD_LAYOUT', `${path}.layout`, `"${type}" has no layout ${String(layout)}.`));
      return;
    }
    if (navLabel !== undefined && (typeof navLabel !== 'string' || isBlank(navLabel) || navLabel.length > 24)) {
      errors.push(fail('BAD_ID', `${path}.navLabel`, 'A navigation label is 1 to 24 characters.'));
      return;
    }
    const clean: SectionInstance = { id: id as string, type: type as SectionType, layout: layout as number };
    if (navLabel !== undefined) clean.navLabel = navLabel;
    sections.push(clean);
  });

  if (listed.length < DESIGN_LIMITS.minSections) {
    errors.push(fail('TOO_FEW_SECTIONS', 'sections', `A website needs at least ${DESIGN_LIMITS.minSections} sections.`));
  }
  if (listed.length > DESIGN_LIMITS.maxSections) {
    errors.push(fail('TOO_MANY_SECTIONS', 'sections', `A website has at most ${DESIGN_LIMITS.maxSections} sections.`));
  }

  const header = sections.findIndex((s) => s.type === 'header');
  const footer = sections.findIndex((s) => s.type === 'footer');
  if (header === -1) errors.push(fail('MISSING_HEADER', 'sections', 'A website needs a header.'));
  else if (header !== 0) errors.push(fail('HEADER_NOT_FIRST', 'sections', 'The header comes first.'));
  if (footer === -1) errors.push(fail('MISSING_FOOTER', 'sections', 'A website needs a footer.'));
  else if (footer !== sections.length - 1) errors.push(fail('FOOTER_NOT_LAST', 'sections', 'The footer comes last.'));

  const seen = new Map<SectionType, number>();
  for (const section of sections) {
    const count = (seen.get(section.type) ?? 0) + 1;
    seen.set(section.type, count);
    if (count > 1 && !REPEATABLE_TYPES.includes(section.type)) {
      errors.push(fail('NOT_REPEATABLE', 'sections', `"${section.type}" may appear only once.`));
    }
  }

  if (typeof raw.theme !== 'string' || !catalog.themeIds.includes(raw.theme)) {
    errors.push(fail('UNKNOWN_THEME', 'theme', `"${String(raw.theme)}" is not a theme.`));
  }

  let colours: ColourChoice | undefined;
  const rawColours = raw.colours as Record<string, unknown> | null | undefined;
  const keys = rawColours && typeof rawColours === 'object' ? Object.keys(rawColours) : [];
  if (!rawColours || typeof rawColours !== 'object') {
    errors.push(fail('BAD_COLOURS', 'colours', 'Choose a colour set.'));
  } else if (keys.length === 1 && keys[0] === 'preset') {
    if (typeof rawColours.preset === 'string' && catalog.presetIds.includes(rawColours.preset)) colours = { preset: rawColours.preset };
    else errors.push(fail('BAD_COLOURS', 'colours.preset', `"${String(rawColours.preset)}" is not a colour set.`));
  } else if (
    typeof rawColours.brand === 'string' && HEX_RE.test(rawColours.brand) &&
    (rawColours.highlight === undefined || (typeof rawColours.highlight === 'string' && HEX_RE.test(rawColours.highlight))) &&
    keys.every((key) => key === 'brand' || key === 'highlight')
  ) {
    // A colour is stored in lower case, so one colour is always written one way.
    const brand = rawColours.brand.toLowerCase();
    colours = rawColours.highlight === undefined
      ? { brand }
      : { brand, highlight: (rawColours.highlight as string).toLowerCase() };
  } else {
    errors.push(fail('BAD_COLOURS', 'colours', 'Colours are a preset, or a brand colour and an optional highlight colour, written as #rrggbb.'));
  }

  if (errors.length) return { ok: false, errors };
  const design: Design = { v: 1, sections, theme: raw.theme as string, colours: colours! };
  if (typeof raw.starter === 'string') design.starter = raw.starter;
  return { ok: true, design };
}

/** The id for a new section of a type: the type itself, then the type and a number. */
export function nextSectionId(sections: SectionInstance[], type: SectionType): string {
  const taken = new Set(sections.map((s) => s.id));
  if (!taken.has(type)) return type;
  for (let n = 2; ; n++) if (!taken.has(`${type}-${n}`)) return `${type}-${n}`;
}
