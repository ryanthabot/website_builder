import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Button, Content, ContentOf, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The eighteen layouts of Task 2.2, wave 2, batch H (issue #205), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads, as
 * `layouts-wave-2-batch-f.test.ts` and `layouts-wave-2-batch-g.test.ts` do for batches F and G:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them. The four layouts of each type that are on `main` (1 to 4) are read with
 *   the batch: thirty pages, thirty skeletons.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content or
 *   the interface text this batch writes ("Address", "Phone", "Hours", "Get directions").
 * - **That a layout names the behaviours it uses.** None of the eighteen names one, so no page carries a mark of one:
 *   a mark would hide what it is on, or wait for a script that never comes.
 * - **That no rule with columns reaches the root of a section**, and that the highlight colour fills one thing at most.
 * - **That the colours of the dark bands are written over a dark fill only**, under `.ui-band-dark`.
 * - **That no positioned, filled pseudo-element stands over a text.** The top edge of cta-8 is drawn by two that stand in the flow.
 * - **That a "many" reviews layout shows every review** and puts nothing behind "Show more".
 * - **That no word of location-10 stands on its photograph**: the photo and the veil take no pointer, and every word is on
 *   the opaque card. The content carries no photo for a location section, so none is drawn and no placeholder either;
 *   with one given under `photo`, the photo is drawn and every word is still on the card.
 * - **The places and the photograph of a location section (issue #217)**: location-9 draws the one place of the site as
 *   a row where the section holds no places, and a row for each place where it does; location-10 draws a photograph only
 *   where the section carries one. Both ways are read; the fields themselves are held in
 *   `tests/unit/content-optional-fields.test.ts`.
 * - **That no link in the words of a page is shorter than a touch target**: a link that is no button gets the least height
 *   of one by a rule of its own class.
 * - **That the sweep reads the layouts on the page band under a limit that grows with their number, and that the plan says
 *   so** (K.3), and that the reading of it reports a known-bad. Batch H took those layouts from 51 to 60, and the thirty
 *   seconds of a test ran out.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const ROOT = process.cwd();

const BATCH = [
  'reviews-5', 'reviews-6', 'reviews-7', 'reviews-8', 'reviews-9', 'reviews-10',
  'location-5', 'location-6', 'location-7', 'location-8', 'location-9', 'location-10',
  'cta-5', 'cta-6', 'cta-7', 'cta-8', 'cta-9', 'cta-10',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The four layouts of each type that are on `main`, read with the batch where layouts of one type are held to each other. */
const REFERENCE = [
  'reviews-1', 'reviews-2', 'reviews-3', 'reviews-4',
  'location-1', 'location-2', 'location-3', 'location-4',
  'cta-1', 'cta-2', 'cta-3', 'cta-4',
] as const;
/** The layouts that ask for the dark band. */
const DARK = ['reviews-7', 'location-5', 'location-10'] as const;
/** The interface text the layouts of this batch write: the name of a detail and the one button a location layout writes by hand. No business wrote any of it. */
const INTERFACE = new Set(['Address', 'Phone', 'Hours', 'Get directions']);
/** The attributes of the root that the shared part writes, and the mark of an example. Any other `data-` attribute is the mark of an interaction. */
const NOT_A_MARK = new Set(['data-band', 'data-section', 'data-sample']);

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};

const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;
const cssOf = (key: string): string => layoutCss(metaOf(key).type, metaOf(key).layout);

/** A page of one layout, with the wording of a size. */
const designOf = (key: string): Design => {
  const meta = metaOf(key);
  return { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: meta.type, type: meta.type, layout: meta.layout }] };
};
const pageOf = (key: string, size: Size = 'default', content = buildFixtureContent(designOf(key), size)): string => {
  const design = designOf(key);
  return renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
};
/** The layout with another content: `set` changes the content of its section. */
const pageWith = (key: string, size: Size, set: (own: Record<string, unknown>, content: Content) => void): string => {
  const content = buildFixtureContent(designOf(key), size);
  set(content.sections[metaOf(key).type] as Record<string, unknown>, content);
  return pageOf(key, size, content);
};
/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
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

/** A rule of a section and one side of the page: what the layout draws of it, or what it leaves out. */
interface Entry {
  draws: string[];
  leaves: string[];
}

