import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { adminSession, createDesign, sentDesign, submitDesign } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

test('the admin routes are closed without a session', async ({ request }) => {
  for (const path of ['/api/admin/overview', '/api/admin/designs', '/api/admin/designs/x', '/api/admin/team']) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
  expect((await request.patch('/api/admin/designs/x', { data: { status: 'in_review' } })).status()).toBe(401);
});

test('the overview counts, and the inbox lists, filters and searches', async ({ request }) => {
  await adminSession(request);
  const counts = async () => (await (await request.get('/api/admin/overview')).json()).counts as { new: number; inReview: number };
  const before = await counts();
  const a = await createDesign(request);
  const b = await createDesign(request);
  await submitDesign(request, a.token);
  await submitDesign(request, b.token);
  await request.patch(`/api/admin/designs/${a.id}`, { data: { status: 'in_review' } });
  const after = await counts();
  expect(after.new - before.new).toBe(1);
  expect(after.inReview - before.inReview).toBe(1);
  const inbox = await (await request.get('/api/admin/designs?status=in_review')).json();
  const ids = inbox.designs.map((d: { id: string }) => d.id);
  expect(ids).toContain(a.id);
  expect(ids).not.toContain(b.id);
  expect(inbox.designs.find((d: { id: string }) => d.id === a.id)).toMatchObject({ businessName: 'Northside Café', contactName: 'Jo Smith', sectionCount: 5 });
  const search = await (await request.get(`/api/admin/designs?q=${a.id}`)).json();
  expect(search.designs).toHaveLength(1);
  expect((await (await request.get('/api/admin/designs?q=%27%20OR%201%3D1%20--')).json()).ok).toBe(true);
});

test('the admin page for one design has everything the owner needs, and the private link', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = await (await request.get(`/api/admin/designs/${id}`)).json();
  expect(design).toMatchObject({ ok: true, contact: { email: 'jo@example.com' }, design: { status: 'new' }, token });
  expect(design.versions).toHaveLength(1);
});

test('status can be changed, but never to approved by an admin', async ({ request }) => {
  await adminSession(request);
  const { id } = await createDesign(request);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'in_review', paidStatus: 'deposit' } })).status()).toBe(200);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'approved' } })).status()).toBe(400);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'nonsense' } })).status()).toBe(400);
});

test('a change by an admin is a new version with a message to the client', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = sentDesign().design;
  const saved = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content: sentDesign().content, note: 'Moved the photo to the left.' } });
  expect(await saved.json()).toEqual({ ok: true, version: 2 });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions[1]).toMatchObject({ number: 2, authorRole: 'admin' });
  expect(state.messages.at(-1).body).toBe('We suggested a change: Moved the photo to the left.');
});

test('a download is recorded against its version', async ({ request }) => {
  await adminSession(request);
  const { id } = await createDesign(request);
  expect((await request.post(`/api/admin/designs/${id}/downloads`, { data: { version: 1 } })).status()).toBe(200);
  const design = await (await request.get(`/api/admin/designs/${id}`)).json();
  expect(design.design).toMatchObject({ downloadCount: 1, downloadedVersion: 1, downloadedAt: expect.any(String) });
});

test('a change by an admin is checked: a design with no header is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = { ...sentDesign().design, sections: sentDesign().design.sections.filter((s) => s.type !== 'header') };
  const res = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content: sentDesign().content, note: 'Took the header away.' } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a link to a script address is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const { design, content } = sentDesign();
  content.sections.footer = { links: [{ label: 'Contact', target: 'javascript:alert(1)' }] };
  const res = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content, note: 'Moved the contact link.' } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links.0.target' }] });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a body that is not JSON, or not an object, is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  for (const data of ['{ "design":', '[]', 'null']) {
    const res = await request.put(`/api/admin/designs/${id}/content`, { data, headers: { 'content-type': 'application/json' } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toEqual({ ok: false, error: 'invalid-json' });
  }
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a note of another kind is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  for (const note of [5, [], {}]) {
    const res = await request.put(`/api/admin/designs/${id}/content`, { data: { ...sentDesign(), note } });
    expect(res.status(), JSON.stringify(note)).toBe(400);
    expect(await res.json(), JSON.stringify(note)).toEqual({ ok: false, error: 'invalid-json' });
  }
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});
