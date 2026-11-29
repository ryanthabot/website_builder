// Marking what is empty (issue #235). The wording the builder shows for a slot a visitor left empty.
import type { Content, SectionContent, SiteContent } from './content';
import { isBlank, type Design } from './design';

/**
 * The two characters that open and close a marked text while the builder's page is being written. A reader cannot see
 * them, so a layout draws a marked text as it draws any other; `markInHtml` finds them in what the layout wrote, takes
 * them out, and wraps the text in an element marked as an example. A download is never written with a marked text.
 */
export const MARK_ON = '\uE000';
export const MARK_OFF = '\uE001';

/** A text marked as the wording of an empty slot. */
export const marked = (text: string): string => MARK_ON + text + MARK_OFF;
const markedOut = (text: unknown): text is string => typeof text === 'string' && text.includes(MARK_ON);
/** The text of a marked text, without its two characters. */
export const unmark = (text: string): string => text.replaceAll(MARK_ON, '').replaceAll(MARK_OFF, '');

/** Whether a slot is empty: nothing, a blank text, or a list with nothing in it. */
function empty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'string' ? isBlank(value) : false;
}

/**
 * One item of a list the visitor typed, with a marked wording put in the fields left empty, as the first item of the
 * marks gives them. A field is filled only where it is empty and the marks hold a marked text, a marked price or a
 * list for it.
 */
function markItem(item: unknown, model: unknown): unknown {
  if (typeof item !== 'object' || item === null || Array.isArray(item) || typeof model !== 'object' || model === null || Array.isArray(model)) return item;
  const out: Record<string, unknown> = { ...(item as Record<string, unknown>) };
  for (const [key, value] of Object.entries(model)) {
    const mine = out[key];
    if (empty(mine) && (markedOut(value) || (typeof value === 'object' && value !== null && !Array.isArray(value) && 'kind' in value))) out[key] = value;
    else if (Array.isArray(value) && Array.isArray(mine)) out[key] = mine.map((one) => markItem(one, value[0]));
  }
  return out;
}

/**
 * The wording of a page with the marks of what is empty put in their slots. A marked wording goes in only where the
 * visitor's own is empty: a blank text, or a list with nothing in it. A list the visitor filled keeps its items, and
 * each item takes a marked wording only in a field it left empty. A list inside an item is read the same way. What the
 * marks hold for a slot that is not empty is left out.
 */
