import { expect, test } from '@playwright/test';
import { openFixture } from '../helpers/page';

test('the menu opens, closes on Escape and gives focus back to its button', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  const toggle = page.getByRole('button', { name: 'Menu' });
  const panel = page.locator('[data-nav-panel]');
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('the header knows when it is scrolled and which link is current', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  const nav = page.locator('[data-nav]');
  await expect(nav).toHaveAttribute('data-scrolled', 'false');
  await page.evaluate(() => window.scrollTo(0, 20));
  await expect(nav).toHaveAttribute('data-scrolled', 'true');
  await page.locator('#b').scrollIntoViewIfNeeded();
  await expect(page.locator(`.ui-nav a[href="#b"]`).first()).toHaveAttribute('aria-current', 'true');
});

test('the page does not scroll behind an open menu', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
});

test('reveal shows what is in view, and everything at once under reduced motion', async ({ page }) => {
  await openFixture(page, 'reveal', ['reveal']);
  await expect(page.locator('[data-reveal]').first()).toHaveClass(/is-in/);
  await expect(page.locator('[data-reveal]').last()).not.toHaveClass(/is-in/);
  await page.locator('[data-reveal]').last().scrollIntoViewIfNeeded();
  await expect(page.locator('[data-reveal]').last()).toHaveClass(/is-in/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const missing = await page.locator('[data-reveal]:not(.is-in)').count();
  expect(missing).toBe(0);
});

test('the carousel moves one item at a time and skips what is off screen', async ({ page }) => {
  await openFixture(page, 'carousel', ['carousel']);
  const carousel = page.locator('[data-carousel]');
  await expect(carousel).toHaveAttribute('data-index', '0');
  await page.locator('[data-carousel-next]').click();
  await expect(carousel).toHaveAttribute('data-index', '1');
  await expect(page.locator('[data-carousel-item]').first()).toHaveAttribute('inert', '');
  await page.locator('[data-carousel-prev]').click();
  await expect(carousel).toHaveAttribute('data-index', '0');
});

test('the form names a missing field and sends nothing', async ({ page }) => {
  let sent = 0;
  await openFixture(page, 'form', ['form'], () => {
    sent += 1;
    return Response.json({ ok: true, copySent: true });
  });
  await page.getByRole('button', { name: 'Send' }).click();
  // A form whose fields are invalid counts as `:invalid` itself in Chromium, so only its fields are read.
  expect(await page.evaluate(() => [...document.querySelectorAll('form :invalid')].map((e) => (e as HTMLElement).id))).toEqual(['name', 'email']);
  expect(sent).toBe(0);
});

test('the form promises a copy only when the server sent one', async ({ page }) => {
  let copySent = true;
  await openFixture(page, 'form', ['form'], () => Response.json({ ok: true, copySent }));
  const fill = async () => {
    await page.getByLabel('Name').fill('Jo');
    await page.getByLabel('Email').fill('jo@example.com');
    await page.getByRole('button', { name: 'Send' }).click();
  };
  await fill();
  await expect(page.locator('[data-form-success]')).toContainText('jo@example.com');
  await expect(page.locator('[data-form-success]')).toContainText('copy');
  copySent = false;
  await openFixture(page, 'form', ['form'], () => Response.json({ ok: true, copySent }));
  await fill();
  await expect(page.locator('[data-form-success]')).not.toContainText('copy');
});

test('the form falls back to the email program when sending fails, and can be used again', async ({ page }) => {
  await openFixture(page, 'form', ['form']);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('email program');
  expect(await page.getByRole('button', { name: 'Send' }).isDisabled()).toBe(false);
});

test('the note offers no call when the business gave no phone number', async ({ page }) => {
  await openFixture(page, 'form', ['form']);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('email program');
  await expect(page.locator('[data-form-note]')).not.toContainText('call');
});

test('the note gives the phone number when the business has one', async ({ page }) => {
  const withPhone = (html: string) => html.replace('data-email=', 'data-phone="416 555 0134" data-email=');
  await openFixture(page, 'form', ['form'], undefined, withPhone);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('call us on 416 555 0134');
});

test('the action bar appears after the main button and hides at the form', async ({ page }) => {
  await openFixture(page, 'action-bar', ['action-bar']);
  const bar = page.locator('[data-action-bar]');
  await expect(bar).toBeHidden();
  // Centred, so that the button has left the screen. Scrolled "if needed", the middle only comes to the top of the
  // screen, the button stays on its edge, and the bar stays hidden.
  await page.locator('#middle').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(bar).toBeVisible();
  await page.locator('#form').scrollIntoViewIfNeeded();
  await expect(bar).toBeHidden();
});
