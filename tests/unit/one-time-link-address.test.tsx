import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, Page, Route } from '@playwright/test';
import { chromium } from '@playwright/test';
import preact from '@preact/preset-vite';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Issue #310, item 1 of #245. The token of a one-time link is in the query of the address of its page
 * (`linkUrl` in src/server/auth/one-time.ts): `/admin/accept?token=…` and `/admin/reset?token=…`.
 *
 * The page takes the token out of the address as soon as it has read it, and keeps it in memory alone. The two pages
 * are mounted in Chromium from a Vite server of this process (the preact preset alone, and no config file: the Worker,
 * the database and the whole builder are not loaded), at their real paths, with the server's calls answered in place
 * of the network. What is read: the address once the page has asked the server; that the page still completes its
 * work from memory alone; what a reload shows.
 *
 * Item 7, the referrer policy of these pages, is read in tests/unit/server-skeleton.test.ts, beside the other readings
 * of the headers.
 *
 * Issue #329. A first call that fails for a reason that may pass (a network fault, the 429 of the limit of five a
 * minute on `POST /api/admin/team/link`) is told from a link that is spent: the page says the link could not be
 * opened just now, offers "Try again", and asks the server again with the token it still holds in memory. A spent
 * link keeps "This link does not work", with nothing to try again.
 */

const TOKEN = 'TOKEN_nobody-can-guess_0123456789_-';
const EMAIL = 'new-admin@example.com';
const PASSWORD = 'a long password for a new admin';
const NO_LINK = 'Open your link again from the mail';
const NOT_OPENED = 'We could not open your link';
const SPENT_WORDS = 'This link does not work';
const AGAIN = 'Try again';
/** What each page calls its own once the link is opened. */
const FORM = { '/admin/accept': 'Create your password', '/admin/reset': 'Set a new password' } as const;
/** The words of the page for a network fault and for the limit of a minute (`failure` in src/admin/auth/client.ts). */
const DOWN = 'We could not reach the server just now: check your connection and try again.';
const TOO_MANY = 'We received too many attempts from this address in a minute, so please wait a minute and try again.';
const SHELL = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Link</title></head><body><div id="app"></div><script type="module" src="/tests/helpers/one-time-link.tsx"></script></body></html>';

let server: ViteDevServer | undefined;
/** The server's cache folder, removed with the server (issue #312, item 9). */
let cache = '';
let origin = '';
let browser: Browser;

