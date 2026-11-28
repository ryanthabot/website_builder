import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { bringSection } from '../helpers/builder';
import { library } from '../helpers/vite';

// The fixture and the helper need the library, so they come through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases.
const { TEST_WEBP } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { adminSession, createDesign, submitDesign, testKey } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

// Every call goes through `context.request`, which shares the cookies of the page: the `request` fixture is an isolated context, whose cookies never reach it.
test('the owner opens a design, sees the demo, the summary and the conversation, and changes the status', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northside Café' })).toBeVisible();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
  await page.getByLabel('Status', { exact: true }).selectOption('in_review');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Approved' })).toHaveCount(0);
  await page.getByLabel('Paid status').selectOption('deposit');
  await page.getByRole('button', { name: 'Copy client link' }).click();
  await page.getByLabel('Write to the client').fill('What a lovely start. Could we try the photo on the left?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('What a lovely start. Could we try the photo on the left?')).toBeVisible();
  await page.getByLabel('Note for the team only').fill('Quote the usual price.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Quote the usual price.')).toBeVisible();

  const client = await request.get(`/api/designs/${token}`);
  const messages = (await client.json()).messages as { body: string }[];
  expect(messages.map((m) => m.body)).toEqual(['What a lovely start. Could we try the photo on the left?']);
});

test('a note for the team is never shown on the client’s link', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByLabel('Note for the team only').fill('Internal only.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Internal only.')).toBeVisible();
  // What the client's link answers holds no such note.
  const client = await request.get(`/api/designs/${token}`);
  const messages = (await client.json()).messages as { body: string }[];
  expect(messages.map((m) => m.body)).toEqual([]);
});

test('the demo opens as a full page', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}/demo?v=1`);
  await expect(page.locator('iframe[name="preview"]')).toHaveCSS('width', `${page.viewportSize()!.width}px`);
});

test('the owner changes a layout in the panel, and it becomes a new version with a message', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}/edit`);
  // Since the builder's own look (issue #234) one bar stands on a phone, for the section nearest the top of the frame: the preview is brought to the FAQ first, as the builder's own test does.
  await bringSection(page, 'faq');
  await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByLabel('Note for the client').fill('Try this FAQ layout instead.');
  await page.getByRole('button', { name: 'Save as a new version' }).click();
  // The address is matched to its end: this page's own address already holds the start of it.
  await expect(page).toHaveURL(new RegExp(`/admin/designs/${id}$`));
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions).toHaveLength(2);
  expect(state.messages.at(-1).body).toBe('We suggested a change: Try this FAQ layout instead.');
});

test('the photos tab shows every photo, and counts the ones not opened yet', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  // A photo's id is one design's alone (J.1), and the two browser projects share one database: the id is drawn by chance.
  const photoId = `photo-${randomBytes(6).toString('hex')}`;
  const saved = await request.put(`/api/designs/${token}/photos/${photoId}?kind=master&width=1&height=1`, {
    data: Buffer.from(TEST_WEBP),
    headers: { 'content-type': 'image/webp', ...testKey() },
  });
  expect(saved.status(), await saved.text()).toBe(201);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByRole('tab', { name: /Photos/ }).click();
  await expect(page.getByRole('button', { name: /Open photo/ })).toHaveCount(1);
  await expect(page.getByText(/1 photo not opened yet/)).toBeVisible();
  await page.getByRole('button', { name: /Open photo/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/0 photos not opened yet/)).toBeVisible();
});
