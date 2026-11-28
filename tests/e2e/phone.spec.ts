import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';
import { bringSection, fillRequiredFacts, openBuilder } from '../helpers/builder';

// The double's state comes through Vite (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const double = library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/**
 * The phone and accessibility pass of Task 3.8, for what only a browser can show (issue #226). tests/e2e/journey.spec.ts
 * is the plan's own spec of the pass; this one holds the faults the pass fixed, so that none comes back:
 *
 * - the header of a preview narrower than 600px showed its menu open, because the frame runs no script and nothing is
 *   hidden unless JavaScript is running (rule 6, decision 1);
 * - a page of fourteen or more sections had more bars than a phone's frame is high, and a section in view lost its bar
 *   (rule 7; since issue #234 one bar stands on a phone, for the section nearest the top of the frame);
 * - each time the design step was left, the page reported "ResizeObserver loop completed with undelivered notifications"
 *   (rule 7);
 * - a design the server no longer holds (404 on a save) is saved again by the same button as a new one, with every
 *   word kept (rule 6);
 * - and on the review page (Task 3.7): a version can be looked at, a change makes a new version, and the dialog of the
 *   approve step takes the focus and gives it back.
 */

/** Reads in the page the errors the browser itself reports, as error events of the window: a "ResizeObserver loop" is one, and it is no console line. */
async function hearErrors(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const errors: string[] = [];
    (window as unknown as { __errors: string[] }).__errors = errors;
    window.addEventListener('error', (event) => errors.push(event.message));
  });
}
const errorsOf = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __errors: string[] }).__errors);

test('in a preview narrower than 600px the header\'s menu is shut until its button opens it, as on a site with the script, and the frame runs no script', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('radio', { name: 'Phone' }).check();
  const frame = page.frameLocator('iframe[name="preview"]');
  const toggle = frame.locator('[data-nav-toggle]');
  const panel = frame.locator('[data-nav-panel]');
  const nav = frame.locator('[data-nav]');
  // The frame keeps no script element: what the client site's script does at its start is done by the page.
  await expect(frame.locator('script')).toHaveCount(0);
  await expect(frame.locator('html')).toHaveClass(/(^|\s)js(\s|$)/);
  await expect(toggle).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(nav).toHaveAttribute('data-scrolled', 'false');
  // The button opens the menu: the panel, the header's class and the button's state say so, as nav.js does it.
  await toggle.click();
  await expect(panel).toBeVisible();
  await expect(nav).toHaveClass(/ui-nav-open/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  // A click anywhere outside the header shuts the menu, as `nav.js` does: here on the button of the hero, which goes to
  // its section inside the frame. (The panel of an open menu stands over the top of the hero, and the bar of the header
  // over the first link of the menu.)
  // The panel of the open menu stands over the top of the frame, over that button too, so the click is sent to it
  // where it is: what the page does with a click outside the headers is the same.
  await frame.getByRole('link', { name: 'Get a quote' }).first().evaluate((el) => (el as HTMLElement).click());
  await expect(panel).toBeHidden();
  await expect(frame.locator('html')).toHaveAttribute('data-theme', 'sunlit');
  await toggle.click();
  await expect(panel).toBeVisible();
  // Escape shuts the menu and gives the focus back to its button.
  await toggle.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  // A header drawn again comes shut as well: after a layout change no menu of the frame stands open.
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is back at the header first.
  await bringSection(page, 'header');
  await page.getByRole('group', { name: 'Header section' }).getByRole('button', { name: 'Next layout' }).click();
  await expect(frame.locator('[data-nav]')).not.toHaveClass(/ui-nav-open/);
  await expect(frame.locator('[data-nav] details[open]')).toHaveCount(0);
});

