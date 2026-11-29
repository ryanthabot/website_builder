// The team page (Task 4.12): `/admin/team`. The shell above it says who is signed in; under it, every administrator, the
// way to invite another, and for each one a link to set a new password and the way to disable them, which asks first.
//
// The address to invite is sent as text and shown as text. A link the server answers stands in a read-only field, goes
// to the clipboard on a click, and nowhere else: into no address, no log and no store of the browser. Whoever holds a
// link sets a password and signs in, so it is shown for as long as the page is open, and the page forgets it on leaving.
//
// The box "Send the link by email" (issue #253): with it ticked, the page asks the server to send (`send: true`), and
// the server emails the link to the invited address when it has a key for the sending service. The answer says whether
// it went (`sent`). The link stays in its read-only field whatever the answer. When the mail was not sent, the owner's
// own mail program is offered with the link written in.
//
// A mail that was asked for and did not go is said to be not sent (issue #313, item 11): before, the page said only
// "Made for …", the same as when nothing was asked, and the owner could believe the invitation had gone by email.
// The link's field wraps (issue #313, item 12): an `<input>` is one line that never wraps, and the link was cut by the
// right edge of its field at 390px and at 1280px.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { ApiError } from '../../shared/api';
import { invite, resetLink, session, setDisabled, team, type Admin, type TeamAdmin } from '../api';
import { arrived } from '../InboxTable';
import { asked, signInAgain, TOOL_CSS } from './DashboardPage';

/** An email address as a mail program takes it, and nothing that could carry markup. */
const EMAIL = /^[^\s<>@"']+@[^\s<>@"']+\.[^\s<>@"']+$/;

/** A link the server answered, who it is for, whether the page asked the server to send it by email (`asked`, issue #313), and for an invitation whether the server sent it by email (issue #253). */
export interface Made {
  kind: 'invite' | 'reset';
  email: string;
  url: string;
  /** The page asked the server to send this link by email. Then a mail that did not go is said to be not sent. Left out when nothing was asked. */
  asked?: boolean;
  sent?: boolean;
}

/**
 * An invitation the server made, as the page keeps it (issue #253): the link, who it is for, and `sent` from the answer. An answer that does not say is one whose mail did not go.
 * `send` says whether the page asked for the mail, as the box "Send the link by email" was ticked (issue #313, item 11): then `asked` is true, and else it is left out.
 */
export const invitation = (email: string, answer: { url: string; sent?: boolean }, send = false): Made => ({ kind: 'invite', email, url: answer.url, ...(send ? { asked: true } : {}), sent: answer.sent === true });

/** Whether the owner's own mail program is offered for a link: an invitation that was not sent by email, to an address a mail program takes. */
const mailProgramOffered = (made: Made): boolean => made.kind === 'invite' && made.sent !== true && EMAIL.test(made.email);

/** What is said of a link: how long it lasts, as J.2 gives it. */
const LIFETIME: Record<Made['kind'], string> = { invite: 'The link works once and lasts 24 hours.', reset: 'The link works once and lasts 15 minutes.' };
const NAME: Record<Made['kind'], string> = { invite: 'Invitation link', reset: 'Reset link' };

/**
 * The email the owner's mail program is offered with: the words of the mailer's own draft (G.6), and the link. Nothing when the address is not one.
 * The address is the one invited; the subject and the body are a query built by `URLSearchParams`, so each part is written once, encoded.
 */
function mailto(made: Made): string | null {
  if (made.kind !== 'invite' || !EMAIL.test(made.email)) return null;
  const subject = 'Your invitation to the Website Creator panel';
  const text = `You were invited to the Website Creator panel. The link below sets your password and signs you in.\n\n${made.url}\n\n${LIFETIME.invite} Keep it to yourself.`;
  return `mailto:${made.email}?${new URLSearchParams({ subject, body: text })}`;
}

/**
 * What the page says of the link: whether the mail went. A mail that was asked for and did not go is said to be not sent,
 * with the way to send it yourself (issue #313, item 11). Nothing asked for is "Made for …", as a reset link is, which never goes by email.
 */
function saidOf(made: Made): string {
  if (made.sent) return `Sent by email to ${made.email}.`;
  if (made.asked) return `The email to ${made.email} was not sent. Send the link yourself: copy it, or write the email in your mail program.`;
  return `Made for ${made.email}.`;
}

