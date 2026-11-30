// Pictures of the starting design auto/1 (issue #367), by hand, for the designer's rounds. Ignored: never committed.
//   artifacts/auto-1/<round>/final-1280.png                 the whole page, the facts dressed, 1280 wide
//   artifacts/auto-1/<round>/final-390.png                  the whole page, the facts dressed, 390 wide
//   artifacts/auto-1/<round>/final-390-first-screen.png     the phone's first screen, 390 by 844
//   artifacts/auto-1/<round>/final-card.png                 the card: the top 550px of the design at 640 wide
//   artifacts/auto-1/<round>/shipped-*.png                  the design as it holds, its facts empty
//   artifacts/auto-1/<round>/final-<width>-<n>-<section>.png   each section on its own
//   artifacts/auto-1/<round>/measure.json                   what was measured
// Usage, from the root of the project:   node artifacts/auto-1/pictures.mjs <round> [final]
// With "final", the four final pictures are copied to the owner's folder at the end.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const ROUND = process.argv[2] ?? 'r1';
const TO_FINAL = process.argv[3] === 'final';
const OUT = join('artifacts', 'auto-1', ROUND);
const FINAL = 'C:/Users/ourde/AppData/Local/Temp/opencode/redesign/auto-1';
mkdirSync(OUT, { recursive: true });

const MIME = { webp: 'image/webp', woff2: 'font/woff2', svg: 'image/svg+xml', json: 'application/json' };

