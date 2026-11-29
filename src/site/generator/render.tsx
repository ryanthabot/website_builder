import { h } from 'preact';
import { render as toHtml } from 'preact-render-to-string';
import { resolveBands } from '../contract/bands';
import { getLayout } from '../contract/catalog';
import { PHOTO_SHAPES, type Band, type LayoutProps, type RenderContext } from '../contract/section';
import type { Content, SectionContent } from '../spec/content';
import { isBlank, type Design, type SectionInstance, type SectionType } from '../spec/design';
import { markInHtml, quietPlaceholders, withMarks } from '../spec/marks';
import { SECTION_RULES } from '../spec/schema';
import { BandContext } from '../parts';
import { iconSymbols } from '../icons';
import { FONTS } from '../fonts';
import { getTheme } from '../themes';
import { COLOUR_ROLES } from '../tokens/roles';
import { resolveColourSet } from '../tokens/presets';
import { appendLegalLinks } from './legal/pages';

export interface RenderInput {
  design: Design;
  content: Content;
  mode: 'export' | 'preview';
  ctx: RenderContext;
  /** The starter's example wording, to mark marketing lines that still show it. */
  examples?: Content;
}

const moduleFor = (section: SectionInstance) => {
  const mod = getLayout(section.type, section.layout);
  if (!mod) throw new Error(`There is no layout ${section.type}-${section.layout}.`);
  return mod;
};

/**
 * The names of the format that hold no wording: the kind of a price, where a button goes, the name of an icon, the
 * group an item is sorted by and the point of a photo that stays in frame (B.1).
 */
const NOT_WORDING: ReadonlySet<string> = new Set(['kind', 'target', 'icon', 'group', 'focus']);

/**
 * Whether a wording holds nothing (issue #328): no text that is not blank, no photo, no date, and no item of a list
 * that holds anything. A switch counts for nothing either way, as a blank text does.
 */
