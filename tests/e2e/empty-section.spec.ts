import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBuilder, previewHtml } from '../helpers/builder';

/**
 * Issue #328, in the builder itself. A visitor can empty a section with the form: a call to action loses its button
 * when nowhere is chosen for it to go and its words are cleared (ButtonEditor takes such a button away, where the
 * rules require it or not), and every other line of it can be cleared too. On `main` the preview then stopped being
 * brought up to date, and a frame that first drew such a section, as a draft's private link does, stayed blank:
 * `renderSection` gave the layout a wording it could not read.
 *
 * The reading is taken at 1280 and at 390, under two themes. The pictures are written under `artifacts/` before
 * anything is held, so a run on the code before the cure leaves what a visitor saw. On the wording step there is no
 * control of the theme: the four pictures of a run before the cure all show the theme the design started with.
 */

const SHOTS = join('artifacts', 'empty-wording', 'shots');
const frame = (page: Page) => page.frameLocator('iframe[name="preview"]');

/**
 * Empties the call-to-action section as a visitor can: its heading and its sentence are cleared, and its button is
 * taken away. `theme` is chosen on the design step first, where the control of the theme is.
 */
async function emptyCallToAction(page: Page, theme?: string): Promise<void> {
  await openBuilder(page);
  if (theme) {
    await page.getByRole('button', { name: /^Theme: / }).click();
    await page.getByRole('option', { name: theme }).click();
  }
  await page.getByRole('button', { name: 'Add a section' }).click();
  await page.getByRole('option', { name: 'Call to action' }).click();
  await expect.poll(() => previewHtml(page)).toContain('id="cta"');
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const cta = page.getByRole('group', { name: 'Call to action', exact: true });
  await cta.getByLabel('Heading', { exact: true }).fill('');
  await cta.getByLabel('Sentence under the heading', { exact: true }).fill('');
  await cta.getByLabel('Button: where it goes', { exact: true }).selectOption('');
  await cta.getByLabel('Button: words on it', { exact: true }).fill('');
}

/** Brings the preview, and then a section of it below the header that sticks to the frame's top, into view, as a visitor scrolls to it. Where there is no such section, as in a frame that stayed blank, nothing is done. */
async function bring(page: Page, id: string): Promise<void> {
  await page.locator('iframe[name="preview"]').scrollIntoViewIfNeeded().catch(() => undefined);
  await frame(page)
    .locator(`#${id}`)
    .evaluate((element) => {
      const view = element.ownerDocument.defaultView!;
      const header = element.ownerDocument.querySelector('header');
      const stuck = header && getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0;
      view.scrollTo({ top: element.getBoundingClientRect().top + view.scrollY - stuck - 12, behavior: 'instant' });
    }, undefined, { timeout: 1_000 })
    .catch(() => undefined);
}

/** The contrast of the block's words on its band, worked out as WCAG does from the colours the browser computed. */
function contrastOf(page: Page, id: string): Promise<number> {
  return frame(page).locator(`#${id}`).evaluate((block) => {
    const luminance = (color: string): number => {
      // A colour with fewer than three numbers reads as black, and never as a fault of this reading.
      const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((channel) => Number(channel) / 255).map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const words = luminance(getComputedStyle(block.querySelector('.ui-empty-section-note')!).color);
    const ground = luminance(getComputedStyle(block).backgroundColor);
    return (Math.max(words, ground) + 0.05) / (Math.min(words, ground) + 0.05);
  });
}

const WIDTHS: [number, number][] = [[1280, 900], [390, 844]];
/** A theme as the control names it, and as the root of the preview says it. */
const THEMES: [string, string][] = [['Sunlit', 'sunlit'], ['Bold', 'bold']];

test('a call-to-action section emptied in the builder is a quiet, marked block at 1280 and 390, under two themes', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  for (const [name, id] of THEMES) {
    await emptyCallToAction(page, name === 'Sunlit' ? undefined : name);
    for (const [width, height] of WIDTHS) {
      await page.setViewportSize({ width, height });
      await bring(page, 'cta');
      await page.screenshot({ path: join(SHOTS, `cta-${name}-${width}.png`) });
      // The words are quiet, and still read: 4.5:1 on the band, as every text of the page is held to.
      await expect(frame(page).locator('#cta .ui-empty-section-note')).toBeInViewport();
      expect(await contrastOf(page, 'cta'), `${name} at ${width}`).toBeGreaterThanOrEqual(4.5);
    }
    // The quiet block: a root with the section's id and its band, marked, and the builder's words naming what to add.
    const block = frame(page).locator('#cta');
    await expect(block).toHaveAttribute('data-empty-section', '');
    await expect(block).toContainText('Nothing here yet');
    await expect(frame(page).locator('html')).toHaveAttribute('data-theme', id);
    await expect(frame(page).locator('h1').first()).toBeVisible();
  }
});

