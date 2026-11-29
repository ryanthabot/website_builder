// Makes the pictures of the starting designs, by hand, when the library or a design changes (issue #236):
//   src/builder/starters/pictures/<industry>-<n>.webp   the top of each design, 640 by 480, as the builder's own
//                                                        frame draws it (src/shared/preview/context.ts), with the
//                                                        marks of what it leaves empty (issue #235)
// Usage, from the root of the project:   node scripts/make-starter-pictures.mjs
// It changes nothing else. The start screen shows these pictures on its cards, and nothing live there: one preview
// document is about 370 KB of styles, and twenty would be about 7 MB on the first screen a visitor sees.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { URL } from 'node:url';
import { createServer } from 'vite';

const OUT = 'src/builder/starters/pictures';
/** The picture is taken at this width, which is the width of a desk, and kept at half of it. */
const TAKEN = { width: 1280, height: 960 };
const KEPT = { width: 640, height: 480 };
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
  const { builderMarks } = await server.ssrLoadModule('/src/builder/marks.ts');
  const { previewDocument } = await server.ssrLoadModule('/src/shared/preview/context.ts');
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
  // What the builder holds once a starting design is chosen: its design and its example wording.
  let html = '';
  await page.route('http://site.test/**', (route) => {
    const asked = new URL(route.request().url()).pathname.replace(/^\//, '');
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
    // The marks of what a starting design leaves empty (issue #235): every fact of one is empty, and the builder's frame shows the marks in the empty slots.
    html = previewDocument({ design: applied.design, content: applied.content, examples: applied.examples, marks: builderMarks(applied.design) });
    await page.goto('http://site.test/');
    // The frame runs no script: what the client site's script does at its start, the builder does for it.
    await page.evaluate(`(${asWithScript.toString()})(document)`);
    await page.evaluate(SETTLED);
    const taken = await page.screenshot({ type: 'png' });
    await shrink.setContent(`<body style="margin:0"><img id="kept" width="${KEPT.width}" height="${KEPT.height}" style="display:block" src="data:image/png;base64,${taken.toString('base64')}"></body>`);
    await shrink.evaluate('document.getElementById("kept").decode().then(() => true)');
    const kept = await shrink.locator('#kept').screenshot({ type: 'webp', quality: 76 });
    const file = `${starter.id.replace('/', '-')}.webp`;
    writeFileSync(join(OUT, file), kept);
    total += kept.byteLength;
    console.log(`${file}: ${kept.byteLength} bytes.`);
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
