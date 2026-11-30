import { randomBytes } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
// Issue #340: the suite's `test`, which puts a rate key of the test's own on every request, the page's included.
import { expect, test } from '../../helpers/fixture';
import { library } from '../../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { ADMIN, ITERATIONS, adminSession, authKey, postJson } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');

/** An address under example.com that is this call's alone: the specs of this folder share one database. */
const address = (): string => `cousin-${randomBytes(6).toString('hex')}@example.com`;

/** When the administrator with this address was disabled, or null. */
async function disabledAt(api: APIRequestContext, email: string): Promise<string | null> {
  const answer = (await (await api.get('/api/admin/team')).json()) as { admins: { email: string; disabledAt: string | null }[] };
  return answer.admins.find((one) => one.email === email)?.disabledAt ?? null;
}

// The page is signed in through `context.request`, which shares the cookies of the page: the `request` fixture is an isolated context, whose cookies never reach it.
test('the owner invites an admin, sees the link, and can disable the admin', async ({ page, context }) => {
  const request = context.request;
  const { admin } = await adminSession(request);
  await page.goto('/admin/team');
  // The page says who is signed in.
  await expect(page.locator('.a-who')).toHaveText(admin.email);
  // A button that is switched off is drawn as one, with the usual sign of it: not as on, while the address is still empty (the review of PR #252).
  const create = page.getByRole('button', { name: 'Create invitation link' });
  await expect(create).toBeDisabled();
  await expect(create).toHaveCSS('opacity', '0.55');
  await expect(create).toHaveCSS('cursor', 'not-allowed');
  await page.getByLabel('Email to invite').fill(address());
  await page.getByRole('button', { name: 'Create invitation link' }).click();
  const link = page.getByLabel('Invitation link');
  await expect(link).toHaveValue(/\/admin\/accept\?token=/);
  await expect(link).toHaveJSProperty('readOnly', true);
  await page.getByLabel('Send the link by email').uncheck();
  // The field is emptied once the link is made, so the button is off again, and drawn so.
  await expect(create).toBeDisabled();
  await expect(create).toHaveCSS('opacity', '0.55');
  // An admin cannot disable themselves, so their own row has no button.
  const row = page.getByRole('row').filter({ hasText: ADMIN.email });
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'Disable' })).toHaveCount(0);
});

test('the invitation link is copied on a click, and is written to no log and no store of the browser', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const request = context.request;
  await adminSession(request);
  const printed: string[] = [];
  page.on('console', (message) => printed.push(message.text()));
  const asked: string[] = [];
  page.on('request', (one) => asked.push(one.url()));
  await page.goto('/admin/team');
  await page.getByLabel('Email to invite').fill(address());
  await page.getByRole('button', { name: 'Create invitation link' }).click();
  const link = page.getByLabel('Invitation link');
  await expect(link).toHaveValue(/token=/);
  const value = await link.inputValue();
  const token = new URL(value).searchParams.get('token') ?? '';
  expect(token.length).toBeGreaterThan(10);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  // The token is in the one field, as text: in no address, no request, no log and no store of the browser. (A request is asked for the token as a parameter, `token=`: the dev server also serves the folder `src/site/tokens/`, whose addresses say "token" too.)
  await expect(page.getByRole('status').filter({ hasText: /lasts 24 hours/ })).toBeVisible();
  expect(page.url()).not.toContain(token);
  expect(asked.filter((url) => url.includes('token=') || url.includes(token))).toEqual([]);
  expect(printed.join('\n')).not.toContain(token);
  const stores = await page.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage), Object.values(localStorage), Object.values(sessionStorage), document.cookie]));
  expect(stores).not.toContain(token);
});

test('disabling an administrator asks first, and they can be enabled again', async ({ page, context, request }) => {
  await adminSession(context.request);
  // The new administrator is made through `request`, a context of its own: the page stays the owner's.
  const cousin = address();
  const invited = await postJson(context.request, '/api/admin/team/invites', { email: cousin });
  expect(invited.status(), await invited.text()).toBe(201);
  const token = new URL((await invited.json()).url as string).searchParams.get('token');
  const salt = randomBytes(16).toString('base64');
  const accepted = await postJson(request, '/api/admin/team/accept', { token, email: cousin, salt, iterations: ITERATIONS, authKey: authKey(cousin, 'a password for a cousin', salt, ITERATIONS) });
  expect(accepted.status(), await accepted.text()).toBe(200);
  await page.goto('/admin/team');
  const row = page.getByRole('row').filter({ hasText: cousin });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Disable' }).click();
  const asking = page.getByRole('dialog');
  await expect(asking).toContainText(cousin);
  // No is no: nothing is sent, and the administrator stays as they were.
  await asking.getByRole('button', { name: 'Keep them' }).click();
  await expect(asking).toBeHidden();
  expect(await disabledAt(context.request, cousin)).toBeNull();
  await row.getByRole('button', { name: 'Disable' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disable', exact: true }).click();
  await expect(row).toContainText('Disabled');
  await expect(row.getByRole('button', { name: 'Enable' })).toBeVisible();
  await expect.poll(() => disabledAt(context.request, cousin)).not.toBeNull();
  // And the way back.
  await row.getByRole('button', { name: 'Enable' }).click();
  await expect(row).not.toContainText('Disabled');
  await expect.poll(() => disabledAt(context.request, cousin)).toBeNull();
});
