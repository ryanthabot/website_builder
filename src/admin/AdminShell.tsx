// What the pages of the admin panel share (Task 4.8): the panel's shell, the shell of the four pages that need no
// session, the form of a new password, and the stylesheet. Tokens alone, as everywhere: no colour and no font is
// written here.
//
// The pages are drawn by value: everything a person typed is text, never markup. Nothing under this folder writes a
// log, a store of the browser or a request of its own: the plan's client (`api.ts`) speaks to the server.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren, TargetedEvent } from 'preact';
import { logout } from './api';
import { loggedInAdmin, passwordProblem } from './auth/client';

/** The styles of the admin panel. */
export const ADMIN_CSS = `
.a-bar{padding-block:.85rem;border-bottom:1px solid var(--line);background:var(--surface)}
.a-bar-in{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem var(--space-gap)}
.a-bar-side{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .9rem}
.a-brand{display:inline-flex;align-items:center;min-height:var(--tap-min);font-family:var(--font-display);font-weight:var(--weight-display);font-size:var(--text-lg);color:var(--ink);text-decoration:none}
.a-brand:hover{color:var(--action-text)}
.a-tag{padding:.15rem .6rem;border:1px solid var(--line);border-radius:var(--radius-pill);font-size:var(--text-xs);font-weight:var(--weight-medium);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.a-who{margin:0;font-size:var(--text-sm);color:var(--muted);overflow-wrap:anywhere}
.a-out{min-height:var(--tap-min);padding-block:.3rem;font-size:var(--text-sm)}
/* On a phone the bar is two rows: the name and the way out, then who is signed in (Task 4.10, for the pages that sit in it). */
@media (max-width:47.99rem){.a-bar-in{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 var(--space-gap)}.a-bar-side{display:contents}.a-brand{grid-area:1 / 1}.a-out{grid-area:1 / 2;justify-self:end}.a-tag{grid-area:2 / 1;justify-self:start}.a-who{grid-area:2 / 2;justify-self:end;text-align:end}}
.a-main{padding-block:var(--space-content) var(--space-section);min-height:60vh}
.a-auth{display:grid;place-items:center;min-height:calc(100vh - 3.6rem);padding-block:var(--space-content) var(--space-section);padding-inline:var(--gutter)}
.a-card{width:min(27rem,100%);display:grid;gap:var(--space-gap);margin:0;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);background:var(--surface)}
.a-card h1{margin:0;font-size:var(--text-xl)}
.a-lede{margin:0;color:var(--body)}
.a-for{margin:0;color:var(--body);overflow-wrap:anywhere}
.a-for strong{color:var(--ink);font-weight:var(--weight-medium)}
.a-form{display:grid;gap:var(--space-gap)}
.a-hint{font-size:var(--text-sm);color:var(--muted)}
.a-actions{display:grid;gap:.6rem;margin:0}
.a-status{margin:0;padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink)}
.a-alert{margin:0;padding:.75rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
.a-ok{margin:0;padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink);font-weight:var(--weight-medium)}
.a-link{color:var(--action-text);text-decoration:underline;text-underline-offset:.2em}
.a-bot{min-height:0;margin:0}
.a-bot:empty{display:none}
`;

/** Said while the slow work runs: a status, so a reader of the page is told without being interrupted. */
export const WORKING = 'Working…';

export function Working({ on }: { on: boolean }) {
  return on ? <p class="a-status" role="status">{WORKING}</p> : null;
}

/** A refusal, in the page's own words: one alert, and none while there is nothing to say. */
export function Notice({ text }: { text: string }) {
  return text ? (
    <p class="a-alert" role="alert">
      {text}
    </p>
  ) : null;
}

/** The shell of the four pages that need no session: the bar with the name, and one card in the middle of the page. */
export function AuthShell({ children }: { children: ComponentChildren }) {
  return (
    <>
      <style>{ADMIN_CSS}</style>
      <a class="ui-skip-link" href="#main">
        Skip to content
      </a>
      <header class="a-bar">
        <div class="ui-container a-bar-in">
          <a class="a-brand" href="/">
            Website Creator
          </a>
          <span class="a-tag">Admin</span>
        </div>
      </header>
      <main id="main" class="a-auth">
        <div class="a-card">{children}</div>
      </main>
    </>
  );
}

