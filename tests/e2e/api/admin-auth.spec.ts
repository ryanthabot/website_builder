import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { ADMIN, DUMMY, ITERATIONS, authKey, testKey } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

// The two end-to-end projects share one database, and it has one first administrator. So this file runs on the desktop
// project (`e2e`) alone, and its tests run in order: the first makes the account the others sign in to.
test.skip(({ isMobile }) => isMobile === true, 'One database has one first administrator, so this file runs on the desktop project (e2e) only.');
test.describe.configure({ mode: 'serial' });

const loginParams = async (request: import('@playwright/test').APIRequestContext, email: string) =>
  (await (await request.get(`/api/admin/login-params?email=${encodeURIComponent(email)}`, { headers: testKey() })).json()) as { salt: string; iterations: number };
async function login(request: import('@playwright/test').APIRequestContext, email: string, password: string) {
  const { salt, iterations } = await loginParams(request, email);
  return request.post('/api/admin/login', {
    data: { email, authKey: authKey(email, password, salt, iterations), turnstileToken: DUMMY },
    headers: testKey(),
  });
}

test('the first admin needs the setup key, and setup closes afterwards', async ({ request }) => {
  // The first administrator is `ADMIN`: setup works once, and the tests after this sign in as that account.
  const email = ADMIN.email;
  const salt = randomBytes(16).toString('base64');
  const body = { setupKey: 'wrong-key', email, salt, iterations: ITERATIONS, authKey: authKey(email, ADMIN.password, salt, ITERATIONS) };
  expect((await request.post('/api/admin/setup', { data: body })).status()).toBe(403);
  expect((await request.post('/api/admin/setup', { data: { ...body, setupKey: 'local-setup-key' } })).status()).toBe(201);
  expect((await request.post('/api/admin/setup', { data: { ...body, setupKey: 'local-setup-key' } })).status()).toBe(409);
});

test('a wrong email and a wrong password are refused the same way', async ({ request }) => {
  const { salt, iterations } = await loginParams(request, ADMIN.email);
  const wrongPassword = await request.post('/api/admin/login', {
    data: { email: ADMIN.email, authKey: authKey(ADMIN.email, 'not the password', salt, iterations), turnstileToken: DUMMY },
    headers: testKey(),
  });
  const unknown = await login(request, 'nobody@example.com', ADMIN.password);
  expect(wrongPassword.status()).toBe(unknown.status());
  expect(await unknown.json()).toEqual({ ok: false, error: 'wrong-credentials' });
  expect(wrongPassword.headers()['set-cookie']).toBeUndefined();
});

test('login sets a cookie the page cannot read, and the session is visible once', async ({ request }) => {
  const res = await login(request, ADMIN.email, ADMIN.password);
  expect(res.status(), await res.text()).toBe(200);
  const cookie = String(res.headers()['set-cookie']);
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=Strict');
  expect(await (await request.get('/api/admin/session')).json()).toMatchObject({ authenticated: true, admin: { email: ADMIN.email } });
  expect((await request.post('/api/admin/logout')).status()).toBe(200);
  expect((await request.get('/api/admin/session')).status()).toBe(401);
});

test('too many attempts are refused', async ({ request }) => {
  const key = testKey();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: key })).status());
  }
  expect(codes[5]).toBe(429);
});

test('an invitation makes a second admin, and a disabled admin cannot log in', async ({ request }) => {
  await login(request, ADMIN.email, ADMIN.password);
  const email = `team-${randomBytes(4).toString('hex')}@example.com`;
  const invite = await request.post('/api/admin/team/invites', { data: { email } });
  expect(invite.status(), await invite.text()).toBe(201);
  const url = new URL((await invite.json()).url);
  const salt = randomBytes(16).toString('base64');
  const accepted = await request.post('/api/admin/team/accept', { data: { token: url.searchParams.get('token'), email, salt, iterations: ITERATIONS, authKey: authKey(email, ADMIN.password, salt, ITERATIONS) } });
  expect(accepted.status(), await accepted.text()).toBe(200);
  const second = await login(request, email, ADMIN.password);
  expect(second.status()).toBe(200);
  const id = (await second.json()).admin.id as string;
  await login(request, ADMIN.email, ADMIN.password);
  expect((await request.patch(`/api/admin/team/${id}`, { data: { disabled: true } })).status()).toBe(200);
  expect((await login(request, email, ADMIN.password)).status()).toBe(401);
});
