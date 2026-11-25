// A throwaway probe for issue #14. It is not committed. It runs every text rule of the schema with a list of values,
// and writes what validateContent reported for each one, so that the code before the fix and after it can be compared.
import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { Content, ContentOf, SiteContent } from '../../src/site/spec/content';
import { SECTION_TYPES, type Design, type SectionType } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '../../src/site/spec/schema';
import { expand, validateContent } from '../../src/site/spec/validate';

// ---- The fixture builder of plan.md, Appendix B.5. It is not in the repository yet, so it is copied here. ----
type FixtureSize = 'default' | 'long' | 'min' | 'many';

const words = (chars: number): string => Array.from({ length: Math.ceil(chars / 6) }, (_, i) => `word${i}`).join(' ').slice(0, chars);

const PRICE_FIXTURES: unknown[] = [
  { kind: 'fixed', amount: '45' }, { kind: 'range', low: '125', high: '175' }, { kind: 'from', amount: '75' }, { kind: 'quote' },
];
const ICON_FIXTURES = ['check', 'star', 'clock', 'phone', 'mail', 'leaf'];

function valueFor(rule: FieldRule, size: FixtureSize, index: number): unknown {
  const optional = rule.required !== true;
  const skip = size === 'min' && optional;
  const long = (max = 120): string => words(max);
  switch (rule.type) {
    case 'photo':
      return skip ? undefined : { photoId: `p-${rule.path.replace(/[^a-z0-9]+/g, '-')}-${index}`, alt: `A test photo for ${rule.label.toLowerCase()}` };
    case 'boolean':
      return rule.example !== 'false';
    case 'button':
      return skip ? undefined : { label: rule.example ?? 'Go', target: '#contact' };
    case 'price':
      return skip ? undefined : PRICE_FIXTURES[index % PRICE_FIXTURES.length];
    case 'icon':
      return skip ? undefined : ICON_FIXTURES[index % ICON_FIXTURES.length];
    default:
      if (skip) return undefined;
      if (size === 'long') return long(rule.max);
      return rule.kind === 'fact' ? `Test ${rule.label.toLowerCase()} ${index}` : (rule.example ?? `Example ${rule.label.toLowerCase()}`);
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

const howMany = (rule: ListRule, size: FixtureSize): number =>
  size === 'min' ? rule.min : size === 'default' ? Math.min(Math.max(rule.min, 3), rule.max) : Math.min(rule.max, 40);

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
  // Lists inside items, such as "items.*.tags".
  for (const [key, rule] of Object.entries(lists)) {
    if (!key.includes('.*.')) continue;
    const [outer, inner] = key.split('.*.') as [string, string];
    const itemRule = rules.find((r) => r.path === `${key}.*`);
    for (const item of (out[outer] as Record<string, unknown>[] | undefined) ?? []) {
      if (itemRule) item[inner] = Array.from({ length: howMany(rule, size) }, (_, i) => valueFor(itemRule, size, i));
    }
  }
  for (const rule of rules) {
    if (rule.path.includes('*')) continue;
    setPath(out, rule.path, valueFor(rule, size, 0));
  }
  return out;
}

function buildFixtureContent(design: Design, size: FixtureSize = 'default'): Content {
  const site = build(SITE_RULES, SITE_LISTS, size) as unknown as SiteContent;
  site.businessName = 'Northside Home Services';
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const { fields, lists } = SECTION_RULES[section.type];
    sections[section.id] = build(fields, lists, size) as ContentOf<SectionType>;
  }
  return { site, sections };
}
// ---- End of the copy. ----

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
};

const VALUES: [string, unknown | ((rule: FieldRule) => unknown)][] = [
  ['three spaces', '   '],
  ['one space', ' '],
  ['tab', '\t'],
  ['newline', '\n'],
  ['non-breaking space', '\u00a0'],
  ['zero-width space', '\u200b'],
  ['empty string', ''],
  ['undefined', undefined],
  ['null', null],
  ['zero', 0],
  ['false', false],
  ['a number', 42],
  ['an object', {}],
  ['an array', []],
  ['a word with spaces around it', '  word  '],
  ['the most characters, with spaces around them', (rule) => `  ${'x'.repeat(rule.max ?? 10)}  `],
  ['one character too many', (rule) => 'x'.repeat((rule.max ?? 10) + 1)],
  ['one character too many, with spaces around them', (rule) => `  ${'x'.repeat((rule.max ?? 10) + 1)}  `],
  ['the hint of a fact', (rule) => rule.hint ?? 'word'],
  ['the hint of a fact, with spaces around it', (rule) => `  ${rule.hint ?? 'word'}  `],
];

function put(target: unknown, path: string, value: unknown): void {
  const parts = path.split('.');
  let node: Record<string, unknown> = target as Record<string, unknown>;
  for (const key of parts.slice(0, -1)) node = node[key] as Record<string, unknown>;
  node[parts.at(-1)!] = value;
}

it('writes what every text rule says about every value', () => {
  const lines: string[] = [];
  const base = buildFixtureContent(design);
  for (const size of ['default', 'long', 'min', 'many'] as const) {
    lines.push(`BASE ${size} ${JSON.stringify(validateContent(buildFixtureContent(design, size), design).map((i) => `${i.code} ${i.sectionId}:${i.path}`))}`);
  }
  const clean = validateContent(base, design).map((i) => `${i.code} ${i.sectionId}:${i.path}`);
  lines.push(`BASE ${JSON.stringify(clean)}`);
  const roots: [string, unknown, FieldRule[]][] = [
    ['site', base.site, SITE_RULES],
    ...design.sections.map((s): [string, unknown, FieldRule[]] => [s.id, base.sections[s.id], SECTION_RULES[s.type].fields]),
  ];
  for (const [sectionId, root, rules] of roots) {
    for (const rule of rules) {
      if (rule.type !== 'text' && rule.type !== 'long') continue;
      for (const { where } of expand(root, rule.path)) {
        for (const [name, make] of VALUES) {
          const content = buildFixtureContent(design);
          const target = sectionId === 'site' ? content.site : content.sections[sectionId];
          put(target, where, typeof make === 'function' ? make(rule) : make);
          const issues = validateContent(content, design).map((i) => `${i.code} ${i.sectionId}:${i.path}`).sort();
          lines.push(`PROBE ${JSON.stringify({ rule: `${sectionId}:${where}`, type: rule.type, kind: rule.kind, required: rule.required === true, max: rule.max ?? null, value: name, issues })}`);
        }
      }
    }
  }
  mkdirSync('artifacts/probe-14', { recursive: true });
  writeFileSync(`artifacts/probe-14/${process.env['PROBE_NAME'] ?? 'probe'}.txt`, `${lines.join('\n')}\n`);
});
