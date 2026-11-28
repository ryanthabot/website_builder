// The login page (Task 4.8): `/admin/login`.
//
// The password is typed here and leaves as a key alone: `signIn` asks for the salt, derives the key in the browser
// (`auth/client.ts`) and sends that. It is kept in a field for the submit alone and emptied as the submit leaves,
// refused or not. One sentence answers a wrong password and an unknown address, so neither can be told from the other.
//
// The bot check's token (J.2) is had from the widget and given to the client once: it is kept nowhere.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { getConfig } from '../../shared/api';
import { setTurnstileSiteKey, turnstileToken } from '../../shared/turnstile';
import { login, loginParams } from '../api';
import { AuthShell, Notice, Working } from '../AdminShell';
import { deriveAuthKey, failure, WRONG } from '../auth/client';

/**
 * Signs an administrator in: the salt of the address, the key derived with it, the token of the bot check, and the
 * sign-in itself. Answers `signed-in`, or the one sentence the page shows. Nothing of the password is sent.
 */
export async function signIn(input: { email: string; password: string; token: () => Promise<string> }): Promise<'signed-in' | { notice: string }> {
  try {
    const { salt, iterations } = await loginParams(input.email);
    const authKey = await deriveAuthKey(input.email, input.password, salt, iterations);
    await login({ email: input.email, authKey, turnstileToken: await input.token() });
    return 'signed-in';
  } catch (error) {
    return { notice: failure(error) };
  }
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  /** Where the bot check draws its widget, in the visitor's sight: the check may ask them something. */
  const bot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The bot check's site key (J.1), which the widget is drawn with. Without it no token can be had.
    getConfig().then((config) => setTurnstileSiteKey(config.turnstileSiteKey), () => undefined);
    document.title = 'Sign in · Website Creator';
  }, []);

  const submit = async (event: TargetedEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const typed = password;
    // The password leaves the field with the submit, whatever the server answers.
    setPassword('');
    if (!email.trim() || !typed) {
      setNotice('Type your email and your password.');
      return;
    }
    setNotice('');
    setBusy(true);
    const outcome = await signIn({ email: email.trim(), password: typed, token: () => turnstileToken(bot.current ?? document.body) });
    if (outcome === 'signed-in') {
      location.assign('/admin');
      return;
    }
    setNotice(outcome.notice);
    setBusy(false);
  };

  return (
    <AuthShell>
      <h1>Sign in</h1>
      <p class="a-lede">Sign in to the admin panel of Website Creator.</p>
      <form class="a-form" onSubmit={(event) => void submit(event)} noValidate>
        <div class="ui-field">
          <label for="a-email">Email</label>
          <input id="a-email" name="email" type="email" autocomplete="username" autocapitalize="off" spellcheck={false} value={email} onInput={(event) => setEmail((event.currentTarget as HTMLInputElement).value)} />
        </div>
        <div class="ui-field">
          <label for="a-password">Password</label>
          <input id="a-password" name="password" type="password" autocomplete="current-password" value={password} onInput={(event) => setPassword((event.currentTarget as HTMLInputElement).value)} />
        </div>
        <Working on={busy} />
        <Notice text={notice} />
        <p class="a-actions">
          <button type="submit" class="ui-btn ui-btn-primary">
            Log in
          </button>
        </p>
        <div class="a-bot" ref={bot} />
      </form>
      <p class="a-hint">Forgot your password? Ask another administrator for a link to set a new one.</p>
    </AuthShell>
  );
}

export { WRONG };
