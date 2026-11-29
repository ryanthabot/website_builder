import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';
import { seed } from '../fixtures/seed';

export const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
export const ITERATIONS = 600_000;
export const ADMIN = { email: 'owner@example.com', password: 'correct horse battery staple' };

/** A random key per test, so tests do not rate-limit each other. Ignored outside development. */
export const testKey = () => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });

export function sentDesign() {
  const { design, content } = seed('default');
  return { design, content, starterId: null, industry: 'food', turnstileToken: DUMMY };
}

export const postJson = (api: APIRequestContext, path: string, data: unknown) =>
  api.post(path, { data, headers: testKey() });

export async function createDesign(api: APIRequestContext) {
  const res = await postJson(api, '/api/designs', sentDesign());
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: string; token: string };
}

export async function submitDesign(api: APIRequestContext, token: string) {
  const res = await postJson(api, `/api/designs/${token}/submit`, {
    contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside' },
    agreed: true,
    turnstileToken: DUMMY,
  });
  expect(res.status(), await res.text()).toBe(200);
}

/** A WebP of one pixel, in the 44 bytes its file needs: the smallest photo the server takes. */
const ONE_PIXEL_WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');

/**
 * Uploads one small WebP as a thumb, the way the photo spec of Task 4.4 uploads one, and gives back the photo's id
 * (Task 4.13). The id is drawn by chance, as the browser draws one: a photo is read by its id alone (J.1), so an id
 * fixed here would be held by the first design that took it, on the one database the project `api` shares.
 */
export async function uploadOnePhoto(api: APIRequestContext, token: string): Promise<string> {
  const id = `p-${randomBytes(6).toString('hex')}`;
  const res = await api.put(`/api/designs/${token}/photos/${id}?kind=thumb&width=1&height=1`, { data: ONE_PIXEL_WEBP, headers: { 'content-type': 'image/webp', ...testKey() } });
  expect(res.status(), await res.text()).toBe(201);
  return id;
}

/**
 * Signs in as `ADMIN` and keeps the cookie on the context, so a test can call the routes that need a session. On a
 * database with no administrator it sets that account up first, with the key `.dev.vars.example` gives (made up). Two
 * tests that start together both try: one makes the account, the other is answered 409, and then signs in.
 */
export async function adminSession(api: APIRequestContext) {
  const { salt, iterations } = (await (await api.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, { headers: testKey() })).json()) as { salt: string; iterations: number };
  const signIn = () =>
    api.post('/api/admin/login', {
      data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, salt, iterations), turnstileToken: DUMMY },
      headers: testKey(),
    });
  let res = await signIn();
  if (res.status() !== 200) {
    const fresh = randomBytes(16).toString('base64');
    const made = await api.post('/api/admin/setup', {
      data: { setupKey: 'local-setup-key', email: ADMIN.email, salt: fresh, iterations: ITERATIONS, authKey: authKey(ADMIN.email, ADMIN.password, fresh, ITERATIONS) },
      headers: testKey(),
    });
    res = made.status() === 201 ? made : await signIn();
  }
  // The setup answers 201 and signs the first administrator in; a sign-in answers 200.
  expect([200, 201], await res.text()).toContain(res.status());
  return (await res.json()) as { admin: { id: string; email: string } };
}

export function authKey(email: string, password: string, salt: string, iterations: number): string {
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const stain = createHash('sha256').update(`${email.toLowerCase()}\n${salt}\n${iterations}`).digest();
  const mixed = Buffer.from(key.map((byte, i) => byte ^ stain[i % stain.length]!));
  return createHash('sha256').update(mixed).digest('base64');
}
