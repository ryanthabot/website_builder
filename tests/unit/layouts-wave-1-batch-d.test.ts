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
 * The seventeen layouts of Task 2.2, wave 1, batch D (issue #191), held to what the contract test of Task 1.9 does not
 * read. The contract test runs on every layout and was not changed for them, as the issue asks; this file reads:
 *
 * - **Their rows of Appendix L.** The name, the band and, where the table of the type has the column, the density of
 *   each layout are those of its row, read from plan.md through the reader of the tests.
 * - **What each one draws.** A layout draws what its row names and leaves the rest out. The table below says, by the
 *   path of the rule, what is on the page and what is not, and every rule of the section is on one side or the other.
 *   A switch is drawn when what it turns on is on the page with the switch on and off it with the switch off.
 * - **That no two layouts of one type share their skeleton.** The skeleton is the tree of the tags of a page and of
 *   the classes of the shared parts on them. The reference layouts of a type are read with the batch.
 * - **That a layout writes no wording of a business.** Every word on a page, with the four wordings, is the content
 *   or is one of the four words the layouts of the batch write as their interface: "Get directions", "Hours", "Days"
 *   and "Address". The copyright sign, the year and the number of a group of questions are not words.
 * - **That a layout names the behaviours it uses.** A page hides what carries `data-reveal` until a script shows it,
 *   so a layout that marks an element declares the reveal, and one that declares it marks something.
 * - **That the root of a section is never labelled by an element that is not there.** Eight layouts of the batch have
 *   a heading a client may leave blank; with a blank one the root carries no label.
 * - **That the colours of the dark bands are written over a dark fill only.** A text in `--on-dark`, `--on-dark-soft`
 *   or `--action-light` is held by the verifier on the dark bands, so a rule that sets one is written under
 *   `.ui-band-dark`, or sets the dark fill of its own element, or reaches only what stands on the plate of cta-4,
 *   which is filled `--dark`.
 * - **What the layouts were fixed for after their sheets were looked at.** cta-4 holds every word on its plate, over
 *   a photo that is positioned behind; location-1 links its button to the directions the client gave, or to a search
 *   for the address; the address is drawn as it was typed, with no comma after a town that stands alone; location-3
 *   draws the towns of its section as chips, and the areas of the site when it names none; faq-4 groups the questions
 *   three at a time behind a number alone; faq-3 leaves every answer open.
 *
 * Each reading says every fault it is given, so that a failure names all of them, and each is given a fault it must
 * report. A fault is put into a value in memory, never into a file.
 */

const BATCH = [
  'location-1', 'location-2', 'location-3', 'location-4',
  'cta-1', 'cta-2', 'cta-3', 'cta-4',
  'trust-1', 'trust-2', 'trust-3', 'trust-4',
  'footer-2', 'footer-3', 'footer-4',
  'faq-3', 'faq-4',
] as const;
type Key = (typeof BATCH)[number];
const SIZES = ['default', 'long', 'min', 'many'] as const;
type Size = (typeof SIZES)[number];
/** The reference layouts of the types of the batch, read with it where layouts of one type are held to each other. */
const REFERENCE = ['footer-1', 'faq-1', 'faq-2'] as const;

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
const metaOf = (key: string): LayoutMeta => LAYOUTS.get(key)!.meta;
/** The layout with another wording: `set` changes the content of its section, as "items.2.icon", or of the site. */
const pageWith = (key: string, size: Size, set: (section: Record<string, unknown>, content: Content) => void): string => {
  const content = buildFixtureContent(designOf(key), size);
  set(content.sections[metaOf(key).type] as Record<string, unknown>, content);
  return pageOf(key, size, content);
};
const ruleOf = (type: SectionType, path: string): FieldRule => {
  const rule = SECTION_RULES[type].fields.find((one) => one.path === path);
  if (!rule) throw new Error(`"${path}" is no rule of the ${type} section.`);
  return rule;
};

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
  // The heading of a type under Appendix L is "### `location`" and nothing after it.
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

/** What no layout of the four draws of the places a location section may hold since issue #217, nor its photograph: read in tests/unit/content-optional-fields.test.ts for location-9 and location-10. */
const NO_PLACES = ['photo', 'places.*.name', 'places.*.address', 'places.*.hours.*.days', 'places.*.hours.*.time', 'places.*.directionsUrl'];

/**
 * By the path of its rule, what each layout draws of its section and what it leaves out. A rule is on one side or the
 * other: the reading refuses an entry that names no side for a rule, so a field added later cannot slip by.
 */
const DRAWS: Record<Key, Entry> = {
  // The address, the way there and the hours: the towns are not named here.
  'location-1': { draws: ['heading', 'showAddress', 'showHours', 'note', 'directionsUrl'], leaves: ['areas.*', ...NO_PLACES] },
  // The address and the hours in a table: no way there, and the towns are not named here.
  'location-2': { draws: ['heading', 'showAddress', 'showHours', 'note'], leaves: ['areas.*', 'directionsUrl', ...NO_PLACES] },
  // The towns of the section as pills: no address, no hours and no way there.
  'location-3': { draws: ['heading', 'areas.*', 'note'], leaves: ['showAddress', 'showHours', 'directionsUrl', ...NO_PLACES] },
  // The address and the hours in two columns: no way there, and the towns are not named here.
  'location-4': { draws: ['heading', 'showAddress', 'showHours', 'note'], leaves: ['areas.*', 'directionsUrl', ...NO_PLACES] },
  // The block holds the heading, the line and the two buttons: the photo of the section is not drawn.
  'cta-1': { draws: ['heading', 'text', 'button', 'secondaryButton'], leaves: ['photo'] },
  'cta-2': { draws: ['heading', 'text', 'button', 'secondaryButton'], leaves: ['photo'] },
  'cta-3': { draws: ['heading', 'text', 'button', 'secondaryButton'], leaves: ['photo'] },
  // The photo is the ground of the band, and everything else stands on the plate over it.
  'cta-4': { draws: ['heading', 'text', 'button', 'secondaryButton', 'photo'], leaves: [] },
  // The figures alone: no badge and no logo.
  'trust-1': { draws: ['heading', 'figures.*.value', 'figures.*.label'], leaves: ['badges.*.icon', 'badges.*.text', 'logos.*'] },
  // The logos alone.
  'trust-2': { draws: ['heading', 'logos.*'], leaves: ['figures.*.value', 'figures.*.label', 'badges.*.icon', 'badges.*.text'] },
  // The badges alone, with the icon the client chose for each.
  'trust-3': { draws: ['heading', 'badges.*.icon', 'badges.*.text'], leaves: ['figures.*.value', 'figures.*.label', 'logos.*'] },
  // The figures and the badges together: no logo.
  'trust-4': { draws: ['heading', 'figures.*.value', 'figures.*.label', 'badges.*.icon', 'badges.*.text'], leaves: ['logos.*'] },
  // Every footer of the batch draws the tagline, the links of the page, the legal links and the name in the copyright
  // line, and none of them a photograph: the strip's is footer-9's alone (issue #303).
  'footer-2': { draws: ['tagline', 'links.*.label', 'links.*.target', 'copyrightName', 'legalLinks.*.label', 'legalLinks.*.url'], leaves: ['photo'] },
  'footer-3': { draws: ['tagline', 'links.*.label', 'links.*.target', 'copyrightName', 'legalLinks.*.label', 'legalLinks.*.url'], leaves: ['photo'] },
  'footer-4': { draws: ['tagline', 'links.*.label', 'links.*.target', 'copyrightName', 'legalLinks.*.label', 'legalLinks.*.url'], leaves: ['photo'] },
  'faq-3': { draws: ['heading', 'items.*.question', 'items.*.answer'], leaves: [] },
  'faq-4': { draws: ['heading', 'items.*.question', 'items.*.answer'], leaves: [] },
};

/** A text as the renderer writes it on the page. */
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);

