// Issue #234: the builder's own look. Before-and-after pictures of the start screen and of each step, at 1280px and at
// 390px (and the design step at 320px), and a few numbers read from the page beside them.
//
// Usage: node artifacts/234/shots.mjs <before|after> [--only=start,design] [--views=desktop,phone,small]
//
// It starts the project's dev server on its own port, opens the builder as a visitor would (the server and the bot check
// replaced by the tests' own doubles), and walks from the start screen to the review step. The pictures and
// measurements.json go to artifacts/234/<before|after>/. The browser is the one Playwright already has; nothing is
// installed and nothing is written outside this folder.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const stage = process.argv[2];
if (stage !== 'before' && stage !== 'after') {
  console.error('Usage: node artifacts/234/shots.mjs <before|after> [--only=start,design] [--views=desktop,phone,small]');
  process.exit(2);
}
const list = (name, all) => (process.argv.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3) ?? all.join(',')).split(',').filter(Boolean);
const only = list('only', []);
const views = list('views', ['desktop', 'phone', 'small']);
const out = join(root, 'artifacts', '234', stage);
mkdirSync(out, { recursive: true });
const PORT = 10934;
const address = `http://localhost:${PORT}`;

// ---------- the dev server under test ----------

const dev = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'dev', '--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
dev.stdout.on('data', (chunk) => (log += chunk));
dev.stderr.on('data', (chunk) => (log += chunk));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function waitUntil(ready, what, ms = 120_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ready().catch(() => false)) return;
    await sleep(250);
  }
  throw new Error(`The dev server did not come up (${what}):\n${log.slice(-2000)}`);
}
await waitUntil(async () => (await fetch(address)).ok, 'no answer');

// ---------- the doubles, loaded as the tests load them (through Vite), with the cache inside this folder ----------

const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  cacheDir: join(root, 'artifacts', '234', '.vite'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
});
const { installApiMock } = await vite.ssrLoadModule('/tests/helpers/api.ts');
const { stubTurnstile } = await vite.ssrLoadModule('/tests/helpers/turnstile.ts');

// ---------- the walk ----------

const VIEWS = {
  desktop: { viewport: { width: 1280, height: 800 } },
  // A phone as a phone: touch, no hover, two pixels to one.
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  // The narrowest a page must lose nothing at (WCAG 1.4.10): the design step only.
  small: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const measurements = {};

const shot = async (page, name, full = false) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: full });
};

/** Presses the first button that is there under one of these names. Answers the name, or nothing. */
async function press(page, names) {
  for (const name of names) {
    const button = page.getByRole('button', { name, exact: true });
    if ((await button.count()) > 0) {
      await button.first().click();
      return name;
    }
  }
  return null;
}

/** What the page shows of its own controls, read the same way before and after the change. */
async function measure(page, what) {
  return page.evaluate((what) => {
    const round = (n) => Math.round(n * 10) / 10;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
    };
    const heading = document.querySelector('h1');
    const style = (el) => getComputedStyle(el);
    const controls = [...document.querySelectorAll('body button, body [role="button"], body select, body input[type="radio"], body a.ui-btn, body .b-seg-option')]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const s = style(el);
        return {
          name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60),
          tag: el.tagName.toLowerCase(),
          box: box(el),
          height: round(el.getBoundingClientRect().height),
          border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
          background: s.backgroundColor,
          radius: s.borderTopLeftRadius,
          font: `${s.fontSize} ${s.fontFamily.split(',')[0]}`,
        };
      });
    const frame = document.querySelector('iframe[name="preview"]');
    const lines = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].map((r) => ({ width: round(r.width), top: round(r.top) }));
    };
    // The bar on a narrow window: whether the wordmark and the step line are on their own rows, and whether the width of the preview is whole.
    const brand = document.querySelector('.b-brand');
    const steps = document.querySelector('.b-steps');
    const seg = document.querySelector('.b-seg');
    return {
      what,
      viewport: { width: innerWidth, height: innerHeight },
      noHover: matchMedia('(hover: none)').matches,
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      heading: heading ? { text: heading.textContent.trim(), font: style(heading).fontSize, family: style(heading).fontFamily.split(',')[0], box: box(heading), lines: lines(heading) } : null,
      frame: frame ? box(frame) : null,
      sectionBars: document.querySelectorAll('[data-section-id]').length,
      tags: document.querySelectorAll('.b-tag').length,
      bar: brand && steps ? { brand: box(brand), steps: box(steps), ownRows: steps.getBoundingClientRect().top >= brand.getBoundingClientRect().bottom - 0.5 } : null,
      previewWidth: seg ? { box: box(seg), cut: seg.scrollWidth > seg.clientWidth + 1, label: getComputedStyle(seg.querySelector('.b-seg-label')).display } : null,
      controls,
    };
  }, what);
}

