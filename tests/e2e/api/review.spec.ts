import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { createDesign, postJson, sentDesign, submitDesign } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

const approve = (request: import('@playwright/test').APIRequestContext, token: string, data: unknown) =>
  postJson(request, `/api/designs/${token}/approve`, data);

test('a message is stored and listed, and an empty one is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: 'Could the hero be on the left?', sectionId: 'hero' })).status()).toBe(201);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: '   ' })).status()).toBe(400);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: 'x', sectionId: 'nope' })).status()).toBe(400);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.messages[0]).toMatchObject({ authorRole: 'client', sectionId: 'hero', body: 'Could the hero be on the left?' });
});

test('approving needs the current version and both confirmations', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  const yes = { version: 1, confirmFacts: true, confirmPhotos: true };
  expect((await approve(request, token, { ...yes, version: 2 })).status()).toBe(409);
  expect((await approve(request, token, { ...yes, confirmPhotos: false })).status()).toBe(400);
  expect((await approve(request, token, yes)).status()).toBe(200);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design).toMatchObject({ status: 'approved', approvedVersion: 1 });
  expect(state.design.approvedAt).toBeTruthy();
  expect(state.messages.at(-1).body).toBe('The client approved version 1.');
});

test('a change after approval is a new version that needs a new approval', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  await approve(request, token, { version: 1, confirmFacts: true, confirmPhotos: true });
  await request.put(`/api/designs/${token}`, { data: sentDesign(), headers: { 'x-test-rate-key': 'after-approval' } });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design).toMatchObject({ status: 'changes_requested', approvedVersion: 1, currentVersion: 2 });
  expect(state.messages.at(-1).body).toBe('The design changed after version 1 was approved.');
  expect((await approve(request, token, { version: 2, confirmFacts: true, confirmPhotos: true })).status()).toBe(200);
});

test('a link that does not work can neither write nor approve', async ({ request }) => {
  expect((await postJson(request, '/api/designs/nope/messages', { body: 'x' })).status()).toBe(404);
  expect((await approve(request, 'nope', { version: 1, confirmFacts: true, confirmPhotos: true })).status()).toBe(404);
});
