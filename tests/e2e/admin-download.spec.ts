import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { expect, test, type Download } from '@playwright/test';
import { library } from '../helpers/vite';

// The helper and the fixture need the library, so they come through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases.
const { adminSession, createDesign, testKey } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

/** The one folder of the zip, under the slug of the seed's business name. */
const SITE = 'northside-home-services-site';
/** The files the owner needs to put a site online, and nothing to find in another folder (G.1). */
const WANTED = ['wrangler.jsonc', 'README.md', 'SETUP-GUIDE.md', 'HANDOFF.md', 'check-site.mjs', 'site.config.js', 'public/index.html', 'public/privacy/index.html', 'public/terms/index.html', 'public/cookies/index.html', 'public/accessibility/index.html', 'src/index.js', 'src/inquiry.js', 'src/emails.js'];
/** The shapes and widths of E.1 that the hero of the seed's layout asks of its photo, and the size each is written at. */
const HERO: [string, number, number, number][] = [
  ['hero-phone', 640, 640, 480],
  ['hero-phone', 750, 750, 563],
  ['hero-phone', 960, 960, 720],
  ['hero-tall', 640, 640, 800],
  ['hero-tall', 960, 960, 1200],
  ['hero-tall', 1280, 1280, 1600],
];

/** Saves what the browser downloaded, opens the zip, and takes the temporary file away. */
async function unzipped(download: Download): Promise<Record<string, Uint8Array>> {
  const dir = mkdtempSync(join(tmpdir(), 'wc-zip-'));
  const saved = join(dir, 'site.zip');
  await download.saveAs(saved);
  const files = unzipSync(new Uint8Array(readFileSync(saved)));
  rmSync(dir, { recursive: true, force: true });
  return files;
}

/** A photo with a chunk of metadata fastened to its end, as a camera's file carries its EXIF. A browser that draws the photo leaves the chunk alone. */
function withChunk(file: Uint8Array, kind: string, payload: Buffer): Buffer {
  const chunk = Buffer.alloc(8 + payload.length + (payload.length % 2));
  chunk.write(kind, 0, 'latin1');
  chunk.writeUInt32LE(payload.length, 4);
  payload.copy(chunk, 8);
  const out = Buffer.concat([Buffer.from(file), chunk]);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}

// Every call goes through `context.request`, which shares the cookies of the page: the `request` fixture is an isolated context, whose cookies never reach it.
test('the owner downloads a complete project', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^northside-home-services-website-\d{4}-\d{2}-\d{2}\.zip$/);
  const files = await unzipped(download);
  // One folder, and every entry under it: nothing leaves it.
  for (const name of Object.keys(files)) {
    expect(name.startsWith(`${SITE}/`), name).toBe(true);
    expect(name, name).not.toContain('..');
  }
  const names = Object.keys(files).map((name) => name.replace(/^northside-home-services-site\//, '')).sort();
  for (const wanted of WANTED) expect(names, wanted).toContain(wanted);
  expect(new TextDecoder().decode(files[`${SITE}/public/index.html`])).toContain('<h1');
  // The page says the download was taken, once.
  await expect.poll(async () => (await (await request.get(`/api/admin/designs/${id}`)).json()).design.downloadCount, { timeout: 15_000 }).toBe(1);
});

test('a version that is not the approved one says so', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.getByText(/not the version the client approved/)).toBeVisible();
});

test('a statistics tool is off unless the owner chooses one, and then it is in the download with the banner', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.getByLabel('Statistics')).toHaveValue('none');
  await page.getByLabel('Statistics').selectOption('cloudflare');
  await page.getByLabel('Site ID').fill('abc123');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const files = await unzipped(download);
  const home = new TextDecoder().decode(files[`${SITE}/public/index.html`]);
  expect(home).toContain('data-consent-tool="cloudflare"');
  expect(home).toContain('data-consent');
});

