// Makes the two pictures of the owner's site, once, by hand (plan.md O.6 and O.10):
//   content/og.jpg          the picture shown beside a link to the site, 1200 by 630, drawn from the name and the colours
//   content/designer.webp   a picture of the designer, 1280 by 800 and at most 80 KB, taken from the running designer
// Usage: start the site first (npm run dev), then:   node scripts/make-pictures.mjs [the address of the site]
//        (the address is http://localhost:5173 when none is given)
// It reads the name, the theme and the colour set of content/site.ts. No photograph and no trademark is used: nothing
// here is a picture of a person or of a business. When no designer can be reached, a picture of a page with arrows beside
// each section is drawn in its place, and the script says so.
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
import { chromium } from '@playwright/test';
import { SITE } from '../content/site.ts';

const base = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '');
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The colours of the site's own pages: the roles its colour set writes by hand, read from the preset's file as text. */
function colours() {
  const file = readFileSync(new URL(`../src/site/tokens/presets/${SITE.colours.preset}.ts`, import.meta.url), 'utf8');
  const block = /roles:\s*\{([^}]*)\}/.exec(file)?.[1];
  if (!block) throw new Error(`The colour set "${SITE.colours.preset}" writes no roles by hand, so the picture cannot be drawn from it.`);
  return Object.fromEntries([...block.matchAll(/([\w-]+):\s*'(#[0-9a-f]{6})'/g)].map(([, role, hex]) => [role, hex]));
}

/** The display font of the site's theme, and its file, read from the theme's file and the font's record as text. */
function displayFont() {
  const theme = readFileSync(new URL(`../src/site/themes/${SITE.theme}.ts`, import.meta.url), 'utf8');
  const id = /display:\s*'([\w-]+)'/.exec(theme)?.[1];
  if (!id) throw new Error(`The theme "${SITE.theme}" names no display font.`);
  const font = JSON.parse(readFileSync(new URL(`../src/site/fonts/sources/${id}.json`, import.meta.url), 'utf8'));
  const woff2 = readFileSync(new URL(`../public/fonts/${id}/${font.file}`, import.meta.url));
  return { family: font.family, face: `@font-face { font-family: "${font.family}"; font-weight: 300 900; src: url(data:font/woff2;base64,${woff2.toString('base64')}) format("woff2"); }` };
}

