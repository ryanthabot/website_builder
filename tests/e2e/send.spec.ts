import { expect, test, type Page } from '@playwright/test';
import type { Refusal } from '../helpers/api';
import { designer, fillRequiredFacts, openBuilder } from '../helpers/builder';
import { library } from '../helpers/vite';

// The double's state comes through Vite, from the same module `openBuilder` installs the double from (K.3): what a
// test arms and reads here is what the page is answered by. The type is named with `typeof import(...)`, which
// TypeScript erases. The plan's block imported the double as a value.
const double = library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

async function reachSend(page: Page) {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  // The photos stand between the wording and the review (issue #234).
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
}

// Needs the review page of Task 3.7, which added this test to the file.
test('saving gives a private link, and the link brings the work back', async ({ page }) => {
  const { lastApiState } = await double;
  await reachSend(page);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  const link = page.getByLabel('Your private link');
  await expect(link).toHaveValue(/\/d\/[\w-]+$/);
  expect(lastApiState().designs).toHaveLength(1);
  await page.goto(await link.inputValue());
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
});

test('sending needs the tick for the terms, then adds the contact details and carries the bot token', async ({ page }) => {
  const { lastApiState } = await double;
  await reachSend(page);
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill('jo@example.com');
  await expect(page.getByRole('button', { name: 'Send my design' })).toBeDisabled();
  await expect(page.getByText(/read the Privacy policy and the Terms of use/)).toBeVisible();
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByLabel('You may email me news and offers').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  const design = lastApiState().designs[0]!;
  expect(design.submitted).toMatchObject({ name: 'Jo', email: 'jo@example.com', agreed: true, marketingOptIn: true });
  expect(design.turnstileToken).toBe('XXXX.DUMMY.TOKEN.XXXX');
});

test('the two legal links lead to their pages in a new tab, and news is not ticked in advance', async ({ page }) => {
  await reachSend(page);
  for (const [name, href] of [['Privacy policy', '/privacy/'], ['Terms of use', '/terms/']]) {
    // Two links of one name are on the page since the footer links to each legal page (Task 3.11): the designer's own, and the footer's. This reads the designer's.
    const link = page.getByRole('region', { name: 'The designer' }).getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href!);
    await expect(link).toHaveAttribute('target', '_blank');
  }
  await expect(page.getByLabel('You may email me news and offers')).not.toBeChecked();
});

test('sending is switched off when no bot-check key is configured', async ({ page }) => {
  const { lastApiState } = await double;
  await openBuilder(page, { turnstileSiteKey: '' });
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await expect(page.getByRole('button', { name: 'Send my design' })).toBeDisabled();
  await expect(page.getByText(/switched off/)).toBeVisible();
  expect(lastApiState().designs.filter((d) => d.submitted)).toHaveLength(0);
});

