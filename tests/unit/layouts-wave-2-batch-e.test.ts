import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Content, PhotoRef, Price } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The eighteen layouts of Task 2.2, wave 2, batch E (issue #202), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads, as
 * `layouts-wave-2-batch-i.test.ts` does for batch I:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out; every rule is on one side.
 * - **That no two layouts of one type share their skeleton**, with each other or with the four of its type on `main`
 *   (1 to 4), with the default, the long, the most and the least wording: the tree of the tags of a page and of the
 *   classes of the shared parts on them.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content, a
 *   number kept from assistive technology, or the interface text this batch names.
 * - **That the highlight follows the item or the plan the client asked for**, whichever it is.
 * - **That a layout names the behaviours it uses**, and marks nothing without naming it.
 * - **That no rule with columns reaches the root of a section**, that the highlight fills one rule where there is a
 *   list and none in a form, and that no positioned, filled pseudo-element is written.
 * - **That the colours of the dark bands are written under `.ui-band-dark` alone** or over a dark fill.
 * - **That every number is two digits and is kept from assistive technology** (a number of one character over a
 *   textured band stops the audit of the sweep).
 * - **That a line on the start edge of an element that follows another gives that element room after it** (trust-5).
 * - **That a photo's crop is on the `img` itself**, never on a wrapper of two shapes, and that every column of a grid
 *   starts from `minmax(0, …)`.
 * - **That a link in the words of a page has `min-height: var(--tap-min)` on the rule of its class.**
 * - **That a "few" layout shows at most 6 items** behind a native "Show more", and that a "many" layout shows every one.
 * - **That every layout of the contact section gives the phone number as a link that dials it**, and what four rows ask
 *   for that the content only partly carries (contact-5, contact-7, pricing-6, offers-6).
 * - **That the sweep reads the layouts on the page band under a limit that grows with their number.**
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const ROOT = process.cwd();

const BATCH = [
  'offers-5', 'offers-6', 'offers-7', 'offers-8', 'offers-9', 'offers-10',
  'pricing-5', 'pricing-6', 'pricing-7', 'pricing-8', 'pricing-9', 'pricing-10',
  'contact-5', 'contact-6', 'contact-7', 'contact-8', 'contact-9', 'contact-10',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The four layouts of each type that are on `main`, read with the batch where layouts of one type are held to each other. */
const REFERENCE = [
  'offers-1', 'offers-2', 'offers-3', 'offers-4',
  'pricing-1', 'pricing-2', 'pricing-3', 'pricing-4',
  'contact-1', 'contact-2', 'contact-3', 'contact-4',
] as const;
/** The layouts that ask for the dark band. */
const DARK = ['pricing-8', 'contact-7'] as const;
/** The two types with a list, and the layouts of the batch of each. */
type Listed = 'offers' | 'pricing';
const ofType = (type: string): Key[] => BATCH.filter((key) => key.startsWith(`${type}-`));
/** The attributes of the root that the shared part writes, and the mark of an example. Any other `data-` attribute is the mark of an interaction. */
const NOT_A_MARK = new Set(['data-band', 'data-section', 'data-sample']);
/** The marks of the interactions a layout can name, by the behaviour it names them under. */
const MARK_OF: Record<string, RegExp> = {
  reveal: /^data-reveal$/,
  carousel: /^data-carousel(-track|-item|-prev|-next)?$/,
  form: /^data-(inquiry|form-note|email|phone|success-text)$/,
  'action-bar': /^data-action-watch$/,
};
/** The most a "few" layout shows before "Show more" (Task 2.2). */
const FEWEST = 6;

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};

const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;
const cssOf = (key: string): string => layoutCss(metaOf(key).type, metaOf(key).layout);
/** A page of one layout, with the wording of a size. */
const designOf = (key: string): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: metaOf(key).type, type: metaOf(key).type, layout: metaOf(key).layout }] });
const pageOf = (key: string, size: Size = 'default', content = buildFixtureContent(designOf(key), size)): string =>
  renderSection({ design: designOf(key), content, mode: 'export', ctx }, designOf(key).sections[0]!);
/** The layout with another content: `set` changes the content of its section and of the site. */
const pageWith = (key: string, size: Size, set: (own: Record<string, unknown>, content: Content) => void): string => {
  const content = buildFixtureContent(designOf(key), size);
  set(content.sections[metaOf(key).type] as Record<string, unknown>, content);
  return pageOf(key, size, content);
};
/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
/** A text as a pattern that reads it in an attribute, where a browser may write an apostrophe three ways. */
const attributePattern = (text: string): RegExp => new RegExp(escaped(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "(?:&#39;|&#x27;|')"));
/** How many times a page opens a tag. */
const opened = (html: string, tag: string): number => (html.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;

// ---------- Their rows of Appendix L ----------

interface Brief {
  number: number;
  name: string;
  band: string;
  /** Only where the table of the type has the column: a type with no list has no density. */
  density?: string;
}

/** The rows of the table of one section type under Appendix L, by their columns as the table names them. */
function briefs(plan: Plan, type: SectionType): Brief[] {
  const part = section(plan, new RegExp(`^### \`${type}\`$`));
  const head = part.lines.find((line) => line.startsWith('| # | Name |'));
  if (!head) throw new Error(`plan.md gives no table of the layouts of ${type} under "${part.lines[0]}".`);
  const columns = head.slice(1, -1).split('|').map((cell) => cell.trim());
  const at = (column: string): number => {
    const found = columns.indexOf(column);
    if (found === -1) throw new Error(`The table of the layouts of ${type} has no column "${column}".`);
    return found;
  };
  return table(part, /^\| # \| Name \|/).map((cells) => {
    const brief: Brief = { number: Number(cells[at('#')]), name: cells[at('Name')] ?? '', band: cells[at('Band')] ?? '' };
    if (columns.includes('Density')) brief.density = cells[at('Density')];
    return brief;
  });
}

/** What is wrong with the meta of a layout against its row. Empty when it is the row. */
function metaFaults(meta: LayoutMeta, brief: Brief | undefined): string[] {
  const said = (what: string): string => `${meta.type}-${meta.layout}: ${what}`;
  if (!brief) return [said(`plan.md gives no row for layout ${meta.layout} of ${meta.type}`)];
  const wrong: string[] = [];
  if (meta.name !== brief.name) wrong.push(said(`its name is "${meta.name}", and its row says "${brief.name}"`));
  if (meta.band !== brief.band) wrong.push(said(`its band is ${meta.band}, and its row says ${brief.band}`));
  if (brief.density !== undefined && meta.density !== brief.density) wrong.push(said(`its density is ${meta.density}, and its row says ${brief.density}`));
  return wrong;
}

// ---------- What each one draws ----------

/** A rule of a section and one side of the page: what the layout draws of it, what it leaves out, and of which lists it draws the first item alone. */
interface Entry {
  draws: string[];
  leaves: string[];
  /** A list of which the layout draws the first item alone, read by the value: the values of the rule differ from one item to the next. */
  first?: string[];
  /** A list of which the layout draws the first item alone, read by its element: the rule, and the class of the one element that holds it. The values of these rules are the same for every item of a wording. */
  once?: Record<string, string>;
}

const OFFERS_ALL: string[] = ['heading', 'intro', 'items.*.name', 'items.*.description', 'items.*.price', 'items.*.photo', 'items.*.tags.*', 'items.*.highlighted', 'footnote', 'cta'];
const PRICING_ALL: string[] = ['heading', 'intro', 'note', 'plans.*.name', 'plans.*.price', 'plans.*.period', 'plans.*.text', 'plans.*.features.*', 'plans.*.highlighted', 'plans.*.cta'];
const CONTACT_ALL: string[] = ['heading', 'intro', 'fields.phone', 'fields.service', 'fields.date', 'fields.time', 'fields.partySize', 'fields.message', 'successText'];
const but = (paths: string[], ...out: string[]): string[] => paths.filter((path) => !out.includes(path));
const CONTACT = ofType('contact');

