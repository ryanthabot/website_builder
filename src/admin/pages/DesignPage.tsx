// The page of one design (Task 4.10): `/admin/designs/:id`, with `?version=N` for a version that is not the current
// one. On the left the design in a frame, as a visitor sees it; on the right who the client is, the status, the tabs
// Summary, Photos and Conversation, and the two boxes.
//
// It sits in the shell of Task 4.8, which asks who is signed in before it draws anything. A call of its own that
// answers 401 or 403 sends to the login page; a design the server does not hold is said so in the page's own words.
//
// The token of the client's private link comes in the answer of the server and goes nowhere but the clipboard, on the
// click of "Copy client link" alone (`clientLink`): into no address, no log and no store of the browser. A design's id
// in the address is text: it is sent as the route's parameter and shown nowhere. Everything else the server answered
// is drawn as text.
import { useEffect, useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { ApiError, photoUrl as storedPhoto } from '../../shared/api';
import { PreviewFrame } from '../../shared/preview/PreviewFrame';
import { DEVICE_WIDTHS } from '../../builder/controls/DeviceToggle';
import type { Device } from '../../builder/state';
import { getAdminDesign, patchDesign, type AdminDesign } from '../api';
import { Composer, sendMessage, Thread, type Visibility } from '../Conversation';
import { designPage } from '../InboxTable';
import { PhotosPanel, photosOf } from '../PhotosPanel';
import { nameOf, SummaryPanel } from '../SummaryPanel';
import { BADGE_CSS } from '../StatusBadge';
import { asked, signInAgain, TOOL_CSS } from './DashboardPage';

export type Tab = 'summary' | 'photos' | 'conversation';
const TABS: [Tab, string][] = [
  ['summary', 'Summary'],
  ['photos', 'Photos'],
  ['conversation', 'Conversation'],
];
const SIZES: [Device, string][] = [
  ['desktop', 'Desktop'],
  ['tablet', 'Tablet'],
  ['phone', 'Phone'],
];
/** The statuses a page may set. `approved` is the client's own action alone (J.2: 400 `not-by-admin`). */
const SETTABLE = ['new', 'in_review', 'changes_requested'];

/** How wide the demo is drawn, on the page of one design and on the demo page: as on a desk, a tablet or a phone (the builder's own widths). */
export function SizePicker({ size, onSize }: { size: Device; onSize(size: Device): void }) {
  return (
    <div class="a-sizes">
      <span class="a-sizes-name" id="a-sizes-name">
        Size
      </span>
      <div role="radiogroup" aria-labelledby="a-sizes-name">
        {SIZES.map(([one, name]) => (
          <label key={one}>
            <input type="radio" name="a-size" value={one} checked={size === one} onChange={() => onSize(one)} />
            {name}
          </label>
        ))}
      </div>
    </div>
  );
}

/** The styles of the size buttons: one segmented control with its label inside. Tokens only, as everywhere. */
export const SIZES_CSS = `
.a-sizes{display:inline-flex;align-items:stretch;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface);overflow:hidden}
.a-sizes-name{display:inline-flex;align-items:center;padding-inline:.8rem 0;font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.a-sizes [role="radiogroup"]{display:inline-flex}
.a-sizes label{display:inline-flex;align-items:center;gap:.35rem;min-height:var(--tap-min);padding:0 .8rem;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink);cursor:pointer}
.a-sizes label + label{border-inline-start:var(--border-w) var(--border-style) var(--line)}
.a-sizes label:has(input:checked){background:var(--tint)}
.a-sizes label:has(input:focus-visible){outline:3px solid var(--ink);outline-offset:-3px}
.a-sizes input{width:1rem;height:1rem;margin:0;accent-color:var(--ink)}
`;

/** One sentence, which a person understands, for a way the server answered other than well (J.3). The code decides the words. */
export function panelFailure(error: unknown, what: string): string {
  if (error instanceof ApiError && error.status === 404) return 'This design is no longer here. It may have been deleted.';
  return asked(error, what);
}

/** The client's private link, an address of this site alone; nothing when the server could not read it back. */
export function clientLink(token: string | null, origin: string): string | null {
  return token ? `${origin}/d/${encodeURIComponent(token)}` : null;
}

const typed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The way to the design as a full page, which opens in a new tab: a link of this tool alone, standing above the demo it opens. */
export function ViewTemplate({ id, shown }: { id: string; shown: number }) {
  return (
    <a class="ui-btn ui-btn-secondary" href={`${designPage(id)}/demo?v=${shown}`} target="_blank" rel="noopener">
      View template
    </a>
  );
}

/** Above the tabs: the design's name, who sent it, the two statuses and the client's link. These are on the page whatever tab is open, as the plan's first test reads them without opening one. */
export function DesignHead({ state, form, saved, saving, copy, notice, onChange, onCopy }: {
  state: AdminDesign;
  form: { status: string; paidStatus: string };
  /** "Saved" once a change was stored; nothing before. */
  saved: string;
  saving: boolean;
  /** What the last click of "Copy client link" came to, and the link itself only where the browser refused to copy it. */
  copy?: { said: string; link?: string };
  /** Why a change was not stored, in the page's own words. */
  notice?: string;
  onChange(body: { status?: string; paidStatus?: string }): void;
  onCopy(): void;
}) {
  const contact = state.contact ?? {};
  const current = state.design.currentVersion;
  const who = [typed(contact.name), typed(contact.town)].filter(Boolean).join(' · ');
  // Whether the client approved a version is said by the versions, where each one stands.
  const stand = `version ${current} is current`;
  const known = form.status === 'draft' || form.status === 'approved' || SETTABLE.includes(form.status);
  return (
    <header class="a-head">
      <div class="a-head-top">
        <h1 class="a-title">{nameOf(state)}</h1>
        <button type="button" class="ui-btn ui-btn-secondary" onClick={onCopy}>
          Copy client link
        </button>
      </div>
      <p class="a-lede">{[who, stand].filter(Boolean).join(' · ')}</p>
      <div class="a-controls">
        <div class="ui-field a-select">
          <label for="a-status">Status</label>
          <select id="a-status" value={form.status} onChange={(event) => onChange({ status: event.currentTarget.value })}>
            {form.status === 'draft' ? (
              <option value="draft" disabled>
                Draft (not sent)
              </option>
            ) : null}
            {form.status === 'approved' ? (
              <option value="approved" disabled>
                Approved by the client
              </option>
            ) : null}
            {!known ? (
              <option value={form.status} disabled>
                {form.status}
              </option>
            ) : null}
            <option value="new">New</option>
            <option value="in_review">In review</option>
            <option value="changes_requested">Changes requested</option>
          </select>
        </div>
        <div class="ui-field a-select">
          <label for="a-paid">Paid status</label>
          <select id="a-paid" value={form.paidStatus} onChange={(event) => onChange({ paidStatus: event.currentTarget.value })}>
            <option value="unpaid">Unpaid</option>
            <option value="deposit">Deposit paid</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>
      {saving || saved ? (
        <p class="a-saved" role="status">
          {saving ? 'Saving…' : saved}
        </p>
      ) : null}
      {copy ? (
        <p class="a-saved" role="status">
          {copy.said}
          {copy.link ? (
            <>
              <label class="a-hidden" for="a-link">
                Client link
              </label>
              <input id="a-link" class="a-link" readonly value={copy.link} onFocus={(event) => event.currentTarget.select()} />
            </>
          ) : null}
        </p>
      ) : null}
      {notice ? (
        <p class="a-alert" role="alert">
          {notice}
        </p>
      ) : null}
    </header>
  );
}

/** The tabs, as WAI-ARIA's pattern gives them: one chosen, the arrows moving between them, each naming the panel it shows. The tab "Photos" says how many are left to look at. */
export function Tabs({ tab, notOpened, go }: { tab: Tab; notOpened: number; go(tab: Tab): void }) {
  const look = notOpened > 0 ? String(notOpened) : '';
  const move = (event: TargetedEvent<HTMLButtonElement, KeyboardEvent>, at: number): void => {
    const last = TABS.length - 1;
    const to = event.key === 'ArrowRight' ? (at + 1) % TABS.length : event.key === 'ArrowLeft' ? (at + last) % TABS.length : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (to === -1) return;
    event.preventDefault();
    go(TABS[to]![0]);
    document.getElementById(`a-tab-${TABS[to]![0]}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="About this design" class="a-tabs">
      {TABS.map(([key, name], at) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`a-tab-${key}`}
          class="a-tab"
          aria-selected={tab === key}
          aria-controls={`a-panel-${key}`}
          tabIndex={tab === key ? 0 : -1}
          onClick={() => go(key)}
          onKeyDown={(event) => move(event, at)}
        >
          {name}
          {key === 'photos' && look ? (
            <>
              {' '}
              <span class="a-tab-count">
                {look}
                {/* On a phone the words are kept for a reader of the page and hidden from the eye, so that three tabs fit on the line. */}
                <span class="a-count-words"> to look at</span>
              </span>
            </>
          ) : null}
        </button>
      ))}
    </div>
  );
}

type Status = 'loading' | 'ready' | 'missing' | 'failed';

/** The words of the page when it cannot show the design. */
function NotOpen({ status, notice, retry }: { status: Exclude<Status, 'ready'>; notice: string; retry(): void }) {
  return (
    <div class="a-page a-not-open">
      <style>{`${TOOL_CSS}${DESIGN_CSS}`}</style>
      <h1>{status === 'missing' ? 'This design is not here' : status === 'failed' ? 'We could not open this design' : 'Dashboard'}</h1>
      {status === 'loading' ? (
        <p class="a-lede" role="status">
          We are opening this design…
        </p>
      ) : null}
      {status === 'missing' ? <p class="a-lede">It may have been deleted, or the address is not one of ours.</p> : null}
      {status === 'failed' ? (
        <>
          <p class="a-alert" role="alert">
            {notice}
          </p>
          <p>
            <button type="button" class="ui-btn ui-btn-secondary" onClick={retry}>
              Try again
            </button>
          </p>
        </>
      ) : null}
      {status !== 'loading' ? (
        <p>
          <a class="ui-btn ui-btn-secondary" href="/admin">
            Back to the inbox
          </a>
        </p>
      ) : null}
    </div>
  );
}

export function DesignPage({ id, version }: { id: string; version?: number }) {
  const [state, setState] = useState<AdminDesign | undefined>(undefined);
  const [status, setStatus] = useState<Status>('loading');
  const [notice, setNotice] = useState('');
  const [shown, setShown] = useState(0);
  const [size, setSize] = useState<Device>('desktop');
  const [tab, setTab] = useState<Tab>('summary');
  const [form, setForm] = useState({ status: '', paidStatus: '' });
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [copy, setCopy] = useState<{ said: string; link?: string } | undefined>(undefined);
  /** The photos opened on this visit. */
  const [opened, setOpened] = useState<string[]>([]);

  const open = async (): Promise<void> => {
    setStatus('loading');
    try {
      const answer = await getAdminDesign(id, version);
      setState(answer);
      setShown(answer.current.number);
      setForm({ status: answer.design.status, paidStatus: answer.design.paidStatus });
      setStatus('ready');
    } catch (error) {
      if (signInAgain(error)) return;
      if (error instanceof ApiError && error.status === 404) {
        setStatus('missing');
        return;
      }
      setNotice(panelFailure(error, 'this design'));
      setStatus('failed');
    }
  };
  useEffect(() => {
    void open();
  }, [id, version]);

  const current = state?.design.currentVersion ?? 0;

  /** Each select is saved as it is changed. A change the server refused is taken back to what is stored. */
  const change = async (body: { status?: string; paidStatus?: string }): Promise<void> => {
    if (!state || saving) return;
    const before = form;
    setForm({ ...form, ...body });
    setSaving(true);
    try {
      await patchDesign(id, body);
      setState((old) => (old ? { ...old, design: { ...old.design, ...body } } : old));
      setSaved('Saved');
    } catch (error) {
      setForm(before);
      if (!signInAgain(error)) setNotice(panelFailure(error, 'the change'));
    } finally {
      setSaving(false);
    }
  };

  /** The link goes to the clipboard, or, where the browser refuses, to one field that lives as long as the page. */
  const copyLink = async (): Promise<void> => {
    if (!state) return;
    const url = clientLink(state.token, location.origin);
    if (url === null) {
      setCopy({ said: 'The server could not read this client’s link back, so there is nothing to copy.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopy({ said: 'Copied. The client’s link is on your clipboard.' });
    } catch {
      setCopy({ said: 'Your browser would not let us copy it. Select the link below and copy it.', link: url });
    }
  };

  /** The page sends what the boxes hold, and the thread is opened on the message as the server stored it. */
  const send = async (body: string, visibility: Visibility): Promise<void> => {
    if (!state) return;
    const message = await sendMessage(id, body, visibility, current);
    setState((old) => (old ? { ...old, messages: [...old.messages, message] } : old));
    setTab('conversation');
  };

  /** A version chosen in the list is shown in the demo, and the address says which. */
  const choose = (number: number): void => {
    setShown(number);
    history.replaceState(null, '', `${designPage(id)}${number === current ? '' : `?version=${number}`}`);
  };

  if (status !== 'ready' || !state) return <NotOpen status={status === 'ready' ? 'loading' : status} notice={notice} retry={() => void open()} />;

  const shownVersion = state.versions.find((one) => one.number === shown) ?? state.current;
  const photos = photosOf(state);
  const notOpened = photos.filter((one) => !opened.includes(one.id)).length;
  const client = typed(state.contact?.name) || 'The client';
  return (
    <div class="a-page a-design">
      <style>{`${BADGE_CSS}${TOOL_CSS}${SIZES_CSS}${DESIGN_CSS}`}</style>
      <section class="a-demo" aria-label="The design">
        <div class="a-demo-tools">
          <SizePicker size={size} onSize={setSize} />
          <p class="a-showing" role="status">
            Showing version {shownVersion.number}
            {shownVersion.number !== current ? ` (the current one is ${current})` : ''}
          </p>
          <ViewTemplate id={id} shown={shownVersion.number} />
        </div>
        <div class="a-canvas">
          <PreviewFrame design={shownVersion.design} content={shownVersion.content} mode="view" width={DEVICE_WIDTHS[size]} photoUrl={(photoId) => storedPhoto(photoId, 'master')} />
        </div>
      </section>
      <div class="a-side">
        <DesignHead state={state} form={form} saved={saved} saving={saving} copy={copy} notice={notice} onChange={(body) => void change(body)} onCopy={() => void copyLink()} />
        <Tabs tab={tab} notOpened={notOpened} go={setTab} />
        <div role="tabpanel" id="a-panel-summary" aria-labelledby="a-tab-summary" tabIndex={0} hidden={tab !== 'summary'}>
          <SummaryPanel state={state} id={id} shown={shownVersion.number} toLookAt={notOpened} onChoose={choose} client={client} onDownloaded={() => setState((old) => (old ? { ...old, design: { ...old.design, downloadCount: old.design.downloadCount + 1 } } : old))} />
        </div>
        <div role="tabpanel" id="a-panel-photos" aria-labelledby="a-tab-photos" tabIndex={0} hidden={tab !== 'photos'}>
          <PhotosPanel photos={photos} opened={opened} onOpen={(photo) => setOpened((old) => (old.includes(photo) ? old : [...old, photo]))} />
        </div>
        <div role="tabpanel" id="a-panel-conversation" aria-labelledby="a-tab-conversation" tabIndex={0} hidden={tab !== 'conversation'}>
          <Thread state={state} client={client} />
        </div>
        <Composer send={send} />
      </div>
    </div>
  );
}

/** The styles of the page. Tokens only, as everywhere. From 64rem the demo and the panel share the height of the window, and each scrolls inside. */
const DESIGN_CSS = `
.a-not-open{justify-items:start}
.a-not-open p{margin:0}
.a-design{display:grid;gap:var(--space-gap);align-content:start}
.a-demo{display:grid;gap:.6rem;min-width:0}
.a-demo-tools{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .9rem}
.a-showing{margin:0;margin-inline-start:auto;font-size:var(--text-sm);color:var(--muted)}
.a-canvas{display:flex;justify-content:center;min-height:0;overflow:hidden;border:var(--border-w) var(--border-style) var(--line-strong);border-radius:8px;background:var(--surface);box-shadow:var(--shadow-md)}
.a-canvas > iframe{display:block;height:100%;border:0}
@media (max-width:63.99rem){.a-canvas{height:min(70vh,42rem)}}
.a-side{display:grid;gap:.6rem;min-width:0}
.a-head{display:grid;gap:.3rem}
.a-head-top{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem}
.a-title{flex:1 1 0;min-width:0;margin:0;overflow-wrap:anywhere}
.a-controls{display:flex;flex-wrap:wrap;align-items:end;gap:.6rem;margin-block-start:.2rem}
/* Each select is as wide as its longest option needs, and no narrower than it was: a fixed width cut "Approved by the client" to "Approved by" (the review of PR #252). It never grows past its column, so on a phone the two stand one under the other. */
.a-select{flex:0 1 auto;min-width:9.5rem;max-width:100%}
.a-saved{margin:0;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink)}
.a-link{display:block;width:100%;min-height:var(--tap-min);margin-block-start:.35rem;padding:.55rem .6rem;border:var(--border-w) var(--border-style) var(--input-border);border-radius:8px;background:var(--field);color:var(--ink);font-size:var(--text-sm)}
.a-alert{margin:0;padding:.7rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
/* The strip of tabs. A strip that can scroll has no least size of its own, so it is given one: it is never squeezed. */
.a-tabs{display:flex;min-height:var(--tap-min);border-block-end:var(--border-w) var(--border-style) var(--line);overflow-x:auto;scrollbar-width:none}
.a-tabs::-webkit-scrollbar{display:none}
.a-tab{display:inline-flex;flex:none;align-items:center;gap:.35rem;min-height:var(--tap-min);padding:0 .6rem;margin-block-end:-1px;border:0;border-block-end:3px solid transparent;background:none;color:var(--muted);font-weight:var(--weight-medium);white-space:nowrap;cursor:pointer}
.a-tab:hover{color:var(--ink)}
.a-tab[aria-selected="true"]{color:var(--ink);border-color:var(--ink)}
.a-tab:focus-visible{outline-offset:-3px}
.a-tab-count{padding:.05rem .5rem;border-radius:var(--radius-pill);background:var(--tint);color:var(--ink);font-size:var(--text-xs);font-weight:var(--weight-bold);white-space:nowrap}
.a-count-words{white-space:nowrap}
.a-side [role="tabpanel"]{min-height:0;padding-block:.3rem}
@media (max-width:30rem){
.a-count-words{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
}
/*
 * From 64rem the page is as high as the window, and no shorter than 46rem: in a window that is not tall (a laptop under
 * the browser's own bars, a screen at 125 per cent) the page scrolls, as any page does, and the tabs, their content and
 * the two boxes each keep their least. The content of a tab keeps 14rem and scrolls inside.
 */
@media (min-width:64rem){
#app:has(.a-design){display:flex;flex-direction:column;height:100dvh;min-height:46rem}
main:has(> .a-design){flex:1 1 auto;display:grid;grid-template-rows:minmax(0,1fr);max-width:none;min-height:0;padding-block:.75rem}
.a-design{align-content:stretch;min-height:0;grid-template-columns:minmax(0,1fr) minmax(20rem,26rem)}
.a-demo{grid-template-rows:auto minmax(0,1fr);min-height:0}
.a-side{align-content:stretch;min-height:0;grid-template-rows:auto max-content minmax(14rem,1fr) auto}
.a-side [role="tabpanel"]{overflow:auto}
}
`;