// The bars of the sections (issue #234). With a pointer that can hover, each section has a bar that floats over the top corner of its section, inside the frame: it is out of the flow, so it moves nothing and needs no room. On a phone there is ONE bar, above the frame and never over its content, for the section nearest the top of the frame: so a page of fourteen sections (issue #226, rule 7) or of twenty has no bar over another and none over text.
test('with fourteen sections, a floating bar stands over the top corner of its section inside the frame, and on a phone one bar stands for the section nearest the top, over no content', async ({ page }, testInfo) => {
  await openBuilder(page);
  for (const name of ['Trust', 'Offers', 'About', 'How it works', 'Features', 'Gallery', 'Pricing', 'Reviews', 'Call to action']) {
    await page.getByRole('button', { name: 'Add a section' }).click();
    await page.getByRole('option', { name, exact: true }).first().click();
  }
  const bars = page.locator('.b-preview [data-section-id]');
  if (testInfo.project.name === 'e2e-phone') {
    // The page brings the section it added to the top of the frame (Task 3.3), a frame or two later: its bar stands then, and the frame is the test's to scroll.
    await expect(bars).toHaveAttribute('data-section-id', 'cta');
    let looked = 0;
    for (let to = 0; to <= 9000; to += 300) {
      const nearest = await page.evaluate((top) => {
        const inner = document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!.contentWindow!;
        // At once: the frame scrolls smoothly, and a place is read where it is asked to be.
        inner.scrollTo({ top, behavior: 'instant' });
        let best = '';
        let distance = Infinity;
        const all = [...inner.document.querySelectorAll<HTMLElement>('[data-section]')].map((section) => {
          const rect = section.getBoundingClientRect();
          return { id: section.id, top: rect.top, height: rect.height };
        });
        for (const [at, section] of all.entries()) {
          // A site's header sticks to the top of the frame, and is always as near as can be: once the frame is scrolled past half of it, it is passed over.
          if (at === 0 && all[1]!.top < section.height / 2) continue;
          const far = Math.abs(section.top);
          if (far < distance) {
            distance = far;
            best = section.id;
          }
        }
        return best;
      }, to);
      // The one bar is the bar of the section nearest the top of the frame, wherever the preview is scrolled to.
      await expect(bars).toHaveAttribute('data-section-id', nearest);
      await expect(bars).toHaveCount(1);
      // It stands above the frame, never over the site.
      const over = await page.evaluate(() => {
        const frame = document.querySelector('iframe[name="preview"]')!.getBoundingClientRect();
        const bar = document.querySelector('.b-preview [data-section-id]')!.getBoundingClientRect();
        return bar.bottom > frame.top || bar.top < frame.top - 80;
      });
      expect(over, `scrolled to ${to}px`).toBe(false);
      looked++;
    }
    expect(looked).toBeGreaterThan(20);
    return;
  }
  await expect(bars).toHaveCount(14);
  // Every bar of a section in the frame floats over the top corner of its section, inside the frame, and out of the flow.
  // The bars of sections out of view are kept out of view. The frame is asked once more where its sections stand, as a scroll of one pixel does, and read until it is still.
  await page.frameLocator('iframe[name="preview"]').locator('body').evaluate(() => window.scrollBy(0, 1));
  const read = (): Promise<{ id: string; inside: boolean; at: number | null; position: string; placed: boolean; top: number; styleTop: string; height: number; rect: number[] }[]> =>
    page.evaluate(() => {
      const frame = document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!;
      const box = frame.getBoundingClientRect();
      const out: { id: string; inside: boolean; at: number | null; position: string; placed: boolean; top: number; styleTop: string; height: number; rect: number[] }[] = [];
      for (const section of frame.contentWindow!.document.querySelectorAll<HTMLElement>('[data-section]')) {
        // Where the section stands in the frame's own viewport, as the page's own measure reads it.
      const top = section.getBoundingClientRect().top;
        // A section out of the frame has no bar in it: its bar is kept out of view. Nor has one that begins where no bar fits whole.
        if (top < 0 || top + 62 > box.height) continue;
        const bar = document.querySelector<HTMLElement>(`.b-preview [data-section-id="${section.id}"]`)!;
        const rect = bar.getBoundingClientRect();
        out.push({
          id: section.id,
          placed: bar.style.top !== '-9999px',
          top: Math.round(top),
          styleTop: bar.style.top,
          height: Math.round(box.height),
          rect: [Math.round(rect.left - box.left), Math.round(rect.top - box.top), Math.round(rect.right - box.left), Math.round(rect.bottom - box.top)],
          inside: rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
          at: top + 62 <= box.height ? Math.round(rect.top - box.top - top) : null,
          position: getComputedStyle(bar).position,
        });
      }
      return out;
    });
  await expect
    .poll(async () => (await read()).filter((one) => !one.placed || !one.inside || one.position !== 'absolute').map((one) => `${one.id} ${JSON.stringify(one)}`))
    .toEqual([]);
  for (const one of await read()) {
    if (one.at !== null) expect(Math.abs(one.at - 8), `${one.id} over its top corner`).toBeLessThanOrEqual(1);
  }
  expect((await read()).filter((one) => one.at !== null).length).toBeGreaterThan(0);
});

