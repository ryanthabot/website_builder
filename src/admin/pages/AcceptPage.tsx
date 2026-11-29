// The page of an invitation (Task 4.8): `/admin/accept?token=…`.
//
// The token is in the address of the page, and goes to the plan's client alone: into no log, no store of the browser,
// no message and no other host. It leaves the address as soon as the page has read it (issue #310, item 1 of #245), and
// lives on in memory alone: in no history entry, no bookmark and no address that is shared. A reload finds none, and the
// page says so, and where to go (`NoLink`). It leaves the address too once the link is spent (`forget`).
//
// A first call that fails is not always a spent link (issue #329): a network fault, the limit of five calls a minute
// or a fault of the server may pass, and the token is still in the memory of the page, where a reload cannot find it.
// So the page tells the one from the other, as its submit does (`SPENT`): a spent link says so for good, and any
// other failure offers "Try again", which asks the server again with the same token (`LinkNotOpened`).
//
// A key is derived with an address, and only the server knows which address an invitation was made for. So the page
// asks first (`POST /api/admin/team/link`), which spends nothing, and derives with the address it answers. The
// password lives in the fields for the submit alone.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError } from '../../shared/api';
import { acceptInvite, link } from '../api';
import { AuthShell, NewPasswordForm } from '../AdminShell';
import { failure, newPassword } from '../auth/client';

/** Takes the token out of the page's address: it is no use to anybody there, and a history should not hold it. */
export const forget = (path: string): void => history.replaceState(null, '', path);

/** Said on a page of a one-time link while the password is set: what a reload does. */
export const RELOAD = 'Keep this page open while you set your password. The link is no longer in the address of this page, so a reload cannot continue here: open the link again from the mail instead.';

/**
 * The page of an address that holds no link: its page was reloaded, or opened again from the browser's history, after
 * the link left the address. It says what happened and where to go, and asks for nothing. The link itself is still
 * good until it is used, so one opened again from the mail works.
 */
export function NoLink() {
  return (
    <AuthShell>
      <h1>Open your link again from the mail</h1>
      <p class="a-lede">This page has no link. For your safety, a link's secret leaves this page's address as soon as the page opens it, so a page that is reloaded, or opened again from the browser's history, cannot use it.</p>
      <p class="a-lede">If you have not set your password yet, open the link again from the mail you were sent. If you have, sign in with it.</p>
      <p class="a-hint">
        <a class="a-link" href="/admin/login">
          Sign in
        </a>
      </p>
    </AuthShell>
  );
}

/** The codes that say a link will never work in this browser again: it was spent, or it is for another address, or the address has an administrator. */
const SPENT = ['invalid-link', 'invalid-token', 'wrong-email', 'already-admin'];

/** The page of a link that does not work: it says so, and asks for nothing. */
export function InvalidLink({ notice }: { notice: string }) {
  return (
    <AuthShell>
      <h1>This link does not work</h1>
      <p class="a-lede">It may have been used already, or it has run out. Ask the person who sent it to send a new link.</p>
      <p class="a-alert" role="alert">
        {notice}
      </p>
      <p class="a-hint">
        <a class="a-link" href="/admin/login">
          Sign in
        </a>
      </p>
    </AuthShell>
  );
}

/**
 * The page of a link that could not be opened just now (issue #329): the server was not reached, the limit of five
 * calls a minute was met, or the server failed. None of that says the link is bad, and the token is still in the
 * memory of the page alone, so the page asks again on "Try again". The words are a status the first time, so a reader
 * is told without being interrupted, and an alert after a try that failed, since the person then asked for the link to
 * be opened.
 */
export function LinkNotOpened({ notice, again, onTry }: { notice: string; again: boolean; onTry: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // After a try that failed, the focus goes back to its button: that button left the page while the server was asked.
    if (again) button.current?.focus();
  }, [again]);
  return (
    <AuthShell>
      <h1>We could not open your link</h1>
      <p class="a-lede">Your link could not be opened just now. This often passes in a moment, so try again here. Do not reload this page: the link is no longer in its address.</p>
      <p class={again ? 'a-alert' : 'a-status'} role={again ? 'alert' : 'status'}>
        {notice}
      </p>
      <p class="a-actions">
        <button type="button" class="ui-btn ui-btn-secondary" ref={button} onClick={onTry}>
          Try again
        </button>
      </p>
    </AuthShell>
  );
}

