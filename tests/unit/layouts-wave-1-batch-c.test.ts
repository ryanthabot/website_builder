import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Button, Content, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The fourteen layouts of Task 2.2, wave 1, batch C (issue #192), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton**, with the two reference layouts of the batch's types. The
 *   skeleton is the tree of the tags of a page and of the classes of the shared parts on them.
 * - **That a "few" layout shows at most 6 items and puts the rest behind "Show more"**, a native expand/collapse
 *   element, and that a "many" layout shows every item.
 * - **That a header of the batch keeps a way to every section on a phone with no script**: its menu is a native
 *   expand/collapse element that holds a link to every section the header lists in its bar.
 * - **That no pseudo-element that is positioned and filled is written above a text**, as the audit of the sweep stops
 *   at such a text.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const BATCH = [
  'header-2', 'header-3', 'header-4',
  'hero-2', 'hero-3', 'hero-4',
  'gallery-1', 'gallery-2', 'gallery-3', 'gallery-4',
  'reviews-1', 'reviews-2', 'reviews-3', 'reviews-4',
] as const;
type Key = (typeof BATCH)[number];
/** The most a "few" layout shows before "Show more" (Task 2.2). */
const FEWEST = 6;
const SIZES = ['default', 'long', 'min', 'many'] as const;

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};

/**
 * A page of one layout: the layout's own section, then a contact section, so that a button whose target is the first
 * contact section is a link on the page.
 */
const designOf = (key: string): Design => {
  const meta = LAYOUTS.get(key)?.meta;
  if (!meta) throw new Error(`There is no layout ${key} on the disk.`);
  return { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: meta.type, type: meta.type, layout: meta.layout }, { id: 'contact', type: 'contact', layout: 1 }] };
};
const pageOf = (key: string, size: (typeof SIZES)[number] = 'default', content = buildFixtureContent(designOf(key), size)): string => {
  const design = designOf(key);
  return renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
};
const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;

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
  // The heading of a type under Appendix L is "### `header`" and nothing after it.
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

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, { draws: string[]; leaves: string[] }> = {
  // The name, the links, the button and the announcement: the switch for the phone number is not read.
  'header-2': { draws: ['announcement', 'button'], leaves: ['showPhone'] },
  // The strip reads the switch: the phone is on it unless the switch is off.
  'header-3': { draws: ['announcement', 'button', 'showPhone'], leaves: [] },
  'header-4': { draws: ['announcement', 'button'], leaves: ['showPhone'] },
  // The words and the buttons on a plate over the photo: no figures.
  'hero-2': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo'], leaves: ['facts.*.value', 'facts.*.label'] },
  // The words, the buttons, the photo and the figures: everything a hero carries (issue #351: the counter photograph).
  'hero-3': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo', 'facts.*.value', 'facts.*.label'], leaves: [] },
  // The words in the tint block and the photo beside them: no figures.
  'hero-4': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo'], leaves: ['facts.*.value', 'facts.*.label'] },
  'gallery-1': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-2': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-3': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-4': { draws: ['heading', 'photos.*'], leaves: [] },
  // The quotations with their names, their few words and their dates: the source of the reviews is for the layouts whose row names it.
  'reviews-1': { draws: ['heading', 'reviews.*.quote', 'reviews.*.name', 'reviews.*.context', 'reviews.*.date'], leaves: ['source.platform', 'source.url', 'source.rating'] },
  'reviews-2': { draws: ['heading', 'reviews.*.quote', 'reviews.*.name', 'reviews.*.context', 'reviews.*.date'], leaves: ['source.platform', 'source.url', 'source.rating'] },
  'reviews-3': { draws: ['heading', 'reviews.*.quote', 'reviews.*.name', 'reviews.*.context', 'reviews.*.date'], leaves: ['source.platform', 'source.url', 'source.rating'] },
  'reviews-4': { draws: ['heading', 'reviews.*.quote', 'reviews.*.name', 'reviews.*.context', 'reviews.*.date'], leaves: ['source.platform', 'source.url', 'source.rating'] },
};

/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown): boolean {
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') return typeof value === 'object' && value !== null && typeof (value as Button).label === 'string' && html.includes(`>${escaped((value as Button).label)}</a>`);
  return typeof value === 'string' && html.includes(`>${escaped(value)}<`);
}