export function holdsNothing(value: unknown): boolean {
  if (value === undefined || value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return isBlank(value);
  if (Array.isArray(value)) return value.every(holdsNothing);
  if (typeof value === 'object') return Object.entries(value).every(([key, one]) => NOT_WORDING.has(key) || holdsNothing(one));
  return false;
}

/**
 * The four section types the rules require nothing of (B.2): header, trust, location and footer. A design that is
 * sent may hold them empty, so they are never the quiet block, in the builder or in a download: a header, a location
 * and a footer then draw the details of the site, as they always do.
 */
const NOTHING_REQUIRED: ReadonlySet<SectionType> = new Set(['header', 'trust', 'location', 'footer']);

/** Whether a section is empty (issue #328): its wording is missing or holds nothing, and the rules require something of its type. */
export const isEmptySection = (section: SectionInstance, wording: unknown): boolean => !NOTHING_REQUIRED.has(section.type) && holdsNothing(wording);

/**
 * The wording of a section as a layout may read it (issue #328): one that is missing is read as one that holds
 * nothing, and every list the rules name is a list, as the builder's own wording always has them (B.5). Nothing of
 * the wording given is changed.
 */
export function readable(section: SectionInstance, given: SectionContent | undefined): Record<string, unknown> {
  const wording: Record<string, unknown> = { ...(given ?? {}) };
  for (const key of Object.keys(SECTION_RULES[section.type].lists)) if (!key.includes('.*.') && !Array.isArray(wording[key])) wording[key] = [];
  return wording;
}

/**
 * A section with no wording, as one quiet block (issue #328): a root with its id, its band and the mark of its type,
 * and nothing in it but the words the context gives for its type. It carries no class of a layout, so no rule of a
 * stylesheet reaches it but the shared part's own (D.3). A layout that read a list or a button its wording did not
 * hold threw here, and a frame that first drew such a section, as a draft's private link does, stayed blank.
 *
 * It is a mark of the builder, like the quiet slot of a photo. A download is written without its words, and never
 * meets the block for a design that was sent, whose wording is complete. `undrawn` marks the last line: a layout
 * that threw for wording which holds something is not allowed to take the page down with it in a preview, and the
 * block is drawn in its place with no words, because the section is not empty and the words would not be true.
 */
function emptySection(section: SectionInstance, band: Band, ctx: RenderContext, undrawn = false): string {
  const said = undrawn ? '' : (ctx.marks?.empty?.[section.type] ?? ctx.empty?.[section.type]);
  const words = said ? `<div class="ui-container"><p class="ui-empty-section-note">${written(said)}</p></div>` : '';
  return `<section id="${section.id}" class="ui-empty-section ui-band-${band}" data-band="${band}" data-section="${section.type}" data-empty-section${undrawn ? ' data-undrawn=""' : ''}>${words}</section>`;
}

/**
 * Where a link may go: the four places B.3 lets a target point to. A browser drops tabs and line breaks before it
 * reads a scheme, so a target must *start* with what it is.
 */
const LINK_RE = /^(#[a-z0-9-]{1,24}|tel:\+?[0-9 ().-]{5,25}|mailto:[^\s@"<>`\\]+@[^\s@"<>`\\]+\.[^\s@"<>`\\]+|https?:\/\/[^\s"<>`\\]{4,})$/i;

/** Where the tag that opens at `from` ends: the first ">" that is not inside a value between quotes. */
function endOfTag(html: string, from: number): number {
  let quote = '';
  for (let at = from; at < html.length; at++) {
    const c = html[at];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return at;
  }
  return -1;
}

/**
 * The HTML of a section with every link that may not go where it goes written as text: its words stay, and neither
 * tag of the link does. A visitor's target may go to the four places of B.3. `validateContent` refuses any other
 * before a design is sent; this is the second line, for wording that never went through it, as in a preview. The
 * plan's own targets pass as the context gives them (E.1): a section of the page and a page of the site.
 * preact-render-to-string writes a double quote inside an attribute as an entity, so an address is read whole from
 * between its quotes; the entities it writes for "&" and "<" name no scheme, so the address is held as it is written.
 * A link cannot hold a link, so each `</a>` closes the last `<a>` that is open.
 */
function withoutLinksNotGiven(html: string, input: RenderInput): string {
  const given = new Set(input.design.sections.map((section) => input.ctx.href('#' + section.id)));
  const mayGo = (address: string): boolean => {
    const target = address.trim();
    if (LINK_RE.test(target) || given.has(target)) return true;
    const page = /^(?:\.\.\/)?\/?([a-z0-9-]{1,24})\/$/.exec(target);
    return page !== null && input.ctx.href(`/${page[1]}/`) === target;
  };
  const taken: [number, number][] = [];
  const open: { start: number; end: number; mayGo: boolean }[] = [];
  for (const tag of html.matchAll(/<a(?=[\s/>])|<\/a>/g)) {
    if (tag[0] === '</a>') {
      const link = open.pop();
      if (link && !link.mayGo) taken.push([link.start, link.end], [tag.index!, tag.index! + 4]);
      continue;
    }
    const end = endOfTag(html, tag.index! + 2);
    if (end === -1) break;
    const href = /\shref="([^"]*)"/i.exec(html.slice(tag.index! + 2, end));
    open.push({ start: tag.index!, end: end + 1, mayGo: href === null || mayGo(href[1]!) });
  }
  if (taken.length === 0) return html;
  let out = '';
  let at = 0;
  for (const [start, end] of taken.sort((one, other) => one[0] - other[0])) {
    out += html.slice(at, start);
    at = end;
  }
  return out + html.slice(at);
}

/**
 * One section as HTML. `band` overrides the layout's own band, after the rhythm rule.
 *
 * The builder alone gives marks for what is empty (issue #235): the wording of its slots is put in where the visitor's
 * is empty, and each text of it is marked `data-sample` on the element that holds it. A download is written with none.
 *
 * A section whose wording is missing or holds nothing is drawn as one quiet block before any layout reads it (issue
 * #328), in a preview and in a download alike. A save stores such a section, and 140 of the 150 layouts threw on a
 * missing wording, 20 on `{}`. It is asked for before the marks, so the examples the marks give an empty list are
 * still drawn where the section holds anything else, as a heading. A layout that throws for other wording is the
 * last line: a preview draws the quiet block in its place, and a download still stops, as it did.
 */