/** Signs out and goes to the login page. A server that cannot be reached is no reason to stay on a page that is not anybody's. */
async function signOut(): Promise<void> {
  try {
    await logout();
  } catch {
    // The next page says that the server could not be reached.
  }
  location.assign('/admin/login');
}

/**
 * The shell of every page of the panel. It asks the server who is signed in before it draws anything: for nobody, the
 * page is the login page's, and `replace` leaves no way back to a page that is not theirs. While it asks, nothing of
 * the panel is drawn.
 */
export function AdminShell({ children }: { children: ComponentChildren }) {
  const [me, setMe] = useState<{ id: string; email: string } | null | undefined>(undefined);
  useEffect(() => {
    void loggedInAdmin().then(setMe);
  }, []);
  useEffect(() => {
    if (me === null) location.replace('/admin/login');
  }, [me]);
  if (!me) {
    return (
      <>
        <style>{ADMIN_CSS}</style>
        <a class="ui-skip-link" href="#main">
          Skip to content
        </a>
        <main id="main" class="a-auth">
          <p class="a-status" role="status">
            We are checking your session…
          </p>
        </main>
      </>
    );
  }
  return (
    <>
      <style>{ADMIN_CSS}</style>
      <a class="ui-skip-link" href="#main">
        Skip to content
      </a>
      <header class="a-bar">
        <div class="ui-container a-bar-in">
          <a class="a-brand" href="/admin">
            Website Creator
          </a>
          <div class="a-bar-side">
            <span class="a-tag">Admin</span>
            <p class="a-who">{me.email}</p>
            <button type="button" class="ui-btn ui-btn-secondary a-out" onClick={() => void signOut()}>
              Log out
            </button>
          </div>
        </div>
      </header>
      <main id="main" class="ui-container a-main">
        {children}
      </main>
    </>
  );
}

/** The two fields of a new password. The password lives in the fields for the submit alone: they are emptied as it leaves, refused here or by the server. */
export function NewPasswordForm({
  button,
  before,
  onSubmit,
}: {
  /** The words of the button. */
  button: string;
  /** Fields that come before the two, on a page that asks for more. */
  before?: ComponentChildren;
  /** Does the work with the password. Answers a sentence of the page when it refused, and nothing once it is done. */
  onSubmit: (password: string) => Promise<string>;
}) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const submit = async (event: TargetedEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const problem = passwordProblem(password, again);
    // The password leaves the fields with the submit.
    setPassword('');
    setAgain('');
    if (problem) {
      setNotice(problem);
      return;
    }
    setNotice('');
    setBusy(true);
    try {
      const said = await onSubmit(password);
      if (said) {
        setNotice(said);
        setBusy(false);
      }
    } catch {
      // The key could not be derived in this browser: the page says so and asks for nothing.
      setNotice('We could not turn your password into a key in this browser. Try a current browser, or ask for a new link.');
      setBusy(false);
    }
  };

  return (
    <form class="a-form" onSubmit={(event) => void submit(event)} noValidate>
      {before}
      <div class="ui-field">
        <label for="a-password">Password</label>
        <input id="a-password" type="password" autocomplete="new-password" aria-describedby="a-password-hint" value={password} onInput={(event) => setPassword((event.currentTarget as HTMLInputElement).value)} />
        <span class="a-hint" id="a-password-hint">At least 12 characters. It is turned into a key in this browser, and only the key is sent.</span>
      </div>
      <div class="ui-field">
        <label for="a-password-again">Password again</label>
        <input id="a-password-again" type="password" autocomplete="new-password" value={again} onInput={(event) => setAgain((event.currentTarget as HTMLInputElement).value)} />
      </div>
      <Working on={busy} />
      <Notice text={notice} />
      <p class="a-actions">
        <button type="submit" class="ui-btn ui-btn-primary">
          {button}
        </button>
      </p>
    </form>
  );
}