/**
 * The link in a read-only field that wraps, so the whole link can be read and selected at any width (issue #313, item 12).
 * A text area wraps its text where an `<input>` keeps it on one line. It is as tall as its text: the height is read from
 * the text once the field is drawn, when the page's fonts are in, and whenever the field's width changes, so that no
 * line of the link is out of sight. A focus selects the whole link.
 */
function LinkField({ value }: { value: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const own = field.current;
    if (!own) return;
    // Short first, so that the height read is the text's and not the one the field had. The field is sized with its
    // borders inside (`border-box`), and a scroll height leaves them out: they are added, or the last line is 2px out.
    const fit = (): void => {
      own.style.height = 'auto';
      own.style.height = `${own.scrollHeight + own.offsetHeight - own.clientHeight}px`;
    };
    fit();
    void document.fonts?.ready.then(fit);
    // Whatever changes the field's width (the window, the shell of the panel) makes its text wrap anew: the field is watched, and follows.
    const watch = new ResizeObserver(fit);
    watch.observe(own);
    return () => watch.disconnect();
  }, [value]);
  return <textarea id="a-made-link" ref={field} readonly rows={2} value={value} onFocus={(event) => event.currentTarget.select()} />;
}

/** What the page shows of a link the server made: the link in a read-only field that wraps, whether the mail went (issue #253, issue #313), and the owner's mail program when it did not. */
export function MadeLink({ made, copied, onCopy }: { made: Made; copied: string; onCopy: () => void }) {
  const offered = mailProgramOffered(made) ? mailto(made) : null;
  return (
    <div class="a-made">
      <div class="ui-field">
        <label for="a-made-link">{NAME[made.kind]}</label>
        <LinkField value={made.url} />
      </div>
      <p class="a-said" role="status">
        {saidOf(made)} {LIFETIME[made.kind]}
        {copied}
      </p>
      <p class="a-actions a-made-tools">
        <button type="button" class="ui-btn ui-btn-secondary" onClick={onCopy}>
          Copy link
        </button>
        {offered ? (
          <a class="ui-btn ui-btn-secondary" href={offered}>
            Write the email in your mail program
          </a>
        ) : null}
      </p>
    </div>
  );
}

