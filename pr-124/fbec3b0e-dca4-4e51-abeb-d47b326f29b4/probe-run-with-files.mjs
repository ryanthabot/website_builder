// A probe of issue #116, not a test of the repository. It writes the files the plan gives to Tasks 1.6, 1.8, 1.11 and
// 1.15 at their paths under src/site/, untracked, runs Vitest on the tree as it then stands, and removes them again.
// It is the showing "with untracked files at their paths" of the issue, made in one process so that nothing is left.
//
//   npx vite-node artifacts/issue-116/run-with-files.mjs <before|after> <one|all> [tasks, as 1.6,1.8,1.11,1.15]
//
// `before` runs the two test files as they are on main at 2dc62db, with the two files this branch adds set aside, so
// that the suite is main's. `after` runs the branch as it is.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { asThePlanGives, legalPageFiles, libraryFiles, renderFile } from '../../tests/unit/plan-files-under-src-site.ts';

const ROOT = process.cwd();
// Where the branch stands on main: "before" is the tree as main has it, with the files placed.
const MAIN = execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], { cwd: ROOT, encoding: 'utf8' }).trim();
const HOLD = join(ROOT, 'artifacts', 'issue-116', 'hold');
const REPORT = join(ROOT, 'artifacts', 'issue-116', 'vitest-report.json');
const RENDER = 'src/site/generator/render.tsx';
/** The two test files the issue is about. */
const THE_TWO = ['tests/unit/typed-text-in-the-head.test.ts', 'tests/unit/client-site-search-rules.test.ts'];
/** The two files this branch adds, which main has not. */
const ADDED = ['tests/unit/generator-files-on-disk.test.ts', 'tests/unit/plan-files-under-src-site.ts'];

const [when, scope, tasksArg] = process.argv.slice(2);
if (when !== 'before' && when !== 'after') throw new Error('the first argument is "before" or "after"');
if (scope !== 'one' && scope !== 'all') throw new Error('the second argument is "one" or "all"');
const tasks = new Set((tasksArg ?? '1.6,1.8,1.11,1.15').split(','));

