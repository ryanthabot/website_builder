import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/**
 * Issue #350. The sample photographs of the starting designs are kept in the repository and loaded by the builder only
 * when a design that uses them is chosen: the first screen, with its twenty cards, asks for none of them. The cards
 * show pictures of the designs (`src/builder/starters/pictures/`), which are not the set.
 */

/** What the dev server is asked for of the sample set: a photograph of it, or its manifest. */
const OF_THE_SET = /\/starters\/samples\/(?:[a-z-]+-\d+\.webp|manifest\.json)/;

/** Opens the start screen, walks it to its end so that every card picture is asked for, and waits until the page is quiet. */
async function openStart(page: import('@playwright/test').Page): Promise<void> {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await expect(page.locator('.b-pick-card')).toHaveCount(20);
  await page.evaluate(async () => {
    for (let top = 0; top < document.documentElement.scrollHeight; top += 400) {
      window.scrollTo(0, top);
      await new Promise((done) => setTimeout(done, 20));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState('networkidle');
}

test('the first screen loads nothing of the sample set, and choosing a design loads its own photographs alone', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    // A script of the set's address is the one-line module that holds it (the `?url` import), not the photograph.
    if (OF_THE_SET.test(request.url()) && request.resourceType() !== 'script') asked.push(new URL(request.url()).pathname);
  });
  await openStart(page);
  // Twenty cards are drawn, each with its picture, and nothing of the set was asked for.
  expect(await page.locator('.b-pick-card img').evaluateAll((all) => all.every((one) => (one as HTMLImageElement).complete && (one as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(asked).toEqual([]);
  // The gardener's design names one photograph: choosing it loads that one, and the preview shows it from the browser's own store.
  await page.locator('.b-pick-link[data-starter="home-services/2"]').click();
  // The hero's photo is a picture of two shapes; its image carries the address and the description.
  const photo = page.frameLocator('iframe[name="preview"]').locator('.s-hero-4-photo img');
  await expect(photo).toHaveAttribute('src', /^blob:/);
  await expect(photo).toHaveAttribute('alt', 'A gardener in green overalls wheeling a barrow across a lawn');
  await page.waitForLoadState('networkidle');
  // Only that photograph: the manifest too is loaded then, as the address of nothing else is.
  expect(asked.filter((path) => !path.endsWith('manifest.json'))).toEqual(['/src/site/starters/samples/home-services-1.webp']);
});
