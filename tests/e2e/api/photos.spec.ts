import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The fixture and the helper need the library, so they come through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases.
const { TEST_WEBP } = await library<typeof import('../../fixtures/input')>('/tests/fixtures/input.ts');
const { createDesign, testKey } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

const WEBP = Buffer.from(TEST_WEBP);
/**
 * The id of a photo, as the browser makes one: by chance, so that no other design holds it. A photo is read by its id
 * alone (J.1), so the server refuses an id another design holds. The two end-to-end projects share one database, so an
 * id fixed in this file would be held by the first project's design when the second project's asks for it.
 */
const photoId = (name: string): string => `${name}-${randomBytes(6).toString('hex')}`;

const put = (request: import('@playwright/test').APIRequestContext, token: string, id: string, body: Buffer, headers: Record<string, string> = {}) =>
  request.put(`/api/designs/${token}/photos/${id}?kind=master&width=1&height=1`, { data: body, headers: { 'content-type': 'image/webp', ...testKey(), ...headers } });

test('a photo is stored with its private link and can be read back', async ({ request }) => {
  const { token } = await createDesign(request);
  const id = photoId('hero');
  const saved = await put(request, token, id, WEBP);
  expect(saved.status(), await saved.text()).toBe(201);
  expect(await saved.json()).toMatchObject({ ok: true, id, bytes: WEBP.length });
  const read = await request.get(`/api/photos/${id}/master`);
  expect(read.status()).toBe(200);
  expect(await read.body()).toEqual(WEBP);
  expect(read.headers()['cache-control']).toContain('immutable');
});

test('a file that is not a WebP or a JPEG is refused, even when it says it is', async ({ request }) => {
  const { token } = await createDesign(request);
  const id = photoId('p1');
  expect((await put(request, token, id, Buffer.from('<script>alert(1)</script>'))).status()).toBe(415);
  expect((await put(request, token, photoId('p2'), WEBP, { 'content-type': 'text/html' })).status()).toBe(415);
  expect((await request.get(`/api/photos/${id}/master`)).status()).toBe(404);
});

test('a photo over 4 MB, or with a silly size, is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  expect((await put(request, token, photoId('big'), Buffer.alloc(4 * 1024 * 1024 + 1))).status()).toBe(413);
  expect((await request.put(`/api/designs/${token}/photos/${photoId('odd')}?kind=master&width=99999&height=1`, { data: WEBP, headers: { 'content-type': 'image/webp', ...testKey() } })).status()).toBe(400);
});

test('a design holds at most 30 photos, and a removed photo can be added again', async ({ request }) => {
  const { token } = await createDesign(request);
  // Thirty photos, then the one over the cap, each with an id of its own.
  const ids: string[] = Array.from({ length: 31 }, (_, n) => photoId(`p${n}`));
  for (let i = 0; i < 30; i++) expect((await put(request, token, ids[i]!, WEBP)).status()).toBe(201);
  expect((await put(request, token, ids[30]!, WEBP)).status()).toBe(409);
  expect((await request.delete(`/api/designs/${token}/photos/${ids[5]!}`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get(`/api/photos/${ids[5]!}/master`)).status()).toBe(404);
  expect((await put(request, token, ids[30]!, WEBP)).status()).toBe(201);
});

test('a photo cannot be added through a wrong private link', async ({ request }) => {
  await createDesign(request);
  expect((await put(request, 'not-a-real-link', photoId('p1'), WEBP)).status()).toBe(404);
});