const ofThePlan = [
  ...(tasks.has('1.6') ? libraryFiles() : []),
  ...(tasks.has('1.15') ? legalPageFiles() : []),
  // The file of Task 1.8 as the tasks given leave it: from Task 1.15 it imports the legal pages (F.1).
  ...(tasks.has('1.8') ? [[RENDER, renderFile(tasks.has('1.15') ? '1.15' : '1.8')], ['src/site/spec/fixtures.ts', asThePlanGives(/^### B\.5 /, 'src/site/spec/fixtures.ts')]] : []),
  ...(tasks.has('1.11') ? [['src/site/generator/project.ts', asThePlanGives(/^### G\.2 /, 'src/site/generator/project.ts')]] : []),
];

const said = [];
const placed = [];
const madeDirs = [];
const saved = [];
const setAside = [];

function place() {
  for (const [path, text] of ofThePlan) {
    const at = join(ROOT, path);
    if (existsSync(at)) {
      said.push(`already there, left alone: ${path}`);
      continue;
    }
    const dirs = [];
    for (let folder = dirname(at); !existsSync(folder); folder = dirname(folder)) dirs.unshift(folder);
    for (const folder of dirs) mkdirSync(folder);
    madeDirs.push(...dirs);
    writeFileSync(at, text);
    placed.push(at);
  }
  said.push(`placed ${placed.length} files: ${placed.map((at) => at.slice(ROOT.length + 1)).join(', ')}`);
}

function restore() {
  const problems = [];
  for (const [path, bytes] of saved) writeFileSync(join(ROOT, path), bytes);
  for (const [from, to] of setAside.reverse()) renameSync(from, to);
  for (const at of placed) if (existsSync(at)) unlinkSync(at);
  // Only a folder this probe made, and only while nothing is in it: on Windows a folder can stay busy for a moment
  // after a process that read it has gone, so each try is given time.
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (const folder of madeDirs.reverse()) {
    try {
      for (let attempt = 0; existsSync(folder); attempt++) {
        if (readdirSync(folder).length !== 0) break;
        try {
          rmdirSync(folder);
        } catch (error) {
          if (attempt >= 40) throw error;
          sleep(100);
        }
      }
    } catch (error) {
      problems.push(`${folder.slice(ROOT.length + 1)} could not be taken away: ${error?.code ?? error}`);
    }
  }
  for (const [path, bytes] of saved) if (!readFileSync(join(ROOT, path)).equals(bytes)) problems.push(`${path} was not put back as it was`);
  for (const at of placed) if (existsSync(at)) problems.push(`${at} is still there`);
  return problems;
}

function counts() {
  const json = JSON.parse(readFileSync(REPORT, 'utf8'));
  const out = { passed: 0, failed: 0, skipped: 0, files: json.testResults.length, failures: [] };
  for (const file of json.testResults) {
    if (!file.assertionResults.length && file.status !== 'passed') {
      out.failed += 1;
      out.failures.push(`${file.name.slice(ROOT.length + 1).replaceAll('\\', '/')}: (the file could not be run): ${(file.message ?? '').split('\n')[0]}`);
    }
    for (const one of file.assertionResults) {
      if (one.status === 'passed') out.passed += 1;
      else if (one.status === 'failed') {
        out.failed += 1;
        out.failures.push(`${file.name.slice(ROOT.length + 1).replaceAll('\\', '/')}: "${[...one.ancestorTitles, one.title].join(' > ')}": ${(one.failureMessages[0] ?? '').split('\n')[0]}`);
      } else out.skipped += 1;
    }
  }
  return out;
}

// Every test file the settings of the runner include on main: each .test.ts under tests/unit and under tests/generated,
// in any folder below them, less `except`.
function suite(except) {
  const out = [];
  const walk = (folder) => {
    if (!existsSync(folder)) return;
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const at = join(folder, entry.name);
      if (entry.isDirectory()) walk(at);
      else if (/\.test\.tsx?$/.test(entry.name)) out.push(at.slice(ROOT.length + 1).replaceAll('\\', '/'));
    }
  };
  walk(join(ROOT, 'tests', 'unit'));
  walk(join(ROOT, 'tests', 'generated'));
  return out.filter((path) => path !== except).sort();
}

try {
  place();
  if (when === 'before') {
    for (const path of THE_TWO) {
      const asMain = execFileSync('git', ['show', `${MAIN}:${path}`], { cwd: ROOT, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
      saved.push([path, readFileSync(join(ROOT, path))]);
      writeFileSync(join(ROOT, path), asMain);
    }
    said.push('the two test files are as they are on main, and the test file this branch adds is left out of the run');
  }
  if (existsSync(REPORT)) unlinkSync(REPORT);
  const files = scope === 'one' ? ['tests/unit/typed-text-in-the-head.test.ts'] : suite(when === 'before' ? 'tests/unit/generator-files-on-disk.test.ts' : null);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  const ran = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', ...files, '--reporter=json', `--outputFile.json=${REPORT}`], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (!existsSync(REPORT)) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const found = counts();
  said.push(`${when}, ${scope === 'one' ? 'tests/unit/typed-text-in-the-head.test.ts' : `the suite, ${files.length} files given`}, tasks ${[...tasks].join(', ')}: ${found.passed} passed | ${found.failed} failed | ${found.skipped} skipped (${found.passed + found.failed + found.skipped}) in ${found.files} files; vitest exit ${ran.status}`);
  for (const failure of found.failures) said.push(`  FAILED ${failure}`);
} catch (error) {
  said.push(`PROBE FAILED: ${error?.stack ?? error}`);
} finally {
  const problems = restore();
  said.push(problems.length ? `NOT PUT BACK: ${problems.join('; ')}` : 'every placed file is removed, and every file of the branch is as it was');
  const status = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
  said.push(`git status --porcelain after the run:\n${status.stdout.trimEnd() || '(clean)'}`);
  console.log(said.join('\n'));
}
