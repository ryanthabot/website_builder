// The setup page (Task 4.8): `/admin/setup`.
//
// It works once, while no administrator exists. The page asks the server whether that is so before it draws a field:
// once an account exists it says so and offers the way to the login page. The setup key and the password are kept in
// fields for the submit alone and leave as the key is derived: the key of the setup is sent as it was typed (the
// server compares it), the password never is.
import { useEffect, useState } from 'preact/hooks';
import { needsSetup, setup } from '../api';
import { AuthShell, NewPasswordForm } from '../AdminShell';
import { failure, newPassword } from '../auth/client';

/** What the page says once an administrator exists. */
export const SETUP_CLOSED = 'This website is already set up: an administrator exists, so the setup is closed for good.';

export function SetupClosed() {
  return (
    <AuthShell>
      <h1>Already set up</h1>
      <p class="a-lede">{SETUP_CLOSED}</p>
      <p class="a-hint">
        <a class="a-link" href="/admin/login">
          Sign in
        </a>
      </p>
    </AuthShell>
  );
}

/** Makes the first administrator and signs them in. Answers `signed-in`, or the one sentence the page shows. */
export async function createFirst(input: { setupKey: string; email: string; password: string }): Promise<'signed-in' | { notice: string }> {
  try {
    await setup({ setupKey: input.setupKey, email: input.email, ...(await newPassword(input.email, input.password)) });
    return 'signed-in';
  } catch (error) {
    return { notice: failure(error) };
  }
}

function SetupForm() {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');

  const submit = async (password: string): Promise<string> => {
    // The setup key leaves the field with the submit, as a password does.
    const typed = key;
    setKey('');
    if (!typed.trim()) return 'Type the setup key.';
    if (!email.trim()) return 'Type your email address.';
    const outcome = await createFirst({ setupKey: typed.trim(), email: email.trim(), password });
    if (outcome === 'signed-in') {
      location.assign('/admin');
      return '';
    }
    return outcome.notice;
  };

  return (
    <NewPasswordForm
      button="Create my account"
      before={
        <>
          <div class="ui-field">
            <label for="a-setup-key">Setup key</label>
            <input id="a-setup-key" name="setup-key" type="password" autocomplete="off" aria-describedby="a-setup-key-hint" value={key} onInput={(event) => setKey((event.currentTarget as HTMLInputElement).value)} />
            <span class="a-hint" id="a-setup-key-hint">The key the server was given when it was set up. Whoever holds it can make the first administrator, so it is asked for once, here.</span>
          </div>
          <div class="ui-field">
            <label for="a-email">Email</label>
            <input id="a-email" name="email" type="email" autocomplete="username" autocapitalize="off" spellcheck={false} value={email} onInput={(event) => setEmail((event.currentTarget as HTMLInputElement).value)} />
            <span class="a-hint">You sign in with this address, so use one you keep.</span>
          </div>
        </>
      }
      onSubmit={submit}
    />
  );
}

export function SetupPage() {
  /** Whether the setup is open, null when the server could not say, and nothing until it has. */
  const [open, setOpen] = useState<boolean | null | undefined>(undefined);

  useEffect(() => {
    document.title = 'Set up · Website Creator';
    needsSetup().then(
      (answer) => setOpen(answer.setup === true),
      () => setOpen(null),
    );
  }, []);

  if (open === undefined) {
    return (
      <AuthShell>
        <p class="a-status" role="status">
          We are opening the setup…
        </p>
      </AuthShell>
    );
  }
  if (open === null) {
    return (
      <AuthShell>
        <h1>We could not reach the server</h1>
        <p class="a-lede">{failure(undefined)}</p>
      </AuthShell>
    );
  }
  if (!open) return <SetupClosed />;
  return (
    <AuthShell>
      <h1>Set up the admin panel</h1>
      <p class="a-lede">Create the first administrator. This works once: the setup closes for good when an account exists.</p>
      <SetupForm />
    </AuthShell>
  );
}
