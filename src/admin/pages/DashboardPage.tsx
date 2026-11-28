// The dashboard (Task 4.9): `/admin`, the five counts and the inbox under them. It sits in the shell of Task 4.8, which
// asks who is signed in before it draws anything; a call of its own that answers 401 or 403 sends to the login page.
//
// What the inbox shows is kept in the address (`/admin?status=new&q=…&page=2`), so a filter can be kept and come back.
// Whatever the server answered, and whatever was typed in the search, is drawn as text.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { ApiError } from '../../shared/api';
import { listDesigns, overview, type InboxRow, type OverviewCounts } from '../api';
import { INBOX_CSS, InboxTable } from '../InboxTable';
import { BADGE_CSS } from '../StatusBadge';

/** What the inbox shows: a status (empty for every design), a search term and a page. `not_downloaded` is the card of the approved designs that were never downloaded. */
export interface Filter {
  status: string;
  q: string;
  page: number;
}

/** The five cards: what the overview counts (J.2), the name the plan gives, and the filter the card stands for. */
export const CARDS: [keyof OverviewCounts, string, string][] = [
  ['new', 'New', 'new'],
  ['inReview', 'In review', 'in_review'],
  ['changesRequested', 'Changes requested', 'changes_requested'],
  ['approved', 'Approved', 'approved'],
  ['notDownloaded', 'Not downloaded yet', 'not_downloaded'],
];
const EVERY_STATUS = ['', ...CARDS.map((one) => one[2])];
/** How a search says what it looked through: "among the new designs". */
const AMONG: Record<string, string> = { new: 'new designs', in_review: 'designs in review', changes_requested: 'designs with changes requested', approved: 'approved designs', not_downloaded: 'approved designs not downloaded yet' };
const NONE_YET: Record<string, string> = { new: 'No design is new right now.', in_review: 'No design is in review right now.', changes_requested: 'No design has changes requested right now.', approved: 'No design is approved right now.', not_downloaded: 'Every approved design has been downloaded.' };

/** What is said when the inbox is empty: with a search term, the term itself, as text. */
export function NO_MATCH(term: string, status: string): string {
  if (term) return `No designs match “${term}”${status ? ` among the ${AMONG[status] ?? 'designs'}` : ''}.`;
  return NONE_YET[status] ?? 'No design has been sent yet. They will be listed here as clients send them.';
}

/**
 * Whether the server answered 401 or 403, which says the session is gone: the page sends to the login page, as the
 * shell does. Anything else is left to the page to put into its own words.
 */
export function signInAgain(error: unknown): boolean {
  if (!(error instanceof ApiError) || (error.status !== 401 && error.status !== 403)) return false;
  location.replace('/admin/login');
  return true;
}

/** One sentence, which a person understands, for a way the server answered other than well (J.3). The code decides the words. */
export function asked(error: unknown, what: string): string {
  if (error instanceof ApiError && error.code === 'too-many') return `We asked the server for ${what} too often in a minute, so wait a moment and try again.`;
  if (error instanceof ApiError && error.status === 400) return `The address of this page asks for ${what} in a way the server does not read, so it cannot be shown.`;
  return `We could not load ${what} just now. Check your connection and try again.`;
}

