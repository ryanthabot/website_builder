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
 */

const TOKEN = 'TOKEN_nobody-can-guess_0123456789_-';
const EMAIL = 'new-admin@example.com';
const PASSWORD = 'a long password for a new admin';
const NO_LINK = 'Open your link again from the mail';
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

/**
 * Opens a page of a one-time link at `path`, with `query` after it, as the builder serves it: the shell, then the page.
 * The server's calls are answered here, and written down in `calls`.
 */
async function open(path: '/admin/accept' | '/admin/reset', query = `?token=${TOKEN}`): Promise<{ page: Page; calls: Call[]; errors: string[] }> {
  const page = await browser.newPage();
  // A reading that is not met is said in 5 seconds: a page that never draws has nothing more to give.
  page.setDefaultTimeout(5_000);
  const calls: Call[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    calls.push({ path: pathname, body: JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown> });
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
