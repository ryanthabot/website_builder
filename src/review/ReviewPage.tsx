import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { ApiError, approveDesign, deleteDesign, getDesign, type DesignState } from '../shared/api';
import { DeleteDialog } from '../shared/DeleteDialog';
import { DEVICE_WIDTHS } from '../builder/controls/DeviceToggle';
import { WORDS } from '../builder/marks';
import type { Device } from '../builder/state';
import { PreviewFrame } from '../shared/preview/PreviewFrame';
import { ApproveDialog, approveFailure } from './ApproveDialog';
import { EditPage, startEditing } from './EditPage';
import { Thread, type Posted, sendMessage } from './Thread';
import { VersionsList } from './VersionsList';

/**
 * The client's review page (Task 3.7): `/d/<token>`, where the token is the key of a private link. It shows the
 * design as a visitor will see it, the conversation with the owner, every version, the way to change the design, and
 * the way to approve the version that is current.
 *
 * The token comes from the address of the page (`app.tsx`) and goes to the plan's client (`shared/api.ts`) and
 * nowhere else: into no log, into no store of the browser, into no message, and to no other host. The page asks
 * `GET /api/designs/:token` when it opens, and reads it again after an approval, because what the server stored is
 * the record (J.1). Everything a client or the owner typed is drawn from a value, so it is text and never markup.
 */

/** The styles of the review page. Tokens only, as everywhere: Task 3.9's pages give the site its real stylesheet. */
const REVIEW_CSS = `
.r-layout{display:grid;gap:var(--space-gap)}
.r-demo{display:grid;gap:.6rem;min-width:0}
.r-demo .b-frame{justify-self:center;max-width:100%;height:clamp(18rem,55vh,40rem);background:var(--surface)}
.r-demo .b-device{margin:0;padding:0;border:0}
.r-demo .b-device legend{padding:0;font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.r-demo .b-device-options{display:flex;flex-wrap:wrap;gap:.2rem}
.r-demo .b-device-option{display:inline-flex;align-items:center;gap:.4rem;min-height:var(--tap-min);padding-inline:.7rem;border-radius:var(--radius-pill);cursor:pointer;font-size:var(--text-sm);color:var(--ink)}
.r-demo .b-device-option:has(input:checked){background:var(--tint)}
.r-demo .b-device-option input{width:1.1rem;height:1.1rem;margin:0;accent-color:var(--action)}
.r-status{margin:0;color:var(--body)}
.r-broken{display:grid;gap:var(--space-gap);max-width:36rem;justify-items:start}
.r-broken h1{margin:0}
.r-broken p{margin:0}
.r-lede{margin:0 0 var(--space-gap);color:var(--body)}
.r-showing{margin:0;font-size:var(--text-sm);color:var(--muted)}
.r-side{display:grid;gap:var(--space-gap);align-content:start}
.r-approve{display:grid;gap:.6rem;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);background:var(--surface)}
.r-approve h2{margin:0;font-size:var(--text-lg)}
.r-approved{margin:0;font-weight:var(--weight-medium);color:var(--ink)}
.r-changed{margin:0;color:var(--ink)}
.r-thread{display:grid;gap:var(--space-gap)}
.r-thread h2{margin:0;font-size:var(--text-lg)}
.r-messages{display:grid;gap:var(--space-gap);margin:0;padding:0;list-style:none}
.r-message{display:grid;gap:.25rem;padding:var(--space-gap);border-radius:var(--radius-md);background:var(--tint)}
.r-message[data-author="client"]{background:var(--surface);border:var(--border-w) var(--border-style) var(--line)}
.r-message-who{margin:0;font-size:var(--text-xs);color:var(--muted)}
.r-message-about{margin:0;font-size:var(--text-xs);font-weight:var(--weight-medium);color:var(--ink)}
.r-message-body{margin:0;color:var(--ink);overflow-wrap:anywhere;white-space:pre-wrap}
.r-write{display:grid;gap:var(--space-gap)}
.r-write textarea{width:100%;min-height:6rem;padding:.6rem .75rem;border:var(--border-w) var(--border-style) var(--input-border);border-radius:var(--radius-sm);background:var(--field);color:var(--ink);font:inherit}
.r-versions{display:grid;gap:.4rem;margin:0;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);min-width:0}
.r-versions legend{padding:0;font-size:var(--text-lg);font-weight:var(--weight-display);color:var(--ink)}
.r-versions ul{display:grid;gap:.2rem;margin:0;padding:0;list-style:none}
.r-version{display:grid;gap:.1rem}
.r-version-pick{display:flex;align-items:center;gap:.6rem;min-height:var(--tap-min);cursor:pointer;color:var(--ink)}
.r-version-pick input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:var(--action)}
.r-version-meta,.r-version-note{margin:0;padding-inline-start:1.75rem;font-size:var(--text-sm);color:var(--body);overflow-wrap:anywhere}
.r-version-note{color:var(--ink)}
.r-notice{margin:0;padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink)}
.r-change{margin:0}
.r-dialog{width:min(34rem,calc(100vw - 2 * var(--gutter)));max-height:calc(100vh - 2rem);overflow:auto;margin:auto;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line-strong);border-radius:var(--radius-md);background:var(--surface);color:var(--ink)}
.r-dialog::backdrop{background:var(--scrim)}
.r-dialog h2{margin:0 0 .6rem}
.r-dialog p{margin:0 0 .8rem}
.r-check{display:flex;align-items:flex-start;gap:.6rem;min-height:var(--tap-min);padding-block:.5rem;font-size:var(--text-base);color:var(--ink);cursor:pointer}
.r-check input{flex:none;width:1.15rem;height:1.15rem;margin:.2rem 0 0;accent-color:var(--action)}
.r-dialog-actions{display:flex;flex-wrap:wrap;gap:var(--space-gap);margin-block-start:var(--space-gap)}
@media (min-width:64rem){.r-layout{grid-template-columns:minmax(0,1fr) minmax(0,22rem);align-items:start}.r-demo{position:sticky;top:var(--space-gap)}.r-demo .b-frame{height:calc(100vh - 14rem)}}
`;

