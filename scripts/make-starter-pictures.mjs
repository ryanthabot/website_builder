// Makes the pictures of the starting designs, by hand, when the library, the sample set or a design changes (issue #236, #350):
//   src/builder/starters/pictures/<industry>-<n>.webp   the top of each design, 640 by 550, as a visitor of the finished
//                                                        site sees it (`cardDocument`, src/builder/starters/card.ts): with
//                                                        the design's sample photographs and with no mark of the builder
// Usage, from the root of the project:   node scripts/make-starter-pictures.mjs
// It changes nothing else. The start screen shows these pictures on its cards, and nothing live there: one preview
// document is about 370 KB of styles, and twenty would be about 7 MB on the first screen a visitor sees.
// A photograph of the sample set is read from the file in the repository, as the builder's frame reads it from the
// visitor's photo store once the design is chosen. A picture is kept at the quality that makes it at most 40 KB, so
// that twenty of them stay no burden on a phone (tests/unit/starter-picker.test.tsx).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { URL } from 'node:url';
import { createServer } from 'vite';

const OUT = 'src/builder/starters/pictures';
/** The picture is taken at this width, which is the width of a desk, and kept at half of it. It is taken taller than it is wide in part, so that a card shows the whole hero under the header. */
const TAKEN = { width: 1280, height: 1100 };
const KEPT = { width: 640, height: 550 };
/** The most one picture is kept at. */
const MOST = 40 * 1024;
const MIME = { webp: 'image/webp', woff2: 'font/woff2', svg: 'image/svg+xml', json: 'application/json' };

// The library is read through Vite, as a test in Playwright reads it (tests/helpers/vite.ts): its modules are built
// with import.meta.glob, which Node alone cannot load.
const cache = mkdtempSync(join(tmpdir(), 'website-creator-pictures-'));
const server = await createServer({
  root: process.cwd(),
  configFile: false,
  logLevel: 'error',
  cacheDir: cache,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
});

try {
  const { STARTERS } = await server.ssrLoadModule('/src/site/starters/index.ts');
  const { applyStarter } = await server.ssrLoadModule('/src/builder/state/actions.ts');
  const { cardDocument } = await server.ssrLoadModule('/src/builder/starters/card.ts');
  const { asWithScript } = await server.ssrLoadModule('/src/shared/preview/updates.ts');

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: TAKEN });
  /** A file of the builder's public folder, as the frame asks for it: a font, a placeholder photo. Nothing when it is not there. */
  const fromPublic = (asked) => {
    try {
      return readFileSync(join('public', asked));
    } catch {
      return null;
    }
  };
  // What the frame shows for each design: its card's document. A sample photograph is asked for by its name in the set.
  let html = '';
  const samples = new Map();
  await page.route('http://site.test/**', (route) => {
    const asked = new URL(route.request().url()).pathname.replace(/^\//, '');
    const sample = /^samples\/([a-z-]+-\d+)\.webp$/.exec(asked);
    if (sample) return route.fulfill({ status: 200, contentType: MIME.webp, body: samples.get(sample[1]) ?? '' });
    const file = asked === '' ? null : fromPublic(asked);
    if (file) return route.fulfill({ status: 200, contentType: MIME[asked.split('.').pop()] ?? 'application/octet-stream', body: file });
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
  // A page is ready when its fonts are, and when every image has been asked for, as it is for a visitor who scrolls,
  // and has been painted. It is written as text, because a page's names are not this script's.
  const SETTLED = `(async () => {
    await document.fonts.ready;
    for (let top = 0; top < document.documentElement.scrollHeight; top += 400) {
      window.scrollTo(0, top);
      await new Promise((done) => setTimeout(done, 20));
    }
    window.scrollTo(0, 0);
    await Promise.all([...document.images].map((one) => one.decode().catch(() => undefined)));
    return true;
  })()`;

  // A second page does one thing: it holds a picture at the size it is kept, to be taken again as a WebP.
  const shrink = await browser.newPage({ viewport: KEPT });

  mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const starter of STARTERS) {
    const applied = applyStarter(starter);
    for (const use of applied.samples) samples.set(use.sample, readFileSync(join('src/site/starters/samples', `${use.sample}.webp`)));
    // The card, as a visitor of the finished site sees it: no example is underlined and no slot says anything (issue #350).
    html = cardDocument(applied, starter.name, (photoId) => `samples/${applied.samples.find((use) => use.photoId === photoId)?.sample}.webp`);
    await page.goto('http://site.test/');
    // The frame runs no script: what the client site's script does at its start, the builder does for it.
    await page.evaluate(`(${asWithScript.toString()})(document)`);
    await page.evaluate(SETTLED);
    const taken = await page.screenshot({ type: 'png' });
    await shrink.setContent(`<body style="margin:0"><img id="kept" width="${KEPT.width}" height="${KEPT.height}" style="display:block" src="data:image/png;base64,${taken.toString('base64')}"></body>`);
    await shrink.evaluate('document.getElementById("kept").decode().then(() => true)');
    // The quality drops by steps until the picture is at most MOST bytes, and never under 50; the last is kept if none fits.
    let kept;
    for (const quality of [78, 72, 66, 60, 54, 50]) {
      kept = await shrink.locator('#kept').screenshot({ type: 'webp', quality });
      if (kept.byteLength <= MOST) break;
    }
    const file = `${starter.id.replace('/', '-')}.webp`;
    writeFileSync(join(OUT, file), kept);
    total += kept.byteLength;
    console.log(`${file}: ${kept.byteLength} bytes${kept.byteLength > MOST ? ', OVER 40 KB' : ''}.`);
  }
  await browser.close();
  const wanted = new Set(STARTERS.map((starter) => `${starter.id.replace('/', '-')}.webp`));
  const stale = readdirSync(OUT).filter((name) => name.endsWith('.webp') && !wanted.has(name));
  for (const name of stale) rmSync(join(OUT, name));
  console.log(`${STARTERS.length} pictures, ${(total / 1024).toFixed(0)} KB in all${stale.length ? `; ${stale.length} of a design that is no longer there taken away: ${stale.join(', ')}` : ''}.`);
} finally {
  await server.close();
  rmSync(cache, { recursive: true, force: true });
}
