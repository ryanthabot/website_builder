import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderBody, renderSection } from '../../src/site/generator/render';
import type { Content, FooterContent, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { THEMES } from '../../src/site/themes';
import type { Theme } from '../../src/site/themes/types';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { alphaSteps } from '../../src/site/tokens/roles';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The eighteen layouts of Task 2.2, wave 2, batch I (issue #206), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads, as
 * `layouts-wave-2-batch-h.test.ts` does for batch H:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them. The four layouts of each type that are on `main` (1 to 4) are read with
 *   the batch: thirty pages, thirty skeletons. A trust section holds nothing that a client must type, so with the least
 *   wording it is empty and its ten layouts are one tree: there the reading is on the other three wordings.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content, the
 *   copyright line or a number kept from assistive technology; and the three names the batch gives its navigation are
 *   read from its attributes ("Footer", "Legal", "On this page").
 * - **That a layout names the behaviours it uses**, and marks nothing without naming it.
 * - **That no rule with columns reaches the root of a section**, and that the highlight colour fills nothing.
 * - **That the colours of the dark bands are written over a dark fill only**, under `.ui-band-dark`.
 * - **That a line drawn on the start edge of an element that follows another gives that element room after it**, in the
 *   stylesheet and as Chromium draws it: from 760px the line between two figures of trust-5 and of trust-6 stands at
 *   least 8px from the number of the figure after it, under every theme on the disk (the review of pull request #238 saw
 *   the line of trust-5 touch the number).
 * - **That no positioned, filled pseudo-element stands over a text.** The chevron of faq-7 is in the flow and is drawn
 *   with two borders.
 * - **That every footer draws the legal links**, each at the address the context gives, and the four pages of the site
 *   when the body is rendered; and the sections of the page when the client typed no links.
 * - **That no link in the words of a page is shorter than a touch target.**
 * - **That a "many" FAQ layout shows every question** and puts nothing behind "Show more".
 * - **What stands in for what the content cannot carry**: trust-10 draws one line beside the first logo; footer-9 draws
 *   no photograph and no placeholder while the content carries none, and the band when one is given under `photo`.
 * - **Where the links of faq-5 and the buttons of the footers go**: footer-7 to the number or the address; footer-10 to
 *   the first contact section, with the name that section has in the navigation.
 * - **That the sweep reads the layouts on the page band**, which this batch took from 60 to 67.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const ROOT = process.cwd();

const BATCH = [
  'trust-5', 'trust-6', 'trust-7', 'trust-8', 'trust-9', 'trust-10',
  'footer-5', 'footer-6', 'footer-7', 'footer-8', 'footer-9', 'footer-10',
  'faq-5', 'faq-6', 'faq-7', 'faq-8', 'faq-9', 'faq-10',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The four layouts of each type that are on `main`, read with the batch where layouts of one type are held to each other. */
const REFERENCE = [
  'trust-1', 'trust-2', 'trust-3', 'trust-4',
  'footer-1', 'footer-2', 'footer-3', 'footer-4',
  'faq-1', 'faq-2', 'faq-3', 'faq-4',
] as const;
/** The layouts that ask for the dark band. */
const DARK = ['trust-5', 'footer-5', 'footer-7', 'footer-9', 'faq-7'] as const;
const TRUST = BATCH.filter((key) => key.startsWith('trust-'));
const FOOTERS = BATCH.filter((key) => key.startsWith('footer-'));
const FAQ = BATCH.filter((key) => key.startsWith('faq-'));
/** The attributes of the root that the shared part writes, and the mark of an example. Any other `data-` attribute is the mark of an interaction. */
const NOT_A_MARK = new Set(['data-band', 'data-section', 'data-sample']);
/** The mark of each interaction a layout can name, by the behaviour it names it under. */
const MARK_OF: Record<string, string> = { reveal: 'data-reveal' };

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};
/** A context for a page in a folder, as a legal page is (Task 1.15): a link to the home page starts with "../". */
const FOLDER: RenderContext = { ...ctx, href: (target) => `../${target.replace(/^\//, '')}` };

const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;
const cssOf = (key: string): string => layoutCss(metaOf(key).type, metaOf(key).layout);

const sectionOf = (key: string): SectionInstance => ({ id: metaOf(key).type, type: metaOf(key).type, layout: metaOf(key).layout });
/** A page of one layout, with the wording of a size. */
const designOf = (key: string): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [sectionOf(key)] });
const renderWith = (design: Design, content: Content, context: RenderContext = ctx): string =>
  renderSection({ design, content, mode: 'export', ctx: context }, design.sections.at(-1)!);
const pageOf = (key: string, size: Size = 'default', content = buildFixtureContent(designOf(key), size)): string => renderWith(designOf(key), content);
/** A page of one layout with the starter's example wording as its examples, so that a marketing line that still shows one carries its mark. */
const pageMarked = (key: string): string =>
  renderSection({ design: designOf(key), content: buildFixtureContent(designOf(key)), mode: 'export', ctx, examples: buildFixtureContent(designOf(key)) }, sectionOf(key));
/** A page of one layout with other sections before it, as a contact section stands before a footer. */
const pageAfter = (key: string, before: SectionInstance[], size: Size = 'default', context: RenderContext = ctx): string => {
  const design: Design = { ...designOf(key), sections: [...before, ...designOf(key).sections] };
  return renderWith(design, buildFixtureContent(design, size), context);
};
/** The layout with another content: `set` changes the content of its section and of the site. */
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
  /** A list of which the layout draws the first item alone. */
  first?: string[];
}

const FIGURES: Entry = { draws: ['heading', 'figures.*.value', 'figures.*.label'], leaves: ['badges.*.icon', 'badges.*.text', 'logos.*'] };
/** Every footer of the batch but footer-9 draws the tagline, the links of the page, the legal links and the name in the copyright line, and none of them a photograph: the strip's is footer-9's alone (issue #303). */
const FOOTER: Entry = { draws: ['tagline', 'links.*.label', 'links.*.target', 'copyrightName', 'legalLinks.*.label', 'legalLinks.*.url'], leaves: ['photo'] };
const STRIP: Entry = { draws: [...FOOTER.draws, 'photo'], leaves: [] };
const QUESTIONS: Entry = { draws: ['heading', 'items.*.question', 'items.*.answer'], leaves: [] };

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, Entry> = {
  'trust-5': FIGURES,
  'trust-6': FIGURES,
  // The logos and the figures: no badge.
  'trust-7': { draws: ['heading', 'figures.*.value', 'figures.*.label', 'logos.*'], leaves: ['badges.*.icon', 'badges.*.text'] },
  'trust-8': FIGURES,
  'trust-9': FIGURES,
  // The heading as the one line, and the first logo alone. A badge stands in for the line only when there is no heading.
  'trust-10': { draws: ['heading'], leaves: ['figures.*.value', 'figures.*.label', 'badges.*.icon', 'badges.*.text'], first: ['logos.*'] },
  'footer-5': FOOTER,
  'footer-6': FOOTER,
  'footer-7': FOOTER,
  'footer-8': FOOTER,
  'footer-9': STRIP,
  'footer-10': FOOTER,
  'faq-5': QUESTIONS,
  'faq-6': QUESTIONS,
  'faq-7': QUESTIONS,
  'faq-8': QUESTIONS,
  'faq-9': QUESTIONS,
  'faq-10': QUESTIONS,
};

