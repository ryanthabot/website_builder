import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Button, Content, ContentOf, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { formatDate, isoDate, parseDate } from '../../src/site/spec/date';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The eighteen layouts of Task 2.2, wave 2, batch F (issue #203), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads, as
 * `layouts-wave-1-batch-d.test.ts` does for batch D:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them. The four layouts of each type that are on `main` (1 to 4) are read with
 *   the batch: thirty pages, thirty skeletons.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content.
 *   The number of a step, alone and out of the reach of assistive technology, is not a word.
 * - **That a layout names the behaviours it uses.** A page hides what carries `data-reveal` until a script shows it,
 *   so a layout that marks an element declares the reveal, and one that declares it marks something.
 * - **That no rule with columns reaches the root of a section.** The root carries the class of the layout too: a rule
 *   written for the container under that class gave process-9 two columns on the section itself, and a page squeezed
 *   into 170px.
 * - **That the colours of the dark bands are written over a dark fill only.** A text in `--on-dark`, `--on-dark-soft`
 *   or `--action-light` is held by the verifier on the dark bands, so a rule that sets one is written under
 *   `.ui-band-dark` or sets the dark fill of its own element.
 * - **What each one draws of the four fields their rows waited for (issue #217).** A step's photo (process-10), an
 *   item's group (features-6), a date on a paragraph (about-5) and the owner's name (about-8) are in the content
 *   since that issue, and each layout is read on what it does with them and without them.
 * - **What the layouts were fixed for after their sheets were looked at.** features-10 leaves an item with no line
 *   as a row and no control; about-6 holds every word on its solid card; process-6 draws its chevrons with elements
 *   of borders and no pseudo-element; process-9 keeps the reveal off the column that stays in view.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const BATCH = [
  'about-5', 'about-6', 'about-7', 'about-8', 'about-9', 'about-10',
  'process-5', 'process-6', 'process-7', 'process-8', 'process-9', 'process-10',
  'features-5', 'features-6', 'features-7', 'features-8', 'features-9', 'features-10',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The four layouts of each type that are on `main`, read with the batch where layouts of one type are held to each other. */
const REFERENCE = [
  'about-1', 'about-2', 'about-3', 'about-4',
  'process-1', 'process-2', 'process-3', 'process-4',
  'features-1', 'features-2', 'features-3', 'features-4',
] as const;
/** The layouts that ask for the dark band. */
const DARK = ['about-9', 'process-5', 'features-9'] as const;

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};

/** A page of one section: the layout, with its own section and the wording of a size. */
const designOf = (key: string): Design => {
  const meta = LAYOUTS.get(key)?.meta;
  if (!meta) throw new Error(`There is no layout ${key} on the disk.`);
  return { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: meta.type, type: meta.type, layout: meta.layout }] };
};
const pageOf = (key: string, size: Size = 'default', content = buildFixtureContent(designOf(key), size)): string => {
  const design = designOf(key);
  return renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
};
/** The layout with another wording: `set` changes the content of its section, or of the site. */
const pageWith = (key: string, size: Size, set: (section: Record<string, unknown>, content: Content) => void): string => {
  const content = buildFixtureContent(designOf(key), size);
  set(content.sections[metaOf(key).type] as Record<string, unknown>, content);
  return pageOf(key, size, content);
};
const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;
const ruleOf = (type: SectionType, path: string): FieldRule => {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  return rule;
};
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
  // The heading of a type under Appendix L is "### `about`" and nothing after it.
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