/** Writes `value` where a path of the rules lands in the content, as "items.2.icon". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/**
 * How many of the values a switch reaches change the page. A switch is drawn when the page with it on differs from the
 * page with it off, one place at a time: the label of a switch is never on the page, so a text cannot be looked for.
 */
function switchesRead(html: string, key: Key, type: SectionType, content: Content, rule: FieldRule): { on: number; of: number } {
  const section = content.sections[type] as Record<string, unknown>;
  const places = expand(section, rule.path);
  const on = places.filter(({ where, value }) => {
    const copy = structuredClone(content);
    setAt(copy.sections[type], where, value === true ? false : true);
    return pageOf(key, 'default', copy) !== html;
  }).length;
  return { on, of: places.length };
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: { draws: string[]; leaves: string[] }, html = pageOf(key)): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  const read = (path: string): { on: number; of: number } => {
    const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
    if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
    if (rule.type === 'boolean') return switchesRead(html, key, type, content, rule);
    const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
    return { on: values.filter((value) => isOn(html, rule, value)).length, of: values.length };
  };
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const { on, of } = read(path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const { on, of } = read(path);
    if (on !== 0) wrong.push(`${key} draws ${path}, which its entry says it leaves out: ${on} of ${of} values are on the page`);
  }
  for (const { path } of SECTION_RULES[type].fields) {
    if (!entry.draws.includes(path) && !entry.leaves.includes(path)) wrong.push(`${key}: its entry names no side for ${path}`);
  }
  return wrong;
}

// ---------- The skeleton of a page ----------

interface Element {
  tag: string;
  classes: string[];
  /** Some text on the page is inside it. */
  holdsText: boolean;
}

/** The tags a page opens and closes on their own and take no content. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

/**
 * What a page is made of: its elements in order, and its skeleton. The skeleton is each element on a line of its own,
 * indented under the one that holds it, with the classes of the shared parts on it and none of the layout's own: so
 * two layouts whose pages are the same tree, whatever they call their classes, have one skeleton.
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
      const element: Element = { tag, classes, holdsText: false };
      elements.push(element);
      const shared = classes.filter((one) => one.startsWith('ui-'));
      lines.push(`${'  '.repeat(open.length)}${tag}${shared.length ? `.${shared.join('.')}` : ''}`);
      if (!VOID.has(tag) && !token.endsWith('/>')) open.push(element);
    } else if (token.trim() !== '') {
      for (const element of open) element.holdsText = true;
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

// ---------- "Few" and "many" ----------

/** What a page holds before its "Show more" box and inside it, counted by what opens an item, as "<img". */
function shownItems(html: string, item: string): { open: number; more: number; box: boolean } {
  const count = (part: string): number => part.split(item).length - 1;
  const cut = html.indexOf('<details');
  return cut === -1 ? { open: count(html), more: 0, box: false } : { open: count(html.slice(0, cut)), more: count(html.slice(cut)), box: true };
}

/** What is wrong with how a "few" layout shows its items when the wording has more of them than it shows. Empty when at most six stand open and the rest are behind a native expand/collapse element. */
function fewFaults(key: string, html: string, item: string): string[] {
  const { open, more, box } = shownItems(html, item);
  const wrong: string[] = [];
  if (open > FEWEST) wrong.push(`${key}: ${open} items stand open, and a "few" layout shows at most ${FEWEST}`);
  if (!box) wrong.push(`${key}: no box stands behind "Show more", and the wording holds ${open} items`);
  else if (more === 0) wrong.push(`${key}: its "Show more" box holds no item`);
  return wrong;
}

/** What is wrong with how a "many" layout shows its items. Empty when every item of the wording is on the page and nothing waits to be opened. */
function manyFaults(key: string, html: string, item: string, total: number): string[] {
  const { open, box } = shownItems(html, item);
  const wrong: string[] = [];
  if (open !== total) wrong.push(`${key}: ${open} of ${total} items are on the page, and a "many" layout shows every item`);
  if (box) wrong.push(`${key}: a "many" layout puts nothing behind "Show more"`);
  return wrong;
}

