import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INDUSTRIES } from '../../src/site/starters';
import { sampleSet, samplesIn, type SamplePhoto } from '../../src/site/starters/samples';

/**
 * The sample set of photographs (issue #350): at least six for each industry, free of rights, kept in the repository as
 * WebP at most 1200 pixels wide and 120 KB each, named "<industry>-<n>" in a manifest that says what each shows.
 * The look of each industry (all bright and natural, or all warm and moody) and that nobody poses or acts a cliché
 * were looked at by eye, photograph by photograph, before the set was committed; a test cannot read them.
 */

const FOLDER = join(process.cwd(), 'src', 'site', 'starters', 'samples');
/** The most a photograph is kept at, in pixels of width and in bytes (issue #350), and in height: the photo pipeline keeps a longest side of 1600. */
const MAX_WIDTH = 1200;
const MAX_HEIGHT = 1500;
const MAX_BYTES = 120 * 1024;
/** A word that says a place is waiting for text. */
const PLACEHOLDER = /\b(lorem|ipsum|example|sample|business name|placeholder|todo|fixme)\b/i;

const bytesOf = (name: string): Buffer => readFileSync(join(FOLDER, name));
const onDisk = (): string[] => readdirSync(FOLDER).filter((name) => name.endsWith('.webp')).sort();
const manifest = (): SamplePhoto[] => JSON.parse(readFileSync(join(FOLDER, 'manifest.json'), 'utf8'));

