import { h } from 'preact';
import { render as toHtml } from 'preact-render-to-string';
import { resolveBands } from '../contract/bands';
import { getLayout } from '../contract/catalog';
import type { Band, LayoutProps, RenderContext } from '../contract/section';
import type { Content } from '../spec/content';
import type { Design, SectionInstance } from '../spec/design';
import { BandContext } from '../parts';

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

/** One section as HTML. `band` overrides the layout's own band, after the rhythm rule. */
export function renderSection(input: RenderInput, section: SectionInstance, band?: Band): string {
  const mod = moduleFor(section);
  const ctx: RenderContext = { ...input.ctx, mode: input.mode, examples: input.examples };
  // A layout is given the whole design, so a header can list the other sections.
  const props = { design: input.design, section, content: input.content.sections[section.id], site: input.content.site, ctx } as LayoutProps;
  const html = toHtml(<BandContext.Provider value={band ?? mod.meta.band}>{h(mod.default, props)}</BandContext.Provider>);
  return withoutLinksNotGiven(html, input);
}

/** The header, then the other sections in order inside <main>, then the footer. */
export function renderBody(input: RenderInput): string {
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