// ---------- The menu of a header ----------

/** The places the links of a header go to, as "href=\"#offers\"", inside the element that opens with `start`. */
const linksInside = (html: string, start: string): string[] => {
  const at = html.indexOf(start);
  if (at === -1) return [];
  const end = html.indexOf('</details>', at);
  return [...html.slice(at, end === -1 ? undefined : end).matchAll(/href="([^"]*)"/g)].map((found) => found[1]!);
};

/**
 * What is wrong with the way a header of the batch lists the sections for a phone with no script. Empty when its menu
 * is a native expand/collapse element, opened by a control that says "Menu", and holds a link to every place the links
 * of its bar go to.
 */
function menuFaults(key: string, html: string): string[] {
  const n = key.replace(/^\D+-/, '');
  const wrong: string[] = [];
  const details = html.indexOf(`<details class="s-header-${n}-menu"`);
  if (details === -1) return [`${key}: its menu is not a native expand/collapse element, so a phone with no script has no way to the sections`];
  if (!new RegExp(`<summary class="s-header-${n}-toggle">\\s*<span>Menu</span>`).test(html)) wrong.push(`${key}: the control that opens its menu does not say "Menu"`);
  const inTheBar = [...html.matchAll(/<ul class="ui-nav s-header-\d+-inline">([\s\S]*?)<\/ul>/g)].flatMap((found) => [...found[1]!.matchAll(/href="([^"]*)"/g)].map((one) => one[1]!));
  const inTheMenu = linksInside(html, `<details class="s-header-${n}-menu"`);
  for (const place of inTheBar) if (!inTheMenu.includes(place)) wrong.push(`${key}: its menu has no link to ${place}, which its bar lists`);
  if (inTheBar.length === 0) wrong.push(`${key}: nothing was read: its bar lists no section`);
  return wrong;
}

// ---------- A pseudo-element that is positioned and filled, above a text ----------

/**
 * The rules of a stylesheet that draw a pseudo-element which is positioned (absolute or fixed) and filled (a
 * background colour or image that is neither none nor transparent). It stops on one written on an element with no
 * class, which this reading could not find on a page.
 */
function filledPseudos(css: string, file: string): { selector: string; classes: string[] }[] {
  const out: { selector: string; classes: string[] }[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      const pseudo = /::?(?:before|after)\b/.exec(selector);
      if (!pseudo) continue;
      const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
      const valueOf = (property: string): string[] => decls.filter((decl) => decl.prop === property).map((decl) => decl.value.trim());
      if (!valueOf('position').some((value) => value === 'absolute' || value === 'fixed')) continue;
      if (!decls.some((decl) => /^background(?:-color|-image)?$/.test(decl.prop) && !/^(?:none|transparent)$/.test(decl.value.trim()))) continue;
      if (valueOf('content').includes('none')) continue;
      const compound = selector.slice(0, pseudo.index).split(/[\s>+~]+/).filter(Boolean).at(-1) ?? '';
      const classes = [...compound.matchAll(/\.([\w-]+)/g)].map((found) => found[1]!);
      if (!classes.length) throw new Error(`${file}: "${selector}" draws a pseudo-element that is positioned and filled on an element with no class, and this reading cannot find that element on a page.`);
      out.push({ selector, classes });
    }
  });
  return out;
}

/** Where a pseudo-element that is positioned and filled stands over a text, as the audit would stop at that text. `css` stands in for the stylesheet of the layout, as a scratch copy with a fault in it. */
function pseudoFaults(key: Key, css = layoutCss(metaOf(key).type, metaOf(key).layout)): string[] {
  const wrong: string[] = [];
  for (const { selector, classes } of filledPseudos(css, `${key}/style.css`)) {
    for (const size of SIZES) {
      const { elements } = read(pageOf(key, size));
      if (classes.some((name) => elements.some((element) => element.classes.includes(name) && element.holdsText))) {
        wrong.push(`${key}: "${selector}" draws a pseudo-element that is positioned and filled, and a .${classes.join('.')} holds text with the ${size} wording, so the audit stops at that text`);
      }
    }
  }
  return wrong;
}

// ---------- The readings ----------