const ALL_REVIEWS: string[] = ['heading', 'reviews.*.quote', 'reviews.*.name', 'reviews.*.context', 'reviews.*.date'];
/** The photograph of the place and the places of the section (issue #217): location-9 draws the places and location-10 the photograph, and no other layout of this batch draws either. */
const NOT_DRAWN = ['photo', 'places.*.name', 'places.*.address', 'places.*.hours.*.days', 'places.*.hours.*.time', 'places.*.directionsUrl'];
/** The places, each with its hours and the way there. */
const PLACES = ['places.*.name', 'places.*.address', 'places.*.hours.*.days', 'places.*.hours.*.time', 'places.*.directionsUrl'];
/** The reviews, and not the source they come from. */
const REVIEWS: Entry = { draws: ALL_REVIEWS, leaves: ['source.platform', 'source.url', 'source.rating'] };
/** The reviews and their source. */
const REVIEWS_WITH_SOURCE: Entry = { draws: [...ALL_REVIEWS, 'source.platform', 'source.url', 'source.rating'], leaves: [] };
/** The words and the two buttons of a call to action: no photo, as the rows of 5 to 10 name none. */
const CTA: Entry = { draws: ['heading', 'text', 'button', 'secondaryButton'], leaves: ['photo'] };
/** Where and when, as its row names them. */
const ADDRESS_AND_HOURS: Entry = { draws: ['heading', 'showAddress', 'showHours', 'note'], leaves: ['areas.*', 'directionsUrl', ...NOT_DRAWN] };
/** The way there too. */
const WITH_DIRECTIONS: Entry = { draws: ['heading', 'showAddress', 'showHours', 'note', 'directionsUrl'], leaves: ['areas.*', ...NOT_DRAWN] };

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, Entry> = {
  'reviews-5': REVIEWS_WITH_SOURCE,
  'reviews-6': REVIEWS_WITH_SOURCE,
  'reviews-7': REVIEWS,
  'reviews-8': REVIEWS,
  'reviews-9': REVIEWS,
  'reviews-10': REVIEWS,
  'location-5': ADDRESS_AND_HOURS,
  'location-6': ADDRESS_AND_HOURS,
  // The hours are not drawn: its row names a large heading, the address and two buttons.
  'location-7': { draws: ['heading', 'showAddress', 'note', 'directionsUrl'], leaves: ['showHours', 'areas.*', ...NOT_DRAWN] },
  'location-8': WITH_DIRECTIONS,
  // A row for each place (issue #217): its name, its address, its hours and the way there of the place. The way there
  // of the section itself is drawn only where the section holds no place, which the fixture's wording never does.
  'location-9': { draws: ['heading', 'showAddress', 'showHours', 'note', ...PLACES], leaves: ['areas.*', 'directionsUrl', 'photo'] },
  // The photograph of the place behind the card (issue #217). No places.
  'location-10': { draws: ['heading', 'showAddress', 'showHours', 'note', 'directionsUrl', 'photo'], leaves: ['areas.*', ...PLACES] },
  // Issue #353: where the client chose a photograph, the card is split and the photograph stands at its start.
  'cta-5': { draws: ['heading', 'text', 'button', 'secondaryButton', 'photo'], leaves: [] },
  'cta-6': CTA,
  'cta-7': CTA,
  'cta-8': CTA,
  'cta-9': CTA,
  'cta-10': CTA,
};

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown): boolean {
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A web address is on a page as the address of a link, never as a word.
  if (rule.type === 'url') return typeof value === 'string' && html.includes(`href="${escaped(value)}"`);
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') {
    return typeof value === 'object' && value !== null && typeof (value as Button).label === 'string' && new RegExp(`>${escaped((value as Button).label)}(?:<svg[\\s\\S]*?</svg>)?</a>`).test(html);
  }
  return typeof value === 'string' && html.includes(`>${escaped(value)}<`);
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, rule, value)).length, of: values.length };
}

