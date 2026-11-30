import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import { ICON_NAMES } from '../../src/site/icons';
import type { Button, Content, ContentOf, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The twelve layouts of Task 2.2, wave 1, batch B (issue #188), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them: two layouts whose pages are the same tree are one arrangement twice.
 * - **That an item with no icon still gets an icon there is.** Where a layout draws the icon of an item, an item with
 *   none, or with a blank one, draws the check icon, and no icon a page names is missing.
 * - **That no pseudo-element that is positioned and filled is written above a text.** The audit of the sweep fails on
 *   a text beside such a pseudo-element, as axe cannot tell what is behind the text; a timeline draws its line with an
 *   element, and the tint block of a portrait is written on a box that holds no text.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const BATCH = [
  'about-1', 'about-2', 'about-3', 'about-4',
  'process-1', 'process-2', 'process-3', 'process-4',
  'features-1', 'features-2', 'features-3', 'features-4',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;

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

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, { draws: string[]; leaves: string[] }> = {
  // The portrait, the story and the figures: no quotation, values, team or badges, and since issue #217 neither the
  // dates of the story's moments nor the name of its owner, which only about-5 and about-8 draw.
  'about-1': {
    draws: ['heading', 'paragraphs.*', 'photo', 'figures.*.value', 'figures.*.label'],
    leaves: ['dates.*', 'ownerName', 'pullQuote.text', 'pullQuote.attribution', 'values.*.title', 'values.*.text', 'team.*.name', 'team.*.role', 'team.*.bio', 'team.*.photo', 'badges.*'],
  },
  // The story and the quotation: no photo, figures, values, team or badges.
  'about-2': {
    draws: ['heading', 'paragraphs.*', 'pullQuote.text', 'pullQuote.attribution'],
    leaves: ['dates.*', 'ownerName', 'photo', 'figures.*.value', 'figures.*.label', 'values.*.title', 'values.*.text', 'team.*.name', 'team.*.role', 'team.*.bio', 'team.*.photo', 'badges.*'],
  },
  // The story, one quotation and the people with their photographs, and the photograph of the section where the wording
  // holds one (issue #367, the garage): no figures, values or badges.
  'about-3': {
    draws: ['heading', 'paragraphs.*', 'photo', 'pullQuote.text', 'pullQuote.attribution', 'team.*.name', 'team.*.role', 'team.*.bio', 'team.*.photo'],
    leaves: ['dates.*', 'ownerName', 'figures.*.value', 'figures.*.label', 'values.*.title', 'values.*.text', 'badges.*'],
  },
  // The story and the values, with a tick the layout gives them: no photo.
  'about-4': {
    draws: ['heading', 'paragraphs.*', 'values.*.title', 'values.*.text'],
    leaves: ['dates.*', 'ownerName', 'photo', 'pullQuote.text', 'pullQuote.attribution', 'figures.*.value', 'figures.*.label', 'team.*.name', 'team.*.role', 'team.*.bio', 'team.*.photo', 'badges.*'],
  },
  // The steps by their number, or by the icon the client chose for each (issue #355, the redesign of process-3): the photograph of a step is not drawn (issue #217).
  'process-1': { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'cta'], leaves: ['steps.*.icon', 'steps.*.photo'] },
  'process-2': { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'cta'], leaves: ['steps.*.icon', 'steps.*.photo'] },
  'process-3': { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'steps.*.icon', 'cta'], leaves: ['steps.*.photo'] },
  'process-4': { draws: ['heading', 'intro', 'steps.*.title', 'steps.*.text', 'cta'], leaves: ['steps.*.icon', 'steps.*.photo'] },
  'features-1': { draws: ['heading', 'intro', 'items.*.icon', 'items.*.title', 'items.*.text', 'cta'], leaves: ['items.*.group'] },
  // The ticks are the layout's own: the icon a client may choose for an item is not drawn, nor its group (issue #217).
  'features-2': { draws: ['heading', 'intro', 'items.*.title', 'items.*.text', 'cta'], leaves: ['items.*.icon', 'items.*.group'] },
  'features-3': { draws: ['heading', 'intro', 'items.*.title', 'items.*.text', 'cta'], leaves: ['items.*.icon', 'items.*.group'] },
  // A tile is an icon and a title, as its row says: the line about the item is not drawn.
  'features-4': { draws: ['heading', 'intro', 'items.*.icon', 'items.*.title', 'cta'], leaves: ['items.*.text', 'items.*.group'] },
};

