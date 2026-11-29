import type { Content, ContentOf, SiteContent } from './content';
import type { Design, SectionType } from './design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from './schema';

export type FixtureSize = 'default' | 'long' | 'min' | 'many' | 'special';

/**
 * A text of exactly `chars` characters: words of lowercase letters and a digit, one space between them, and a letter
 * where the cut falls on a space. A word has five characters or more, so one word for every five asked for is always
 * enough. The validation of B.3 trims a text before it measures it, so the text never ends with a space.
 */
const words = (chars: number): string => Array.from({ length: Math.ceil(chars / 5) }, (_, i) => `word${i}`).join(' ').slice(0, chars).replace(/ $/, 'x');

/**
 * The wording of the "special" size. Every text holds the characters that end a string, a template literal, a script
 * or a tag where a typed value is written: a double quote, a backslash, a line break, a backtick, "${", "<b>" and
 * "</script>". All seven are within its first 18 characters, so every text whose rule has room for 18 characters holds
 * them all. A shorter text, such as a figure or a rating, holds as many as fit.
 */
const SPECIAL = '"<b>\n`\\${</script> and the words go on from here, one word after another, as long as the rule allows';
const special = (max = 120): string => SPECIAL.slice(0, max);

/** A fact's value: "Test figure 0", or "Test 0" where the rule's limit has no room for the label. Never too long. */
const factValue = (rule: FieldRule, index: number): string => {
  const withLabel = `Test ${rule.label.toLowerCase()} ${index}`;
  return withLabel.length <= (rule.max ?? Infinity) ? withLabel : `Test ${index}`.slice(0, rule.max);
};

const PRICE_FIXTURES: unknown[] = [
  { kind: 'fixed', amount: '45' }, { kind: 'range', low: '125', high: '175' }, { kind: 'from', amount: '75' }, { kind: 'quote' },
];
const ICON_FIXTURES = ['check', 'star', 'clock', 'phone', 'mail', 'leaf'];
// Dates the rule of B.3 accepts, in the three forms of date.ts: a year, a year and a month, and a full date.
const DATE_FIXTURES = ['2012', '2015-03', '2018-06-14'];

