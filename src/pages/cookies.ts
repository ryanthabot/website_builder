import type { ActiveTool } from '../site/consent/banner';
import { SERVER_COOKIES } from '../shared/cookies';

/**
 * The table of every cookie, for the owner's Cookie policy page (Task 3.11). It is never typed by hand: it is written
 * from the tools that are switched on and from `SERVER_COOKIES`, the list the server sets its own cookie from
 * (Task 4.6), so the page cannot drift from what the site does.
 *
 * It has the shape of the table a client site makes (Appendix N.2), so the two read as one family: the same caption,
 * the same four columns, a row for `consent` and for each tool when one is on, then a row for each cookie the server
 * sets. A client site sets none, so there the last group is empty.
 */

/** One line of the table. A tool sets no cookie: it is listed because it still learns something about what a visitor does. */
export interface CookieRow {
  /** The cookie's name. Null for a tool, which stores nothing on the device under a name of its own. */
  name: string | null;
  /** The tool this line is about, when it is one. */
  tool?: ActiveTool;
  /** What it is for, in a sentence. */
  purpose: string;
  /** Needed, or statistics. */
  kind: string;
  /** For a person: "12 hours". */
  lasts: string;
}

/** What the Cookie policy says of its table, in the words that depend on what is switched on. They are interface text. */
export const COOKIE_TEXT = {
  /** With no tool on: a visitor gets no cookie at all. */
  none: 'No statistics tool is switched on, so this website sets no cookie for a visitor. The only cookie is the one that keeps an administrator signed in, and only an administrator who signs in gets it.',
  /** The consent cookie. The script stores a no as well as a yes, so the row says so. */
  consent: { purpose: 'Remembers the choice you made, yes or no.', kind: 'Needed, to remember your choice', lasts: 'One year' },
  /** A tool. It sets no cookie, but it counts visits, so it is asked for. */
  tool: { kind: 'Statistics', lasts: 'Nothing is stored on your device' },
  /** The cookies the server sets: an administrator's session, which a visitor never gets. */
  server: { kind: 'Needed, to keep an administrator signed in' },
};

/**
 * The rows of the table: one for `consent` when a tool is on, then one for each tool, then one for each of
 * `SERVER_COOKIES`. With no tool on, only the server's cookies are left.
 */
export function cookieTable({ tools = [] }: { tools?: ActiveTool[] }): CookieRow[] {
  return [
    ...(tools.length ? [{ name: 'consent', ...COOKIE_TEXT.consent }] : []),
    ...tools.map((tool): CookieRow => ({ name: null, tool, purpose: tool.stores, ...COOKIE_TEXT.tool })),
    ...SERVER_COOKIES.map((cookie): CookieRow => ({ name: cookie.name, purpose: cookie.purpose, ...COOKIE_TEXT.server, lasts: cookie.lasts })),
  ];
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** What each column is called, in the order of the rows. */
const COLUMNS = ['Cookie', 'What it is for', 'Kind', 'How long it lasts'] as const;

/** The first cell of a row: the cookie's name in code, or, for a tool, that it sets none and which tool it is. */
const firstCell = (row: CookieRow): string => (row.name === null ? `none (${esc(row.tool?.name ?? '')})` : `<code>${esc(row.name)}</code>`);

/**
 * A cell with the name of its column above its value. The name is shown only where the table is stacked, on a phone
 * (styles.css): there each cell stands under the one before it, and without its name a value would say nothing.
 */
const cell = (name: string, value: string): string => `<td role="cell"><span class="pg-cell-name">${name}</span>${value}</td>`;

/**
 * The table as the page shows it. It sits in the box a table of the owner's pages always sits in (`pg-table`, O.5): the
 * box scrolls inside the column and takes the keyboard, so a wide table never widens the page and a visitor who cannot
 * use a touch screen can scroll it too. Below 560px the box has nothing to scroll: the table is stacked there, each row
 * a block and each cell under its own name. The roles are written out because that stacking changes how the rows and
 * the cells are displayed, and a table that is laid out in blocks keeps its meaning for a screen reader by them alone.
 */
export function cookieTableHtml(rows: CookieRow[]): string {
  return [
    '<div class="pg-table" role="region" aria-label="Table" tabindex="0">',
    '<table class="pg-table-stacked" role="table">',
    '  <caption>Cookies this website sets</caption>',
    `  <thead role="rowgroup"><tr role="row">${COLUMNS.map((name) => `<th scope="col" role="columnheader">${name}</th>`).join('')}</tr></thead>`,
    `  <tbody role="rowgroup">${rows.map((row) => `<tr role="row">${[firstCell(row), esc(row.purpose), esc(row.kind), esc(row.lasts)].map((value, at) => cell(COLUMNS.at(at)!, value)).join('')}</tr>`).join('')}</tbody>`,
    '</table>',
    '</div>',
  ].join('\n');
}
