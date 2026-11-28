// The inbox (Task 4.9): every design a client sent, the newest first, one row for each. It is one table with its
// roles said out loud: from 60rem a column for each field, and below that each row is a card, so a phone never
// scrolls the page sideways. Everything a row shows comes from what the server answered (J.2), and is drawn as text.
//
// Two links in a row, and both stay in this tool: the business name opens the design, and "View template" opens its
// demo in a new tab. The address of either holds the design's id, which is text like any other the server sent.
import { getTheme } from '../site/themes';
import type { InboxRow } from './api';
import { StatusBadge } from './StatusBadge';

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const WHEN_IN_FULL = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short' });

const moment = (iso: string | null): Date | undefined => {
  if (iso === null) return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/** When a design arrived, as "28 Nov, 14:05" in the clock of whoever reads it. Nothing for a text that is no moment. */
export function arrived(iso: string | null): string {
  const date = moment(iso);
  return date ? WHEN.format(date) : '';
}

/** A theme's name as a person knows it; its id when the page has not heard of it. */
export function themeName(id: string): string {
  return getTheme(id)?.name ?? id;
}

/** The page of one design in this tool, from its id. */
export const designPage = (id: string): string => `/admin/designs/${encodeURIComponent(id)}`;

/** The headings of the table, and what each is called on a card. */
const HEADS = ['Arrived', 'Business', 'Contact', 'Town', 'Theme', 'Status', 'Paid', 'Demo'] as const;

function DesignRow({ row }: { row: InboxRow }) {
  const page = designPage(row.id);
  const name = row.businessName.trim() || row.contactName.trim() || 'A design with no name yet';
  const when = moment(row.submittedAt);
  return (
    <tr role="row" class="a-row">
      <td role="cell" data-label={HEADS[0]} class="a-when">
        {when ? <time datetime={row.submittedAt ?? undefined} title={WHEN_IN_FULL.format(when)}>{arrived(row.submittedAt)}</time> : 'Not sent'}
      </td>
      <td role="cell" data-label={HEADS[1]}>
        <a class="a-name" href={page}>
          {name}
        </a>
      </td>
      <td role="cell" data-label={HEADS[2]}>
        <span class="a-stack">
          {row.contactName}
          {row.email ? <span class="a-sub">{row.email}</span> : null}
        </span>
      </td>
      <td role="cell" data-label={HEADS[3]}>{row.town}</td>
      <td role="cell" data-label={HEADS[4]}>{themeName(row.theme)}</td>
      <td role="cell" data-label={HEADS[5]}>
        <StatusBadge value={row.status} />
      </td>
      <td role="cell" data-label={HEADS[6]}>
        <StatusBadge value={row.paidStatus} kind="paid" />
      </td>
      <td role="cell" data-label={HEADS[7]}>
        <a class="a-demo-link" href={`${page}/demo?v=${row.currentVersion}`} target="_blank" rel="noopener">
          View template
        </a>
      </td>
    </tr>
  );
}

/**
 * The inbox. `empty` is the one sentence shown when there is no row, which the page writes for the filter and the
 * search term of the moment.
 */
export function InboxTable({ rows, empty }: { rows: InboxRow[]; empty: string }) {
  return (
    <div class="a-table">
      <table class="a-inbox" role="table" aria-label="The inbox">
        <thead role="rowgroup">
          <tr role="row">
            {HEADS.map((head) => (
              <th key={head} role="columnheader" scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.length === 0 ? (
            <tr role="row" class="a-row-empty">
              <td role="cell" colSpan={HEADS.length} class="a-empty">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => <DesignRow key={row.id} row={row} />)
          )}
        </tbody>
      </table>
    </div>
  );
}

/** The styles of the inbox. Tokens only, as everywhere. */
export const INBOX_CSS = `
.a-table{border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface);overflow:hidden}
.a-inbox{width:100%;border-collapse:collapse;font-size:var(--text-sm);color:var(--body)}
.a-inbox th,.a-inbox td{text-align:start;vertical-align:middle;padding:.5rem .75rem;border-block-end:var(--border-w) var(--border-style) var(--line)}
.a-inbox tr:last-child td{border-block-end:0}
.a-inbox th{background:var(--tint);color:var(--muted);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);white-space:nowrap}
.a-inbox th:first-child,.a-inbox td:first-child{padding-inline-start:1rem}
.a-row:hover,.a-row:focus-within{background:var(--tint)}
.a-when{white-space:nowrap;color:var(--muted);font-variant-numeric:tabular-nums}
.a-name{display:inline-flex;align-items:center;min-height:var(--tap-min);color:var(--ink);font-weight:var(--weight-medium);text-decoration:underline;text-decoration-color:var(--line-strong);text-underline-offset:.2em}
.a-name:hover{text-decoration-color:currentColor}
.a-sub{display:block;color:var(--muted);font-size:var(--text-xs)}
.a-demo-link{display:inline-flex;align-items:center;min-height:var(--tap-min);padding-inline:.2rem;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em;white-space:nowrap}
.a-empty{padding:var(--space-gap) 1rem;color:var(--muted)}
.a-busy .a-table{opacity:.6}
@media (max-width:59.99rem){
.a-inbox thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.a-inbox,.a-inbox tbody{display:block}
.a-row{display:block;padding:.25rem 1rem .6rem;border-block-end:var(--border-w) var(--border-style) var(--line)}
.a-row:last-child{border-block-end:0}
.a-row:hover,.a-row:focus-within{background:var(--surface)}
.a-row td{display:grid;grid-template-columns:4.75rem minmax(0,1fr);column-gap:.5rem;padding:.15rem 0;border:0}
.a-row td:first-child{padding-block-start:.5rem}
.a-row td:last-child{padding-block-end:.25rem}
.a-row td::before{content:attr(data-label);padding:.35rem 0 .25rem;color:var(--muted);font-size:var(--text-xs);font-weight:var(--weight-medium);line-height:var(--leading-snug)}
.a-row td > *{min-width:0}
.a-row .a-stack{overflow-wrap:anywhere}
.a-row .a-sub{display:block;margin:0;font-size:var(--text-sm)}
.a-row .a-badge{justify-self:start;align-self:center}
.a-row .a-name{align-self:start}
}
`;