export const NOT_FOUND_HEADING = 'This link does not work';
/** Said in place of the page once the design is deleted (Task 4.13). */
export const DELETED_HEADING = 'Your design is deleted';
/** What the question says will be gone, in the page's own words. */
export const WHAT_GOES = 'Your design, its versions, the messages and the photos will be deleted for good. This cannot be undone.';

export type ReviewStatus = 'loading' | 'ready' | 'not-found' | 'failed' | 'deleted';

/** What the server answered for the design of this page (J.1), or nothing until it has. */
export const review = signal<DesignState | undefined>(undefined);
/** How the page stands with the server. */
export const reviewStatus = signal<ReviewStatus>('loading');
/** Why the design could not be opened, when the server answered in another way than 404: one sentence of the page's own. */
export const reviewNotice = signal('');
/** The version shown in the demo: its number, or nothing for the one that is current. */
export const shownVersion = signal<number | undefined>(undefined);
/** Whether the builder steps are open on the design ("Change the design"). */
export const editing = signal(false);

/** The day and the month of a moment, as "24 November", in UTC. Nothing for a text that is no moment. */
export function dayMonth(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`;
}

/** Said in place of the button, once a version is approved: "You approved version 3 on 24 November". */
export function approvalLine(version: number, approvedAt: string): string {
  const when = dayMonth(approvedAt);
  return `You approved version ${version}${when ? ` on ${when}` : ''}`;
}

/** Said when the design changed after an approval: "Version 4 has changed since you approved version 3". */
export function changedLine(current: number, approved: number): string {
  return `Version ${current} has changed since you approved version ${approved}`;
}

/**
 * One sentence, which a client understands, for a way the server answered other than 404 (J.3). The code decides
 * the words: what a server wrote is never shown, and no token is in them.
 */
export function openFailure(error: unknown): string {
  return error instanceof ApiError && error.code === 'too-many'
    ? 'We received too many requests from this address in a minute, so please wait a minute and open the link again.'
    : 'We could not open your design just now: check your connection and open the link again.';
}

/**
 * One sentence, which a person understands, for a way the server answered a delete other than well (J.3). The code
 * decides the words: what a server wrote is never shown, and no token is in them.
 */
export function deleteFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'We could not reach the server, so nothing was deleted: check your connection and try again.';
  return error.code === 'too-many'
    ? 'We received too many requests from this address in a minute, so please wait a minute and try again.'
    : 'We could not delete the design just now: check your connection and try again.';
}

/**
 * Asks the server for the design of a private link and shows it. An address with no token is not a link, and asks
 * nothing. A token the server does not know answers 404, which the page shows as a link that does not work: the same
 * for a token that was never one, so nothing can be told from the answer (J.1).
 */
export async function openReview(token: string): Promise<void> {
  review.value = undefined;
  reviewNotice.value = '';
  shownVersion.value = undefined;
  editing.value = false;
  if (token === '') {
    reviewStatus.value = 'not-found';
    return;
  }
  reviewStatus.value = 'loading';
  try {
    review.value = await getDesign(token);
    reviewStatus.value = 'ready';
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      reviewStatus.value = 'not-found';
      return;
    }
    reviewNotice.value = openFailure(error);
    reviewStatus.value = 'failed';
  }
}

/** Reads the design again, without the page saying it is opening: after an approval, what the server stored is the record. */
async function readAgain(token: string): Promise<void> {
  try {
    review.value = await getDesign(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      review.value = undefined;
      reviewStatus.value = 'not-found';
    }
  }
}

const SIZES: [Device, string][] = [['desktop', 'Desktop'], ['tablet', 'Tablet'], ['phone', 'Phone']];

export function ReviewPage({ token }: { token: string }) {
  useEffect(() => {
    void openReview(token);
  }, [token]);
  const [size, setSize] = useState<Device>('desktop');
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveBusy, setApproveBusy] = useState(false);
  const [approveNotice, setApproveNotice] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState('');

  const approve = async (): Promise<void> => {
    if (approveBusy) return;
    setApproveBusy(true);
    const state = review.value;
    const version = state?.design.currentVersion ?? 0;
    try {
      // Both confirmations were given in the dialog: it lets nobody press "Approve" without them.
      await approveDesign(token, { version, confirmFacts: true, confirmPhotos: true });
      setApproveOpen(false);
      await readAgain(token);
      setApproveNotice('');
      focusAgain('approved');
    } catch (error) {
      // A version that is no longer the current one cannot be approved: the page shows what is current now.
      if (error instanceof ApiError && error.status === 409) {
        setApproveOpen(false);
        await readAgain(token);
      }
      setApproveNotice(approveFailure(error));
    } finally {
      setApproveBusy(false);
    }
  };

  /**
   * The focus after the dialog closed. A dialog gives the focus back to what had it: the button that opened it, or,
   * once that button is gone because the design is approved, the line that took its place.
   */
  const focusAgain = (to: 'opener' | 'approved'): void => {
    requestAnimationFrame(() => {
      const ids = to === 'approved' ? ['r-approved', 'r-approve'] : ['r-approve', 'r-approved'];
      ids.map((id) => document.getElementById(id)).find((element) => element !== null)?.focus();
    });
  };

  /**
   * Sends the delete the client asked for in the question (Task 4.13). The page says the design is gone only once the
   * server does: 404 says so too, since the design is nobody's now. Any other answer is said in the question, which
   * stays open, and the page keeps the design.
   */
  const remove = async (): Promise<void> => {
    if (deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteDesign(token);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        setDeleteNotice(deleteFailure(error));
        return;
      }
    } finally {
      setDeleteBusy(false);
    }
    review.value = undefined;
    shownVersion.value = undefined;
    editing.value = false;
    reviewStatus.value = 'deleted';
    // The words that take the page's place are where the focus goes: the button that opened the question is gone with the design.
    requestAnimationFrame(() => document.getElementById('r-deleted')?.focus());
  };

  const posted: Posted = async (body, sectionId) => {
    const message = await sendMessage(token, body, sectionId);
    // The message joins the conversation as the server stored it.
    review.value = review.value ? { ...review.value, messages: [...review.value.messages, message] } : review.value;
  };

  const status = reviewStatus.value;
  const state = review.value;
  if (editing.value && state) {
    // Back from the steps: the page shows what the server holds, read again after a save, which made a new version.
    const back = (how: 'saved' | 'back'): void => {
      editing.value = false;
      // After a save the demo shows the version that is current now, which is the new one.
      if (how === 'saved') {
        shownVersion.value = undefined;
        void readAgain(token);
      }
    };
    return <EditPage token={token} current={state.design.currentVersion} draft={state.design.status === 'draft'} onDone={back} />;
  }
  if (status === 'loading') {
    return (
      <>
        <style>{REVIEW_CSS}</style>
        <p class="r-status" role="status">We are opening your design…</p>
      </>
    );
  }
  if (status === 'deleted') {
    return (
      <>
        <style>{REVIEW_CSS}</style>
        <div class="r-broken">
          <h1 id="r-deleted" tabIndex={-1}>{DELETED_HEADING}</h1>
          <p>Nothing of it is left on our server: not the design, not the messages, not the photos.</p>
          <a class="ui-btn ui-btn-primary" href="/">Start a new design</a>
        </div>
      </>
    );
  }
  if (status === 'not-found' || !state) {
    return (
      <>
        <style>{REVIEW_CSS}</style>
        <div class="r-broken">
          <h1>{NOT_FOUND_HEADING}</h1>
          <p>This link is not for a design we hold. Ask us for your link again, or start a new design.</p>
          <a class="ui-btn ui-btn-primary" href="/">Start a new design</a>
        </div>
      </>
    );
  }
  if (status === 'failed') {
    return (
      <>
        <style>{REVIEW_CSS}</style>
        <div class="r-broken">
          <h1>We could not open your design</h1>
          <p class="r-notice" role="alert">{reviewNotice.value}</p>
          <button type="button" class="ui-btn ui-btn-secondary" onClick={() => void openReview(token)}>Try again</button>
        </div>
      </>
    );
  }

  const summary = state.design;
  const current = summary.currentVersion;
  const approved = summary.approvedVersion;
  const shownNumber = shownVersion.value ?? current;
  const shown = state.versions.find((one) => one.number === shownNumber) ?? state.current;
  const businessName = shown.content.site.businessName.trim();
  const approvedBefore = approved !== null;
  const changedSince = approved !== null && approved < current;
  const toApprove = !approvedBefore || changedSince;

  return (
    <>
      <style>{REVIEW_CSS}</style>
      <h1 class="b-step-title">A design for your website</h1>
      <p class="r-lede">
        {businessName ? `${businessName}: ` : ''}Version {current} is the current one. Look through it, write to us below, and approve it when it is right.
      </p>
      <div class="r-layout">
        <section class="r-demo" aria-label="The design">
          <fieldset class="b-device">
            <legend>Preview size</legend>
            <div class="b-device-options">
              {SIZES.map(([one, name]) => (
                <label key={one} class="b-device-option">
                  <input type="radio" name="r-size" value={one} checked={size === one} onChange={() => setSize(one)} />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <p class="r-showing" role="status">{shownNumber === current ? `Showing version ${current}` : `Showing version ${shownNumber}`}</p>
          <PreviewFrame design={shown.design} content={shown.content} empty={WORDS.empty} mode="view" width={DEVICE_WIDTHS[size]} />
        </section>
        <div class="r-side">
          <section class="r-approve" aria-label="Approve the design">
            {approvedBefore ? (
              <p class="r-approved" id="r-approved" role="status" tabIndex={-1}>{approvalLine(approved, summary.approvedAt ?? '')}</p>
            ) : null}
            {changedSince ? <p class="r-changed">{changedLine(current, approved)}</p> : null}
            {toApprove ? (
              <button id="r-approve" type="button" class="ui-btn ui-btn-primary" onClick={() => setApproveOpen(true)}>
                I approve version {current}
              </button>
            ) : null}
            {approveNotice ? (
              <p class="r-notice" role="alert">{approveNotice}</p>
            ) : null}
            <ApproveDialog
              open={approveOpen}
              version={current}
              busy={approveBusy}
              notice={approveOpen ? approveNotice : ''}
              onClose={() => {
                setApproveOpen(false);
                setApproveNotice('');
                focusAgain('opener');
              }}
              onApprove={approve}
            />
          </section>
          <Thread state={state} onSend={posted} />
          <VersionsList state={state} shown={shownNumber} onChoose={(number) => (shownVersion.value = number)} />
          <p class="r-change">
            <button type="button" class="ui-btn ui-btn-secondary" onClick={() => changeDesign(state)}>Change the design</button>
          </p>
          {/* A quiet button, under the versions: deleting is never the page's main action. It asks first (Task 4.13). */}
          <p class="r-change">
            <button id="r-delete" type="button" class="ui-btn ui-btn-secondary" onClick={() => { setDeleteNotice(''); setDeleteOpen(true); }}>
              Delete this design
            </button>
          </p>
          {/* Last in the page, so that the question of the approve step stays the page's first dialog. */}
          <DeleteDialog
            open={deleteOpen}
            what={WHAT_GOES}
            busy={deleteBusy}
            notice={deleteOpen ? deleteNotice : ''}
            onClose={() => {
              setDeleteOpen(false);
              setDeleteNotice('');
            }}
            onConfirm={remove}
          />
        </div>
      </div>
    </>
  );
}

/** Opens the builder steps on the version that is current (EditPage). */
function changeDesign(state: DesignState): void {
  startEditing(state);
  editing.value = true;
}
