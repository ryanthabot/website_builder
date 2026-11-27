import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACEHOLDERS, placeholderName } from '../../src/site/placeholders';

/**
 * Issue #184. The placeholder photos a client site ships, and the record the generator reads them by.
 *
 * `scripts/make-placeholders.mjs` draws or copies the 16 grey photos under `public/placeholders/` and writes the record
 * `src/site/placeholders/placeholders.json` beside `index.ts`, which loads it. Until #184 both were held only by a run
 * of the plan's own copy of the script (plan-tasks-1-11-to-1-12.test.ts). Here the real record, the real files and the
 * real script are read.
 *
 * A file is named as the generator reads it (G.2): `placeholderName(shape, width)`, for every width of its shape (E.1).
 * A photo the generator names and the download does not hold is a broken image on every client site that uses it.
 */

const ROOT = process.cwd();
const FOLDER = join(ROOT, 'public', 'placeholders');
const RECORD = join(ROOT, 'src', 'site', 'placeholders', 'placeholders.json');
const SCRIPT = join(ROOT, 'scripts', 'make-placeholders.mjs');

/** The SHA-256 of a file, as lower-case hex, which is how the record writes it. */
const sha256 = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex');

/** What is wrong with a record, read against the folder of the photos, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(record: { shape: string; width: number; height: number; file: string; sha256: string }[], folder: string): string[] {
  const wrong: string[] = [];
  const files = readdirSync(folder).sort();
  const named = record.map((one) => one.file).sort();
  if (record.length !== 16) wrong.push(`The record holds ${record.length} placeholders, and the library ships 16.`);
  for (const one of record) {
    if (one.file !== placeholderName(one.shape, one.width)) wrong.push(`"${one.file}" is not the name the generator gives a photo of the shape "${one.shape}" at ${one.width}px, which is "${placeholderName(one.shape, one.width)}".`);
    if (one.width <= 0 || one.height <= 0) wrong.push(`"${one.file}" is recorded with no size.`);
    const file = join(folder, one.file);
    try {
      if (sha256(file) !== one.sha256) wrong.push(`"${one.file}" is not the file the record describes: its SHA-256 is not the one recorded.`);
    } catch {
      wrong.push(`"${one.file}" is recorded, and the download does not hold it.`);
    }
  }
  for (const file of files) if (!named.includes(file)) wrong.push(`"${file}" is under public/placeholders/ and not in the record.`);
  return wrong;
}

describe('the placeholder photos', () => {
  const record = JSON.parse(readFileSync(RECORD, 'utf8')) as { shape: string; width: number; height: number; file: string; sha256: string }[];

  it('are 16, each named as the generator names it, each under public/placeholders/ with the bytes the record gives, and nothing else there', () => {
    expect(wrongIn(record, FOLDER)).toEqual([]);
    // The library loads the same record: what the generator reads is what was just read.
    expect(PLACEHOLDERS).toEqual(record);
    expect(PLACEHOLDERS.length).toBe(16);
  });

  it('so the reading can fail: a record with a wrong name, a missing file, another photo and a shorter list is reported', () => {
    const [first, second] = record;
    const wrong = wrongIn(
      [{ ...first!, file: 'hero-640.webp' }, { ...second!, file: placeholderName(second!.shape, 12345), sha256: '0'.repeat(64) }],
      FOLDER,
    );
    expect(wrong).toEqual(
      expect.arrayContaining([
        'The record holds 2 placeholders, and the library ships 16.',
        `"hero-640.webp" is not the name the generator gives a photo of the shape "${first!.shape}" at ${first!.width}px, which is "${placeholderName(first!.shape, first!.width)}".`,
        `"${placeholderName(second!.shape, 12345)}" is recorded, and the download does not hold it.`,
      ]),
    );
    // Known-bad: the fault is in the copy, and each line names the file it is about.
    expect(wrong.filter((line) => line.includes('hero-640.webp'))).toHaveLength(2);
  });

  it('reports a photo whose bytes are not the ones recorded', () => {
    // A file that is there and not in the record, and a recorded hash that is not the file's.
    expect(wrongIn([{ ...record[0]!, sha256: 'f'.repeat(64) }], FOLDER)).toEqual(
      expect.arrayContaining([`"${record[0]!.file}" is not the file the record describes: its SHA-256 is not the one recorded.`]),
    );
  });
});

/** Whether the script makes the folder of its record before it writes the record into it. It stops on a text it cannot read. */
function makesItsFolderFirst(source: string): string[] {
  const lines = source.split(/\r?\n/);
  const makes = lines.findIndex((line) => line.startsWith("mkdirSync('src/site/placeholders', { recursive: true });"));
  const writes = lines.findIndex((line) => line.startsWith("writeFileSync('src/site/placeholders/placeholders.json'"));
  if (makes === -1) return ['scripts/make-placeholders.mjs does not make src/site/placeholders before it writes placeholders.json there, so in a checkout without that folder the write fails with ENOENT (#137).'];
  if (writes === -1) return ['scripts/make-placeholders.mjs no longer writes src/site/placeholders/placeholders.json on a line of its own, as this reads it.'];
  return makes < writes ? [] : ['scripts/make-placeholders.mjs writes its record before it makes the folder it goes in.'];
}

describe('scripts/make-placeholders.mjs', () => {
  const script = readFileSync(SCRIPT, 'utf8');

  it('makes the folder of its record before it writes the record, so that a checkout without the folder does not fail', () => {
    expect(makesItsFolderFirst(script)).toEqual([]);
  });

  it('and the reading reports the script as it was before #137, which wrote its record into a folder it never made', () => {
    const asFound = script.split(/\r?\n/).filter((line) => !line.startsWith("mkdirSync('src/site/placeholders'")).join('\n');
    // The line was in the script, so one was taken.
    expect(asFound).not.toBe(script);
    expect(makesItsFolderFirst(asFound)).toEqual(['scripts/make-placeholders.mjs does not make src/site/placeholders before it writes placeholders.json there, so in a checkout without that folder the write fails with ENOENT (#137).']);
  });
});
