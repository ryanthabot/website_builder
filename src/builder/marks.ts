import type { Marks } from '../site/contract/section';
import type { Content, ContentOf, SiteContent } from '../site/spec/content';
import type { Design, SectionType } from '../site/spec/design';
import { marked } from '../site/spec/marks';
import { SECTION_RULES, SITE_RULES, type FieldRule, type ListRule } from '../site/spec/schema';
import { exampleValue } from './blank';

/**
 * The words the builder shows for what a visitor left empty (issue #235, decisions A and B).
 *
 * They are interface text, so they are the builder's and live here, beside `ruleExamples`: never inside a layout, as
 * business wording would be. The builder gives them to the renderer as its marks; the renderer puts each one in its
 * slot only where the visitor's own wording is empty, and marks the element that holds it as an example. A download
 * is written with none of them.
 *
 * An empty fact shows its own name: the business name, the phone, the email, the address, the hours, and the price of
 * an item. A list that the rules require before a design can be sent, and the steps of a contact section, shows the
 * plan's example items when it is empty: what the rules give for each field, which is the example of a marketing line
 * or of interface text, and the hint of a fact. A fact is never invented: a hint says what to type and nothing else.
 */
export const WORDS = {
  /** What a photo slot left empty says. */
  photo: 'Photo: add yours',
  businessName: 'Your business name',
  price: 'Price',
  /**
   * What a section with no wording says, by its type (issue #328), naming what the section holds and the step it is
   * typed on, as the bar names the step. The four types the rules require nothing of are never the quiet block, and say nothing.
   */
  empty: {
    hero: 'Nothing here yet. Add your headline and button in “Your wording”.',
    offers: 'Nothing here yet. Add what you offer, with your prices, in “Your wording”.',
    about: 'Nothing here yet. Add your story in “Your wording”.',
    process: 'Nothing here yet. Add the steps of how you work in “Your wording”.',
    features: 'Nothing here yet. Add what you include in “Your wording”.',
    gallery: 'Nothing here yet. Add your photos in “Your photos”.',
    pricing: 'Nothing here yet. Add your plans and prices in “Your wording”.',
    reviews: 'Nothing here yet. Add your reviews in “Your wording”.',
    faq: 'Nothing here yet. Add your questions and answers in “Your wording”.',
    cta: 'Nothing here yet. Add a heading and a button in “Your wording”.',
    contact: 'Nothing here yet. Add a heading in “Your wording”.',
  } as const,
} as const;

/** The wording of the site for the facts left empty: the business name, the phone, the email, the address and one row of hours. */
function siteMarks(): SiteContent {
  const rule = (path: string): FieldRule | undefined => SITE_RULES.find((one) => one.path === path);
  const label = (path: string): string => rule(path)?.label ?? path;
  const hint = (path: string): string => rule(path)?.hint ?? label(path);
  return {
    businessName: marked(WORDS.businessName),
    phone: marked(hint('phone')),
    email: marked(hint('email')),
    address: { line1: marked(label('address.line1')), city: marked(label('address.city')) },
    hours: [{ days: marked(label('hours.*.days')), time: marked(label('hours.*.time')) }],
  } as unknown as SiteContent;
}

/** An example of a marketing line or of interface text, with its words marked. */
function markExample(value: unknown): unknown {
  if (typeof value === 'string') return marked(value);
  if (Array.isArray(value)) return value.map(markExample);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, typeof one === 'string' && key !== 'target' ? marked(one) : one]));
  }
  return value;
}

/** What the marks show for one field of an item: the hint of a fact, the name of a price, and the marked example of the rest. */
function markValue(rule: FieldRule, design: Design): unknown {
  switch (rule.type) {
    // Shown by the slot itself, as a photo is, or nowhere.
    case 'photo':
    case 'url':
    case 'email':
      return undefined;
    case 'price':
      return { kind: 'fixed', amount: marked(WORDS.price) };
    // An icon is a drawing, not words.
    case 'icon':
      return exampleValue(rule, design);
    default:
      return rule.kind === 'fact' ? marked(rule.hint ?? rule.label) : markExample(exampleValue(rule, design));
  }
}

/** How many example items the marks show for an empty list: three where the list may hold three, and never more than it may. */
const howMany = (list: ListRule): number => Math.min(Math.max(list.min, 3), list.max);

/** Whether the marks show the example items of a list left empty: a list the rules require before a design can be sent, and the steps of a contact section. */
const shownWhenEmpty = (type: SectionType, key: string, list: ListRule | undefined): boolean => list !== undefined && (list.min >= 1 || (type === 'contact' && key === 'steps'));

/**
 * The example items of one list, every text marked. A list inside an item, such as the features of a plan, is made the
 * same way.
 */
function markList(key: string, type: SectionType, rules: FieldRule[], lists: Record<string, ListRule>, design: Design): unknown[] {
  const itemRule = rules.find((rule) => rule.path === `${key}.*`);
  const off = key.length + 3;
  const itemFields = rules.filter((rule) => rule.path.startsWith(`${key}.*.`) && !rule.path.slice(off).includes('.'));
  const inner = Object.keys(lists).filter((name) => name.startsWith(`${key}.*.`));
  const list = lists[key];
  if (!list) return [];
  return Array.from({ length: howMany(list) }, () => {
    if (itemRule) return markValue(itemRule, design);
    const item: Record<string, unknown> = {};
    // The group and the tags of an item sort it and label it. An item that is only a mark has neither: a heading or a
    // chip made of a hint would read as a mistake, not as a blank.
    for (const field of itemFields) if (field.path.slice(off) !== 'group') item[field.path.slice(off)] = markValue(field, design);
    for (const name of inner) if (!name.endsWith('.tags')) item[name.slice(key.length + 3)] = markList(name, type, rules, lists, design);
    return item;
  });
}

/**
 * The wording the builder shows for what is empty in a design, in the shape of a page's wording. A new object each time.
 */
export function markWording(design: Design): Content {
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const { fields, lists } = SECTION_RULES[section.type];
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(lists)) {
      if (key.includes('.*.')) continue;
      if (shownWhenEmpty(section.type, key, lists[key])) out[key] = markList(key, section.type, fields, lists, design);
    }
    sections[section.id] = out as ContentOf<SectionType>;
  }
  return { site: siteMarks(), sections };
}

/** What the builder gives the renderer for what is empty in a design (issue #235). */
export function builderMarks(design: Design): Marks {
  return { photo: WORDS.photo, wording: markWording(design), empty: WORDS.empty };
}
