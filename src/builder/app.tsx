import { useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { effect } from '@preact/signals';
import { getConfig } from '../shared/api';
import { setTurnstileSiteKey } from '../shared/turnstile';
import { ReviewPage } from '../review/ReviewPage';
import { AdminShell } from '../admin/AdminShell';
import { DashboardPage } from '../admin/pages/DashboardPage';
import { DemoPage } from '../admin/pages/DemoPage';
import { DesignPage } from '../admin/pages/DesignPage';
import { EditDesignPage } from '../admin/pages/EditDesignPage';
import { AcceptPage } from '../admin/pages/AcceptPage';
import { LoginPage } from '../admin/pages/LoginPage';
import { ResetPage } from '../admin/pages/ResetPage';
import { SetupPage } from '../admin/pages/SetupPage';
import { draftPhotos, MAX_PHOTOS, setMaxPhotos } from './photos/store';
import { forgetChangedFaults, config, snapshot, step } from './state';
import { saveLocalDraft } from './state/draft';
import { ContentStep } from './pages/ContentStep';
import { DesignStep } from './pages/DesignStep';
import { SendStep } from './pages/SendStep';
import { StartPage } from './pages/StartPage';
import { StepShell } from './pages/StepShell';

/**
 * The styles of the shell around the designer. Tokens only, as everywhere. Task 3.8's pass and Task 3.9's pages give the
 * designer its real stylesheet; these are what the shell needs to be usable on a phone and on a desk from its first day.
 */
const SHELL_CSS = `
.b-bar{padding-block:.85rem;border-bottom:1px solid var(--line)}
.b-brand{font-family:var(--font-display);font-weight:var(--weight-display);font-size:var(--text-lg);color:var(--ink)}
.b-main{padding-block:var(--space-content) var(--space-section);min-height:60vh}
.b-start{max-width:38rem;display:grid;gap:var(--space-gap);justify-items:start}
.b-start h1{margin:0}
.b-industries{display:grid;gap:var(--space-gap);padding:0;list-style:none;width:100%}
.b-industry{border:1px solid var(--line);border-radius:var(--card-radius);padding:var(--pad-card);background:var(--surface)}
.b-industry h2{font-size:var(--text-lg)}
.b-industry ul{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:.6rem}
.b-status{margin:0}
.b-status a{text-decoration:underline;text-underline-offset:.2em}
.b-frame{display:block;width:100%;height:calc(100vh - 12rem);min-height:24rem;border:0;border-radius:var(--radius-md);background:var(--surface)}
.b-step-title{margin:0 0 1.25rem}
`;

function Shell({ children }: { children: ComponentChildren }) {
  return (
    <>
      <style>{SHELL_CSS}</style>
      <a class="ui-skip-link" href="#main">Skip to content</a>
      <header class="b-bar">
        <div class="ui-container"><a class="b-brand" href="/">Website Creator</a></div>
      </header>
      <main id="main" class="ui-container b-main">{children}</main>
    </>
  );
}

/** A part of the address as text. One that is not a well-formed address is given as it came, and never shown. */
function textOfAddress(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/**
 * The admin panel (Part 4), picked from the path as the builder's pages are. The token of a one-time link (an
 * invitation, a reset) is in the query of its page's address: it is given to that page alone, which gives it to the
 * plan's client, and is written nowhere else on this side. Every other page of the panel sits in the shell that asks
 * who is signed in first.
 */
function AdminPages() {
  const path = location.pathname;
  const token = new URLSearchParams(location.search).get('token') ?? '';
  if (path === '/admin/setup') return <SetupPage />;
  if (path === '/admin/login') return <LoginPage />;
  if (path === '/admin/accept') return <AcceptPage token={token} />;
  if (path === '/admin/reset') return <ResetPage token={token} />;
  // Task 4.9: the dashboard and the inbox, in the shell that asks first who is signed in.
  if (path === '/admin') {
    return (
      <AdminShell>
        <DashboardPage />
      </AdminShell>
    );
  }
  // Task 4.10: the page of one design and its edit page, in the same shell; and the demo, which fills the window
  // and stands behind the same session check without the shell's bar.
  const design = /^\/admin\/designs\/([^/]+)(\/edit|\/demo)?$/.exec(path);
  if (design) {
    // The id in the address is text: it is sent as the route's parameter, and shown nowhere.
    const id = textOfAddress(design[1]!);
    const query = new URLSearchParams(location.search);
    const asked = Number(query.get('v') ?? query.get('version'));
    const version = Number.isSafeInteger(asked) && asked > 0 ? asked : undefined;
    if (design[2] === '/demo') return <DemoPage id={id} version={version} />;
    return (
      <AdminShell>
        {design[2] === '/edit' ? <EditDesignPage id={id} section={query.get('section') ?? undefined} /> : <DesignPage id={id} version={version} />}
      </AdminShell>
    );
  }
  return (
    <AdminShell>
      <h1>{path === '/admin' ? 'Dashboard' : 'Not here yet'}</h1>
      <p class="a-lede">This part of the admin panel is not built yet. The designs, the team and the downloads will be here.</p>
    </AdminShell>
  );
}

/**
 * The page is picked from the path: `/` is the builder, `/d/<token>` is the review page of Task 3.7, and `/admin` and
 * everything under it is the admin panel of Part 4. The token of a private link is the rest of the address after `/d/`:
 * it is given to the review page alone, which gives it to the plan's client, and is written nowhere else on this side.
 */
export function App() {
  const path = location.pathname;
  if (path === '/d' || path.startsWith('/d/')) {
    return (
      <Shell>
        <ReviewPage token={path.slice(3)} />
      </Shell>
    );
  }
  if (path === '/admin' || path.startsWith('/admin/')) return <AdminPages />;
  return <Builder />;
}

/** The designer: the start page, then one page per step. */
function Builder() {
  // Every change is kept in the browser at once, under one key: `/` offers the newest draft back. The photos the
  // visitor added and has not saved are kept with it (Task 3.5), and stay in the browser until they save or send.
  // A message of a refused save is forgotten at a place the visitor changes (Task 3.6).
  useEffect(() => effect(() => {
    if (step.value === 'start') return;
    const visit = snapshot();
    void saveLocalDraft({ ...visit, photos: draftPhotos(visit.content) }).catch(() => undefined);
    forgetChangedFaults();
  }), []);

  // What the server says of itself (J.1): the bot check's site key, and the most photos. Until it has answered, and
  // still then when it could not, no site key is set, so nothing that needs the bot check can be sent.
  useEffect(() => {
    getConfig().then((answer) => {
      const key = typeof answer.turnstileSiteKey === 'string' ? answer.turnstileSiteKey.trim() : '';
      const most = Number.isInteger(answer.maxPhotos) && answer.maxPhotos > 0 ? answer.maxPhotos : MAX_PHOTOS;
      config.value = { libraryVersion: typeof answer.libraryVersion === 'string' ? answer.libraryVersion : '', turnstileSiteKey: key, maxPhotos: most };
      setTurnstileSiteKey(key);
      setMaxPhotos(most);
    }, () => undefined);
  }, []);

  const at = step.value;
  return (
    <Shell>
      {at === 'start' ? (
        <StartPage />
      ) : at === 'design' ? (
        <StepShell title="Design">
          <DesignStep />
        </StepShell>
      ) : at === 'wording' ? (
        <StepShell title="Your wording">
          <ContentStep />
        </StepShell>
      ) : (
        <StepShell title="Review and send">
          <SendStep />
        </StepShell>
      )}
    </Shell>
  );
}