/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown): boolean {
  if (rule.type === 'icon') return typeof value === 'string' && value !== '' && html.includes(`#i-${value}`);
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') return typeof value === 'object' && value !== null && typeof (value as Button).label === 'string' && html.includes(`>${escaped((value as Button).label)}</a>`);
  return typeof value === 'string' && html.includes(`>${escaped(value)}<`);
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, rule, value)).length, of: values.length };
}

/** Writes `value` where a path of the rules lands in the content, as "items.2.icon". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: { draws: string[]; leaves: string[] }): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  // The icon a client chose is named "truck" here, which no layout of the batch draws by itself: a tick of a
  // layout's own never passes for the client's icon.
  const section = content.sections[type] as Record<string, unknown>;
  for (const rule of SECTION_RULES[type].fields.filter((one) => one.type === 'icon')) {
    for (const { where } of expand(section, rule.path)) setAt(section, where, 'truck');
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

// ---------- The icons a page names ----------

/** The icons a page names and the library has none by that name. */
const unknownIcons = (html: string): string[] => [...new Set([...html.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((found) => found[1]!).filter((name) => !ICON_NAMES.includes(name)))];

// ---------- A pseudo-element that is positioned and filled, above a text ----------

interface FilledPseudo {
  selector: string;
  /** The classes of the element the pseudo-element is written on. */
  classes: string[];
}

/**
 * The rules of a stylesheet that draw a pseudo-element which is positioned (absolute or fixed) and filled (a
 * background colour or image that is neither none nor transparent). It stops on one written on an element with no
 * class, which this reading could not find on a page.
 */
function filledPseudos(css: string, file: string): FilledPseudo[] {
  const out: FilledPseudo[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (const selector of rule.selectors) {
      const pseudo = /::?(?:before|after)\b/.exec(selector);
      if (!pseudo) continue;
      const decls = rule.nodes.filter((node): node is Declaration => node.type === 'decl');
      const valueOf = (property: string): string[] => decls.filter((decl) => decl.prop === property).map((decl) => decl.value.trim());
      if (!valueOf('position').some((value) => value === 'absolute' || value === 'fixed')) continue;
      if (!decls.some((decl) => /^background(?:-color|-image)?$/.test(decl.prop) && !/^(?:none|transparent)$/.test(decl.value.trim()))) continue;
      if (valueOf('content').includes('none')) continue;
      // The element the pseudo-element is written on: the last compound before it, and the classes on that.
      const compound = selector.slice(0, pseudo.index).split(/[\s>+~]+/).filter(Boolean).at(-1) ?? '';
      const classes = [...compound.matchAll(/\.([\w-]+)/g)].map((found) => found[1]!);
      if (!classes.length) throw new Error(`${file}: "${selector}" draws a pseudo-element that is positioned and filled on an element with no class, and this reading cannot find that element on a page.`);
      out.push({ selector, classes });
    }
  });
  return out;
}

/**
 * Where a pseudo-element that is positioned and filled stands over a text, as axe would stop at that text. `css`
 * stands in for the stylesheet of the layout, as a scratch copy with a fault in it.
 */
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

