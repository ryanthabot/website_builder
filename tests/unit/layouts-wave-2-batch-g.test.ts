import { describe, expect, it } from 'vitest';
import postcss, { type Declaration } from 'postcss';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import { DEFAULT_NAV_LABELS, type LayoutMeta, type RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Button, Content, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import { readPlan, section, table, type Plan } from './plan-read';

/**
 * The eighteen layouts of Task 2.2, wave 2, batch G (issue #204), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads, as
 * `layouts-wave-2-batch-f.test.ts` does for batch F:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them. The four layouts of each type that are on `main` (1 to 4) are read with
 *   the batch: thirty-six pages, thirty-six skeletons.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content,
 *   the number of a group, or the interface text a header and a "Show more" box write ("Menu", "Show more").
 * - **That a layout names the behaviours it uses.** A page hides what carries `data-reveal` until a script shows it,
 *   and only a script moves a carousel, shows the bar of a phone and marks the current link: so a layout that marks
 *   an element declares the behaviour, and one that declares it marks something.
 * - **That no rule with columns reaches the root of a section**, and that the highlight colour fills one thing at most.
 * - **That the colours of the dark bands are written over a dark fill only**, under `.ui-band-dark`.
 * - **That no positioned, filled pseudo-element stands over a text.**
 * - **That a "few" gallery shows at most 6 photos and puts the rest behind "Show more"**, a native expand/collapse
 *   element, and that a "many" gallery shows every photo.
 * - **That each header lists every section of its bar in a native expand/collapse element** that a phone opens with
 *   no script, and hides no phone number and no social link it draws.
 * - **What four rows of Appendix L ask for that the content cannot carry, and what stands in its place.** A hero
 *   carries one photograph (hero-7 draws it twice and cross-fades the two framings), a hero carries no owner's name
 *   (hero-9 signs with the business name), a photo carries no caption (gallery-8 shows the photo's own description)
 *   and no group (gallery-9 groups the photos six by six); each is read on what it does with the content there is.
 * - **That no word of the two heroes on a photograph stands on it**: each is on an opaque card or bar, and the
 *   photograph takes no pointer, so the audit's reading reaches what is behind the word.
 * - **That a photo which comes at two shapes is cropped on its image, never on the box around it** (the sweep found
 *   hero-5 73px past the edge at 320px: a crop on the box lets a tall photograph carry the page past its edge).
 * - **That the name of header-8 is a link inside the page**: a page that shows links must offer a way inside the page,
 *   and header-8 is the one header that shows links (the social networks) on a page of its own.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const BATCH = [
  'header-5', 'header-6', 'header-7', 'header-8', 'header-9', 'header-10',
  'hero-5', 'hero-6', 'hero-7', 'hero-8', 'hero-9', 'hero-10',
  'gallery-5', 'gallery-6', 'gallery-7', 'gallery-8', 'gallery-9', 'gallery-10',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The most a "few" layout shows before "Show more" (Task 2.2). */
const FEWEST = 6;
/** The four layouts of each type that are on `main`, read with the batch where layouts of one type are held to each other. */
const REFERENCE = [
  'header-1', 'header-2', 'header-3', 'header-4',
  'hero-1', 'hero-2', 'hero-3', 'hero-4',
  'gallery-1', 'gallery-2', 'gallery-3', 'gallery-4',
] as const;
/** The layouts that ask for the dark band. */
const DARK = ['hero-6', 'hero-7', 'gallery-5', 'gallery-7'] as const;
/** The interface text the layouts of this batch write, and the names the contract gives a section in the navigation: no business wrote any of it, and it is on no page as a fact. */
const INTERFACE = new Set(['Menu', 'Show more', ...Object.values(DEFAULT_NAV_LABELS)]);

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
const cssOf = (key: string): string => layoutCss(metaOf(key).type, metaOf(key).layout);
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

/** What the row of a layout says in the last column of the table of its type, by the number of the layout. */
const saysOf = (plan: Plan, type: SectionType, number: number): string | undefined => {
  // The heading of a type under Appendix L is "### `header`" and nothing after it.
  const rows = table(section(plan, new RegExp(`^### \`${type}\`$`)), /^\| # \| Name \|/);
  return rows.find((cells) => cells[0] === String(number))?.at(-1);
};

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

/** The words, the two buttons and the photo of a hero, and no figure. */
const HERO_WITH_PHOTO: Entry = { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo'], leaves: ['facts.*.value', 'facts.*.label'] };

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, Entry> = {
  // The name, the links, the button and the announcement: the switch for the phone number is not read.
  'header-5': { draws: ['announcement', 'button'], leaves: ['showPhone'] },
  // The bar holds the phone number unless the switch is off: the switch is read.
  'header-6': { draws: ['announcement', 'button', 'showPhone'], leaves: [] },
  'header-7': { draws: ['announcement', 'button'], leaves: ['showPhone'] },
  // The first row holds the phone number unless the switch is off, and the social links of the site.
  'header-8': { draws: ['announcement', 'button', 'showPhone'], leaves: [] },
  // No button anywhere, as its row says.
  'header-9': { draws: ['announcement'], leaves: ['button', 'showPhone'] },
  'header-10': { draws: ['announcement', 'button'], leaves: ['showPhone'] },
  'hero-5': HERO_WITH_PHOTO,
  'hero-6': HERO_WITH_PHOTO,
  'hero-7': HERO_WITH_PHOTO,
  // The words, the buttons, the photo and the figures: everything a hero carries.
  'hero-8': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo', 'facts.*.value', 'facts.*.label'], leaves: [] },
  // The label, the headline, the sentence, the two buttons, the photograph and the figures, in ruled rows (issue #361): everything a hero carries.
  'hero-9': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'photo', 'facts.*.value', 'facts.*.label'], leaves: [] },
  // The words, the buttons and the figures: no photo, as its row names none.
  'hero-10': { draws: ['eyebrow', 'headline', 'subheadline', 'primaryButton', 'secondaryButton', 'facts.*.value', 'facts.*.label'], leaves: ['photo'] },
  'gallery-5': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-6': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-7': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-8': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-9': { draws: ['heading', 'photos.*'], leaves: [] },
  'gallery-10': { draws: ['heading', 'photos.*'], leaves: [] },
};

/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown): boolean {
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A button of a section is drawn as a link with its words on it, and nothing after them but an icon of the layout's own.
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
function drawFaults(key: Key, entry: Entry): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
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
 * The words of a page that are neither the content, nor the number of a group out of the reach of assistive technology,
 * nor the interface text the layouts of this batch write. Each string of the content is taken out of a text, and what
 * is left must be nothing but such a number, a comma or a space.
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

// ---------- The rules of a stylesheet that set columns, and the ones that fill with the highlight ----------

/**
 * Where a rule that sets the columns of a grid reaches the root of a page. The root carries the class of the layout
 * as the container may, so such a rule must name a class the root does not have. `css` stands in for the stylesheet of
 * the layout, as a scratch copy with a fault in it.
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

// ---------- The behaviours ----------

/** What a layout writes for a behaviour it uses (F.2), by the attribute its elements carry. */
const MARK_OF: Record<string, string[]> = {
  nav: ['data-nav'],
  carousel: ['data-carousel', 'data-carousel-track', 'data-carousel-item', 'data-carousel-prev', 'data-carousel-next'],
  'action-bar': ['data-action-watch'],
  reveal: ['data-reveal'],
};

/** What is wrong with the behaviours a layout names against the marks its page carries. Empty when each is matched by the other. */
function behaviourFaults(key: Key, html: string, size: Size): string[] {
  const found = new Set(read(html).elements.flatMap((element) => element.attributes));
  const named = metaOf(key).behaviours;
  const wrong: string[] = [];
  for (const behaviour of named) {
    for (const mark of MARK_OF[behaviour] ?? []) {
      // With the minimum wording there may be nothing to reveal: a list may be empty.
      if (!found.has(mark) && !(size === 'min' && behaviour === 'reveal')) wrong.push(`${key}, ${size} wording: names the ${behaviour} and writes no ${mark}`);
    }
  }
  for (const [behaviour, marks] of Object.entries(MARK_OF)) {
    if (named.includes(behaviour as never)) continue;
    for (const mark of marks) if (found.has(mark)) wrong.push(`${key}, ${size} wording: writes ${mark} and names no ${behaviour}`);
  }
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

/** The places the links of a header go to, as "href="#offers"", inside the element that opens with `start` and up to `end`. Only links are read: an icon has an address of its own. */
const linksBetween = (html: string, start: number, end: number): string[] =>
  [...html.slice(start, end === -1 ? undefined : end).matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((found) => found[1]!);

/** The links of every list of the shared parts in a page, list by list. */
const listsIn = (html: string): string[][] => [...html.matchAll(/<ul class="ui-nav[^"]*">[\s\S]*?<\/ul>/g)].map((found) => linksBetween(found[0], 0, -1));

/**
 * What is wrong with the way a header lists the sections for a phone with no script. Empty when its menu is a native
 * expand/collapse element, opened by a control that says "Menu", and holds a link to every place the lists of the
 * header outside its menu go to. A header whose bar lists no section at all is read on its menu alone.
 */
function menuFaults(key: string, html: string): string[] {
  const n = key.replace(/^\D+-/, '');
  const wrong: string[] = [];
  const details = html.indexOf(`<details class="s-header-${n}-menu"`);
  if (details === -1) return [`${key}: its menu is not a native expand/collapse element, so a phone with no script has no way to the sections`];
  if (!new RegExp(`<summary class="s-header-${n}-toggle"[^>]*>\\s*(?:<svg[\\s\\S]*?</svg>\\s*)?<span[^>]*>Menu</span>`).test(html)) wrong.push(`${key}: the control that opens its menu does not say "Menu"`);
  const end = html.indexOf('</details>', details);
  const inTheMenu = linksBetween(html, details, end);
  // The lists outside the menu: every list of links before it and after it.
  const outside = [...listsIn(html.slice(0, details)), ...listsIn(html.slice(end))].flat();
  for (const place of outside) if (!inTheMenu.includes(place)) wrong.push(`${key}: its menu has no link to ${place}, which its bar lists`);
  // So that this does not pass by reading nothing: the menu holds at least two links, the sections and the button.
  if (inTheMenu.length < 2) wrong.push(`${key}: nothing was read: its menu holds ${inTheMenu.length} links`);
  return wrong;
}

// ---------- The rules that take a box out of the page ----------

/** The selectors of the rules of a stylesheet that take a box out of the page (`display: none`). */
const hidingSelectors = (css: string): string[] => {
  const out: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    if (rule.nodes.some((node): node is Declaration => node.type === 'decl' && node.prop === 'display' && node.value.trim() === 'none')) out.push(rule.selector.replace(/\s+/g, ' '));
  });
  return out;
};

/** A box of the ways to make contact that a header draws: the phone number, the social links, the row that holds them, and the hours and their rows. */
const OF_CONTACT = /\.s-header-\d+-(?:info|call|phone|social|hours|slot|dot)\b/;

/** Where a header takes one of those boxes out of the page. A phone shows them all, as it shows the rows of hours. */
const hiddenContact = (key: string, css: string): string[] => hidingSelectors(css).filter((selector) => OF_CONTACT.test(selector)).map((selector) => `${key}: "${selector}" takes a box of the ways to make contact out of the page`);

// ---------- The declarations of the rules of a stylesheet ----------

/** The declarations of the rules of a stylesheet written on one class alone, outside any at-rule, by property. Empty when the class has none. */
function ruleFor(css: string, className: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(`.${className}`)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}

// ---------- The photo of a hero that comes at two shapes ----------

/** The heroes whose photo comes at two shapes, and the class of the box that holds the image: a picture for three of them, a layer for the slideshow. */
const WRAPPER = { 'hero-5': 's-hero-5-photo', 'hero-6': 's-hero-6-photo', 'hero-7': 's-hero-7-layer', 'hero-8': 's-hero-8-photo' } as const;

/**
 * Where a rule of such a hero crops the box around the image instead of the image. A browser crops an image and
 * nothing else: on the box, a crop only gives it the shape of the image inside it, and a photograph taller than the
 * crop carries the page past its edge. `css` stands in for the stylesheet of the layout, as a scratch copy with a
 * fault in it.
 */
function wrapperCropFaults(key: keyof typeof WRAPPER, css = cssOf(key)): string[] {
  const wrong: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    const crops = rule.nodes.filter((node): node is Declaration => node.type === 'decl' && ['aspect-ratio', 'object-fit'].includes(node.prop));
    for (const selector of rule.selectors) {
      // The rule is read when it is written on the box alone: its class, with or without a state of its own.
      const last = (selector.split(/[\s>+~]+/).filter(Boolean).at(-1) ?? '').replace(/::?[a-z-]+(\([^)]*\))?/g, '');
      if (last !== `.${WRAPPER[key]}`) continue;
      for (const decl of crops) wrong.push(`${key}: "${selector}" sets ${decl.prop} on the box around the photo, which crops nothing: the image inside it is what crops`);
    }
  });
  return wrong;
}