export function renderSection(input: RenderInput, section: SectionInstance, band?: Band): string {
  const mod = moduleFor(section);
  const ctx: RenderContext = { ...input.ctx, mode: input.mode, examples: input.examples };
  const held = readable(section, input.content.sections[section.id]);
  if (isEmptySection(section, input.content.sections[section.id])) return emptySection(section, band ?? mod.meta.band, ctx);
  let content: SectionContent = held as SectionContent;
  let site = input.content.site;
  if (ctx.marks) {
    const marked = withMarks({ ...input.content, sections: { ...input.content.sections, [section.id]: content } }, input.design, ctx.marks.wording);
    content = marked.sections[section.id]!;
    site = marked.site;
  }
  // A layout is given the whole design, so a header can list the other sections.
  const props = { design: input.design, section, content, site, ctx } as LayoutProps;
  let html: string;
  try {
    html = toHtml(<BandContext.Provider value={band ?? mod.meta.band}>{h(mod.default, props)}</BandContext.Provider>);
  } catch (error) {
    if (ctx.mode !== 'preview') throw error;
    return emptySection(section, band ?? mod.meta.band, ctx, true);
  }
  const linked = withoutLinksNotGiven(html, input);
  if (!ctx.marks) return linked;
  const files = new Set(Object.values(PHOTO_SHAPES).flatMap((shape) => shape.srcset.map((width) => ctx.placeholderSrc!(shape.id, width))));
  return markInHtml(quietPlaceholders(linked, (file) => files.has(file), ctx.marks.photo));
}

/**
 * The header, then the other sections in order inside <main>, then the footer.
 *
 * The footer is given its legal links first (Task 1.15): what the client typed, then the four legal pages of the site,
 * each at the address the context gives. `legal` is true unless it is given: the generator passes `input.legal !== false`,
 * so a download made with `legal: false` has no legal links, because it has no pages to link to.
 */
export function renderBody(given: RenderInput, legal = true): string {
  const input = { ...given, content: appendLegalLinks(given.design, given.content, given.ctx.href, legal) };
  const bands = resolveBands(input.design.sections.map((section) => moduleFor(section).meta.band));
  let html = '';
  let main = false;
  input.design.sections.forEach((section, i) => {
    const inside = section.type !== 'header' && section.type !== 'footer';
    if (inside && !main) {
      html += '<main id="main">';
      main = true;
    }
    if (!inside && main) {
      html += '</main>';
      main = false;
    }
    html += renderSection(input, section, bands[i]);
  });
  if (main) html += '</main>';
  return html;
}

/** What `renderDocument` writes a page from: the head in the order of Appendix F.4, and what stands in its body. */
export interface PageSpec {
  title: string;
  /** Left out of the page when it is empty. */
  description: string;
  url: string;
  /** The colour of the browser's bar: the page background. (Task 1.15) */
  themeColor: string;
  /** Stylesheets, relative to the page. A legal page uses "../styles.css". */
  styles: string[];
  /** The favicon, relative to the page. "favicon.svg" unless a page sits in a folder. (Task 1.15) */
  icon?: string;
  /**
   * The folder of the theme's fonts, relative to the page, with its slash at the end: "fonts/" on the home page and
   * "../fonts/" on a legal page. The two preloads of the head are written from it, as the stylesheet is from `styles`
   * and the favicon from `icon`. Left as "fonts/" when a page gives none. (Task 1.15)
   */
  fonts?: string;
  structuredData?: object;
  iconNotice: string;
  icons: string[];
  /** The one inline script. There is never more than one. */
  inlineScript: string;
  script?: string;
  /** The link-preview picture. Left out when there is no picture. */
  og?: { url: string; width: number; height: number; alt: string };
  /** A preload for the hero's photo, as `prioritiseHero` writes it. (Task 1.15) */
  preloadImage?: string;
  /** HTML placed before the header: the cookie banner. (Task 1.15) */
  bodyStart?: string;
  /** HTML placed after the page's script: each tool, held. (Task 1.15) */
  heldScripts?: string;
  /**
   * The body of the page as the generator worked on it. For the home page, what `renderBody` wrote, with the hero's
   * photo fetched first. For a legal page, what `renderSubPage` writes: its own header, article and footer.
   * A page that is given none is written with `renderBody(input)`. (Task 1.15)
   */
  body?: string;
}

