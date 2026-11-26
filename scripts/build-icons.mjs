// Copies the icons the library may use out of lucide-static, keeping only the drawing
// inside each <svg>. Lucide is under the ISC licence, so its notice travels with the icons.
// Usage: node scripts/build-icons.mjs
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Lucide 1.79.0 has no brand icons. "share-2" stands in for "facebook" and "at-sign" for "instagram".
export const ICONS = [
  'at-sign', 'arrow-left', 'arrow-right', 'award', 'badge-check', 'briefcase', 'building-2', 'calendar', 'camera',
  'car', 'check', 'chevron-left', 'chevron-right', 'clock', 'dumbbell', 'external-link', 'flower-2',
  'graduation-cap', 'hammer', 'heart', 'home', 'leaf', 'mail', 'map-pin', 'menu', 'minus', 'paintbrush',
  'paw-print', 'phone', 'plus', 'quote', 'scissors', 'send', 'share-2', 'shield-check', 'shopping-bag',
  'sparkles', 'star', 'stethoscope', 'truck', 'users', 'utensils', 'wrench', 'x',
];
const SRC = 'node_modules/lucide-static/icons';
const OUT = 'src/site/icons/symbols';

const have = new Set(readdirSync(SRC));
const missing = ICONS.filter((name) => !have.has(`${name}.svg`));
mkdirSync(OUT, { recursive: true });
for (const name of ICONS.filter((n) => have.has(`${n}.svg`))) {
  const svg = readFileSync(join(SRC, `${name}.svg`), 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  writeFileSync(join(OUT, `${name}.svg`), `${inner}\n`);
}
copyFileSync(join('node_modules', 'lucide-static', 'LICENSE'), 'src/site/icons/LICENSE');
console.log(`Copied ${ICONS.length - missing.length} icons. Missing: ${missing.join(', ') || 'none'}`);
if (missing.length) process.exitCode = 1;
