// Copies the font files the library uses out of their packages, with their licences.
// Usage: node scripts/copy-fonts.mjs
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'src/site/fonts/sources';
const sources = readdirSync(DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(join(DIR, file), 'utf8')));
for (const { package: pkg, id, file } of sources) {
  const out = join('public', 'fonts', id);
  mkdirSync(out, { recursive: true });
  copyFileSync(join('node_modules', pkg, 'files', file), join(out, file));
  copyFileSync(join('node_modules', pkg, 'LICENSE'), join(out, 'LICENSE'));
  console.log(`${id}: ${file}`);
}