/** What the address asks the inbox to show. Anything it does not say, or says wrongly, is left out. */
function readAddress(): Filter {
  const params = new URLSearchParams(location.search);
  const status = params.get('status') ?? '';
  const page = Number(params.get('page'));
  return {
    status: EVERY_STATUS.includes(status) ? status : '',
    q: (params.get('q') ?? '').trim().slice(0, 200),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

/** The address that asks for a filter: nothing in it for what is left out. */
function address(at: Filter): string {
  const params = new URLSearchParams();
  if (at.status) params.set('status', at.status);
  if (at.q) params.set('q', at.q);
  if (at.page > 1) params.set('page', String(at.page));
  const search = params.toString();
  return search ? `/admin?${search}` : '/admin';
}

/** A page of the inbox. */
interface Page {
  designs: InboxRow[];
  page: number;
  pages: number;
}

const PAGE_SIZE = 50;

/**
 * The approved designs that were never downloaded, a page of them. The inbox route filters by status alone (J.2), so
 * the choice is made here from the pages it answers for `approved`. Forty pages hold two thousand approved designs;
 * past that, the card shows the first two thousand rather than ask for ever.
 */
async function notDownloaded(page: number): Promise<Page> {
  const found: InboxRow[] = [];
  let pages = 0;
  for (let at = 1; at <= 40 && at > pages; at++) {
    const answer = await listDesigns({ status: 'approved', page: at });
    found.push(...answer.designs.filter((one) => one.downloadCount === 0));
    pages = answer.pages;
  }
  const last = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const number = Math.min(page, last);
  return { designs: found.slice((number - 1) * PAGE_SIZE, number * PAGE_SIZE), page: number, pages: last };
}

/** Whether a click on a link is the ordinary one, which the page answers itself; any other is left to the browser. */
const plain = (event: TargetedEvent<HTMLAnchorElement, MouseEvent>): boolean => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);

/** The five counts, each a link that filters the inbox. The card that is the filter of the moment says so. */
export function CountCards({ counts, active, go }: { counts: OverviewCounts; active?: string; go?(status: string): void }) {
  return (
    <nav class="a-cards" aria-label="Filter the inbox">
      {CARDS.map(([count, name, filter]) => (
        <a
          key={filter}
          class="a-card"
          href={`/admin?status=${filter}`}
          aria-current={active === filter ? 'true' : undefined}
          onClick={(event) => {
            if (!plain(event)) return;
            event.preventDefault();
            go?.(filter);
          }}
        >
          <h2 class="a-card-name">{name}</h2>
          <p class="a-card-count">{counts[count]}</p>
        </a>
      ))}
    </nav>
  );
}

function Pager({ filter, number, pages, go }: { filter: Filter; number: number; pages: number; go(next: Filter): void }) {
  const step = (to: number) => (event: TargetedEvent<HTMLAnchorElement, MouseEvent>) => {
    if (!plain(event)) return;
    event.preventDefault();
    go({ ...filter, page: to });
  };
  return (
    <nav class="a-pager" aria-label="Pages of the inbox">
      {number > 1 ? (
        <a class="ui-btn ui-btn-secondary" href={address({ ...filter, page: number - 1 })} rel="prev" onClick={step(number - 1)}>
          Previous
        </a>
      ) : (
        <span class="ui-btn ui-btn-secondary" aria-disabled="true">
          Previous
        </span>
      )}
      <p class="a-lede">Page {number} of {pages}</p>
      {number < pages ? (
        <a class="ui-btn ui-btn-secondary" href={address({ ...filter, page: number + 1 })} rel="next" onClick={step(number + 1)}>
          Next
        </a>
      ) : (
        <span class="ui-btn ui-btn-secondary" aria-disabled="true">
          Next
        </span>
      )}
    </nav>
  );
}

/**
 * The page. The counts are asked for once; the inbox is asked for again for each change of the filter, and an answer
 * that comes after a newer question is left alone, so the page never shows a list that is not the one it asked for last.
 */
export function DashboardPage() {
  const [filter, setFilter] = useState<Filter>(readAddress);
  const [counts, setCounts] = useState<OverviewCounts | undefined>(undefined);
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [where, setWhere] = useState({ number: 1, pages: 1 });
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [term, setTerm] = useState(filter.q);
  /** The filter of the moment, for work that starts later: a search typed, a page asked for. */
  const current = useRef(filter);
  current.current = filter;
  const latest = useRef(0);
  const typing = useRef(0);

  useEffect(() => {
    overview().then(
      (answer) => setCounts(answer.counts),
      (error: unknown) => {
        if (!signInAgain(error)) setNotice(asked(error, 'the counts'));
      },
    );
    // Back and Forward: the address says what is shown.
    const back = (): void => {
      const at = readAddress();
      setTerm(at.q);
      setFilter(at);
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      window.clearTimeout(typing.current);
    };
  }, []);

  const load = async (at: Filter): Promise<void> => {
    const mine = ++latest.current;
    setBusy(true);
    try {
      const answer = at.status === 'not_downloaded' ? await notDownloaded(at.page) : await listDesigns({ ...(at.status ? { status: at.status } : {}), ...(at.q ? { q: at.q } : {}), page: at.page });
      if (mine !== latest.current) return;
      setRows(answer.designs);
      setWhere({ number: answer.page, pages: answer.pages });
      setNotice('');
      setBusy(false);
    } catch (error) {
      if (mine !== latest.current) return;
      setBusy(false);
      if (!signInAgain(error)) setNotice(asked(error, 'the inbox'));
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const go = (next: Filter): void => {
    history.pushState(null, '', address(next));
    setFilter(next);
  };

  /** The search is asked for a moment after the last key, so that a word is not a request a letter. */
  const type = (value: string): void => {
    setTerm(value);
    window.clearTimeout(typing.current);
    typing.current = window.setTimeout(() => {
      const next = { ...current.current, q: value.trim().slice(0, 200), page: 1 };
      if (next.q !== current.current.q || next.page !== current.current.page) go(next);
    }, 300);
  };
  const search = (event: TargetedEvent<HTMLFormElement>): void => {
    event.preventDefault();
    window.clearTimeout(typing.current);
    const next = { ...current.current, q: term.trim().slice(0, 200), page: 1 };
    if (next.q !== current.current.q || next.page !== current.current.page) go(next);
  };

  const empty = busy && rows.length === 0 ? 'Loading the inbox…' : NO_MATCH(filter.q, filter.status);
  return (
    <div class={`a-page a-dashboard${busy ? ' a-busy' : ''}`}>
      <style>{`${BADGE_CSS}${INBOX_CSS}${TOOL_CSS}${DASHBOARD_CSS}`}</style>
      <header class="a-head">
        <h1>Dashboard</h1>
        <p class="a-lede">Every design a client sent, the newest first. Choose a count to see only those designs.</p>
      </header>
      {counts ? <CountCards counts={counts} active={filter.status} go={(status) => go({ ...filter, status: filter.status === status ? '' : status, page: 1 })} /> : null}
      <section class="a-block" aria-labelledby="a-inbox-heading">
        <div class="a-toolbar">
          <h2 id="a-inbox-heading" class="a-title">
            Inbox
          </h2>
          <form class="a-search" role="search" onSubmit={search}>
            <div class="ui-field">
              <label for="a-search">Search</label>
              <input
                id="a-search"
                type="search"
                placeholder="Name, email, business or id"
                autocomplete="off"
                value={term}
                onInput={(event) => type((event.currentTarget as HTMLInputElement).value)}
              />
            </div>
          </form>
          <div class="ui-field a-filter">
            <label for="a-status">Status</label>
            <select id="a-status" value={filter.status} onChange={(event) => go({ ...filter, status: event.currentTarget.value, page: 1 })}>
              <option value="">All statuses</option>
              {CARDS.map(([_, name, status]) => (
                <option key={status} value={status}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {notice ? (
          <p class="a-alert" role="alert">
            {notice}{' '}
            <button type="button" class="a-retry" onClick={() => void load(current.current)}>
              Try again
            </button>
          </p>
        ) : null}
        <InboxTable rows={rows} empty={empty} />
        {where.pages > 1 || where.number > 1 ? <Pager filter={filter} number={where.number} pages={where.pages} go={go} /> : null}
      </section>
    </div>
  );
}

/** What the pages of the panel share (Task 4.9): headings of a tool and not of a site, and controls drawn compact and with an edge. Tokens only, as everywhere. */
export const TOOL_CSS = `
.a-page h1{margin:0;font-family:var(--font-body);font-size:var(--text-xl);font-weight:var(--weight-bold);letter-spacing:0;line-height:var(--leading-snug);text-transform:none}
.a-page .ui-field input,.a-page .ui-field select,.a-page .ui-field textarea{border-radius:8px}
.a-page .ui-btn{border-radius:8px;min-height:var(--tap-min);padding:.5rem .95rem;font-weight:var(--weight-medium);text-decoration:none;text-transform:none}
.a-page .ui-btn-secondary{border:var(--border-w) var(--border-style) var(--input-border);background:var(--surface)}
.a-page .ui-btn-secondary:hover{background:var(--tint)}
.a-page .ui-btn[aria-disabled="true"]{border-color:var(--line);color:var(--muted);background:var(--surface);cursor:default}
/* A button that is switched off is drawn as one, on every page of the panel: quieter, and with the usual sign of a control that is off. Nothing else changes, so it keeps its place and its shape. */
.a-page .ui-btn:disabled{opacity:.55;cursor:not-allowed}
.a-lede{margin:0;color:var(--muted);font-size:var(--text-sm)}
`;

/** The styles of the dashboard. */
const DASHBOARD_CSS = `
.a-page{display:grid;gap:var(--space-gap);align-content:start}
.a-head{display:grid;gap:.2rem}
.a-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem}
.a-card{display:grid;grid-template-rows:auto minmax(0,1fr);gap:.1rem;min-height:var(--tap-min);padding:.7rem .9rem;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface);color:var(--ink);text-decoration:none;transition:border-color .15s,box-shadow .15s}
.a-card:hover{border-color:var(--line-strong);box-shadow:var(--shadow-sm)}
.a-card[aria-current="true"]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.a-card:last-child:nth-child(odd){grid-column:1 / -1}
.a-card-name{margin:0;font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);line-height:var(--leading-snug);color:var(--muted)}
.a-card-count{margin:0;align-self:end;font-family:var(--font-body);font-size:2rem;font-weight:var(--weight-bold);line-height:1.15;color:var(--ink);font-variant-numeric:tabular-nums}
.a-block{display:grid;gap:.6rem}
.a-toolbar{display:flex;flex-wrap:wrap;align-items:end;gap:.6rem}
.a-title{margin:0;margin-inline-end:auto;align-self:center;font-family:var(--font-body);font-size:var(--text-base);font-weight:var(--weight-bold);line-height:var(--leading-snug)}
.a-search{flex:1 1 12rem;max-width:22rem}
.a-filter{flex:1 1 10rem;max-width:14rem}
.a-alert{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;margin:0;padding:.7rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
.a-retry{min-height:var(--tap-min);padding:0 .6rem;border-radius:8px;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em}
.a-pager{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:.6rem var(--space-gap)}
@media (min-width:40rem) and (max-width:59.99rem){
.a-cards{grid-template-columns:repeat(6,minmax(0,1fr))}
.a-card{grid-column:span 2}
.a-card:nth-child(4),.a-card:nth-child(5),.a-card:last-child:nth-child(odd){grid-column:span 3}
}
@media (max-width:30rem){
.a-filter{max-width:none}
}
@media (min-width:60rem){
.a-cards{grid-template-columns:repeat(5,minmax(0,1fr))}
.a-card:last-child:nth-child(odd){grid-column:auto}
}
`;
