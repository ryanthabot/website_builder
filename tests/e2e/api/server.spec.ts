import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIResponse } from '@playwright/test';

test('the server answers the public settings', async ({ request }) => {
  const res = await request.get('/api/config');
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, turnstileSiteKey: '1x00000000000000000000AA', maxPhotos: 30 });
  expect(res.headers()['cache-control']).toBe('no-store');
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
});

test('an unknown API path answers 404 as JSON, and a wrong method 405', async ({ request }) => {
  expect((await request.get('/api/nope')).status()).toBe(404);
  expect((await request.get('/api/designs')).status()).toBe(405);
});

test('a state-changing request from another site is refused', async ({ request }) => {
  // `null` is the Origin of a page that has no origin of its own, such as a sandboxed frame or a file opened from disk.
  // An empty Origin is not a web address either, and is refused the same way: that case is read by
  // tests/unit/server-skeleton.test.ts, because the local dev runtime drops a header with an empty value before the
  // Worker, so it cannot be sent from here.
  for (const origin of ['http://evil.test', 'null']) {
    const res = await request.post('/api/designs', { data: {}, headers: { origin } });
    expect(res.status(), origin).toBe(403);
    expect(await res.json(), origin).toEqual({ ok: false, error: 'cross-origin' });
  }
});

test('a body over the limit is refused', async ({ request }) => {
  const res = await request.post('/api/designs', { data: { big: 'x'.repeat(600_000) } });
  expect(res.status()).toBe(413);
});

test('the app page is served for private links and admin pages, and is never indexed or cached', async ({ request }) => {
  for (const path of ['/d/anything', '/admin', '/admin/designs/abc']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(await res.text(), path).toContain('<div id="app"></div>');
    expect(res.headers()['x-robots-tag'], path).toBe('noindex');
    expect(res.headers()['cache-control'], path).toBe('no-store');
  }
});

test('an address that matches nothing answers 404 with the not-found page', async ({ request }) => {
  const res = await request.get('/no-such-page');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('Page not found');
});

/** The headers of the rule for every path in `public/_headers`: what Cloudflare puts on the files it serves. */
function securityHeaders(): Record<string, string> {
  const lines = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8').split(/\r?\n/);
  const rule: string[] = [];
  for (const line of lines.slice(lines.indexOf('/*') + 1)) {
    if (!/^\s+\S/.test(line)) break;
    rule.push(line);
  }
  return Object.fromEntries(rule.map((line) => [line.slice(0, line.indexOf(':')).trim().toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]));
}

test('every answer the server gives carries the security headers of `_headers`', async ({ request }) => {
  const wanted = securityHeaders();
  expect(Object.keys(wanted).sort()).toEqual(['content-security-policy', 'permissions-policy', 'referrer-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options']);
  // `_headers` is applied to the files Cloudflare serves and never to what the Worker answers, so the Worker adds them itself.
  // The kinds of answer are: a JSON answer, each refusal, the app page, and the not-found page, which the Worker answers.
  const answers: [string, () => Promise<APIResponse>][] = [
    ['a JSON answer', () => request.get('/api/config')],
    ['an unknown API path', () => request.get('/api/nope')],
    ['a wrong method', () => request.get('/api/designs')],
    ['a request from another site', () => request.post('/api/designs', { data: {}, headers: { origin: 'http://evil.test' } })],
    ['a body over the limit', () => request.post('/api/designs', { data: { big: 'x'.repeat(600_000) } })],
    ['a private link', () => request.get('/d/anything')],
    ['an admin page', () => request.get('/admin/designs/abc')],
    ['the not-found page', () => request.get('/no-such-page')],
  ];
  for (const [kind, send] of answers) {
    const res = await send();
    for (const [name, value] of Object.entries(wanted)) expect(res.headers()[name], `${kind}: ${name}`).toBe(value);
    expect(res.headers()['x-content-type-options'], `${kind}: nosniff`).toBe('nosniff');
  }
});

test('a browser that opens a private link or an admin page is given the app page, never the not-found page', async ({ page }) => {
  // A browser's request carries `Sec-Fetch-Mode: navigate`, which the asset layer answers itself unless the path runs
  // the Worker first. So `/admin` must be in `run_worker_first` on its own: `/admin/*` does not match it.
  for (const path of ['/d/anything', '/admin', '/admin/designs/abc']) {
    // The answer is read when the browser has it, not when the page has loaded: an admin page without a session sends
    // the visitor to the login page as soon as the server has answered, and from Task 3.9 on (PR #248) every app page
    // carries the home page's head, so that answer comes before `load` and the redirect would abort this navigation.
    // Each path is opened in a page of its own, of the same context, closed once it is read (issue #279): a page that
    // is open may leave at any moment, and a page that leaves while a navigation of its frame is on its way aborts
    // that one, be it to the next path or to about:blank first. A page just opened has no script to leave. The answer
    // is read at the navigation's commit, its own status and headers, however late the server answers; then the
    // document that settles is read: the page is left alone until its network is idle, with the time a navigation
    // has, so a page that leaves at once is read on the page it went to, and `#app` is drawn there as on every page.
    const tab = await page.context().newPage();
    try {
      const res = await tab.goto(path, { waitUntil: 'commit' });
      expect(res?.status(), path).toBe(200);
      expect(res?.headers()['x-robots-tag'], path).toBe('noindex');
      await tab.waitForLoadState('networkidle');
      await expect(tab.locator('#app'), path).toBeVisible();
    } finally {
      await tab.close();
    }
  }
});