test('leaving the design step reports no "ResizeObserver loop" error', async ({ page }) => {
  await hearErrors(page);
  await openBuilder(page);
  // The preview of the design step is taken out of the page, with the observers that watched it.
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByRole('heading', { name: 'Your wording' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await errorsOf(page)).toEqual([]);
});

test('on the review page a version can be looked at, the dialog of the approve step gives the focus back, and a change makes a new version', async ({ page }) => {
  const { installApiMock, seedDesign, lastApiState } = await double;
  await installApiMock(page);
  const token = seedDesign({ version: 3 });
  // Version 1 was made on another theme, so the demo can be told from the current version.
  const first = lastApiState().designs[0]!.saves[0]!;
  first.design = { ...(first.design as object), theme: 'bold' };
  await page.goto(`/d/${token}`);
  const html = page.frameLocator('iframe[name="preview"]').locator('html');
  await expect(html).toHaveAttribute('data-theme', 'sunlit');
  await page.getByRole('radio', { name: 'Version 1', exact: true }).check();
  await expect(html).toHaveAttribute('data-theme', 'bold');
  await expect(page.getByRole('radio', { name: 'Version 3 (current)' })).not.toBeChecked();
  await page.getByRole('radio', { name: 'Version 3 (current)' }).check();
  await expect(html).toHaveAttribute('data-theme', 'sunlit');
  // The dialog takes the focus when it opens, and gives it back when it closes.
  const approve = page.getByRole('button', { name: 'I approve version 3' });
  await approve.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('The prices, hours and details are correct.')).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(approve).toBeFocused();
  // "Change the design" opens the builder's steps on the current version, and saving makes the next one.
  await page.getByRole('button', { name: 'Change the design' }).click();
  await expect(page.getByRole('heading', { name: 'Design', exact: true })).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'sunlit');
  await page.getByRole('button', { name: 'Theme: Sunlit' }).click();
  await page.getByRole('option', { name: 'Bold' }).click();
  await expect(html).toHaveAttribute('data-theme', 'bold');
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByRole('heading', { name: 'Your wording' })).toBeVisible();
  // The steps of the builder pass through the photos (issue #234), and the last one offers the save.
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await expect(page.getByRole('heading', { name: 'Your photos' })).toBeVisible();
  await page.getByRole('button', { name: 'Next: save your changes' }).click();
  await page.getByRole('button', { name: 'Save as a new version' }).click();
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  expect(lastApiState().designs[0]!.currentVersion).toBe(4);
  await expect(html).toHaveAttribute('data-theme', 'bold');
  await expect(page.getByRole('radio', { name: 'Version 4 (current)' })).toBeChecked();
});

// The server removes an unsent draft after its days (Task 4.2), and the browser's own copy was kept as long. The next
// save answers 404: the page forgets the token, keeps every word, and the same button saves the design as a new one.
test('a design the server no longer holds: the same button saves it again as a new one, and every word is still there', async ({ page }) => {
  const { lastApiState } = await double;
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  const link = page.getByLabel('Your private link');
  await expect(link).toHaveValue(/\/d\/[\w-]+$/);
  const first = await link.inputValue();
  expect(lastApiState().designs).toHaveLength(1);
  // The server loses the design, as the nightly cleanup would after its days.
  lastApiState().designs.splice(0);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByRole('alert')).toHaveText('This design is no longer on our server, so press the same button to save it again as a new one: nothing you typed is lost.');
  expect(lastApiState().designs).toHaveLength(0);
  // The same button saves it again: as a design never saved, behind the bot check, under a new link.
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(link).toHaveValue(/\/d\/[\w-]+$/);
  await expect(link).not.toHaveValue(first);
  expect(lastApiState().designs).toHaveLength(1);
  expect(lastApiState().designs[0]!.turnstileToken).toBe('XXXX.DUMMY.TOKEN.XXXX');
  // Every word the visitor typed is still there. The bar goes back: on a phone one step at a time, on a desk to any earlier step.
  const wording = page.getByRole('button', { name: 'Back to your wording', exact: true });
  if ((await wording.count()) === 0) await page.getByRole('button', { name: 'Back to your photos', exact: true }).click();
  await wording.click();
  await expect(page.getByLabel('Business name')).toHaveValue('Northside Café');
  await expect(page.getByRole('group', { name: 'FAQ', exact: true }).getByLabel('Question').first()).toHaveValue('Do you deliver?');
});
