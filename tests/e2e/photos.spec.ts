import { expect, test, type Page } from '@playwright/test';
import { openBuilder, previewHtml } from '../helpers/builder';

/** A 640 by 480 PNG, made in the page so no binary file lives in the repository. */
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

// The two reads of the preview wait until they hold what the visitor added. The frame is brought up to date in an
// effect of its own, which runs after a paint (Task 3.2), so a read made at once after the change can come before it:
// the plan gave them as one read each (PR #208, correction 2, of Task 3.3's spec).
test('a visitor adds a photo and its description, and sees it in the preview', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  // The photo fields are the photos step (issue #234).
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByLabel('Add a photo').setInputFiles({ name: 'kitchen.png', mimeType: 'image/png', buffer: await png(page) });
  await page.getByLabel('Photo description').fill('A bright kitchen');
  await expect(page.getByLabel('Photo description')).toHaveValue('A bright kitchen');
  await expect.poll(() => previewHtml(page)).toContain('alt="A bright kitchen"');
  await expect.poll(() => previewHtml(page)).toMatch(/<img[^>]+src="blob:/);
});

test('a file that is not a photo is refused with a plain message', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  // The photo fields are the photos step (issue #234).
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await page.getByLabel('Add a photo').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('not a photo');
});