/** Whether the page shows a link that could not be opened just now. */
export const notOpened = (state: unknown): state is { failed: { notice: string; again: boolean } } => typeof state === 'object' && state !== null && 'failed' in state;

/**
 * Redeems an invitation with a new password. Answers `signed-in` (the route signs the new administrator in), or the
 * sentence the page shows and whether the link is spent, in which case `spent` is called.
 */
export async function acceptInvitation(token: string, password: string, spent: () => void = () => forget('/admin/accept')): Promise<'signed-in' | { notice: string; spent: boolean }> {
  if (token === '') return { notice: 'There is no link in this address.', spent: false };
  let email: string;
  try {
    email = (await link(token)).email;
    await acceptInvite({ token, email, ...(await newPassword(email, password)) });
  } catch (error) {
    const gone = error instanceof ApiError && SPENT.includes(error.code);
    if (gone) spent();
    return { notice: failure(error), spent: gone };
  }
  // The link is spent: outside the try, so a fault here is never shown as the server's.
  spent();
  return 'signed-in';
}

export function AcceptPage({ token }: { token: string }) {
  /** The address the link was made for, `invalid` for a link that does not work, `no-link` for an address that holds none, `failed` for a link that could not be opened just now (issue #329), and nothing until the server said. */
  const [state, setState] = useState<{ email: string } | 'invalid' | 'no-link' | { failed: { notice: string; again: boolean } } | undefined>(undefined);
  /** False once the page is gone: an answer of the link that comes then sets no state. */
  const live = useRef(true);

  /**
   * Asks the server what the link is for: as the page opens, and again on "Try again", with the token the page holds
   * in memory alone. A spent link will never work in this browser, so the page says so. Any other refusal may pass,
   * and the page keeps the token for another try.
   */
  const open = (): void => {
    // The words of a failure are an alert once a try was made: the person asked for the link to be opened.
    const again = notOpened(state);
    setState(undefined);
    link(token).then(
      (answer) => {
        if (live.current) setState({ email: answer.email });
      },
      (error: unknown) => {
        if (!live.current) return;
        if (error instanceof ApiError && SPENT.includes(error.code)) {
          forget('/admin/accept');
          setState('invalid');
          return;
        }
        setState({ failed: { notice: failure(error), again } });
      },
    );
  };

  useEffect(() => {
    document.title = 'Create your password · Website Creator';
    // An address with no token holds no link (a reload, the history): the server is not asked, and the page says where to go.
    if (token === '') {
      setState('no-link');
      return;
    }
    // The page has read the token: it leaves the address now, before the server is asked, and lives on in the prop alone.
    forget('/admin/accept');
    live.current = true;
    open();
    return () => {
      live.current = false;
    };
  }, [token]);

  if (state === undefined) {
    return (
      <AuthShell>
        <p class="a-status" role="status">
          We are opening your link…
        </p>
      </AuthShell>
    );
  }
  if (state === 'no-link') return <NoLink />;
  if (state === 'invalid') {
    return <InvalidLink notice={failure(new ApiError(400, 'invalid-link'))} />;
  }
  if (notOpened(state)) return <LinkNotOpened notice={state.failed.notice} again={state.failed.again} onTry={open} />;
  const email = state.email;
  return (
    <AuthShell>
      <h1>Create your password</h1>
      <p class="a-for">
        You were invited to be an administrator of Website Creator, for <strong>{email}</strong>. Choose a password for that address.
      </p>
      <NewPasswordForm
        button="Create my password"
        onSubmit={async (password) => {
          const outcome = await acceptInvitation(token, password);
          if (outcome === 'signed-in') {
            location.assign('/admin');
            return '';
          }
          return outcome.notice;
        }}
      />
      <p class="a-hint">{RELOAD}</p>
    </AuthShell>
  );
}
