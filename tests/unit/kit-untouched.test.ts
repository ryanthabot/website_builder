import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'Website Redesign Kit');
const MANIFEST = join(process.cwd(), 'kit-manifest.json');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe('the Website Redesign Kit', () => {
  it('has exactly the files recorded in kit-manifest.json, byte for byte', () => {
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, string>;
    const files = walk(ROOT).map((f) => f.slice(process.cwd().length + 1).split('\\').join('/'));
    expect(files.sort()).toEqual(Object.keys(manifest).sort());
    for (const file of files) {
      expect(createHash('sha256').update(readFileSync(join(process.cwd(), file))).digest('hex'), file).toBe(
        manifest[file],
      );
    }
  });
});