/**
 * The one escape of Appendix F.4, for a value a visitor typed in the head: in <title> and in the content of an
 * attribute, "&", "<", ">" and a double quote are written as entities. The same four the builder's own pages escape.
 */
const written = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** One tag of the head, as F.4 writes them: "<meta name=… content=… />". */
const tag = (attribute: string, value: string): string => '  <meta ' + attribute + ' content="' + value + '" />';

/**
 * A page of mostly words, as the legal pages are (Task 1.15): the design's header, then one article, then the design's
 * footer. The article is `<main id="main" class="ui-prose">`, with one `h1` for its title, its `intro` when there is
 * one, and the `html` that was built from the site. The header and the footer are rendered from what
 * `appendLegalLinks` returns, so the footer lists the four legal pages as the home page's does, each relative to this
 * page ("../privacy/"). It is called with the context of the page's own folder, and what it returns is given to
 * `renderDocument` as `page.body`.
 */
export function renderSubPage(given: RenderInput, article: { title: string; intro?: string; html: string }): string {
  const input = { ...given, content: appendLegalLinks(given.design, given.content, given.ctx.href) };
  const { design } = input;
  // The bands are worked out from the whole design, as they are for the home page, so a header or a footer that the
  // rhythm moved to another band there is drawn the same way here.
  const bands = resolveBands(design.sections.map((section) => moduleFor(section).meta.band));
  const header = design.sections.findIndex((section) => section.type === 'header');
  const footer = design.sections.findIndex((section) => section.type === 'footer');
  return [
    header === -1 ? '' : renderSection(input, design.sections[header]!, bands[header]),
    '<main id="main" class="ui-prose">',
    // The title is the library's own text, and is written through the one escape all the same.
    '  <h1>' + written(article.title) + '</h1>',
    article.intro ? '  <p class="ui-lede">' + written(article.intro) + '</p>' : '',
    article.html,
    '</main>',
    footer === -1 ? '' : renderSection(input, design.sections[footer]!, bands[footer]),
  ].filter(Boolean).join('\n');
}

/** The files of the theme's two fonts, which the page loads first (F.4), each in the folder of its font, as G.1 ships it. A font the library does not hold is left out. */
const fontFiles = (theme: { fonts: { display: string; body: string } }): string[] =>
  [...new Set([theme.fonts.display, theme.fonts.body])].flatMap((id) => {
    const font = FONTS[id];
    return font ? [id + '/' + font.file] : [];
  });

/** Whether a layout of the design uses the action bar, the bar for phones that the page's script shows (F.4). */
const usesActionBar = (design: Design): boolean =>
  design.sections.some((section) => (getLayout(section.type, section.layout)?.meta.behaviours ?? []).includes('action-bar'));

/**
 * The bar for phones (F.4): the main button of the page again, and the business's phone number. Each is written only
 * when it is a link that may go where it goes (B.3): the button to a section of the page, through the context, and the
 * phone number in the shape a number may be dialled in. The bar is hidden until the page's script shows it, once the
 * main button has left the screen, so nothing is hidden unless JavaScript is running. What a visitor typed is text.
 */
function actionBar(input: RenderInput): string {
  const hero = input.design.sections.find((section) => section.type === 'hero');
  const button = hero ? (input.content.sections[hero.id] as { primaryButton?: { label: string; target: string } } | undefined)?.primaryButton : undefined;
  const toSection = button && input.design.sections.some((section) => '#' + section.id === button.target) ? button : undefined;
  const phone = input.content.site.phone?.trim() ?? '';
  const call = LINK_RE.test('tel:' + phone) ? phone : '';
  if (!toSection && !call) return '';
  return [
    '  <div class="ui-action-bar" data-action-bar data-watch="[data-action-watch]" hidden>',
    call ? '    <a href="tel:' + call + '">' + written(call) + '</a>' : '',
    toSection ? '    <a class="ui-btn ui-btn-primary" href="' + input.ctx.href(toSection.target) + '">' + written(toSection.label) + '</a>' : '',
    '  </div>',
  ].filter(Boolean).join('\n');
}

