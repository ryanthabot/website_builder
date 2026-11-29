// Prepares a picture for a blog post, once (plan.md O.8). It reads the picture with a browser and writes three files to
// content/blog/images/: <name>-1600.webp, <name>-800.webp and <name>.json. The last remembers the width and the height the
// page holds for the picture, so the page never jumps while it loads. In a post the picture is then written
//   ![What the picture shows](images/<name>.webp)
// and the build gives it its two widths.
// Usage: npm run blog:image -- <the picture>
// The picture is the one you give: nothing is drawn here.
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { chromium } from '@playwright/test';

const file = process.argv[2];
if (!file) {
  console.error('Give the picture to prepare. Usage: npm run blog:image -- <the picture>');
  process.exit(2);
}
const name = basename(file)
  .replace(/\.[^.]+$/, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(`The picture's name gives "${name}". A picture is named in small letters, digits and dashes.`);
const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[basename(file).match(/\.[^.]+$/)?.[0]?.toLowerCase() ?? ''] ?? 'image/png';
const source = readFileSync(file);
const OUT = 'content/blog/images';

const browser = await chromium.launch();
const page = await browser.newPage();
// The page is given the picture and draws it twice: at 1600 wide and at 800 wide. A picture narrower than a width keeps its own.
const made = await page.evaluate(
  `(async (b64) => {
    const picture = new Image();
    picture.src = '${type};base64,' + b64;
    await picture.decode();
    const draw = (width) => {
      const w = Math.min(width, picture.naturalWidth);
      const h = Math.round((picture.naturalHeight * w) / picture.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(picture, 0, 0, w, h);
      return new Promise((done) => canvas.toBlob((blob) => blob.arrayBuffer().then((buffer) => done({ width: w, height: h, bytes: Array.from(new Uint8Array(buffer)) })), 'image/webp', 0.82));
    };
    return { wide: await draw(1600), narrow: await draw(800), of: [picture.naturalWidth, picture.naturalHeight] };
  })(${JSON.stringify(source.toString('base64'))})`,
);
await browser.close();

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `${name}-1600.webp`), Buffer.from(made.wide.bytes));
writeFileSync(join(OUT, `${name}-800.webp`), Buffer.from(made.narrow.bytes));
writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify({ width: made.narrow.width, height: made.narrow.height, wide: [made.wide.width, made.wide.height], of: made.of }, null, 2)}\n`);
console.log(`content/blog/images/${name}-1600.webp: ${made.wide.width}x${made.wide.height}, ${made.wide.bytes.length} bytes.`);
console.log(`content/blog/images/${name}-800.webp: ${made.narrow.width}x${made.narrow.height}, ${made.narrow.bytes.length} bytes.`);
console.log(`content/blog/images/${name}.json: the page holds ${made.narrow.width}x${made.narrow.height} for it.`);
