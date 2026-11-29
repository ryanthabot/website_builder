// The page of a reset link (Task 4.8): `/admin/reset?token=…`.
//
// The token is in the address of the page, and goes to the plan's client alone: into no log, no store of the browser,
// no message and no other host. It leaves the address as soon as the page has read it (issue #310, item 1 of #245), and
// lives on in memory alone: a reload finds none, and the page says so, and where to go (`NoLink`). It leaves the
// address too once the link is spent or refused.
//
// The reset route takes no address and signs nobody in (J.2, after the security review of PR #227): the page learns
// the administrator's address from the route that says what a link is for, before it derives a key with it. The
// password lives in the fields for the submit alone.
import { useEffect, useState } from 'preact/hooks';
import { ApiError } from '../../shared/api';
import { link, resetPassword } from '../api';
import { AuthShell, NewPasswordForm } from '../AdminShell';
import { failure, newPassword } from '../auth/client';
import { forget, InvalidLink, NoLink, RELOAD } from './AcceptPage';

/** The codes that say a link will never work in this browser again. */
const SPENT = ['invalid-link', 'invalid-token', 'wrong-email'];

/**
 * Redeems a reset link with a new password. Answers `reset` (nobody is signed in: the next page says so), or the
 * sentence the page shows and whether the link is spent, in which case `spent` is called.
 */
export async function resetWith(token: string, password: string, spent: () => void = () => forget('/admin/reset')): Promise<'reset' | { notice: string; spent: boolean }> {
  // An address with no token is not a link at all: the server is not asked.
  if (token === '') return { notice: 'There is no link in this address.', spent: false };
  let email: string;
  try {
    email = (await link(token)).email;
    await resetPassword({ token, ...(await newPassword(email, password)) });
  } catch (error) {
    const gone = error instanceof ApiError && SPENT.includes(error.code);
    if (gone) spent();
    return { notice: failure(error), spent: gone };
  }
  // The link is spent: outside the try, so a fault here is never shown as the server's.
  spent();
  return 'reset';
}

export function ResetPage({ token }: { token: string }) {
  /** The address the link was made for, `invalid` for a link that does not work, `no-link` for an address that holds none, `done` once the password is changed, and nothing until the server said. */
  const [state, setState] = useState<{ email: string } | 'invalid' | 'no-link' | 'done' | undefined>(undefined);

  useEffect(() => {
    document.title = 'Set a new password · Website Creator';
    // An address with no token holds no link (a reload, the history): the server is not asked, and the page says where to go.
    if (token === '') {
      setState('no-link');
      return;
    }
    // The page has read the token: it leaves the address now, before the server is asked, and lives on in the prop alone.
    forget('/admin/reset');
    let live = true;
    link(token).then(
      (answer) => {
        if (live) setState({ email: answer.email });
      },
      () => {
        forget('/admin/reset');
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
  if (state === 'done') {
    return (
      <AuthShell>
        <h1>Your password is changed</h1>
        <p class="a-ok" role="status">
          Sign in with the new password.
        </p>
        <p class="a-hint">
          <a class="a-link" href="/admin/login">
            Sign in
          </a>
        </p>
      </AuthShell>
    );
  }
  const email = state.email;
  return (
    <AuthShell>
      <h1>Set a new password</h1>
      <p class="a-for">
        Set a new password for <strong>{email}</strong>. Nobody is signed in by this: you sign in with the new password afterwards.
      </p>
      <NewPasswordForm
        button="Save my new password"
        onSubmit={async (password) => {
          const outcome = await resetWith(token, password);
          if (outcome === 'reset') {
            setState('done');
            return '';
          }
          if (outcome.spent) setState('invalid');
          return outcome.notice;
        }}
      />
      <p class="a-hint">{RELOAD}</p>
    </AuthShell>
  );
}