test('a save refused for its design shows each error at its control, brings the first into view and keeps what was typed', async ({ page }) => {
  const { lastApiState, refuseNextSave } = await double;
  await reachSend(page);
  refuseNextSave({
    error: 'invalid-design',
    errors: [
      { code: 'UNKNOWN_THEME', path: 'theme', message: 'The server wrote this.' },
      { code: 'BAD_LAYOUT', path: 'sections.2.layout', message: 'The server wrote this.' },
    ],
  });
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('We could not save your design. Nothing you typed is lost.');
  const theme = page.getByRole('button', { name: 'Theme: Sunlit' });
  await expect(theme).toHaveAccessibleDescription(/Change this and try again\./);
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the FAQ first, as a visitor scrolls it there.
  await page.frameLocator('iframe[name="preview"]').locator('#faq').evaluate((el) => el.ownerDocument.defaultView!.scrollTo(0, el.getBoundingClientRect().top + el.ownerDocument.defaultView!.scrollY));
  await expect(page.getByRole('group', { name: 'FAQ section' })).toHaveAccessibleDescription(/Change this and try again\./);
  await expect(theme).toBeFocused();
  await expect(theme).toBeInViewport();
  await expect(page.getByText('The server wrote this.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByLabel('Business name')).toHaveValue('Northside Café');
  expect(lastApiState().designs).toHaveLength(0);
});

// The wording step lets nobody go on with a wording its own check refuses (Task 3.4): "Next: review and send" stays
// switched off until nothing is missing. So the two refused values are written into the page's own state at the review
// step, as tests/e2e/preview.spec.ts writes a phone number. The plan's block typed them on the wording step first.
test('a save refused for its wording shows each issue at its field, brings the first into view and keeps what was typed', async ({ page }) => {
  const { lastApiState, refuseNextSave } = await double;
  await reachSend(page);
  // A fact that still shows its hint, and an email address that is not one: two the page's own check refuses.
  const hint = 'Your phone number';
  await page.evaluate(async (phone) => {
    const path = '/src/builder/state/index.ts';
    const { content } = (await import(path)) as typeof import('../../src/builder/state/index');
    content.value = { ...content.value, site: { ...content.value.site, phone, email: 'not-an-address' } };
  }, hint);
  refuseNextSave({
    error: 'invalid-content',
    issues: [
      { sectionId: 'site', path: 'phone', code: 'EXAMPLE_FACT', message: 'The server wrote this.' },
      { sectionId: 'site', path: 'email', code: 'BAD_FORMAT', message: 'The server wrote this.' },
    ],
  });
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByRole('heading', { name: 'Your wording' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('We could not save your design. Nothing you typed is lost.');
  const phone = page.getByLabel('Phone', { exact: true });
  const email = page.getByLabel('Email', { exact: true });
  for (const [field, message] of [[phone, /Phone still shows the hint/], [email, /Email is one email address/]] as const) {
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(message);
  }
  await expect(phone).toBeFocused();
  await expect(phone).toBeInViewport();
  await expect(phone).toHaveValue(hint);
  await expect(email).toHaveValue('not-an-address');
  await expect(page.getByLabel('Business name')).toHaveValue('Northside Café');
  await expect(page.getByRole('group', { name: 'FAQ', exact: true }).getByLabel('Question').first()).toHaveValue('Do you deliver?');
  await expect(page.getByText('The server wrote this.')).toHaveCount(0);
  expect(lastApiState().designs).toHaveLength(0);
  // Once the two are changed, the same button saves, and the page is not stuck on the refusal.
  await phone.fill('');
  await email.fill('jo@example.com');
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByLabel('Your private link')).toHaveValue(/\/d\/[\w-]+$/);
});

/** A 640 by 480 PNG, made in the page so no binary file lives in the repository (as tests/e2e/photos.spec.ts makes one). */
async function png(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#2ec4b6';
    g.fillRect(0, 0, 640, 480);
    return Array.from(Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]!), (c) => c.charCodeAt(0)));
  });
  return Buffer.from(bytes);
}

/** The photos step with a photo of the hero and its description, then the review step: what is typed is given back. */
async function reachReviewWithAPhoto(page: Page): Promise<string> {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByLabel('Add a photo').setInputFiles({ name: 'kitchen.png', mimeType: 'image/png', buffer: await png(page) });
  const typed = 'A bright kitchen';
  await page.getByLabel('Photo description').fill(typed);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  return typed;
}

/** What a refusal of the hero's photo says: its issue is at the photo (`photo` of the hero), and the page's own check says nothing of a description that is typed. The double answers the next save with it, whatever it holds. */
const PHOTO_REFUSAL: Refusal = { error: 'invalid-content', issues: [{ sectionId: 'hero', path: 'photo', code: 'BAD_FORMAT', message: 'The server wrote this.' }] };

// Issue #258, item 5. The photos are a step of their own since issue #234, and a refusal whose first issue is at a photo
// lands there (`refuse`, src/builder/state/index.ts): a wording step has no control for it. No test read that it does.
// Issue #315 (item 35 of #245): the description was neither brought into view nor given the focus. The step's effect
// (FormsStep.tsx) ran on the step's first commit only, when a photo field is still the stand-in its picker replaces
// once it has loaded (PhotoField, FieldEditor.tsx): it found no control to focus, and never ran again. Now the landing
// is made again once the control is there: the description, and not one of the photo's two sliders, has the focus, and
// stands whole in the window and under the tool's bar.
test('a save refused for a photo lands on the photos step, shows the issue at its description and keeps what was typed', async ({ page }) => {
  const { lastApiState, refuseNextSave } = await double;
  // The landing scrolls the page smoothly; its place is read where the scroll ends, as for a visitor who asked for less motion.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const typed = await reachReviewWithAPhoto(page);
  refuseNextSave(PHOTO_REFUSAL);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  // The photos step, and not the wording step.
  await expect(designer(page).getByRole('heading', { name: 'Your photos' })).toBeVisible();
  await expect(designer(page).getByRole('heading', { name: 'Your wording' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveText('We could not save your design. Nothing you typed is lost.');
  // The issue is at the description of the photo, in the page's own words, and the description is there as it was typed.
  const description = page.getByLabel('Photo description');
  await expect(description).toHaveAttribute('aria-invalid', 'true');
  await expect(description).toHaveAccessibleDescription(/Change this and try again\./);
  await expect(description).toHaveValue(typed);
  await expect(page.getByText('The server wrote this.')).toHaveCount(0);
  expect(lastApiState().designs).toHaveLength(0);
  // Its place after the landing: whole in the window (not only the first lines of it), and under the bar, not beneath it.
  await expect(description).toBeFocused();
  await expect(description).toBeInViewport({ ratio: 1 });
  const place = await description.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, bar: document.querySelector('.b-bar')!.getBoundingClientRect().bottom, foot: innerHeight };
  });
  expect(place.top, 'the description under the bar').toBeGreaterThanOrEqual(place.bar);
  expect(place.bottom, 'the description above the foot of the window').toBeLessThanOrEqual(place.foot);
});

