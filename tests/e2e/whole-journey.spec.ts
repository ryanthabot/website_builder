import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { bringSection, fillRequiredFacts } from '../helpers/builder';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { adminSession } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

test('from a blank page to a downloaded project, with the real server', async ({ page, context }) => {
  test.setTimeout(180_000);
  // Every address is under example.com, and no mail leaves the machine. This one is this test's alone: the two projects of the browser share one database, and other tests send their own designs while this one runs.
  const email = `jo-${randomBytes(6).toString('hex')}@example.com`;
  await stubTurnstile(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the hero first.
  await bringSection(page, 'hero');
  await page.getByRole('group', { name: 'Hero section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByRole('button', { name: 'Theme: Sunlit' }).click();
  await page.getByRole('option', { name: 'Bold' }).click();
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill(email);
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  const link = await page.getByLabel('Your private link').inputValue();

  // The owner: sign in, find it by the address this test alone used, look at the demo, write to the client.
  const request = context.request;
  await adminSession(request);
  await page.goto('/admin');
  await page.getByLabel('Search').fill(email);
  const found = (await (await request.get(`/api/admin/designs?q=${encodeURIComponent(email)}`)).json()) as { designs: { id: string }[] };
  const id = found.designs[0]?.id ?? '';
  expect(id).not.toBe('');
  await page.locator(`a[href="/admin/designs/${id}"]`).click();
  // The address, whole: this page's address is the design's own and nothing more.
  await expect(page).toHaveURL(`/admin/designs/${id}`);
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await page.getByLabel('Write to the client').fill('Please approve version 1 when you are happy.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Please approve version 1 when you are happy.')).toBeVisible();

  // The client: read the message, approve.
  const clientPage = await page.context().newPage();
  await clientPage.goto(link);
  await expect(clientPage.getByText('Please approve version 1 when you are happy.')).toBeVisible();
  await clientPage.getByRole('button', { name: 'I approve version 1' }).click();
  const dialog = clientPage.getByRole('dialog');
  await dialog.getByLabel('The prices, hours and details are correct.').check();
  await dialog.getByLabel('I may use these photos.').check();
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(clientPage.getByText(/You approved version 1/)).toBeVisible();
  await clientPage.close();

  // The owner: download the version the client approved.
  await page.reload();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'wc-journey-'));
  const saved = join(dir, 'site.zip');
  await download.saveAs(saved);
  const files = unzipSync(new Uint8Array(readFileSync(saved)));
  rmSync(dir, { recursive: true, force: true });
  // One folder, named after the business the client typed.
  expect(download.suggestedFilename()).toMatch(/^northside-cafe-website-\d{4}-\d{2}-\d{2}\.zip$/);
  for (const name of Object.keys(files)) expect(name.startsWith('northside-cafe-site/'), name).toBe(true);
  const html = Object.entries(files).find(([name]) => name.endsWith('/public/index.html'))![1];
  expect(new TextDecoder().decode(html)).toContain('Coffee the way you like it.');
  expect(new TextDecoder().decode(html)).toContain('data-theme="bold"');
});