/** What the twelve layouts with a list draw, by the path of each rule. Every rule is on one side or the other. */
const LISTED = {
  // Each category is a list of its items: no photograph.
  'offers-5': { draws: [...but(OFFERS_ALL, 'items.*.photo'), 'items.*.group'], leaves: ['items.*.photo'] },
  // The item in the large card alone has its photograph, its line and its tags; the rows have the name and the price. No category.
  'offers-6': {
    draws: ['heading', 'intro', 'items.*.name', 'items.*.price', 'items.*.highlighted', 'footnote', 'cta'],
    leaves: ['items.*.group'],
    first: ['items.*.photo'],
    once: { 'items.*.description': 's-offers-6-line', 'items.*.tags.*': 's-offers-6-tags' },
  },
  // A grid of photographs with the name and the price: no line, no tags, no category.
  'offers-7': { draws: ['heading', 'intro', 'items.*.name', 'items.*.price', 'items.*.photo', 'items.*.highlighted', 'footnote', 'cta'], leaves: ['items.*.description', 'items.*.tags.*', 'items.*.group'] },
  'offers-8': { draws: OFFERS_ALL, leaves: ['items.*.group'] },
  // A table of the name, the line and the price: no photograph, no tags, no category.
  'offers-9': { draws: ['heading', 'intro', 'items.*.name', 'items.*.description', 'items.*.price', 'items.*.highlighted', 'footnote', 'cta'], leaves: ['items.*.photo', 'items.*.tags.*', 'items.*.group'] },
  // The cards of the row: a photograph, the name, the line and the price. No tags, no category.
  'offers-10': { draws: but(OFFERS_ALL, 'items.*.tags.*'), leaves: ['items.*.tags.*', 'items.*.group'] },
  // The offer band: a large price, one line and a button. What a plan includes is not drawn.
  'pricing-5': { draws: but(PRICING_ALL, 'plans.*.features.*'), leaves: ['plans.*.features.*'] },
  'pricing-6': { draws: PRICING_ALL, leaves: [] },
  // A row with a price and a button: no line and no list.
  'pricing-7': { draws: ['heading', 'intro', 'note', 'plans.*.name', 'plans.*.price', 'plans.*.period', 'plans.*.highlighted', 'plans.*.cta'], leaves: ['plans.*.text', 'plans.*.features.*'] },
  'pricing-8': { draws: PRICING_ALL, leaves: [] },
  'pricing-9': { draws: PRICING_ALL, leaves: [] },
  // The plan in the spotlight alone has its line and its list.
  'pricing-10': {
    draws: ['heading', 'intro', 'note', 'plans.*.name', 'plans.*.price', 'plans.*.period', 'plans.*.highlighted', 'plans.*.cta'],
    leaves: [],
    once: { 'plans.*.text': 's-pricing-10-line', 'plans.*.features.*': 's-pricing-10-includes' },
  },
} satisfies Record<Exclude<Key, (typeof CONTACT)[number]>, Entry>;

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. The contact layouts draw the ways to make contact and
 * the form; the photograph is contact-7's alone (issue #303). The steps are contact-9's alone since the redesign of the Accountant (issue #361):
 * what happens after the form is sent stands beside the form.
 */
const DRAWS: Record<Key, Entry> = {
  ...LISTED,
  ...Object.fromEntries(
    CONTACT.map((key) => [
      key,
      key === 'contact-7' ? { draws: [...CONTACT_ALL, 'photo'], leaves: ['steps.*.title', 'steps.*.text'] }
        : key === 'contact-9' ? { draws: [...CONTACT_ALL, 'steps.*.title', 'steps.*.text'], leaves: ['photo'] }
        : { draws: CONTACT_ALL, leaves: ['steps.*.title', 'steps.*.text', 'photo'] },
    ]),
  ) as Record<(typeof CONTACT)[number], Entry>,
};

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown, path: string): boolean {
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A price is drawn as the kit writes it. A range is one text, "low to high", or its two figures apart (pricing-9).
  if (rule.type === 'price') {
    const price = value as Price;
    return html.includes(`>${priceText(price)}<`) || (price.kind === 'range' && html.includes(`>${price.low}<`) && html.includes(`>${price.high}<`));
  }
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') return typeof value === 'object' && value !== null && typeof (value as { label: string }).label === 'string' && html.includes(`>${escaped((value as { label: string }).label)}</a>`);
  // The message after sending is written into the form, as an attribute.
  if (path === 'successText') return typeof value === 'string' && attributePattern(value).test(html.slice(html.indexOf('data-success-text=')));
  return typeof value === 'string' && html.includes(`>${escaped(value)}<`);
}

/** A price as the kit writes it (01-design-system.md, "The estimate panel"). */
function priceText(price: Price): string {
  if (price.kind === 'fixed') return price.amount;
  if (price.kind === 'range') return `${price.low} to ${price.high}`;
  if (price.kind === 'from') return `From ${price.amount}`;
  return 'Free quote';
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, rule, value, path)).length, of: values.length };
}

/** The pairs of pages, by their place, that are the same page. */
function alike(pages: string[]): string[] {
  const wrong: string[] = [];
  pages.forEach((one, at) => {
    for (const [other, otherHtml] of pages.slice(at + 1).entries()) if (one === otherHtml) wrong.push(`the pages of the items ${at} and ${at + other + 1} are one`);
  });
  return wrong;
}

/** The pages of one layout with each item or plan of its list the only one asked for. */
function askedPages(key: Key): string[] {
  const type = metaOf(key).type as Listed;
  const list = type === 'offers' ? 'items' : 'plans';
  const total = totalOf(type, 'default');
  return Array.from({ length: total }, (_, only) =>
    pageWith(key, 'default', (own) => {
      for (const [at, item] of (own[list] as { highlighted?: boolean }[]).entries()) item.highlighted = at === only;
    }),
  );
}

/** Writes `value` where a path of the rules lands in the content, as "items.2.highlighted". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/**
 * How many of the switches a rule reaches change the page. A switch is drawn when the page with it on differs from the
 * page with it off, one place at a time: the label of a switch is never on the page, so a text cannot be looked for.
 */
function switchesRead(html: string, key: Key, type: SectionType, content: Content, rule: FieldRule): { on: number; of: number } {
  const places = expand(content.sections[type] ?? {}, rule.path);
  const on = places.filter(({ where, value }) => {
    const copy = structuredClone(content);
    setAt(copy.sections[type], where, value === true ? false : true);
    return pageOf(key, 'default', copy) !== html;
  }).length;
  return { on, of: places.length };
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: Entry): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  const html = pageOf(key, 'default', content);
  const readRule = (path: string): { on: number; of: number } => {
    const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
    if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
    // The switch of the highlight is read apart, in the test of its own: the page is the same for the item that is
    // drawn when none is asked for, so it cannot be read by turning one switch.
    if (rule.type === 'boolean' && path.endsWith('.highlighted')) return alike(askedPages(key)).length === 0 ? { on: 1, of: 1 } : { on: 0, of: 1 };
    if (rule.type === 'boolean') return switchesRead(html, key, type, content, rule);
    return onThePage(html, type, content, path);
  };
  const once = entry.once ?? {};
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const { on, of } = readRule(path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const { on } = readRule(path);
    if (on !== 0) wrong.push(`${key} draws ${path}, which its entry says it leaves out: ${on} values are on the page`);
  }
  for (const path of entry.first ?? []) {
    const { on, of } = readRule(path);
    if (on !== 1 || of < 1) wrong.push(`${key} draws ${on} of ${of} values of ${path}, and its entry says it draws the first alone`);
  }
  for (const [path, name] of Object.entries(once)) {
    const found = read(html).elements.filter((element) => element.classes.includes(name)).length;
    if (found !== 1) wrong.push(`${key} draws ${found} elements of ${path} (".${name}"), and its entry says it draws the first item alone`);
  }
  for (const { path } of SECTION_RULES[type].fields) {
    if (!entry.draws.includes(path) && !entry.leaves.includes(path) && !entry.first?.includes(path) && !(path in once)) wrong.push(`${key}: its entry names no side for ${path}`);
  }
  return wrong;
}

// ---------- The elements of a page ----------

interface Element {
  tag: string;
  classes: string[];
  /** The attributes its opening tag carries, by name. */
  attributes: string[];
  parent?: Element;
  /** The words written directly inside it. */
  text: string;
  /** Its opening tag, or the opening tag of what holds it, hides it from assistive technology. */
  hidden: boolean;
}

/** The tags a page opens and closes on their own and take no content. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

/**
 * What a page is made of: its elements in order, each with the one that holds it, and its skeleton. The skeleton is
 * each element on a line of its own, indented under the one that holds it, with the classes of the shared parts on it
 * and none of the layout's own: so two layouts whose pages are the same tree, whatever they call their classes, have
 * one skeleton.
 */
function read(html: string): { skeleton: string; elements: Element[] } {
  const stack: Element[] = [];
  const elements: Element[] = [];
  const lines: string[] = [];
  for (const token of html.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith('<')) {
      const tag = /^<\/?([\w-]+)/.exec(token)?.[1];
      if (!tag) continue;
      if (token.startsWith('</')) {
        stack.pop();
        continue;
      }
      const classes = (/\sclass="([^"]*)"/.exec(token)?.[1] ?? '').split(/\s+/).filter(Boolean);
      const element: Element = {
        tag,
        classes,
        attributes: [...token.matchAll(/\s(data-[\w-]+)(?:=|\s|>)/g)].map((found) => found[1]!),
        parent: stack.at(-1),
        text: '',
        hidden: /\saria-hidden="true"/.test(token) || Boolean(stack.at(-1)?.hidden),
      };
      elements.push(element);
      const shared = classes.filter((one) => one.startsWith('ui-'));
      lines.push(`${'  '.repeat(stack.length)}${tag}${shared.length ? `.${shared.join('.')}` : ''}`);
      if (!VOID.has(tag) && !token.endsWith('/>')) stack.push(element);
    } else if (stack.at(-1)) {
      stack.at(-1)!.text += token;
    }
  }
  return { skeleton: lines.join('\n'), elements };
}

/**
 * A skeleton with the band of the root left out. Two layouts that ask for two bands are held to each other as they would
 * be on one: a band is no arrangement.
 */
const bare = (html: string): string => read(html).skeleton.replace(/\.ui-band-(?:page|surface|tint|dark)/g, '');

/** The pairs of layouts of one type, among the pages given, that share their skeleton. */
function sharedSkeletons(pages: [key: string, html: string][]): string[] {
  const typeOf = (key: string): string => key.replace(/-\d+$/, '');
  const wrong: string[] = [];
  pages.forEach(([one, html], at) => {
    for (const [other, otherHtml] of pages.slice(at + 1)) {
      if (typeOf(one) === typeOf(other) && bare(html) === bare(otherHtml)) wrong.push(`${one} and ${other} share their skeleton`);
    }
  });
  return wrong;
}

const nameOf = (element: Element): string => `${element.tag}${element.classes.length ? `.${element.classes.join('.')}` : ''}`;

/**
 * The elements a selector of a layout's stylesheet can reach on a page: those with the classes of its last part that
 * names any. A last part made of pseudo-classes and pseudo-elements alone reaches nothing here.
 */
function reached(selector: string, elements: Element[]): Element[] {
  const parts = selector.split(/[\s>+~]+/).filter(Boolean);
  const classesOf = (part: string): string[] => [...part.matchAll(/\.([\w-]+)/g)].map((found) => found[1]!);
  const named = classesOf((parts.at(-1) ?? '').replace(/::?[a-z-]+(\([^)]*\))?/g, ''));
  if (named.length === 0) return [];
  return elements.filter((element) => named.every((name) => element.classes.includes(name)));
}