const PLAN = readPlan();
/** The types of the batch, and what opens one item of each. */
const ITEM: Partial<Record<SectionType, string>> = { gallery: '<img', reviews: '<blockquote' };
/** The most items the wording of a list holds: the limit of its rule (B.2). */
const MOST: Partial<Record<SectionType, number>> = { gallery: 24, reviews: 24 };

describe('the fourteen layouts of wave 1, batch C', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    const wrong = BATCH.flatMap((key) => metaFaults(metaOf(key), briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout)));
    expect(wrong).toEqual([]);
    // Four types are read: two whose table has no density, and two whose table has one.
    for (const type of ['header', 'hero', 'gallery', 'reviews'] as const) expect(briefs(PLAN, type).slice(0, 4).map((row) => row.number)).toEqual([1, 2, 3, 4]);
    expect(briefs(PLAN, 'gallery')[2]!.density).toBe('few');
    expect(briefs(PLAN, 'header')[0]!.density).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    const [second] = briefs(PLAN, 'header').slice(1);
    expect(metaFaults({ ...metaOf('header-2'), name: 'Another name', band: 'dark' }, second)).toEqual([
      'header-2: its name is "Another name", and its row says "Split bar"',
      'header-2: its band is dark, and its row says page',
    ]);
    expect(metaFaults({ ...metaOf('header-2'), density: 'few' }, second)).toEqual([]);
    expect(metaFaults({ ...metaOf('gallery-3'), density: 'many' }, briefs(PLAN, 'gallery')[2])).toEqual(['gallery-3: its density is many, and its row says few']);
    expect(metaFaults(metaOf('header-2'), undefined)).toEqual(['header-2: plan.md gives no row for layout 2 of header']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    expect(BATCH.flatMap((key) => drawFaults(key, DRAWS[key]))).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    const hero = DRAWS['hero-2'];
    // Two rules swapped: the photo is said to be left out and the figures said to be drawn.
    const swapped = { draws: [...hero.draws.filter((path) => path !== 'photo'), 'facts.*.value'], leaves: [...hero.leaves.filter((path) => path !== 'facts.*.value'), 'photo'] };
    expect(drawFaults('hero-2', swapped)).toEqual([
      'hero-2 does not draw facts.*.value: 0 of 3 values are on the page',
      'hero-2 draws photo, which its entry says it leaves out: 1 of 1 values are on the page',
    ]);
    // A switch read though no text of it is on the page: header-3 reads it, header-2 does not.
    expect(drawFaults('header-3', { draws: ['announcement', 'button'], leaves: ['showPhone'] })).toEqual(['header-3 draws showPhone, which its entry says it leaves out: 1 of 1 values are on the page']);
    expect(drawFaults('header-2', { draws: ['announcement', 'button', 'showPhone'], leaves: [] })).toEqual(['header-2 does not draw showPhone: 0 of 1 values are on the page']);
    // A rule on neither side.
    expect(drawFaults('gallery-1', { draws: ['heading'], leaves: [] })).toEqual(['gallery-1: its entry names no side for photos.*']);
  });

  it('no two layouts of one type share their skeleton, the reference layouts of the two types among them', () => {
    const pages = [...BATCH, 'header-1', 'hero-1'].map((key): [string, string] => [key, pageOf(key)]);
    expect(sharedSkeletons(pages)).toEqual([]);
    // Sixteen layouts, sixteen skeletons.
    expect(new Set(pages.map(([, html]) => read(html).skeleton)).size).toBe(pages.length);
  });

  it('the reading of skeletons reports one layout under two numbers, and not two layouts of one type or two of other types', () => {
    const page = pageOf('header-2');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['header-2', page], ['header-5', page.replaceAll('s-header-2-', 's-header-5-')]])).toEqual(['header-2 and header-5 share their skeleton']);
    expect(sharedSkeletons([['header-2', page], ['header-3', pageOf('header-3')]])).toEqual([]);
    // Layouts of two types are never held to each other, whatever their pages hold.
    expect(sharedSkeletons([['header-2', page], ['hero-2', page]])).toEqual([]);
  });

  it('a "few" layout shows at most 6 items and puts the rest behind a native expand/collapse element, and a "many" layout shows every item', () => {
    const wrong: string[] = [];
    for (const key of BATCH) {
      const type = metaOf(key).type;
      if (ITEM[type] === undefined) continue;
      const html = pageOf(key, 'many');
      // So that this does not pass on a wording that has no more than the layout shows.
      expect(shownItems(html, ITEM[type]!).open + shownItems(html, ITEM[type]!).more, key).toBe(MOST[type]);
      if (metaOf(key).density === 'few') wrong.push(...fewFaults(key, html, ITEM[type]!));
      else wrong.push(...manyFaults(key, html, ITEM[type]!, MOST[type]!));
    }
    expect(wrong).toEqual([]);
    // The four "few" layouts and the four "many" layouts of the batch were read.
    expect(BATCH.filter((key) => ITEM[metaOf(key).type] !== undefined && metaOf(key).density === 'few')).toHaveLength(4);
    expect(BATCH.filter((key) => ITEM[metaOf(key).type] !== undefined && metaOf(key).density === 'many')).toHaveLength(4);
  });

  it('the reading of "few" and "many" reports a layout that shows everything, one that shows too much, and one whose box is empty', () => {
    // Known-bad: the grid shows every photo and has no box, read as a "few" layout; and read as the "many" layout it is, nothing is wrong.
    const grid = pageOf('gallery-1', 'many');
    expect(fewFaults('gallery-1', grid, '<img')).toEqual(['gallery-1: 24 items stand open, and a "few" layout shows at most 6', 'gallery-1: no box stands behind "Show more", and the wording holds 24 items']);
    expect(manyFaults('gallery-1', grid, '<img', 24)).toEqual([]);
    // Known-bad: a carousel read as "many" keeps 18 of its photos behind its box.
    expect(manyFaults('gallery-3', pageOf('gallery-3', 'many'), '<img', 24)).toEqual([
      'gallery-3: 6 of 24 items are on the page, and a "many" layout shows every item',
      'gallery-3: a "many" layout puts nothing behind "Show more"',
    ]);
    // Known-bad: seven items open and a box that holds nothing, written for the reading.
    expect(fewFaults('reviews-2', '<blockquote'.repeat(7) + '<details><summary>Show more</summary></details>', '<blockquote')).toEqual([
      'reviews-2: 7 items stand open, and a "few" layout shows at most 6',
      'reviews-2: its "Show more" box holds no item',
    ]);
    // The pages as they are: nothing is wrong.
    expect(fewFaults('gallery-4', pageOf('gallery-4', 'many'), '<img')).toEqual([]);
    expect(fewFaults('reviews-2', pageOf('reviews-2', 'many'), '<blockquote')).toEqual([]);
  });

  it('a header of the batch lists every section of its bar in a native expand/collapse element that a phone opens with no script', () => {
    const design: Design = {
      v: 1,
      theme: 'sunlit',
      colours: { preset: 'teal-sun' },
      sections: [
        { id: 'header', type: 'header', layout: 2 },
        { id: 'hero', type: 'hero', layout: 1 },
        { id: 'offers', type: 'offers', layout: 1 },
        { id: 'faq', type: 'faq', layout: 1 },
        { id: 'ask', type: 'contact', layout: 1 },
        { id: 'footer', type: 'footer', layout: 1 },
      ],
    };
    const page = (layout: number): string => {
      const withLayout: Design = { ...design, sections: design.sections.map((one) => (one.type === 'header' ? { ...one, layout } : one)) };
      return renderSection({ design: withLayout, content: buildFixtureContent(withLayout), mode: 'export', ctx }, withLayout.sections[0]!);
    };
    const wrong = [2, 3, 4].flatMap((layout) => menuFaults(`header-${layout}`, page(layout)));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the bar lists the three sections that have a navigation label, and the menu lists them too.
    const third = page(3);
    expect([...third.matchAll(/<ul class="ui-nav s-header-3-inline">([\s\S]*?)<\/ul>/g)].flatMap((found) => [...found[1]!.matchAll(/href="([^"]*)"/g)].map((one) => one[1]))).toEqual(['#offers', '#faq', '#ask']);
    // The menu holds them too, beside the drawing of its icon and the button.
    const menuLinks = linksInside(third, '<details class="s-header-3-menu"');
    for (const place of ['#offers', '#faq', '#ask']) expect(menuLinks, place).toContain(place);
    // Known-bad: the reference header opens its menu with a button that needs the script.
    expect(menuFaults('header-1', page(1))).toEqual(['header-1: its menu is not a native expand/collapse element, so a phone with no script has no way to the sections']);
    // Known-bad: a link of the bar missing from the menu alone, taken out in memory.
    const faq = '<li><a href="#faq">FAQ</a></li>';
    const inTheMenu = third.indexOf(faq, third.indexOf('<details'));
    const withoutFaq = third.slice(0, inTheMenu) + third.slice(inTheMenu + faq.length);
    expect(withoutFaq).not.toBe(third);
    expect(menuFaults('header-3', withoutFaq)).toEqual(['header-3: its menu has no link to #faq, which its bar lists']);
  });

  it('hides no phone number and no row of the hours that the strip of a header draws', () => {
    /** The selectors of the rules of a stylesheet that take a box out of the page (`display: none`). */
    const hidingSelectors = (css: string): string[] => {
      const out: string[] = [];
      postcss.parse(css).walkRules((rule) => {
        if (rule.nodes.some((node): node is Declaration => node.type === 'decl' && node.prop === 'display' && node.value.trim() === 'none')) out.push(rule.selector.replace(/\s+/g, ' '));
      });
      return out;
    };
    // A box of the strip: the strip itself, the phone, the line of the hours, one row of it, and the dot between two rows.
    const OF_THE_STRIP = /\.s-header-\d+-(?:strip|phone|hours|slot|dot)\b/;
    const hidden = (key: string, css: string): string[] => hidingSelectors(css).filter((selector) => OF_THE_STRIP.test(selector)).map((selector) => `${key}: "${selector}" takes a box of the strip out of the page`);
    expect([2, 3, 4].flatMap((layout) => hidden(`header-${layout}`, layoutCss('header', layout)))).toEqual([]);
    // Known-bad: the rule that took the rows of the hours from the third one on out of the page, on a phone. Nothing brings them back.
    expect(hidden('header-3', '@media (max-width: 879px) { .s-header-3-hours > :nth-child(n+4) { display: none; } }')).toEqual(['header-3: ".s-header-3-hours > :nth-child(n+4)" takes a box of the strip out of the page']);
    // So that this does not pass by reading nothing: header-3 draws the strip, and its stylesheet takes boxes out of the page on a phone (the list of the bar, and the menu from 880px), none of them the strip's.
    const strip = layoutCss('header', 3);
    expect(strip).toMatch(/\.s-header-3-hours/);
    expect(hidingSelectors(strip).length).toBeGreaterThan(0);
    expect(hidingSelectors(strip).filter((selector) => OF_THE_STRIP.test(selector))).toEqual([]);
  });

  it('write no pseudo-element that is positioned and filled above a text', () => {
    expect(BATCH.flatMap((key) => pseudoFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: a veil drawn as a pseudo-element on the headline is one, for every wording.
    const veil = '.s-hero-2-title::before { content: ""; position: absolute; inset: 0; background: var(--scrim-30); }';
    const wrong = pseudoFaults('hero-2', veil);
    expect(wrong).toHaveLength(SIZES.length);
    for (const one of wrong) expect(one).toMatch(/^hero-2: "\.s-hero-2-title::before" draws a pseudo-element that is positioned and filled, and a \.s-hero-2-title holds text with the \w+ wording, so the audit stops at that text$/);
    // Not positioned, it is not one the audit stops at; and a content of none draws nothing.
    expect(pseudoFaults('hero-2', '.s-hero-2-title::before { content: ""; background: var(--scrim-30); }')).toEqual([]);
    expect(pseudoFaults('hero-2', '.s-hero-2-title::before { content: none; position: absolute; background: var(--scrim-30); }')).toEqual([]);
    // One on an element that holds no text is not reported: the veil of hero-2 is an element of its own.
    expect(pseudoFaults('hero-2', '.s-hero-2-veil::before { content: ""; position: absolute; inset: 0; background: var(--scrim-30); }')).toEqual([]);
  });
});
