import { randomBytes } from 'node:crypto';
// Issue #340: the suite's `test`, which puts a rate key of the test's own on every request, the page's included.
import { expect, test } from '../helpers/fixture';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { ADMIN, adminSession } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

test('a visitor who is not logged in is sent to the login page', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('login works, shows nothing about which part was wrong, and logs out', async ({ page, request }) => {
  // The sign-in carries a bot token (J.2): the double of Cloudflare's script gives one, so the test needs no network.
  await stubTurnstile(page);
  // The account has to exist before anyone signs in to it: `adminSession` makes the first administrator once.
  await adminSession(request);
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('That email and password do not match.');
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('the setup page is closed once an account exists', async ({ page, request }) => {
  await adminSession(request);
  await page.goto('/admin/setup');
  await expect(page.getByText(/already set up/)).toBeVisible();
  await expect(page.getByLabel('Setup key')).toHaveCount(0);
});

test('an invitation link sets a password and signs the new admin in', async ({ page, request }) => {
  await adminSession(request);
  // The two end-to-end projects share one database: an address drawn by chance has no account the second time round.
  const email = `new-admin-${randomBytes(6).toString('hex')}@example.com`;
  const invite = await request.post('/api/admin/team/invites', { data: { email } });
  const answer = await page.goto((await invite.json()).url);
  // Issue #310, item 7: the page's address holds a token, so it sends no referrer to another site.
  expect(answer?.headers()['referrer-policy']).toBe('same-origin');
  // Issue #310, item 1: the page takes the token out of the address as soon as it has read it, and goes on from memory alone.
  await expect(page).toHaveURL(/\/admin\/accept$/);
  expect(await page.evaluate(() => history.state)).toBeNull();
  // Two fields are labelled with the word, so the first is looked for by its whole label.
  await page.getByLabel('Password', { exact: true }).fill('a long password for a new admin');
  await page.getByLabel('Password again').fill('a long password for a new admin');
  await page.getByRole('button', { name: 'Create my password' }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test('a page of a one-time link that is reloaded says to open the link again from the mail', async ({ page, request }) => {
  await adminSession(request);
  const email = `new-admin-${randomBytes(6).toString('hex')}@example.com`;
  const invite = await request.post('/api/admin/team/invites', { data: { email } });
  await page.goto((await invite.json()).url);
  await expect(page).toHaveURL(/\/admin\/accept$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Open your link again from the mail');
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/admin/login');
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
});