/** The rules read by a word of the text anywhere on the page, because the layout sets other words beside it. */
const ANYWHERE = new Set(['copyrightName']);

/** The texts of the site a switch of the location section turns on and off. */
const SITE_TEXTS_OF: Record<string, (content: Content) => string[]> = {
  showAddress: (content) => {
    const address = content.site.address;
    return address ? [address.line1, address.line2, address.city, address.region, address.postalCode].filter((one): one is string => typeof one === 'string' && one.trim() !== '') : [];
  },
  showHours: (content) => (content.site.hours ?? []).flatMap((row) => [row.days, row.time]),
};

/** Whether one value of a rule is on the page. */
function isOn(html: string, rule: FieldRule, value: unknown, path: string): boolean {
  if (rule.type === 'icon') return typeof value === 'string' && value !== '' && html.includes(`#i-${value}`);
  if (rule.type === 'photo') return typeof value === 'object' && value !== null && typeof (value as PhotoRef).photoId === 'string' && html.includes((value as PhotoRef).photoId);
  // A button of a section is drawn as a link with its words on it.
  if (rule.type === 'button') return typeof value === 'object' && value !== null && typeof (value as Button).label === 'string' && html.includes(`>${escaped((value as Button).label)}</a>`);
  // Where a link goes is written in its address.
  if (rule.type === 'url' || rule.type === 'target') return typeof value === 'string' && html.includes(`href="${escaped(value)}"`);
  if (typeof value !== 'string') return false;
  return ANYWHERE.has(path) ? html.includes(escaped(value)) : html.includes(`>${escaped(value)}<`);
}

/** How many of the values a rule reaches are on the page. It stops at a path that is no rule of the section. */
function onThePage(html: string, type: SectionType, content: Content, path: string): { on: number; of: number } {
  const values = expand(content.sections[type] ?? {}, path).map(({ value }) => value);
  return { on: values.filter((value) => isOn(html, ruleOf(type, path), value, path)).length, of: values.length };
}