describe('the twelve layouts of wave 1, batch B', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    const wrong = BATCH.flatMap((key) => metaFaults(metaOf(key), briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout)));
    expect(wrong).toEqual([]);
    // Three types are read, and each table has the rows of its four layouts.
    for (const type of ['about', 'process', 'features'] as const) expect(briefs(PLAN, type).slice(0, 4).map((row) => row.number)).toEqual([1, 2, 3, 4]);
    expect(briefs(PLAN, 'features')[0]!.density).toBe('many');
    expect(briefs(PLAN, 'about')[0]!.density).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    const [first] = briefs(PLAN, 'about');
    expect(metaFaults({ ...metaOf('about-1'), name: 'Another name', band: 'dark' }, first)).toEqual([
      'about-1: its name is "Another name", and its row says "Portrait over tint block"',
      'about-1: its band is dark, and its row says page',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('about-1'), density: 'few' }, first)).toEqual([]);
    expect(metaFaults({ ...metaOf('features-1'), density: 'few' }, briefs(PLAN, 'features')[0])).toEqual(['features-1: its density is few, and its row says many']);
    expect(metaFaults(metaOf('about-1'), undefined)).toEqual(['about-1: plan.md gives no row for layout 1 of about']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    const wrong = BATCH.flatMap((key) => drawFaults(key, DRAWS[key]));
    expect(wrong).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its three ways, and nothing else', () => {
    const about = DRAWS['about-1'];
    // Two rules swapped: the photo is said to be left out and the values said to be drawn.
    const swapped = { draws: [...about.draws.filter((path) => path !== 'photo'), 'values.*.title'], leaves: [...about.leaves.filter((path) => path !== 'values.*.title'), 'photo'] };
    expect(drawFaults('about-1', swapped)).toEqual([
      'about-1 does not draw values.*.title: 0 of 3 values are on the page',
      'about-1 draws photo, which its entry says it leaves out: 1 of 1 values are on the page',
    ]);
    // A rule on neither side: the two the entry leaves out are both reported.
    expect(drawFaults('features-4', { draws: DRAWS['features-4'].draws, leaves: [] })).toEqual(['features-4: its entry names no side for items.*.text', 'features-4: its entry names no side for items.*.group']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('features-1', { draws: ['heading', 'items.*.colour'], leaves: [] })).toThrow('"items.*.colour" is no rule of the features section.');
  });

  it('no two layouts of one type share their skeleton', () => {
    expect(sharedSkeletons(BATCH.map((key): [string, string] => [key, pageOf(key)]))).toEqual([]);
    // Twelve layouts, twelve skeletons.
    expect(new Set(BATCH.map((key) => read(pageOf(key)).skeleton)).size).toBe(BATCH.length);
  });

  it('the reading of skeletons reports one layout under two numbers, and not two layouts of one type', () => {
    const page = pageOf('about-1');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['about-1', page], ['about-5', page.replaceAll('s-about-1-', 's-about-5-')]])).toEqual(['about-1 and about-5 share their skeleton']);
    expect(sharedSkeletons([['about-1', page], ['about-2', pageOf('about-2')]])).toEqual([]);
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['about-1', page], ['process-1', page]])).toEqual([]);
  });

  it('where a layout draws the icon of an item, an item with no icon or a blank one gets the check icon, and every icon it names is one the library has', () => {
    for (const key of ['features-1', 'features-4'] as const) {
      const content = buildFixtureContent(designOf(key), 'default');
      const items = (content.sections[key.replace(/-\d+$/, '')] as ContentOf<'features'>).items;
      // The first item has no icon, the second a blank one, the third an icon of its own. The type of an item says an
      // icon is always there, and the rules say a client may leave it out: the first item is written as the rules allow.
      (items[0] as { icon?: string }).icon = undefined;
      items[1]!.icon = '   ';
      items[2]!.icon = 'star';
      const html = pageOf(key, 'default', content);
      expect([...html.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((found) => found[1]!), key).toEqual(['check', 'check', 'star']);
      expect(unknownIcons(html), key).toEqual([]);
    }
    expect(unknownIcons(pageOf('features-1').replaceAll('#i-check', '#i-nosuch-icon'))).toEqual(['nosuch-icon']);
  });

  it('write no pseudo-element that is positioned and filled above a text', () => {
    const wrong = BATCH.flatMap((key) => pseudoFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the tint block of the portrait of about-1 is one such pseudo-element, on a box that holds no text.
    expect(filledPseudos(layoutCss('about', 1), 'about-1/style.css')).toEqual([{ selector: '.s-about-1-frame::after', classes: ['s-about-1-frame'] }]);
    expect(read(pageOf('about-1')).elements.filter((element) => element.classes.includes('s-about-1-frame')).map((element) => element.holdsText)).toEqual([false]);
  });

  it('the reading of pseudo-elements reports a timeline drawn with one, and not the same line left in the flow', () => {
    const line = '.s-process-2-step::before { content: ""; position: absolute; background: var(--line-strong); }';
    const wrong = pseudoFaults('process-2', line);
    expect(wrong).toHaveLength(SIZES.length);
    for (const one of wrong) expect(one).toMatch(/^process-2: "\.s-process-2-step::before" draws a pseudo-element that is positioned and filled, and a \.s-process-2-step holds text with the \w+ wording, so the audit stops at that text$/);
    // Not positioned, it is not one axe stops at; and a content of none draws nothing.
    expect(pseudoFaults('process-2', '.s-process-2-step::before { content: ""; background: var(--line-strong); }')).toEqual([]);
    expect(pseudoFaults('process-2', '.s-process-2-step::before { content: none; position: absolute; background: var(--line-strong); }')).toEqual([]);
    // The real timeline draws its line with an element, so its stylesheet has none of these.
    expect(filledPseudos(layoutCss('process', 2), 'process-2/style.css')).toEqual([]);
    // It stops on one written on an element with no class, rather than read past it.
    expect(() => filledPseudos('li::before { content: ""; position: absolute; background: var(--line); }', 'a stylesheet written for this check')).toThrow(
      'a stylesheet written for this check: "li::before" draws a pseudo-element that is positioned and filled on an element with no class, and this reading cannot find that element on a page.',
    );
  });
});