/** The story and everything a layout may draw with it, as the four of `main` draw it. Since issue #217 a paragraph may carry a date (`dates.*`) and the story an owner's name: no layout of this entry draws them. */
const ABOUT_STORY: Entry = { draws: ['heading', 'paragraphs.*', 'photo'], leaves: ['dates.*', 'ownerName', 'pullQuote.text', 'pullQuote.attribution', 'figures.*.value', 'figures.*.label', 'values.*.title', 'values.*.text', 'team.*.name', 'team.*.role', 'team.*.photo', 'team.*.bio', 'badges.*'] };
/** The steps by their number: neither the icon nor the photograph of a step is drawn. */
const PROCESS_NUMBERED: Entry = { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'cta'], leaves: ['steps.*.icon', 'steps.*.photo'] };
/** The steps with their icon, and never their photograph. */
const PROCESS_WITH_ICON: Entry = { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'steps.*.icon', 'cta'], leaves: ['steps.*.photo'] };
/** The items with all they had before issue #217: the group of an item is not drawn. */
const FEATURES_ALL: Entry = { draws: ['heading', 'intro', 'items.*.icon', 'items.*.title', 'items.*.text', 'cta'], leaves: ['items.*.group'] };

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, Entry> = {
  // The story as dated moments: no photo, quotation, figures, values, team or badges, and no owner's name.
  'about-5': { draws: ['heading', 'paragraphs.*', 'dates.*'], leaves: [...ABOUT_STORY.leaves.filter((path) => path !== 'dates.*'), 'photo'] },
  // The photo from edge to edge, and the heading with the story on the card over it.
  'about-6': ABOUT_STORY,
  // The story and the photograph, then one ruled row a person with the name, the role and a line, and a client's sentence (issue #361): no photograph of a person, no dates, no owner's name, no figures, values or badges.
  'about-7': { draws: ['heading', 'paragraphs.*', 'photo', 'pullQuote.text', 'pullQuote.attribution', 'team.*.name', 'team.*.role', 'team.*.bio'], leaves: ['dates.*', 'ownerName', 'figures.*.value', 'figures.*.label', 'values.*.title', 'values.*.text', 'team.*.photo', 'badges.*'] },
  // The heading, the story and the small portrait, signed with the owner's name where the wording holds one (issue #217).
  'about-8': { draws: [...ABOUT_STORY.draws, 'ownerName'], leaves: ABOUT_STORY.leaves.filter((path) => path !== 'ownerName') },
  'about-9': ABOUT_STORY,
  // The figures and the story: no photo, no dates and no owner's name.
  'about-10': { draws: ['heading', 'paragraphs.*', 'figures.*.value', 'figures.*.label'], leaves: ['dates.*', 'ownerName', 'photo', 'pullQuote.text', 'pullQuote.attribution', 'values.*.title', 'values.*.text', 'team.*.name', 'team.*.role', 'team.*.photo', 'team.*.bio', 'badges.*'] },
  // The steps by their number: the icon and the photograph a client may choose for a step are not drawn.
  'process-5': PROCESS_NUMBERED,
  'process-6': PROCESS_NUMBERED,
  'process-7': PROCESS_NUMBERED,
  'process-9': PROCESS_NUMBERED,
  'process-8': PROCESS_WITH_ICON,
  // The photograph of each step where it has one (issue #217), and its icon where it has none. The fixture gives each
  // step a photograph, so on its wording no icon is on the page; the icon is read on wording without photographs below.
  'process-10': { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'steps.*.photo', 'cta'], leaves: ['steps.*.icon'] },
  'features-5': FEATURES_ALL,
  'features-9': FEATURES_ALL,
  'features-10': FEATURES_ALL,
  // The groups are bullet lists under the group each item names (issue #217): the icon of an item is not drawn there.
  'features-6': { draws: ['heading', 'intro', 'items.*.title', 'items.*.text', 'items.*.group', 'cta'], leaves: ['items.*.icon'] },
  // A chip holds an icon and a title: the line about the item is not drawn.
  'features-7': { draws: ['heading', 'intro', 'items.*.icon', 'items.*.title', 'cta'], leaves: ['items.*.text', 'items.*.group'] },
  // A ruled cell an item with its title set large over its line (issue #361): neither a number nor an icon, and no group.
  'features-8': { draws: ['heading', 'intro', 'items.*.title', 'items.*.text', 'cta'], leaves: ['items.*.icon', 'items.*.group'] },
};

/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown): boolean {
  if (rule.type === 'icon') return typeof value === 'string' && value !== '' && html.includes(`#i-${value}`);
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A date is on the page in the form a machine reads, on its <time> (issue #217): the words beside it are the locale's.
  if (rule.type === 'date') {
    const date = typeof value === 'string' ? parseDate(value) : undefined;
    return Boolean(date) && html.includes(`<time datetime="${isoDate(date!)}">`);
  }
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') return typeof value === 'object' && value !== null && typeof (value as Button).label === 'string' && html.includes(`>${escaped((value as Button).label)}</a>`);
  return typeof value === 'string' && html.includes(`>${escaped(value)}<`);
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, ruleOf(type, path), value)).length, of: values.length };
}

/** Writes `value` where a path of the rules lands in the content, as "items.2.icon". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: Entry): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  // The icon a client chose is named "truck" here, which no layout of the batch draws by itself: a tick of a
  // layout's own never passes for the client's icon.
  const own = content.sections[type] as Record<string, unknown>;
  for (const rule of SECTION_RULES[type].fields.filter((one) => one.type === 'icon')) {
    for (const { where } of expand(own, rule.path)) setAt(own, where, 'truck');
  }
  const html = pageOf(key, 'default', content);
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const { on, of } = onThePage(html, type, content, path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const { on, of } = onThePage(html, type, content, path);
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
  parent?: Element;
  /** The words written directly inside it. */
  text: string;
  /** Its opening tag hides it from assistive technology. */
  hidden: boolean;
  /** Its opening tag marks it for the reveal. */
  marked: boolean;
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
      const element: Element = { tag, classes, parent: open.at(-1), text: '', hidden: /\saria-hidden="true"/.test(token), marked: /\sdata-reveal(?:=|\s|>)/.test(token) };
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