/** Writes `value` where a path of the rules lands in the content, as "items.2.icon". */
function setAt(root: unknown, where: string, value: unknown): void {
  const keys = where.split('.');
  let at = root as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) at = at[key] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
}

/** How many of the texts a switch turns on are on a page of the layout with the switch set as `on` is. */
function switchOn(key: string, path: string, on: boolean, content: Content): { on: number; of: number } {
  const texts = SITE_TEXTS_OF[path]!(content);
  const html = pageWith(key, 'default', (section) => {
    section[path] = on;
  });
  return { on: texts.filter((text) => html.includes(escaped(text))).length, of: texts.length };
}

/** What is wrong with an entry of the table against the page of its layout. Empty when the page is as the entry says. */
function drawFaults(key: Key, entry: Entry): string[] {
  const type = metaOf(key).type;
  const content = buildFixtureContent(designOf(key), 'default');
  // The icon a client chose is named "truck" here, which no layout of the batch draws by itself: a mark of a layout's
  // own never passes for the client's icon.
  const own = content.sections[type] as Record<string, unknown>;
  for (const rule of SECTION_RULES[type].fields.filter((one) => one.type === 'icon')) {
    for (const { where } of expand(own, rule.path)) setAt(own, where, 'truck');
  }
  // A value of a place (issue #217) is named as no other value is, "placed" and where it is: the fixture gives the
  // days and the hours of a place the same texts as those of the site, and its way there the same address as the
  // section's, which a layout draws from the site or the section while it draws no place at all.
  for (const rule of SECTION_RULES[type].fields.filter((one) => one.path.startsWith('places.'))) {
    for (const { where } of expand(own, rule.path)) setAt(own, where, rule.type === 'url' ? `https://example.com/placed/${where}` : `placed ${where}`);
  }
  const html = pageOf(key, 'default', content);
  const wrong: string[] = [];
  for (const path of entry.draws) {
    const rule = ruleOf(type, path);
    if (rule.type === 'boolean') {
      const withItOn = switchOn(key, path, true, content);
      if (withItOn.on !== withItOn.of || withItOn.of === 0) wrong.push(`${key} does not draw ${path}: ${withItOn.on} of ${withItOn.of} texts are on the page with the switch on`);
      const withItOff = switchOn(key, path, false, content);
      if (withItOff.on !== 0) wrong.push(`${key} does not draw ${path}: ${withItOff.on} texts are still on the page with the switch off`);
      continue;
    }
    const { on, of } = onThePage(html, type, content, path);
    if (on !== of || of === 0) wrong.push(`${key} does not draw ${path}: ${on} of ${of} values are on the page`);
  }
  for (const path of entry.leaves) {
    const rule = ruleOf(type, path);
    if (rule.type === 'boolean') {
      for (const on of [true, false]) {
        const read = switchOn(key, path, on, content);
        if (read.on !== 0) wrong.push(`${key} draws ${path}, which its entry says it leaves out: ${read.on} texts are on the page with the switch ${on ? 'on' : 'off'}`);
      }
      continue;
    }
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
      const element: Element = { tag, classes, parent: open.at(-1), text: '' };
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

/** Whether an element is another one or is inside it. */
function inside(element: Element, other: Element): boolean {
  for (let at: Element | undefined = element; at; at = at.parent) if (at === other) return true;
  return false;
}

/** The tags that take the focus, and so the ring a `:focus-visible` rule draws. */
const FOCUSABLE = new Set(['a', 'button', 'input', 'select', 'summary', 'textarea']);

/**
 * The elements a selector of a layout's stylesheet can reach on a page: those with the classes of its last part that
 * names any. A last part made of pseudo-classes alone reaches what can take the focus inside the parts before it.
 */
function reached(selector: string, elements: Element[]): Element[] {
  const parts = selector.split(/[\s>+~]+/).filter(Boolean);
  const classesOf = (part: string): string[] => [...part.matchAll(/\.([\w-]+)/g)].map((found) => found[1]!);
  const named = classesOf(parts.at(-1) ?? '');
  if (named.length > 0) return elements.filter((element) => named.every((name) => element.classes.includes(name)));
  const scopes = parts.slice(0, -1).map(classesOf).filter((names) => names.length > 0);
  const roots = elements.filter((element) => scopes.some((names) => names.every((name) => element.classes.includes(name))));
  return elements.filter((element) => FOCUSABLE.has(element.tag) && roots.some((root) => inside(element, root)));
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

/** The classes a stylesheet fills with the dark colour, as the plate of cta-4 is: a rule on the class alone that sets its background to `--dark` or `--deeper`. */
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
 * The words of a page that are neither the content nor the interface text of its layout. Each string of the content
 * and each word of the interface is taken out of a text, and what is left must be nothing but the copyright sign, the
 * year, the number of a group of questions, a comma or a space.
 */
function ownWords(html: string, content: Content, interfaceWords: readonly string[]): string[] {
  const known = [...stringsOf(content)].sort((one, other) => other.length - one.length);
  const out: string[] = [];
  for (const found of html.matchAll(/>([^<]+)</g)) {
    const text = found[1]!.trim();
    if (text === '') continue;
    let rest = text;
    for (const one of known) rest = rest.split(escaped(one)).join(' ');
    for (const word of interfaceWords) rest = rest.split(word).join(' ');
    rest = rest.replace(/©|\b\d{4}\b|\b\d{2}\b/g, ' ');
    if (!/^[\s,]*$/.test(rest)) out.push(text);
  }
  return [...new Set(out)];
}

// ---------- The root of a section ----------

/** Why the root of a page is labelled by an element that is not on the page. Empty when its label is, or when it has none. */
function labelFaults(html: string): string[] {
  const root = /^<[a-z]+[^>]*>/.exec(html)?.[0] ?? '';
  const label = /\saria-labelledby="([^"]*)"/.exec(root)?.[1];
  if (label === undefined) return [];
  return html.includes(`id="${label}"`) ? [] : [`the root is labelled by "${label}", and no element on the page has that id`];
}

// ---------- The readings ----------

const PLAN = readPlan();
/** The words the layouts of the batch write as their interface. */
const INTERFACE = ['Get directions', 'Hours', 'Days', 'Address'];
/** The layouts whose heading a client may leave blank. */
const OPTIONAL_HEADING = ['location-1', 'location-2', 'location-3', 'location-4', 'trust-1', 'trust-2', 'trust-3', 'trust-4'] as const;
/** The class of the plate of cta-4. */
const PLATE = 's-cta-4-plate';

/** The elements of a page that hold words, and stand off the plate of cta-4. */
const offThePlate = (html: string): Element[] => read(html).elements.filter((element) => element.text.trim() !== '' && !within(element, PLATE));

/** What a stylesheet says of one class that has a rule of its own, by property. It stops when the class has none. */
function ruleFor(css: string, className: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (!rule.selectors.includes(`.${className}`)) return;
    for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  if (Object.keys(out).length === 0) throw new Error(`The stylesheet has no rule for .${className}.`);
  return out;
}

/** The groups of questions of faq-4: the number of each, and how many questions it holds. */
function groupsOf(html: string): { number: string; questions: number }[] {
  return html.split('class="s-faq-4-group"').slice(1).map((part) => ({
    number: /s-faq-4-label" aria-hidden="true">([^<]+)</.exec(part)?.[1] ?? '',
    questions: (part.match(/<details /g) ?? []).length,
  }));
}

describe('the seventeen layouts of wave 1, batch D', () => {
  it('are on the disk', () => {
    for (const key of BATCH) expect(LAYOUTS.has(key), key).toBe(true);
  });

  it('have the name, the band and the density of their row of Appendix L', () => {
    const wrong = BATCH.flatMap((key) => metaFaults(metaOf(key), briefs(PLAN, metaOf(key).type).find((row) => row.number === metaOf(key).layout)));
    expect(wrong).toEqual([]);
    // Five types are read, and each table has the rows of the layouts of the batch.
    for (const type of ['location', 'cta', 'trust', 'footer', 'faq'] as const) expect(briefs(PLAN, type).slice(0, 4).map((row) => row.number), type).toEqual([1, 2, 3, 4]);
    // Only the table of the FAQ has the column.
    expect(briefs(PLAN, 'faq')[2]!.density).toBe('many');
    for (const type of ['location', 'cta', 'trust', 'footer'] as const) expect(briefs(PLAN, type)[0]!.density, type).toBeUndefined();
  });

  it('the reading of a row reports a meta that is not its row, and says each way it is not', () => {
    const [first] = briefs(PLAN, 'location');
    expect(metaFaults({ ...metaOf('location-1'), name: 'Another name', band: 'dark' }, first)).toEqual([
      'location-1: its name is "Another name", and its row says "Address card"',
      'location-1: its band is dark, and its row says page',
    ]);
    // A type with no density column holds no layout to one.
    expect(metaFaults({ ...metaOf('location-1'), density: 'few' }, first)).toEqual([]);
    expect(metaFaults({ ...metaOf('faq-3'), density: 'few' }, briefs(PLAN, 'faq')[2])).toEqual(['faq-3: its density is few, and its row says many']);
    expect(metaFaults(metaOf('location-1'), undefined)).toEqual(['location-1: plan.md gives no row for layout 1 of location']);
  });

  it('draw what their entry says they draw, and leave out what it says they leave out', () => {
    const wrong = BATCH.flatMap((key) => drawFaults(key, DRAWS[key]));
    expect(wrong).toEqual([]);
    // The icon a client chose is the one on the page: none of the badges keeps an icon of the fixture.
    const trust = pageOf('trust-3', 'default', (() => {
      const content = buildFixtureContent(designOf('trust-3'));
      (content.sections.trust as { badges: { icon?: string }[] }).badges.forEach((badge) => {
        badge.icon = 'truck';
      });
      return content;
    })());
    expect([...trust.matchAll(/<use href="#i-([a-z-]+)"/g)].map((found) => found[1])).toEqual(['truck', 'truck', 'truck']);
  });

  it('the reading of what is drawn reports an entry that is wrong in each of its ways, and nothing else', () => {
    const location = DRAWS['location-3'];
    // Two rules swapped: the hours are said to be drawn, and the towns said to be left out. The hours are still not drawn
    // and the towns still are.
    const swapped: Entry = { draws: [...location.draws.filter((path) => path !== 'areas.*'), 'showHours'], leaves: [...location.leaves.filter((path) => path !== 'showHours'), 'areas.*'] };
    expect(drawFaults('location-3', swapped)).toEqual([
      'location-3 does not draw showHours: 0 of 6 texts are on the page with the switch on',
      'location-3 draws areas.*, which its entry says it leaves out: 3 of 3 values are on the page',
    ]);
    // A switch a layout never draws, said to be drawn.
    expect(drawFaults('location-3', { ...location, draws: [...location.draws, 'showAddress'], leaves: location.leaves.filter((path) => path !== 'showAddress') })).toEqual([
      'location-3 does not draw showAddress: 0 of 5 texts are on the page with the switch on',
    ]);
    // A rule on neither side.
    expect(drawFaults('cta-1', { draws: DRAWS['cta-1'].draws, leaves: [] })).toEqual(['cta-1: its entry names no side for photo']);
    // The switch read on a layout that turns it off, and on one that never draws what it turns on.
    const content = buildFixtureContent(designOf('location-1'));
    expect([switchOn('location-1', 'showHours', true, content), switchOn('location-1', 'showHours', false, content)]).toEqual([
      { on: 6, of: 6 },
      { on: 0, of: 6 },
    ]);
    expect(switchOn('location-3', 'showHours', true, content)).toEqual({ on: 0, of: 6 });
    // A path that is no rule stops the reading, and is never read as a rule.
    expect(() => drawFaults('faq-3', { draws: ['heading', 'items.*.colour'], leaves: [] })).toThrow('"items.*.colour" is no rule of the faq section.');
  });

  it('no two layouts of one type share their skeleton, with each other or with the reference layouts of their type', () => {
    const pages = [...BATCH, ...REFERENCE].map((key): [string, string] => [key, pageOf(key)]);
    expect(sharedSkeletons(pages)).toEqual([]);
    // Twenty pages, twenty skeletons.
    expect(new Set(pages.map(([, html]) => read(html).skeleton)).size).toBe(pages.length);
  });

  it('the reading of skeletons reports one layout under two numbers, and not two layouts of one type', () => {
    const page = pageOf('location-1');
    // The same page with its classes renamed: what a recolour of a layout would be.
    expect(sharedSkeletons([['location-1', page], ['location-9', page.replaceAll('s-location-1-', 's-location-9-')]])).toEqual(['location-1 and location-9 share their skeleton']);
    expect(sharedSkeletons([['location-1', page], ['location-2', pageOf('location-2')]])).toEqual([]);
    expect(sharedSkeletons([['footer-2', pageOf('footer-2')], ['footer-1', pageOf('footer-1')]])).toEqual([]);
    // Layouts of two types are never held to each other.
    expect(sharedSkeletons([['location-1', page], ['trust-1', page]])).toEqual([]);
  });

  it('write no wording of a business: every word on a page is the content, or one of the four words the layouts write as their interface', () => {
    const wrong = BATCH.flatMap((key) => SIZES.flatMap((size) => ownWords(pageOf(key, size), buildFixtureContent(designOf(key), size), INTERFACE).map((text) => `${key}, ${size} wording: "${text}"`)));
    expect(wrong).toEqual([]);
  });

  it('the reading of words reports a sentence of a business planted on a page, a number that is no number, and a word of the interface when it is not known as one', () => {
    const content = buildFixtureContent(designOf('location-1'));
    expect(ownWords(pageOf('location-1').replace('</section>', '<p>Free parking on Sundays</p></section>'), content, INTERFACE)).toEqual(['Free parking on Sundays']);
    // "Get directions" and "Hours" are the two words location-1 writes; with the interface left out, both are reported.
    expect(ownWords(pageOf('location-1'), content, [])).toEqual(['Get directions', 'Hours']);
    // The copyright line is the sign, the year and a name of the content.
    expect(ownWords(pageOf('footer-2'), buildFixtureContent(designOf('footer-2')), ['Address'])).toEqual([]);
    // The number of a group is not a word; a word in its place is.
    expect(ownWords(pageOf('faq-4'), buildFixtureContent(designOf('faq-4')), ['Address'])).toEqual([]);
    expect(ownWords(pageOf('faq-4').replace('>01</p>', '>First</p>'), buildFixtureContent(designOf('faq-4')), ['Address'])).toEqual(['First']);
  });

  it('name the behaviours they use, and use the ones they name', () => {
    const marks = (html: string): number => (html.match(/ data-reveal/g) ?? []).length;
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
    // So that this does not pass by reading nothing: four layouts reveal what they mark, and the other thirteen mark nothing.
    expect(BATCH.filter((key) => metaOf(key).behaviours.includes('reveal'))).toEqual(['trust-1', 'trust-3', 'faq-3', 'faq-4']);
    expect(marks(pageOf('faq-3'))).toBe(3);
    // The first six cards rise into place; the rest are simply there.
    expect(marks(pageOf('faq-3', 'many'))).toBe(6);
    expect(BATCH.filter((key) => !metaOf(key).behaviours.includes('reveal') && marks(pageOf(key)) > 0)).toEqual([]);
  });

  it('a heading that is blank leaves the root with no label, and a heading that is there labels the root with it', () => {
    const wrong: string[] = [];
    for (const key of OPTIONAL_HEADING) {
      const id = metaOf(key).type;
      const page = pageOf(key);
      if (!page.includes(`aria-labelledby="${id}-heading"`) || !page.includes(`<h2 id="${id}-heading"`)) wrong.push(`${key}: its root is not labelled by its heading when the heading is there`);
      // Blank is empty, only spaces, or made only of characters a reader cannot see.
      for (const blank of ['', '   ', '\u200B']) {
        const withBlank = pageWith(key, 'default', (section) => {
          section.heading = blank;
        });
        if (withBlank.includes('<h2')) wrong.push(`${key}: with its heading ${JSON.stringify(blank)}, a heading is still on the page`);
        for (const fault of labelFaults(withBlank)) wrong.push(`${key}: with its heading ${JSON.stringify(blank)}, ${fault}`);
      }
    }
    expect(wrong).toEqual([]);
    // The six layouts whose heading nothing lets a client leave blank are labelled by it.
    for (const key of ['cta-1', 'cta-2', 'cta-3', 'cta-4', 'faq-3', 'faq-4'] as const) {
      const id = metaOf(key).type;
      const page = pageOf(key);
      expect([page.includes(`aria-labelledby="${id}-heading"`), page.includes(`<h2 id="${id}-heading"`)], key).toEqual([true, true]);
    }
    // A footer has no heading and no label, as the contract test holds it to no heading.
    for (const key of ['footer-2', 'footer-3', 'footer-4'] as const) expect([pageOf(key).includes('aria-labelledby'), pageOf(key).includes('<h1'), pageOf(key).includes('<h2')], key).toEqual([false, false, false]);
  });

  it('the reading of the root says a root labelled by nothing on the page, and says nothing of a root with no label', () => {
    const blank = pageWith('location-1', 'default', (section) => {
      section.heading = '';
    });
    expect(labelFaults(blank)).toEqual([]);
    // The fault of the layouts before they were fixed: the root still named its heading, and no heading was there.
    const labelled = blank.replace('<section id="location" ', '<section id="location" aria-labelledby="location-heading" ');
    expect(labelled).not.toBe(blank);
    expect(labelFaults(labelled)).toEqual(['the root is labelled by "location-heading", and no element on the page has that id']);
    // With its heading on the page, the label is right.
    expect(labelFaults(pageOf('location-1'))).toEqual([]);
  });

  it('write the colours of the dark bands over a dark fill only: under the band, on the dark fill of the same rule, or on the plate of cta-4', () => {
    const wrong = BATCH.flatMap((key) => darkFaults(key));
    expect(wrong).toEqual([]);
    // So that this does not pass by reading nothing: four layouts write those colours.
    expect(BATCH.filter((key) => darkRolesIn(key) > 0).map((key) => `${key}: ${darkRolesIn(key)}`)).toEqual(['cta-1: 1', 'cta-2: 2', 'cta-4: 7', 'footer-3: 6']);
    // cta-4 alone has a class the stylesheet fills with the dark colour: its plate.
    expect(BATCH.filter((key) => darkClasses(layoutCss(metaOf(key).type, metaOf(key).layout)).size > 0)).toEqual(['cta-4']);
    expect([...darkClasses(layoutCss('cta', 4))]).toEqual([PLATE]);
  });

  it('the reading of dark colours reports the band taken off a rule, the fill taken off the plate, and the fill taken off a button', () => {
    // The line under the heading, with the band taken out of its selector: it is on the page with every wording but the minimum one.
    const cta2 = layoutCss('cta', 2).replace('.ui-band-dark .s-cta-2-text', '.s-cta-2-text');
    expect(cta2).not.toBe(layoutCss('cta', 2));
    const withoutBand = darkFaults('cta-2', cta2);
    expect(withoutBand).toHaveLength(3);
    expect(withoutBand.map((one) => /^cta-2, (\w+) wording/.exec(one)![1])).toEqual(['default', 'long', 'many']);
    expect(withoutBand[0]).toBe('cta-2, default wording: ".s-cta-2-text" sets color to --on-dark-soft, a colour of the dark bands, and p.s-cta-2-text stands on nothing dark');
    // The plate without its fill: its line, the heading, the line under the heading, the second button and the ring all stand on nothing dark.
    const cta4 = layoutCss('cta', 4).replace('background: var(--dark);', 'background: none;');
    expect(cta4).not.toBe(layoutCss('cta', 4));
    const withoutPlate = darkFaults('cta-4', cta4);
    const selectors = [...new Set(withoutPlate.map((one) => /: "([^"]+)"/.exec(one)![1]!))];
    expect(selectors).toEqual(['.s-cta-4-plate', '.s-cta-4-heading', '.s-cta-4-text', '.s-cta-4 .ui-btn-secondary', '.s-cta-4 :focus-visible']);
    expect(withoutPlate).toHaveLength(21);
    expect(withoutPlate[0]).toBe('cta-4, default wording: ".s-cta-4-plate" sets border to --on-dark-30, a colour of the dark bands, and div.s-cta-4-plate stands on nothing dark');
    expect(withoutPlate.filter((one) => one.includes('".s-cta-4-text"')).map((one) => /^cta-4, (\w+) wording/.exec(one)![1])).toEqual(['default', 'long', 'many']);
    expect(withoutPlate.at(-1)).toBe('cta-4, many wording: ".s-cta-4 :focus-visible" sets outline-color to --action-light, a colour of the dark bands, and a.ui-btn.ui-btn-primary stands on nothing dark');
    // A button in the deep colour carries its dark fill in its own rule; without it, its words stand on the block in the highlight colour.
    const cta1 = layoutCss('cta', 1).replace('background: var(--dark); ', '');
    expect(cta1).not.toBe(layoutCss('cta', 1));
    expect(darkFaults('cta-1', cta1)).toHaveLength(SIZES.length);
    expect(darkFaults('cta-1', cta1)[0]).toBe('cta-1, default wording: ".s-cta-1 .ui-btn-primary" sets color to --on-dark, a colour of the dark bands, and a.ui-btn.ui-btn-primary stands on nothing dark');
  });

  it('cta-4 holds every word on its plate, over a photo that is positioned behind', () => {
    const css = layoutCss('cta', 4);
    // The photo is set behind: the root is its reference, and it covers the root from edge to edge.
    expect(ruleFor(css, 's-cta-4')).toMatchObject({ position: 'relative' });
    expect(ruleFor(css, 's-cta-4-photo')).toMatchObject({ position: 'absolute', inset: '0', 'object-fit': 'cover' });
    for (const size of SIZES) {
      const page = pageOf('cta-4', size);
      expect(offThePlate(page).map(nameOf), `${size} wording`).toEqual([]);
      expect(page.indexOf('s-cta-4-photo'), `${size} wording: the photo comes before the veil`).toBeLessThan(page.indexOf('s-cta-4-veil'));
    }
    // So that this does not pass by reading nothing: the heading, the line and the two buttons are on the plate.
    expect(read(pageOf('cta-4')).elements.filter((element) => element.text.trim() !== '').map(nameOf)).toEqual([
      'h2.ui-heading.s-cta-4-heading',
      'p.s-cta-4-text',
      'a.ui-btn.ui-btn-primary',
      'a.ui-btn.ui-btn-secondary',
    ]);
    // A word written between the photo and the veil stands on the photo, where no check can read it.
    expect(offThePlate(pageOf('cta-4').replace('<div class="s-cta-4-veil">', '<p>Over the photo</p><div class="s-cta-4-veil">')).map(nameOf)).toEqual(['p']);
  });

  it('location-1 links its button to the directions the client gave, or to a search for the address, and draws none with neither', () => {
    // The address of the link a visitor reads as a button, as the renderer wrote it, with its ampersands back.
    const buttonTo = (html: string): string | undefined => /href="([^"]*)">Get directions<\/a>/.exec(html)?.[1]?.replaceAll('&amp;', '&');
    const withoutLink = (size: Size): string => pageWith('location-1', size, (section) => {
      section.directionsUrl = undefined;
    });
    const given = 'https://example.com/0';
    expect((buildFixtureContent(designOf('location-1')).sections.location as ContentOf<'location'>).directionsUrl).toBe(given);
    expect(buttonTo(pageOf('location-1'))).toBe(given);
    // With no link of the client's, the button searches for the address as it was typed.
    const search = buttonTo(withoutLink('default'))!;
    expect(search.startsWith('https://www.google.com/maps/search/?api=1&query=')).toBe(true);
    for (const line of ['Test street address 0', 'Test town or city 0', 'Test province or state 0', 'Test postal code 0']) expect(search, line).toContain(encodeURIComponent(line));
    // With the town alone, the search is for the town.
    expect(buttonTo(withoutLink('min'))).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Test town or city 0')}`);
    // With neither a link nor an address, there is no button.
    expect(pageWith('location-1', 'default', (section) => {
      section.directionsUrl = undefined;
      section.showAddress = false;
    }).includes('Get directions')).toBe(false);
    // With the address switched off and a link of the client's, the button goes to the link.
    expect(buttonTo(pageWith('location-1', 'default', (section) => {
      section.showAddress = false;
    }))).toBe(given);
  });

  it('the address is drawn as it was typed, on its lines, with no comma after a town that stands alone', () => {
    const lines = (html: string): string[] => [...html.matchAll(/<span class="s-location-[14]-line">([^<]*)<\/span>/g)].map((found) => found[1]!);
    const whole = ['Test street address 0', 'Test second line of the address 0', 'Test town or city 0, Test province or state 0 Test postal code 0'];
    for (const key of ['location-1', 'location-4'] as const) {
      expect(lines(pageOf(key)), key).toEqual(whole);
      // With the minimum wording only the town is typed, and no comma follows it.
      expect(lines(pageOf(key, 'min')), key).toEqual(['Test town or city 0']);
    }
    // location-2 sets the lines on one line, joined by a comma.
    const joined = (html: string): string | undefined => /<p class="s-location-2-address">.*?<span>([^<]*)<\/span>/s.exec(html)?.[1];
    expect(joined(pageOf('location-2'))).toBe(whole.join(', '));
    expect(joined(pageOf('location-2', 'min'))).toBe('Test town or city 0');
    // The reading says a comma that follows the town: what the three layouts drew before they were fixed.
    expect(lines(pageOf('location-1', 'min').replace('>Test town or city 0<', '>Test town or city 0,<'))).toEqual(['Test town or city 0,']);
  });

  it('location-3 draws the towns of its section as chips, and the areas of the site when it names none', () => {
    const chips = (html: string): string[] => [...html.matchAll(/<span class="ui-chip s-location-3-pill">([^<]*)<\/span>/g)].map((found) => found[1]!);
    expect(chips(pageOf('location-3'))).toEqual(['Test area 0', 'Test area 1', 'Test area 2']);
    expect(chips(pageOf('location-3', 'long'))).toHaveLength(16);
    // The towns of the section come first, though the site names others.
    expect(chips(pageWith('location-3', 'default', (_section, content) => {
      content.site.areas = ['North town', 'South town'];
    }))).toEqual(['Test area 0', 'Test area 1', 'Test area 2']);
    // With no town of its own, the areas of the site.
    expect(chips(pageWith('location-3', 'default', (section, content) => {
      section.areas = [];
      content.site.areas = ['North town', 'South town'];
    }))).toEqual(['North town', 'South town']);
    // With neither, there is no chip.
    expect(chips(pageWith('location-3', 'default', (section, content) => {
      section.areas = [];
      content.site.areas = [];
    }))).toEqual([]);
    expect(chips(pageOf('location-3', 'min'))).toEqual([]);
  });

  it('faq-4 groups the questions three at a time, each group marked by its number alone', () => {
    expect(groupsOf(pageOf('faq-4'))).toEqual([{ number: '01', questions: 3 }]);
    expect(groupsOf(pageOf('faq-4', 'many'))).toEqual([1, 2, 3, 4].map((at) => ({ number: String(at).padStart(2, '0'), questions: 3 })));
    expect(groupsOf(pageOf('faq-4', 'long'))).toHaveLength(4);
    // Every question is a native expand and collapse element.
    expect((pageOf('faq-4', 'many').match(/<details /g) ?? []).length).toBe(12);
    // The reading says a number that is not marked as out of the reach of assistive technology.
    expect(groupsOf(pageOf('faq-4').replace('s-faq-4-label" aria-hidden="true"', 's-faq-4-label"'))).toEqual([{ number: '', questions: 3 }]);
  });

  it('faq-3 leaves every answer open: no question is a control', () => {
    for (const size of SIZES) {
      const page = pageOf('faq-3', size);
      expect(page.includes('<details'), size).toBe(false);
      expect(page.includes('<summary'), size).toBe(false);
      const items = (buildFixtureContent(designOf('faq-3'), size).sections.faq as ContentOf<'faq'>).items;
      expect((page.match(/<h3 /g) ?? []).length, `${size} wording: a title for each question`).toBe(items.length);
      // So that this does not pass by reading nothing.
      expect(items.length).toBeGreaterThan(0);
    }
    expect((pageOf('faq-3').match(/<h3 /g) ?? []).length).toBe(3);
    expect((pageOf('faq-3', 'many').match(/<h3 /g) ?? []).length).toBe(12);
  });
});
