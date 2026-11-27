// Builds the grey placeholder photos. Where the kit already has that shape, the file is a byte-for-byte
// copy of the kit's, so the owner's own check still recognises it. The other shapes are drawn here.
// Usage: node scripts/make-placeholders.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const KIT = 'Website Redesign Kit/starter/public/images';
const OUT = 'public/placeholders';
// Each of the kit's photos, with the shape it is and the width the generator names it by.
const FROM_KIT = [
  ['hero-tall', 640, 'hero-640.webp'], ['hero-tall', 960, 'hero-960.webp'], ['hero-tall', 1280, 'hero-1280.webp'],
  ['hero-phone', 640, 'hero-m-640.webp'], ['hero-phone', 750, 'hero-m-750.webp'], ['hero-phone', 960, 'hero-m-960.webp'],
  ['card', 480, 'service-1-480.webp'], ['card', 720, 'service-1-720.webp'],
  ['portrait', 480, 'owner-480.webp'], ['portrait', 800, 'owner-800.webp'],
  ['avatar', 160, 'owner-avatar.webp'],
];
const DRAWN = [['square', 480, 480], ['square', 720, 720], ['wide', 960, 411], ['wide', 1440, 617], ['wide', 1920, 823]];

mkdirSync(OUT, { recursive: true });
// A file is named as the generator reads it (G.2): placeholder-<shape>-<width>.webp, for every width of its shape (E.1).
for (const [shape, width, file] of FROM_KIT) copyFileSync(join(KIT, file), join(OUT, `placeholder-${shape}-${width}.webp`));

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [shape, width, height] of DRAWN) {
  const bytes = await page.evaluate(async ({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    g.fillStyle = '#c7ccce';
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#626a6e';
    g.font = `600 ${Math.max(16, Math.round(width / 14))}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('PLACEHOLDER', width / 2, height / 2);
    return new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.8))).arrayBuffer());
  }, { width, height });
  writeFileSync(join(OUT, `placeholder-${shape}-${width}.webp`), bytes);
}

const files = [];
for (const file of readdirSync(OUT).filter((f) => f.endsWith('.webp')).sort()) {
  const data = readFileSync(join(OUT, file));
  const { width, height } = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/webp;base64,${b64}`;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, data.toString('base64'));
  files.push({ shape: /^placeholder-(.+)-\d+\.webp$/.exec(file)[1], width, height, file, sha256: createHash('sha256').update(data).digest('hex') });
}
await browser.close();
// The record goes beside index.ts, in a folder that a checkout may not hold yet (#137).
mkdirSync('src/site/placeholders', { recursive: true });
writeFileSync('src/site/placeholders/placeholders.json', `${JSON.stringify(files, null, 2)}\n`);
console.log(`Recorded ${files.length} placeholders.`);