beforeAll(async () => {
  cache = mkdtempSync(join(tmpdir(), 'website-creator-one-time-link-'));
  server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    plugins: [preact()],
    logLevel: 'error',
    cacheDir: cache,
    // The page loads preact alone. Told to look for nothing, the server never crawls the builder (tests/helpers/vite.ts).
    optimizeDeps: { noDiscovery: true, include: ['preact', 'preact/hooks'] },
    server: { host: '127.0.0.1', port: 0, hmr: false },
    appType: 'custom',
  });
  await server.listen();
  const address = server.httpServer!.address();
  origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : ''}`;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
  // Vitest ends this process with a signal, which runs no handler of `exit`: the cache folder of the server goes here.
  // Before, every run of this file left one under the machine's temp folder.
  if (cache) rmSync(cache, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** A call the page made to the server: its path and the body it sent. */
type Call = { path: string; body: Record<string, unknown> };

/** A way the server refuses the link: `down`, a network fault (the call is cut, as when the server cannot be reached); `too-many`, the 429 of the limit of a minute; `spent`, the 400 of a link that was used or has run out. */
type Refusal = 'down' | 'too-many' | 'spent';

/**
 * Opens a page of a one-time link at `path`, with `query` after it, as the builder serves it: the shell, then the page.
 * The server's calls are answered here, and written down in `calls`. The first `first.times` calls to the link are
 * refused as `first.how` says (issue #329); every call after that is answered.
 */
async function open(path: '/admin/accept' | '/admin/reset', query = `?token=${TOKEN}`, first: { how: Refusal; times: number } = { how: 'spent', times: 0 }): Promise<{ page: Page; calls: Call[]; errors: string[] }> {
  const page = await browser.newPage();
  // A reading that is not met is said in 5 seconds: a page that never draws has nothing more to give.
  page.setDefaultTimeout(5_000);
  const calls: Call[] = [];
  const errors: string[] = [];
  let refused = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    calls.push({ path: pathname, body: JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown> });
    if (pathname === '/api/admin/team/link' && refused < first.times) {
      refused += 1;
      if (first.how === 'down') return route.abort('failed');
      // As the server answers a refusal: `{ ok: false, error: <code> }` (`error` in src/server/security.ts). A spent link is `invalid-link`, whatever was sent with it.
      return route.fulfill({ status: first.how === 'too-many' ? 429 : 400, json: { ok: false, error: first.how === 'too-many' ? 'too-many' : 'invalid-link' } });
    }
    const answers: Record<string, unknown> = {
      '/api/admin/team/link': { ok: true, kind: path === '/admin/reset' ? 'reset' : 'invite', email: EMAIL, expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
      '/api/admin/team/accept': { ok: true, admin: { id: 'a-new', email: EMAIL } },
      '/api/admin/team/reset': { ok: true, email: EMAIL },
    };
    if (!(pathname in answers)) return route.fulfill({ status: 404, json: { ok: false, error: 'not-found' } });
    return route.fulfill({ json: answers[pathname] });
  });
  // The panel the accept page goes to once the new administrator is signed in: a page of its own, so that the go is seen.
  await page.route(`${origin}/admin`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Dashboard</title>' }));
  await page.route((url) => url.origin === origin && url.pathname === path, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: SHELL }));
  await page.goto(`${origin}${path}${query}`);
  return { page, calls, errors };
}

/** The page's heading, once there is one: the page has then asked the server, so it has read the token. */
async function heading(page: Page): Promise<string> {
  const h1 = page.getByRole('heading', { level: 1 });
  await h1.waitFor();
  return (await h1.textContent()) ?? '';
}

describe('the page of an invitation takes the token out of the address as soon as it has read it', () => {
  it('the address, the history and the markup hold no token once the page has asked the server', async () => {
    const { page, calls } = await open('/admin/accept');
    try {
      expect(await heading(page)).toBe('Create your password');
      await expect.poll(() => calls.length).toBe(1);
      expect(page.url()).toBe(`${origin}/admin/accept`);
      expect(await page.evaluate(() => history.state)).toBeNull();
      expect(await page.content()).not.toContain(TOKEN);
      expect(calls[0]).toEqual({ path: '/api/admin/team/link', body: { token: TOKEN } });
      expect(await page.getByText(EMAIL).count()).toBe(1);
      // No entry of the history holds the token: the one before is the empty page the tab opened on, and the way back is
      // the same clean address, which then has no link, as a reload has.
      await page.goBack();
      expect(page.url()).toBe('about:blank');
      await page.goForward();
      expect(page.url()).toBe(`${origin}/admin/accept`);
      expect(await heading(page)).toBe(NO_LINK);
    } finally {
      await page.close();
    }
  });

  it('says on the page what a reload does', async () => {
    const { page } = await open('/admin/accept');
    try {
      await heading(page);
      const hint = page.getByText(/Keep this page open/);
      await hint.waitFor();
      expect(await hint.textContent()).toMatch(/open the link again from the mail/);
    } finally {
      await page.close();
    }
  });

  it('still completes its work from memory alone: the token is sent in the body of the redeem, and the new administrator lands on the panel', async () => {
    const { page, calls, errors } = await open('/admin/accept');
    try {
      await heading(page);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByLabel('Password again').fill(PASSWORD);
      await page.getByRole('button', { name: 'Create my password' }).click();
      await page.waitForURL(`${origin}/admin`);
      expect(page.url()).not.toContain(TOKEN);
      // The page asks what the link is for once as it opens, and once more as the password is sent: the token is in the body of both, and of the redeem.
      expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/link', '/api/admin/team/accept']);
      expect(calls[0]!.body).toEqual({ token: TOKEN });
      expect(calls[2]!.body).toEqual({ token: TOKEN, email: EMAIL, salt: expect.stringMatching(/^[A-Za-z0-9+/]{22}==$/), iterations: expect.any(Number), authKey: expect.stringMatching(/^[A-Za-z0-9+/]{43}=$/) });
      expect(JSON.stringify(calls)).not.toContain(PASSWORD);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });

  it('a reload finds no link, says so, asks the server for nothing more and shows the way on: never a blank page', async () => {
    const { page, calls, errors } = await open('/admin/accept');
    try {
      await heading(page);
      await page.reload();
      expect(await heading(page)).toBe(NO_LINK);
      expect(page.url()).toBe(`${origin}/admin/accept`);
      expect(await page.getByText(/leaves this page's address as soon as the page opens/i).count()).toBe(1);
      expect(await page.getByText(/open the link again from the mail you were sent/i).count()).toBeGreaterThanOrEqual(1);
      const signIn = page.getByRole('link', { name: 'Sign in' });
      await signIn.waitFor();
      expect(await signIn.getAttribute('href')).toBe('/admin/login');
      expect(await page.getByLabel('Password', { exact: true }).count()).toBe(0);
      expect(await page.getByRole('alert').count()).toBe(0);
      expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link']);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

describe('the page of a reset link does the same', () => {
  it('the address holds no token once the page has read it, and the page says what a reload does', async () => {
    const { page, calls } = await open('/admin/reset');
    try {
      expect(await heading(page)).toBe('Set a new password');
      await expect.poll(() => calls.length).toBe(1);
      expect(page.url()).toBe(`${origin}/admin/reset`);
      expect(await page.evaluate(() => history.state)).toBeNull();
      expect(await page.content()).not.toContain(TOKEN);
      expect(await page.getByText(/Keep this page open/).textContent()).toMatch(/open the link again from the mail/);
      await page.goBack();
      expect(page.url()).toBe('about:blank');
      await page.goForward();
      expect(page.url()).toBe(`${origin}/admin/reset`);
      expect(await heading(page)).toBe(NO_LINK);
    } finally {
      await page.close();
    }
  });

  it('still completes its work from memory alone: the token is in the body of the reset alone, and the page says the password is changed', async () => {
    const { page, calls, errors } = await open('/admin/reset');
    try {
      await heading(page);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByLabel('Password again').fill(PASSWORD);
      await page.getByRole('button', { name: 'Save my new password' }).click();
      await page.getByRole('heading', { level: 1, name: 'Your password is changed' }).waitFor();
      expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/link', '/api/admin/team/reset']);
      expect(calls[2]!.body).toMatchObject({ token: TOKEN });
      expect(calls[2]!.body).not.toHaveProperty('email');
      expect(JSON.stringify(calls)).not.toContain(PASSWORD);
      expect(page.url()).toBe(`${origin}/admin/reset`);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });

  it('a reload finds no link and says so, with the way on to the sign-in', async () => {
    const { page, calls, errors } = await open('/admin/reset');
    try {
      await heading(page);
      await page.reload();
      expect(await heading(page)).toBe(NO_LINK);
      const signIn = page.getByRole('link', { name: 'Sign in' });
      await signIn.waitFor();
      expect(await signIn.getAttribute('href')).toBe('/admin/login');
      expect(await page.getByLabel('Password', { exact: true }).count()).toBe(0);
      expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link']);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

describe('an address that never held a token', () => {
  it('is the page of a reload: the same words, and the server is not asked', async () => {
    const { page, calls, errors } = await open('/admin/accept', '');
    try {
      expect(await heading(page)).toBe(NO_LINK);
      expect(calls).toEqual([]);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

describe('a link that could not be opened just now offers to try again, and a spent link does not (issue #329)', () => {
  const PAGES = ['/admin/accept', '/admin/reset'] as const;
  const FAULTS: [Refusal, string, string][] = [
    ['down', 'a network fault', DOWN],
    ['too-many', 'the 429 of the limit of a minute', TOO_MANY],
  ];

  for (const path of PAGES) {
    for (const [how, named, words] of FAULTS) {
      it(`${path}: ${named} on the first call shows the words and "Try again" and no field; the button opens the form with the token the page still holds`, async () => {
        const { page, calls, errors } = await open(path, undefined, { how, times: 1 });
        try {
          const again = page.getByRole('button', { name: AGAIN });
          await again.waitFor();
          expect(await heading(page)).toBe(NOT_OPENED);
          // The first time the words are a status, so a reader of the page is told without being interrupted: one, and no alert.
          expect(await page.getByRole('status').allTextContents()).toEqual([words]);
          expect(await page.getByRole('alert').count()).toBe(0);
          expect(await page.getByText(words).count()).toBe(1);
          // No field, and the one button is the way to try again.
          expect(await page.getByLabel('Password', { exact: true }).count()).toBe(0);
          expect(await page.getByRole('button').allTextContents()).toEqual([AGAIN]);
          expect(await page.getByRole('button', { name: FORM[path] }).count()).toBe(0);
          // The token is still in the memory of the page alone: not in the address, the history or the markup.
          expect(page.url()).toBe(`${origin}${path}`);
          expect(await page.evaluate(() => history.state)).toBeNull();
          expect(await page.content()).not.toContain(TOKEN);
          expect(calls).toEqual([{ path: '/api/admin/team/link', body: { token: TOKEN } }]);

          await again.click();
          expect(await heading(page)).toBe(FORM[path]);
          await page.getByLabel('Password', { exact: true }).waitFor();
          expect(await page.getByText(EMAIL).count()).toBe(1);
          expect(await page.getByRole('button', { name: AGAIN }).count()).toBe(0);
          expect(await page.getByRole('status').count()).toBe(0);
          expect(await page.getByRole('alert').count()).toBe(0);
          expect(page.url()).toBe(`${origin}${path}`);
          expect(await page.content()).not.toContain(TOKEN);
          // Asked again with the same token, in the body of the call alone, and of nothing else.
          expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/link']);
          expect(calls[1]!.body).toEqual({ token: TOKEN });
          expect(errors).toEqual([]);
        } finally {
          await page.close();
        }
      });
    }

    it(`${path}: a try that fails too says so as an alert and keeps the button; the next try opens the form`, async () => {
      const { page, calls, errors } = await open(path, undefined, { how: 'down', times: 2 });
      try {
        await page.getByRole('button', { name: AGAIN }).waitFor();
        expect(await page.getByRole('alert').count()).toBe(0);
        await page.getByRole('button', { name: AGAIN }).click();
        // The person asked for the link to be opened and it was not: the words are an alert this time.
        await page.getByRole('alert').waitFor();
        expect(await page.getByRole('alert').allTextContents()).toEqual([DOWN]);
        expect(await heading(page)).toBe(NOT_OPENED);
        expect(await page.getByRole('status').count()).toBe(0);
        expect(await page.getByRole('button').allTextContents()).toEqual([AGAIN]);
        expect(await page.getByLabel('Password', { exact: true }).count()).toBe(0);
        expect(page.url()).toBe(`${origin}${path}`);

        await page.getByRole('button', { name: AGAIN }).click();
        expect(await heading(page)).toBe(FORM[path]);
        await page.getByLabel('Password', { exact: true }).waitFor();
        expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/link', '/api/admin/team/link']);
        for (const call of calls) expect(call.body).toEqual({ token: TOKEN });
        expect(await page.content()).not.toContain(TOKEN);
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    });

    it(`${path}: a spent link keeps "This link does not work" exactly, with no field and nothing to try again`, async () => {
      const { page, calls, errors } = await open(path, undefined, { how: 'spent', times: 1 });
      try {
        expect(await heading(page)).toBe(SPENT_WORDS);
        expect(await page.getByText('It may have been used already, or it has run out. Ask the person who sent it to send a new link.').count()).toBe(1);
        expect(await page.getByRole('alert').allTextContents()).toEqual(['This link does not work. It may have been used already or have run out, so please ask for a new one.']);
        expect(await page.getByRole('status').count()).toBe(0);
        expect(await page.getByRole('heading', { level: 1, name: NOT_OPENED }).count()).toBe(0);
        expect(await page.getByRole('button').count()).toBe(0);
        expect(await page.getByLabel('Password', { exact: true }).count()).toBe(0);
        const signIn = page.getByRole('link', { name: 'Sign in' });
        await signIn.waitFor();
        expect(await signIn.getAttribute('href')).toBe('/admin/login');
        expect(page.url()).toBe(`${origin}${path}`);
        expect(await page.content()).not.toContain(TOKEN);
        expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link']);
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    });
  }
});