/**
 * Opens the page again on the review step, from the kept draft (the start screen's "Keep working on it"). The draft is
 * kept in the browser as soon as the step changes: it is read until the review step is in it.
 */
async function openAgainOnTheReviewStep(page: Page): Promise<void> {
  const path = '/src/builder/state/draft.ts';
  await expect.poll(() => page.evaluate(async (module) => ((await (await import(module)).loadLatestDraft())?.step ?? ''), path)).toBe('review');
  await page.reload();
  await designer(page).getByRole('link', { name: 'Keep working on it' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Review and send' })).toBeVisible();
}

// Issue #315, the other way in. A visit that comes back to its kept draft opens on the step it left (the start screen's
// "Keep working on it"), so the photos step is not drawn until a refusal lands on it: the picker was never loaded in
// this page, and the photo field is the stand-in on the step's first commit. The landing waits for the picker, and is
// made once, when it is there.
test('a save refused for a photo lands on the description when the photos step was not drawn before in this page', async ({ page }) => {
  const { refuseNextSave } = await double;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const typed = await reachReviewWithAPhoto(page);
  await openAgainOnTheReviewStep(page);
  refuseNextSave(PHOTO_REFUSAL);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Your photos' })).toBeVisible();
  const description = page.getByLabel('Photo description');
  await expect(description).toBeFocused();
  await expect(description).toBeInViewport({ ratio: 1 });
  await expect(description).toHaveValue(typed);
  await expect(description).toHaveAttribute('aria-invalid', 'true');
});

// Issue #315, the hold. Between the landing that finds the stand-in and the one made when the picker is there, a
// visitor may go on with the keyboard. That second landing takes the focus from nobody: who holds another control
// then is left there, and the page is not scrolled under them. The picker's file is held back by the page's route
// until the visitor has moved on, so the order is the one read, every time.
test('the landing made when the picker arrives takes the focus from nobody: a visitor who has moved on keeps it', async ({ page }) => {
  const { refuseNextSave } = await double;
  await reachReviewWithAPhoto(page);
  // The picker's file is held back from now on. The page that holds the photo has loaded it already; the one opened
  // again asks for it when the photos step is drawn, and waits.
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/src\/builder\/content\/PhotoPicker\.ts/, async (route) => {
    await held;
    await route.continue();
  });
  await openAgainOnTheReviewStep(page);
  refuseNextSave(PHOTO_REFUSAL);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  // The photos step, and its photo field as the stand-in: the picker's file is still held.
  await expect(designer(page).getByText('Photo: photos cannot be added yet.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Photo description')).toHaveCount(0);
  // The visitor goes on with the keyboard: Tab, from where the page was left.
  await page.keyboard.press('Tab');
  const moved = await page.evaluate(() => {
    const el = document.activeElement!;
    el.setAttribute('data-moved-to', 'yes');
    return { body: el === document.body, scrollY: Math.round(scrollY) };
  });
  expect(moved.body, 'Tab took the focus to a control').toBe(false);
  // The picker arrives.
  release();
  const description = page.getByLabel('Photo description');
  await expect(description).toBeAttached();
  // A landing, if one were made, comes after that draw: the frame after the next one, at the latest.
  await description.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
  await expect(page.locator('[data-moved-to="yes"]')).toBeFocused();
  await expect(description).not.toBeFocused();
  expect(await page.evaluate(() => Math.round(scrollY)), 'the page scrolled under the visitor').toBe(moved.scrollY);
});
