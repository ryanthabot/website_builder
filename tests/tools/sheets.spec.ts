import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Design = typeof import('../../src/site/spec/design');
type Section = typeof import('../../src/site/contract/section');
type Schema = typeof import('../../src/site/spec/schema');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('../sweep/sweep');

const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');
const { DEFAULT_NAV_LABELS } = await library<Section>('/src/site/contract/section.ts');
const { SECTION_RULES } = await library<Schema>('/src/site/spec/schema.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');
const { SHEET_PHONE, bareWords, sheetFaults } = await library<Sweep>('/tests/sweep/sweep.ts');

/**
 * What `bareWords` reads a sheet against (issue #265): the example links of a menu, in page order; the digits of the
 * phone the sheet shows; the words of a header's button; and the layouts whose call button stands only with a number.
 */
const WORDS = {
  links: SECTION_TYPES.flatMap((type) => DEFAULT_NAV_LABELS[type] ?? []),
  phone: SHEET_PHONE.replace(/\D/g, '').slice(-10),
  button: (SECTION_RULES.header.fields.find((rule) => rule.path === 'button') as { example?: string }).example ?? '',
  call: ['footer-7', 'footer-10'],
};
/** The example photographs of the sheets, which `node scripts/sheets-photos.mjs` puts under artifacts/. None on CI. */
const PHOTOGRAPHS = existsSync('artifacts/sheets-photos') ? readdirSync('artifacts/sheets-photos').filter((file) => file.endsWith('.jpg')).length : 0;

