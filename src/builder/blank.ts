import type { Content, ContentOf, SiteContent } from '../site/spec/content';
import type { Design, SectionType } from '../site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '../site/spec/schema';

/**
 * The design of the reference layouts (E.5), which "Start from scratch" begins with: header-1, hero-1, faq-1,
 * contact-1 and footer-1, in Sunlit with the colour set teal-sun. A new object each time.
 */
export function blankDesign(): Design {
  return {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: [
      { id: 'header', type: 'header', layout: 1 },
      { id: 'hero', type: 'hero', layout: 1 },
      { id: 'faq', type: 'faq', layout: 1 },
      { id: 'contact', type: 'contact', layout: 1 },
      { id: 'footer', type: 'footer', layout: 1 },
    ],
  };
}

/** Where a link of the examples goes when it names no section of this design: the first section inside the page, as B.5 does for a fixture. */
function jumpTarget(design: Design): string {
  const inside = design.sections.find((section) => section.type !== 'header' && section.type !== 'footer');
  return inside ? '#' + inside.id : '#main';
}

/** The value a field starts with: its example, and for a button or a target its default, which is the example's words and the first section inside the page. A field with no example, a fact, starts empty. */
export function exampleValue(rule: FieldRule, design: Design): unknown {
  if (rule.example === undefined) return undefined;
  switch (rule.type) {
    case 'boolean':
      return rule.example !== 'false';
    case 'button':
      return { label: rule.example, target: jumpTarget(design) };
    case 'target':
      return rule.example.startsWith('#') && !design.sections.some((section) => '#' + section.id === rule.example) ? jumpTarget(design) : rule.example;
    default:
      return rule.example;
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

/**
 * The items of one list of a section. Items are made only where every field the rules say is needed has an example:
 * a list whose item needs a fact the visitor must type starts empty, and a list that holds only facts stays empty.
 */
function exampleList(key: string, rules: FieldRule[], lists: Record<string, ListRule>, design: Design): unknown[] {
  const itemRule = rules.find((rule) => rule.path === `${key}.*`);
  const off = key.length + 3;
  const itemFields = rules.filter((rule) => rule.path.startsWith(`${key}.*.`) && !rule.path.slice(off).includes('.'));
  const ofItem = itemRule ? [itemRule] : itemFields;
  if (!ofItem.some((rule) => rule.example !== undefined) || ofItem.some((rule) => rule.required && rule.example === undefined)) return [];
  // Lists inside the items, such as "items.*.tags".
  const inner = Object.keys(lists).filter((name) => name.startsWith(`${key}.*.`));
  return Array.from({ length: Math.max(lists[key]?.min ?? 0, 1) }, () => {
    if (itemRule) return exampleValue(itemRule, design);
    const item: Record<string, unknown> = {};
    for (const field of itemFields) item[field.path.slice(off)] = exampleValue(field, design);
    for (const name of inner) item[name.slice(key.length + 3)] = exampleList(name, rules, lists, design);
    return item;
  });
}

function wordingOf(rules: FieldRule[], lists: Record<string, ListRule>, design: Design): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(lists)) {
    if (key.includes('.*.')) continue;
    out[key] = exampleList(key, rules, lists, design);
  }
  for (const rule of rules) {
    if (rule.path.includes('*')) continue;
    setPath(out, rule.path, exampleValue(rule, design));
  }
  return out;
}

/**
 * The wording a blank design starts with: every marketing line and interface field holds the field's own `example`
 * (B.1), and every fact is left empty. Every list is there, so a layout can read `items.map` without asking.
 */
export function ruleExamples(design: Design): Content {
  const site = { businessName: '', ...wordingOf(SITE_RULES, SITE_LISTS, design) } as unknown as SiteContent;
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const { fields, lists } = SECTION_RULES[section.type];
    sections[section.id] = wordingOf(fields, lists, design) as ContentOf<SectionType>;
  }
  return { site, sections };
}