function valueFor(rule: FieldRule, size: FixtureSize, index: number): unknown {
  const optional = rule.required !== true;
  const skip = size === 'min' && optional;
  const long = (max = 120): string => words(max);
  switch (rule.type) {
    case 'photo':
      return skip ? undefined : { photoId: `p-${rule.path.replace(/[^a-z0-9]+/g, '-')}-${index}`, alt: `A test photo for ${rule.label.toLowerCase()}` };
    case 'date':
      // A date is not a text: the rule of B.3 holds it to the forms of date.ts, which refuse the characters of the special
      // size. So every size gives a date that passes, the longest one where the long size fills what it can.
      if (skip) return undefined;
      return size === 'long' ? DATE_FIXTURES.at(-1) : DATE_FIXTURES[index % DATE_FIXTURES.length];
    case 'boolean':
      return rule.example !== 'false';
    case 'button':
      // The words on a button are at most 24 characters, as B.3 checks. The long size fills them, as it fills a text.
      return skip ? undefined : { label: size === 'special' ? special(24) : size === 'long' ? long(24) : (rule.example ?? 'Go'), target: '#contact' };
    case 'price':
      return skip ? undefined : PRICE_FIXTURES[index % PRICE_FIXTURES.length];
    case 'icon':
      return skip ? undefined : ICON_FIXTURES[index % ICON_FIXTURES.length];
    case 'url':
      if (skip) return undefined;
      // An address that passes the rule of B.3. "https://example.com/" is 20 characters, so the long size uses what is left.
      return size === 'long' ? `https://example.com/${long((rule.max ?? 140) - 20).replaceAll(' ', '-')}` : `https://example.com/${index}`;
    case 'target':
      if (skip) return undefined;
      // A target that passes the rule of B.3. "https://example.com/" is 20 characters, so the long size uses what is left.
      return size === 'long' ? `https://example.com/${long((rule.max ?? 140) - 20).replaceAll(' ', '-')}` : (rule.example ?? '#contact');
    case 'email':
      if (skip) return undefined;
      // An address that passes the rule of B.3. "@northside.example" is 18 characters, so the long size uses what is left.
      return size === 'long' ? `${long((rule.max ?? 140) - 18).replaceAll(' ', '-')}@northside.example` : 'hello@northside.example';
    default:
      if (skip) return undefined;
      if (size === 'long') return long(rule.max);
      if (size === 'special') return special(rule.max);
      return rule.kind === 'fact' ? factValue(rule, index) : (rule.example ?? `Example ${rule.label.toLowerCase()}`);
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  if (value === undefined) return;
  const [head, ...rest] = path.split('.');
  if (rest.length === 0) {
    target[head!] = value;
    return;
  }
  const next = (target[head!] ??= {}) as Record<string, unknown>;
  setPath(next, rest.join('.'), value);
}

/** How many items a list has: only what is needed, three where it may, or as many as it holds. The special size is about wording, so it has three where it may. */
const howMany = (rule: ListRule, size: FixtureSize): number =>
  size === 'min' ? rule.min : size === 'long' || size === 'many' ? Math.min(rule.max, 40) : Math.min(Math.max(rule.min, 3), rule.max);

function build(rules: FieldRule[], lists: Record<string, ListRule>, size: FixtureSize): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  // Lists on the section itself, such as "items". "items.*." is the prefix. What follows names the field.
  for (const [key, rule] of Object.entries(lists)) {
    if (key.includes('.*.')) continue;
    const off = key.length + 3;
    const itemRule = rules.find((r) => r.path === `${key}.*`);
    const itemFields = rules.filter((r) => r.path.startsWith(`${key}.*.`) && !r.path.slice(off).includes('.'));
    out[key] = Array.from({ length: howMany(rule, size) }, (_, i) => {
      if (itemRule) return valueFor(itemRule, size, i);
      const item: Record<string, unknown> = {};
      for (const field of itemFields) item[field.path.slice(off)] = valueFor(field, size, i);
      return item;
    });
  }
  // Lists inside items: "items.*.tags", whose item is one value, and "places.*.hours", whose row holds fields of its own.
  for (const [key, rule] of Object.entries(lists)) {
    if (!key.includes('.*.')) continue;
    const [outer, inner] = key.split('.*.') as [string, string];
    const off = key.length + 3;
    const itemRule = rules.find((r) => r.path === `${key}.*`);
    const rowFields = rules.filter((r) => r.path.startsWith(`${key}.*.`) && !r.path.slice(off).includes('.'));
    for (const item of (out[outer] as Record<string, unknown>[] | undefined) ?? []) {
      item[inner] = Array.from({ length: howMany(rule, size) }, (_, i) => {
        if (itemRule) return valueFor(itemRule, size, i);
        const row: Record<string, unknown> = {};
        for (const field of rowFields) row[field.path.slice(off)] = valueFor(field, size, i);
        return row;
      });
    }
  }
  for (const rule of rules) {
    if (rule.path.includes('*')) continue;
    setPath(out, rule.path, valueFor(rule, size, 0));
  }
  return out;
}

/**
 * Content for a design in one of five sizes: finished-looking, as long as the rules allow, only what is required, as
 * many items as a list holds, or the special wording, which holds the characters that end a string, a template
 * literal, a script or a tag.
 */
export function buildFixtureContent(design: Design, size: FixtureSize = 'default'): Content {
  const site = build(SITE_RULES, SITE_LISTS, size) as unknown as SiteContent;
  // Every size but the special one has the same business name, so that a test can name it.
  if (size !== 'special') site.businessName = 'Northside Home Services';
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const { fields, lists } = SECTION_RULES[section.type];
    sections[section.id] = build(fields, lists, size) as ContentOf<SectionType>;
  }
  // A link to a section of the page must have a target (the joining rules of vision.md). The example of a link's target
  // names a section the design may not have, so a link whose target is no section of this design goes to the first
  // section inside the page.
  const inside = design.sections.find((section) => section.type !== 'header' && section.type !== 'footer');
  if (inside) {
    for (const content of Object.values(sections)) {
      for (const link of (content as { links?: { target?: string }[] }).links ?? []) {
        if (link.target?.startsWith('#') && !design.sections.some((section) => link.target === `#${section.id}`)) link.target = `#${inside.id}`;
      }
    }
  }
  return { site, sections };
}