/** The size of a WebP from its first bytes, for the three forms a browser writes: a lossy one (VP8), a lossless one (VP8L) and an extended one (VP8X). */
function sizeOf(bytes: Buffer): { width: number; height: number } | undefined {
  if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF' || bytes.subarray(8, 12).toString('ascii') !== 'WEBP') return undefined;
  const form = bytes.subarray(12, 16).toString('ascii');
  if (form === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (form === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (form === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  return undefined;
}

const industryOf = (name: string): string => name.replace(/-\d+$/, '');

/** What is wrong with the names of the photographs of a manifest: nothing wrong gives an empty list. */
function nameFaults(photos: readonly SamplePhoto[]): string[] {
  const out: string[] = [];
  for (const { id } of INDUSTRIES) {
    const mine = photos.filter((one) => industryOf(one.name) === id).map((one) => Number(/-(\d+)$/.exec(one.name)?.[1]));
    if (mine.length < 6) out.push(`${id} has ${mine.length} photographs, fewer than six`);
    if (mine.some((number, at) => number !== at + 1)) out.push(`${id} is not numbered from one without a gap: ${mine.join(', ')}`);
  }
  if (photos.some((one) => !INDUSTRIES.some(({ id }) => id === industryOf(one.name)))) out.push('a photograph is named for an industry that is not one of the ten');
  return out;
}

/** What is wrong with one photograph's file, beside what the manifest says of it. */
function fileFaults(one: SamplePhoto): string[] {
  const out: string[] = [];
  const bytes = bytesOf(`${one.name}.webp`);
  const size = sizeOf(bytes);
  if (!size) return [`${one.name} is not a WebP`];
  if (size.width > MAX_WIDTH) out.push(`${one.name} is ${size.width} pixels wide`);
  if (size.height > MAX_HEIGHT) out.push(`${one.name} is ${size.height} pixels tall`);
  if (bytes.byteLength > MAX_BYTES) out.push(`${one.name} is ${bytes.byteLength} bytes`);
  if (size.width !== one.width || size.height !== one.height) out.push(`${one.name} is ${size.width} by ${size.height}, and the manifest says ${one.width} by ${one.height}`);
  if (bytes.byteLength !== one.bytes) out.push(`${one.name} is ${bytes.byteLength} bytes, and the manifest says ${one.bytes}`);
  if (createHash('sha256').update(bytes).digest('hex') !== one.sha256) out.push(`${one.name} is not the file whose hash the manifest records`);
  return out;
}

/** What is wrong with what the manifest says of one photograph. */
function saidFaults(one: SamplePhoto): string[] {
  const out: string[] = [];
  const words = one.alt.trim().split(/\s+/).length;
  if (words < 3) out.push(`${one.name} says only "${one.alt}"`);
  if (PLACEHOLDER.test(one.alt)) out.push(`${one.name} says "${one.alt}", which is a word that waits for text`);
  if (!/^[A-Z]/.test(one.alt)) out.push(`${one.name} starts its description with a lower-case letter`);
  if (!one.source.startsWith('https://unsplash.com/photos/')) out.push(`${one.name} does not say where it comes from`);
  return out;
}

describe('the sample set of photographs (issue #350)', () => {
  it('has at least six photographs for each of the ten industries, named "<industry>-<n>" from one, and a file for each and nothing else', async () => {
    const photos = await sampleSet();
    expect(nameFaults(photos)).toEqual([]);
    // The manifest on disk and the one the module loads are the same.
    expect(photos).toEqual(manifest());
    expect(onDisk()).toEqual(photos.map((one) => `${one.name}.webp`).sort());
    // Known-bad: an industry with four (food keeping its first four, whatever the set holds), one numbered from two, and a photograph of no industry.
    const few = manifest().filter((one) => !one.name.startsWith('food-') || /^food-[1-4]$/.test(one.name));
    expect(nameFaults(few)).toEqual(['food has 4 photographs, fewer than six']);
    const gapped = manifest().map((one) => (one.name === 'food-2' ? { ...one, name: 'food-3' } : one));
    const numbered = gapped.filter((one) => one.name.startsWith('food-')).map((one) => Number(/-(\d+)$/.exec(one.name)![1]));
    expect(numbered.slice(0, 4)).toEqual([1, 3, 3, 4]);
    expect(nameFaults(gapped)).toEqual([`food is not numbered from one without a gap: ${numbered.join(', ')}`]);
    expect(nameFaults([...manifest(), { ...manifest()[0]!, name: 'plumbing-1' }])).toEqual(['a photograph is named for an industry that is not one of the ten']);
  });

  it('keeps each as a WebP at most 1200 pixels wide and 120 KB, exactly the file the manifest records', async () => {
    const photos = await sampleSet();
    expect(photos.flatMap(fileFaults)).toEqual([]);
    // Known-bad: a manifest that misreports a file.
    const one = manifest()[0]!;
    expect(fileFaults({ ...one, width: one.width + 1, bytes: one.bytes + 1, sha256: '0'.repeat(64) })).toEqual([
      `${one.name} is ${one.width} by ${one.height}, and the manifest says ${one.width + 1} by ${one.height}`,
      `${one.name} is ${one.bytes} bytes, and the manifest says ${one.bytes + 1}`,
      `${one.name} is not the file whose hash the manifest records`,
    ]);
    // And a file that is not a WebP.
    expect(sizeOf(Buffer.from('RIFFxxxxWAVEfmt '))).toBeUndefined();
  });

  it('says of each what it shows, in its own words, and where it comes from', async () => {
    const photos = await sampleSet();
    expect(photos.flatMap(saidFaults)).toEqual([]);
    // No two photographs say the same thing.
    expect(new Set(photos.map((one) => one.alt)).size).toBe(photos.length);
    // Known-bad: a description that waits for text, and one of two words.
    const one = manifest()[0]!;
    expect(saidFaults({ ...one, alt: 'Sample photo' })).toEqual([`${one.name} says only "Sample photo"`, `${one.name} says "Sample photo", which is a word that waits for text`]);
    expect(saidFaults({ ...one, alt: 'A garden' })).toEqual([`${one.name} says only "A garden"`]);
    expect(saidFaults({ ...one, alt: 'a gardener at work' })).toEqual([`${one.name} starts its description with a lower-case letter`]);
  });

  it('is loaded by the module only when something asks for it: neither the manifest nor a file is read into the first screen', async () => {
    const text = readFileSync(join(FOLDER, 'index.ts'), 'utf8');
    // The lines of code that hold a glob, not the ones that name it in a comment.
    const globs = text.match(/^const \w+ = import\.meta\.glob[^\n]*/gm) ?? [];
    expect(globs).toHaveLength(2);
    // Neither glob is eager, and the files are asked for as their address alone.
    for (const glob of globs) expect(glob, glob).not.toContain('eager');
    expect(globs.find((glob) => glob.includes('.webp'))).toContain("'?url'");
    // Known-bad: a glob made eager.
    expect(globs.map((glob) => glob.replace('{ import', '{ eager: true, import')).some((glob) => glob.includes('eager'))).toBe(true);
  });

  it('tells a photograph of the set from any other by its bytes, which is how a download knows them', async () => {
    const first = new Uint8Array(bytesOf('home-services-1.webp'));
    const other = new Uint8Array(bytesOf('home-services-2.webp'));
    expect(await samplesIn([{ id: 'a', data: first }, { id: 'b', data: other }, { id: 'c', data: new Uint8Array([1, 2, 3]) }])).toEqual({ a: 'home-services-1', b: 'home-services-2' });
    // Known-bad: one byte changed is no longer a photograph of the set.
    const changed = new Uint8Array(first);
    changed[changed.length - 1]! ^= 1;
    expect(await samplesIn([{ id: 'a', data: changed }])).toEqual({});
  });
});
