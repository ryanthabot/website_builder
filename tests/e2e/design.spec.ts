import { expect, test, type Page } from '@playwright/test';
import { bringSection, openBuilder, previewHtml } from '../helpers/builder';

const htmlOf = (page: Page) => page.frameLocator('iframe[name="preview"]').locator('html');
const actionText = (page: Page) => htmlOf(page).evaluate((el) => el.style.getPropertyValue('--action-text'));

// The preview is brought up to date after a change in an effect of its own, which runs after a paint (Task 3.2). A read
// of the preview made at once after an action can so come before the change. Read at once, it was too early in 17 of 20
// rounds for a layout and in 20 of 20 for a section added (issue #195). So every read of the preview that follows an
// action waits until it holds what the action changed.

/**
 * Lends the page's catalog `cta-1`, so that a section of a repeatable type can be added. No layout of such a type
 * exists until Task 2.2, which is built at the same time (issue #195, rule 3). The page has a catalog of its own, in the
 * browser: the one the test process loads is another. So the loan is made in the page, from the page's own modules, and
 * only when the page's catalog has none. When Task 2.2 is in, this lends nothing.
 */
async function lendCta(page: Page) {
  await page.evaluate(async () => {
    const catalog = '/src/site/contract/catalog.ts';
    const parts = '/src/site/parts/index.tsx';
    const { LAYOUTS } = (await import(catalog)) as { LAYOUTS: Map<string, unknown> };
    if (LAYOUTS.has('cta-1')) return;
    const { Section } = (await import(parts)) as { Section: (props: Record<string, unknown>, ...children: unknown[]) => unknown };
    const meta = { type: 'cta', layout: 1, name: 'Lent for a test', description: 'A layout the catalog is lent, so that a section can be added.', band: 'tint', behaviours: [], slots: [], density: 'many' };
    LAYOUTS.set('cta-1', { default: (props: { section: unknown }) => Section({ section: props.section, meta }, 'Lent for a test'), meta, css: '' });
  });
}

test('the arrows cycle a section’s layouts and say which is showing', async ({ page }) => {
  await openBuilder(page);
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the FAQ first, as a visitor scrolls it there.
  await bringSection(page, 'faq');
  const faq = page.getByRole('group', { name: 'FAQ section' });
  await expect(faq.getByRole('status')).toHaveText(/Layout 1 of \d+/);
  await faq.getByRole('button', { name: 'Next layout' }).click();
  await expect(faq.getByRole('status')).toHaveText(/Layout 2 of \d+/);
  await expect.poll(() => previewHtml(page)).toContain('class="s-faq-2 ');
  await faq.getByRole('button', { name: 'Previous layout' }).click();
  await expect.poll(() => previewHtml(page)).toContain('class="s-faq-1 ');
});

test('the theme menu changes the whole site at once, by mouse and by keyboard', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Theme: Sunlit' }).click();
  await page.getByRole('option', { name: 'Bold' }).click();
  await expect(page.getByRole('button', { name: 'Theme: Bold' })).toBeVisible();
  await expect(htmlOf(page)).toHaveAttribute('data-theme', 'bold');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(htmlOf(page)).toHaveAttribute('data-theme', /^((?!bold).)*$/);
});

test('a preset and a custom colour both reach the page', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Colours' }).click();
  const before = await actionText(page);
  await page.getByRole('button', { name: 'Ocean' }).click();
  await expect.poll(() => actionText(page)).not.toBe(before);
  const preset = await actionText(page);
  await page.getByLabel('Brand colour').fill('#c02663');
  await expect.poll(() => actionText(page)).not.toBe(preset);
  await expect(page.getByText(/Text contrast/)).toContainText('Passes');
});

// The plan's line asked for the frame's computed width, 390px and then 768px (issue #195, CI run 46084855943). On the
// phone project that cannot hold: the page itself is 393px wide, and the frame takes the page's side padding, 353px,
// whatever it is set to. A frame of 390px there would make the page scroll sideways. So the test reads the width the
// frame is SET to, its inline style, which is the same on every project and changes with the choice; and on the desk,
// where the page is wide enough, the computed width too.
test('the preview narrows to a tablet and a phone', async ({ page }, testInfo) => {
  await openBuilder(page);
  const frame = page.locator('iframe[name="preview"]');
  const setTo = (width: string) => expect(frame).toHaveAttribute('style', new RegExp(`(^|[^-])width:\\s*${width}`));
  await setTo('100%');
  await page.getByRole('radio', { name: 'Phone' }).check();
  await setTo('390px');
  await page.getByRole('radio', { name: 'Tablet' }).check();
  await setTo('768px');
  if (testInfo.project.name !== 'e2e') return;
  await page.getByRole('radio', { name: 'Phone' }).check();
  await expect(frame).toHaveCSS('width', '390px');
  await page.getByRole('radio', { name: 'Tablet' }).check();
  await expect(frame).toHaveCSS('width', '768px');
});

test('sections can be added, moved and removed, within the rules', async ({ page }) => {
  await openBuilder(page);
  await lendCta(page);
  await page.getByRole('button', { name: 'Add a section' }).click();
  await page.getByRole('option', { name: 'Call to action' }).click();
  await expect.poll(() => previewHtml(page)).toContain('id="cta"');
  // Moved up, the section is no longer the nearest to the top of the frame on a phone (issue #234).
  await bringSection(page, 'cta');
  const cta = page.getByRole('group', { name: 'Call to action section' });
  await cta.getByRole('button', { name: 'Move up' }).click();
  await expect.poll(() => previewHtml(page)).toMatch(/id="cta"[\s\S]*id="faq"/);
  // Moved up over the questions of the FAQ, it is all the further from the top of the frame on a phone (issue #235).
  await bringSection(page, 'cta');
  await cta.getByRole('button', { name: 'Remove section' }).click();
  await expect.poll(() => previewHtml(page)).not.toContain('id="cta"');
  await expect(page.getByRole('group', { name: 'Header section' }).getByRole('button', { name: 'Remove section' })).toHaveCount(0);
});