export function withMarks(content: Content, design: Design, marks: Content): Content {
  const site: Record<string, unknown> = { ...content.site };
  for (const [key, value] of Object.entries(marks.site ?? {})) if (empty(site[key])) site[key] = value;
  const sections: Record<string, SectionContent> = {};
  for (const section of design.sections) {
    const mine = (content.sections[section.id] ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = { ...mine };
    for (const [key, value] of Object.entries((marks.sections[section.id] ?? {}) as Record<string, unknown>)) {
      if (empty(mine[key])) out[key] = value;
      else if (Array.isArray(value) && Array.isArray(mine[key])) out[key] = mine[key].map((item) => markItem(item, value[0]));
    }
    sections[section.id] = out as SectionContent;
  }
  return { site: site as unknown as SiteContent, sections };
}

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
 * What a layout wrote for the builder, with every marked text read: the two characters of each are taken out, and the
 * text is wrapped in a span that carries `data-sample`, as a marketing line that still shows its example does. The
 * mark goes on a span of its own and not on the element a layout wrote, because the dotted line of a mark is drawn
 * under the words of the element it is written on alone when they stand in a row or a grid: an icon beside the words
 * makes the row a box of its own, and words without an element of their own are left without their line. Nothing
 * marked gives the page as it was.
 */
export function markInHtml(html: string): string {
  if (!html.includes(MARK_ON)) return html;
  let out = '';
  let at = 0;
  for (const text of html.matchAll(/>([^<]+)</g)) {
    if (!text[1]!.includes(MARK_ON)) continue;
    // The text follows ">" at the start of the match, so it begins one character on.
    const from = text.index! + 1;
    out += `${html.slice(at, from)}<span data-sample="">${text[1]}</span>`;
    at = from + text[1]!.length;
  }
  return (out + html.slice(at)).replaceAll(MARK_ON, '').replaceAll(MARK_OFF, '');
}

/**
 * How the builder draws what is empty and what is still an example (issue #235). Every colour is a token of the theme.
 * It goes into the document of the preview alone, and never into a download.
 */
export const MARKS_CSS = `
/* A line that is still an example, or the mark of what is empty, is told from the visitor's own words by a dotted line
   under it, in the muted colour of its band. */
[data-sample] { text-decoration-line: underline; text-decoration-style: dotted; text-decoration-color: var(--muted); text-decoration-thickness: max(1px, 0.06em); text-underline-offset: 0.2em; }
.ui-band-dark [data-sample] { text-decoration-color: var(--on-dark-soft); }
/* A card on the dark band is a piece of a page band, and its lines take the muted colour of a page band. */
.ui-band-dark .ui-card [data-sample], .ui-band-dark .ui-form-card [data-sample] { text-decoration-color: var(--muted); }
/* The announcement line of the reference header stands on the action colour, where the muted colour is under 3:1: its mark takes the colour of its words. */
.s-header-1-announcement[data-sample] { text-decoration-color: var(--on-action); }

/* A photo slot left empty in the builder (issue #235, decision C). The grey photo of a download is there, and gives the
   slot its shape; the page shows in its place a quiet slot: the tint of the theme, a thin line, and one short line of
   words in the muted colour, which the renderer writes into data-ph-word. A slot narrower than the line needs, such as
   a round avatar or a logo, shows no line. A layout that lays something over its slot takes the line away with a rule
   of its own. On the dark band the slot keeps the colour of the band, because the words of that band are drawn for it;
   a card on the dark band is a piece of a page band, and its slot takes the tint again. */
.ui-photo-placeholder { position: relative; display: block; overflow: hidden; background: var(--tint); box-shadow: inset 0 0 0 var(--border-w) var(--line); color: var(--muted); container-type: inline-size; }
.ui-photo-placeholder > img, .ui-photo-placeholder > picture, .ui-photo-placeholder > picture > img { visibility: hidden; }
.ui-photo-placeholder::after { content: attr(data-ph-word); position: absolute; inset: 0; display: grid; place-items: center; padding: var(--pad-item); font-size: var(--text-sm); text-align: center; text-wrap: balance; pointer-events: none; }
@container (max-width: 10rem) {
  .ui-photo-placeholder::after { content: none; }
}
.ui-band-dark .ui-photo-placeholder { background: var(--dark); box-shadow: inset 0 0 0 var(--border-w) var(--on-dark-15); color: var(--on-dark-soft); }
.ui-band-dark .ui-card .ui-photo-placeholder { background: var(--tint); box-shadow: inset 0 0 0 var(--border-w) var(--line); color: var(--muted); }
`;

/**
 * What a layout wrote for the builder, with every photo slot that shows a placeholder photo wrapped in the quiet slot
 * of the builder. The wrapper takes the class of the photo, so the layout's rules for the slot give the wrapper its
 * place and its shape, and the grey photo inside only gives it its height. `placeholder` says whether a file is a
 * placeholder photo.
 */
export function quietPlaceholders(html: string, placeholder: (file: string) => boolean, words: string): string {
  const said = words.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const attribute = (tag: string, name: string): string => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
  let out = '';
  let at = 0;
  for (;;) {
    const found = [/<picture(?=[\s/>])/, /<img(?=[\s/>])/].map((one) => html.slice(at).search(one)).filter((offset) => offset !== -1).map((offset) => at + offset);
    const start = found.length === 0 ? -1 : Math.min(...found);
    if (start === -1) break;
    const end = endOfTag(html, start);
    if (end === -1) break;
    const tag = html.slice(start, end + 1);
    const picture = html.startsWith('<picture', start);
    // The photo of a picture is the image inside it: a source names files too, and the image says which shape is drawn on a desk.
    const image = picture ? html.indexOf('<img', end) : start;
    const imageEnd = picture && image !== -1 ? endOfTag(html, image) : end;
    const close = picture ? html.indexOf('</picture>', end) : -1;
    const photo = picture && imageEnd !== -1 && imageEnd < (close === -1 ? Infinity : close) ? html.slice(image, imageEnd + 1) : tag;
    const stop = picture ? (close === -1 ? end + 1 : close + '</picture>'.length) : end + 1;
    const file = attribute(photo, 'src').replace(/&amp;/g, '&');
    const class_ = attribute(tag, 'class');
    if (/\bui-photo\b/.test(class_) && file !== '' && placeholder(file)) {
      out += `${html.slice(at, start)}<span class="${class_} ui-photo-placeholder" data-ph-word="${said}" role="img" aria-label="${said}">${html.slice(start, stop)}</span>`;
    } else out += html.slice(at, stop);
    at = stop;
  }
  return out + html.slice(at);
}