async function fillFacts(page) {
  await page.getByLabel('Business name').fill('Northside Café');
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  for (const [question, answer] of [['Do you deliver?', 'Yes, within 5 km.'], ['Are you open on Sunday?', 'Yes, from 9.'], ['Can I book ahead?', 'Yes, by phone.']]) {
    await faq.getByRole('button', { name: 'Add a question' }).click();
    await faq.getByLabel('Question').last().fill(question);
    await faq.getByLabel('Answer').last().fill(answer);
  }
}

async function walk(view, name) {
  const browser = await chromium.launch();
  const context = await browser.newContext(view);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message)));
  const read = async (step) => {
    await sleep(500);
    measurements[`${name}:${step}`] = await measure(page, step);
  };
  const wanted = (step) => only.length === 0 || only.includes(step);
  try {
    await stubTurnstile(page);
    await installApiMock(page);
    await page.goto(address);
    await page.getByRole('link', { name: 'Start from scratch' }).waitFor();
    if (wanted('start')) {
      await shot(page, `${name}-1-start`);
      await read('start');
    }
    await page.getByRole('link', { name: 'Start from scratch' }).click();
    await page.getByRole('heading', { name: 'Design' }).waitFor();
    await page.locator('iframe[name="preview"]').waitFor();
    if (!view.hasTouch) {
      // A pointer that can hover: it rests where a section's bar stands, over the top corner of the hero.
      const point = await page.evaluate(() => {
        const frame = document.querySelector('iframe[name="preview"]');
        const hero = frame.contentDocument.getElementById('hero');
        const outer = frame.getBoundingClientRect();
        const inner = hero.getBoundingClientRect();
        return { x: outer.left + inner.left + 220, y: outer.top + Math.max(inner.top, 0) + 22 };
      });
      await page.mouse.move(point.x - 40, point.y - 200);
      await page.mouse.move(point.x, point.y, { steps: 6 });
    }
    if (wanted('design')) {
      await shot(page, `${name}-2-design`);
      await read('design');
    }
    // The narrowest window shows the design step only.
    if (name === 'small') return;
    await page.getByRole('button', { name: 'Next: your wording' }).click();
    await page.getByRole('heading', { name: 'Your wording' }).waitFor();
    if (wanted('wording')) {
      await shot(page, `${name}-3-wording`);
      await shot(page, `${name}-3-wording-full`, true);
      await page.evaluate(() => window.scrollTo(0, 0));
      await read('wording');
    }
    await fillFacts(page);
    if (wanted('photos')) {
      if (await press(page, ['Next: your photos'])) {
        await page.waitForFunction(() => /photos/i.test(document.querySelector('h1')?.textContent ?? ''));
        await shot(page, `${name}-4-photos`);
        await read('photos');
      } else {
        // Before the change: the photos are fields of the wording step. The picture stands where the first one is.
        await page.getByLabel('Add a photo').first().scrollIntoViewIfNeeded();
        await page.evaluate(() => window.scrollBy(0, -120));
        await shot(page, `${name}-4-photos`);
        await read('photos');
        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
    await page.getByRole('button', { name: 'Next: review and send' }).click();
    await page.getByRole('heading', { name: 'Review and send' }).waitFor();
    await page.getByLabel('Your name').fill('Jo');
    await page.getByLabel('Your email').fill('jo@example.com');
    await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
    await page.evaluate(() => window.scrollTo(0, 0));
    if (wanted('review')) {
      await shot(page, `${name}-5-review`);
      await read('review');
    }
  } finally {
    measurements[`${name}:errors`] = errors;
    await browser.close();
  }
}

try {
  for (const name of views) await walk(VIEWS[name], name);
} finally {
  await vite.close();
  dev.kill();
}
writeFileSync(join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
for (const [key, one] of Object.entries(measurements)) {
  if (Array.isArray(one)) {
    console.log(`${key}: ${one.length === 0 ? 'no page error' : one.join(' | ')}`);
    continue;
  }
  console.log(
    `${key}: viewport ${one.viewport.width}x${one.viewport.height}, hover none: ${one.noHover}, sideways ${one.sideways}px, heading ${one.heading ? `${one.heading.font} "${one.heading.text}" in ${one.heading.family}, ${one.heading.lines.length} line(s)` : 'none'}, frame ${one.frame ? `${one.frame.width}x${one.frame.height}` : 'none'}, section bars ${one.sectionBars}, tags ${one.tags}` +
      (one.bar ? `, bar: step line on its own row ${one.bar.ownRows}` : '') +
      (one.previewWidth ? `, preview width ${one.previewWidth.box.width}px, cut ${one.previewWidth.cut}, label ${one.previewWidth.label}` : ''),
  );
}