export function TeamPage() {
  const [me, setMe] = useState<Admin | undefined>(undefined);
  const [admins, setAdmins] = useState<TeamAdmin[] | undefined>(undefined);
  const [email, setEmail] = useState('');
  /** The box "Send the link by email", on by default. */
  const [send, setSend] = useState(true);
  const [made, setMade] = useState<Made | undefined>(undefined);
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  /** The administrator the page is asking about, while it asks. */
  const [asking, setAsking] = useState<TeamAdmin | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);

  const load = async (): Promise<void> => {
    try {
      setAdmins((await team()).admins);
      setNotice('');
    } catch (error) {
      if (!signInAgain(error)) setNotice(asked(error, 'the team'));
    }
  };
  useEffect(() => {
    void load();
    // Who is signed in, so that their own row offers no way to lock themselves out.
    session().then((answer) => setMe(answer.admin), () => undefined);
  }, []);
  // The dialog opens once the administrator is in it, and only while one is.
  useEffect(() => {
    if (asking) dialog.current?.showModal();
  }, [asking]);

  /** One sentence, which a person understands, for a way the server answered other than well. The code decides the words, and never repeats what was typed. */
  const fail = (error: unknown, what: string): void => {
    if (signInAgain(error)) return;
    if (error instanceof ApiError && error.code === 'already-admin') {
      setNotice('Someone with this address is already an administrator, so there is no one to invite.');
      return;
    }
    if (error instanceof ApiError && error.status === 400) {
      setNotice(what === 'the invitation' ? 'That is not an email address an invitation can go to.' : `The server refused ${what}.`);
      return;
    }
    setNotice(asked(error, what));
  };

  const makeInvite = async (): Promise<void> => {
    if (busy) return;
    setBusy('invite');
    setMade(undefined);
    setCopied('');
    setNotice('');
    try {
      // The box goes with the request: the server emails the link when it is ticked, and says whether it went.
      const address = email.trim();
      setMade(invitation(address, await invite(address, send), send));
      setEmail('');
    } catch (error) {
      fail(error, 'the invitation');
    } finally {
      setBusy('');
    }
  };

  const makeReset = async (one: TeamAdmin): Promise<void> => {
    if (busy) return;
    setBusy(one.id);
    setMade(undefined);
    setCopied('');
    setNotice('');
    try {
      setMade({ kind: 'reset', email: one.email, url: (await resetLink(one.id)).url });
    } catch (error) {
      fail(error, 'the reset link');
    } finally {
      setBusy('');
    }
  };

  /** The link goes to the clipboard. Where the browser refuses, the field is the way: it is selected on a click. */
  const copy = async (): Promise<void> => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.url);
      setCopied(' Copied. The link is on your clipboard.');
    } catch {
      setCopied(' Your browser would not let us copy it. Click the link in its box and copy it.');
    }
  };

  /** Disables the administrator the page asked about, once the owner says so, or enables one again: that needs no question. */
  const turn = async (one: TeamAdmin | undefined, disable: boolean): Promise<void> => {
    if (!one) return;
    dialog.current?.close();
    setAsking(undefined);
    setBusy(one.id);
    try {
      await setDisabled(one.id, disable);
      await load();
    } catch (error) {
      if (!signInAgain(error)) setNotice(asked(error, 'the change'));
    } finally {
      setBusy('');
    }
  };

  const address = email.trim();
  return (
    <div class="a-page a-team">
      <style>{`${TOOL_CSS}${TEAM_CSS}`}</style>
      <header class="a-head">
        <h1>Team</h1>
        <p class="a-lede">Everyone who may open this panel. An administrator you invite sets their own password through a link that works once.</p>
      </header>
      {notice ? (
        <p class="a-alert" role="alert">
          {notice}{' '}
          <button type="button" class="a-retry" onClick={() => void load()}>
            Try again
          </button>
        </p>
      ) : null}
      <section class="a-block" aria-labelledby="a-invite-heading">
        <h2 id="a-invite-heading" class="a-title">
          Invite an administrator
        </h2>
        <form class="a-invite" onSubmit={(event: TargetedEvent<HTMLFormElement>) => {
          event.preventDefault();
          void makeInvite();
        }}>
          <div class="ui-field a-invite-email">
            <label for="a-invite-email">Email to invite</label>
            <input id="a-invite-email" type="email" autocomplete="off" inputmode="email" value={email} disabled={busy !== ''} onInput={(event) => setEmail(event.currentTarget.value)} />
          </div>
          <label class="a-check">
            <input type="checkbox" checked={send} onChange={(event) => setSend(event.currentTarget.checked)} />
            <span>Send the link by email</span>
          </label>
          <p class="a-actions">
            <button type="submit" class="ui-btn ui-btn-primary" disabled={busy !== '' || !EMAIL.test(address)}>
              {busy === 'invite' ? 'Making the link…' : 'Create invitation link'}
            </button>
          </p>
          <p class="a-hint">With the box ticked, the panel emails the link when it has a key for the sending service. Otherwise your own mail program is offered with the link written in.</p>
        </form>
        {made ? <MadeLink made={made} copied={copied} onCopy={() => void copy()} /> : null}
      </section>

      <section class="a-block" aria-labelledby="a-team-heading">
        <h2 id="a-team-heading" class="a-title">
          Administrators
        </h2>
        {admins === undefined && !notice ? (
          <p class="a-lede" role="status">
            Loading the team…
          </p>
        ) : null}
        {admins ? (
          <table class="a-team-table">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Added</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span class="a-hidden">What you can do</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {admins.map((one) => {
                const own = me?.id === one.id;
                const off = one.disabledAt !== null;
                return (
                  <tr key={one.id}>
                    <td data-label="Email">
                      <span class="a-email">{one.email}</span>
                      {own ? <span class="a-you">you</span> : null}
                    </td>
                    <td data-label="Added">
                      <time datetime={one.createdAt}>{arrived(one.createdAt)}</time>
                    </td>
                    <td data-label="Status">{off ? 'Disabled' : 'Active'}</td>
                    <td data-label="What you can do">
                      {own ? (
                        <span class="a-hint">This is you.</span>
                      ) : (
                        <span class="a-row-tools">
                          <button type="button" class="ui-btn ui-btn-secondary" disabled={busy !== ''} onClick={() => void makeReset(one)}>
                            Create reset link
                          </button>
                          {off ? (
                            <button type="button" class="ui-btn ui-btn-secondary" disabled={busy !== ''} onClick={() => void turn(one, false)}>
                              Enable
                            </button>
                          ) : (
                            <button type="button" class="ui-btn ui-btn-secondary" disabled={busy !== ''} onClick={() => setAsking(one)}>
                              Disable
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </section>

      <dialog class="a-ask" ref={dialog} aria-labelledby="a-ask-title" onClose={() => setAsking(undefined)}>
        {asking ? (
          <>
            <h2 id="a-ask-title">Disable {asking.email}?</h2>
            <p>They cannot sign in from that moment, and no session of theirs works. You can enable them again on this page.</p>
            <p class="a-actions a-ask-actions">
              <button type="button" class="ui-btn ui-btn-secondary" onClick={() => dialog.current?.close()}>
                Keep them
              </button>
              <button type="button" class="ui-btn ui-btn-primary" onClick={() => void turn(asking, true)}>
                Disable
              </button>
            </p>
          </>
        ) : null}
      </dialog>
    </div>
  );
}

/** The styles of the team page. Tokens only, as everywhere. From 48rem the table is a table; under it each row is a card, so a phone never scrolls the page sideways. */
const TEAM_CSS = `
.a-page{display:grid;gap:var(--space-gap);align-content:start}
.a-head{display:grid;gap:.2rem}
.a-block{display:grid;gap:.6rem}
.a-title{margin:0;font-family:var(--font-body);font-size:var(--text-base);font-weight:var(--weight-bold);line-height:var(--leading-snug)}
.a-alert{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;margin:0;padding:.7rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
.a-retry{min-height:var(--tap-min);padding:0 .6rem;border-radius:8px;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em}
.a-team .a-hint{margin:0}
.a-invite{display:grid;gap:.5rem;padding:.85rem;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface);max-width:34rem}
.a-check{display:inline-flex;align-items:center;gap:.55rem;min-height:var(--tap-min);color:var(--ink);font-size:var(--text-sm);font-weight:var(--weight-medium);cursor:pointer}
.a-check input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:var(--ink)}
.a-check:has(input:focus-visible){outline:3px solid var(--ink);outline-offset:2px}
.a-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin:0;padding:0}
.a-made{display:grid;gap:.4rem;padding:.85rem;border:var(--border-w) var(--border-style) var(--line-strong);border-radius:8px;background:var(--tint);max-width:34rem}
/* The link's field (issue #313, item 12): a text area that wraps its text at any character, as tall as its text and no taller, with no handle to drag. */
.a-made textarea{display:block;resize:none;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere}
.a-said{margin:0;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink);overflow-wrap:anywhere}
.a-team-table{width:100%;border-collapse:collapse;font-size:var(--text-sm);color:var(--ink)}
.a-team-table th{padding:.5rem .6rem;border-block-end:var(--border-w) var(--border-style) var(--line-strong);font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted);text-align:start}
.a-team-table td{padding:.5rem .6rem;border-block-end:var(--border-w) var(--border-style) var(--line);vertical-align:middle;overflow-wrap:anywhere}
.a-team-table tr:last-child td{border-block-end:0}
.a-email{font-weight:var(--weight-medium)}
.a-you{margin-inline-start:.5rem;padding:.05rem .5rem;border-radius:var(--radius-pill);background:var(--tint);color:var(--ink);font-size:var(--text-xs);font-weight:var(--weight-bold)}
.a-row-tools{display:inline-flex;flex-wrap:wrap;gap:.4rem}
.a-ask{width:min(30rem,calc(100vw - 2rem));margin:auto;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface);color:var(--ink);box-shadow:var(--shadow-md)}
.a-ask::backdrop{background:var(--scrim)}
.a-ask h2{margin:0 0 .4rem;font-family:var(--font-body);font-size:var(--text-lg);overflow-wrap:anywhere}
.a-ask p{margin:0;color:var(--body)}
.a-ask-actions{margin-block-start:var(--space-gap);justify-content:flex-end}
.a-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.a-made-tools > *{flex:1 1 11rem}
/* On a desk the last column is named for the eye too; under 48rem each row is a card and each field says its own name. */
@media (min-width:48rem){.a-team-table th .a-hidden{position:static;width:auto;height:auto;overflow:visible;clip-path:none}}
@media (max-width:47.99rem){
.a-team-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.a-team-table,.a-team-table tbody,.a-team-table tr,.a-team-table td{display:block;width:100%}
.a-team-table tr{display:grid;gap:.25rem;padding:.6rem .75rem;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface)}
.a-team-table tr + tr{margin-block-start:.5rem}
.a-team-table td{padding:0;border:0}
.a-team-table td::before{content:attr(data-label);display:block;font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
}
`;
