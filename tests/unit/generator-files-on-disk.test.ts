import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { asThePlanGives, legalPageFiles, libraryFiles, put, renderFile } from './plan-files-under-src-site';
import { edited, type Edit } from './plan-read';

/**
 * Issue #116. Two files of tests came to `main` from #108 and #109, before the files they read were built. Each reads
 * a real file under `src/site/` from the day the repository has it, and until then what the plan gives:
 *
 * - tests/unit/typed-text-in-the-head.test.ts runs `src/site/generator/render.tsx` (Task 1.8) through a loader of its
 *   own. That loader had no way to run what the file imports: the icons, the fonts and the themes of Task 1.6, each a
 *   module built with `import.meta.glob`, and after Task 1.15 the legal pages, which read their texts with `?raw` and
 *   import two files of their own folder.
 * - tests/unit/client-site-search-rules.test.ts reads `src/site/generator/legal/pages.ts` and `legal/index.ts` (Task
 *   1.15). One of its proofs that a reading can fail puts a fault into a scratch copy of the plan. With the file on
 *   disk, the file was read in place of the copy, so the fault was never seen.
 *
 * Measured before the fix, on `main` at 2dc62db and in the scratch copy this file makes, with 21 files stood in:
 * 94 passed, 2 failed and 2 skipped (98). The first file stopped on "SyntaxError: Cannot use 'import.meta' outside a
 * module", and the second on "expected [] to deeply equal [ Array(1) ]".
 *
 * This file holds the two to the files the plan says their tasks make, without waiting for the tasks. It copies the
 * tree into a scratch folder, writes into it each file those tasks make that the repository has not, and runs the two
 * files there. What it holds:
 *
 * - The two files pass there, every test of each, and each ran tests.
 * - The reading of the file of Task 1.8 can fail. With the fault of #94 put into the stand-in for that file, the run
 *   fails on the one test that reads it, and on no other.
 * - This run can fail. With the loader of the first file as it was before the fix, the run fails on the five tests
 *   that own that fault; with the reader of the second file as it was, on the one. Each says what it said before the
 *   fix, and no other test fails.
 *
 * For a file the repository has, no stand-in is written: the scratch copy then holds the real file, as the two files
 * read it where they stand. A check that needs the stand-in is reported as not run then. Once the tasks have merged
 * nothing is left to stand in, and the run itself is reported as not run, because the scratch copy would be the tree
 * as it is.
 *
 * The scratch copies go inside the repository, under `artifacts/`, which git and the lint ignore, so that they find
 * the installed packages. Each is a new folder, and each is removed after the tests. The plan's own text and the two
 * files are never touched: a fault is put into the copy of a file in the scratch folder alone. What stands in is
 * written by plan-files-under-src-site.ts and read from the plan by a heading and by the line above a block, never by
 * a line number.
 */

const ROOT = process.cwd();
// What "npx vitest" runs when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
// The scratch copies go inside the repository, in a folder git and the lint ignore, so that they find the installed
// packages.
const ARTIFACTS = join(ROOT, 'artifacts', 'generator-files-on-disk');

/** The two files this check runs. */
const FILES = ['tests/unit/typed-text-in-the-head.test.ts', 'tests/unit/client-site-search-rules.test.ts'] as const;

// ---------- What stands in for the files the tasks make ----------

/** The file of Task 1.8 that the first of the two runs where it is written. */
const RENDER = 'src/site/generator/render.tsx';

/** The index of the legal pages of Task 1.15, which the second of the two reads where it stands. */
const LEGAL_INDEX = 'src/site/generator/legal/index.ts';

/** A file a task puts under `src/site/`, which the two files read: the task that makes it, where it stands, and its text as the plan gives it. */
interface StoodIn {
  task: string;
  path: string;
  text: () => string;
}

const stoodInBy = (task: string, files: () => [path: string, text: string][]): StoodIn[] => files().map(([path, text]) => ({ task, path, text: () => text }));