/** The rules read by a word of the text anywhere on the page, because the layout sets other words beside it. */
const ANYWHERE = new Set(['copyrightName']);

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown, path: string): boolean {
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  if (rule.type === 'icon') return typeof value === 'string' && value !== '' && html.includes(`#i-${value}`);
  // Where a link goes is written in its address.
  if (rule.type === 'url' || rule.type === 'target') return typeof value === 'string' && html.includes(`href="${escaped(value)}"`);
  if (typeof value !== 'string') return false;
  return ANYWHERE.has(path) ? html.includes(escaped(value)) : html.includes(`>${escaped(value)}<`);
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, rule, value, path)).length, of: values.length };
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: Entry): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  const html = pageOf(key, 'default', content);
  const read = (path: string): { on: number; of: number } => onThePage(html, type, content, path);
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const { on, of } = read(path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const { on } = read(path);
    if (on !== 0) wrong.push(`${key} draws ${path}, which its entry says it leaves out: ${on} values are on the page`);
  }
  for (const path of entry.first ?? []) {
    const { on, of } = read(path);
    if (on !== 1 || of < 1) wrong.push(`${key} draws ${on} of ${of} values of ${path}, and its entry says it draws the first alone`);
  }
  for (const { path } of SECTION_RULES[type].fields) {
    if (!entry.draws.includes(path) && !entry.leaves.includes(path) && !entry.first?.includes(path)) wrong.push(`${key}: its entry names no side for ${path}`);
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
        hidden: /\saria-hidden="true"/.test(token) || Boolean(open.at(-1)?.hidden),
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
 * The words of a page that are neither the content, nor a number kept from assistive technology, nor the sign and the
 * year of the copyright line. Each string of the content is taken out of a text, and what is left must be nothing but
 * such a number, the copyright line's own, or a colon that joins two facts the client typed.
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
    rest = rest.replace(/©\s*\d{4}/, ' ');
    if (!/^[\s,:]*$/.test(rest)) out.push(text);
  }
  return [...new Set(out)];
}

/** Every name a page gives to a landmark or a list, as `aria-label` writes it. */
const labelsOf = (html: string): string[] => [...html.matchAll(/\saria-label="([^"]*)"/g)].map((found) => found[1]!);

// ---------- The marks of the interactions ----------

/** How many elements a page marks for an interaction. */
const marks = (html: string): number => (html.match(/ data-reveal/g) ?? []).length;

/** The marks of an interaction on a page that its layout does not name, with the wording that carries them. */
function markFaults(key: Key, html: string, size: Size): string[] {
  const named = new Set(metaOf(key).behaviours.map((behaviour) => MARK_OF[behaviour]));
  const found = [...new Set(read(html).elements.flatMap((element) => element.attributes))].filter((name) => !NOT_A_MARK.has(name) && !named.has(name));
  return found.map((name) => `${key}, ${size} wording: writes ${name}, and names no interaction that reads it`);
}

/**
 * What is wrong with the marks of a page against the behaviours its layout names. A layout that names the reveal marks
 * something with every wording but the least one of a trust section, where its lists are empty; and a layout that names
 * no interaction marks nothing, since a script would hide what it marks and never show it.
 */
function behaviourFaults(key: Key, html: string, size: Size): string[] {
  const reveals = metaOf(key).behaviours.includes('reveal');
  const found = marks(html);
  const counted = reveals
    ? found === 0 && !(size === 'min' && key.startsWith('trust-')) ? [`${key} names the reveal and marks nothing with the ${size} wording`] : []
    : found > 0 ? [`${key} marks ${found} element${found === 1 ? '' : 's'} with the ${size} wording and names no reveal, so a script would never show them`] : [];
  return [...counted, ...markFaults(key, html, size)];
}

// ---------- The index of faq-5 ----------

/** The links of the index of faq-5 on a page: where each goes, and the words on it. */
const linksOf = (html: string): [href: string, words: string][] => [...html.matchAll(/<a class="s-faq-5-link" href="([^"]*)">([^<]*)<\/a>/g)].map((found) => [found[1]!, found[2]!] as const);

/** What is wrong with the index of faq-5 on a page: each link must land on an answer that holds the same question. The first six answers rise into place and carry the mark of the reveal; the rest carry none. */
function indexFaults(html: string): string[] {
  return linksOf(html)
    .filter(([href, words]) => !new RegExp(`<article class="s-faq-5-item" id="${href.slice(1)}"(?: data-reveal)?>\\s*<h3 class="s-faq-5-question">${escaped(words)}</h3>`).test(html))
    .map(([href, words]) => `the link to ${href} lands on no answer that holds "${words}"`);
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
  const withoutBand: { selector: string; property: string; role: string }[] = [];
  postcss.parse(css).walkRules((rule) => {
    const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
    const ownFill = decls.some((decl) => /^background(?:-color)?$/.test(decl.prop) && fillsDark(decl.value));
    if (ownFill) return;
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

/** The declarations of the rules of a stylesheet written on one selector alone, outside any at-rule, by property. Empty when the selector has none. */
function ruleFor(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(selector)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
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

/**
 * Where a rule draws a line on the start edge of an element that follows another of its kind, and gives that element no
 * room of its own after the line. Such a line stands flush against what the element holds (the review of pull request #238
 * saw it touch the first figure of trust-5 after the first). `css` stands in for the stylesheet of the layout.
 */
function dividerFaults(key: Key, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      if (!/^\.[\w-]+ \+ \.[\w-]+$/.test(selector)) continue;
      const decls = declarationsFor(css, selector);
      if (decls['border-inline-start'] === undefined) return;
      if (decls['padding-inline-start'] === undefined) wrong.push(`${key}: "${selector}" draws a line on the start edge and gives the element no room after it`);
    }
  });
  return wrong;
}

/** The declarations of the rules of a stylesheet written on a class, alone or with the tag before it (`a.s-footer-5-line`), outside any at-rule, by property. */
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

// ---------- The legal links, and "many" ----------

/** What is wrong with the legal links of a page: each link must be on it, at its address and with its words. */
function legalFaults(html: string, links: { label: string; url: string }[]): string[] {
  return links.filter((link) => !html.includes(`<a href="${escaped(link.url)}">${escaped(link.label)}</a>`)).map((link) => `draws no link "${link.label}" to ${link.url}`);
}

/** The four pages of the site, by the name each has in the navigation and by its address. */
const SITE_PAGES: [label: string, url: string][] = [
  ['Privacy', '/privacy/'],
  ['Terms', '/terms/'],
  ['Cookies', '/cookies/'],
  ['Accessibility', '/accessibility/'],
];

/** What is wrong with how a "many" FAQ layout shows its questions. Empty when every question of the wording is on the page and nothing waits to be opened. */
function manyFaults(key: string, html: string, questions: string[]): string[] {
  const wrong: string[] = [];
  const shown = questions.filter((question) => html.includes(`>${escaped(question)}<`)).length;
  if (shown !== questions.length) wrong.push(`${key}: ${shown} of ${questions.length} questions are on the page, and a "many" layout shows every item`);
  // What opens one question is native and needs no script; what puts the rest behind "Show more" is named so.
  if (html.includes('Show more')) wrong.push(`${key}: a "many" layout puts nothing behind "Show more"`);
  return wrong;
}

/** The questions of an FAQ page with the wording of a size. */
const questionsOf = (key: string, size: Size): string[] => (buildFixtureContent(designOf(key), size).sections.faq as { items: { question: string }[] }).items.map((item) => item.question);

// ---------- The readings ----------

const PLAN = readPlan();
const rowOf = (key: string): Brief | undefined => briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout);