/** Where the name of header-8 goes: the address of its link, or nothing when the name is no link. */
const homeOf = (page: string): string | undefined => /<a class="s-header-8-home" href="([^"]*)"/.exec(page)?.[1];

// ---------- The readings ----------

const PLAN = readPlan();
/** A design whose header lists three sections in its navigation, as the one the reading of a menu is built on. */
const WITH_SECTIONS = (layout: number): Design => ({
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'ask', type: 'contact', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
});
/** The page of a header of that design. */
const headerPage = (layout: number, design: Design = WITH_SECTIONS(layout)): string =>
  renderSection({ design, content: buildFixtureContent(design), mode: 'export', ctx }, design.sections[0]!);
/** The links inside the menu of a header's page. */
const menuOf = (page: string): string[] => linksBetween(page, page.indexOf('<details'), page.indexOf('</details>'));

describe('the eighteen layouts of wave 2, batch G', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
    for (const key of REFERENCE) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    const wrong = BATCH.flatMap((key) => metaFaults(metaOf(key), briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout)));
    expect(wrong).toEqual([]);
    // Three types are read, and each table has the rows of the layouts of the batch after the four that are on main.
    for (const type of ['header', 'hero', 'gallery'] as const) expect(briefs(PLAN, type).map((row) => row.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(briefs(PLAN, 'gallery')[4]!.density).toBe('few');
    for (const type of ['header', 'hero'] as const) expect(briefs(PLAN, type)[4]!.density, type).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    const row = briefs(PLAN, 'hero').find((one) => one.number === 5);
    expect(metaFaults({ ...metaOf('hero-5'), name: 'Another name', band: 'dark' }, row)).toEqual([
      'hero-5: its name is "Another name", and its row says "Centred stack"',
      'hero-5: its band is dark, and its row says page',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('hero-5'), density: 'few' }, row)).toEqual([]);
    expect(metaFaults({ ...metaOf('gallery-5'), density: 'many' }, briefs(PLAN, 'gallery')[4])).toEqual(['gallery-5: its density is many, and its row says few']);
    expect(metaFaults(metaOf('hero-5'), undefined)).toEqual(['hero-5: plan.md gives no row for layout 5 of hero']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    expect(BATCH.flatMap((key) => drawFaults(key, DRAWS[key]))).toEqual([]);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    const hero = DRAWS['hero-5'];
    // Two rules swapped: the photo is said to be left out and the figures said to be drawn.
    const swapped: Entry = { draws: [...hero.draws.filter((path) => path !== 'photo'), 'facts.*.value'], leaves: [...hero.leaves.filter((path) => path !== 'facts.*.value'), 'photo'] };
    expect(drawFaults('hero-5', swapped)).toEqual([
      'hero-5 does not draw facts.*.value: 0 of 3 values are on the page',
      'hero-5 draws photo, which its entry says it leaves out: 1 of 1 values are on the page',
    ]);
    // A switch read though no text of it is on the page: header-6 reads it, header-5 does not.
    expect(drawFaults('header-6', { draws: ['announcement', 'button'], leaves: ['showPhone'] })).toEqual(['header-6 draws showPhone, which its entry says it leaves out: 1 of 1 values are on the page']);
    expect(drawFaults('header-5', { draws: ['announcement', 'button', 'showPhone'], leaves: [] })).toEqual(['header-5 does not draw showPhone: 0 of 1 values are on the page']);
    // A button said to be drawn where the layout has none, as its row says.
    expect(drawFaults('header-9', { draws: ['announcement', 'button'], leaves: ['showPhone'] })).toEqual(['header-9 does not draw button: 0 of 1 values are on the page']);
    // A rule on neither side.
    expect(drawFaults('gallery-5', { draws: ['heading'], leaves: [] })).toEqual(['gallery-5: its entry names no side for photos.*']);
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('hero-5', { draws: ['headline', 'caption'], leaves: [] })).toThrow('"caption" is no rule of the hero section.');
  });

  it('no two layouts of one type share their skeleton, with each other or with the four layouts of its type on main', () => {
    const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key)]);
    expect(sharedSkeletons(pages)).toEqual([]);
    // Thirty-six pages, thirty-six skeletons.
    expect(new Set(pages.map(([, html]) => read(html).skeleton)).size).toBe(pages.length);
  });

  it('the reading of skeletons reports one layout under two numbers, and not two layouts of one type', () => {
    const page = pageOf('header-6');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['header-6', page], ['header-11', page.replaceAll('s-header-6-', 's-header-11-')]])).toEqual(['header-6 and header-11 share their skeleton']);
    expect(sharedSkeletons([['header-6', page], ['header-10', pageOf('header-10')]])).toEqual([]);
    // The two galleries whose photos stand in a grid are held to each other, and differ.
    expect(sharedSkeletons([['gallery-10', pageOf('gallery-10')], ['gallery-1', pageOf('gallery-1')]])).toEqual([]);
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['hero-7', pageOf('hero-7')], ['gallery-7', pageOf('gallery-7')]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content, a group number, or the interface text of a menu', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => ownWords(pageOf(key, size), buildFixtureContent(designOf(key), size)).map((text) => `${key}, ${size} wording: "${text}"`)));
    expect(wrong).toEqual([]);
  });

  it('the reading of words reports a sentence of a business planted on a page, and a number a reader can reach', () => {
    const content = buildFixtureContent(designOf('gallery-9'));
    expect(ownWords(pageOf('gallery-9').replace('</section>', '<p>Call today for a free quote</p></section>'), content)).toEqual(['Call today for a free quote']);
    // The number of a group is no word while it is out of the reach of assistive technology; brought into reach, it is read.
    expect(ownWords(pageOf('gallery-9'), content)).toEqual([]);
    expect(ownWords(pageOf('gallery-9').replaceAll('s-gallery-9-label" aria-hidden="true"', 's-gallery-9-label"'), content)).toEqual(['01']);
    // The interface text of a menu is allowed, and a wording of a business is not.
    const header = buildFixtureContent(designOf('header-5'));
    expect(ownWords(pageOf('header-5'), header)).toEqual([]);
    expect(ownWords(pageOf('header-5').replace('<span class="s-header-5-word">Menu</span>', '<span class="s-header-5-word">Call us today</span>'), header)).toEqual(['Call us today']);
  });

  it('name the behaviours they use, and use the ones they name', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => behaviourFaults(key, pageOf(key, size), size)));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the five galleries that are no slideshow name no behaviour at all, and nothing they write is a mark of one.
    expect(BATCH.filter((key) => metaOf(key).behaviours.length === 0)).toEqual(['gallery-5', 'gallery-6', 'gallery-8', 'gallery-9', 'gallery-10']);
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('carousel'))).toEqual(['gallery-7']);
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('nav')).length).toBe(6);
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('action-bar')).length).toBe(6);
    // None of them reveals, and none writes a mark of the reveal.
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('reveal') || /data-reveal/.test(pageOf(key)))).toEqual([]);
  });

  it('the reading of behaviours reports a mark missing where the behaviour is named, and a mark written where none is', () => {
    // The bar of a phone is named by hero-5, and its mark is on the box of the buttons: taken off, it is reported.
    const hero = pageOf('hero-5');
    expect(behaviourFaults('hero-5', hero, 'default')).toEqual([]);
    expect(behaviourFaults('hero-5', hero.replace(' data-action-watch="button"', ''), 'default')).toEqual(['hero-5, default wording: names the action-bar and writes no data-action-watch']);
    // The carousel is named by gallery-7: its root taken off, it is reported.
    const gallery = pageOf('gallery-7');
    expect(behaviourFaults('gallery-7', gallery, 'default')).toEqual([]);
    expect(behaviourFaults('gallery-7', gallery.replace(/ data-carousel(=""|(?=[\s>]))/, ''), 'default')).toEqual(['gallery-7, default wording: names the carousel and writes no data-carousel']);
    // A mark of the carousel planted on a page that names none.
    expect(behaviourFaults('gallery-5', pageOf('gallery-5').replace('<ul class="s-gallery-5-strip"', '<ul data-carousel="" class="s-gallery-5-strip"'), 'default')).toEqual(['gallery-5, default wording: writes data-carousel and names no carousel']);
    // The mark of the reveal planted on a hero: a script would hide what it marks, and no reveal would show it.
    expect(behaviourFaults('hero-5', hero.replace('<div class="s-hero-5-text">', '<div class="s-hero-5-text" data-reveal="">'), 'default')).toEqual(['hero-5, default wording: writes data-reveal and names no reveal']);
  });

  it('no rule with columns reaches the root of a section', () => {
    const wrong = BATCH.flatMap((key) => columnFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: nine layouts set columns somewhere.
    const withColumns = BATCH.filter((key) => /grid-template-columns/.test(cssOf(key)));
    expect(withColumns.length).toBeGreaterThan(8);
    // The fault of process-9 before it was fixed, on a layout of this batch: its columns written on the class the root carries too.
    const fixed = cssOf('hero-10').replace('.s-hero-10-grid { grid-template-columns', '.s-hero-10 { grid-template-columns');
    expect(fixed).not.toBe(cssOf('hero-10'));
    expect(columnFaults('hero-10', fixed)).toHaveLength(SIZES.length);
    expect(columnFaults('hero-10', fixed)[0]).toBe('hero-10, default wording: ".s-hero-10" sets columns and reaches the root of the page');
  });

  it('fill one thing at most with the highlight colour', () => {
    const fills = BATCH.map((key) => [key, highlightFills(cssOf(key))] as const);
    // The header that has an announcement bar and the hero that has an offer block use it once; no other layout uses it.
    expect(fills.filter(([, selectors]) => selectors.length > 0)).toEqual([
      ['header-10', ['.s-header-10-announcement']],
      ['hero-10', ['.s-hero-10-block']],
    ]);
    for (const [, selectors] of fills) expect(selectors.length).toBeLessThanOrEqual(1);
    // The reading says a use planted in memory, and a second one.
    expect(highlightFills(`${cssOf('hero-5')}\n.s-hero-5-title { background: var(--highlight); }`)).toEqual(['.s-hero-5-title']);
    expect(highlightFills(`${cssOf('header-10')}\n.s-header-10-brand { background-color: var(--highlight); }`)).toEqual(['.s-header-10-announcement', '.s-header-10-brand']);
    // The colour verified on the highlight is not the highlight itself.
    expect(highlightFills('.s-known-bad { background: var(--on-highlight); }')).toEqual([]);
  });

  it('write the colours of the dark bands over a dark fill only, and each of the four that ask for the dark band asks for it', () => {
    const wrong = BATCH.flatMap((key) => darkFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the two galleries on the dark band write the colours of their "Show more" box under the band.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0).map((key) => `${key}: ${darkRolesIn(key)}`)).toEqual(['gallery-5: 3', 'gallery-7: 3']);
    // The two heroes on the dark band write none of their own: the words stand on a card or a bar of a light band.
    expect(darkRolesIn('hero-6')).toBe(0);
    expect(darkRolesIn('hero-7')).toBe(0);
    for (const key of DARK) expect(metaOf(key).band, key).toBe('dark');
    // No layout of the batch fills a class of its own with the dark colour.
    for (const key of BATCH) expect([...darkClasses(cssOf(key))], key).toEqual([]);
  });

  it('the reading of dark colours reports the band taken off a rule', () => {
    // The "Show more" box of gallery-5, with the band taken out of its selector: it stands on nothing dark with every wording.
    const strip = cssOf('gallery-5').replace('.ui-band-dark .s-gallery-5-toggle', '.s-gallery-5-toggle');
    expect(strip).not.toBe(cssOf('gallery-5'));
    const withoutBand = darkFaults('gallery-5', strip);
    // The box stands on the page with the two wordings that hold more photos than the strip shows.
    expect(withoutBand).toHaveLength(2 * 2);
    expect(withoutBand[0]).toBe('gallery-5, long wording: ".s-gallery-5-toggle" sets color to --on-dark, a colour of the dark bands, and summary.s-gallery-5-toggle stands on nothing dark');
  });

  it('draw no pseudo-element that is positioned and filled', () => {
    for (const key of BATCH) expect(filledPseudos(cssOf(key)), key).toEqual([]);
    // The reading says one.
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; inset: 0; background: var(--tint); }')).toEqual(['.s-known-bad::after']);
    expect(filledPseudos('.s-known-bad::after { content: ""; position: absolute; border-inline-start: 0.75rem solid var(--tint); }')).toEqual([]);
    // The rule of a group of gallery-9 is drawn by a pseudo-element that stands in the flow: it is not one.
    expect(filledPseudos(cssOf('gallery-9'))).toEqual([]);
    expect(cssOf('gallery-9')).toContain('.s-gallery-9-label::after');
  });

  it('a "few" gallery shows at most 6 photos and puts the rest behind a native expand/collapse element, and a "many" gallery shows every photo', () => {
    const wrong: string[] = [];
    const galleries = BATCH.filter((key) => metaOf(key).type === 'gallery');
    for (const key of galleries) {
      const html = pageOf(key, 'many');
      // So that this does not pass on a wording that has no more than the layout shows: 24 photos, the most a gallery holds.
      const total = (buildFixtureContent(designOf(key), 'many').sections.gallery as { photos: unknown[] }).photos.length;
      expect(shownItems(html, '<img').open + shownItems(html, '<img').more, key).toBe(total);
      if (metaOf(key).density === 'few') wrong.push(...fewFaults(key, html, '<img'));
      else wrong.push(...manyFaults(key, html, '<img', total));
    }
    expect(wrong).toEqual([]);
    // The four "few" galleries and the two "many" galleries were read.
    expect(galleries.filter((key) => metaOf(key).density === 'few')).toHaveLength(4);
    expect(galleries.filter((key) => metaOf(key).density === 'many')).toHaveLength(2);
  });

  it('the reading of "few" and "many" reports a gallery that shows everything, one that shows too much, and one whose box is empty', () => {
    // Known-bad: the carousel of batch C read as "many" keeps 18 of its photos behind its box.
    expect(manyFaults('gallery-3', pageOf('gallery-3', 'many'), '<img', 24)).toEqual([
      'gallery-3: 6 of 24 items are on the page, and a "many" layout shows every item',
      'gallery-3: a "many" layout puts nothing behind "Show more"',
    ]);
    // Known-bad: the thumbnails read as "few" show everything and have no box.
    expect(fewFaults('gallery-10', pageOf('gallery-10', 'many'), '<img')).toEqual(['gallery-10: 24 items stand open, and a "few" layout shows at most 6', 'gallery-10: no box stands behind "Show more", and the wording holds 24 items']);
    // Known-bad: seven photos open and a box that holds nothing, written for the reading.
    expect(fewFaults('gallery-8', '<img'.repeat(7) + '<details><summary>Show more</summary></details>', '<img')).toEqual([
      'gallery-8: 7 items stand open, and a "few" layout shows at most 6',
      'gallery-8: its "Show more" box holds no item',
    ]);
    // The pages as they are: nothing is wrong.
    expect(fewFaults('gallery-6', pageOf('gallery-6', 'many'), '<img')).toEqual([]);
    expect(manyFaults('gallery-9', pageOf('gallery-9', 'many'), '<img', 24)).toEqual([]);
  });

  it('every header lists each section of its bar in a native expand/collapse element that a phone opens with no script', () => {
    const wrong = [5, 6, 7, 8, 9, 10].flatMap((layout) => menuFaults(`header-${layout}`, headerPage(layout)));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: the bar of header-5 lists the three sections that have a navigation label, in its two lists, and its menu lists them and the button.
    const fifth = headerPage(5);
    expect(listsIn(fifth.slice(0, fifth.indexOf('<details')))).toEqual([['#offers', '#faq'], ['#ask']]);
    expect(menuOf(fifth)).toEqual(['#offers', '#faq', '#ask', '#ask']);
    // The tab bar of header-7 holds the three sections too, and its menu holds them.
    const seventh = headerPage(7);
    expect(listsIn(seventh.slice(0, seventh.indexOf('<details')))).toEqual([['#offers', '#faq', '#ask']]);
    expect(listsIn(seventh.slice(seventh.indexOf('</details>')))).toEqual([['#offers', '#faq', '#ask']]);
    expect(menuOf(seventh)).toEqual(['#offers', '#faq', '#ask', '#ask']);
    // The two headers whose bar lists no section list them in the menu alone, with the button.
    for (const layout of [6, 10]) {
      const page = headerPage(layout);
      expect(listsIn(page.slice(0, page.indexOf('<details')))).toEqual([]);
      expect(menuOf(page)).toEqual(['#offers', '#faq', '#ask', '#ask']);
    }
    // Known-bad: the reference header opens its menu with a button that needs the script.
    expect(menuFaults('header-1', headerPage(1))).toEqual(['header-1: its menu is not a native expand/collapse element, so a phone with no script has no way to the sections']);
    // Known-bad: a link of the menu missing, taken out in memory from the menu of header-7. Both its lists outside the menu name it, so it is said twice.
    const faq = '<li><a href="#faq">FAQ</a></li>';
    const inTheMenu = seventh.indexOf(faq, seventh.indexOf('<details'));
    expect(inTheMenu).toBeGreaterThan(seventh.indexOf('<details'));
    expect(menuFaults('header-7', seventh.slice(0, inTheMenu) + seventh.slice(inTheMenu + faq.length))).toEqual(['header-7: its menu has no link to #faq, which its bar lists', 'header-7: its menu has no link to #faq, which its bar lists']);
    // Known-bad: a menu with nothing in it. This header's bar lists no section, so the reading says that nothing was read.
    expect(menuFaults('header-6', headerPage(6).replace(/<div class="s-header-6-panel">[\s\S]*?<\/div>/, '<div class="s-header-6-panel"></div>'))).toEqual(['header-6: nothing was read: its menu holds 0 links']);
  });

  it('no header takes a phone number or a social link it draws out of the page', () => {
    expect(BATCH.flatMap((key) => (metaOf(key).type === 'header' ? hiddenContact(key, cssOf(key)) : []))).toEqual([]);
    // So that this does not pass by reading nothing: header-8 draws the phone number and the social links, and its stylesheet takes boxes out of the page on a phone (the list of the row, and the button of the row), none of them those.
    const page = headerPage(8);
    expect(page).toContain('s-header-8-info');
    expect(page).toContain('s-header-8-social');
    expect(hidingSelectors(cssOf('header-8')).length).toBeGreaterThan(0);
    expect(hiddenContact('header-8', cssOf('header-8'))).toEqual([]);
    // Known-bad: a rule that takes the social links from a phone, planted in memory. Nothing brings them back.
    expect(hiddenContact('header-8', `${cssOf('header-8')}\n@media (max-width: 879px) { .s-header-8-social { display: none; } }`)).toEqual(['header-8: ".s-header-8-social" takes a box of the ways to make contact out of the page']);
    expect(hiddenContact('header-6', '@media (max-width: 879px) { .s-header-6-call { display: none; } }')).toEqual(['header-6: ".s-header-6-call" takes a box of the ways to make contact out of the page']);
  });

  it('the announcement bar of header-10 is the highlight colour, and its bar holds the name and the control of the menu alone', () => {
    expect(ruleFor(cssOf('header-10'), 's-header-10-announcement')).toMatchObject({ background: 'var(--highlight)', color: 'var(--on-highlight)' });
    const page = headerPage(10);
    // The bar lists no section: the menu does, with the button under the links.
    expect(listsIn(page.slice(0, page.indexOf('<details')))).toEqual([]);
    expect(opened(page, 'details')).toBe(1);
    // The reference header-1 announces in the action colour: the reading is of header-10 alone.
    expect(ruleFor(cssOf('header-1'), 's-header-1-announcement')).toMatchObject({ background: 'var(--action)' });
  });

  it('the links of header-5 are split to the left and the right of its brand, and the tab bar of header-7 holds four sections at most', () => {
    // A design whose header lists nine sections in its navigation.
    const nine: Design = { ...WITH_SECTIONS(5), sections: [...WITH_SECTIONS(5).sections, ...(['process', 'features', 'gallery', 'pricing', 'reviews', 'location'] as const).map((type) => ({ id: type, type, layout: 1 }))] };
    // Five of the nine stand before the brand and four after it, and the menu lists all nine.
    const fifth = headerPage(5, nine);
    const lists = listsIn(fifth.slice(0, fifth.indexOf('<details')));
    expect(lists.map((list) => list.length)).toEqual([5, 4]);
    expect(lists.flat()).toEqual(menuOf(fifth).slice(0, 9));
    // The tab bar of header-7, which comes after the menu, shows the first four; its menu lists all nine.
    const seventh = headerPage(7, { ...nine, sections: nine.sections.map((one) => (one.type === 'header' ? { ...one, layout: 7 } : one)) });
    const tabs = listsIn(seventh.slice(seventh.indexOf('</details>'))).filter((list) => list.length > 0);
    expect(tabs).toEqual([['#offers', '#faq', '#ask', '#process']]);
    // The menu lists the nine sections and the button to the contact section.
    expect(menuOf(seventh).filter((place) => place.startsWith('#')).length).toBe(10);
    // With fewer sections than four the tab bar holds them all, and with none it is left out.
    expect(listsIn(headerPage(7).slice(headerPage(7).indexOf('</details>'))).filter((list) => list.length > 0)).toEqual([['#offers', '#faq', '#ask']]);
    expect(headerPage(7, { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'header', type: 'header', layout: 7 }] })).not.toContain('s-header-7-tabs');
  });

  it('hero-6 holds every word on its solid card, over a photo that comes before it and takes no pointer', () => {
    const css = cssOf('hero-6');
    for (const size of SIZES) {
      const page = pageOf('hero-6', size);
      const words = read(page).elements.filter((element) => element.text.trim() !== '');
      expect(words.length, `${size} wording`).toBeGreaterThan(0);
      expect(words.filter((element) => !within(element, 's-hero-6-card')).map(nameOf), `${size} wording`).toEqual([]);
      expect(page.indexOf('s-hero-6-photo'), `${size} wording: the photo comes before the card`).toBeLessThan(page.indexOf('ui-card s-hero-6-card'));
    }
    // The card is the shared part, whose fill is the fill of a card.
    expect(pageOf('hero-6')).toContain('class="ui-card s-hero-6-card"');
    // The photo and the veil take no pointer, so the reading of the audit passes through them to the card.
    expect(ruleFor(css, 's-hero-6-photo')).toMatchObject({ position: 'absolute', 'pointer-events': 'none' });
    expect(ruleFor(css, 's-hero-6-veil')).toMatchObject({ position: 'absolute', 'pointer-events': 'none' });
    // The reading says a word written outside the card, which stands on the photograph where no check can read it, and the pointer given back to the photo.
    const outside = pageOf('hero-6').replace('<div class="s-hero-6-stage">', '<div class="s-hero-6-stage"><p>Over the photo</p>');
    expect(read(outside).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-hero-6-card')).map(nameOf)).toEqual(['p']);
    expect(ruleFor(css.replace('pointer-events: none; }', '}'), 's-hero-6-photo')['pointer-events']).toBeUndefined();
  });

  it('hero-7 holds every word on its still bar, under a photograph that it never stands on', () => {
    const css = cssOf('hero-7');
    for (const size of SIZES) {
      const page = pageOf('hero-7', size);
      const words = read(page).elements.filter((element) => element.text.trim() !== '');
      expect(words.length, `${size} wording`).toBeGreaterThan(0);
      expect(words.filter((element) => !within(element, 's-hero-7-bar')).map(nameOf), `${size} wording`).toEqual([]);
      // The bar comes after the photos, so no photo is behind it.
      expect(page.indexOf('s-hero-7-stage')).toBeLessThan(page.indexOf('s-hero-7-bar'));
    }
    expect(ruleFor(css, 's-hero-7-bar')).toMatchObject({ background: 'var(--surface)' });
    // The reading says a word written on the stage, which stands on the photograph where no check can read it.
    expect(read(pageOf('hero-7').replace('<div class="s-hero-7-stage">', '<div class="s-hero-7-stage"><p>Over the photo</p>')).elements.filter((element) => element.text.trim() !== '' && !within(element, 's-hero-7-bar')).map(nameOf)).toEqual(['p']);
    // The words of the bar take the colours of a light band although the section asks for the dark band: the headline, the label and the second button each by a rule of their own.
    expect(css).toContain('.s-hero-7-bar .s-hero-7-title { color: var(--ink); }');
    expect(css).toContain('.s-hero-7-bar .ui-eyebrow { color: var(--eyebrow-color); }');
    expect(css).toContain('.s-hero-7-bar .ui-btn-secondary { color: var(--ink); border-color: var(--input-border); }');
  });

  it('hero-7 draws one photograph, because a hero carries one: two layers of it that cross-fade, the second out of the reach of assistive technology', () => {
    for (const size of SIZES as readonly Size[]) {
      const page = pageOf('hero-7', size);
      expect(opened(page, 'img'), `${size} wording`).toBe(2);
      const layers = read(page).elements.filter((element) => element.classes.includes('s-hero-7-layer'));
      expect(layers.length).toBe(2);
      expect(layers[0]!.hidden, `${size} wording: the first layer says what the photo shows`).toBe(false);
      expect(layers[1]!.hidden, `${size} wording: the second layer is kept from assistive technology`).toBe(true);
      // The two layers show the same file.
      const sources = [...page.matchAll(/ src="([^"]*)"/g)].map((found) => found[1]!);
      expect(new Set(sources).size, `${size} wording`).toBe(1);
    }
    // The cross-fade is an animation of the layout's own, on the second layer alone, and nothing moves for a visitor who asks for less motion.
    const css = cssOf('hero-7');
    expect(css).toContain('@keyframes s-hero-7-fade');
    expect(ruleFor(css, 's-hero-7-closer')).toMatchObject({ opacity: '0' });
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.s-hero-7-closer \{ animation: s-hero-7-fade/);
    // The reading says the second layer brought into the reach of assistive technology.
    expect(read(pageOf('hero-7').replaceAll('s-hero-7-closer" aria-hidden="true"', 's-hero-7-closer"')).elements.filter((element) => element.classes.includes('s-hero-7-layer') && element.hidden).length).toBe(0);
  });

  /** The things of hero-9 in the order the page holds them, by the class that opens each: the headline, the sentence, the buttons, the photograph, the figures. */
  const heroOrder = (html: string): string[] =>
    ['s-hero-9-title"', 's-hero-9-lede"', 's-hero-9-actions"', 's-hero-9-figure"', 's-hero-9-facts"']
      .map((mark) => ({ mark, at: html.indexOf(mark) }))
      .filter((one) => one.at !== -1)
      .sort((one, other) => one.at - other.at)
      .map((one) => one.mark);
  /**
   * What is wrong with the order of hero-9 (issue #361): the headline, the sentence and the buttons stand before the photograph, so that on a phone
   * the headline and the first button are read above it, and the figures, where the wording holds any, stand last. What the wording leaves out is
   * not looked for.
   */
  const orderFaults = (html: string): string[] => {
    const order = heroOrder(html);
    const wanted = ['s-hero-9-title"', 's-hero-9-lede"', 's-hero-9-actions"', 's-hero-9-figure"', 's-hero-9-facts"'].filter((mark) => order.includes(mark));
    return order.join(' ') === wanted.join(' ') ? [] : [`the page holds ${order.join(', ')}, where it holds the headline, the sentence, the buttons, the photograph and the figures in that order`];
  };
  /** The rows of the figures of hero-9: whether the figure and its label stand in each. */
  const figuresOf = (html: string): { value: boolean; label: boolean }[] =>
    [...html.matchAll(/<li class="s-hero-9-fact">([\s\S]*?)<\/li>/g)].map((found) => ({ value: /<span class="ui-figure-value">[^<]+<\/span>/.test(found[1]!), label: /<span class="ui-figure-label"[^>]*>[^<]+<\/span>/.test(found[1]!) }));
  /** What is wrong with the figures of hero-9: not one row a figure; a row without its figure, or without its label. */
  const figureFaults = (html: string, facts: number): string[] => {
    const rows = figuresOf(html);
    const wrong: string[] = [];
    if (rows.length !== facts) wrong.push(`${rows.length} rows of figures are drawn, where the wording holds ${facts} figures`);
    rows.forEach((row, at) => {
      if (!row.value) wrong.push(`row ${at + 1} of the figures stands without its figure`);
      if (!row.label) wrong.push(`row ${at + 1} of the figures stands without its label`);
    });
    return wrong;
  };

  it('hero-9 holds the headline, the sentence and the buttons before the photograph, and the figures in ruled rows after them; its first button is filled and its second quiet, and it writes no name', () => {
    for (const size of SIZES) {
      const hero = buildFixtureContent(designOf('hero-9'), size).sections.hero as { facts?: unknown[] };
      expect(orderFaults(pageOf('hero-9', size)), `hero-9, ${size} wording`).toEqual([]);
      expect(figureFaults(pageOf('hero-9', size), (hero.facts ?? []).length), `hero-9, ${size} wording`).toEqual([]);
    }
    // So that this does not pass by reading nothing: the default wording holds three figures, and the least holds none.
    expect((buildFixtureContent(designOf('hero-9')).sections.hero as { facts: unknown[] }).facts.length).toBe(3);
    expect(((buildFixtureContent(designOf('hero-9'), 'min').sections.hero as { facts?: unknown[] }).facts ?? []).length).toBe(0);
    const page = pageOf('hero-9');
    // One filled button and one quiet one, no arrow of the layout, and no name of the business: the header carries it, and the page is the same under another name.
    expect([...page.matchAll(/<a class="ui-btn ui-btn-(\w+)" href/g)].map((found) => found[1])).toEqual(['primary', 'secondary']);
    expect(opened(page, 'svg')).toBe(0);
    expect(page).not.toContain(escaped(buildFixtureContent(designOf('hero-9')).site.businessName));
    expect(pageWith('hero-9', 'default', (_section, content) => {
      content.site.businessName = 'Another business';
    })).toBe(page);
    // Known-bad: the photograph set before the sentence, as a hero that opens with it.
    const photoAt = page.indexOf('<div class="s-hero-9-figure">');
    const photo = page.slice(photoAt, page.indexOf('</div>', photoAt) + '</div>'.length);
    const opening = page.slice(0, photoAt) + page.slice(photoAt + photo.length);
    expect(orderFaults(opening.replace('<div class="s-hero-9-text">', `${photo}<div class="s-hero-9-text">`))).toHaveLength(1);
    expect(orderFaults(opening.replace('<div class="s-hero-9-text">', `${photo}<div class="s-hero-9-text">`))[0]).toMatch(/s-hero-9-figure", s-hero-9-lede"/);
    // Known-bad: the figures set above the photograph.
    const factsAt = page.indexOf('<ul class="s-hero-9-facts">');
    const facts = page.slice(factsAt, page.indexOf('</ul>', factsAt) + '</ul>'.length);
    const without = page.slice(0, factsAt) + page.slice(factsAt + facts.length);
    expect(orderFaults(without.replace('<div class="s-hero-9-figure">', `${facts}<div class="s-hero-9-figure">`))).toHaveLength(1);
    // Known-bad: a figure taken out of its row, and a row taken off the page.
    expect(figureFaults(page.replace(/<span class="ui-figure-value">[^<]+<\/span>/, '<span class="ui-figure-value"></span>'), 3)).toEqual(['row 1 of the figures stands without its figure']);
    expect(figureFaults(page.replace(/<span class="ui-figure-label"[^>]*>[^<]+<\/span>/, '<span class="ui-figure-label"></span>'), 3)).toEqual(['row 1 of the figures stands without its label']);
    expect(figureFaults(without, 3)).toEqual(['0 rows of figures are drawn, where the wording holds 3 figures']);
  });

  it('hero-10 puts the first figure on its block in the highlight colour, and the other figures beside or under it', () => {
    const page = pageOf('hero-10');
    const block = page.slice(page.indexOf('s-hero-10-block'), page.indexOf('s-hero-10-aside'));
    // The block holds the first figure, the headline and the two buttons; the aside holds the sentence and the two other figures.
    expect(block).toContain('ui-figure-value">Test 0<');
    expect(block).toContain('<h1');
    expect(opened(block, 'a')).toBe(2);
    expect(block).not.toContain('Test 1');
    const aside = page.slice(page.indexOf('s-hero-10-aside'));
    expect(aside).toContain('ui-figure-value">Test 1<');
    expect(aside).toContain('ui-figure-value">Test 2<');
    // With no figure the block holds the headline first.
    const least = pageOf('hero-10', 'min');
    expect(least.slice(least.indexOf('s-hero-10-block'), least.indexOf('s-hero-10-aside'))).not.toContain('ui-figure');
    // Every word in the block takes the colour verified on the highlight.
    const css = cssOf('hero-10');
    expect(ruleFor(css, 's-hero-10-title')).toMatchObject({ color: 'var(--on-highlight)' });
    expect(ruleFor(css, 's-hero-10-block')).toMatchObject({ background: 'var(--highlight)', color: 'var(--on-highlight)' });
  });

  it('gallery-8 captions each card with what its photo shows, and gallery-9 groups the photos six by six', () => {
    for (const size of SIZES as readonly Size[]) {
      const photos = (buildFixtureContent(designOf('gallery-8'), size).sections.gallery as { photos: PhotoRef[] }).photos;
      const captions = read(pageOf('gallery-8', size)).elements.filter((element) => element.classes.includes('s-gallery-8-caption'));
      // A caption for every photo, with the words of its description, out of the reach of assistive technology because the image says them.
      expect(captions.length, `gallery-8, ${size} wording`).toBe(photos.length);
      expect(captions.every((element) => element.hidden), `gallery-8, ${size} wording`).toBe(true);
      for (const photo of photos) expect(captions.map((element) => element.text), `gallery-8, ${size} wording`).toContain(escaped(photo.alt));
      // The groups of gallery-9: six photos each, under a heading that is the number of the group alone.
      const all = (buildFixtureContent(designOf('gallery-9'), size).sections.gallery as { photos: PhotoRef[] }).photos.length;
      const groups = pageOf('gallery-9', size).split('class="s-gallery-9-group"').slice(1);
      expect(groups.length, `gallery-9, ${size} wording`).toBe(Math.ceil(all / 6));
      expect(groups.map((group) => opened(group, 'img')), `gallery-9, ${size} wording`).toEqual(Array.from({ length: Math.ceil(all / 6) }, (_, at) => Math.min(6, all - at * 6)));
    }
    expect(pageOf('gallery-9', 'many').match(/s-gallery-9-label" aria-hidden="true">[^<]+/g)).toEqual(['s-gallery-9-label" aria-hidden="true">01', 's-gallery-9-label" aria-hidden="true">02', 's-gallery-9-label" aria-hidden="true">03', 's-gallery-9-label" aria-hidden="true">04']);
    // The cards are turned by turns: a rule for the odd ones and one for the even ones.
    const css = cssOf('gallery-8');
    expect(css).toContain('.s-gallery-8-cards > li:nth-child(odd) { rotate: -2deg; }');
    expect(css).toContain('.s-gallery-8-cards > li:nth-child(even) { rotate: 1.5deg; }');
  });

  it('a photo that comes at two shapes is cropped on its image, never on the box around it', () => {
    const heroes = Object.keys(WRAPPER) as (keyof typeof WRAPPER)[];
    expect(heroes.flatMap((key) => wrapperCropFaults(key))).toEqual([]);
    // So that this does not pass by reading nothing: each of the four writes its crop on the image, inside a picture of its own.
    for (const key of heroes) {
      expect(cssOf(key), key).toMatch(new RegExp(`\\.${WRAPPER[key]} img \\{[^}]*(?:aspect-ratio|object-fit)`));
      expect(opened(pageOf(key), 'picture'), key).toBeGreaterThanOrEqual(1);
    }
    // Known-bad: the crop of hero-5 as it was first written, on the box. The sweep found the page 73px past the edge at 320px.
    expect(wrapperCropFaults('hero-5', '.s-hero-5-photo { display: block; aspect-ratio: 4 / 3; object-fit: cover; }')).toEqual([
      'hero-5: ".s-hero-5-photo" sets aspect-ratio on the box around the photo, which crops nothing: the image inside it is what crops',
      'hero-5: ".s-hero-5-photo" sets object-fit on the box around the photo, which crops nothing: the image inside it is what crops',
    ]);
    // A rule on the image is not one, and neither is a state of the box that crops nothing.
    expect(wrapperCropFaults('hero-5', '.s-hero-5-photo img { aspect-ratio: 4 / 3; } .s-hero-5-photo:hover { color: var(--ink); }')).toEqual([]);
  });

  it('the name of header-8 is a link to the first section of the page, so that a page of it which shows links always has a way inside the page', () => {
    // With sections under the header it goes to the first of them.
    expect(homeOf(headerPage(8))).toBe('#hero');
    // Alone on a page it goes to the header itself: still inside the page.
    const alone = headerPage(8, { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'header', type: 'header', layout: 8 }] });
    expect(homeOf(alone)).toBe('#header');
    // So that this does not pass by reading nothing: that page shows links that leave the page, the social networks of the site, and the name's is the only one inside the page.
    const links = [...alone.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((found) => found[1]!);
    expect(links.filter((place) => !place.startsWith('#')).length).toBeGreaterThan(0);
    expect(links.filter((place) => place.startsWith('#'))).toEqual(['#header']);
    // Known-bad: the name written without its link, as the layout first had it.
    expect(homeOf(headerPage(8).replace(/<a class="s-header-8-home" href="[^"]*">/, '').replace('</a>', ''))).toBeUndefined();
    // The row of header-8 in Appendix L says so, by the decision of the project manager for issue #204: the reading holds the plan and the layout together.
    expect(saysOf(PLAN, 'header', 8)).toContain('The name, or the logo, is a link to the first section of the page under the header');
    // The reading says a row that does not: no other row of the table carries the sentence.
    expect([1, 2, 3, 4, 5, 6, 7, 9, 10].filter((number) => saysOf(PLAN, 'header', number)?.includes('is a link to the first section of the page'))).toEqual([]);
  });

  it('gallery-5 is a strip that scrolls by itself from edge to edge, and gallery-7 is one photo at a time', () => {
    const strip = ruleFor(cssOf('gallery-5'), 's-gallery-5-strip');
    expect(strip).toMatchObject({ 'overflow-x': 'auto', 'scroll-snap-type': 'x mandatory' });
    // No gap between the photos of the strip: flush.
    expect(strip.gap).toBeUndefined();
    // The strip is a direct child of the section, outside any container: it runs from edge to edge.
    const elements = read(pageOf('gallery-5')).elements;
    expect(elements.find((element) => element.classes.includes('s-gallery-5-strip'))!.parent).toBe(elements[0]);
    // The slideshow shows one photo at a time, and its arrows stand on opaque buttons.
    expect(ruleFor(cssOf('gallery-7'), 's-gallery-7-track')).toMatchObject({ 'grid-auto-columns': '100%', 'scroll-snap-type': 'x mandatory', 'overflow-x': 'auto' });
    expect(ruleFor(cssOf('gallery-7'), 's-gallery-7-arrow')).toMatchObject({ background: 'var(--surface)' });
    // The cross-fade is written where a browser can tie an animation to the scroll, and for no visitor who asks for less motion.
    expect(cssOf('gallery-7')).toMatch(/@supports \(animation-timeline: view\(\)\) \{\s*@media \(prefers-reduced-motion: no-preference\)/);
    // The reading says a gap in the strip, planted in memory.
    expect(ruleFor(`${cssOf('gallery-5')}\n.s-gallery-5-strip { gap: 1rem; }`, 's-gallery-5-strip').gap).toBe('1rem');
  });
});
