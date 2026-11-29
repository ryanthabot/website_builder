#!/usr/bin/env node
// Lists every blank left in the owner's own pages: a "[SAMPLE: …]" in <folder>/legal/*.md or in <folder>/site.ts.
// usage: node scripts/check-blanks.mjs content
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('Give the folder that holds legal/ and site.ts.');
  process.exit(2);
}
const files = [
  join(root, 'site.ts'),
  ...readdirSync(join(root, 'legal')).filter((name) => name.endsWith('.md')).sort().map((name) => join(root, 'legal', name)),
];
const rows = [];
for (const file of files) {
  readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
    for (const [, blank] of line.matchAll(/(\[SAMPLE:[^\]]*\])/g)) rows.push([file, index + 1, blank.trim()]);
  });
}
if (rows.length === 0) {
  console.log('OK. No blank is left.');
} else {
  console.log(`${rows.length} blank${rows.length === 1 ? '' : 's'} left to fill in:\n`);
  for (const [file, line, blank] of rows) console.log(`- ${blank}\n    ${file}:${line}`);
}
process.exit(rows.length === 0 ? 0 : 1);