test('the button of a call to action taken away alone blanks nothing: the heading stays, and the button is left out', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Add a section' }).click();
  await page.getByRole('option', { name: 'Call to action' }).click();
  await expect.poll(() => previewHtml(page)).toContain('id="cta"');
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const cta = page.getByRole('group', { name: 'Call to action', exact: true });
  await cta.getByLabel('Button: where it goes', { exact: true }).selectOption('');
  await cta.getByLabel('Button: words on it', { exact: true }).fill('');
  const section = frame(page).locator('#cta');
  await expect(section).toBeVisible();
  await expect(section).toContainText('Ready when you are.');
  await expect(section.locator('a.ui-btn')).toHaveCount(0);
});

test('on a draft’s private link, a section with no wording is the same quiet block, and no blank frame', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  // A draft is stored with the wording of its sections missing, as a save allows: only a send is refused for it.
  await openBuilder(page);
  const token = await page.evaluate(async () => {
    const design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: ['header', 'hero', 'faq', 'contact', 'footer'].map((type) => ({ id: type, type, layout: 1 })) };
    const answer = await fetch('/api/designs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ design, content: { site: { businessName: 'Northside Café' }, sections: {} }, turnstileToken: 'XXXX.DUMMY.TOKEN.XXX' }) });
    const body = (await answer.json()) as { token: string };
    return body.token;
  });
  await page.goto(`/d/${token}`);
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    await bring(page, 'faq');
    await page.screenshot({ path: join(SHOTS, `link-Sunlit-${width}.png`) });
  }
  await expect(frame(page).locator('#faq')).toHaveAttribute('data-empty-section', '');
  await expect(frame(page).locator('#faq')).toContainText('Nothing here yet');
  await expect(frame(page).locator('#hero')).toBeVisible();
});

test('questions deleted one by one never blank the preview, and three is the least the form allows', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  for (const question of ['Do you deliver?', 'Are you open on Sunday?', 'Can I book ahead?']) {
    await faq.getByRole('button', { name: 'Add a question' }).click();
    await faq.getByLabel('Question').last().fill(question);
  }
  await expect(faq.getByRole('button', { name: 'Remove this one' })).toHaveCount(3);
  // At the least the rules allow, a question stays: a visitor cannot delete down to an empty list from here.
  for (const remove of await faq.getByRole('button', { name: 'Remove this one' }).all()) await expect(remove).toBeDisabled();
  await expect(frame(page).locator('#faq')).toBeVisible();
  // What a visitor can do is clear every line of the section. That is the empty section, and it is marked the same way.
  await faq.getByLabel('Heading', { exact: true }).fill('');
  for (const field of await faq.getByLabel('Question').all()) await field.fill('');
  for (const field of await faq.getByLabel('Answer').all()) await field.fill('');
  await page.setViewportSize({ width: 1280, height: 900 });
  await bring(page, 'faq');
  await page.screenshot({ path: join(SHOTS, 'faq-Sunlit-1280.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await bring(page, 'faq');
  await page.screenshot({ path: join(SHOTS, 'faq-Sunlit-390.png') });
  await expect(frame(page).locator('#faq')).toHaveAttribute('data-empty-section', '');
  await expect(frame(page).locator('h1').first()).toBeVisible();
});