// The library is read through Vite, as a test in Playwright reads it (tests/helpers/vite.ts).
const cache = mkdtempSync(join(tmpdir(), 'auto-1-pictures-'));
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
  const { previewDocument } = await server.ssrLoadModule('/src/shared/preview/context.ts');
  const { asWithScript } = await server.ssrLoadModule('/src/shared/preview/updates.ts');
  const { cardDocument } = await server.ssrLoadModule('/src/builder/starters/card.ts');

  const starter = STARTERS.find((one) => one.id === 'auto/1');
  const applied = applyStarter(starter);
  // A theme given on the command line stands in for the design's own, to compare two:   node artifacts/auto-1/pictures.mjs r1 <theme>
  const THEME = process.argv[3] && process.argv[3] !== 'final' ? process.argv[3] : undefined;
  if (THEME) applied.design = { ...applied.design, theme: THEME };
  const sampleOf = new Map(applied.samples.map((use) => [use.photoId, use.sample]));
  const read = (sample) => readFileSync(join('src/site/starters/samples', `${sample}.webp`));

  // ---------- the facts of the business, dressed for the final pictures alone ----------
  const PRICES = [
    { kind: 'fixed', amount: '$119.95' },
    { kind: 'from', amount: '$74.95' },
    { kind: 'from', amount: '$229' },
    { kind: 'from', amount: '$419' },
    { kind: 'fixed', amount: '$69.95' },
    { kind: 'fixed', amount: '$150' },
    { kind: 'from', amount: '$189' },
    { kind: 'fixed', amount: '$139.95' },
    { kind: 'from', amount: '$129' },
  ];
  const NAMES = ['The look', 'Oil and filter change', 'Brake pads, one axle', 'Brakes: pads and rotors', 'Tire changeover', 'Safety inspection', 'Battery, installed', 'Wheel alignment', 'Fluid service'];
  const PEOPLE = [
    ['Walt Kowal', 'Owner. Licensed 310S'],
    ['Marta Kowal', 'Owner. Licensed 310S'],
    ['Devin Clarke', 'Apprentice, third year'],
  ];
  const QUESTIONS = [
    ['Will you call me before doing any work?', 'Always. You get the cause, the price and the time it takes, and nothing is ordered or taken apart until you say go.'],
    ['Do you work on my make?', 'Every make: gas, diesel or hybrid. The oldest car on the hoist last month was a 1999. The newest was three weeks old.'],
    ['How long will my car be off the road?', 'Most jobs are done in a day. We tell you on the phone, and if it runs past four we call you before you call us.'],
    ['What if the repair costs more than the estimate?', 'It does not happen without a second call. You can stop there and pay only for the look.'],
    ['Do I get the old parts?', 'Yes. They are on the counter with the bill, unless a part goes back to the maker on a warranty claim.'],
  ];
  const dressed = structuredClone(applied.content);
  dressed.site = {
    ...dressed.site,
    businessName: 'Kowal & Daughter',
    tagline: 'The old part on the counter. The bill as promised.',
    phone: '(905) 555-0148',
    email: 'shop@kowalanddaughter.example',
    address: { line1: '214 Athol Street East', city: 'Oshawa', region: 'ON', postalCode: 'L1H 1J4' },
    hours: [
      { days: 'Monday to Friday', time: '7:30 to 17:30' },
      { days: 'Saturday', time: '8:00 to 13:00' },
      { days: 'Sunday', time: 'Closed' },
    ],
  };
    const offers = dressed.sections.offers;
  offers.items.forEach((item, at) => {
    item.name = NAMES[at];
    item.price = PRICES[at];
  });
  const about = dressed.sections.about;
  about.pullQuote.attribution = 'Dianne R., Oshawa';
  about.team.forEach((person, at) => {
    person.name = PEOPLE[at][0];
    person.role = PEOPLE[at][1];
  });
  dressed.sections.faq.items = QUESTIONS.map(([question, answer]) => ({ question, answer }));

  // As the design holds: every fact empty. The business's name is a fact a starting design never holds, and a header
  // with no name reads as a draft, so the card's own name stands in it, as the picture of a card does.
  const held = structuredClone(applied.content);
  held.site.businessName = starter.name;

  const QUIET = { photo: '', wording: { site: { businessName: '' }, sections: {} }, empty: {} };
  const documentOf = (content) => previewDocument({ design: applied.design, content, marks: QUIET, photoUrl: (photoId) => `samples/${sampleOf.get(photoId)}.webp` });

  const browser = await chromium.launch();
  const fromPublic = (asked) => {
    try {
      return readFileSync(join('public', asked));
    } catch {
      return null;
    }
  };
  /** A page that answers the documents of `html` as the frame of the builder does, with the sample photographs of the set. */
  const open = async (viewport) => {
    const page = await browser.newPage({ viewport });
    let html = '';
    await page.route('http://site.test/**', (route) => {
      const asked = new URL(route.request().url()).pathname.replace(/^\//, '');
      const sample = /^samples\/([a-z-]+-\d+)\.webp$/.exec(asked);
      if (sample) return route.fulfill({ status: 200, contentType: MIME.webp, body: read(sample[1]) });
      const file = asked === '' ? null : fromPublic(asked);
      if (file) return route.fulfill({ status: 200, contentType: MIME[asked.split('.').pop()] ?? 'application/octet-stream', body: file });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
    return {
      page,
      show: async (content) => {
        html = documentOf(content);
        await page.goto('http://site.test/');
        // The frame runs no script: what the client site's script does at its start is done for it.
        await page.evaluate(`(${asWithScript.toString()})(document)`);
        // Ready when the fonts are, when every image has been asked for and painted, as for a visitor who scrolls.
        await page.evaluate(`(async () => {
          await document.fonts.ready;
          for (let top = 0; top < document.documentElement.scrollHeight; top += 400) { window.scrollTo({ top, behavior: 'instant' }); await new Promise((done) => setTimeout(done, 20)); }
          window.scrollTo({ top: 0, behavior: 'instant' });
          await Promise.all([...document.images].map((one) => one.decode().catch(() => undefined)));
          return true;
        })()`);
      },
    };
  };

  /** How far the page scrolls sideways, and what sticks out. */
  const MEASURE = `(() => {
    const width = document.documentElement.clientWidth;
    const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) { const box = el.getBoundingClientRect(); if (box.width > 0 && box.right > width + 0.5 && !clipped(el)) offenders.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]); }
    return { overflow: document.documentElement.scrollWidth - width, offenders: [...new Set(offenders)].slice(0, 5) };
  })()`;
  /** Where things stand, as a visitor at the top of the page sees them. */
  const PLACES = `(() => {
    const box = (selector) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) }; };
    return {
      height: document.documentElement.scrollHeight,
      photo: box('.s-hero-4-media img'),
      headline: box('.s-hero-4-title'),
      firstButton: box('.s-hero-4 .ui-btn'),
      header: box('header'),
      hero: box('.s-hero-4'),
    };
  })()`;

  const measure = { round: ROUND };
  for (const width of [1280, 390]) {
    for (const [kind, content] of [['final', dressed], ['shipped', held]]) {
      const { page, show } = await open({ width, height: width === 390 ? 844 : 800 });
      await show(content);
      const sideways = await page.evaluate(MEASURE);
      measure[`${kind}-${width}`] = { sideways, ...(await page.evaluate(PLACES)) };
      if (width === 390) await page.screenshot({ path: join(OUT, `${kind}-390-first-screen.png`) });
      await page.screenshot({ path: join(OUT, `${kind}-${width}.png`), fullPage: true });
      if (kind === 'final') {
        // Each section on its own.
        const sections = await page.evaluate(() => [...document.querySelectorAll('body > section, body > main > section, body > header, body > footer')].map((el) => el.id || el.tagName.toLowerCase()));
        let at = 0;
        for (const id of sections) {
          const el = page.locator(`#${id}`).first();
          if ((await el.count()) === 0) continue;
          try {
            await el.screenshot({ path: join(OUT, `final-${width}-${String(at).padStart(2, '0')}-${id}.png`) });
          } catch (failure) {
            console.log(`${id}: not taken (${failure.message.split('\\n')[0]})`);
          }
          at += 1;
        }
      }
      await page.close();
    }
  }
  // Sideways at the narrowest phone and at a tablet.
  for (const width of [320, 768]) {
    const { page, show } = await open({ width, height: 800 });
    await show(dressed);
    measure[`final-${width}`] = { sideways: await page.evaluate(MEASURE) };
    await page.close();
  }

  // ---------- the card: the top 550px of the design at 640 wide, as scripts/make-starter-pictures.mjs takes it ----------
  {
    const taken = { width: 1280, height: 1100 };
    const kept = { width: 640, height: 550 };
    const page = await browser.newPage({ viewport: taken });
    let html = '';
    await page.route('http://site.test/**', (route) => {
      const asked = new URL(route.request().url()).pathname.replace(/^\//, '');
      const sample = /^samples\/([a-z-]+-\d+)\.webp$/.exec(asked);
      if (sample) return route.fulfill({ status: 200, contentType: MIME.webp, body: read(sample[1]) });
      const file = asked === '' ? null : fromPublic(asked);
      if (file) return route.fulfill({ status: 200, contentType: MIME[asked.split('.').pop()] ?? 'application/octet-stream', body: file });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
    html = cardDocument(applied, starter.name, (photoId) => `samples/${sampleOf.get(photoId)}.webp`);
    await page.goto('http://site.test/');
    await page.evaluate(`(${asWithScript.toString()})(document)`);
    await page.evaluate(`(async () => {
      await document.fonts.ready;
      for (let top = 0; top < document.documentElement.scrollHeight; top += 400) { window.scrollTo({ top, behavior: 'instant' }); await new Promise((done) => setTimeout(done, 20)); }
      window.scrollTo({ top: 0, behavior: 'instant' });
      await Promise.all([...document.images].map((one) => one.decode().catch(() => undefined)));
      return true;
    })()`);
    const places = await page.evaluate(PLACES);
    // Taken at 1280 by 1100 and kept at 640 by 550: what stands inside the top 1100 here is inside the card.
    measure.card = { ...places, headlineInside: places.headline !== null && places.headline.top < 1100 && places.headline.bottom <= 1100, photoInside: places.photo !== null && places.photo.top < 1100, photoTop: places.photo?.top };
    const png = await page.screenshot({ type: 'png' });
    await page.close();
    const shrink = await browser.newPage({ viewport: kept });
    await shrink.setContent(`<body style="margin:0"><img id="kept" width="${kept.width}" height="${kept.height}" style="display:block" src="data:image/png;base64,${png.toString('base64')}"></body>`);
    await shrink.evaluate('document.getElementById("kept").decode().then(() => true)');
    await shrink.screenshot({ path: join(OUT, 'final-card.png') });
    await shrink.close();
  }

  await browser.close();
  writeFileSync(join(OUT, 'measure.json'), JSON.stringify(measure, null, 2));
  console.log(JSON.stringify(measure, null, 2));
  console.log(`Pictures under ${OUT}`);
} finally {
  await server.close();
  rmSync(cache, { recursive: true, force: true });
}

if (TO_FINAL) {
  mkdirSync(FINAL, { recursive: true });
  for (const name of readdirSync(FINAL)) rmSync(join(FINAL, name), { force: true });
  for (const name of ['final-1280.png', 'final-390.png', 'final-390-first-screen.png', 'final-card.png']) copyFileSync(join(OUT, name), join(FINAL, name));
  console.log(`The four final pictures are at ${FINAL}`);
}
