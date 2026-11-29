// The page of an invitation (Task 4.8): `/admin/accept?token=…`.
//
// The token is in the address of the page, and goes to the plan's client alone: into no log, no store of the browser,
// no message and no other host. It leaves the address as soon as the page has read it (issue #310, item 1 of #245), and
// lives on in memory alone: in no history entry, no bookmark and no address that is shared. A reload finds none, and the
// page says so, and where to go (`NoLink`). It leaves the address too once the link is spent or refused (`forget`).
//
// A key is derived with an address, and only the server knows which address an invitation was made for. So the page
// asks first (`POST /api/admin/team/link`), which spends nothing, and derives with the address it answers. The
// password lives in the fields for the submit alone.
import { useEffect, useState } from 'preact/hooks';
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
  /** The address the link was made for, `invalid` for a link that does not work, `no-link` for an address that holds none, and nothing until the server said. */
  const [state, setState] = useState<{ email: string } | 'invalid' | 'no-link' | undefined>(undefined);

  useEffect(() => {
    document.title = 'Create your password · Website Creator';
    // An address with no token holds no link (a reload, the history): the server is not asked, and the page says where to go.
    if (token === '') {
      setState('no-link');
      return;
    }
    // The page has read the token: it leaves the address now, before the server is asked, and lives on in the prop alone.
    forget('/admin/accept');
    let live = true;
    link(token).then(
      (answer) => {
        if (live) setState({ email: answer.email });
      },
      () => {
        forget('/admin/accept');
        if (live) setState('invalid');
      },
    );
    return () => {
      live = false;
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
