import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { bringSection, fillRequiredFacts, openBuilder } from '../helpers/builder';
import { library } from '../helpers/vite';

// The double's state comes through Vite, from the same module `openBuilder` installs the double from (K.3): a test in
// Playwright cannot import it as a value. The type is named with `typeof import(...)`, which TypeScript erases. The
// plan's block imported the double as a value.
const double = library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

test('a person can design, add wording and send on a phone', async ({ page }) => {
  const { lastApiState } = await double;
  await openBuilder(page);
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the hero first, as a visitor scrolls it there.
  await bringSection(page, 'hero');
  await page.getByRole('group', { name: 'Hero section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill('jo@example.com');
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  expect(lastApiState().designs[0]!.submitted).toMatchObject({ email: 'jo@example.com' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('the builder and the review page have no accessibility violations', async ({ page }) => {
  await openBuilder(page);
  const scan = async () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  // The way on is closed until nothing is missing (Task 3.4): the four steps are scanned (issue #234).
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
});