// ---------- The words of a page ----------

/** Every string a content holds, wherever it is: the site and the section. */
function stringsOf(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (value.trim() !== '') out.add(value);
  } else if (Array.isArray(value)) {
    for (const one of value) stringsOf(one, out);
  } else if (typeof value === 'object' && value !== null) {
    for (const one of Object.values(value)) stringsOf(one, out);
  }
  return out;
}

/**
 * The words of a page that are neither the content nor a number kept from assistive technology. Each string of the
 * content is taken out of a text, and what is left must be nothing but such a number, or a colon that joins two facts
 * the client typed.
 */
function ownWords(html: string, content: Content): string[] {
  const known = [...stringsOf(content)].sort((one, other) => other.length - one.length);
  const out: string[] = [];
  for (const element of read(html).elements) {
    const text = element.text.trim();
    if (text === '') continue;
    if (element.hidden && /^\d{1,3}$/.test(text)) continue;
    let rest = text;
    for (const one of known) rest = rest.split(escaped(one)).join(' ');
    if (!/^[\s,:]*$/.test(rest)) out.push(text);
  }
  return [...new Set(out)];
}

/**
 * The interface text of the batch: what its layouts write that no client typed. Nothing else may be on a page. Two of
 * its words come only with a wording the four sizes never give: "Hours" names the third card of contact-6 when the site
 * has hours and no address, and "Date", "Time" and "How many people?" are asked when the content asks for a booking,
 * which the sizes never do. The reading of words draws those two states itself.
 */
const INTERFACE = [
  // "to" on its own was the word of the scale pricing-9 drew between the two figures of a range; since issue #264 the
  // range is one text, "125 to 175", and no layout of the batch writes "to" apart from it.
  '125 to 175', 'From 75', 'Free quote', 'Show more',
  'Name', 'Email', 'Phone', 'What do you need?', 'Message', 'Choose', 'Send request',
  'Date', 'Time', 'How many people?', 'Address', 'Hours',
  'Contact details', 'Your request', 'Your message',
];
/** The questions of a booking, switched on where the content keeps them. */
const BOOKING = { date: true, time: true, partySize: true };

// ---------- The marks of the interactions ----------

/** How many elements a page marks for the reveal. */
const reveals = (html: string): number => read(html).elements.filter((element) => element.attributes.includes('data-reveal')).length;

/** The marks of an interaction on a page that its layout does not name, with the wording that carries them. */
function markFaults(key: Key, html: string, size: Size): string[] {
  const named = metaOf(key).behaviours.flatMap((behaviour) => (MARK_OF[behaviour] ? [MARK_OF[behaviour]!] : []));
  const found = [...new Set(read(html).elements.flatMap((element) => element.attributes))].filter((name) => !NOT_A_MARK.has(name) && !named.some((one) => one.test(name)));
  return found.map((name) => `${key}, ${size} wording: writes ${name}, and names no interaction that reads it`);
}

/**
 * What is wrong with the marks of a page against the behaviours its layout names. A layout that names the reveal marks
 * something with every wording, and a layout that names no such interaction marks nothing.
 */
function behaviourFaults(key: Key, html: string, size: Size): string[] {
  const behaviours = metaOf(key).behaviours;
  const found = reveals(html);
  const counted = behaviours.includes('reveal')
    ? found === 0 ? [`${key} names the reveal and marks nothing with the ${size} wording`] : []
    : found > 0 ? [`${key} marks ${found} element${found === 1 ? '' : 's'} with the ${size} wording and names no reveal, so a script would never show them`] : [];
  return [...counted, ...markFaults(key, html, size)];
}

// ---------- The rules of a stylesheet ----------

/** A role as a stylesheet names it in a value: "on-dark-soft" or "on-dark-30" in "var(…)". */
const rolesIn = (value: string): string[] => [...value.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((found) => found[1]!);
/** The three roles the verifier holds on the two dark bands, and their steps. */
const isDark = (name: string): boolean => /^(?:on-dark|on-dark-soft|action-light)(?:-\d\d)?$/.test(name);
/** Whether a value fills an element with one of the two dark bands' colours. */
const fillsDark = (value: string): boolean => rolesIn(value).some((role) => role === 'dark' || role === 'deeper');
/** What a rule sets when it colours a text, a ring or a line. */
const COLOURS_TEXT = (property: string): boolean =>
  property === 'color' || property === 'border' || property === 'outline' || /color$/.test(property) || /^border-(?:(?:top|right|bottom|left)|(?:block|inline)-(?:start|end))$/.test(property);

/** The classes a stylesheet fills with the dark colour: a rule on the class alone that sets its background to `--dark` or `--deeper`. */
function darkClasses(css: string): Set<string> {
  const out = new Set<string>();
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      const names = [...selector.matchAll(/\.([\w-]+)/g)].map((found) => found[1]!);
      if (names.length !== 1 || selector !== `.${names[0]}`) continue;
      const fills = rule.nodes.filter((node): node is Declaration => node.type === 'decl' && /^background(?:-color)?$/.test(node.prop));
      if (fills.some((decl) => fillsDark(decl.value))) out.add(names[0]!);
    }
  });
  return out;
}

/** Whether an element stands on a dark fill: it is, or is inside, an element of a class the stylesheet fills with the dark colour. */
function onDark(element: Element, dark: Set<string>): boolean {
  for (let at: Element | undefined = element; at; at = at.parent) if (at.classes.some((name) => dark.has(name))) return true;
  return false;
}

/**
 * Where a rule of a layout writes a colour of the dark bands over something that is no dark fill. Such a rule is right
 * under `.ui-band-dark`; with no band in its selector it must set the dark fill of its own element. `css` stands in for
 * the stylesheet of the layout, as a scratch copy with a fault in it.
 */
function darkFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  const dark = darkClasses(css);
  const withoutBand: { selector: string; property: string; role: string }[] = [];
  postcss.parse(css).walkRules((rule) => {
    const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
    if (decls.some((decl) => /^background(?:-color)?$/.test(decl.prop) && fillsDark(decl.value))) return;
    for (const decl of decls) {
      if (!COLOURS_TEXT(decl.prop)) continue;
      for (const role of rolesIn(decl.value).filter(isDark)) {
        for (const selector of rule.selectors) if (!selector.includes('.ui-band-dark')) withoutBand.push({ selector, property: decl.prop, role });
      }
    }
  });
  for (const one of withoutBand) {
    for (const size of SIZES) {
      const off = reached(one.selector, read(pageOf(key, size)).elements).filter((element) => !onDark(element, dark));
      if (off.length > 0) wrong.push(`${key}, ${size} wording: "${one.selector}" sets ${one.property} to --${one.role}, a colour of the dark bands, and ${nameOf(off[0]!)} stands on nothing dark`);
    }
  }
  return wrong;
}

/** How many times a stylesheet names a colour of the dark bands. */
const darkRolesIn = (key: Key): number => rolesIn(cssOf(key)).filter(isDark).length;

/**
 * Where a rule that sets the columns of a grid reaches the root of a page. The root carries the class of the layout,
 * so such a rule must name a class the root does not have. `css` stands in for the stylesheet of the layout.
 */
function columnFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    if (!rule.nodes.some((node) => node.type === 'decl' && node.prop === 'grid-template-columns')) return;
    for (const selector of rule.selectors) {
      for (const size of SIZES) {
        const { elements } = read(pageOf(key, size));
        if (reached(selector, elements).includes(elements[0]!)) wrong.push(`${key}, ${size} wording: "${selector}" sets columns and reaches the root of the page`);
      }
    }
  });
  return wrong;
}

/** The selectors of a stylesheet that fill something with the highlight colour. The kit keeps the highlight for the one thing to notice. */
function highlightFills(css: string): string[] {
  const out: string[] = [];
  postcss.parse(css).walkDecls(/^background(?:-color)?$/, (decl) => {
    if (rolesIn(decl.value).includes('highlight')) out.push((decl.parent as postcss.Rule).selector.replace(/\s+/g, ' '));
  });
  return out;
}

/**
 * The selectors of a stylesheet that draw a pseudo-element which is positioned (absolute or fixed) and filled (a
 * background that is neither none nor transparent). The audit of the sweep stops at a text beside such a pseudo-element.
 */
function filledPseudos(css: string): string[] {
  const out: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      if (!/::?(?:before|after)\b/.test(selector)) continue;
      const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
      const positioned = decls.some((decl) => decl.prop === 'position' && /^(?:absolute|fixed)$/.test(decl.value.trim()));
      const filled = decls.some((decl) => /^background(?:-color|-image)?$/.test(decl.prop) && !/^(?:none|transparent)$/.test(decl.value.trim()));
      if (positioned && filled) out.push(selector);
    }
  });
  return out;
}

/** The declarations of the rules written on one selector, inside an at-rule or not, by property: a later rule wins, as a browser draws it. */
function declarationsFor(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}

/** The declarations of the rules of a stylesheet written on a class, alone or with the tag before it, outside any at-rule, by property. */
function rulesForClass(css: string, name: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule') return;
    if (!rule.selectors.every((selector) => selector === `.${name}` || selector.endsWith(`.${name}`))) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}

/**
 * Where a rule draws a line on the start edge of an element that follows another of its kind, and gives that element no
 * room of its own after the line (the review of pull request #238 saw the line of trust-5 touch the number after it).
 * `css` stands in for the stylesheet of the layout.
 */
function dividerFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  // A selector may be written in more than one rule, as one that changes from 760px is: it is read once.
  const selectors = new Set<string>();
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) if (/^\.[\w-]+ \+ \.[\w-]+$/.test(selector)) selectors.add(selector);
  });
  for (const selector of selectors) {
    const decls = declarationsFor(css, selector);
    if (decls['border-inline-start'] === undefined) continue;
    // The room is a padding of its own, and not nothing.
    const room = decls['padding-inline-start'];
    if (room === undefined || /^0(?:px|rem|em)?$/.test(room)) wrong.push(`${key}: "${selector}" draws a line on the start edge and gives the element no room after it`);
  }
  return wrong;
}

/** The classes a page gives to its links that are no button: links in the words of the page, each drawn by a rule of the layout. */
function textLinkClasses(html: string): string[] {
  return [...new Set(read(html).elements.filter((element) => element.tag === 'a' && !element.classes.includes('ui-btn')).flatMap((element) => element.classes.filter((name) => name.startsWith('s-'))))];
}

/**
 * What is wrong with the links in the words of the pages of a layout. A link that is no button is a target of its own, so
 * the kit's baseline gives it the least height of a touch target: the rule of its class must set it. `css` stands in for
 * the stylesheet of the layout, as a scratch copy with a fault in it.
 */
function linkFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  for (const size of SIZES) {
    for (const name of textLinkClasses(pageOf(key, size))) {
      if (rulesForClass(css, name)['min-height'] !== 'var(--tap-min)') {
        wrong.push(`${key}, ${size} wording: ".${name}" is a link in the words of the page, and no rule of its class sets min-height to var(--tap-min)`);
      }
    }
  }
  return wrong;
}

// ---------- The crop of a photo, and the columns of a grid ----------

/** The parts of a value that sets the columns of a grid, cut where no parenthesis is open: "minmax(0, 1fr) auto" is two. */
const tokensOf = (value: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at <= value.length; at++) {
    const char = value[at];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if ((char === ' ' && depth === 0) || at === value.length) {
      const part = value.slice(start, at).trim();
      if (part !== '') out.push(part);
      start = at + 1;
    }
  }
  return out;
};

/** The tracks of a value that sets the columns of a grid: `repeat(2, minmax(0, 1fr))` is two tracks. */
const tracksOf = (value: string): string[] =>
  tokensOf(value).flatMap((token) => {
    const repeat = /^repeat\((\d+),\s*(.*)\)$/.exec(token);
    return repeat ? Array.from({ length: Number(repeat[1]) }, () => repeat[2]!) : [token];
  });

/**
 * Where a layout draws the crop of a photo on something else than the image, or sets a column of a grid that does not
 * start from zero. A grid item refuses to shrink below what it holds unless its column may be nothing wide (the kit's
 * rule 3), so every column starts from `minmax(0, …)`. The crop is written on the `img` itself, never on a wrapper that
 * gives a photograph two shapes. `css` and `html` stand in for the stylesheet and the page of the layout.
 */
function photoFaults(key: Key, css = cssOf(key), html = pageOf(key)): string[] {
  const wrong: string[] = [];
  if (html.includes('<picture')) wrong.push(`${key}: wraps its photograph in a picture, and the crop of a photo goes on the image itself`);
  postcss.parse(css).walkDecls(/^grid-(?:template|auto)-columns$/, (decl) => {
    const value = decl.value.trim();
    if (value === 'none') return;
    for (const track of tracksOf(value)) if (!/^minmax\(0,/.test(track)) wrong.push(`${key}: "${(decl.parent as postcss.Rule).selector}" sets the column "${track}", and every column starts from minmax(0, …)`);
  });
  return wrong;
}

/** Where a layout with a slot for a photograph writes no crop on the image that fills it: the rule of the image's class sets its shape or its fit. `css` stands in for the stylesheet. */
function cropFaults(key: Key, css = cssOf(key)): string[] {
  if (metaOf(key).slots.length === 0) return [];
  // The name of the image's own class, as the layout gives it: the slot and the class share the type and the number.
  const name = `s-${key}-photo`;
  const rule = rulesForClass(css, name);
  return rule['aspect-ratio'] === undefined && rule['object-fit'] === undefined ? [`${key}: ".${name}" is the image of its slot, and its rule sets neither aspect-ratio nor object-fit`] : [];
}

// ---------- "Few" and "many" ----------

/** What opens an item on a page of each layout of the two types with a list: the classes that an item starts with. */
const ITEMS: Partial<Record<Key, string[]>> = {
  'offers-5': ['s-offers-5-item'],
  'offers-6': ['s-offers-6-card', 's-offers-6-row'],
  'offers-7': ['s-offers-7-cell'],
  'offers-8': ['s-offers-8-row'],
  'offers-9': ['s-offers-9-row'],
  'offers-10': ['s-offers-10-card'],
  'pricing-5': ['s-pricing-5-band'],
  'pricing-6': ['s-pricing-6-plan'],
  'pricing-7': ['s-pricing-7-row'],
  'pricing-8': ['s-pricing-8-plan'],
  'pricing-9': ['s-pricing-9-plan'],
  'pricing-10': ['s-pricing-10-spot', 's-pricing-10-other'],
};

/** What a page holds before its "Show more" box and inside it, counted by what opens an item. A class is read whole, wherever it stands among the classes of its element: "s-x-row" is not "s-x-row-name". */
function shownItems(html: string, items: string[]): { open: number; more: number; box: boolean } {
  const count = (part: string): number => items.reduce((sum, item) => sum + (part.match(new RegExp(`class="[^"]*(?<![\\w-])${item}(?![\\w-])`, 'g')) ?? []).length, 0);
  const cut = html.indexOf('<details');
  return cut === -1 ? { open: count(html), more: 0, box: false } : { open: count(html.slice(0, cut)), more: count(html.slice(cut)), box: true };
}

/** What is wrong with how a "few" layout shows the `total` items of its wording. Empty when at most six stand open, and when the wording holds more, the rest are behind a native expand/collapse element. */
function fewFaults(key: Key, html: string, items: string[], total: number): string[] {
  const { open, more, box } = shownItems(html, items);
  const wrong: string[] = [];
  if (open > FEWEST) wrong.push(`${key}: ${open} items stand open, and a "few" layout shows at most ${FEWEST}`);
  if (total > FEWEST && !box) wrong.push(`${key}: no box stands behind "Show more", and the wording holds ${total} items`);
  else if (box && more === 0) wrong.push(`${key}: its "Show more" box holds no item`);
  return wrong;
}

/** What is wrong with how a "many" layout shows its items. Empty when every item of the wording is on the page and nothing waits behind "Show more". A box that opens and closes a category (offers-5, pricing-6) is a grouping, not a "Show more": its items are on the page. */
function manyFaults(key: Key, html: string, items: string[], total: number): string[] {
  const { open, more, box } = shownItems(html, items);
  const wrong: string[] = [];
  if (open + more !== total) wrong.push(`${key}: ${open + more} of ${total} items are on the page, and a "many" layout shows every item`);
  if (box && html.includes('Show more')) wrong.push(`${key}: a "many" layout puts nothing behind "Show more"`);
  return wrong;
}

/** How many items the list of a type holds with the wording of a size. */
const totalOf = (type: Listed, size: Size): number =>
  (buildFixtureContent({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: type, type, layout: 1 }] }, size).sections[type] as { items?: unknown[]; plans?: unknown[] })[type === 'offers' ? 'items' : 'plans']!.length;

// ---------- The readings ----------