/** Writes `value` where a path of the rules lands in the content, as "reviews.2.context". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/**
 * How many of the values a switch reaches change the page. A switch is drawn when the page with it on differs from the
 * page with it off: the label of a switch is never on the page, so a text cannot be looked for.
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
  // A value of a place (issue #217) is named as no other value is, "placed" and where it is: the fixture gives the
  // days and the hours of a place the same texts as those of the site, and its way there the same address as the
  // section's, which a layout draws from the site or the section while it draws no place at all.
  for (const { path, type: kind } of SECTION_RULES[type].fields.filter((one) => one.path.startsWith('places.'))) {
    for (const { where } of expand(content.sections[type] ?? {}, path)) {
      // A way there is a web address, as a link must be one for the renderer to write it.
      setAt(content.sections[type] as Record<string, unknown>, where, kind === 'url' ? `https://example.com/placed/${where}` : `placed ${where}`);
    }
  }
  const html = pageOf(key, 'default', content);
  const ofRule = (path: string): { on: number; of: number } => {
    const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
    if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
    if (rule.type === 'boolean') return switchesRead(html, key, type, content, rule);
    return onThePage(html, type, content, path);
  };
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const { on, of } = ofRule(path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const { on, of } = ofRule(path);
    if (on !== 0) wrong.push(`${key} draws ${path}, which its entry says it leaves out: ${on} of ${of} values are on the page`);
  }
  for (const { path } of SECTION_RULES[type].fields) {
    if (!entry.draws.includes(path) && !entry.leaves.includes(path)) wrong.push(`${key}: its entry names no side for ${path}`);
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
  /** Its opening tag hides it from assistive technology. */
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
  const open: Element[] = [];
  const elements: Element[] = [];
  const lines: string[] = [];
  for (const token of html.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith('<')) {
      const tag = /^<\/?([\w-]+)/.exec(token)?.[1];
      if (!tag) continue;
      if (token.startsWith('</')) {
        open.pop();
        continue;
      }
      const classes = (/\sclass="([^"]*)"/.exec(token)?.[1] ?? '').split(/\s+/).filter(Boolean);
      const element: Element = {
        tag,
        classes,
        attributes: [...token.matchAll(/\s(data-[\w-]+)(?:=|\s|>)/g)].map((found) => found[1]!),
        parent: open.at(-1),
        text: '',
        hidden: /\saria-hidden="true"/.test(token),
      };
      elements.push(element);
      const shared = classes.filter((one) => one.startsWith('ui-'));
      lines.push(`${'  '.repeat(open.length)}${tag}${shared.length ? `.${shared.join('.')}` : ''}`);
      if (!VOID.has(tag) && !token.endsWith('/>')) open.push(element);
    } else if (open.at(-1)) {
      open.at(-1)!.text += token;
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
function sharedSkeletons(pages: [key: string, html: string][], skeletonOf: (html: string) => string = bare): string[] {
  const typeOf = (key: string): string => key.replace(/-\d+$/, '');
  const wrong: string[] = [];
  pages.forEach(([one, html], at) => {
    for (const [other, otherHtml] of pages.slice(at + 1)) {
      if (typeOf(one) === typeOf(other) && skeletonOf(html) === skeletonOf(otherHtml)) wrong.push(`${one} and ${other} share their skeleton`);
    }
  });
  return wrong;
}

const nameOf = (element: Element): string => `${element.tag}${element.classes.length ? `.${element.classes.join('.')}` : ''}`;

/** Whether an element is the one named by its class, or is inside it. */
function within(element: Element | undefined, className: string): boolean {
  for (let at = element; at; at = at.parent) if (at.classes.includes(className)) return true;
  return false;
}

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
 * The words of a page that are neither the content, nor a number out of the reach of assistive technology, nor the
 * interface text the layouts of this batch write. Each string of the content is taken out of a text, and what is left
 * must be nothing but such a number, a comma or a space.
 */
function ownWords(html: string, content: Content): string[] {
  const known = [...stringsOf(content)].sort((one, other) => other.length - one.length);
  const out: string[] = [];
  for (const element of read(html).elements) {
    const text = element.text.trim();
    if (text === '' || INTERFACE.has(text)) continue;
    if (element.hidden && /^\d{1,3}$/.test(text)) continue;
    let rest = text;
    for (const one of known) rest = rest.split(escaped(one)).join(' ');
    if (!/^[\s,]*$/.test(rest)) out.push(text);
  }
  return [...new Set(out)];
}

// ---------- The marks of the interactions ----------

/** The marks of an interaction on a page that no layout of this batch names, with the wording that carries them. */
function markFaults(key: Key, html: string, size: Size): string[] {
  const marks = [...new Set(read(html).elements.flatMap((element) => element.attributes))].filter((name) => !NOT_A_MARK.has(name));
  return marks.map((name) => `${key}, ${size} wording: writes ${name}, and no layout of this batch names the interaction that reads it`);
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
 * under `.ui-band-dark`; with no band in its selector it must set the dark fill of its own element, or reach only what
 * stands on an element the stylesheet fills with the dark colour. `css` stands in for the stylesheet of the layout, as
 * a scratch copy with a fault in it.
 */
function darkFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  const dark = darkClasses(css);
  const bare: { selector: string; property: string; role: string }[] = [];
  postcss.parse(css).walkRules((rule) => {
    const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
    const ownFill = decls.some((decl) => /^background(?:-color)?$/.test(decl.prop) && fillsDark(decl.value));
    if (ownFill) return;
    for (const decl of decls) {
      if (!COLOURS_TEXT(decl.prop)) continue;
      for (const role of rolesIn(decl.value).filter(isDark)) {
        for (const selector of rule.selectors) if (!selector.includes('.ui-band-dark')) bare.push({ selector, property: decl.prop, role });
      }
    }
  });
  for (const one of bare) {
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

/** The declarations of the rules of a stylesheet written on one selector alone, outside any at-rule, by property. Empty when the selector has none. */
function ruleFor(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(selector)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}

/** The declarations of the rules of a stylesheet written on a class, alone or with the tag before it (`a.s-reviews-5-platform`), outside any at-rule, by property. */
function rulesForClass(css: string, name: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule') return;
    if (!rule.selectors.every((selector) => selector === `.${name}` || selector.endsWith(`.${name}`))) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}

// ---------- The links in the words of a page ----------

/** The classes a page gives to its links that are no button: links in the words of the page, each drawn by a rule of the layout. */
function textLinkClasses(html: string): string[] {
  return [
    ...new Set(read(html).elements.filter((element) => element.tag === 'a' && !element.classes.includes('ui-btn')).flatMap((element) => element.classes.filter((name) => name.startsWith('s-')))),
  ];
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

// ---------- The limit of the reading over the grid ----------

/** What is wrong with the sweep's reading of the layouts on the page band over a grid, and with what the plan says of it. Empty when the limit grows with the number of layouts, the reading is proven on a known-bad, and K.3 says both. */
function limitFaults(spec: string, k3: string): string[] {
  const wrong: string[] = [];
  // A number written by hand is a limit that the next batch outruns.
  if (!/test\.setTimeout\(ON_THE_PAGE\.length \* GRID_READING_MS_PER_LAYOUT\);/.test(spec)) wrong.push('tests/sweep/layouts.spec.ts: the limit of the test over the grid is not computed from the number of the layouts on the page band');
  if (!/const GRID_READING_MS_PER_LAYOUT = \d+;/.test(spec)) wrong.push('tests/sweep/layouts.spec.ts: what one layout costs the reading is not named');
  // The reading is one function, which the test and the known-bad both call.
  if (!/async function readOnTheGrid\(/.test(spec)) wrong.push('tests/sweep/layouts.spec.ts: the reading over the grid is not one function');
  const known = spec.match(/test\('(the reading of the layouts on the page band[^']*)', async \(\{ page \}\) => \{[\s\S]*?readOnTheGrid\(/);
  if (!known) wrong.push('tests/sweep/layouts.spec.ts: no test gives the reading over the grid a text that does not pass');
  for (const words of ['a limit that grows with their number', 'from 51 to 60', 'The limit hides no layout']) {
    if (!k3.includes(words)) wrong.push(`plan.md, K.3: it does not say "${words}"`);
  }
  return wrong;
}

// ---------- "Many" ----------

/** What a page holds before its "Show more" box and inside it, counted by what opens an item. */
function shownItems(html: string, item: string): { open: number; more: number; box: boolean } {
  const count = (part: string): number => part.split(item).length - 1;
  const cut = html.indexOf('<details');
  return cut === -1 ? { open: count(html), more: 0, box: false } : { open: count(html.slice(0, cut)), more: count(html.slice(cut)), box: true };
}

/** What is wrong with how a "many" layout shows its items. Empty when every item of the wording is on the page and nothing waits to be opened. */
function manyFaults(key: string, html: string, item: string, total: number): string[] {
  const { open, box } = shownItems(html, item);
  const wrong: string[] = [];
  if (open !== total) wrong.push(`${key}: ${open} of ${total} items are on the page, and a "many" layout shows every item`);
  if (box) wrong.push(`${key}: a "many" layout puts nothing behind "Show more"`);
  return wrong;
}

// ---------- The readings ----------

const PLAN = readPlan();
const rowOf = (key: string): Brief | undefined => briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout);

describe('the eighteen layouts of wave 2, batch H', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
    for (const key of REFERENCE) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    expect(BATCH.flatMap((key) => metaFaults(metaOf(key), rowOf(key)))).toEqual([]);
    // Three types are read, and each table has the rows of the layouts of the batch after the four that are on main.
    for (const type of ['reviews', 'location', 'cta'] as const) expect(briefs(PLAN, type).map((row) => row.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Only the table of the reviews has the column, and every reviews layout of the batch is "many".
    expect(briefs(PLAN, 'reviews').slice(4).map((row) => row.density)).toEqual(['many', 'many', 'many', 'many', 'many', 'many']);
    for (const type of ['location', 'cta'] as const) expect(briefs(PLAN, type)[4]!.density, type).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    expect(metaFaults({ ...metaOf('location-6'), name: 'Another name', band: 'dark' }, rowOf('location-6'))).toEqual([
      'location-6: its name is "Another name", and its row says "One line"',
      'location-6: its band is dark, and its row says surface',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('cta-5'), density: 'few' }, rowOf('cta-5'))).toEqual([]);
    expect(metaFaults({ ...metaOf('reviews-8'), density: 'few' }, rowOf('reviews-8'))).toEqual(['reviews-8: its density is few, and its row says many']);
    expect(metaFaults(metaOf('cta-5'), undefined)).toEqual(['cta-5: plan.md gives no row for layout 5 of cta']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    expect(BATCH.flatMap((key) => drawFaults(key, DRAWS[key]))).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    // The source said to be left out by a layout that draws it: the platform, its address and the rating, each said.
    const drawn = (path: string): string => `reviews-5 draws ${path}, which its entry says it leaves out: 1 of 1 values are on the page`;
    expect(drawFaults('reviews-5', REVIEWS)).toEqual([drawn('source.platform'), drawn('source.url'), drawn('source.rating')]);
    // The source said to be drawn by a layout that leaves it out. A web address is read as the address of a link, never as a word.
    const missing = (path: string): string => `reviews-7 does not draw ${path}: 0 of 1 values are on the page`;
    expect(drawFaults('reviews-7', REVIEWS_WITH_SOURCE)).toEqual([missing('source.platform'), missing('source.url'), missing('source.rating')]);
    // The hours a layout does not read, said to be drawn; and the way there said to be left out by one that draws it.
    expect(drawFaults('location-7', WITH_DIRECTIONS)).toEqual(['location-7 does not draw showHours: 0 of 1 values are on the page']);
    expect(drawFaults('location-8', ADDRESS_AND_HOURS)).toEqual(['location-8 draws directionsUrl, which its entry says it leaves out: 1 of 1 values are on the page']);
    // The photo of a call to action, which no layout of the batch draws.
    expect(drawFaults('cta-6', { draws: ['heading', 'text', 'button', 'secondaryButton', 'photo'], leaves: [] })).toEqual(['cta-6 does not draw photo: 0 of 1 values are on the page']);
    // A rule on neither side.
    expect(drawFaults('cta-6', { draws: ['heading'], leaves: [] })).toEqual(['cta-6: its entry names no side for text', 'cta-6: its entry names no side for button', 'cta-6: its entry names no side for secondaryButton', 'cta-6: its entry names no side for photo']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('cta-6', { draws: ['headline'], leaves: [] })).toThrow('"headline" is no rule of the cta section.');
  });

  it('no two layouts of one type share their skeleton, with each other or with the four layouts of its type on main', () => {
    const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key)]);
    expect(sharedSkeletons(pages)).toEqual([]);
    // Thirty pages, thirty skeletons, the band left out of each.
    expect(new Set(pages.map(([, html]) => bare(html))).size).toBe(pages.length);
    // So that this does not pass by holding nothing: the reading of the earlier batches, with the band in the skeleton, says the same.
    expect(sharedSkeletons(pages, (html) => read(html).skeleton)).toEqual([]);
  });

  it('with the least wording too, no two layouts of one type share their skeleton', () => {
    // With the least wording every optional text is gone, and what each layout makes of the rest is its tree: thirty pages.
    const least = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key, 'min')]);
    expect(sharedSkeletons(least)).toEqual([]);
    expect(new Set(least.map(([, html]) => bare(html))).size).toBe(least.length);
    // So that this does not pass by reading nothing: with the least wording a location section still has the town of its address and the way there.
    expect(opened(pageOf('location-10', 'min'), 'a')).toBe(1);
    expect(pageOf('location-10', 'min')).toContain('Test town or city 0');
  });

  it('the reading of skeletons reports one layout under two numbers, and a layout in the shape another has', () => {
    const page = pageOf('reviews-8');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['reviews-8', page], ['reviews-11', page.replaceAll('s-reviews-8-', 's-reviews-11-')]])).toEqual(['reviews-8 and reviews-11 share their skeleton']);
    // Known-bad: reviews-9 as it was first written, a list of a quotation and a line with the name, which is the tree of reviews-8.
    const ninth = pageOf('reviews-9')
      .replace('<div class="s-reviews-9-cols">', '<ul class="s-reviews-9-cols">')
      .replaceAll('<figure class="s-reviews-9-item', '<li class="s-reviews-9-item')
      .replaceAll('<figcaption class="s-reviews-9-who">', '<p class="s-reviews-9-who">')
      .replaceAll('</figcaption>', '</p>')
      .replaceAll('</figure>', '</li>')
      .replace('</li></div></div></section>', '</li></ul></div></section>');
    expect(ninth).not.toBe(pageOf('reviews-9'));
    expect(sharedSkeletons([['reviews-8', page], ['reviews-9', ninth]])).toEqual(['reviews-8 and reviews-9 share their skeleton']);
    // The two ask for two bands (the eighth the page band, the ninth the surface band): a reading with the band in the skeleton
    // would let the shape pass, which is why the band is left out here.
    expect(sharedSkeletons([['reviews-8', page], ['reviews-9', ninth]], (html) => read(html).skeleton)).toEqual([]);
    // Known-bad: cta-7 as it was first written, its two buttons in a box, which is the tree of cta-6 with the least wording.
    const seventh = pageOf('cta-7', 'min').replace('<ul class="s-cta-7-pair s-cta-7-one"><li>', '<div class="s-cta-7-pair s-cta-7-one">').replace('</li></ul>', '</div>');
    expect(seventh).not.toBe(pageOf('cta-7', 'min'));
    expect(sharedSkeletons([['cta-6', pageOf('cta-6', 'min')], ['cta-7', seventh]])).toEqual(['cta-6 and cta-7 share their skeleton']);
    // Known-bad: two location layouts that draw a bare container, as the third does with the least wording, are one tree.
    const empty = '<section id="location" class="s-location-9 ui-band-page" data-band="page" data-section="location"><div class="ui-container"></div></section>';
    expect(opened(pageOf('location-3', 'min'), 'span')).toBe(0);
    expect(sharedSkeletons([['location-3', empty], ['location-9', pageOf('location-3', 'min')]])).toEqual(['location-3 and location-9 share their skeleton']);
    // The pairs that come closest, as they are: the list of reviews-8 and the figures of reviews-9, the two layouts beside a rule.
    for (const [one, other] of [['reviews-5', 'reviews-8'], ['reviews-8', 'reviews-9'], ['reviews-6', 'reviews-9'], ['reviews-6', 'reviews-7'], ['reviews-1', 'reviews-8'], ['reviews-3', 'reviews-10'], ['location-2', 'location-6'], ['location-1', 'location-10'], ['location-4', 'location-7'], ['cta-3', 'cta-10'], ['cta-1', 'cta-8'], ['cta-2', 'cta-6'], ['cta-1', 'cta-5']] as const) {
      for (const size of SIZES) expect(sharedSkeletons([[one, pageOf(one, size)], [other, pageOf(other, size)]]), `${one} and ${other}, ${size} wording`).toEqual([]);
    }
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['cta-6', pageOf('cta-6')], ['location-7', pageOf('location-7')]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content or the interface text of this batch', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => ownWords(pageOf(key, size), buildFixtureContent(designOf(key), size)).map((text) => `${key}, ${size} wording: "${text}"`)));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the interface text is on the pages, and the note of a location is a marketing line that was drawn.
    const location = pageOf('location-5');
    for (const word of ['Address', 'Phone', 'Hours']) expect(read(location).elements.some((element) => element.text === word), word).toBe(true);
    expect(read(pageOf('location-8')).elements.some((element) => element.text === 'Get directions')).toBe(true);
    expect(pageOf('location-5')).toContain('Free parking behind the building.');
  });

  it('the reading of words reports a sentence of a business planted on a page', () => {
    const content = buildFixtureContent(designOf('cta-5'));
    expect(ownWords(pageOf('cta-5').replace('</section>', '<p>Call today for a free quote</p></section>'), content)).toEqual(['Call today for a free quote']);
    // The words of the interface are allowed, and the same words with one more of a business are not.
    const location = buildFixtureContent(designOf('location-8'));
    expect(ownWords(pageOf('location-8'), location)).toEqual([]);
    expect(ownWords(pageOf('location-8').replace('>Get directions</a>', '>Get directions today</a>'), location)).toEqual(['Get directions today']);
  });

  it('name no behaviour, and write no mark of one', () => {
    expect(BATCH.filter((key) => metaOf(key).behaviours.length > 0)).toEqual([]);
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => markFaults(key, pageOf(key, size), size)));
    expect(wrong).toEqual([]);
    // The reading says a mark planted on a page: a script would hide what reveal marks, and no layout would show it.
    const page = pageOf('cta-9').replace('<span class="s-cta-9-tile">', '<span class="s-cta-9-tile" data-reveal="">');
    expect(page).not.toBe(pageOf('cta-9'));
    expect(markFaults('cta-9', page, 'default')).toEqual(['cta-9, default wording: writes data-reveal, and no layout of this batch names the interaction that reads it']);
  });

  it('no rule with columns reaches the root of a section', () => {
    expect(BATCH.flatMap((key) => columnFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: ten layouts set columns somewhere.
    const withColumns = BATCH.filter((key) => /grid-template-columns/.test(cssOf(key)));
    expect(withColumns.length).toBeGreaterThanOrEqual(9);
    // Known-bad: the columns written on the class the root carries, as process-9 once had.
    const fixed = cssOf('cta-10').replace('.s-cta-10-band { grid-template-columns', '.s-cta-10 { grid-template-columns');
    expect(fixed).not.toBe(cssOf('cta-10'));
    expect(columnFaults('cta-10', fixed)).toHaveLength(SIZES.length);
    expect(columnFaults('cta-10', fixed)[0]).toBe('cta-10, default wording: ".s-cta-10" sets columns and reaches the root of the page');
  });

  it('fill nothing with the highlight colour, and at most one thing', () => {
    for (const key of BATCH) expect(highlightFills(cssOf(key)), key).toEqual([]);
    // The reading says a use planted in memory.
    expect(highlightFills(`${cssOf('cta-10')}\n.s-cta-10-band { background: var(--highlight); }`)).toEqual(['.s-cta-10-band']);
    // The colour verified on the highlight is not the highlight itself.
    expect(highlightFills('.s-known-bad { background: var(--on-highlight); }')).toEqual([]);
  });

  it('write the colours of the dark bands over a dark fill only, and each of the three that ask for the dark band asks for it', () => {
    expect(BATCH.flatMap((key) => darkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: the grid of reviews and the rows of location write them under the band.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0).map((key) => `${key}: ${darkRolesIn(key)}`)).toEqual(['reviews-7: 4', 'location-5: 8']);
    // The card of location-10 writes none of its own: the shared card gives what it holds the colours of a page band.
    expect(darkRolesIn('location-10')).toBe(0);
    for (const key of DARK) expect(metaOf(key).band, key).toBe('dark');
    // No layout of the batch fills a class of its own with the dark colour.
    for (const key of BATCH) expect([...darkClasses(cssOf(key))], key).toEqual([]);
  });

  it('the reading of dark colours reports the band taken off a rule', () => {
    const strip = cssOf('reviews-7').replace('.ui-band-dark .s-reviews-7-quote', '.s-reviews-7-quote');
    expect(strip).not.toBe(cssOf('reviews-7'));
    const withoutBand = darkFaults('reviews-7', strip);
    // The quotation stands on nothing dark with every wording: there is always at least one review.
    expect(withoutBand).toHaveLength(SIZES.length);
    expect(withoutBand[0]).toBe('reviews-7, default wording: ".s-reviews-7-quote" sets color to --on-dark, a colour of the dark bands, and blockquote.s-reviews-7-quote stands on nothing dark');
  });

  it('draw no pseudo-element that is positioned and filled', () => {
    for (const key of BATCH) expect(filledPseudos(cssOf(key)), key).toEqual([]);
    // The top edge of cta-8 is drawn by two pseudo-elements that stand in the flow, with a border and no fill: the reading of each rule says so.
    for (const pseudo of ['.s-cta-8-head::before', '.s-cta-8-head::after']) {
      const edge = ruleFor(cssOf('cta-8'), pseudo);
      expect(edge, pseudo).toMatchObject({ content: '""', 'border-top': 'var(--border-w) var(--border-style) var(--line-strong)' });
      expect(edge.position, pseudo).toBeUndefined();
      expect(Object.keys(edge).some((property) => /^background/.test(property)), pseudo).toBe(false);
    }
    // The reading says one.
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; inset: 0; background: var(--tint); }')).toEqual(['.s-known-bad::after']);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; border-inline-start: 0.75rem solid var(--tint); }')).toEqual([]);
  });

  it('a "many" reviews layout shows every review and puts nothing behind "Show more"', () => {
    const wrong: string[] = [];
    const reviews = BATCH.filter((key) => metaOf(key).type === 'reviews');
    expect(reviews.map((key) => metaOf(key).density)).toEqual(Array.from({ length: 6 }, () => 'many'));
    for (const key of reviews) {
      const html = pageOf(key, 'many');
      // So that this does not pass on a wording with no more than the layout shows: 24 reviews, the most a section holds.
      const total = (buildFixtureContent(designOf(key), 'many').sections.reviews as { reviews: unknown[] }).reviews.length;
      expect(total).toBe(24);
      expect(shownItems(html, '<blockquote').open + shownItems(html, '<blockquote').more, key).toBe(total);
      wrong.push(...manyFaults(key, html, '<blockquote', total));
    }
    expect(wrong).toEqual([]);
    // Known-bad: the carousel of batch C read as "many" keeps 18 of its reviews behind its box.
    expect(manyFaults('reviews-2', pageOf('reviews-2', 'many'), '<blockquote', 24)).toEqual([
      'reviews-2: 6 of 24 items are on the page, and a "many" layout shows every item',
      'reviews-2: a "many" layout puts nothing behind "Show more"',
    ]);
    // The card grid on main, read the same way: nothing is wrong.
    expect(manyFaults('reviews-1', pageOf('reviews-1', 'many'), '<blockquote', 24)).toEqual([]);
  });

  it('location-10 holds every word on its opaque card, and draws a photograph only where the section carries one, and never a placeholder', () => {
    const css = cssOf('location-10');
    for (const size of SIZES) {
      // Wording with no photograph for the place (issue #217): nothing is drawn in its place, and no grey placeholder either.
      const page = pageWith('location-10', size, (own) => {
        own.photo = undefined;
      });
      const words = read(page).elements.filter((element) => element.text.trim() !== '');
      // With every wording what is drawn is on the card: with the least wording the town of the address and the way there.
      expect(words.length, `${size} wording`).toBeGreaterThan(0);
      expect(words.filter((element) => !within(element, 's-location-10-card')).map(nameOf), `${size} wording`).toEqual([]);
      expect(opened(page, 'img'), `${size} wording`).toBe(0);
      expect(page, `${size} wording`).not.toContain('placeholder-');
      // With the photograph the fixture gives each wording but the least, one photograph, and every word still on the card.
      const fixture = pageOf('location-10', size);
      const photo = (buildFixtureContent(designOf('location-10'), size).sections.location as ContentOf<'location'>).photo;
      expect(opened(fixture, 'img'), `${size} wording: the photograph of the fixture`).toBe(photo ? 1 : 0);
      expect(read(fixture).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-location-10-card')).map(nameOf), `${size} wording`).toEqual([]);
    }
    // The card is the shared part, opaque, whose fill is the fill of a card.
    expect(pageOf('location-10')).toContain('class="ui-card s-location-10-card"');
    // With a photograph of the place chosen (issue #217), the photo and the veil come before the card, and every word is still on the card.
    const SHOP: PhotoRef = { photoId: 'p-shop', alt: 'A photo of the shop' };
    const withPhoto = pageWith('location-10', 'default', (own) => {
      own.photo = SHOP;
    });
    expect(opened(withPhoto, 'img')).toBe(1);
    expect(withPhoto).toContain('src="p-shop-wide-1920.webp"');
    expect(withPhoto).toContain(`alt="${SHOP.alt}"`);
    expect(withPhoto).toContain('<div class="s-location-10-veil" aria-hidden="true"></div>');
    expect(withPhoto.indexOf('class="ui-photo s-location-10-photo"')).toBeLessThan(withPhoto.indexOf('ui-card s-location-10-card'));
    expect(read(withPhoto).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-location-10-card')).map(nameOf)).toEqual([]);
    // The photo and the veil take no pointer, so the audit's reading passes through them to the card; the crop is on the image, which carries the class itself.
    expect(ruleFor(css, '.s-location-10-photo')).toMatchObject({ position: 'absolute', 'pointer-events': 'none', 'object-fit': 'cover' });
    expect(ruleFor(css, '.s-location-10-veil')).toMatchObject({ position: 'absolute', 'pointer-events': 'none' });
    expect(withPhoto).toMatch(/<img class="ui-photo s-location-10-photo"/);
    // The slot of the layout names one shape, so the class is on the image and never on a box around it.
    expect(metaOf('location-10').slots).toEqual([{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }]);
    // The reading says a word written outside the card, which would stand on the photograph where no check can read it, and the pointer given back to the photo.
    const outside = withPhoto.replace('<div class="ui-container s-location-10-inner">', '<div class="ui-container s-location-10-inner"><p>Over the photo</p>');
    expect(outside).not.toBe(withPhoto);
    expect(read(outside).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-location-10-card')).map(nameOf)).toEqual(['p']);
    expect(ruleFor(css.replace('pointer-events: none; }', '}'), '.s-location-10-photo')['pointer-events']).toBeUndefined();
  });

  it('location-9 draws the one place of the site as a row named with the business name where the section holds no places, and a row for each place where it does', () => {
    const business = buildFixtureContent(designOf('location-9')).site.businessName;
    /** The page of location-9 on wording where the section holds no place (issue #217): what it drew before, and draws still. */
    const noPlaces = (size: Size = 'default'): string =>
      pageWith('location-9', size, (own) => {
        own.places = undefined;
      });
    const page = noPlaces();
    const rows = (html: string): number => (html.match(/<div class="s-location-9-row">/g) ?? []).length;
    expect(rows(page)).toBe(1);
    expect(page).toContain(`<p class="s-location-9-name">${escaped(business)}</p>`);
    // With the address and the hours both off there is no place to show, and no row.
    const nothing = pageWith('location-9', 'default', (own) => {
      own.places = undefined;
      own.showAddress = false;
      own.showHours = false;
    });
    expect(rows(nothing)).toBe(0);
    // The reading says a second row planted in memory.
    expect(rows(page.replace('<div class="s-location-9-cell">', '<div class="s-location-9-row"></div><div class="s-location-9-cell">'))).toBe(2);
    // Where the section holds places, the fixture gives three at every wording but the least: one row for each.
    for (const size of SIZES) {
      const places = (buildFixtureContent(designOf('location-9'), size).sections.location as ContentOf<'location'>).places?.length ?? 0;
      expect(rows(pageOf('location-9', size)), `${size} wording`).toBe(places > 0 ? places : 1);
    }
  });

  it('location-7 offers two ways on: the way there and the number to call', () => {
    // A phone number a phone can dial. The wording of the tests has none ("Test phone 0"): the renderer keeps the words of
    // such a link and writes no link (its own second line, after validateContent), so the page of that wording has one link.
    const fixture = pageOf('location-7');
    const between = (page: string): string => page.slice(page.indexOf('s-location-7-actions'), page.indexOf('s-location-7-note'));
    expect(opened(between(fixture), 'a')).toBe(1);
    expect(between(fixture)).toContain('Get directions</a>Test phone 0</div>');
    const number = '0123 456789';
    const page = pageWith('location-7', 'default', (_own, content) => {
      content.site.phone = number;
    });
    const actions = between(page);
    expect(opened(actions, 'a'), actions).toBe(2);
    expect(actions).toMatch(/<a class="ui-btn ui-btn-primary" href="https:\/\/example\.com\/0">Get directions<\/a>/);
    expect(actions).toContain(`<a class="ui-btn ui-btn-secondary" href="tel:0123456789">${number}</a>`);
    // The heading is the largest the theme has, as its row asks.
    expect(ruleFor(cssOf('location-7'), '.s-location-7-heading')['font-size']).toBe('var(--text-3xl)');
  });

  it('the two buttons of cta-7 are as wide as each other, and the second is drawn with an outline of its own', () => {
    const page = pageOf('cta-7');
    expect(opened(page.slice(page.indexOf('s-cta-7-pair')), 'a')).toBe(2);
    const css = cssOf('cta-7');
    expect(ruleFor(css, '.s-cta-7-pair')['grid-template-columns']).toBe('repeat(2, minmax(0, 1fr))');
    expect(ruleFor(css, '.s-cta-7-pair .ui-btn').width).toBe('100%');
    expect(ruleFor(css, '.s-cta-7-pair .ui-btn-secondary').border).toBe('var(--border-w) var(--border-style) var(--input-border)');
  });

  it('the tile of an icon is sized in em, so that the glyph keeps its room under every theme', () => {
    for (const [key, tile] of [['cta-9', '.s-cta-9-tile'], ['location-8', '.s-location-8-tile']] as const) {
      const rule = ruleFor(cssOf(key), tile);
      expect(rule.width, key).toMatch(/^\d+(\.\d+)?em$/);
      expect(rule.height, key).toBe(rule.width);
      expect(parseFloat(rule.width!), key).toBeGreaterThanOrEqual(3);
      expect(ruleFor(cssOf(key), `${tile} .ui-icon`).width, key).toMatch(/^\d+(\.\d+)?em$/);
    }
    // The reading says a tile sized in pixels, planted in memory.
    expect(ruleFor(cssOf('cta-9').replace('width: 3.5em;', 'width: 56px;'), '.s-cta-9-tile').width).toBe('56px');
  });

  it('no link in the words of a page is shorter than a touch target', () => {
    expect(BATCH.flatMap((key) => linkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: five layouts draw a link in their words, and each was under 44px before the review of pull request #228.
    const withLinks = BATCH.filter((key) => SIZES.some((size) => textLinkClasses(pageOf(key, size)).length > 0));
    expect(withLinks).toEqual(['reviews-5', 'reviews-6', 'location-5', 'location-6', 'location-8']);
    // Known-bad: the rules of each as they were, with no least height anywhere in the stylesheet, planted in memory.
    const withoutHeight = (key: Key): string => cssOf(key).replaceAll('min-height: var(--tap-min);', '');
    for (const key of withLinks) {
      expect(withoutHeight(key), key).not.toBe(cssOf(key));
      expect(linkFaults(key, withoutHeight(key)).length, key).toBeGreaterThan(0);
    }
    // With the long wording: the phone number of the other wordings is not a number, and the renderer writes no link for it there.
    expect(linkFaults('location-6', withoutHeight('location-6'))[0]).toBe(
      'location-6, long wording: ".s-location-6-link" is a link in the words of the page, and no rule of its class sets min-height to var(--tap-min)',
    );
  });

  it('the sweep reads the layouts on the page band under a limit that grows with their number, its reading reports a known-bad, and the plan says so', () => {
    const spec = readFileSync(join(ROOT, 'tests/sweep/layouts.spec.ts'), 'utf8');
    const k3 = section(PLAN, /^### K\.3 /).lines.join('\n');
    expect(limitFaults(spec, k3)).toEqual([]);
    // So that this does not pass by reading nothing: batch H took the layouts on the page band to sixty, and a batch after it only adds.
    const onPage = [...LAYOUTS.values()].filter((mod) => mod.meta.band === 'page').length;
    expect(onPage).toBeGreaterThanOrEqual(60);
    // Known-bad: the sweep as it was until this pull request, a test with the thirty seconds Playwright gives and no limit of its own, planted in memory.
    const before = spec.replace(/ {4}test\.setTimeout\(ON_THE_PAGE\.length \* GRID_READING_MS_PER_LAYOUT\);\r?\n/, '');
    expect(before).not.toBe(spec);
    expect(limitFaults(before, k3)).toEqual(['tests/sweep/layouts.spec.ts: the limit of the test over the grid is not computed from the number of the layouts on the page band']);
    // Known-bad: a limit written by hand, which the next batch outruns.
    const byHand = spec.replace('test.setTimeout(ON_THE_PAGE.length * GRID_READING_MS_PER_LAYOUT);', 'test.setTimeout(180_000);');
    expect(byHand).not.toBe(spec);
    expect(limitFaults(byHand, k3)[0]).toBe('tests/sweep/layouts.spec.ts: the limit of the test over the grid is not computed from the number of the layouts on the page band');
    // Known-bad: a plan that says nothing of it.
    expect(limitFaults(spec, k3.replace('a limit that grows with their number', 'a limit of thirty seconds'))).toEqual(['plan.md, K.3: it does not say "a limit that grows with their number"']);
    // Known-bad: the test that proves the reading, taken out.
    const unproven = spec.replace(/test\('the reading of the layouts on the page band reports[^']*'/, "test('another reading'");
    expect(unproven).not.toBe(spec);
    expect(limitFaults(unproven, k3)).toEqual(['tests/sweep/layouts.spec.ts: no test gives the reading over the grid a text that does not pass']);
  });
});
