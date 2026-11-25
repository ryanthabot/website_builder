// Records the hash of every file in the kit, so a test can prove the kit never changes.
// Usage: node scripts/kit-manifest.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'Website Redesign Kit');
const files = {};
function walk(dir, prefix = 'Website Redesign Kit/') {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, `${prefix}${name}/`);
    else files[`${prefix}${name}`] = createHash('sha256').update(readFileSync(full)).digest('hex');
  }
}
walk(root);
writeFileSync(join(process.cwd(), 'kit-manifest.json'), `${JSON.stringify(files, null, 2)}\n`);
console.log(`Recorded ${Object.keys(files).length} files.`);