const PLAN = readPlan();
const rowOf = (key: string): Brief | undefined => briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout);
/** The names of the questions a form asks, in the order it asks them. The hidden spam field comes first. */
const names = (html: string): string[] => [...html.matchAll(/<(?:input|select|textarea)\b[^>]*\sname="([^"]+)"/g)].map((found) => found[1]!);
/** How many links of a page dial a number. */
const dials = (html: string): number => [...html.matchAll(/<a\b[^>]*\shref="tel:[^"]*"/g)].length;
/** The three questions of a booking, by the name the form gives them. */
const BOOKING_ASKED = ['date', 'time', 'party'];
/** The questions of a form with the three of a booking switched on beside those it already asks. */
const withBooking = (own: Record<string, unknown>): void => {
  own.fields = { ...((own.fields as object) ?? {}), ...BOOKING };
};

/**
 * What is wrong with how a form asks the questions of a booking against those the content wants (`wanted`, by name).
 * Empty when each wanted question is on the page and stands before the name, and no other is on the page. `html` stands
 * in for a page of a layout.
 */
function leadFaults(html: string, wanted: readonly string[]): string[] {
  const asked = names(html);
  const wrong: string[] = [];
  for (const one of BOOKING_ASKED) {
    const isAsked = asked.includes(one);
    if (wanted.includes(one) !== isAsked) wrong.push(wanted.includes(one) ? `"${one}" is asked for by the content and is not on the page` : `"${one}" is not asked for by the content and is on the page`);
    else if (isAsked && asked.indexOf(one) > asked.indexOf('name')) wrong.push(`"${one}" is asked after the name`);
  }
  return wrong;
}

/**
 * What is wrong with the photograph behind the card of contact-7 on a page, where `carries` says whether the content
 * carries one. Empty when a photograph stands before the card with its veil after it, and it is the client's own where
 * the content carries one and the plan's grey placeholder where it carries none (issue #303). `html` stands in for a page.
 */
function backdropFaults(html: string, carries: boolean): string[] {
  const wrong: string[] = [];
  const photo = html.search(/<img\b[^>]*class="ui-photo /);
  const veil = html.indexOf('class="s-contact-7-veil"');
  const card = html.indexOf('ui-card s-contact-7-card');
  const grey = html.includes('placeholder-');
  if (photo === -1 || veil === -1) wrong.push('draws no photograph, or no veil over it');
  if (photo !== -1 && !(photo < veil && veil < card)) wrong.push('its photograph, or its veil, does not stand before the card');
  if (grey === carries) wrong.push(carries ? 'draws a grey placeholder where the content carries a photograph' : 'draws no grey placeholder where the content carries none');
  return wrong;
}

/**
 * What is wrong with what offers-6 puts in its large card on a page. `items` are the names of the items in their order
 * and `asked` the place of the one the client asked for, or -1 when none. Empty when the card holds that item, or the
 * first when none is, says so with its class exactly when one is asked for, and the rows hold every other item once, in
 * their order. `html` stands in for a page.
 */
function featuredFaults(html: string, items: readonly string[], asked: number): string[] {
  const wrong: string[] = [];
  const at = asked === -1 ? 0 : asked;
  const inCard = /<h3 class="s-offers-6-name">([^<]+)</.exec(html)?.[1];
  if (inCard !== items[at]) wrong.push(asked === -1 ? `the large card holds "${inCard}", and with none asked for it holds "${items[0]}"` : `the large card holds "${inCard}", and the item asked for is "${items[at]}"`);
  const says = html.includes('s-offers-6-card s-offers-6-asked');
  if (says !== (asked !== -1)) wrong.push(says ? 'the card says the client asked for its item, and none is asked for' : 'the card does not say that the client asked for its item');
  const rows = read(html).elements.filter((element) => element.classes.includes('s-offers-6-row-name')).map((element) => element.text);
  const others = items.filter((_one, index) => index !== at);
  if (rows.join('|') !== others.join('|')) wrong.push(`the rows hold "${rows.join('", "')}", and every other item is "${others.join('", "')}"`);
  return wrong;
}

describe('the eighteen layouts of wave 2, batch E', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
    for (const key of REFERENCE) expect(LAYOUTS.has(key), key).toBe(true);
    // Known-bad: a number no layout has. Appendix L gives each type ten, so the eleventh is not one.
    expect(LAYOUTS.has('offers-11')).toBe(false);
    expect(LAYOUTS.has('pricing-11')).toBe(false);
    expect(LAYOUTS.has('contact-11')).toBe(false);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    expect(BATCH.flatMap((key) => metaFaults(metaOf(key), rowOf(key)))).toEqual([]);
    // Three types are read, and each table has the rows of the layouts of the batch after the four that are on main.
    for (const type of ['offers', 'pricing', 'contact'] as const) expect(briefs(PLAN, type).map((row) => row.number), type).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Offers have "few" and "many" layouts; every pricing layout is "many"; a contact section has no list and no density.
    expect(ofType('offers').map((key) => metaOf(key).density)).toEqual(['many', 'few', 'few', 'few', 'many', 'few']);
    expect(ofType('pricing').map((key) => metaOf(key).density)).toEqual(Array.from({ length: 6 }, () => 'many'));
    expect(briefs(PLAN, 'contact')[4]!.density).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    expect(metaFaults({ ...metaOf('pricing-6'), name: 'Another name', band: 'dark' }, rowOf('pricing-6'))).toEqual([
      'pricing-6: its name is "Another name", and its row says "Monthly and one-time"',
      'pricing-6: its band is dark, and its row says page',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('contact-7'), density: 'few' }, rowOf('contact-7'))).toEqual([]);
    expect(metaFaults({ ...metaOf('offers-7'), density: 'many' }, rowOf('offers-7'))).toEqual(['offers-7: its density is many, and its row says few']);
    expect(metaFaults(metaOf('offers-7'), undefined)).toEqual(['offers-7: plan.md gives no row for layout 7 of offers']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    expect(BATCH.flatMap((key) => drawFaults(key, DRAWS[key]!))).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    const offers = DRAWS['offers-5']!;
    // The photographs said to be drawn by a layout that draws none.
    expect(drawFaults('offers-5', { draws: [...offers.draws, 'items.*.photo'], leaves: [] })).toEqual(['offers-5 does not draw items.*.photo: 0 of 3 values are on the page']);
    // The categories said to be left out by a layout that draws them.
    expect(drawFaults('offers-5', { draws: but(offers.draws, 'items.*.group'), leaves: ['items.*.photo', 'items.*.group'] })).toEqual(['offers-5 draws items.*.group, which its entry says it leaves out: 3 values are on the page']);
    // A list said to be drawn for the first item alone by a layout that draws every one; and its photographs, left off every side.
    expect(drawFaults('offers-6', { ...DRAWS['offers-6']!, first: ['items.*.name'] })).toEqual([
      'offers-6 draws 3 of 3 values of items.*.name, and its entry says it draws the first alone',
      'offers-6: its entry names no side for items.*.photo',
    ]);
    // A list whose values are alike said to be drawn for the first item alone by a layout that draws it for two; and its line and its list, left off every side.
    expect(drawFaults('pricing-10', { ...DRAWS['pricing-10']!, once: { 'plans.*.period': 's-pricing-10-other-period' } })).toEqual([
      'pricing-10 draws 2 elements of plans.*.period (".s-pricing-10-other-period"), and its entry says it draws the first item alone',
      'pricing-10: its entry names no side for plans.*.text',
      'pricing-10: its entry names no side for plans.*.features.*',
    ]);
    // A switch said to be left out by a layout that reads it.
    const contact = DRAWS['contact-8']!;
    expect(drawFaults('contact-8', { draws: but(contact.draws, 'fields.message'), leaves: [...contact.leaves, 'fields.message'] })).toEqual(['contact-8 draws fields.message, which its entry says it leaves out: 1 values are on the page']);
    // A rule on neither side.
    expect(drawFaults('contact-8', { draws: but(contact.draws, 'intro'), leaves: contact.leaves })).toEqual(['contact-8: its entry names no side for intro']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('offers-9', { draws: ['heading', 'items.*.colour'], leaves: [] })).toThrow('"items.*.colour" is no rule of the offers section.');
  });

  it('the highlight follows the item or the plan the client asked for, whichever it is', () => {
    for (const key of [...ofType('offers'), ...ofType('pricing')]) expect(alike(askedPages(key)), key).toEqual([]);
    // So that this does not pass by reading nothing: the pages of two different items are read, and they differ.
    const pages = askedPages('pricing-7');
    const first = pages[0]!;
    const second = pages[1]!;
    expect(first).not.toBe(second);
    // Known-bad: the reading says two pages that are one.
    expect(alike([first, first, second])).toEqual(['the pages of the items 0 and 1 are one']);
  });

  it('no two layouts of one type share their skeleton, with each other or with the four layouts of its type on main', () => {
    for (const size of SIZES) {
      const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key, size)]);
      expect(sharedSkeletons(pages), `${size} wording`).toEqual([]);
      // Thirty pages, thirty skeletons, the band left out of each.
      expect(new Set(pages.map(([, html]) => bare(html))).size, `${size} wording`).toBe(pages.length);
    }
  });

  it('the reading of skeletons reports one layout under two numbers, and a layout in the shape another has', () => {
    const page = pageOf('offers-9');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['offers-9', page], ['offers-11', page.replaceAll('s-offers-9-', 's-offers-11-')]])).toEqual(['offers-9 and offers-11 share their skeleton']);
    // Known-bad: pricing-5 with its price in a span of its own, as a mark would need, which with the least wording is the
    // tree of pricing-4 on main: a price, then a box holding the name.
    const first = pageOf('pricing-5', 'min').replace(/<p class="s-pricing-5-price">([^<]+)<\/p>/g, '<p class="s-pricing-5-price"><span>$1</span></p>');
    expect(first).not.toBe(pageOf('pricing-5', 'min'));
    expect(sharedSkeletons([['pricing-4', pageOf('pricing-4', 'min')], ['pricing-5', first]])).toEqual(['pricing-4 and pricing-5 share their skeleton']);
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['offers-9', page], ['pricing-5', pageOf('pricing-5')]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content, a number kept from assistive technology, or the interface text of the batch', () => {
    const seen = new Set<string>();
    const wrong: string[] = [];
    const words = (html: string, content: Content, key: string, state: string): void => {
      for (const text of ownWords(html, content)) {
        if (INTERFACE.includes(text)) seen.add(text);
        else wrong.push(`${key}, ${state}: "${text}"`);
      }
    };
    for (const key of BATCH) {
      for (const size of SIZES) words(pageOf(key, size), buildFixtureContent(designOf(key), size), key, `${size} wording`);
    }
    // Two states the four sizes never give, drawn here for every contact layout: the content asking for a booking, and
    // a site with hours and no address. Each carries words of the batch that no other wording reaches.
    for (const key of CONTACT) {
      const booking = buildFixtureContent(designOf(key));
      withBooking(booking.sections.contact as Record<string, unknown>);
      words(pageOf(key, 'default', booking), booking, key, 'a booking asked for');
      const noAddress = buildFixtureContent(designOf(key));
      delete noAddress.site.address;
      words(pageOf(key, 'default', noAddress), noAddress, key, 'hours and no address');
    }
    expect(wrong).toEqual([]);
    // Every word of the list is written by some layout of the batch, and the batch writes no other.
    expect([...seen].sort()).toEqual([...INTERFACE].sort());
    // So that this does not pass by reading nothing: the two states carry their words.
    expect(seen.has('Hours') && seen.has('Date') && seen.has('Time') && seen.has('How many people?')).toBe(true);
  });

  it('the reading of words reports a sentence of a business planted on a page, and a number a visitor can read', () => {
    const own = (html: string, key: Key): string[] => ownWords(html, buildFixtureContent(designOf(key))).filter((text) => !INTERFACE.includes(text));
    expect(own(pageOf('pricing-7').replace('</section>', '<p>Call us today for a free quote</p></section>'), 'pricing-7')).toEqual(['Call us today for a free quote']);
    // The number of a part is no word while it is kept from assistive technology, and is one when it is not.
    expect(own(pageOf('contact-10').replaceAll('s-contact-10-number" aria-hidden="true"', 's-contact-10-number"'), 'contact-10')).toEqual(['01', '02', '03']);
  });

  it('name the behaviours they use, and mark nothing without naming it', () => {
    expect(BATCH.flatMap((key) => SIZES.flatMap((size) => behaviourFaults(key, pageOf(key, size), size)))).toEqual([]);
    // So that this does not pass by reading nothing: the layouts that reveal what they mark, the one carousel, and the forms.
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('reveal'))).toEqual(['offers-6', 'offers-7', 'offers-8', 'pricing-8', 'pricing-9']);
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('carousel'))).toEqual(['offers-10']);
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('form'))).toEqual(CONTACT);
    expect(reveals(pageOf('offers-7'))).toBe(3);
    // The five rows of offers-8 rise into place; the rest are simply there.
    expect(reveals(pageOf('offers-8', 'many'))).toBe(5);
    // The reading says a mark planted on a page: a script would hide what reveal marks, and no layout would show it.
    const planted = pageOf('offers-9').replace('<th scope="row"', '<th data-reveal="" scope="row"');
    expect(planted).not.toBe(pageOf('offers-9'));
    expect(behaviourFaults('offers-9', planted, 'default')).toEqual([
      'offers-9 marks 1 element with the default wording and names no reveal, so a script would never show them',
      'offers-9, default wording: writes data-reveal, and names no interaction that reads it',
    ]);
    // And a layout that names the reveal and marks nothing: its marks taken.
    const unmarked = pageOf('offers-7').replaceAll(' data-reveal', '');
    expect(unmarked).not.toBe(pageOf('offers-7'));
    expect(behaviourFaults('offers-7', unmarked, 'default')).toEqual(['offers-7 names the reveal and marks nothing with the default wording']);
  });

  it('a line drawn on the start edge of an element that follows another gives that element room after it', () => {
    expect(BATCH.flatMap((key) => dividerFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: pricing-10 draws such a line between two tiles, and contact-10 between two parts, and each gives the element after it room of its own.
    expect(BATCH.filter((key) => /border-inline-start/.test(cssOf(key)) && /\.s-[\w-]+ \+ \.s-[\w-]+ \{[^}]*border-inline-start/.test(cssOf(key)))).toEqual(['pricing-10', 'contact-10']);
    expect(declarationsFor(cssOf('pricing-10'), '.s-pricing-10-other + .s-pricing-10-other')).toMatchObject({
      'border-inline-start': 'var(--border-w) var(--border-style) var(--line)',
      'padding-inline-start': 'var(--space-content)',
    });
    expect(declarationsFor(cssOf('contact-10'), '.s-contact-10-part + .s-contact-10-part')).toMatchObject({
      'border-inline-start': 'var(--border-w) var(--border-style) var(--line)',
      'padding-inline-start': 'var(--space-content)',
    });
    // Known-bad: the same stylesheet with the room taken out of the tile.
    const flush = cssOf('pricing-10').replace('padding-inline-start: var(--space-content);', 'padding-inline-start: 0;');
    expect(flush).not.toBe(cssOf('pricing-10'));
    expect(dividerFaults('pricing-10', flush)).toEqual(['pricing-10: ".s-pricing-10-other + .s-pricing-10-other" draws a line on the start edge and gives the element no room after it']);
  });

  it('write every number with two digits, kept from assistive technology', () => {
    /** The numbers a layout writes that no client typed: every element whose whole text is a number and is not the content. */
    const numbersOf = (key: Key, size: Size): [string, boolean][] => {
      const content = buildFixtureContent(designOf(key), size);
      const typed = stringsOf(content);
      return read(pageOf(key, size)).elements.filter((element) => /^\d+$/.test(element.text.trim()) && !typed.has(element.text.trim())).map((element) => [element.text.trim(), element.hidden]);
    };
    for (const key of BATCH) {
      for (const size of SIZES) for (const [number, hidden] of numbersOf(key, size)) expect([number, hidden], `${key}, ${size} wording`).toEqual([expect.stringMatching(/^\d{2}$/), true]);
    }
    // So that this does not pass by reading nothing: the parts of contact-10 are numbered 01, 02 and 03.
    expect(numbersOf('contact-10', 'default')).toEqual([['01', true], ['02', true], ['03', true]]);
    // The reading says a number of one character, and one a visitor can reach.
    const one = pageOf('contact-10').replace('>01<', '>1<');
    expect(one).not.toBe(pageOf('contact-10'));
    const typed = stringsOf(buildFixtureContent(designOf('contact-10'), 'default'));
    expect(read(one).elements.filter((element) => /^\d+$/.test(element.text.trim()) && !typed.has(element.text.trim())).map((element) => [element.text.trim(), element.hidden])).toEqual([['1', true], ['02', true], ['03', true]]);
  });

  it("draw the crop of a photo on the image itself, and start every column of a grid from zero", () => {
    expect(BATCH.flatMap((key) => photoFaults(key))).toEqual([]);
    expect(BATCH.flatMap((key) => cropFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: five layouts have a slot for a photograph, each drawn on its image.
    expect(BATCH.filter((key) => metaOf(key).slots.length > 0)).toEqual(['offers-6', 'offers-7', 'offers-8', 'offers-10', 'contact-7']);
    expect(tracksOf('repeat(2, minmax(0, 1fr))')).toEqual(['minmax(0, 1fr)', 'minmax(0, 1fr)']);
    expect(tracksOf('minmax(0, max-content) minmax(0, 1fr) 1fr')).toEqual(['minmax(0, max-content)', 'minmax(0, 1fr)', '1fr']);
    // Known-bad: a column that does not start from zero, a photograph in a wrapper of two shapes, and an image whose rule sets no shape.
    const wide = cssOf('offers-7').replace('repeat(2, minmax(0, 1fr))', 'repeat(2, 1fr)');
    expect(wide).not.toBe(cssOf('offers-7'));
    expect(photoFaults('offers-7', wide)).toEqual(['offers-7: ".s-offers-7-grid" sets the column "1fr", and every column starts from minmax(0, …)', 'offers-7: ".s-offers-7-grid" sets the column "1fr", and every column starts from minmax(0, …)']);
    expect(photoFaults('offers-7', cssOf('offers-7'), pageOf('offers-7').replace('<img class="ui-photo s-offers-7-photo"', '<picture><img class="ui-photo s-offers-7-photo"'))).toEqual(['offers-7: wraps its photograph in a picture, and the crop of a photo goes on the image itself']);
    const loose = cssOf('offers-7').replace('.s-offers-7-photo { aspect-ratio: 1 / 1; object-fit: cover; border-radius: var(--card-radius); }', '.s-offers-7-photo { border-radius: var(--card-radius); }');
    expect(loose).not.toBe(cssOf('offers-7'));
    expect(cropFaults('offers-7', loose)).toEqual(['offers-7: ".s-offers-7-photo" is the image of its slot, and its rule sets neither aspect-ratio nor object-fit']);
  });

  it('give every link in the words of a page a target of the least size', () => {
    expect(BATCH.flatMap((key) => linkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: the six contact layouts write links to call and to write.
    expect(BATCH.filter((key) => textLinkClasses(pageOf(key)).length > 0)).toEqual(CONTACT);
    // Known-bad: the rule of a link with its least height taken out. With the least wording there is no way to make contact.
    const low = cssOf('contact-5').replace('.s-contact-5-link { display: inline-flex; align-items: center; min-height: var(--tap-min); color: inherit; }', '.s-contact-5-link { display: inline-flex; align-items: center; color: inherit; }');
    expect(low).not.toBe(cssOf('contact-5'));
    expect(linkFaults('contact-5', low)).toEqual(['default', 'long', 'many'].map((size) => `contact-5, ${size} wording: ".s-contact-5-link" is a link in the words of the page, and no rule of its class sets min-height to var(--tap-min)`));
  });

  it('a "few" layout shows at most six items behind "Show more", and a "many" layout shows every item', () => {
    // The two types with a list: a contact form has a density in its meta and no list to show.
    const listed = BATCH.filter((key) => metaOf(key).type !== 'contact');
    const few = listed.filter((key) => metaOf(key).density === 'few');
    const many = listed.filter((key) => metaOf(key).density === 'many');
    const total = (key: Key, size: Size): number => totalOf(metaOf(key).type as Listed, size);
    // With the most items the wording holds.
    for (const key of few) expect(fewFaults(key, pageOf(key, 'many'), ITEMS[key]!, total(key, 'many')), key).toEqual([]);
    for (const key of many) expect(manyFaults(key, pageOf(key, 'many'), ITEMS[key]!, total(key, 'many')), key).toEqual([]);
    // With the default wording three items fit a "few" layout, and there is no box to open.
    for (const key of few) expect(shownItems(pageOf(key), ITEMS[key]!), key).toEqual({ open: 3, more: 0, box: false });
    // The reading says seven items left open, a box that holds nothing, a "many" page read as "few", a "few" page read as "many", and an item gone.
    const seven = `<ul>${'<li class="s-offers-7-cell"></li>'.repeat(7)}<details><summary>Show more</summary><li class="s-offers-7-cell"></li></details></ul>`;
    expect(fewFaults('offers-7', seven, ITEMS['offers-7']!, 8)).toEqual(['offers-7: 7 items stand open, and a "few" layout shows at most 6']);
    const empty = pageOf('offers-7', 'many').replace(/<ul class="s-offers-7-grid s-offers-7-rest">[\s\S]*?<\/ul>/, '');
    expect(empty).not.toBe(pageOf('offers-7', 'many'));
    expect(fewFaults('offers-7', empty, ITEMS['offers-7']!, 40)).toEqual(['offers-7: its "Show more" box holds no item']);
    expect(fewFaults('offers-9', pageOf('offers-9', 'many'), ITEMS['offers-9']!, 40)).toEqual([
      'offers-9: 40 items stand open, and a "few" layout shows at most 6',
      'offers-9: no box stands behind "Show more", and the wording holds 40 items',
    ]);
    const hidden = pageOf('offers-9').replace('</table>', '</table><details><summary>Show more</summary></details>');
    expect(manyFaults('offers-9', hidden, ITEMS['offers-9']!, 3)).toEqual(['offers-9: a "many" layout puts nothing behind "Show more"']);
    const gone = pageOf('offers-9').replace(/<tr class="s-offers-9-row">[\s\S]*?<\/tr>/, '');
    expect(gone).not.toBe(pageOf('offers-9'));
    expect(manyFaults('offers-9', gone, ITEMS['offers-9']!, 3)).toEqual(['offers-9: 2 of 3 items are on the page, and a "many" layout shows every item']);
  });

  it('no rule with columns reaches the root of a section, the highlight fills one rule where there is a list and none in a form, and no positioned, filled pseudo-element is written', () => {
    expect(BATCH.flatMap((key) => columnFaults(key))).toEqual([]);
    for (const key of BATCH) {
      expect(highlightFills(cssOf(key)), key).toHaveLength(metaOf(key).type === 'contact' ? 0 : 1);
      expect(filledPseudos(cssOf(key)), key).toEqual([]);
    }
    // Known-bad: columns written on the root of contact-8, in the place of the rule of its inner block (the row of its fields is a flex row since issue #314, and sets no columns).
    const onRoot = cssOf('contact-8').replace('.s-contact-8-inner { display: grid; gap: var(--space-content); }', '.s-contact-8 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }');
    expect(onRoot).not.toBe(cssOf('contact-8'));
    expect(columnFaults('contact-8', onRoot)).toHaveLength(SIZES.length);
    expect(columnFaults('contact-8', onRoot)[0]).toBe('contact-8, default wording: ".s-contact-8" sets columns and reaches the root of the page');
    // A second fill with the highlight, and a filled pseudo-element that is positioned.
    expect(highlightFills(`${cssOf('offers-5')}\n.s-offers-5-marked .s-offers-5-name { background: var(--highlight); }`)).toHaveLength(2);
    expect(highlightFills(cssOf('contact-5'))).toHaveLength(0);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; inset: 0; background: var(--tint); }')).toEqual(['.s-known-bad::after']);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; border-inline-start: 0.75rem solid var(--tint); }')).toEqual([]);
  });

  it('write the colours of the dark bands under the band alone or over a dark fill, and each of the two that ask for the dark band reads on both', () => {
    expect(BATCH.flatMap((key) => darkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: pricing-5 writes one colour of the dark bands, on the button of the
    // offer band, which fills with the dark colour; pricing-8 writes one, for its note, under the band; contact-7 writes
    // none: its card is the shared one, whose fill is a page band's on both bands.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0).map((key) => `${key}: ${darkRolesIn(key)}`)).toEqual(['pricing-5: 1', 'pricing-8: 1']);
    for (const key of DARK) expect(metaOf(key).band, key).toBe('dark');
    // No layout of the batch fills a class of its own with the dark colour.
    for (const key of BATCH) expect([...darkClasses(cssOf(key))], key).toEqual([]);
    // The reading says the band taken off the note of pricing-8: one reading for each wording but the least, which has no note.
    const note = cssOf('pricing-8').replace('.ui-band-dark .s-pricing-8-note', '.s-pricing-8-note');
    expect(note).not.toBe(cssOf('pricing-8'));
    expect(darkFaults('pricing-8', note)).toHaveLength(3);
    expect(darkFaults('pricing-8', note)[0]).toBe('pricing-8, default wording: ".s-pricing-8-note" sets color to --on-dark-soft, a colour of the dark bands, and p.s-pricing-8-note stands on nothing dark');
    // And the dark fill taken out from under the words of the button of the offer band: the least wording has no button.
    const unfilled = cssOf('pricing-5').replace('.s-pricing-5-marked .ui-btn-primary { background: var(--dark); color: var(--on-dark); }', '.s-pricing-5-marked .ui-btn-primary { color: var(--on-dark); }');
    expect(unfilled).not.toBe(cssOf('pricing-5'));
    expect(darkFaults('pricing-5', unfilled)).toHaveLength(3);
    expect(darkFaults('pricing-5', unfilled)[0]).toBe('pricing-5, default wording: ".s-pricing-5-marked .ui-btn-primary" sets color to --on-dark, a colour of the dark bands, and a.ui-btn.ui-btn-primary.s-pricing-5-btn stands on nothing dark');
  });

  it('every layout of the contact section gives the phone number as a link that dials it', () => {
    const PHONE = '+1 555 0100';
    for (const key of CONTACT) expect(dials(pageWith(key, 'default', (_own, content) => { content.site.phone = PHONE; })), key).toBeGreaterThan(0);
    // So that this does not pass by reading nothing: the reading says a page whose link to call was taken.
    const withoutCall = pageWith('contact-9', 'default', (_own, content) => { content.site.phone = PHONE; }).replace(/<a class="s-contact-9-link" href="tel:[^"]*">/, '<a class="s-contact-9-link">');
    expect(withoutCall).toContain(PHONE);
    expect(dials(withoutCall)).toBe(0);
  });

  /** The numbers of the steps of contact-9, in the order the page holds them. */
  const stepNumbers = (html: string): string[] => [...html.matchAll(/<span class="s-contact-9-number" aria-hidden="true">([^<]*)<\/span>/g)].map((found) => found[1]!);
  /**
   * What is wrong with the steps of contact-9 (issue #361): a row drawn where the wording holds none, or not one row a step; a row not numbered
   * from one in two digits; and rows that stand before the form on the page, where a phone would read them first.
   */
  const stepFaults = (html: string, steps: number): string[] => {
    const found = stepNumbers(html);
    const wrong: string[] = [];
    if (found.length !== steps) wrong.push(`${found.length} rows of steps are drawn, where the wording holds ${steps} steps`);
    found.forEach((number, at) => {
      if (number !== String(at + 1).padStart(2, '0')) wrong.push(`row ${at + 1} of the steps is numbered "${number}", and not ${String(at + 1).padStart(2, '0')}`);
    });
    if (found.length > 0 && html.indexOf('class="s-contact-9-steps"') < html.indexOf('class="ui-form ui-form-card"')) wrong.push('the rows of the steps stand before the form, and a phone would read them first');
    return wrong;
  };

  it('contact-9 writes what happens after the form is sent as a numbered row a step, after the form on the page, and draws no row where the wording holds no step', () => {
    const steps = (buildFixtureContent(designOf('contact-9'), 'default').sections.contact as { steps?: unknown[] }).steps?.length ?? 0;
    // So that this does not pass by reading nothing: the default wording holds three steps.
    expect(steps).toBe(3);
    expect(stepFaults(pageOf('contact-9'), steps)).toEqual([]);
    expect(stepFaults(pageOf('contact-9', 'many'), 3)).toEqual([]);
    // With the least wording, which holds no step, no row is drawn.
    expect((buildFixtureContent(designOf('contact-9'), 'min').sections.contact as { steps?: unknown[] }).steps).toEqual([]);
    expect(stepFaults(pageOf('contact-9', 'min'), 0)).toEqual([]);
    // Known-bad: the number of the first row taken off; one digit where two are asked; a row drawn where the wording holds none.
    const page = pageOf('contact-9');
    expect(stepFaults(page.replace('>01</span>', '></span>'), steps)).toEqual(['row 1 of the steps is numbered "", and not 01']);
    expect(stepFaults(page.replace('>02</span>', '>2</span>'), steps)).toEqual(['row 2 of the steps is numbered "2", and not 02']);
    expect(stepFaults(page, 0)).toEqual(['3 rows of steps are drawn, where the wording holds 0 steps']);
    // Known-bad: the rows set before the form. The two are exchanged by their classes, so the page holds the form where the rows stood.
    const exchanged = page.replaceAll('s-contact-9-steps', 's-contact-9-exchanged').replaceAll('s-contact-9-card', 's-contact-9-steps').replaceAll('s-contact-9-exchanged', 's-contact-9-card');
    expect(exchanged).not.toBe(page);
    expect(stepFaults(exchanged, steps)).toEqual(['the rows of the steps stand before the form, and a phone would read them first']);
  });

  it('contact-5 asks for the date, the time and the number of people first when the content asks for them, and for none the content does not', () => {
    // With the wording as it comes: no date, no time and no number of people, so no group leads the form.
    expect(leadFaults(pageOf('contact-5'), [])).toEqual([]);
    expect(names(pageOf('contact-5'))).toEqual(['website', 'name', 'email', 'phone', 'service', 'message']);
    expect(pageOf('contact-5')).not.toContain('s-contact-5-lead');
    // With the three switched on, they stand before the name and the email, and nothing else is asked.
    const lead = pageWith('contact-5', 'default', withBooking);
    expect(leadFaults(lead, BOOKING_ASKED)).toEqual([]);
    expect(names(lead)).toEqual(['website', 'date', 'time', 'party', 'name', 'email', 'phone', 'service', 'message']);
    expect(opened(lead.slice(lead.indexOf('class="s-contact-5-lead"'), lead.indexOf('class="s-contact-5-rest"')), 'input')).toBe(3);
    // The other five layouts keep the order of E.6, whatever is asked.
    for (const key of CONTACT.filter((one) => one !== 'contact-5')) {
      const kept = pageWith(key, 'default', withBooking);
      expect(names(kept), key).toEqual(['website', 'name', 'email', 'phone', 'service', 'date', 'time', 'party', 'message']);
      // Known-bad: that page read as one that must lead says each of the three after the name.
      expect(leadFaults(kept, BOOKING_ASKED), key).toEqual(BOOKING_ASKED.map((one) => `"${one}" is asked after the name`));
    }
    // A question on the page that the content does not want, and one wanted that is not there.
    expect(leadFaults(lead, ['date'])).toEqual(['"time" is not asked for by the content and is on the page', '"party" is not asked for by the content and is on the page']);
    expect(leadFaults(pageOf('contact-5'), BOOKING_ASKED)).toEqual(BOOKING_ASKED.map((one) => `"${one}" is asked for by the content and is not on the page`));
  });

  it("contact-7 draws the client’s photograph where the content carries one, and the plan’s grey placeholder where it carries none, each under its veil and before the card", () => {
    // The content format carries a photo on a contact section since issue #303. The fixture gives one at every size but the
    // least; there the grey photo stands in the slot, as in every layout whose slot is part of its shape.
    for (const size of SIZES) expect(backdropFaults(pageOf('contact-7', size), size !== 'min'), size).toEqual([]);
    expect(pageOf('contact-7', 'min')).toContain('<img class="ui-photo s-contact-7-photo" src="placeholder-wide-1920.webp"');
    // With a photo of the client's, the band is drawn from edge to edge, before the card.
    const SHOP: PhotoRef = { photoId: 'p-shop', alt: 'A photo of the shop' };
    const withPhoto = pageWith('contact-7', 'min', (own) => { own.photo = SHOP; });
    expect(backdropFaults(withPhoto, true)).toEqual([]);
    expect(withPhoto).toContain('src="p-shop-wide-1920.webp"');
    expect(withPhoto).toContain(`alt="${SHOP.alt}"`);
    expect(opened(withPhoto, 'img')).toBe(1);
    expect(metaOf('contact-7').slots).toEqual([{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }]);
    // Both the photo and the veil take no pointer, so what is read at the words of the card passes through them.
    expect(rulesForClass(cssOf('contact-7'), 's-contact-7-photo')).toMatchObject({ position: 'absolute', 'pointer-events': 'none', 'object-fit': 'cover' });
    expect(rulesForClass(cssOf('contact-7'), 's-contact-7-veil')).toMatchObject({ position: 'absolute', 'pointer-events': 'none' });
    // Known-bad: a slot left empty elsewhere draws the grey photo with no veil over it; read as this page, that is said twice.
    expect(backdropFaults(pageOf('offers-7', 'min'), false)).toEqual(['draws no photograph, or no veil over it', 'its photograph, or its veil, does not stand before the card']);
    // The photograph moved behind the card; the grey photo read as a photograph; and a photograph read as the grey photo.
    const tag = /<img\b[^>]*class="ui-photo s-contact-7-photo"[^>]*>/.exec(withPhoto)![0];
    const behind = withPhoto.replace(tag, '').replace('</section>', () => `${tag}</section>`);
    expect(behind).not.toBe(withPhoto);
    expect(backdropFaults(behind, true)).toEqual(['its photograph, or its veil, does not stand before the card']);
    expect(backdropFaults(pageOf('contact-7', 'min'), true)).toEqual(['draws a grey placeholder where the content carries a photograph']);
    expect(backdropFaults(withPhoto, false)).toEqual(['draws no grey placeholder where the content carries none']);
  });

  it('pricing-6 groups the plans by their period, each group a control that shares one name with the others', () => {
    const controls = (html: string): { period: string; plans: number; open: boolean }[] =>
      html.split('<details class="s-pricing-6-view"').slice(1).map((part) => ({
        period: /s-pricing-6-label">([^<]+)</.exec(part)?.[1] ?? '',
        plans: opened(part.split('</details>')[0]!, 'h3'),
        open: /^ name="[^"]+" open>/.test(part),
      }));
    // As the wording comes, every plan has a period of its own: three controls, one plan each, all under one name, which is
    // what makes a browser open one at a time. One control is written open, the one that holds the marked plan: with no plan
    // asked for, the plan in the middle (issue #299). Before, every control was written open, and Chromium kept the first only.
    expect(controls(pageOf('pricing-6'))).toEqual([{ period: 'Test per 0', plans: 1, open: false }, { period: 'Test per 1', plans: 1, open: true }, { period: 'Test per 2', plans: 1, open: false }]);
    expect(new Set([...pageOf('pricing-6').matchAll(/<details class="s-pricing-6-view" name="([^"]+)"/g)].map((found) => found[1])).size).toBe(1);
    // Two periods shared by the three plans of the wording, as a site has them: two controls, two plans and one, in the order the periods first come.
    expect(controls(pageWith('pricing-6', 'default', (own) => {
      for (const [at, plan] of (own.plans as { period?: string }[]).entries()) plan.period = at < 2 ? 'Monthly' : 'One-time';
    }))).toEqual([{ period: 'Monthly', plans: 2, open: true }, { period: 'One-time', plans: 1, open: false }]);
    // A plan whose period is blank counts as no period: it leaves its control, and the blank is on no control. The marked plan
    // has no period then, so the first period is the one written open.
    const blank = pageWith('pricing-6', 'default', (own) => { (own.plans as { period?: string }[])[0]!.period = '   '; });
    expect(controls(blank)).toEqual([{ period: 'Test per 1', plans: 1, open: true }, { period: 'Test per 2', plans: 1, open: false }]);
    expect(blank).toContain('s-pricing-6-loose');
    // With no period at all there is no control, and every plan stands in one list.
    const none = pageOf('pricing-6', 'min');
    expect(none).not.toContain('<details');
    expect(opened(none.slice(none.indexOf('s-pricing-6-loose"')), 'h3')).toBe(2);
    // The reading says a page with the name taken off its controls.
    const unnamed = pageOf('pricing-6').replaceAll(' name="pricing-period"', '');
    expect(unnamed).not.toBe(pageOf('pricing-6'));
    expect((unnamed.match(/<details class="s-pricing-6-view" name=/g) ?? []).length).toBe(0);
  });

  it('offers-6 puts in the large card the first item the client asked to highlight, or the first when none is, and the card says so', () => {
    const items = (buildFixtureContent(designOf('offers-6')).sections.offers as { items: { name: string }[] }).items.map((item) => item.name);
    expect(items).toEqual(['Test name 0', 'Test name 1', 'Test name 2']);
    // With none asked for, the first item is in the large card, and the card does not say the client asked for it.
    expect(featuredFaults(pageOf('offers-6'), items, -1)).toEqual([]);
    const asked = pageWith('offers-6', 'default', (own) => { (own.items as { highlighted?: boolean }[])[2]!.highlighted = true; });
    expect(asked).not.toBe(pageOf('offers-6'));
    expect(featuredFaults(asked, items, 2)).toEqual([]);
    // The rows hold every other item, in their order.
    expect(read(asked).elements.filter((element) => element.classes.includes('s-offers-6-row-name')).map((element) => element.text)).toEqual(['Test name 0', 'Test name 1']);
    // Known-bad: the page read as one where none is asked for, where the first is asked for, and the page where none is
    // asked for read as one where the second is.
    expect(featuredFaults(asked, items, -1)).toEqual([
      'the large card holds "Test name 2", and with none asked for it holds "Test name 0"',
      'the card says the client asked for its item, and none is asked for',
      'the rows hold "Test name 0", "Test name 1", and every other item is "Test name 1", "Test name 2"',
    ]);
    expect(featuredFaults(asked, items, 0)).toEqual([
      'the large card holds "Test name 2", and the item asked for is "Test name 0"',
      'the rows hold "Test name 0", "Test name 1", and every other item is "Test name 1", "Test name 2"',
    ]);
    expect(featuredFaults(pageOf('offers-6'), items, 1)).toEqual([
      'the large card holds "Test name 0", and the item asked for is "Test name 1"',
      'the card does not say that the client asked for its item',
      'the rows hold "Test name 1", "Test name 2", and every other item is "Test name 0", "Test name 2"',
    ]);
  });

  it('the sweep reads the layouts on the page band under a limit that grows with their number, which this batch took from 67 to 79', () => {
    const onPage = [...LAYOUTS.values()].filter((mod) => mod.meta.band === 'page').length;
    expect(onPage).toBeGreaterThanOrEqual(79);
    expect(BATCH.filter((key) => metaOf(key).band === 'page')).toEqual(['offers-5', 'offers-6', 'offers-8', 'offers-10', 'pricing-5', 'pricing-6', 'pricing-7', 'pricing-9', 'pricing-10', 'contact-5', 'contact-8', 'contact-10']);
    // The sweep gives the reading over the grid a limit that grows with their number (K.3, batch H), so that no run of
    // it is cut off by the thirty seconds Playwright gives a test, however many layouts are on the band.
    const spec = readFileSync(join(ROOT, 'tests/sweep/layouts.spec.ts'), 'utf8');
    const limit = (text: string): string[] => (text.includes('test.setTimeout(ON_THE_PAGE.length * GRID_READING_MS_PER_LAYOUT);') ? [] : ['tests/sweep/layouts.spec.ts: the limit of the test over the grid is not computed from the number of the layouts on the page band']);
    expect(limit(spec)).toEqual([]);
    // Known-bad: a limit written by hand, which the next batch outruns.
    expect(limit(spec.replace('test.setTimeout(ON_THE_PAGE.length * GRID_READING_MS_PER_LAYOUT);', 'test.setTimeout(180_000);'))).toEqual(['tests/sweep/layouts.spec.ts: the limit of the test over the grid is not computed from the number of the layouts on the page band']);
  });
});