/** The first paragraph of content/home.md: the sentence under the title. */
function sentence() {
  const home = readFileSync(new URL('../content/home.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const title = /^title:\s*(.+)$/m.exec(home)?.[1]?.trim();
  const body = home.replace(/^---\n[\s\S]*?\n---\n/, '');
  const first = body.trim().split(/\n\s*\n/)[0];
  return { title, first };
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const { title, first } = sentence();
const { family, face } = displayFont();
const colour = colours();

// ---------- The link-preview picture: 1200 by 630 ----------
const card = [
  '<!doctype html><html><head><meta charset="utf-8"><style>',
  face,
  'html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }',
  `.card { position: absolute; inset: 24px; border: 3px solid ${colour.action}; border-radius: 28px; background: ${colour.bg}; display: grid; align-content: center; justify-items: center; gap: 18px; padding: 48px 72px; text-align: center; }`,
  `.mark { display: inline-grid; place-items: center; width: 84px; height: 84px; border-radius: 24px; background: ${colour.action}; color: ${colour['on-action']}; font-family: "${family}", Georgia, serif; font-weight: 600; font-size: 54px; }`,
  `h1 { margin: 0; font-family: "${family}", Georgia, serif; font-weight: 580; font-size: 84px; line-height: 1.06; letter-spacing: -0.02em; color: ${colour.ink}; }`,
  `p { margin: 0; max-width: 900px; font-family: Inter, system-ui, sans-serif; font-size: 30px; line-height: 1.4; color: ${colour.body}; }`,
  `.sun { position: absolute; top: 40px; right: 48px; width: 46px; height: 46px; border-radius: 50%; background: ${colour.highlight}; }`,
  '</style></head><body>',
  `<div class="card"><span class="sun" aria-hidden="true"></span><span class="mark" aria-hidden="true">${escape((SITE.name.trim()[0] ?? 'W').toUpperCase())}</span><h1>${escape(title ?? SITE.name)}</h1><p>${escape(first ?? '')}</p></div>`,
  '</body></html>',
].join('');
await page.setContent(card);
await page.evaluate('document.fonts.ready.then(() => true)');
await page.setViewportSize({ width: 1200, height: 630 });
await page.screenshot({ type: 'jpeg', quality: 88, path: 'content/og.jpg' });

// ---------- The designer's picture: 1280 by 800, at most 80 KB ----------
await page.setViewportSize({ width: 1280, height: 800 });
let taken = false;
try {
  await page.goto(`${base}/`, { waitUntil: 'load', timeout: 30_000 });
  await page.getByRole('link', { name: 'Start designing' }).first().click({ timeout: 15_000 });
  await page.getByRole('link', { name: 'Start from scratch' }).click({ timeout: 15_000 });
  await page.getByRole('heading', { name: 'Design', level: 2 }).waitFor({ timeout: 15_000 });
  // At the phone width every section of the page, and the arrows beside it, is in view at once.
  await page.getByRole('radio', { name: 'Phone' }).check({ timeout: 15_000 });
  // The page's own header is left out of the picture: it shows the designer alone, from its first heading down.
  await page.addStyleTag({ content: '.pg-header { position: absolute !important; visibility: hidden !important; } html { scroll-behavior: auto !important; scroll-padding-top: 0 !important; }' });
  await page.evaluate('document.getElementById("step-heading").scrollIntoView({ block: "start" })');
  await page.waitForTimeout(900);
  taken = true;
} catch (failure) {
  console.log(`No designer was reached at ${base}, so a picture of a page with arrows beside each section is drawn in its place. (${failure.message.split('\n')[0]})`);
  await page.setContent(drawnDesigner(colour, family, face));
  await page.evaluate('document.fonts.ready.then(() => true)');
}
let quality = 82;
let bytes = await page.screenshot({ type: 'webp', quality });
while (bytes.byteLength > 80 * 1024 && quality > 30) {
  quality -= 8;
  bytes = await page.screenshot({ type: 'webp', quality });
}
writeFileSync('content/designer.webp', bytes);
if (bytes.byteLength > 80 * 1024) throw new Error(`The designer's picture is ${bytes.byteLength} bytes at quality ${quality}, and it must be at most 81920.`);

// ---------- Read both back: their sizes, as a page would see them ----------
const size = async (mime, data) => {
  await page.setContent(`<img id="it" src="data:${mime};base64,${data.toString('base64')}">`);
  await page.evaluate('document.getElementById("it").decode().then(() => true)');
  return page.evaluate('[document.getElementById("it").naturalWidth, document.getElementById("it").naturalHeight].join("x")');
};
console.log(`content/og.jpg: ${await size('image/jpeg', readFileSync('content/og.jpg'))}, ${readFileSync('content/og.jpg').byteLength} bytes.`);
console.log(`content/designer.webp: ${await size('image/webp', bytes)}, ${bytes.byteLength} bytes at quality ${quality}, ${taken ? 'taken from the designer' : 'drawn'}.`);
await browser.close();

/** A page being designed, drawn: sections one under another, and arrows beside each to change its look. */
function drawnDesigner(colour, family, face) {
  const section = (name, wide) =>
    `<div class="row"><div class="bar"><button aria-hidden="true">&#8592;</button><span>${name}</span><button aria-hidden="true">&#8594;</button></div><div class="block${wide ? ' wide' : ''}"></div></div>`;
  return [
    '<!doctype html><html><head><meta charset="utf-8"><style>',
    face,
    'html, body { margin: 0; width: 1280px; height: 800px; overflow: hidden; background: #fbfaf7; }',
    `.page { position: absolute; inset: 32px 40px; display: grid; grid-template-columns: 230px 1fr; gap: 28px; }`,
    `h1 { margin: 0 0 18px; font-family: "${family}", Georgia, serif; font-weight: 580; font-size: 40px; color: ${colour.ink}; }`,
    `.row { display: grid; grid-template-columns: 1fr 92px; gap: 14px; align-items: stretch; margin-bottom: 14px; }`,
    `.bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 10px; border: 1px solid ${colour['line-strong']}; border-radius: 999px; background: ${colour.surface}; font-family: Inter, system-ui, sans-serif; font-size: 14px; color: ${colour.ink}; }`,
    `.bar button { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 999px; background: ${colour.action}; color: ${colour['on-action']}; font-size: 20px; }`,
    `.block { height: 92px; border-radius: 20px; background: ${colour.tint}; } .block.wide { height: 150px; background: ${colour.surface}; border: 1px solid ${colour.line}; box-shadow: 0 1px 2px rgba(10, 58, 62, 0.05); }`,
    '</style></head><body>',
    `<div class="page"><h1>${escape(SITE.name)}</h1><div>${section('Header', false)}${section('Hero', true)}${section('Offers', false)}${section('Contact', false)}</div></div>`,
    '</body></html>',
  ].join('');
}