test('a Site ID of another shape is refused, and nothing is downloaded', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByLabel('Statistics').selectOption('plausible');
  await page.getByLabel('Site ID').fill('abc"><script>alert(1)</script>');
  let took = 0;
  page.on('download', () => {
    took += 1;
  });
  await page.getByRole('button', { name: 'Download version 1' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Site ID' })).toBeVisible();
  expect(took).toBe(0);
  expect((await (await request.get(`/api/admin/designs/${id}`)).json()).design.downloadCount).toBe(0);
});

test('a Site ID that is a domain, as Plausible gives, goes into the site', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByLabel('Statistics').selectOption('plausible');
  // The review of PR #252: the rule refused the dot, so the one tool whose ID is a domain could not be used.
  await page.getByLabel('Site ID').fill('northside-cafe.example.com');
  await expect(page.getByRole('alert')).toHaveCount(0);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const home = new TextDecoder().decode((await unzipped(download))[`${SITE}/public/index.html`]);
  expect(home).toContain('data-consent-tool="plausible"');
  expect(home).toContain('data-domain="northside-cafe.example.com"');
});

test('a photo is written as WebP, and nothing its master carried with it is in the download', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  // A photo's id is one design's alone (J.1), and the two browser projects share one database: the id is drawn by chance.
  const photoId = `meta-${randomBytes(6).toString('hex')}`;
  const mark = `THE-CLIENTS-OWN-METADATA-${photoId}`;
  const master = withChunk(readFileSync(join(process.cwd(), 'public', 'placeholders', 'placeholder-hero-tall-1280.webp')), 'EXIF', Buffer.from(mark));
  const saved = await request.put(`/api/designs/${token}/photos/${photoId}?kind=master&width=1280&height=1600`, { data: master, headers: { 'content-type': 'image/webp', ...testKey() } });
  expect(saved.status(), await saved.text()).toBe(201);
  // The wording names the photo in the hero, where the client dragged what stays in frame to the left.
  const state = await (await request.get(`/api/designs/${token}`)).json();
  const hero = state.current.content.sections.hero;
  const content = { ...state.current.content, sections: { ...state.current.content.sections, hero: { ...hero, photo: { photoId, alt: 'The counter', focus: { x: 0, y: 50 } } } } };
  const kept = await request.put(`/api/designs/${token}`, { data: { design: state.current.design, content, note: 'A photo of the counter.' }, headers: testKey() });
  expect(kept.status(), await kept.text()).toBe(200);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  // The design was never sent, so the save kept its version 1 in place (J.1): the photo is in version 1.
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const files = await unzipped(download);
  const cut = Object.entries(files).filter(([name]) => name.includes(`/public/images/${photoId}-`));
  expect(cut.map(([name]) => name.slice(name.indexOf(`${photoId}-`))).sort()).toEqual(HERO.map(([shape, width]) => `${photoId}-${shape}-${width}.webp`).sort());
  for (const [name, bytes] of cut) {
    // A WebP of its own, written by the canvas: RIFF at the start, WEBP at the eighth byte.
    expect(Buffer.from(bytes.subarray(0, 4)).toString('latin1'), name).toBe('RIFF');
    expect(Buffer.from(bytes.subarray(8, 12)).toString('latin1'), name).toBe('WEBP');
    expect(Buffer.from(bytes).includes(mark), name).toBe(false);
  }
  // And nowhere else in the download: not in a page, not in a guide.
  for (const [name, bytes] of Object.entries(files)) expect(Buffer.from(bytes).includes(mark), name).toBe(false);
  // Each file is the crop it is named for: the shape of E.1, at its width. (The entries come in the order of their names.)
  const byName = (one: { name: string }, other: { name: string }) => one.name.localeCompare(other.name);
  const sizes = await page.evaluate(async (list: { name: string; data: string }[]) => {
    const size = (data: string) =>
      new Promise<{ width: number; height: number } | null>((resolve) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => resolve(null);
        image.src = `data:image/webp;base64,${data}`;
      });
    return Promise.all(list.map(async (one) => ({ name: one.name, ...(await size(one.data)) })));
  }, cut.map(([name, bytes]) => ({ name: name.slice(name.indexOf(`${photoId}-`)), data: Buffer.from(bytes).toString('base64') })));
  expect(sizes.sort(byName)).toEqual(
    HERO.map(([shape, width, wide, high]) => ({ name: `${photoId}-${shape}-${width}.webp`, width: wide, height: high })).sort(byName),
  );
});
