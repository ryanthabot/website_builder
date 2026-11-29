import { useEffect, useRef, useState } from 'preact/hooks';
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
import { TeamPage } from '../admin/pages/TeamPage';
import { draftPhotos, MAX_PHOTOS, setMaxPhotos } from './photos/store';
import { forgetChangedFaults, config, snapshot, step, type Step } from './state';
import { saveLocalDraft } from './state/draft';
import { ContentStep } from './pages/ContentStep';
import { DesignStep } from './pages/DesignStep';
import { PhotosStep } from './pages/PhotosStep';
import { SendStep } from './pages/SendStep';
import { StartPage } from './pages/StartPage';
import { ToolBar, pageBar } from './shell/ToolBar';
import { STEPS } from './shell/steps';
import { onHomePage, stepChanged } from './shell/StepView';

/**
 * The shell of the page that is not one of the builder's steps: the review page of Task 3.7. It keeps the kit's own look
 * (the library's base, theme and parts, as main.tsx loads them) and takes the tool's bar (`ToolBar`). While a page draws
 * a bar of its own, as the steps of a design being changed do (`review/EditPage.tsx`), the shell draws none and leaves
 * the page the whole width. The admin panel of Part 4 has a shell of its own (`src/admin/AdminShell.tsx`), which asks
 * who is signed in before it draws a page.
 */
const SHELL_CSS = `
.b-main{padding-block:var(--space-content) var(--space-section);min-height:60vh}
.b-main-full{padding-block:0 var(--space-section);min-height:60vh}
.b-status a{text-decoration:underline;text-underline-offset:.2em}
.b-step-title{margin:0 0 1.25rem}
.b-frame{display:block;width:100%;height:calc(100vh - 12rem);min-height:24rem;border:0;border-radius:var(--radius-md);background:var(--surface)}
`;

function Shell({ children }: { children: ComponentChildren }) {
  const own = pageBar.value;
  return (
    <>
      <style>{SHELL_CSS}</style>
      <a class="ui-skip-link" href="#main">Skip to content</a>
      {own ? null : <ToolBar />}
      <main id="main" class={own ? 'b-main b-main-full' : 'ui-container b-main'}>{children}</main>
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
 * The token of a one-time link (an invitation, a reset) is in the query of its page's address: it is read once for a
 * page and given to that page alone, which gives it to the plan's client, and is written nowhere else on this side.
 * The page takes it out of the address as soon as it has read it (issue #310), so a later draw of this picker must not
 * read the address again: from then on the token lives in the picker's state alone.
 */
const oneTimeToken = (): string => new URLSearchParams(location.search).get('token') ?? '';

/**
 * The admin panel (Part 4), picked from the path as the builder's pages are. Every other page of the panel sits in the
 * shell that asks who is signed in first.
 */
function AdminPages() {
  const path = location.pathname;
  const [token] = useState(oneTimeToken);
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
  // Task 4.12: the team page, in the same shell.
  if (path === '/admin/team') {
    return (
      <AdminShell>
        <TeamPage />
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
      <p class="a-lede">This part of the admin panel is not built yet. Deleting a design, and exporting what is stored about it, will be here.</p>
    </AdminShell>
  );
}

/**
 * The builder (issue #234): the bar of the tool, and under it the start page or one step. The design step fills the
 * window: the site scrolls inside its frame. Each step draws its own main region, its toolbar row and its line of help,
 * and gives the bar its primary action.
 */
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

  const tool = useRef<HTMLDivElement>(null);
  // On the owner's home page (plan.md O.6), while a design is open the page gives way to the tool: its own header is
  // neither sticky nor carries "Start designing", and the tool's bar is the one bar that sticks at the top of the window,
  // with the step's action always at hand (issue #234, target 1). The page's stylesheet reads this on <html>. On the
  // start screen, with no design open, the header is as it is. And on each step, on the home page alone, the tool comes
  // to the very top of the window (`stepChanged`, src/builder/shell/StepView.tsx: issue #258, item 3).
  useEffect(() => effect(() => stepChanged(step.value !== 'start', tool)), []);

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
    <div ref={tool} class={`b-tool b-page${at === 'design' ? ' b-page-fixed' : ''}`}>
      {/* Where the tool is the page, this goes to its main. On the owner's home page the tool is one part of the page and
          its root is no main: the page's own skip link goes to the page's main, which holds the designer's region. */}
      {onHomePage() ? null : <a class="b-skip" href="#main">Skip to content</a>}
      <ToolBar steps={STEPS} current={at} onGo={(id) => (step.value = id as Step)} />
      {at === 'start' ? (
        <StartPage />
      ) : at === 'design' ? (
        <DesignStep />
      ) : at === 'wording' ? (
        <ContentStep />
      ) : at === 'photos' ? (
        <PhotosStep />
      ) : (
        <SendStep />
      )}
    </div>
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