for (const theme of THEMES) {
  for (const type of SECTION_TYPES) {
    test(`sheet: ${theme.id} ${type}`, async ({ page }) => {
      test.skip(process.env.THEME !== undefined && process.env.THEME !== theme.id);
      test.skip(process.env.LAYOUT !== undefined && !process.env.LAYOUT.startsWith(`${type}-`));
      test.skip(![...LAYOUTS.keys()].some((key) => key.startsWith(`${type}-`)), `no layout of the type ${type} is built yet`);
      await serveGallery(page);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/__sheet/${theme.id}/${type}`);
        await drawn(page);
        mkdirSync(`artifacts/sheets/${theme.id}`, { recursive: true });
        const file = `artifacts/sheets/${theme.id}/${type}-${width}.png`;
        await page.screenshot({ path: file, fullPage: true });
        // The picture is as tall as its sheet: what a browser could not draw of a taller sheet would be lost with no word.
        const tall = await page.evaluate(() => document.documentElement.scrollHeight);
        expect(pngHeight(readFileSync(file)), `${file} is shorter than its sheet`).toBe(tall);
      }
    });
  }
}

/** The height of a PNG in pixels, read from its IHDR chunk: -1 when the bytes are no PNG. */
const pngHeight = (png: Buffer): number => (png.length > 24 && png.toString('latin1', 1, 4) === 'PNG' ? png.readUInt32BE(20) : -1);

// ---------- The tool itself (issue #265) ----------

const first = THEMES[0]!;
/** The address of the sheet of one section type under the first theme. */
const sheetOf = (type: string): string => `http://site.test/__sheet/${first.id}/${type}`;

/** What is wrong with the sheet as its page shows it: every layout whole and drawn, and nothing standing as bare words. */
const read = async (page: Page): Promise<string[]> => [...(await page.evaluate(sheetFaults)), ...(await page.evaluate(bareWords, WORDS))];

/**
 * Waits, as the tool does before it takes a picture, until the sheet shows every layout whole, after the fonts and every
 * image of each. A fault that stays fails the test and names it.
 */
const drawn = (page: Page): Promise<void> =>
  expect.poll(async () => (await read(page)).join('; '), { timeout: 30_000 }).toBe('');

/** Waits until the sheet says every layout is drawn, without reading what it shows: for a sheet known to be wrong. */
const waited = (page: Page): Promise<void> =>
  expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')].every((frame) => frame.hasAttribute('data-ready'))), { timeout: 30_000 })
    .toBe(true);

test('sheet tool: a layout taller than the old frame is whole on its sheet, after the sheet waited for its fonts and its images', async ({ page }) => {
  await serveGallery(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(sheetOf('offers'));
  await drawn(page);
  // The reading reads a layout that is taller than the 1,400px frame a sheet once gave every layout, so it can tell.
  const heights = await page.evaluate(() => [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')].map((frame) => [frame.title, frame.clientHeight] as const));
  expect(heights.find(([key]) => key === 'offers-8')?.[1]).toBeGreaterThan(1400);
});

test('sheet tool: the reading reports a layout whose frame is cut, and names the layout', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</head>', '<style>iframe[title]{height:600px !important}</style></head>'));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(sheetOf('offers'));
  await waited(page);
  const faults = await page.evaluate(sheetFaults);
  expect(faults).toEqual(expect.arrayContaining([expect.stringMatching(/^offers-8: the frame is 600px tall and the layout \d+px, so its bottom is cut off$/)]));
});

test('sheet tool: a sheet is not ready while its fonts are on their way, and is when they are drawn', async ({ page }) => {
  await serveGallery(page);
  // The fonts answer after three seconds.
  await page.route('**/fonts/**', async (route) => {
    await new Promise((done) => setTimeout(done, 3000));
    await route.fallback();
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(sheetOf('header'));
  await page.waitForLoadState('load');
  await page.waitForTimeout(300);
  // A frame that was on the screen may have asked for its fonts while the page was still being read, so what is held here is only that no sheet is ready while fonts are on their way.
  const waiting = await page.evaluate(() => [...document.querySelectorAll('iframe[title]')].filter((frame) => !frame.hasAttribute('data-ready')).length);
  expect(waiting).toBeGreaterThan(0);
  await drawn(page);
});

test('sheet tool: a header on a sheet lists the example links, with a button that is a link', async ({ page }) => {
  await serveGallery(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(sheetOf('header'));
    await drawn(page);
    const menus = await page.evaluate(() =>
      ['header-1', 'header-4', 'header-7'].map((key) => {
        const doc = document.querySelector<HTMLIFrameElement>(`iframe[title="${key}"]`)!.contentDocument!;
        return [key, [...doc.querySelectorAll('nav[aria-label="Primary"] .ui-nav a')].map((a) => (a.textContent ?? '').trim())] as const;
      }),
    );
    for (const [key, labels] of menus) {
      expect([...new Set(labels)], `${key} at ${width}px`).toEqual(WORDS.links);
    }
    const button = await page.evaluate(() => {
      const el = document.querySelector<HTMLIFrameElement>('iframe[title="header-1"]')!.contentDocument!.querySelector('.ui-btn');
      return el ? [el.tagName, el.getAttribute('href')] : null;
    });
    expect(button, `header-1 at ${width}px`).toEqual(['A', '#contact']);
  }
});

test('sheet tool: footer-7 and footer-10 have their call button, because the sheet shows a phone that is a number', async ({ page }) => {
  await serveGallery(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(sheetOf('footer'));
  await drawn(page);
  // footer-7 calls the number. footer-10 goes to the contact section when the page has one, as the example page has, and calls the number only when it has none.
  const calls = await page.evaluate(() =>
    ['footer-7', 'footer-10'].map((key) => {
      const doc = document.querySelector<HTMLIFrameElement>(`iframe[title="${key}"]`)!.contentDocument!;
      const button = doc.querySelector('.ui-btn');
      return [key, doc.querySelectorAll('a[href^="tel:"]').length, button ? `${button.tagName} ${button.getAttribute('href')}` : 'no button'] as const;
    }),
  );
  expect(calls[0]?.[1], 'footer-7').toBeGreaterThan(0);
  expect(calls.map(([key, , button]) => [key, button])).toEqual([
    ['footer-7', 'A tel:+14165550134'],
    ['footer-10', 'A #contact'],
  ]);
});

test('sheet tool: every layout that has a photo slot draws a photograph on its sheet, and the stand-in of the tool nowhere', async ({ page }) => {
  test.skip(PHOTOGRAPHS === 0, 'no photograph is under artifacts/sheets-photos: run node scripts/sheets-photos.mjs');
  // Every sheet of a section type that has a layout with a slot, one after another.
  test.setTimeout(180_000);
  await serveGallery(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  // A layout whose slot is read from a photo that the content format carries for no section of its own (footer-9, contact-7) drew nothing before the sheet gave it one: this is what caught it.
  const types = SECTION_TYPES.filter((type) => [...LAYOUTS].some(([key, mod]) => key.startsWith(`${type}-`) && mod.meta.slots.length > 0));
  expect(types).toEqual(expect.arrayContaining(['footer', 'contact']));
  const read = new Map<string, { photographs: string[]; quiet: boolean }>();
  for (const type of types) {
    await page.goto(sheetOf(type));
    await drawn(page);
    for (const [key, seen] of await page.evaluate(() =>
      [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')].map((frame) => {
        const doc = frame.contentDocument!;
        // A photograph is an <img> of its own or the <img> inside a <picture> of two shapes.
        const photographs = [...doc.querySelectorAll('.ui-photo')]
          .map((slot) => (slot.tagName === 'IMG' ? slot : slot.querySelector('img')))
          .filter((img): img is HTMLImageElement => img !== null)
          .map((img) => img.getAttribute('src') ?? '');
        return [frame.title, { photographs, quiet: doc.querySelector('.ui-photo-placeholder') !== null }] as const;
      }),
    )) {
      read.set(key, seen);
    }
  }
  expect([...read.keys()]).toEqual(expect.arrayContaining(['footer-9', 'contact-7']));
  let withSlot = 0;
  for (const [key, mod] of LAYOUTS) {
    if (mod.meta.slots.length === 0 || !read.has(key)) continue;
    withSlot += 1;
    const seen = read.get(key)!;
    expect(seen.photographs.length, `${key} has ${mod.meta.slots.length} slot(s) and draws ${seen.photographs.length} photograph(s)`).toBeGreaterThan(0);
    for (const src of seen.photographs) expect(src, key).toMatch(/^(\.\.\/)*__photo\/\d+\.jpg$/);
    expect(seen.quiet, `${key}: a slot that shows no photograph`).toBe(false);
  }
  expect(withSlot).toBeGreaterThan(20);
});
