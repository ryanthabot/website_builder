import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';
import { seed } from '../fixtures/seed';

export const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
export const ITERATIONS = 310_000;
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

export function authKey(email: string, password: string, salt: string, iterations: number): string {
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const stain = createHash('sha256').update(`${email.toLowerCase()}\n${salt}\n${iterations}`).digest();
  const mixed = Buffer.from(key.map((byte, i) => byte ^ stain[i % stain.length]!));
  return createHash('sha256').update(mixed).digest('base64');
}
