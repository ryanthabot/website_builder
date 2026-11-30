import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { designer } from '../helpers/builder';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock, lastApiState } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/** A photograph the double was given, as its route of a photo keeps it. `MockState` names no photographs, so they are read as what that route stores. */
interface Given {
  id: string;
  kind: 'master' | 'thumb';
  mime: string;
  width: number;
  height: number;
  bytes: number;
  data: Buffer;
}
const given = (): Given[] => (lastApiState().designs[0] as unknown as { photos: Given[] }).photos;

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

test('a sample photograph goes through a save as any other: the server is given its master, byte for byte, and its thumbnail', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  // The gardener's design names one photograph of the set, and it is shown from the browser's own store.
  await page.locator('.b-pick-link[data-starter="home-services/2"]').click();
  const site = page.frameLocator('iframe[name="preview"]');
  await expect(site.locator('.s-hero-4-photo img')).toHaveAttribute('src', /^blob:/);
  // The wording and the photos: the sample has its description from the set, so nothing is missing there. The business
  // name is a fact a starting design never holds.
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await designer(page).getByLabel('Business name').fill('Green Garden');
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await expect(page.getByRole('button', { name: 'Next: review and send' })).toBeEnabled();
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByLabel('Your private link')).toHaveValue(/\/d\/[\w-]+$/);
  // The link is shown as soon as the design is on the server; the photographs are sent after it. "Saved." comes last.
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();

  const design = lastApiState().designs[0]!;
  const saved = design.saves.at(-1)!.content as { sections: { hero: { photo: { photoId: string; alt: string; sample?: unknown } } } };
  const photo = saved.sections.hero.photo;
  const manifest = JSON.parse(readFileSync('src/site/starters/samples/manifest.json', 'utf8')) as { name: string; alt: string; width: number; height: number; bytes: number; sha256: string }[];
  const sample = manifest.find((one) => one.name === 'home-services-1')!;
  // The wording the server keeps names the photograph as it names any other: by an id of the visitor's own, with its
  // description, and with no `sample`.
  expect(photo.alt).toBe(sample.alt);
  expect(photo).not.toHaveProperty('sample');
  expect(photo.photoId).toMatch(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/);

  /** The kinds the server holds for an id of a photo, in the order of the alphabet. */
  const kindsFor = (id: string): string[] => given().filter((one) => one.id === id).map((one) => one.kind).sort();
  expect(kindsFor(photo.photoId)).toEqual(['master', 'thumb']);
  // Known-bad for the reading: an id nobody kept is held as no photograph.
  expect(kindsFor('never-kept')).toEqual([]);

  // The master is the file of the set as it is: its size, and its bytes by the SHA-256 the manifest records.
  const master = given().find((one) => one.id === photo.photoId && one.kind === 'master')!;
  expect([master.mime, master.width, master.height, master.bytes]).toEqual(['image/webp', sample.width, sample.height, sample.bytes]);
  expect(createHash('sha256').update(master.data).digest('hex')).toBe(sample.sha256);
});