describe('the eighteen layouts of wave 2, batch I', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
    for (const key of REFERENCE) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    expect(BATCH.flatMap((key) => metaFaults(metaOf(key), rowOf(key)))).toEqual([]);
    // Three types are read, and each table has the rows of the layouts of the batch after the four that are on main.
    for (const type of ['trust', 'footer', 'faq'] as const) expect(briefs(PLAN, type).map((row) => row.number), type).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Only the table of the FAQ has the column, and every FAQ layout of the batch is "many".
    expect(FAQ.map((key) => metaOf(key).density)).toEqual(Array.from({ length: 6 }, () => 'many'));
    for (const type of ['trust', 'footer'] as const) expect(briefs(PLAN, type)[4]!.density, type).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    expect(metaFaults({ ...metaOf('footer-6'), name: 'Another name', band: 'dark' }, rowOf('footer-6'))).toEqual([
      'footer-6: its name is "Another name", and its row says "Four columns"',
      'footer-6: its band is dark, and its row says surface',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('trust-5'), density: 'few' }, rowOf('trust-5'))).toEqual([]);
    expect(metaFaults({ ...metaOf('faq-8'), density: 'few' }, rowOf('faq-8'))).toEqual(['faq-8: its density is few, and its row says many']);
    expect(metaFaults(metaOf('faq-8'), undefined)).toEqual(['faq-8: plan.md gives no row for layout 8 of faq']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    expect(BATCH.flatMap((key) => drawFaults(key, DRAWS[key]))).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    // The logos said to be left out by a layout that draws them.
    expect(drawFaults('trust-7', FIGURES)).toEqual(['trust-7 draws logos.*, which its entry says it leaves out: 3 values are on the page']);
    // The logos said to be left out by a layout that draws the first alone, and its figures said to be drawn.
    expect(drawFaults('trust-10', FIGURES)).toEqual([
      'trust-10 does not draw figures.*.value: 0 of 3 values are on the page',
      'trust-10 does not draw figures.*.label: 0 of 3 values are on the page',
      'trust-10 draws logos.*, which its entry says it leaves out: 1 values are on the page',
    ]);
    // The logos said to be drawn whole by a layout that draws the first alone.
    expect(drawFaults('trust-10', { draws: ['heading', 'logos.*'], leaves: ['figures.*.value', 'figures.*.label', 'badges.*.icon', 'badges.*.text'] })).toEqual([
      'trust-10 does not draw logos.*: 1 of 3 values are on the page',
    ]);
    // A rule on neither side.
    expect(drawFaults('footer-9', { draws: STRIP.draws.filter((path) => path !== 'tagline'), leaves: [] })).toEqual(['footer-9: its entry names no side for tagline']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('faq-6', { draws: ['heading', 'items.*.colour'], leaves: [] })).toThrow('"items.*.colour" is no rule of the faq section.');
  });

  it('no two layouts of one type share their skeleton, with each other or with the four layouts of its type on main', () => {
    for (const size of ['default', 'long', 'many'] as const) {
      const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key, size)]);
      expect(sharedSkeletons(pages), `${size} wording`).toEqual([]);
      // Thirty pages, thirty skeletons, the band left out of each.
      expect(new Set(pages.map(([, html]) => bare(html))).size, `${size} wording`).toBe(pages.length);
      // So that this does not pass by holding nothing: with the band in the skeleton, the same.
      expect(sharedSkeletons(pages, (html) => read(html).skeleton), `${size} wording`).toEqual([]);
    }
  });

  it('with the least wording no two footers or FAQ layouts share their skeleton, and a trust section with the least wording is empty', () => {
    // With the least wording every optional text is gone, and what each layout makes of the rest is its tree: the ten footers and the ten FAQ layouts.
    const held = [...FOOTERS, ...FAQ, ...REFERENCE.filter((key) => !key.startsWith('trust-'))].map((key): [string, string] => [key, pageOf(key, 'min')]);
    expect(held).toHaveLength(20);
    expect(sharedSkeletons(held)).toEqual([]);
    expect(new Set(held.map(([, html]) => bare(html))).size).toBe(held.length);
    // So that this does not pass on nothing: with the least wording a footer still has its name, and an FAQ its three questions.
    expect(pageOf('footer-7', 'min')).toContain('Northside Home Services');
    expect(opened(pageOf('faq-9', 'min'), 'details')).toBe(3);
    /*
     * A trust section holds nothing a client must type: its heading, its figures, its badges and its logos are all
     * optional. So with the least wording every layout of the type is one empty container, on main and in this batch,
     * and that tree says nothing about an arrangement. The ten are read on the other three wordings above.
     */
    const empty = [...TRUST, ...REFERENCE.filter((key) => key.startsWith('trust-'))].map((key): [string, string] => [key, pageOf(key, 'min')]);
    expect(new Set(empty.map(([, html]) => bare(html))).size).toBe(1);
    expect(bare(pageOf('trust-9', 'min'))).toBe('section\n  div.ui-container');
  });

  it('faq-9 draws no list while the wording holds no question: the heading stands alone, and no empty list with the role of one is on the page (issue #356)', () => {
    // A starting design holds no question (they are facts the client types), and an empty list with the role of one fails the audit of a page: "aria-required-children".
    const listsWithNoItem = (html: string): string[] => [...html.matchAll(/<(ol|ul)([^>]*)><\/\1>/g)].filter(([, , attributes]) => /role="list"/.test(attributes ?? '')).map(([whole]) => whole);
    const none = pageWith('faq-9', 'min', (own) => {
      own.items = [];
    });
    expect(none).toContain('s-faq-9-inner');
    expect(listsWithNoItem(none)).toEqual([]);
    // The reading says the list put back on the page with no question in it, as the layout drew it before issue #356.
    const drawn = none.replace('<div class="ui-section-heading">', '<ol class="s-faq-9-list" role="list"></ol><div class="ui-section-heading">');
    expect(drawn).not.toBe(none);
    expect(listsWithNoItem(drawn)).toEqual(['<ol class="s-faq-9-list" role="list"></ol>']);
  });

  it('the reading of skeletons reports one layout under two numbers, and a layout in the shape another has', () => {
    const page = pageOf('faq-8');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['faq-8', page], ['faq-11', page.replaceAll('s-faq-8-', 's-faq-11-')]])).toEqual(['faq-8 and faq-11 share their skeleton']);
    // Known-bad: footer-7 with its name wrapped in a box of its own, which is the tree of footer-4 with the least wording.
    const least = pageOf('footer-7', 'min');
    const from = least.indexOf('<p class="s-footer-7-name">');
    const to = least.indexOf('</p>', from) + '</p>'.length;
    const boxed = `${least.slice(0, from)}<div>${least.slice(from, to)}</div>${least.slice(to)}`;
    expect(boxed).not.toBe(least);
    expect(sharedSkeletons([['footer-4', pageOf('footer-4', 'min')], ['footer-7', boxed]])).toEqual(['footer-4 and footer-7 share their skeleton']);
    // The two ask for two bands (the fourth the surface band, the seventh the dark band): a reading with the band in the skeleton
    // would let the shape pass, which is why the band is left out here.
    expect(sharedSkeletons([['footer-4', pageOf('footer-4', 'min')], ['footer-7', boxed]], (html) => read(html).skeleton)).toEqual([]);
    // The pairs that come closest, as they are, held to each other under every wording but the least for a trust section.
    const pairs = [
      ['trust-5', 'trust-8'], ['trust-6', 'trust-8'], ['trust-8', 'trust-1'], ['trust-9', 'trust-4'], ['trust-7', 'trust-2'], ['trust-5', 'trust-1'], ['trust-10', 'trust-3'],
      ['footer-5', 'footer-1'], ['footer-6', 'footer-1'], ['footer-7', 'footer-4'], ['footer-8', 'footer-2'], ['footer-9', 'footer-4'], ['footer-10', 'footer-8'], ['footer-8', 'footer-3'], ['footer-10', 'footer-4'],
      ['faq-5', 'faq-1'], ['faq-6', 'faq-3'], ['faq-7', 'faq-1'], ['faq-8', 'faq-1'], ['faq-9', 'faq-4'], ['faq-10', 'faq-2'], ['faq-5', 'faq-10'], ['faq-7', 'faq-8'],
    ] as const;
    for (const [one, other] of pairs) {
      for (const size of SIZES) {
        if (size === 'min' && one.startsWith('trust-')) continue;
        expect(sharedSkeletons([[one, pageOf(one, size)], [other, pageOf(other, size)]]), `${one} and ${other}, ${size} wording`).toEqual([]);
      }
    }
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['faq-7', pageOf('faq-7')], ['trust-8', pageOf('trust-8')]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content, a number kept from assistive technology, or the copyright line', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => ownWords(pageOf(key, size), buildFixtureContent(designOf(key), size)).map((text) => `${key}, ${size} wording: "${text}"`)));
    expect(wrong).toEqual([]);
    // The three names the batch gives its navigation are interface text, and no layout writes another.
    const labels = new Set(BATCH.flatMap((key) => SIZES.flatMap((size) => labelsOf(pageOf(key, size)))));
    expect([...labels].sort()).toEqual(['Footer', 'Legal', 'On this page']);
    expect(labelsOf(pageOf('faq-5'))).toEqual(['On this page']);
    expect(labelsOf(pageOf('footer-6'))).toEqual(['Footer', 'Legal']);
    // So that this does not pass by reading nothing: the tagline of a footer is a marketing line that was drawn, and the number of a question is kept.
    expect(pageOf('footer-7')).toContain('Done well, every time.');
    expect(read(pageOf('faq-10')).elements.some((element) => element.hidden && element.text === '02')).toBe(true);
    // A number of one character is one no audit can read over a texture, so each is written with two digits.
    expect(read(pageOf('faq-10')).elements.filter((element) => element.classes.includes('s-faq-10-number')).map((element) => element.text)).toEqual(['01', '02', '03']);
    expect(read(pageOf('faq-10', 'many')).elements.filter((element) => element.classes.includes('s-faq-10-number')).map((element) => element.text)).toEqual([
      '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12',
    ]);
  });

  it('the reading of words reports a sentence of a business planted on a page, and a number a visitor can read', () => {
    const content = buildFixtureContent(designOf('faq-9'));
    expect(ownWords(pageOf('faq-9').replace('</section>', '<p>Call us today for a free quote</p></section>'), content)).toEqual(['Call us today for a free quote']);
    // The copyright line is known, and the same line with a word of a business is not.
    const footer = buildFixtureContent(designOf('footer-8'));
    expect(ownWords(pageOf('footer-8'), footer)).toEqual([]);
    expect(ownWords(pageOf('footer-8').replace('©', '© Registered in'), footer)).toEqual(['© Registered in 2026 Test name in the copyright line 0']);
    // The number of a question is no word while it is kept from assistive technology, and is one when it is not.
    expect(ownWords(pageOf('faq-9').replaceAll('<span class="s-faq-9-number" aria-hidden="true">', '<span class="s-faq-9-number">'), content)).toEqual(['1', '2', '3']);
  });

  it('name the behaviours they use, and mark nothing without naming it', () => {
    expect(BATCH.flatMap((key) => SIZES.flatMap((size) => behaviourFaults(key, pageOf(key, size), size)))).toEqual([]);
    // So that this does not pass by reading nothing: ten layouts reveal what they mark, and the other eight mark nothing.
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('reveal'))).toEqual(['trust-5', 'trust-7', 'trust-8', 'trust-9', 'faq-5', 'faq-6', 'faq-7', 'faq-8', 'faq-9', 'faq-10']);
    expect(BATCH.filter((key) => !metaOf(key).behaviours.includes('reveal'))).toEqual(['trust-6', 'trust-10', 'footer-5', 'footer-6', 'footer-7', 'footer-8', 'footer-9', 'footer-10']);
    expect(marks(pageOf('faq-5'))).toBe(3);
    // The first six rise into place; the rest are simply there.
    expect(marks(pageOf('faq-5', 'many'))).toBe(6);
    // The four logos and the four figures.
    expect(marks(pageOf('trust-7', 'many'))).toBe(8);
    // The reading says a mark planted on a page: a script would hide what reveal marks, and no layout would show it.
    const planted = pageOf('trust-6').replace('<span class="s-trust-6-figure">', '<span class="s-trust-6-figure" data-reveal="">');
    expect(planted).not.toBe(pageOf('trust-6'));
    expect(behaviourFaults('trust-6', planted, 'default')).toEqual([
      'trust-6 marks 1 element with the default wording and names no reveal, so a script would never show them',
      'trust-6, default wording: writes data-reveal, and names no interaction that reads it',
    ]);
    // And a layout that names the reveal and marks nothing: its marks taken, as a page with no script would never show.
    expect(behaviourFaults('faq-7', pageOf('faq-7').replaceAll(' data-reveal', ''), 'default')).toEqual(['faq-7 names the reveal and marks nothing with the default wording']);
  });

  it('a line drawn on the start edge of an element that follows another gives that element room after it', () => {
    expect(BATCH.flatMap((key) => dividerFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: two layouts draw such a line, and each gives the element room of its own.
    const withALine = BATCH.filter((key) => /border-inline-start/.test(cssOf(key)) && /\.[\w-]+ \+ \.[\w-]+[^\n]*border-inline-start/.test(cssOf(key)));
    expect(withALine).toEqual(['trust-5', 'trust-6']);
    expect(declarationsFor(cssOf('trust-5'), '.s-trust-5-item + .s-trust-5-item')).toMatchObject({
      'border-inline-start': 'var(--border-w) var(--border-style) var(--line-strong)',
      'padding-inline-start': 'var(--space-gap)',
    });
    // Known-bad: trust-5 as it stood at the first push, its line flush against the number of the next figure.
    const flush = cssOf('trust-5').replace(' padding-inline-start: var(--space-gap); }', ' }');
    expect(flush).not.toBe(cssOf('trust-5'));
    expect(dividerFaults('trust-5', flush)).toEqual(['trust-5: ".s-trust-5-item + .s-trust-5-item" draws a line on the start edge and gives the element no room after it']);
  });

  /*
   * The same, as Chromium draws it. The page is the layout with the stylesheets stacked as F.5 stacks them, read from
   * the disk as `layout-draws-on-its-band.test.ts` reads them.
   */
  const BASE = readFileSync(join(ROOT, 'src/site/themes/styles/base.css'), 'utf8');
  const PARTS = readFileSync(join(ROOT, 'src/site/parts/parts.css'), 'utf8');
  /** A transition would be caught on its way from one state to another. */
  const STILL = '*, *::before, *::after { transition: none !important; }';
  const ALPHA = ':root {\n' + Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n') + '\n}\n';

  /** A page of one layout under a theme, with the default wording. `css` stands in for the stylesheet of the layout, as a scratch copy with a fault in it. */
  function drawnOf(key: Key, theme: Theme, css = cssOf(key)): string {
    const design = designOf(key);
    const roles = Object.entries(resolveColourSet({ preset: 'teal-sun' }, theme.base).roles).map(([role, hex]) => `--${role}:${hex}`).join(';');
    return [
      '<!doctype html>',
      `<html data-theme="${theme.id}" style="${roles}">`,
      '<head><meta charset="utf-8"><style>',
      STILL,
      theme.css,
      ALPHA,
      BASE,
      PARTS,
      css,
      '</style></head>',
      `<body><main>${renderSection({ design, content: buildFixtureContent(design), mode: 'export', ctx }, design.sections[0]!)}</main></body></html>`,
    ].join('\n');
  }

  /**
   * The least room, in pixels, between a line drawn on the start edge of each box of a page and the start of the first
   * text in it. Null when no box draws such a line. Runs in the page.
   */
  function roomAfterALine(selectors: { box: string; text: string }): number | null {
    let least: number | null = null;
    for (const element of document.querySelectorAll<HTMLElement>(selectors.box)) {
      const line = parseFloat(getComputedStyle(element).borderInlineStartWidth);
      if (!(line > 0)) continue;
      const first = element.querySelector<HTMLElement>(selectors.text);
      if (!first) continue;
      const room = first.getBoundingClientRect().left - element.getBoundingClientRect().left - line;
      if (least === null || room < least) least = room;
    }
    return least;
  }

  describe('a line between two figures, as Chromium draws it', () => {
    let browser: Browser;
    let page: Page;
    beforeAll(async () => {
      browser = await chromium.launch();
      page = await browser.newPage();
    });
    afterAll(async () => {
      await browser.close();
    });

    /** The boxes of each layout that draw a line on their start edge, and the first text in each. */
    const BOXES: Record<'trust-5' | 'trust-6', [box: string, text: string]> = {
      'trust-5': ['.s-trust-5-item', '.s-trust-5-value'],
      'trust-6': ['.s-trust-6-figure', '.s-trust-6-value'],
    };

    /** What is wrong with the room after the lines of a layout under a theme at a width. `css` stands in for its stylesheet. */
    async function roomFaults(key: 'trust-5' | 'trust-6', theme: Theme, width: number, css = cssOf(key)): Promise<string[]> {
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(drawnOf(key, theme, css));
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const [box, text] = BOXES[key]!;
      const room = await page.evaluate(roomAfterALine, { box, text });
      // Under 760px neither layout draws a line: their figures stand side by side with no line between them.
      if (width < 760) return room === null ? [] : [`${key} on ${theme.id} at ${width}px: a line is drawn where the layout draws none`];
      if (room === null) return [`${key} on ${theme.id} at ${width}px: no line is drawn from 760px`];
      return room >= 8 ? [] : [`${key} on ${theme.id} at ${width}px: ${room.toFixed(1)}px between the line and the number`];
    }

    it('stands at least 8px from the number of the figure after it, from 760px, under every theme on the disk', async () => {
      const wrong: string[] = [];
      for (const theme of THEMES) {
        for (const key of ['trust-5', 'trust-6'] as const) {
          for (const width of [760, 1024, 1280, 1920]) wrong.push(...(await roomFaults(key, theme, width)));
        }
      }
      expect(wrong).toEqual([]);
      // So that this does not pass on a page that holds no line: under 760px there is none.
      expect(await roomFaults('trust-5', THEMES[0]!, 759)).toEqual([]);
      expect(await roomFaults('trust-6', THEMES[0]!, 759)).toEqual([]);
      // Known-bad: trust-5 as it stood at the first push, its line flush against the number of the next figure; and with a hair of room.
      const flush = cssOf('trust-5').replace(' padding-inline-start: var(--space-gap); }', ' }');
      expect(flush).not.toBe(cssOf('trust-5'));
      expect(await roomFaults('trust-5', THEMES[0]!, 760, flush)).toEqual(['trust-5 on sunlit at 760px: 0.0px between the line and the number']);
      expect(await roomFaults('trust-5', THEMES[0]!, 1280, flush)).toEqual(['trust-5 on sunlit at 1280px: 0.0px between the line and the number']);
      const hair = cssOf('trust-5').replace('padding-inline-start: var(--space-gap); }', 'padding-inline-start: 6px; }');
      expect(hair).not.toBe(cssOf('trust-5'));
      expect(await roomFaults('trust-5', THEMES[0]!, 1280, hair)).toEqual(['trust-5 on sunlit at 1280px: 6.0px between the line and the number']);
    });
  });

  it('no rule with columns reaches the root of a section', () => {
    expect(BATCH.flatMap((key) => columnFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: thirteen layouts set columns somewhere.
    const withColumns = BATCH.filter((key) => /grid-template-columns/.test(cssOf(key)));
    expect(withColumns.length).toBeGreaterThanOrEqual(13);
    // Known-bad: the columns written on the class the root carries.
    const fixed = cssOf('faq-10').replace('.s-faq-10-grid { grid-template-columns', '.s-faq-10 { grid-template-columns');
    expect(fixed).not.toBe(cssOf('faq-10'));
    expect(columnFaults('faq-10', fixed)).toHaveLength(SIZES.length);
    expect(columnFaults('faq-10', fixed)[0]).toBe('faq-10, default wording: ".s-faq-10" sets columns and reaches the root of the page');
  });

  it('fill nothing with the highlight colour', () => {
    for (const key of BATCH) expect(highlightFills(cssOf(key)), key).toEqual([]);
    // The reading says a use planted in memory, and the colour verified on the highlight is not the highlight itself.
    expect(highlightFills(`${cssOf('footer-10')}\n.s-footer-10-band { background: var(--highlight); }`)).toEqual(['.s-footer-10-band']);
    expect(highlightFills('.s-known-bad { background: var(--on-highlight); }')).toEqual([]);
  });

  it('write the colours of the dark bands over a dark fill only, and each of the five that ask for the dark band asks for it', () => {
    expect(BATCH.flatMap((key) => darkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: each of the five writes them under the band, and no other layout writes one.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0)).toEqual([...DARK]);
    for (const key of DARK) expect(metaOf(key).band, key).toBe('dark');
    // No layout of the batch fills a class of its own with the dark colour.
    for (const key of BATCH) expect([...darkClasses(cssOf(key))], key).toEqual([]);
  });

  it('the reading of dark colours reports the band taken off a rule', () => {
    const strip = cssOf('faq-7').replace('.ui-band-dark .s-faq-7-question {', '.s-faq-7-question {');
    expect(strip).not.toBe(cssOf('faq-7'));
    // The question stands on nothing dark with every wording: there is always at least one question.
    expect(darkFaults('faq-7', strip)).toEqual(SIZES.map((size) => `faq-7, ${size} wording: ".s-faq-7-question" sets color to --on-dark, a colour of the dark bands, and summary.s-faq-7-question stands on nothing dark`));
    // The tagline of a footer is gone with the least wording, so that wording says nothing of it.
    const footer = cssOf('footer-9').replace('.ui-band-dark .s-footer-9-tagline { color: var(--on-dark-soft); }', '.s-footer-9-tagline { color: var(--on-dark-soft); }');
    expect(footer).not.toBe(cssOf('footer-9'));
    expect(darkFaults('footer-9', footer)).toHaveLength(3);
  });

  it('draw no pseudo-element that is positioned and filled, and the chevron of faq-7 is drawn with two borders in the flow', () => {
    for (const key of BATCH) expect(filledPseudos(cssOf(key)), key).toEqual([]);
    const chevron = ruleFor(cssOf('faq-7'), '.s-faq-7-question::after');
    expect(chevron).toMatchObject({ content: '""', 'border-inline-end': '0.125rem var(--border-style) var(--action-text)', 'border-block-end': '0.125rem var(--border-style) var(--action-text)' });
    expect(chevron.position).toBeUndefined();
    expect(Object.keys(chevron).some((property) => /^background/.test(property))).toBe(false);
    expect(ruleFor(cssOf('faq-7'), '.s-faq-7-item[open] > .s-faq-7-question::after').rotate).toBe('225deg');
    // The reading says one.
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; inset: 0; background: var(--tint); }')).toEqual(['.s-known-bad::after']);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; border-inline-end: 2px solid var(--tint); }')).toEqual([]);
  });

  it('every footer draws the legal links, each at the address the context gives, and the four pages of the site', () => {
    for (const key of FOOTERS) {
      const design = designOf(key);
      const typed = (buildFixtureContent(design).sections.footer as FooterContent).legalLinks!;
      const page = pageOf(key);
      expect(typed.length, key).toBeGreaterThan(0);
      // A footer has no heading and no label, as the contract test holds it to no heading.
      expect([page.includes('aria-labelledby'), opened(page, 'h1'), opened(page, 'h2')], key).toEqual([false, 0, 0]);
      expect(legalFaults(page, typed), key).toEqual([]);
      // The generator gives the footer the four pages of the site (Task 1.15), and the footer draws them: on the home page and from a page in a folder.
      for (const [context, prefix] of [[ctx, ''], [FOLDER, '../']] as const) {
        const body = renderBody({ design, content: buildFixtureContent(design), mode: 'export', ctx: context });
        expect(legalFaults(body, typed), `${key}${prefix}`).toEqual([]);
        // On the home page a page of the site is at its address from the root; from a page in a folder it is one step down.
        const made = SITE_PAGES.map(([label, url]) => ({ label, url: prefix === '' ? url : `${prefix}${url.slice(1)}` }));
        expect(legalFaults(body, made), `${key}${prefix}`).toEqual([]);
        // So that this does not pass on links the layout wrote by hand: from a folder the pages of the site are one step down, and no bare address is left.
        expect(body.includes(` href="/privacy/"`), `${key}${prefix}`).toBe(prefix === '');
      }
      // With no links of its own the footer lists the sections that have a name in the navigation.
      expect(pageAfter(key, [{ id: 'faq', type: 'faq', layout: 1 }], 'min'), key).toContain('<li><a href="#faq">FAQ</a></li>');
    }
    // The reading says a legal link left out: the footer drawn with its last link taken.
    const typed = (buildFixtureContent(designOf('footer-6')).sections.footer as FooterContent).legalLinks!;
    const last = typed.at(-1)!;
    const without = pageOf('footer-6').replace(`<li><a href="${last.url}">${last.label}</a></li>`, '');
    expect(without).not.toBe(pageOf('footer-6'));
    expect(legalFaults(without, typed)).toEqual([`draws no link "${last.label}" to ${last.url}`]);
  });

  it('no link in the words of a page is shorter than a touch target', () => {
    expect(BATCH.flatMap((key) => linkFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: three layouts draw a link in their words.
    const withLinks = BATCH.filter((key) => SIZES.some((size) => textLinkClasses(pageOf(key, size)).length > 0));
    expect(withLinks).toEqual(['footer-5', 'footer-6', 'faq-5']);
    // Known-bad: the rules of each with no least height anywhere in the stylesheet, planted in memory.
    const withoutHeight = (key: Key): string => cssOf(key).replaceAll('min-height: var(--tap-min);', '');
    for (const key of withLinks) {
      expect(withoutHeight(key), key).not.toBe(cssOf(key));
      expect(linkFaults(key, withoutHeight(key)).length, key).toBeGreaterThan(0);
    }
    expect(linkFaults('faq-5', withoutHeight('faq-5'))[0]).toBe(
      'faq-5, default wording: ".s-faq-5-link" is a link in the words of the page, and no rule of its class sets min-height to var(--tap-min)',
    );
  });

  it('a "many" FAQ layout shows every question and puts nothing behind "Show more"', () => {
    // What opens one question of each layout: a native element that expands, or a heading or a term of an open list.
    const ITEM: Record<string, string> = { 'faq-5': '<h3', 'faq-6': '<dt', 'faq-7': '<details', 'faq-8': '<details', 'faq-9': '<details', 'faq-10': '<h3' };
    for (const key of FAQ) {
      expect(metaOf(key).density, key).toBe('many');
      const html = pageOf(key, 'many');
      // So that this does not pass on a wording with no more than the layout shows: 12 questions, the most a section holds.
      const questions = questionsOf(key, 'many');
      expect(questions).toHaveLength(12);
      expect(html.split(ITEM[key]!).length - 1, key).toBe(12);
      expect(manyFaults(key, html, questions), key).toEqual([]);
      // An open list has nothing to open; one that expands opens each question by itself, with the native element.
      if (ITEM[key] === '<details') {
        expect(opened(html, 'summary'), key).toBe(12);
        expect(opened(html, 'h3'), key).toBe(0);
      } else expect(opened(html, 'details'), key).toBe(0);
    }
    // The card grid on main, read the same way: nothing is wrong.
    expect(manyFaults('faq-3', pageOf('faq-3', 'many'), questionsOf('faq-3', 'many'))).toEqual([]);
    // Known-bad: faq-9 keeping its last six questions back, behind a "Show more" box.
    const whole = pageOf('faq-9', 'many');
    let seventh = -1;
    for (let nth = 0; nth < 7; nth++) seventh = whole.indexOf('<details', seventh + 1);
    const held = `${whole.slice(0, seventh)}<details><summary>Show more</summary></details></ol></div></section>`;
    expect(held).not.toBe(whole);
    expect(manyFaults('faq-9', held, questionsOf('faq-9', 'many'))).toEqual([
      'faq-9: 6 of 12 questions are on the page, and a "many" layout shows every item',
      'faq-9: a "many" layout puts nothing behind "Show more"',
    ]);
  });

  it('faq-5: every question is a link to its own answer, written through the context', () => {
    const count = questionsOf('faq-5', 'default').length;
    const html = pageOf('faq-5');
    // On the home page each link goes to the answer that holds the same question.
    expect(linksOf(html).map(([href]) => href)).toEqual(['#faq-q0', '#faq-q1', '#faq-q2']);
    expect(indexFaults(html)).toEqual([]);
    // The reading says a link that lands elsewhere: the second question linked to the first answer.
    expect(indexFaults(html.replace('href="#faq-q1"', 'href="#faq-q0"'))).toEqual(['the link to #faq-q0 lands on no answer that holds "Test question 1"']);
    // The index is a navigation landmark of its own, and every link of the page is in it.
    expect(opened(html, 'nav')).toBe(1);
    expect(opened(html, 'a')).toBe(count);
    // A place on the page is written through the context. For a page in a folder the context gives an address that the
    // renderer keeps no link for, since no FAQ section stands on a legal page; and no link is written by hand.
    const folder = renderWith(designOf('faq-5'), buildFixtureContent(designOf('faq-5')), FOLDER);
    expect(folder).not.toMatch(/<a\b[^>]*\shref="#/);
    expect(opened(folder, 'a')).toBe(0);
    expect(folder).toContain('>Test question 0</li>');
    /*
     * The renderer keeps a link to a place on the page only while what follows its "#" is at most 24 letters, digits and
     * dashes (B.3). So with the longest id a section may have, and all twelve questions, every link is still kept and
     * lands on its own answer: the end of the section's id gives way to the number of the question.
     */
    const LONG = 'frequently-asked-questio';
    expect(LONG).toHaveLength(24);
    const design: Design = { ...designOf('faq-5'), sections: [{ id: LONG, type: 'faq', layout: 5 }] };
    const long = renderWith(design, buildFixtureContent(design, 'many'));
    const links = linksOf(long);
    expect(links).toHaveLength(12);
    expect(new Set(links.map(([href]) => href)).size).toBe(12);
    for (const [href] of links) {
      expect(href).toMatch(/^#[a-z0-9-]{1,24}$/);
      expect(long, href).toContain(` id="${href.slice(1)}"`);
    }
    expect(indexFaults(long)).toEqual([]);
    // Every link keeps at most 24 characters after its "#": the first ten give up the last three letters of the id, the last two one more for the second digit.
    expect(links.map(([href]) => href).slice(0, 2)).toEqual(['#frequently-asked-ques-q0', '#frequently-asked-ques-q1']);
    expect(links.map(([href]) => href).slice(-2)).toEqual(['#frequently-asked-que-q10', '#frequently-asked-que-q11']);
  });

  it('footer-7 offers a button: the number to call, or the address to write to', () => {
    // A phone number a phone can dial. The wording of the tests has none ("Test phone 0"): the renderer keeps the words of
    // such a link and writes no link (its own second line, after validateContent), so the page of that wording has no button.
    expect(pageOf('footer-7')).not.toContain('ui-btn');
    expect(pageOf('footer-7')).toContain('Test phone 0');
    const number = '0123 456789';
    const call = pageWith('footer-7', 'default', (_own, content) => {
      content.site.phone = number;
    });
    expect(call).toContain(`<a class="ui-btn ui-btn-primary" href="tel:0123456789">${number}</a>`);
    // With no number to dial, the address to write to; with neither, no button.
    const write = pageWith('footer-7', 'default', (_own, content) => {
      content.site.phone = 'By appointment';
    });
    expect(write).toContain('<a class="ui-btn ui-btn-primary" href="mailto:hello@northside.example">hello@northside.example</a>');
    const none = pageWith('footer-7', 'default', (_own, content) => {
      content.site.phone = 'By appointment';
      content.site.email = undefined;
    });
    expect(none).not.toContain('ui-btn');
    expect(pageOf('footer-7', 'min')).not.toContain('ui-btn');
  });

  it('footer-10: the button goes to the first contact section, with the name that section has in the navigation', () => {
    const contact = (id: string, navLabel?: string): SectionInstance => ({ id, type: 'contact', layout: 1, ...(navLabel === undefined ? {} : { navLabel }) });
    expect(pageAfter('footer-10', [contact('ask')])).toContain('<a class="ui-btn ui-btn-primary" href="#ask">Contact</a>');
    expect(pageAfter('footer-10', [contact('ask', 'Book now')])).toContain('<a class="ui-btn ui-btn-primary" href="#ask">Book now</a>');
    // A blank label gives way to the default name, as a missing one does.
    expect(pageAfter('footer-10', [contact('ask', '   ')])).toContain('<a class="ui-btn ui-btn-primary" href="#ask">Contact</a>');
    expect(pageAfter('footer-10', [contact('ask')], 'default', FOLDER)).toContain('<a class="ui-btn ui-btn-primary" href="../#ask">Contact</a>');
    // The first contact section of the page, and no other.
    expect(pageAfter('footer-10', [contact('booking', 'Book a time'), contact('ask-2')])).toContain('<a class="ui-btn ui-btn-primary" href="#booking">Book a time</a>');
    // With no contact section: the number to call; with no number, the address to write to; with neither, no button.
    const number = '0123 456789';
    expect(pageWith('footer-10', 'default', (_own, content) => { content.site.phone = number; })).toContain(`<a class="ui-btn ui-btn-primary" href="tel:0123456789">${number}</a>`);
    expect(pageWith('footer-10', 'default', (_own, content) => { content.site.phone = 'By appointment'; })).toContain(
      '<a class="ui-btn ui-btn-primary" href="mailto:hello@northside.example">hello@northside.example</a>',
    );
    expect(pageWith('footer-10', 'default', (_own, content) => { content.site.phone = 'By appointment'; content.site.email = undefined; })).not.toContain('ui-btn');
    // The line of the call to action is the tagline, a marketing line, and it carries the mark while it still shows its example; with no tagline and no way on there is no band.
    expect(pageMarked('footer-10')).toContain('<p class="s-footer-10-line" data-sample>Done well, every time.</p>');
    expect(pageOf('footer-10', 'min')).not.toContain('s-footer-10-cta');
    expect(pageWith('footer-10', 'default', (own) => { own.tagline = ''; })).toContain('s-footer-10-cta');
  });

  it('footer-9 draws the client’s photograph where the content carries one, and the plan’s grey placeholder where it carries none, each as a band above the footer', () => {
    // The content format carries a photo on a footer section since issue #303. The fixture gives one at every size but the
    // least; there the grey photo stands in the slot, as in every layout whose slot is part of its shape.
    const least = pageOf('footer-9', 'min');
    expect(opened(least, 'img')).toBe(1);
    expect(least).toMatch(/^<footer[^>]*><img class="ui-photo s-footer-9-photo" src="placeholder-wide-1920\.webp"/);
    expect(opened(pageOf('footer-9'), 'img')).toBe(1);
    expect(pageOf('footer-9', 'long')).not.toContain('placeholder-');
    // With a photo of the client's, the band is drawn from edge to edge, before everything the footer holds.
    const SHOP: PhotoRef = { photoId: 'p-strip', alt: 'A photo of the finished work' };
    const withPhoto = pageWith('footer-9', 'min', (own) => {
      own.photo = SHOP;
    });
    expect(opened(withPhoto, 'img')).toBe(1);
    expect(withPhoto).toContain('src="p-strip-wide-1920.webp"');
    expect(withPhoto).toContain(`alt="${SHOP.alt}"`);
    expect(withPhoto).toMatch(/^<footer[^>]*><img class="ui-photo s-footer-9-photo"/);
    expect(metaOf('footer-9').slots).toEqual([{ name: 'photo', shapes: [{ shape: 'wide', sizes: '100vw' }] }]);
    // The strip is thin and crops the photo; no word stands on it.
    const strip = ruleFor(cssOf('footer-9'), '.s-footer-9-photo');
    expect(strip).toMatchObject({ 'object-fit': 'cover', width: '100%' });
    expect(strip.height).toMatch(/^clamp\(/);
    expect(read(withPhoto).elements.find((element) => element.classes.includes('s-footer-9-photo'))!.text).toBe('');
  });

  it('trust-10 draws one line beside the first logo, and the first badge stands in when there is no heading', () => {
    const page = pageOf('trust-10');
    // The heading is the line, and it is the one heading of the section.
    expect(page).toContain('<h2 id="trust-heading" class="ui-heading s-trust-10-heading">Why people choose us</h2>');
    expect(opened(page, 'h2')).toBe(1);
    // The first logo alone, beside it; no figure and no badge.
    expect(page).toContain('src="p-logos--0-square-720.webp"');
    expect(page).not.toContain('p-logos--1-');
    expect(page).not.toContain('Test badge');
    expect(opened(page, 'img')).toBe(1);
    expect(page.indexOf('s-trust-10-text')).toBeLessThan(page.indexOf('s-trust-10-logo'));
    // With no heading, the first thing people can trust the business for stands in, as a paragraph and not as a heading.
    const noHeading = pageWith('trust-10', 'default', (own) => {
      own.heading = '   ';
    });
    expect(opened(noHeading, 'h2')).toBe(0);
    expect(noHeading).toContain('<p class="s-trust-10-line">Test badge 0</p>');
    expect(noHeading).not.toContain('Test badge 1');
    expect(noHeading).not.toContain('aria-labelledby');
    // With no heading and no badge, the logo alone; with nothing, an empty container.
    const logoAlone = pageWith('trust-10', 'default', (own) => {
      own.heading = '';
      own.badges = [];
    });
    expect(logoAlone).not.toContain('blockquote');
    expect(opened(logoAlone, 'img')).toBe(1);
    expect(opened(pageOf('trust-10', 'min'), 'img')).toBe(0);
    expect(bare(pageOf('trust-10', 'min'))).toBe('section\n  div.ui-container');
  });

  it('the sweep reads the layouts on the page band, which this batch took from 60 to 67', () => {
    const onPage = [...LAYOUTS.values()].filter((mod) => mod.meta.band === 'page').length;
    expect(onPage).toBeGreaterThanOrEqual(67);
    // The seven: the divider line, the two columns and the card grid of the trust type; the light footer; and three of the FAQ.
    expect(BATCH.filter((key) => metaOf(key).band === 'page')).toEqual(['trust-6', 'trust-7', 'trust-9', 'footer-8', 'faq-5', 'faq-6', 'faq-10']);
    // The sweep gives the reading over the grid a limit that grows with their number (K.3, batch H).
    const spec = readFileSync(join(ROOT, 'tests/sweep/layouts.spec.ts'), 'utf8');
    expect(spec).toContain('test.setTimeout(ON_THE_PAGE.length * GRID_READING_MS_PER_LAYOUT);');
  });
});
