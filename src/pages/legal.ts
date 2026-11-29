import type { Site } from '../../content/site';
import { BANNER_TEXT, type ActiveTool } from '../site/consent/banner';
import { COOKIE_TEXT, cookieTable, cookieTableHtml } from './cookies';
import { dayWord } from './home';
import { prose } from './render';
import { need, type MarkdownFile } from './read';

/**
 * The five legal pages of the owner's own site (Task 3.11): what each must cover, and how the build turns the Markdown
 * of content/legal/ into the text of a page. A client site's four pages are made from templates instead (Appendix N);
 * the table of cookies is the same shape on both.
 */

/** What each page must say, copied from Appendix N.4. The list is the owner's and the lawyer's to change: when they do, each page's first line changes with it. */
export const LEGAL_POINTS: Record<'privacy' | 'terms' | 'service-agreement' | 'cookies' | 'accessibility', string[]> = {
  privacy: ['who-we-are', 'what-we-collect', 'how-it-is-collected', 'why-it-is-used', 'cookies', 'who-carries-it', 'how-long-it-is-kept', 'what-is-never-done', 'your-rights', 'security', 'changes', 'contact'],
  terms: ['what-the-service-is', 'who-may-use-it', 'your-private-link', 'your-content', 'acceptable-use', 'no-guarantee', 'who-is-responsible', 'what-belongs-to-whom', 'other-websites', 'changes', 'which-law', 'contact'],
  'service-agreement': ['what-you-buy', 'what-is-included', 'what-is-not-included', 'the-clients-part', 'price-and-payment', 'changes-and-revisions', 'approval', 'the-timeline', 'cancelling-and-refunds', 'who-owns-the-finished-site', 'the-library-and-its-licences', 'promises-and-limits', 'privacy', 'ending-the-agreement', 'which-law', 'contact'],
  cookies: ['what-a-cookie-is', 'every-cookie', 'your-choice', 'changing-your-choice', 'removing-cookies', 'do-not-track', 'contact'],
  accessibility: ['our-aim', 'what-we-do', 'the-standard', 'if-something-is-difficult', 'how-we-respond', 'known-limits', 'when-it-was-checked', 'contact'],
};

/** The comment a legal page opens with, on its first line of text: `<!-- covers: who-we-are, what-we-collect -->`. The build takes it off. */
const COVERS = /^<!--\s*covers:\s*([\s\S]*?)\s*-->/;
/** Where content/legal/cookies.md holds the place of the table of every cookie. The build writes the table there. */
const TABLE = '<!-- cookies:table -->';
const TOKEN = /\{\{(\w+)\}\}/g;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const KEYS = Object.keys(LEGAL_POINTS).join(', ');

/**
 * Fills every `{{token}}` of a page with the owner's detail of that name, from content/site.ts. A token that file does
 * not have stops the build: it is never left as it is, and never replaced by nothing.
 */
export function fillTokens(text: string, site: Site, file = 'A legal page'): string {
  return text.replace(TOKEN, (_whole, key: string) => {
    const value = site[key as keyof Site];
    if (typeof value !== 'string') throw new Error(`${file} asks for "{{${key}}}", which content/site.ts does not have as a text. The details a page may use are ${Object.keys(site).filter((name) => typeof site[name as keyof Site] === 'string').join(', ')}.`);
    return value;
  });
}

/**
 * The builder's site has five legal pages, linked from the footer of every page and from its send step. A missing one
 * stops the build there, and not at a link that leads nowhere.
 */
export function checkLegalPages(legal: MarkdownFile[]): void {
  for (const name of Object.keys(LEGAL_POINTS)) {
    if (!legal.some((page) => page.name === name)) throw new Error(`content/legal/${name}.md is not there. The builder's site has these legal pages: ${Object.keys(LEGAL_POINTS).join(', ')}.`);
  }
}