/** The files the tasks make that the two files read, in the order they are written into the scratch copy. */
const OF_THE_PLAN: StoodIn[] = [
  ...stoodInBy('Task 1.6', libraryFiles),
  ...stoodInBy('Task 1.15', legalPageFiles),
  { task: 'Task 1.8', path: RENDER, text: () => renderFile('1.15') },
  { task: 'Task 1.8', path: 'src/site/spec/fixtures.ts', text: () => asThePlanGives(/^### B\.5 /, 'src/site/spec/fixtures.ts') },
  { task: 'Task 1.11', path: 'src/site/generator/project.ts', text: () => asThePlanGives(/^### G\.2 /, 'src/site/generator/project.ts') },
];

/** The lines the two files read of a module on disk: `homeOf` reads `legalPages(` of the generator, which Task 1.11's file does not hold and Task 1.15's does. */
const LINES_READ: Record<string, string[]> = { 'src/site/generator/project.ts': ['legalPages('] };

/** The files of that list the repository has not, or has without a line the two files read of it, which are what the scratch copy stands in. */
const MISSING: string[] = OF_THE_PLAN.filter((one) => !existsSync(join(ROOT, one.path)) || (LINES_READ[one.path] ?? []).some((line) => !readFileSync(join(ROOT, one.path), 'utf8').includes(line))).map((one) => one.path);

// ---------- A scratch copy of the tree ----------

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];
afterAll(() => {
  for (const folder of FOLDERS) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** What a scratch copy holds of the tree: everything the two files read when they run, with their helpers and the settings of the repository. */
const COPIED = ['src', 'tests/unit', 'plan.md', 'package.json', 'tsconfig.json', 'vitest.config.ts', 'eslint.config.js'] as const;

/**
 * A scratch copy of the tree, in a new folder under `artifacts/`, with every file the tasks make that the repository
 * has not written into it as the plan gives it. `render` is the file of Task 1.8, when the repository has none.
 */
function scratchTree(render: string = renderFile('1.15')): { folder: string; stoodIn: string[] } {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'tree-'));
  FOLDERS.push(folder);
  for (const path of COPIED) cpSync(join(ROOT, path), join(folder, path), { recursive: true });
  // A file the repository has is copied with the tree, and is never written over.
  const stoodIn: string[] = [];
  for (const one of OF_THE_PLAN) {
    if (!MISSING.includes(one.path)) continue;
    put(folder, one.path, one.path === RENDER ? render : one.text());
    stoodIn.push(one.path);
  }
  return { folder, stoodIn };
}

type Ran = { status: number | null; stdout: string; stderr: string };

/**
 * Runs node in a folder, with LF line endings on every system.
 *
 * The variables that mark this process as a test worker, such as VITEST_WORKER_ID, are left out, so that the run
 * inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[], cwd: string): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  const child = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

/** The name of a file of a scratch folder, from that folder on, with "/" between folders on every system. */
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

type JsonReport = {
  testResults: {
    name: string;
    status: string;
    message: string;
    assertionResults: { ancestorTitles: string[]; title: string; status: string; failureMessages: string[] }[];
  }[];
};

/** What a run said of one test: its file, its name, how it ended, and the first line of why it did not pass. */
interface Said {
  file: string;
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  why: string;
}

/** Runs the two files in a scratch copy, and reads what the run said of each of their tests. It stops when a file ran none, so no file passes by not running. */
function testsIn(folder: string): Said[] {
  const report = join(folder, 'vitest-report.json');
  const ran = run([VITEST, 'run', ...FILES, '--reporter=json', `--outputFile.json=${report}`], folder);
  if (!existsSync(report)) throw new Error(`Vitest did not run in the scratch copy:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(report, 'utf8')) as JsonReport;
  const firstLine = (text: string): string => text.split('\n')[0] ?? '';
  // How a run names a test it did not run, as this check names it.
  const SKIPPED = new Set(['pending', 'skipped', 'todo', 'disabled']);
  const statusOf = (status: string): Said['status'] => (status === 'passed' ? 'passed' : SKIPPED.has(status) ? 'skipped' : 'failed');
  const said: Said[] = [];
  for (const file of json.testResults) {
    const name = inside(folder, file.name);
    for (const one of file.assertionResults) {
      // The name of a test, with the groups it is in above it: "renderDocument, where it is written > the renderDocument of …".
      const named = [...one.ancestorTitles, one.title].join(' > ');
      said.push({ file: name, name: named, status: statusOf(one.status), why: firstLine(one.failureMessages[0] ?? '') });
    }
    // A file that could not be loaded reports no tests. Its own message says why.
    if (!file.assertionResults.length && file.status !== 'passed') {
      said.push({ file: name, name: '(the file could not be run)', status: 'failed', why: firstLine(file.message) });
    }
  }
  for (const file of FILES) {
    if (!said.some((one) => one.file === file)) throw new Error(`Vitest found no tests in ${file}.`);
  }
  return said;
}

/** How a report names a test that did not pass: its file, its name, and the first line of why. */
const failed = (one: Said): string => `${one.file}: "${one.name}": ${one.why}`;

/** The tests of a run that failed. A test the file skipped of its own is not one: the two files skip what cannot run yet. */
const failures = (said: Said[]): Said[] => said.filter((one) => one.status === 'failed');

/**
 * A scratch copy of the tree with a fault put into one of the two files, as `edited` puts it: a line is found by what
 * it includes and must be the only one, so a fault that was not planted is reported and never passed over.
 */
function scratchTreeReadingAsItDid(file: string, faults: Edit[]): string {
  const { folder } = scratchTree();
  writeFileSync(join(folder, file), edited(readFileSync(join(ROOT, file), 'utf8').split(/\r?\n/), faults).join('\n'));
  return folder;
}

/** How long a test that runs the two files in a scratch copy may take. */
const A_RUN = 120_000;

// ---------- The checks ----------

describe('the two files on the files the tasks put under src/site, as the plan gives them', () => {
  it.runIf(MISSING.length > 0)('pass: every test of tests/unit/typed-text-in-the-head.test.ts and of tests/unit/client-site-search-rules.test.ts', () => {
    const { folder, stoodIn } = scratchTree();
    // The scratch copy stood in for what it set out to, and for nothing else.
    expect(stoodIn).toEqual(MISSING);
    const said = testsIn(folder);
    const count = (status: Said['status']): number => said.filter((one) => one.status === status).length;
    console.log(`In the scratch copy: ${count('passed')} passed, ${count('failed')} failed, ${count('skipped')} skipped (${said.length}). Stood in: ${stoodIn.length} files.`);
    expect(failures(said).map(failed)).toEqual([]);
  }, A_RUN);
});

// ---------- The fault of #94 in the stand-in for the file of Task 1.8 ----------

/** The test of the first file that reads the file of Task 1.8 where it is written. */
const READS_THE_FILE = 'renderDocument, where it is written > the renderDocument of src/site/generator/render.tsx writes the six places as text';

/** The fault of #94 in the file of Task 1.8, as typed-text-in-the-head.test.ts puts it into the reference: every place of the head holds the value as it was typed. */
const AS_TYPED: Edit[] = [{ from: /^const written = /, to: 'const written = (value: string): string => value;' }];

/** What the reading says of a head written as typed: Vitest's first line of what it found, against the empty list it needs. */
const NOT_AS_ENTITIES = /^AssertionError: expected \[ …\(\d+\) \] to deeply equal \[\]$/;

describe('the same run with the fault of #94 put into the stand-in for the file of Task 1.8', () => {
  it.runIf(MISSING.includes(RENDER))('fails on the one test that reads that file, and on no other', () => {
    const { folder } = scratchTree(edited(renderFile('1.15').split('\n'), AS_TYPED).join('\n'));
    const notPassed = failures(testsIn(folder));
    expect(notPassed.map((one) => `${one.file}: "${one.name}"`)).toEqual([`${FILES[0]}: "${READS_THE_FILE}"`]);
    expect(notPassed[0]!.why).toMatch(NOT_AS_ENTITIES);
  }, A_RUN);
});

// ---------- The fault of the issue, put back into the two files ----------

/** The loader of the first file as it was before the fix: no module built with `import.meta.glob` runs, and a `?raw` import finds a script alone. */
const LOADER_AS_IT_WAS: Edit[] = [
  { from: 'new Function(\'exports\', \'require\', GLOB, asScript(source))', to: (line: string) => line.replace('asScript(source)', 'transpile(source)') },
  { from: 'const path = [base, `${base}.ts`', to: (line: string) => line.replace('const path = [base, ', 'const path = [') },
];

/** What the loader said of a module built with `import.meta.glob`, before the fix. */
const IMPORT_META = "SyntaxError: Cannot use 'import.meta' outside a module";

/** What the loader said of a `?raw` import of a file that is not a script, before the fix. The folder is the scratch copy's own, and the separator is the system's. */
const NOT_FOUND = /^Error: .*legal[\\/]pages\.ts asks for \.\/accessibility\.html\?raw, and it is not under .*$/;

/** The tests that own the loader's fault, and the first line of what each said of it before the fix. */
const LOADER_OWNED: [name: string, said: string | RegExp][] = [
  [READS_THE_FILE, IMPORT_META],
  ['what the file of Task 1.8 imports, as the real render.tsx does > runs the icons, the fonts and the themes of Task 1.6, each a module built with import.meta.glob', IMPORT_META],
  ['what the file of Task 1.8 imports, as the real render.tsx does > runs a `?raw` import of a file of any ending, as the legal pages of Task 1.15 read their texts and the licence of the icons', NOT_FOUND],
  ['what the file of Task 1.8 imports, as the real render.tsx does > runs the same file as Task 1.15 leaves it, with the legal pages as the plan gives them', IMPORT_META],
  [
    'what the file of Task 1.8 imports, as the real render.tsx does > reports the head as issue #94 found it, on a scratch copy of the file as Task 1.15 leaves it with the fault put in',
    IMPORT_META,
  ],
];

describe('the same run with the loader of the first file as it was before the fix', () => {
  it.runIf(MISSING.includes(RENDER))('fails on the five tests that own it, each saying what it said before the fix, and on no other', () => {
    const notPassed = failures(testsIn(scratchTreeReadingAsItDid(FILES[0], LOADER_AS_IT_WAS)));
    expect(notPassed.map((one) => `${one.file}: "${one.name}"`)).toEqual(LOADER_OWNED.map(([name]) => `${FILES[0]}: "${name}"`));
    for (const [name, said] of LOADER_OWNED) {
      const one = notPassed.find((test) => test.name === name);
      if (said instanceof RegExp) expect(one?.why, name).toMatch(said);
      else expect(one?.why, name).toBe(said);
    }
  }, A_RUN);
});

/** The reader of the second file as it was before the fix: the file on disk in place of the scratch copy of the plan. */
const READER_AS_IT_WAS: Edit[] = [{ from: 'if (plan === PLAN && existsSync(join(ROOT, file)))', to: (line: string) => line.replace('plan === PLAN && ', '') }];

/** The one test that owns the reader's fault, and the first line of what it said of it before the fix. */
const READER_OWNED: [name: string, said: string] = [
  'the test of the head of Task 1.11, on a scratch copy with a fault put in > report N.1 that does not hand legalTitle on',
  'AssertionError: expected [] to deeply equal [ Array(1) ]',
];

describe('the same run with the reader of the second file as it was before the fix', () => {
  it.runIf(MISSING.includes(LEGAL_INDEX))('fails on the one test that owns it, saying what it said before the fix, and on no other', () => {
    const notPassed = failures(testsIn(scratchTreeReadingAsItDid(FILES[1], READER_AS_IT_WAS)));
    const [name, said] = READER_OWNED;
    expect(notPassed.map((one) => `${one.file}: "${one.name}"`)).toEqual([`${FILES[1]}: "${name}"`]);
    expect(notPassed[0]!.why).toBe(said);
  }, A_RUN);
});

// ---------- What is not run, and why ----------

/** What cannot be run here, each with why: a check that needs a stand-in the repository gives no reason to write. */
const NOT_RUN: string[] = [
  ...(MISSING.length === 0 ? ['the two files on the files the tasks put under src/site, because the repository has each of them'] : []),
  ...(!MISSING.includes(RENDER) ? ['the fault of #94 and the loader as it was in the stand-in for src/site/generator/render.tsx, because the repository has that file'] : []),
  ...(!MISSING.includes(LEGAL_INDEX) ? ['the reader as it was with src/site/generator/legal/index.ts on disk, because the repository has that file'] : []),
];

describe('what is not run', () => {
  it.runIf(NOT_RUN.length > 0)('NOT RUN: what needs a file the repository has not, because the repository has it', () => {
    console.warn(`NOT RUN: ${NOT_RUN.join('; ')}. What is there is read where it stands.`);
  });
});
