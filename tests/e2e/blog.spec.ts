import { expect, test } from '@playwright/test';

test('the blog lists the posts, and a post can be read', async ({ page }) => {
  await page.goto('/blog/');
  await expect(page.getByRole('heading', { name: 'From the blog', level: 1 })).toBeVisible();
  const first = page.getByRole('main').getByRole('link', { name: /What to have ready/ }).first();
  await first.click();
  await expect(page).toHaveURL(/\/blog\/[\w-]+\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Start designing' })).toBeVisible();
  // A browser that shows an XML document makes no <xml> element to read, so the feed is read as the text the server sends.
  const feed = await (await page.request.get('/feed.xml')).text();
  expect(feed).toContain('<rss');
});
