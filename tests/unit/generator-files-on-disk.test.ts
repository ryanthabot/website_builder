import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { asThePlanGives, legalPageFiles, libraryFiles, put, renderFile } from './plan-files-under-src-site';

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
 *
 * Once the tasks have merged there is nothing left to stand in, and the run is then reported as not run, because the
 * scratch copy would be the tree as it is, and the two files read those files where they stand.
 *
 * The scratch copies go inside the repository, under `artifacts/`, which git and the lint ignore, so that they find
 * the installed packages. Each is a new folder, and each is removed after the tests. The plan's own text and the two
 * files are never touched. What stands in is written by plan-files-under-src-site.ts and read from the plan by a
 * heading and by the line above a block, never by a line number.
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

/** The files of that list the repository has not, which are what the scratch copy stands in. */
const MISSING: string[] = OF_THE_PLAN.filter((one) => !existsSync(join(ROOT, one.path))).map((one) => one.path);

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

  it.runIf(MISSING.length === 0)('NOT RUN: the two files on the files the tasks make, because the repository has each of them', () => {
    console.warn('NOT RUN: tests/unit/typed-text-in-the-head.test.ts and tests/unit/client-site-search-rules.test.ts on the files the tasks put under src/site, because the repository has each of them. The two files read them where they stand.');
  });
});
