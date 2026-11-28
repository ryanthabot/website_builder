// The page of an invitation (Task 4.8): `/admin/accept?token=…`.
//
// The token is in the address of the page, and goes to the plan's client alone: into no log, no store of the browser,
// no message and no other host. It leaves the address once the link is spent or refused (`forget`).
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
  /** The address the link was made for, `invalid` for a link that does not work, and nothing until the server said. */
  const [state, setState] = useState<{ email: string } | 'invalid' | undefined>(undefined);

  useEffect(() => {
    document.title = 'Create your password · Website Creator';
    if (token === '') {
      setState('invalid');
      return;
    }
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
    </AuthShell>
  );
}