/** The legal pages in the order of `LEGAL_POINTS`, which is the order the vision names them in: Privacy policy, Terms of use, Service agreement, Cookie policy, Accessibility statement. */
export function legalInOrder(legal: MarkdownFile[]): MarkdownFile[] {
  const rank = (page: MarkdownFile): number => {
    const at = Object.keys(LEGAL_POINTS).indexOf(page.name);
    return at === -1 ? Object.keys(LEGAL_POINTS).length : at;
  };
  return [...legal].sort((a, b) => rank(a) - rank(b));
}

/** What stands where cookies.md holds the table's place: a sentence from the tools that are on, then the table itself. Never typed by hand. */
function cookieSection(tools: ActiveTool[]): string {
  const lead = tools.length ? BANNER_TEXT.sentence(tools.map((tool) => tool.name)) : COOKIE_TEXT.none;
  return `<p>${lead}</p>\n${cookieTableHtml(cookieTable({ tools }))}`;
}

/** The day a page was last changed, as a person reads it, for the first line of its text. */
const updatedLine = (day: string): string => `<p class="pg-updated">Last updated on <time datetime="${day}">${dayWord(day)}</time>.</p>`;

/**
 * Each second-level heading of a legal page is one point of its list, in the order of the list, and it takes the
 * point's name as its id: a visitor can jump to any point, and the list is the page's table of contents. A heading
 * with no point, or a point with no heading, stops the build.
 */
function withPoints(html: string, file: string, points: string[]): string {
  let at = 0;
  const marked = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_whole, text: string) => {
    const id = points[at++];
    if (id === undefined) throw new Error(`${file} has a heading with no point of its list: "${text}", after "${points.at(-1)}".`);
    return `<h2 id="${id}">${text}</h2>`;
  });
  if (at !== points.length) throw new Error(`${file} names ${points.length} points in its first line and has ${at} second-level headings. Each point is one heading, in the order of the list.`);
  return marked;
}

/**
 * The text of a legal page, between its title and its footer. `page` is a file of content/legal/.
 *
 * - Its first line names the points it covers, and they are exactly the points of its list, in their order. That
 *   comment is taken off here: written in a Markdown file, it would otherwise be shown as text (O.3).
 * - Every `{{token}}` is filled from content/site.ts.
 * - On the Cookie policy page, `<!-- cookies:table -->` gives way to the table, written from the tools that are on
 *   and from `SERVER_COOKIES`. It is written after the Markdown around it is turned into HTML, as the table is markup
 *   of the build's own and no text of the owner's.
 * - The first line says when the page was last changed, from its `updated` day.
 */
export function legalBody(page: MarkdownFile, site: Site, tools: ActiveTool[] = []): string {
  const points = LEGAL_POINTS[page.name as keyof typeof LEGAL_POINTS];
  const file = `content/legal/${page.name}.md`;
  if (!points) throw new Error(`${file} is not one of the legal pages: ${KEYS}. To add one, add its points to LEGAL_POINTS in src/pages/legal.ts and name them in the page's first line.`);
  const covered = COVERS.exec(page.body)?.[1]!.split(',').map((point) => point.trim()) ?? [];
  if (covered.join(',') !== points.join(',')) {
    throw new Error(`${file} must open with <!-- covers: ${points.join(', ')} -->, on its first line of text. ${covered.length ? `It names ${covered.join(', ')}.` : 'Its first line names none.'}`);
  }
  const day = need(page, 'updated');
  if (!DAY.test(day)) throw new Error(`${file}: "updated" must be a day, YYYY-MM-DD. It is "${day}".`);
  const text = fillTokens(page.body.replace(COVERS, ''), site, file);
  const holds = text.split(TABLE).length === 2;
  if (page.name === 'cookies' && !holds) throw new Error(`${file} must hold ${TABLE} once, where the table of every cookie goes.`);
  if (page.name !== 'cookies' && text.includes(TABLE)) throw new Error(`${file} holds ${TABLE}. Only content/legal/cookies.md does: the table of every cookie belongs to the Cookie policy.`);
  const [before = '', after = ''] = text.split(TABLE);
  const html = [prose(before!.trim()), page.name === 'cookies' ? cookieSection(tools) : '', prose(after.trim())].filter(Boolean).join('\n');
  return `${updatedLine(day)}\n${withPoints(html, file, points)}`;
}