/** The pairs of layouts of one type, among the pages given, that share their skeleton. */
function sharedSkeletons(pages: [key: string, html: string][]): string[] {
  const typeOf = (key: string): string => key.replace(/-\d+$/, '');
  const wrong: string[] = [];
  pages.forEach(([one, html], at) => {
    for (const [other, otherHtml] of pages.slice(at + 1)) {
      if (typeOf(one) === typeOf(other) && read(html).skeleton === read(otherHtml).skeleton) wrong.push(`${one} and ${other} share their skeleton`);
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

// ---------- The colours of the dark bands ----------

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
function darkFaults(key: Key, css = layoutCss(metaOf(key).type, metaOf(key).layout)): string[] {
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
const darkRolesIn = (key: Key): number => rolesIn(layoutCss(metaOf(key).type, metaOf(key).layout)).filter(isDark).length;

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
 * The words of a page that are neither the content nor the number of a step, a group or a moment. Each string of the
 * content is taken out of a text, and what is left must be nothing but a number, hidden from assistive technology,
 * a comma or a space.
 */
function ownWords(html: string, content: Content): string[] {
  const known = [...stringsOf(content)]
    .flatMap((one): string[] => {
      // A date of the content is on a page as the locale shows it (issue #217): those words are the content's too.
      const date = parseDate(one);
      return date ? [one, formatDate(date)] : [one];
    })
    .sort((one, other) => other.length - one.length);
  const out: string[] = [];
  for (const element of read(html).elements) {
    const text = element.text.trim();
    if (text === '') continue;
    if (element.hidden && /^\d{1,3}$/.test(text)) continue;
    let rest = text;
    for (const one of known) rest = rest.split(escaped(one)).join(' ');
    if (!/^[\s,]*$/.test(rest)) out.push(text);
  }
  return [...new Set(out)];
}

// ---------- The rules of a stylesheet that set columns ----------

/**
 * Where a rule that sets the columns of a grid reaches the root of a page. The root carries the class of the layout
 * as the container may, so such a rule must name a class the root does not have. `css` stands in for the stylesheet of
 * the layout, as a scratch copy with a fault in it.
 */
function columnFaults(key: Key, css = layoutCss(metaOf(key).type, metaOf(key).layout)): string[] {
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

// ---------- A pseudo-element that is positioned and filled ----------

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

// ---------- The readings ----------

const PLAN = readPlan();

/** The declarations of the rules of a stylesheet written on one class alone, outside any at-rule, by property. It stops when the class has none. */
function ruleFor(css: string, className: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(`.${className}`)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  if (Object.keys(out).length === 0) throw new Error(`The stylesheet has no rule for .${className}.`);
  return out;
}

/** The properties a rule sets inside the at-rules of a stylesheet whose condition names a width, on one class alone. Empty when none is. */
function propertiesAt(css: string, width: string, className: string): string[] {
  const out: string[] = [];
  postcss.parse(css).walkAtRules('media', (at) => {
    if (!at.params.includes(width)) return;
    for (const node of at.nodes ?? []) {
      if (node.type !== 'rule' || !(node as postcss.Rule).selectors.includes(`.${className}`)) continue;
      for (const decl of node.nodes ?? []) if (decl.type === 'decl') out.push(decl.prop);
    }
  });
  return out;
}

/** The groups of features-6: the number of each, and how many items it holds. */
function groupsOf(html: string): { number: string; items: number }[] {
  return html.split('class="s-features-6-group"').slice(1).map((part) => ({
    number: /s-features-6-label" aria-hidden="true">([^<]+)</.exec(part)?.[1] ?? '',
    items: (part.match(/<h3 /g) ?? []).length,
  }));
}

describe('the eighteen layouts of wave 2, batch F', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
    for (const key of REFERENCE) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    const wrong = BATCH.flatMap((key) => metaFaults(metaOf(key), briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout)));
    expect(wrong).toEqual([]);
    // Three types are read, and each table has the rows of the layouts of the batch after the four that are on main.
    for (const type of ['about', 'process', 'features'] as const) expect(briefs(PLAN, type).map((row) => row.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(briefs(PLAN, 'features')[4]!.density).toBe('many');
    for (const type of ['about', 'process'] as const) expect(briefs(PLAN, type)[4]!.density, type).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    const row = briefs(PLAN, 'about').find((one) => one.number === 5);
    expect(metaFaults({ ...metaOf('about-5'), name: 'Another name', band: 'dark' }, row)).toEqual([
      'about-5: its name is "Another name", and its row says "Timeline"',
      'about-5: its band is dark, and its row says page',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('about-5'), density: 'few' }, row)).toEqual([]);
    expect(metaFaults({ ...metaOf('features-5'), density: 'few' }, briefs(PLAN, 'features')[4])).toEqual(['features-5: its density is few, and its row says many']);
    expect(metaFaults(metaOf('about-5'), undefined)).toEqual(['about-5: plan.md gives no row for layout 5 of about']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    const wrong = BATCH.flatMap((key) => drawFaults(key, DRAWS[key]));
    expect(wrong).toEqual([]);
    // The icon a client chose is the one on the page where a layout draws it: none of them keeps an icon of the fixture.
    // process-10 draws the icon of a step that has no photograph (issue #217), so its steps are given none here.
    for (const key of ['process-8', 'process-10', 'features-5', 'features-7', 'features-9', 'features-10'] as const) {
      const html = pageWith(key, 'default', (section) => {
        const list = (section.steps ?? section.items) as { icon?: string; photo?: unknown }[];
        for (const item of list) {
          item.icon = 'truck';
          if (key === 'process-10') item.photo = undefined;
        }
      });
      expect([...html.matchAll(/<use href="#i-([a-z-]+)"/g)].map((found) => found[1]), key).not.toContain('check');
      expect(html.includes('#i-truck'), key).toBe(true);
    }
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    const about = DRAWS['about-6'];
    // Two rules swapped: the photo is said to be left out and the values said to be drawn.
    const swapped: Entry = { draws: [...about.draws.filter((path) => path !== 'photo'), 'values.*.title'], leaves: [...about.leaves.filter((path) => path !== 'values.*.title'), 'photo'] };
    expect(drawFaults('about-6', swapped)).toEqual([
      'about-6 does not draw values.*.title: 0 of 3 values are on the page',
      'about-6 draws photo, which its entry says it leaves out: 1 of 1 values are on the page',
    ]);
    // An icon said to be left out where a layout draws the client's.
    const tiles = DRAWS['process-8'];
    expect(drawFaults('process-8', { draws: tiles.draws.filter((path) => path !== 'steps.*.icon'), leaves: ['steps.*.icon', ...tiles.leaves] })).toEqual([
      'process-8 draws steps.*.icon, which its entry says it leaves out: 3 of 3 values are on the page',
    ]);
    // A rule on neither side: the two the entry leaves out are both reported.
    expect(drawFaults('features-7', { draws: DRAWS['features-7'].draws, leaves: [] })).toEqual(['features-7: its entry names no side for items.*.text', 'features-7: its entry names no side for items.*.group']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('features-5', { draws: ['heading', 'items.*.colour'], leaves: [] })).toThrow('"items.*.colour" is no rule of the features section.');
  });

  it('no two layouts of one type share their skeleton, with each other or with the four layouts of its type on main', () => {
    const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key)]);
    expect(sharedSkeletons(pages)).toEqual([]);
    // Thirty pages, thirty skeletons.
    expect(new Set(pages.map(([, html]) => read(html).skeleton)).size).toBe(pages.length);
  });

  it('the reading of skeletons reports one layout under two numbers, and not two layouts of one type', () => {
    const page = pageOf('about-5');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['about-5', page], ['about-11', page.replaceAll('s-about-5-', 's-about-11-')]])).toEqual(['about-5 and about-11 share their skeleton']);
    expect(sharedSkeletons([['about-5', page], ['about-6', pageOf('about-6')]])).toEqual([]);
    expect(sharedSkeletons([['features-10', pageOf('features-10')], ['features-4', pageOf('features-4')]])).toEqual([]);
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['about-5', page], ['process-5', page]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => ownWords(pageOf(key, size), buildFixtureContent(designOf(key), size)).map((text) => `${key}, ${size} wording: "${text}"`)));
    expect(wrong).toEqual([]);
  });

  it('the reading of words reports a sentence of a business planted on a page, and a number a reader can reach', () => {
    const content = buildFixtureContent(designOf('process-5'));
    expect(ownWords(pageOf('process-5').replace('</section>', '<p>Call today for a free quote</p></section>'), content)).toEqual(['Call today for a free quote']);
    // The number of a step is no word while it is out of the reach of assistive technology; brought into reach, it is read.
    expect(ownWords(pageOf('process-5'), content)).toEqual([]);
    expect(ownWords(pageOf('process-5').replaceAll('s-process-5-number" aria-hidden="true"', 's-process-5-number"'), content)).toEqual(['1', '2', '3']);
    // The number of a group is read the same way, on wording where no item names a group: then the layout numbers its groups itself.
    const ungrouped = pageWith('features-6', 'default', (section) => {
      for (const item of section.items as { group?: string }[]) item.group = undefined;
    });
    expect(ownWords(ungrouped.replaceAll('s-features-6-label" aria-hidden="true"', 's-features-6-label"'), buildFixtureContent(designOf('features-6')))).toEqual(['01', '02']);
    // The dates a page shows are the content's dates as the locale writes them, so they are no wording of a business.
    expect(ownWords(pageOf('about-5'), buildFixtureContent(designOf('about-5')))).toEqual([]);
    expect(pageOf('about-5')).toContain('<time datetime="2018-06-14">June 14, 2018</time>');
  });

  it('name the behaviours they use, and use the ones they name', () => {
    const marks = (html: string): number => read(html).elements.filter((element) => element.marked).length;
    const wrong: string[] = [];
    for (const key of BATCH) {
      const reveals = metaOf(key).behaviours.includes('reveal');
      for (const size of SIZES) {
        const found = marks(pageOf(key, size));
        // With the minimum wording a list may be empty, and then there is nothing to reveal.
        if (reveals && found === 0 && size !== 'min') wrong.push(`${key} names the reveal and marks nothing with the ${size} wording`);
        if (!reveals && found > 0) wrong.push(`${key} marks ${found} elements with the ${size} wording and names no reveal, so a script would never show them`);
      }
    }
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: fourteen layouts reveal what they mark, and four mark nothing.
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('reveal')).length).toBe(14);
    expect(BATCH.filter((key) => !metaOf(key).behaviours.includes('reveal'))).toEqual(['process-7', 'features-6', 'features-7', 'features-10']);
    // Every layout of the batch uses the reveal alone, or no behaviour at all.
    for (const key of BATCH) expect(metaOf(key).behaviours.every((one) => one === 'reveal'), key).toBe(true);
  });

  it('no rule with columns reaches the root of a section', () => {
    const wrong = BATCH.flatMap((key) => columnFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: seven layouts set columns somewhere.
    const withColumns = BATCH.filter((key) => /grid-template-columns/.test(layoutCss(metaOf(key).type, metaOf(key).layout)));
    expect(withColumns.length).toBeGreaterThan(6);
    // The fault of process-9 before it was fixed: its columns were written on the class the root carries too.
    const fixed = layoutCss('process', 9).replace('.s-process-9-inner { grid-template-columns', '.s-process-9 { grid-template-columns');
    expect(fixed).not.toBe(layoutCss('process', 9));
    expect(columnFaults('process-9', fixed)).toHaveLength(SIZES.length);
    expect(columnFaults('process-9', fixed)[0]).toBe('process-9, default wording: ".s-process-9" sets columns and reaches the root of the page');
  });

  it('write the colours of the dark bands over a dark fill only, and each of the three that ask for the dark band writes them under the band', () => {
    const wrong = BATCH.flatMap((key) => darkFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0).map((key) => `${key}: ${darkRolesIn(key)}`)).toEqual(['about-9: 2', 'process-5: 3']);
    // features-9 writes none of its own: the base and the shared parts give its heading, its sentence and its cards their colours.
    expect(darkRolesIn('features-9')).toBe(0);
    for (const key of DARK) expect(metaOf(key).band, key).toBe('dark');
    // No layout of the batch fills a class of its own with the dark colour.
    for (const key of BATCH) expect([...darkClasses(layoutCss(metaOf(key).type, metaOf(key).layout))], key).toEqual([]);
  });

  it('the reading of dark colours reports the band taken off a rule', () => {
    // The paragraphs of about-9, with the band taken out of their selector: they stand on nothing dark with every wording.
    const about = layoutCss('about', 9).replace('.ui-band-dark .s-about-9-para', '.s-about-9-para');
    expect(about).not.toBe(layoutCss('about', 9));
    const withoutBand = darkFaults('about-9', about);
    expect(withoutBand).toHaveLength(SIZES.length);
    expect(withoutBand[0]).toBe('about-9, default wording: ".s-about-9-para" sets color to --on-dark-soft, a colour of the dark bands, and p.s-about-9-para stands on nothing dark');
    // The numerals of process-5, with the band taken out: one reading for each wording.
    const process = layoutCss('process', 5).replace('.ui-band-dark .s-process-5-number', '.s-process-5-number');
    expect(darkFaults('process-5', process).map((one) => /^process-5, (\w+) wording/.exec(one)![1])).toEqual([...SIZES]);
  });

  it('draw no pseudo-element that is positioned and filled', () => {
    for (const key of BATCH) expect(filledPseudos(layoutCss(metaOf(key).type, metaOf(key).layout)), key).toEqual([]);
    // The reading says one.
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; inset: 0; background: var(--tint); }')).toEqual(['.s-known-bad::after']);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; border-inline-start: 0.75rem solid var(--tint); }')).toEqual([]);
  });

  it('about-6 holds every word on its solid card, over a photo that comes before it', () => {
    const css = layoutCss('about', 6);
    expect(ruleFor(css, 's-about-6-card')).toMatchObject({ position: 'relative' });
    expect(ruleFor(css, 's-about-6-photo')).toMatchObject({ 'aspect-ratio': '16 / 10' });
    for (const size of SIZES) {
      const page = pageOf('about-6', size);
      const { elements } = read(page);
      const words = elements.filter((element) => element.text.trim() !== '');
      expect(words.length, `${size} wording`).toBeGreaterThan(0);
      expect(words.filter((element) => !within(element, 's-about-6-card')).map(nameOf), `${size} wording`).toEqual([]);
      expect(page.indexOf('s-about-6-photo'), `${size} wording: the photo comes before the card`).toBeLessThan(page.indexOf('ui-card s-about-6-card'));
    }
    // The card is the shared part, whose fill is the fill of a card.
    expect(pageOf('about-6')).toContain('class="ui-card s-about-6-card"');
    // A word written outside the card stands on the photograph, where no check can read it.
    expect(read(pageOf('about-6').replace('<div class="s-about-6-band">', '<div class="s-about-6-band"><p>Over the photo</p>')).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-about-6-card')).map(nameOf)).toEqual(['p']);
  });

  it("about-5 makes one moment of every paragraph, about-7 one row of every person of the team, and about-8 signs with the owner's name, or with the business name where there is none", () => {
    for (const size of SIZES) {
      const paragraphs = (buildFixtureContent(designOf('about-5'), size).sections.about as ContentOf<'about'>).paragraphs.length;
      expect(opened(pageOf('about-5', size).split('class="s-about-5-line"')[1] ?? '', 'li'), `about-5, ${size} wording`).toBe(paragraphs);
      const team = ((buildFixtureContent(designOf('about-7'), size).sections.about as ContentOf<'about'>).team ?? []).length;
      expect(opened(pageOf('about-7', size).split('class="s-about-7-list"')[1] ?? '', 'li'), `about-7, ${size} wording`).toBe(team);
      // With no team there is no empty list on the page.
      expect(pageOf('about-7', size).includes('class="s-about-7-list"'), `about-7, ${size} wording`).toBe(team > 0);
    }
    // With the least wording the team is empty. The story is drawn since issue #361: the list is the people of a firm that tells its story.
    expect((buildFixtureContent(designOf('about-7'), 'min').sections.about as ContentOf<'about'>).team?.length ?? 0).toBe(0);
    const wording = buildFixtureContent(designOf('about-8'));
    const business = wording.site.businessName;
    // Since issue #217 the story may hold the name of its owner, and about-8 signs with it where it does.
    const owner = (wording.sections.about as ContentOf<'about'>).ownerName!;
    expect(owner).not.toBe(business);
    expect(pageOf('about-8', 'default', wording)).toContain(`<p class="s-about-8-name">${escaped(owner)}</p>`);
    expect(pageOf('about-8', 'default', wording)).not.toContain(`<p class="s-about-8-name">${escaped(business)}</p>`);
    // Where the wording holds no name of an owner, as at the minimum wording, the one name every site has.
    expect(pageWith('about-8', 'min', (_section, content) => {
      content.site.businessName = 'Another business';
    })).toContain('<p class="s-about-8-name">Another business</p>');
  });

  /** The rows of the people of about-7: the number each is given, and whether the name, the role and the line stand in it, and whether it draws a photograph. */
  const peopleOf = (html: string): { number: string; name: boolean; role: boolean; line: boolean; photo: boolean }[] =>
    [...html.matchAll(/<li class="s-about-7-person"[^>]*>([\s\S]*?)<\/li>/g)].map((found) => {
      const row = found[1]!;
      return {
        number: /<span class="s-about-7-number" aria-hidden="true">([^<]*)<\/span>/.exec(row)?.[1] ?? '',
        name: /<h3 class="s-about-7-name">[^<]+<\/h3>/.test(row),
        role: /<p class="s-about-7-role">[^<]+<\/p>/.test(row),
        line: /<p class="s-about-7-bio"[^>]*>[^<]+<\/p>/.test(row),
        photo: row.includes('<img'),
      };
    });
  /**
   * What is wrong with the people of about-7 (issue #361): not one row a person; a row not numbered from one in two digits; a row without its
   * name, without its role, or without its line where the wording holds one; and a row that draws a photograph, which this layout leaves out.
   */
  const peopleFaults = (html: string, people: number, lines: boolean): string[] => {
    const rows = peopleOf(html);
    const wrong: string[] = [];
    if (rows.length !== people) wrong.push(`${rows.length} rows of people are drawn, where the wording holds ${people} people`);
    rows.forEach((row, at) => {
      if (row.number !== String(at + 1).padStart(2, '0')) wrong.push(`row ${at + 1} is numbered "${row.number}", and not ${String(at + 1).padStart(2, '0')}`);
      if (!row.name) wrong.push(`row ${at + 1} stands without the name of its person`);
      if (!row.role) wrong.push(`row ${at + 1} stands without the role of its person`);
      if (lines && !row.line) wrong.push(`row ${at + 1} stands without the line about its person`);
      if (row.photo) wrong.push(`row ${at + 1} draws a photograph of a person, and the row itself says who they are`);
    });
    return wrong;
  };

  it('about-7 keeps the people as a ledger keeps its lines: one row a person, numbered from one in two digits, with the name, the role and the line, and no photograph of a person', () => {
    for (const size of SIZES) {
      const wording = buildFixtureContent(designOf('about-7'), size).sections.about as ContentOf<'about'>;
      // With the least wording a line about a person is optional and is not held, and the team is empty: no row is drawn.
      expect(peopleFaults(pageOf('about-7', size), (wording.team ?? []).length, size !== 'min'), `about-7, ${size} wording`).toEqual([]);
    }
    // So that this does not pass by reading nothing: the default wording holds three people.
    expect(((buildFixtureContent(designOf('about-7')).sections.about as ContentOf<'about'>).team ?? []).length).toBe(3);
    const page = pageOf('about-7');
    // Known-bad: the number of a row taken off, and one digit where two are asked.
    expect(peopleFaults(page.replace('>01</span>', '></span>'), 3, true)).toEqual(['row 1 is numbered "", and not 01']);
    expect(peopleFaults(page.replace('>02</span>', '>2</span>'), 3, true)).toEqual(['row 2 is numbered "2", and not 02']);
    // Known-bad: a row without its name, without its role, without its line.
    expect(peopleFaults(page.replace('<h3 class="s-about-7-name">', '<p class="s-about-7-name">'), 3, true)).toEqual(['row 1 stands without the name of its person']);
    expect(peopleFaults(page.replace('<p class="s-about-7-role">', '<p class="s-about-7-title">'), 3, true)).toEqual(['row 1 stands without the role of its person']);
    expect(peopleFaults(page.replace('<p class="s-about-7-bio"', '<p class="s-about-7-note"'), 3, true)).toEqual(['row 1 stands without the line about its person']);
    // Known-bad: the photograph of the old team grid, set in a row.
    expect(peopleFaults(page.replace('<div class="s-about-7-who">', '<img class="ui-photo s-about-7-photo" alt=""><div class="s-about-7-who">'), 3, true)).toEqual(['row 1 draws a photograph of a person, and the row itself says who they are']);
    // Known-bad: a person taken off the page.
    expect(peopleFaults(page.replace(/<li class="s-about-7-person"[^>]*>[\s\S]*?<\/li>\s*(?=<li class="s-about-7-person")/, ''), 3, true)).toEqual(['2 rows of people are drawn, where the wording holds 3 people', 'row 1 is numbered "02", and not 01', 'row 2 is numbered "03", and not 02']);
  });

  /** The cells of features-8: whether the title of the item stands in each as a heading, whether its line stands under it, and whether a number or an icon is drawn in it. */
  const cellsOf = (html: string): { title: boolean; line: boolean; marked: boolean }[] =>
    [...html.matchAll(/<li class="s-features-8-cell"[^>]*>([\s\S]*?)<\/li>/g)].map((found) => {
      const cell = found[1]!;
      return { title: /<h3 class="s-features-8-title">[^<]+<\/h3>/.test(cell), line: /<p class="s-features-8-text">[^<]+<\/p>/.test(cell), marked: /<svg|aria-hidden="true"/.test(cell) };
    });
  /**
   * What is wrong with the cells of features-8 (issue #361): not one cell an item; a cell without the title of its item as a heading; a cell
   * without its line where the wording holds one; and a cell that draws a number or an icon, where the title is the large thing.
   */
  const cellFaults = (html: string, items: number, lines: boolean): string[] => {
    const cells = cellsOf(html);
    const wrong: string[] = [];
    if (cells.length !== items) wrong.push(`${cells.length} cells are drawn, where the wording holds ${items} items`);
    cells.forEach((cell, at) => {
      if (!cell.title) wrong.push(`cell ${at + 1} stands without the title of its item as a heading`);
      if (lines && !cell.line) wrong.push(`cell ${at + 1} stands without the line about its item`);
      if (cell.marked) wrong.push(`cell ${at + 1} draws a number or an icon, and the title is the large thing of a cell`);
    });
    return wrong;
  };

  it('features-8 sets the title of each item as the large thing of a ruled cell, over its line, and draws neither a number nor an icon', () => {
    for (const size of SIZES) {
      const wording = buildFixtureContent(designOf('features-8'), size).sections.features as ContentOf<'features'>;
      // With the least wording the line about an item is optional and is not held.
      expect(cellFaults(pageOf('features-8', size), wording.items.length, size !== 'min'), `features-8, ${size} wording`).toEqual([]);
    }
    // So that this does not pass by reading nothing: the default wording holds three items.
    expect((buildFixtureContent(designOf('features-8')).sections.features as ContentOf<'features'>).items.length).toBe(3);
    const page = pageOf('features-8');
    // Known-bad: the title of an item drawn as plain text; its line taken out.
    expect(cellFaults(page.replace('<h3 class="s-features-8-title">', '<p class="s-features-8-title">'), 3, true)).toEqual(['cell 1 stands without the title of its item as a heading']);
    expect(cellFaults(page.replace('<p class="s-features-8-text">', '<p class="s-features-8-line">'), 3, true)).toEqual(['cell 1 stands without the line about its item']);
    // Known-bad: the number of the old grid, and an icon, set in a cell.
    expect(cellFaults(page.replace('<h3 class="s-features-8-title">', '<span class="s-features-8-number" aria-hidden="true">1</span><h3 class="s-features-8-title">'), 3, true)).toEqual(['cell 1 draws a number or an icon, and the title is the large thing of a cell']);
    expect(cellFaults(page.replace('<h3 class="s-features-8-title">', '<svg class="ui-icon" aria-hidden="true"></svg><h3 class="s-features-8-title">'), 3, true)).toEqual(['cell 1 draws a number or an icon, and the title is the large thing of a cell']);
    // Known-bad: a cell taken off the page.
    expect(cellFaults(page.replace(/<li class="s-features-8-cell"[^>]*>[\s\S]*?<\/li>\s*(?=<li class="s-features-8-cell")/, ''), 3, true)).toEqual(['2 cells are drawn, where the wording holds 3 items']);
  });

  it('process-6 draws each chevron with two elements of borders, and no pseudo-element', () => {
    const css = layoutCss('process', 6);
    expect(ruleFor(css, 's-process-6-point')).toMatchObject({ position: 'absolute', 'border-block-start': '0.75rem solid var(--tint)' });
    expect(ruleFor(css, 's-process-6-notch')).toMatchObject({ position: 'absolute', 'border-block-start': '0.75rem solid var(--bg)' });
    expect(filledPseudos(css)).toEqual([]);
    for (const size of SIZES) {
      const page = pageOf('process-6', size);
      const steps = (buildFixtureContent(designOf('process-6'), size).sections.process as ContentOf<'process'>).steps.length;
      const { elements } = read(page);
      // A point and a notch for every step, each drawn and saying nothing, and neither filled.
      for (const part of ['s-process-6-point', 's-process-6-notch']) {
        const found = elements.filter((element) => element.classes.includes(part));
        expect(found.length, `${part}, ${size} wording`).toBe(steps);
        expect(found.every((element) => element.hidden && element.text.trim() === ''), part).toBe(true);
      }
    }
  });

  it('process-9 keeps the column that stays in view still: the reveal is marked on nothing that holds it, from 900px it sticks', () => {
    const css = layoutCss('process', 9);
    expect(propertiesAt(css, '900px', 's-process-9-aside')).toContain('position');
    expect(ruleFor(css, 's-process-9-aside')!.position, 'below 900px the column does not stick').toBeUndefined();
    for (const size of SIZES) {
      // Nothing from the column up to the root is marked for the reveal: a box that moves cannot stay in view.
      const aside = read(pageOf('process-9', size)).elements.find((element) => element.classes.includes('s-process-9-aside'));
      expect(aside, size).toBeDefined();
      for (let at: Element | undefined = aside; at; at = at.parent) expect(at.marked, `${nameOf(at)}, ${size} wording`).toBe(false);
    }
    // The steps are what rise into place.
    expect(read(pageOf('process-9')).elements.filter((element) => element.marked).map(nameOf)).toEqual(['li.s-process-9-step', 'li.s-process-9-step', 'li.s-process-9-step']);
  });

  it("features-6 with no item naming a group stands its items in two groups, the first half and the rest, each marked by its number alone", () => {
    /** The page of features-6 on wording where no item names a group: what it drew before issue #217, and draws still. */
    const ungrouped = (size: Size = 'default', items?: unknown[]): string =>
      pageWith('features-6', size, (section) => {
        if (items) section.items = items;
        for (const item of section.items as { group?: string }[]) item.group = undefined;
      });
    expect(groupsOf(ungrouped())).toEqual([{ number: '01', items: 2 }, { number: '02', items: 1 }]);
    expect(groupsOf(ungrouped('many'))).toEqual([{ number: '01', items: 6 }, { number: '02', items: 6 }]);
    // With one item alone there is one group, and no empty second one.
    expect(groupsOf(ungrouped('default', [(buildFixtureContent(designOf('features-6')).sections.features as ContentOf<'features'>).items[0]]))).toEqual([{ number: '01', items: 1 }]);
    // Each group is a bullet list the browser draws.
    expect(opened(ungrouped(), 'ul')).toBe(2);
    expect(layoutCss('features', 6)).toContain('list-style: disc');
    // The reading says a number that is not marked as out of the reach of assistive technology.
    expect(groupsOf(ungrouped().replaceAll('s-features-6-label" aria-hidden="true"', 's-features-6-label"'))).toEqual([{ number: '', items: 2 }, { number: '', items: 1 }]);
    // Where items name their group (issue #217), each group opens with that name as its heading and no number: read in
    // tests/unit/content-optional-fields.test.ts, which holds the four layouts to the fields they waited for.
    expect(groupsOf(pageOf('features-6')).every((group) => group.number === '')).toBe(true);
    expect(opened(pageOf('features-6'), 'h3')).toBeGreaterThan(0);
  });

  it('features-10 leaves an item with a line as a native expand and collapse element, and an item with no line as a row and no control', () => {
    for (const size of SIZES as readonly Size[]) {
      const page = pageOf('features-10', size);
      const items = (buildFixtureContent(designOf('features-10'), size).sections.features as ContentOf<'features'>).items;
      const withLine = items.filter((item) => item.text !== undefined && item.text.trim() !== '').length;
      expect(opened(page, 'details'), `${size} wording`).toBe(withLine);
      expect(opened(page, 'summary'), `${size} wording`).toBe(withLine);
      // Every title is a heading after the one heading of the section, whatever its item is.
      expect(opened(page, 'h3'), `${size} wording`).toBe(items.length);
    }
    // With the minimum wording no item has a line: no item is a control, and nothing is hidden.
    const least = pageOf('features-10', 'min');
    expect(least.includes('<details')).toBe(false);
    expect(least.includes('<summary')).toBe(false);
    expect(opened(least, 'h3')).toBe(3);
    expect(opened(pageOf('features-10'), 'details')).toBe(3);
    expect(opened(pageOf('features-10', 'many'), 'details')).toBe(12);
  });

  it("process-10 holds a step's photograph in its frame where the step has one, and the icon of a step that has none", () => {
    expect(SECTION_RULES.process.fields.some((rule) => rule.path === 'steps.*.photo' && rule.type === 'photo')).toBe(true);
    for (const size of SIZES) {
      const page = pageOf('process-10', size);
      const steps = (buildFixtureContent(designOf('process-10'), size).sections.process as ContentOf<'process'>).steps;
      const { elements } = read(page);
      expect(elements.filter((element) => element.classes.includes('s-process-10-frame')).length, `${size} wording: a frame per step`).toBe(steps.length);
      expect(elements.filter((element) => element.classes.includes('s-process-10-photo')).length, `${size} wording: a photograph for each step that has one`).toBe(steps.filter((step) => step.photo).length);
      expect(elements.filter((element) => element.classes.includes('s-process-10-icon')).length, `${size} wording: an icon for each step that has none`).toBe(steps.filter((step) => !step.photo).length);
    }
    // Where no step has a photograph, as at the minimum wording, no photograph is drawn and each frame holds the icon.
    const none = pageWith('process-10', 'default', (section) => {
      for (const step of section.steps as { photo?: unknown }[]) step.photo = undefined;
    });
    expect(none.includes('<img')).toBe(false);
    expect(read(none).elements.filter((element) => element.classes.includes('s-process-10-icon')).length).toBe(3);
    expect(pageOf('process-10', 'min').includes('<img')).toBe(false);
  });
});
