import { expect, test, type Page } from '@playwright/test';
import { fillRequiredFacts, openBuilder } from '../helpers/builder';

// The first test, as the plan first gave it, read `previewHtml(page)` at once for the business name (issue #195). That
// cannot hold: `previewHtml` is the inside of <main>, and on the reference layouts only the header and the footer show
// the business name, which stand outside it. And the preview is brought up to date after a change in an effect of its
// own, which runs after a paint (Task 3.2), so a read made at once after `fill` can come before the change. So the test
// reads the whole body of the preview, and waits until it holds what was typed.
const shown = (page: Page) => page.frameLocator('iframe[name="preview"]').locator('body');

test('wording typed in the form appears in the preview', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await page.getByLabel('Business name').fill('Northside Café');
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  await expect(shown(page)).toContainText('Northside Café');
  await expect(shown(page)).toContainText('Coffee the way you like it.');
});

test('a fact starts empty and shows its hint. A marketing line starts with its example.', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const phone = page.getByLabel('Phone', { exact: true });
  await expect(phone).toHaveValue('');
  await expect(phone).toHaveAttribute('placeholder', /.+/);
  await expect(page.getByLabel('Headline', { exact: true })).not.toHaveValue('');
  await expect(page.getByLabel('Headline', { exact: true })).toHaveAttribute('maxlength', '90');
});

test('the step lists what is missing, and will not go on until it is filled', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'needs' })).toBeVisible();
  // The way on is the bar's action on the photos step (issue #234), and it is closed until nothing is missing.
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await expect(page.getByRole('button', { name: 'Next: review and send' })).toBeDisabled();
  await page.getByRole('button', { name: 'Back to your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await expect(page.getByRole('button', { name: 'Next: review and send' })).toBeEnabled();
});

test('a list grows within its limits', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  await expect(faq.getByLabel('Question')).toHaveCount(0);
  await faq.getByRole('button', { name: 'Add a question' }).click();
  await faq.getByLabel('Question').last().fill('Do you deliver?');
  await expect(faq.getByLabel('Question')).toHaveCount(1);
});
