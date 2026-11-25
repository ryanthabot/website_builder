import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const KIT = 'Website Redesign Kit';
const MANIFEST = 'kit-manifest.json';

/** A file that is not as `kit-manifest.json` records it. `file` is named as the manifest names it. */
type Problem = { file: string; wrong: 'changed' | 'added' | 'missing' };

/** Every file under a folder, named from the kit folder with `/` between folders, on every system. */
function filesIn(dir: string, prefix = `${KIT}/`, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) filesIn(full, `${prefix}${name}/`, out);
    else out.push(prefix + name);
  }
  return out;
}

/**
 * The one comparison, of a folder that holds the kit with what `kit-manifest.json` recorded. It lists every
 * file that is not what the manifest records (changed), that the manifest does not know (added), and that the
 * manifest records but is not there (missing). The bytes are hashed as they are: nothing is normalised, so a
 * file that differs only in its line endings is reported.
 */
function compare(folder: string, manifest: Record<string, string>): Problem[] {
  const problems: Problem[] = [];
  const files = filesIn(join(folder, KIT));
  for (const file of files) {
    if (!Object.hasOwn(manifest, file)) problems.push({ file, wrong: 'added' });
    else if (createHash('sha256').update(readFileSync(join(folder, file))).digest('hex') !== manifest[file]) {
      problems.push({ file, wrong: 'changed' });
    }
  }
  for (const file of Object.keys(manifest)) {
    if (!files.includes(file)) problems.push({ file, wrong: 'missing' });
  }
  return problems;
}

const manifestOf = (folder: string) =>
  JSON.parse(readFileSync(join(folder, MANIFEST), 'utf8')) as Record<string, string>;

describe('the Website Redesign Kit', () => {
  it('has exactly the files recorded in kit-manifest.json, byte for byte', () => {
    expect(compare(ROOT, manifestOf(ROOT))).toEqual([]);
  });
});

// What follows proves that the comparison above can fail, as vision.md asks of every check. Each test works
// on its own copy of the kit and the manifest, in a new temporary folder, with one fault planted in it.

const copies: string[] = [];

afterEach(() => {
  for (const dir of copies.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
    expect(statSync(dir, { throwIfNoEntry: false }), `${dir} was left behind`).toBeUndefined();
  }
});

/**
 * A copy of the kit and the manifest in a new temporary folder. It is removed after the test,
 * also when the test fails.
 */
function copyOfTheKit(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wc-kit-check-'));
  copies.push(dir);
  cpSync(join(ROOT, KIT), join(dir, KIT), { recursive: true });
  cpSync(join(ROOT, MANIFEST), join(dir, MANIFEST));
  return dir;
}

// Every planting proves that its fault is in the copy, so a test can never pass because nothing was planted.

/** Changes one byte of a file. Proves that exactly one byte is not what it was. */
function changeOneByte(
  dir: string,
  file: string,
  at: (bytes: Buffer) => number,
  to: (byte: number) => number,
): void {
  const path = join(dir, file);
  const before = readFileSync(path);
  const index = at(before);
  expect(index >= 0 && index < before.length, `${file}: the byte to change`).toBe(true);
  const after = Buffer.from(before);
  after.writeUInt8(to(before.readUInt8(index)), index);
  writeFileSync(path, after);
  const written = readFileSync(path);
  expect(written.filter((byte, i) => byte !== before[i]).length, `${file}: bytes changed`).toBe(1);
}

/** Gives a text file CRLF line endings. Proves that every line ending changed, and that nothing else did. */
function changeToCrlf(dir: string, file: string): void {
  const path = join(dir, file);
  const before = readFileSync(path);
  const text = before.toString('utf8');
  const lineEndings = text.split('\n').length - 1;
  expect(lineEndings, `${file}: line endings to change`).toBeGreaterThan(0);
  expect(text.includes('\r'), `${file}: has only LF line endings before`).toBe(false);
  expect(Buffer.from(text, 'utf8').equals(before), `${file}: is UTF-8 text`).toBe(true);
  writeFileSync(path, text.replaceAll('\n', '\r\n'));
  const after = readFileSync(path).toString('utf8');
  expect(after.split('\r\n').length - 1, `${file}: line endings that are CRLF now`).toBe(lineEndings);
  expect(after.replaceAll('\r\n', '').includes('\n'), `${file}: no line ending is left as LF`).toBe(false);
  const backToLf = Buffer.from(after.replaceAll('\r\n', '\n'), 'utf8');
  expect(backToLf.equals(before), `${file}: nothing else differs`).toBe(true);
}

/** Adds a file that the manifest does not know. Proves that it is there. */
function addFile(dir: string, file: string): void {
  writeFileSync(join(dir, file), 'A file that the manifest does not know.\n');
  expect(statSync(join(dir, file), { throwIfNoEntry: false })?.isFile(), `${file}: was added`).toBe(true);
}

/** Removes a file that the manifest records. Proves that it is gone. */
function removeFile(dir: string, file: string): void {
  rmSync(join(dir, file));
  expect(statSync(join(dir, file), { throwIfNoEntry: false }), `${file}: was removed`).toBeUndefined();
}

/** The manifest's name of a file of the kit. */
const inKit = (file: string) => `${KIT}/${file}`;

/** A known-bad example: one fault, planted into a copy by `plant`, which also proves that it was planted. */
type Fault = { name: string; file: string; wrong: Problem['wrong']; plant: (dir: string, file: string) => void };

// The known-bad examples. In each one the comparison must name the file, say what is wrong with it, and
// report nothing else.
const faults: Fault[] = [
  {
    name: 'one byte changed in 01-design-system.md',
    file: inKit('01-design-system.md'),
    wrong: 'changed',
    plant: (dir, file) => changeOneByte(dir, file, (bytes) => bytes.indexOf('a'), () => 'b'.charCodeAt(0)),
  },
  {
    name: 'one byte changed in starter/public/images/og.jpg',
    file: inKit('starter/public/images/og.jpg'),
    wrong: 'changed',
    plant: (dir, file) => changeOneByte(dir, file, (bytes) => bytes.length >> 1, (byte) => byte ^ 0xff),
  },
  {
    name: 'CRLF line endings in 02-build-process.md, and no other difference',
    file: inKit('02-build-process.md'),
    wrong: 'changed',
    plant: (dir, file) => changeToCrlf(dir, file),
  },
  {
    name: 'one file added: starter/public/extra.txt',
    file: inKit('starter/public/extra.txt'),
    wrong: 'added',
    plant: (dir, file) => addFile(dir, file),
  },
  {
    name: 'one file removed: README.md',
    file: inKit('README.md'),
    wrong: 'missing',
    plant: (dir, file) => removeFile(dir, file),
  },
];

describe('the kit check on a copy', () => {
  it('reports nothing on an untouched copy', () => {
    const dir = copyOfTheKit();
    expect(compare(dir, manifestOf(dir))).toEqual([]);
  });

  for (const fault of faults) {
    it(`reports ${fault.name}`, () => {
      const dir = copyOfTheKit();
      fault.plant(dir, fault.file);
      expect(compare(dir, manifestOf(dir))).toEqual([{ file: fault.file, wrong: fault.wrong }]);
    });
  }
});