/**
 * A complete page, as Appendix F.4 gives its shape: the kit's own order for the head, and the body `renderBody` writes.
 * Six places of the head hold what a visitor typed: <title>, and the content of description, og:site_name, og:title,
 * og:description and og:image:alt. `written` writes all six, and nothing else does. In the body preact shows typed
 * text as text.
 */
export function renderDocument(input: RenderInput, page: PageSpec): string {
  // The theme of the design and the roles of its colour set, which F.4 writes on <html> as inline custom properties.
  const theme = getTheme(input.design.theme);
  if (!theme) throw new Error('"' + input.design.theme + '" is not a theme.');
  const { roles } = resolveColourSet(input.design.colours, theme.base);
  // The name of the site is in the head of every page (F.4), and PageSpec has no field for it.
  const name = input.content.site.businessName;
  // The block of JSON is written only when there is one. What a visitor typed in it is escaped, so that "</script>"
  // cannot end it (F.4).
  const json = page.structuredData
    ? '  <script type="application/ld+json">' + JSON.stringify(page.structuredData).replace(/</g, '\\u003c') + '</script>'
    : '';
  return [
    '<!doctype html>',
    '<html lang="en" data-theme="' + input.design.theme + '" style="' + COLOUR_ROLES.map((role) => '--' + role + ':' + roles[role]).join(';') + '">',
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1" />',
    '  <title>' + written(page.title) + '</title>',
    page.description ? tag('name="description"', written(page.description)) : '',
    '  <meta name="theme-color" content="' + page.themeColor + '" />',
    // The favicon of the download (G.1), at the root of the site unless the page names it from its own folder.
    '  <link rel="icon" href="' + (page.icon ?? 'favicon.svg') + '" type="image/svg+xml" />',
    '  <link rel="canonical" href="' + page.url + '" />',
    tag('property="og:type"', 'website'),
    tag('property="og:site_name"', written(name)),
    tag('property="og:title"', written(page.title)),
    page.description ? tag('property="og:description"', written(page.description)) : '',
    tag('property="og:url"', page.url),
    page.og ? tag('property="og:image"', page.og.url) : '',
    page.og ? tag('property="og:image:width"', String(page.og.width)) : '',
    page.og ? tag('property="og:image:height"', String(page.og.height)) : '',
    page.og ? tag('property="og:image:alt"', written(page.og.alt)) : '',
    page.og ? '  <meta name="twitter:card" content="summary_large_image" />' : '',
    // The two fonts the page loads first (F.4), from the folder the page names: "fonts/" on the home page and "../fonts/" on a legal page.
    ...fontFiles(theme).map((file) => '  <link rel="preload" href="' + (page.fonts ?? 'fonts/') + file + '" as="font" type="font/woff2" crossorigin />'),
    // The hero's photo, as `prioritiseHero` writes its preload: after the fonts and before the stylesheets (F.4).
    page.preloadImage ?? '',
    ...page.styles.map((href) => '  <link rel="stylesheet" href="' + href + '" />'),
    '  <script>' + page.inlineScript + '</script>',
    json,
    '</head>',
    '<body>',
    // The licence of the icons the page uses, as one line: it travels with their drawings.
    '  <!-- Lucide icons, ISC licence: ' + page.iconNotice.replace(/\s+/g, ' ').trim() + ' -->',
    '  <svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' + iconSymbols(page.icons) + '</svg>',
    '  <a class="ui-skip-link" href="#main">Skip to content</a>',
    // The cookie banner, before the header, when a tool is switched on (F.4).
    page.bodyStart ?? '',
    // The body as the generator worked on it: the home page's, with the hero fetched first, or a legal page's own.
    // A page that is given none is written with the body as `renderBody` writes it.
    page.body ?? renderBody(input),
    usesActionBar(input.design) ? actionBar(input) : '',
    page.script ? '  <script type="module" src="' + page.script + '"></script>' : '',
    page.heldScripts ?? '',
    '</body>',
    '</html>',
  ].filter(Boolean).join('\n');
}
