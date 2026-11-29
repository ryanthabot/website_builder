import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases. The plan's block imported it as a value.
const { adminSession, createDesign, submitDesign, testKey, uploadOnePhoto } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

test('a visitor deletes their own design through the private link, and nothing is left', async ({ request }) => {
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const res = await request.delete(`/api/designs/${token}`, { headers: testKey() });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect((await request.get(`/api/designs/${token}`)).status()).toBe(404);
  await adminSession(request);
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(404);
  // Found by its own id: every design these specs send is called "Northside", on the one database they share.
  const list = await (await request.get(`/api/admin/designs?q=${id}`)).json();
  expect(list.designs).toEqual([]);
});

test('the photos of a deleted design are gone from the store too', async ({ request }) => {
  const { token } = await createDesign(request);
  const photoId = await uploadOnePhoto(request, token);
  expect((await request.get(`/api/photos/${photoId}/thumb`)).status()).toBe(200);
  expect((await request.delete(`/api/designs/${token}`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get(`/api/photos/${photoId}/thumb`)).status()).toBe(404);
});

test('a delete asked from another site is refused', async ({ request }) => {
  const { id, token } = await createDesign(request);
  const res = await request.delete(`/api/designs/${token}`, { headers: { origin: 'http://evil.test' } });
  expect(res.status()).toBe(403);
  // The design is still there: a refusal removes nothing.
  expect((await request.get(`/api/designs/${token}`)).status()).toBe(200);
  // The administrator's delete and the export are refused alike, whatever they carry.
  await adminSession(request);
  expect((await request.delete(`/api/admin/designs/${id}`, { headers: { origin: 'http://evil.test' } })).status()).toBe(403);
  expect((await request.get(`/api/admin/designs/${id}/export`, { headers: { origin: 'http://evil.test' } })).status()).toBe(403);
});

test('an admin exports everything stored about a design, then deletes it', async ({ request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  const file = await request.get(`/api/admin/designs/${id}/export`);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-disposition']).toBe(`attachment; filename="design-${id}.json"`);
  expect(file.headers()['cache-control']).toBe('no-store');
  expect(file.headers()['content-type']).toContain('application/json');
  const dump = await file.json();
  expect(dump.design.id).toBe(id);
  expect(dump.versions).toHaveLength(1);
  expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(200);
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(404);
  // What was deleted can no longer be exported.
  expect((await request.get(`/api/admin/designs/${id}/export`)).status()).toBe(404);
});

test('someone who is not signed in can neither export nor delete as an admin', async ({ request }) => {
  const { id, token } = await createDesign(request);
  expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(401);
  expect((await request.get(`/api/admin/designs/${id}/export`)).status()).toBe(401);
  // The design is still there.
  expect((await request.get(`/api/designs/${token}`)).status()).toBe(200);
});

test('the export holds the contact details with the time the client agreed, the team’s notes and each photo’s address', async ({ request }) => {
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const photoId = await uploadOnePhoto(request, token);
  await adminSession(request);
  await request.post(`/api/admin/designs/${id}/messages`, { data: { body: 'Quote the usual price.', visibility: 'internal' }, headers: testKey() });
  const dump = await (await request.get(`/api/admin/designs/${id}/export`)).json();
  expect(Object.keys(dump).sort()).toEqual(['contact', 'design', 'messages', 'photos', 'versions']);
  expect(dump.contact).toMatchObject({ name: 'Jo Smith', email: 'jo@example.com', agreedAt: expect.any(String) });
  expect(dump.versions).toHaveLength(1);
  expect(dump.messages.map((one: { body: string; visibility: string }) => [one.body, one.visibility])).toEqual([['Quote the usual price.', 'internal']]);
  expect(dump.photos).toEqual([expect.objectContaining({ id: photoId, kind: 'thumb', url: `/api/photos/${photoId}/thumb` })]);
  // The private link is a key, and is never handed over in a file.
  expect(JSON.stringify(dump)).not.toContain(token);
});

test('a photo that is gone already is no error: what is left of it goes with the design', async ({ request }) => {
  const { token } = await createDesign(request);
  const photoId = await uploadOnePhoto(request, token);
  // The photo's own route removes its files and leaves its rows behind, marked as removed (issue #213).
  expect((await request.delete(`/api/designs/${token}/photos/${photoId}`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get(`/api/photos/${photoId}/thumb`)).status()).toBe(404);
  expect((await request.delete(`/api/designs/${token}`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get(`/api/designs/${token}`)).status()).toBe(404);
});

test('a delete is counted, five a minute from one address, and a wrong link is counted too', async ({ request }) => {
  // One key for the six requests, and one no other test uses.
  const key = testKey();
  const codes: number[] = [];
  // Five deletes through a link that is nobody's: each answers 404, as a missing route does, and each is counted.
  for (let at = 0; at < 5; at++) codes.push((await request.delete('/api/designs/not-a-real-link', { headers: key })).status());
  expect(codes).toEqual([404, 404, 404, 404, 404]);
  const sixth = await request.delete('/api/designs/not-a-real-link', { headers: key });
  expect(sixth.status()).toBe(429);
  expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
});

test('a wrong link, a second delete and a missing route answer alike, so nothing can be told from the answer', async ({ request }) => {
  const { token } = await createDesign(request);
  const wrong = await request.delete('/api/designs/not-a-real-link', { headers: testKey() });
  const missing = await request.delete('/api/nothing-here', { headers: testKey() });
  expect((await request.delete(`/api/designs/${token}`, { headers: testKey() })).status()).toBe(200);
  const again = await request.delete(`/api/designs/${token}`, { headers: testKey() });
  for (const one of [wrong, missing, again]) {
    expect(one.status()).toBe(404);
    expect(one.headers()['cache-control']).toBe('no-store');
    expect(await one.json()).toEqual({ ok: false, error: 'not-found' });
  }
});
