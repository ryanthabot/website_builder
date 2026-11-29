import { expect, test } from '@playwright/test';
import { openBuilder } from '../helpers/builder';

// Issue #217. The six optional names of the content format in the wording step, as a visitor meets them. The step is
// drawn from the rules (B.2), so each name is a field under its label: a date under each paragraph of the story, the
// owner's name, a group under each item of the features, and a list of places. What each layout draws of them is read
// in tests/unit/content-optional-fields.test.ts; here the step is read in a browser, at the width of each project.
//
// A date is a text field: it shows what the visitor typed until it is a date, and nothing corrects it. The list of
// what is missing asks for none of the names while they are empty. Every control is at least 44px, as the tool's own.

/** Opens the builder on a blank design with the four sections that waited for a field, on its wording step. */
async function openWording(page: import('@playwright/test').Page) {
  await openBuilder(page);
  for (const name of ['About', 'How it works', 'Features', 'Location']) {
    await page.getByRole('button', { name: 'Add a section' }).click();
    await page.getByRole('option', { name, exact: true }).first().click();
  }
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await page.getByLabel('Business name').fill('Northside Café');
}

test('the wording step edits the optional fields, and asks for none of them while they are empty', async ({ page }) => {
  await openWording(page);
  const about = page.getByRole('group', { name: 'About', exact: true });
  const location = page.getByRole('group', { name: 'Location', exact: true });
  const features = page.getByRole('group', { name: 'Features', exact: true });
  const dateIs = 'Date is a year (2012), a year and a month (2012-03) or a full date (2012-03-14).';

  // Nothing of the six is asked for: with the business name typed, only the titles of the features are needed.
  await expect(page.getByText(dateIs)).toHaveCount(0);
  await expect(page.getByText("Owner's name is needed.")).toHaveCount(0);
  await expect(page.getByText('Date is needed.')).toHaveCount(0);

  // A date is shown as it was typed until it is a date: nothing is corrected, and the list says what a date is.
  const date = about.getByLabel('Date', { exact: true }).first();
  await expect(date).toHaveValue('');
  await expect(date).toHaveAttribute('placeholder', /.+/);
  await date.fill('Marc');
  await expect(date).toHaveValue('Marc');
  await expect(page.getByText(dateIs).first()).toBeVisible();
  await date.fill('March 2012');
  await expect(date).toHaveValue('March 2012');
  await expect(page.getByText(dateIs)).toHaveCount(0);

  // The owner's name, typed as text, and a group on an item.
  await about.getByLabel("Owner's name", { exact: true }).fill('Ada Lovelace');
  await expect(about.getByLabel("Owner's name", { exact: true })).toHaveValue('Ada Lovelace');
  // The button of a list says "Add a" and the item's name in small letters, as the list of the features names its item.
  await features.getByRole('button', { name: /^Add an? item$/ }).click();
  await features.getByLabel('Group', { exact: true }).fill('At your home');
  await expect(features.getByLabel('Group', { exact: true })).toHaveValue('At your home');

  // A place: adding one asks for nothing, and its name is typed as text.
  await location.getByRole('button', { name: 'Add a place' }).click();
  await location.getByLabel('Place name', { exact: true }).fill('<b>Bakertown</b>');
  await expect(location.getByLabel('Place name', { exact: true })).toHaveValue('<b>Bakertown</b>');
  await expect(location.locator('b')).toHaveCount(0);
  await expect(page.getByText('Place name is needed.')).toHaveCount(0);

  // Every control of these fields is at least 44px.
  for (const control of [date, about.getByLabel("Owner's name", { exact: true }), location.getByRole('button', { name: 'Add a place' }), location.getByLabel('Place name', { exact: true })]) {
    await expect(control).toHaveCSS('min-height', '44px');
  }
});

test('a date stays with its paragraph when the paragraph moves, and leaves with it', async ({ page }) => {
  await openWording(page);
  const about = page.getByRole('group', { name: 'About', exact: true });
  /** The item of the list of paragraphs at `at`: the one that holds a field named Paragraph. */
  const paragraph = (at: number) => about.locator('.b-item').filter({ has: page.getByLabel('Paragraph', { exact: true }) }).nth(at);
  await about.getByRole('button', { name: 'Add a paragraph' }).click();
  await about.getByLabel('Date', { exact: true }).first().fill('2012');
  await expect(about.getByLabel('Date', { exact: true })).toHaveCount(2);
  await paragraph(0).getByRole('button', { name: 'Move this one down' }).click();
  // The paragraph that had the date is now the second, and the date went with it.
  await expect(about.getByLabel('Date', { exact: true }).nth(1)).toHaveValue('2012');
  await expect(about.getByLabel('Date', { exact: true }).nth(0)).toHaveValue('');
  await paragraph(1).getByRole('button', { name: 'Remove this one' }).click();
  await expect(about.getByLabel('Date', { exact: true })).toHaveCount(1);
  await expect(about.getByLabel('Date', { exact: true }).first()).toHaveValue('');
});
