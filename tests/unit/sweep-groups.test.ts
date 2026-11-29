import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Issue #184. `scripts/sweep-groups.mjs` cuts the sweep into groups for CI: one per section type, `rest` and `tools`.
 * It also decides which groups a pull request runs, and it is how the workflow runs one group. The script is run as a
 * tool is run (`plan-tool.test.ts`), because a test cannot import plain JavaScript from `scripts/`.
 *
 * What is held here:
 *
 * - The groups are the folders on disk that hold a layout, then `rest`, then `tools`.
 * - Every test of the sweep is in exactly one group, by what Playwright itself lists for the command of each group. So
 *   nothing is run twice and nothing is left out.
 * - A pull request that changes only files under one `src/site/sections/<type>/` runs that type's group alone; one that
 *   changes nothing the sweep reads runs no group (issue #220); any other change, and a push, runs every group. The
 *   path through git is run on a small repository.
 * - `.github/workflows/ci.yml` runs each command of `npm run check` and of `npm run test:e2e` exactly once over its jobs,
 *   and the sweep through the script alone. It cancels a superseded run of a pull request and never a push to main, it
 *   gives every job a limit of minutes, and what `npm ci` installs is cached (issue #220).
 *
 * Each reading is given a known-bad, as vision.md asks of every check.
 */

const ROOT = process.cwd();
const SCRIPT = 'scripts/sweep-groups.mjs';
const CLI = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const WORKFLOW = join(ROOT, '.github', 'workflows', 'ci.yml');

/** A group as `groups` gives it. */
type Group = { name: string; project: string; pattern?: string; invert?: boolean; args: string[] };

/** The script, run once in a folder with these arguments. What it printed, and how it ended. */
function run(args: string[], cwd = ROOT, input = ''): { status: number | null; out: string } {
  const ran = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', input });
  return { status: ran.status, out: `${ran.stdout}\n${ran.stderr}` };
}

/** The same groups as `groups` gives them. */
const groupsOf = (): Group[] => JSON.parse(run(['groups']).out) as Group[];
const namesOf = (groups: Group[]): string[] => groups.map((one) => one.name);

/** What the script decides, from its one line of JSON. `cwd` is the tree the script reads: the repository, or a scratch tree with fewer types. */
function planned(args: string[], input = '', cwd = ROOT): { groups: string[]; why: string; status: number | null; out: string } {
  const ran = run(['plan', ...args], cwd, input);
  const line = ran.out.split('\n').find((one) => one.startsWith('{"groups"'));
  if (!line) throw new Error(`The script printed no decision:\n${ran.out}`);
  return { ...(JSON.parse(line) as { groups: string[]; why: string }), status: ran.status, out: ran.out };
}

/** A file of changed paths under artifacts/, for `--changed`. The same folder is removed after the tests. */
const FOLDERS: string[] = [];
function changedFiles(paths: string[]): string {
  // `artifacts/` is in no tree to begin with, and is made here so that this file passes alone on a fresh one (issue #232).
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'sweep-groups-'));
  FOLDERS.push(folder);
  const file = join(folder, 'changed.txt');
  writeFileSync(file, `${paths.join('\n')}\n`);
  return file;
}

/**
 * A scratch tree with one layout of one type (`hero/1`) and the script, where every other type has no layout. The
 * repository gives `offers` its layouts in Task 2.2, and each type in turn after it, so a reading that needs a type
 * with no layout is made here and never on the tree on disk.
 */
function treeWithOneType(): string {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'sweep-groups-tree-'));
  FOLDERS.push(folder);
  mkdirSync(join(folder, 'src', 'site', 'sections', 'hero', '1'), { recursive: true });
  mkdirSync(join(folder, 'scripts'), { recursive: true });
  writeFileSync(join(folder, 'src', 'site', 'sections', 'hero', '1', 'index.tsx'), 'export const one = 1;\n');
  writeFileSync(join(folder, 'src', 'site', 'sections', 'hero', '1', 'style.css'), '.s-hero-1 { display: block; }\n');
  writeFileSync(join(folder, SCRIPT), readFileSync(join(ROOT, SCRIPT), 'utf8'));
  return folder;
}

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

// ---------- The groups ----------

describe('the groups of the sweep', () => {
  it('are the section types that have a layout on disk, in the order of their folders, then rest and tools', () => {
    const types = readdirSync(join(ROOT, 'src', 'site', 'sections'), { withFileTypes: true })
      .filter((one) => one.isDirectory())
      .map((one) => one.name)
      .sort();
    // So that this does not pass on an empty folder.
    expect(types.length).toBeGreaterThan(0);
    expect(run(['list']).out.trim().split('\n')).toEqual([...types, 'rest', 'tools']);
    // Each group of a type holds the tests whose title names a layout of that type, and no other.
    const groups = groupsOf();
    for (const type of types) {
      expect(groups.find((one) => one.name === type)).toMatchObject({ project: 'sweep', pattern: `\\b${type}-\\d+\\b`, invert: false });
    }
    expect(groups.find((one) => one.name === 'rest')).toMatchObject({ project: 'sweep', pattern: `\\b(?:${types.join('|')})-\\d+\\b`, invert: true });
    expect(groups.find((one) => one.name === 'tools')).toMatchObject({ project: 'tools' });
  });

  it('give Playwright a pattern that is not tied to the start of the title, which it reads after the path of the file', () => {
    for (const group of groupsOf()) if (group.pattern) expect(group.pattern.startsWith('^'), group.name).toBe(false);
  });
});

// ---------- Every test in exactly one group, by a listing of Playwright ----------

/** The title of every test of the sweep as its grep reads it: the path of its file, then its titles. */
function sweepTitles(args: string[]): string[] {
  const ran = spawnSync(process.execPath, [CLI, 'test', '--project=sweep', '--list', '--reporter=json', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const start = ran.stdout.indexOf('{\n  "config"');
  if (ran.status !== 0 || start === -1) throw new Error(`playwright --list ${args.join(' ')} ended with ${ran.status}:\n${ran.stdout.slice(0, 2000)}\n${ran.stderr.slice(0, 2000)}`);
  const report = JSON.parse(ran.stdout.slice(start)) as { suites: Suite[] };
  const titles: string[] = [];
  const walk = (suite: Suite, path: string[]): void => {
    // The suite of a file is titled with the file's path from the test folder, as the grep of Playwright reads it.
    const own = [...path, suite.title];
    for (const child of suite.suites ?? []) walk(child, own);
    for (const spec of suite.specs ?? []) for (const _ of spec.tests ?? []) titles.push([...own, spec.title].join(' '));
  };
  for (const suite of report.suites) walk(suite, []);
  return titles;
}
type Suite = { title: string; type?: string; suites?: Suite[]; specs?: { title: string; tests?: unknown[] }[] };

/**
 * The limit of a reading that makes Playwright list a group of the sweep (issue #312, item 26). A listing loads every spec
 * of the sweep, and through each the catalog with every layout: about 3.6 s at two workers on a fast machine. Under the
 * load of the whole unit suite the listing of the group `rest` ran past the 60 s Vitest gives a test, and on 2026-11-29, at
 * eight workers with another run on the same machine, a listing was still not made after 22 minutes. The limit is a ceiling
 * and not a wait: the listing ends when it is made.
 */
const LISTING_TIMEOUT = 180_000;

/** The groups whose pattern holds a test of this title. */
const holding = (groups: Group[], title: string): string[] =>
  groups.filter((one) => (one.pattern ? (one.invert ? !new RegExp(one.pattern, 'gi').test(title) : new RegExp(one.pattern, 'gi').test(title)) : false)).map((one) => one.name);

/** How many titles of the sweep the script says the group holds: those whose group it is. */
const saidToHold = (group: Group, groups: Group[], all: string[]): number => all.filter((title) => holding(groups, title).includes(group.name)).length;

/**
 * What is wrong with what Playwright lists for the command of one group, as a report says it: the count it lists beside
 * the number of titles of the sweep that the script says the group holds. Nothing wrong gives an empty list. `group` is
 * the group whose command was run and `groups` is the script as it gives the groups; a known-bad runs another's command.
 */
function wrongInGroup(group: Group, listed: number, groups: Group[], all: string[]): string[] {
  const said = saidToHold(group, groups, all);
  return listed === said ? [] : [`Playwright lists ${listed} tests for the command of the group ${group.name}, and the script says the group holds ${said}.`];
}

describe('every test of the sweep is in exactly one group', () => {
  const groups = groupsOf().filter((one) => one.project === 'sweep');
  /** The titles of the whole sweep, listed once for every test of this block. */
  let all: string[] = [];
  // Issue #232: the body of a `describe` runs no listing. One loads every spec of the sweep, so it costs about 3 s on the
  // runner of CI and grows with every batch of layouts (fivefold with the ten themes of PR #182). Here the limit of a hook
  // holds it; in the body of a `describe` it ran before any test was timed.
  beforeAll(() => {
    all = sweepTitles([]);
  }, LISTING_TIMEOUT);

  it('lists the sweep, and finds tests there', () => {
    // So that what follows does not pass on nothing.
    expect(all.length).toBeGreaterThan(50);
    expect(new Set(all).size).toBe(all.length);
  });

  it('puts each test in one group of the sweep alone: none in no group, and none in two', () => {
    const lost = all.filter((title) => holding(groups, title).length === 0);
    const twice = all.filter((title) => holding(groups, title).length > 1);
    expect(lost, 'tests in no group').toEqual([]);
    expect(twice, 'tests in two groups').toEqual([]);
    // So the counts the script gives the groups add up to the count of the whole sweep. Each group's test below holds what
    // Playwright lists for its command to that count, so the listings add up to the whole sweep too, though no test keeps
    // a sum from another (issue #232).
    expect(groups.reduce((sum, one) => sum + saidToHold(one, groups, all), 0)).toBe(all.length);
  });

  // Issue #232. One listing per test. One test used to list every group in sequence, and ran at 59 s against the limit of
  // 60 s on the runner of CI (114 layouts), because each listing loads the whole sweep, whichever group it reads. Now each
  // test holds one listing, about 3 s, however many groups and layouts there are. Issue #312: the limit of each is
  // LISTING_TIMEOUT, the time one listing takes on a slow machine, and no longer 60 s.
  it.each(groups)(
    '$name: is what Playwright itself lists for the command of the group, as many tests as the script says the group holds',
    (group) => {
      const listed = sweepTitles([...group.args.slice(1)]);
      expect(wrongInGroup(group, listed.length, groups, all)).toEqual([]);
    },
    LISTING_TIMEOUT,
  );

  it('fails, and names the group, when the command of one group is given the pattern of another', () => {
    // Known-bad for the reading above: a scratch copy of the groups where hero is given the pattern of another group, and
    // with it the command of that group. Playwright is run once, with that command.
    const hero = groups.find((one) => one.name === 'hero');
    if (!hero) throw new Error('This tree has no group hero, so the known-bad has no group to give the pattern of another.');
    // A group that holds another number of tests than hero does, so that the reading has a difference to report.
    const other = groups.find((one) => saidToHold(one, groups, all) !== saidToHold(hero, groups, all));
    if (!other) throw new Error('Every group holds as many tests as hero, so the known-bad has no group of another count.');
    const given: Group = { ...hero, pattern: other.pattern, invert: other.invert, args: other.args };
    const listed = sweepTitles([...given.args.slice(1)]);
    expect(wrongInGroup(given, listed.length, groups, all)).toEqual([expect.stringContaining(`Playwright lists ${listed.length} tests for the command of the group hero`)]);
    // The same count is right for the other group, whose command it is: the reading fails for that one group and for no other.
    expect(wrongInGroup(other, listed.length, groups, all)).toEqual([]);
  }, LISTING_TIMEOUT);

  it('names the groups of a title, and a title that names no layout is in the rest', () => {
    const which = (title: string): string[] => run(['which', title]).out.trim().split('\n');
    // A test that names a layout in the middle of its title belongs to that layout's type.
    expect(which('the reading of what is hidden reports header-1 with its rules taken away')).toEqual(['header']);
    expect(which('hero-1 on sunlit, default wording: no sideways scroll')).toEqual(['hero']);
    expect(which('the sweep itself reports a layout known to overflow')).toEqual(['rest']);
    // Known-bad: a title that names layouts of two types is in both groups and in no other, so it is never lost.
    expect(which('footer-1 and contact-1 on a page')).toEqual(['contact', 'footer']);
    // Known-bad: a type with no layout on disk has no group, so a test that names one is in the rest until it has.
    // Read on a scratch tree with hero alone: on the tree on disk, offers has its layouts since Task 2.2.
    expect(run(['which', 'offers-1 on sunlit'], treeWithOneType()).out.trim().split('\n')).toEqual(['rest']);
    // Known-bad: the pattern is not tied to the start of the title, where Playwright puts the file's path.
    expect(which('sweep/layouts.spec.ts header-1 on sunlit')).toEqual(['header']);
  });
});

// ---------- Which groups a pull request runs ----------

describe('which groups CI runs', () => {
  const every = namesOf(groupsOf());

  it('every group on a push, whatever changed', () => {
    const plan = planned(['--event', 'push', '--changed', changedFiles(['src/site/sections/hero/1/style.css'])]);
    expect(plan.groups).toEqual(every);
    expect(plan.why).toContain('The event is push.');
  });

  it('the group of one section type alone, when every changed file is under its folder', () => {
    const plan = planned(['--event', 'pull_request', '--changed', changedFiles(['src/site/sections/hero/1/style.css', 'src/site/sections/hero/1/index.tsx'])]);
    expect(plan.groups).toEqual(['hero']);
    expect(plan.why).toContain('Every one of the 2 changed files is under src/site/sections/hero/.');
    // It says what it does not run.
    for (const name of every.filter((one) => one !== 'hero')) expect(plan.why).toContain(name);
  });

  it('every group on a pull request that changes anything else, and says why', () => {
    const cases: [name: string, paths: string[]][] = [
      ['two section types', ['src/site/sections/hero/1/style.css', 'src/site/sections/faq/2/style.css']],
      ['a layout and a test', ['src/site/sections/hero/1/style.css', 'tests/sweep/layouts.spec.ts']],
      ['the folder of a type itself', ['src/site/sections/hero']],
      ['a file directly under the sections folder', ['src/site/sections/README.md']],
      ['nothing under the sections folder', ['plan.md', '.github/workflows/ci.yml']],
    ];
    for (const [name, paths] of cases) {
      const plan = planned(['--event', 'pull_request', '--changed', changedFiles(paths)]);
      expect(plan.groups, name).toEqual(every);
      expect(plan.why, name).toContain('they are not all under one folder');
    }
    // Known-bad: a type that has no layout on disk has no group, so a change under its folder is not all under one folder
    // that has one. Read on a scratch tree with hero alone: on the tree on disk, offers has its layouts since Task 2.2.
    const lone = planned(['--event', 'pull_request', '--changed', changedFiles(['src/site/sections/offers/1/style.css'])], '', treeWithOneType());
    expect(lone.groups).toEqual(['hero', 'rest', 'tools']);
    expect(lone.why).toContain('they are not all under one folder');
    // Known-bad: the one decision that is not the whole sweep needs both that it is a pull request and one type's folder.
    expect(planned(['--event', 'push', '--changed', changedFiles(['src/site/sections/hero/1/style.css'])]).groups).toEqual(every);
  });

  it('every group on a pull request with no changed file, and when the changed files were not given', () => {
    const none = planned(['--event', 'pull_request', '--changed', changedFiles([])]);
    expect(none.groups).toEqual(every);
    expect(none.why).toContain('No file differs');
    const unknown = planned(['--event', 'pull_request']);
    expect(unknown.groups).toEqual(every);
    expect(unknown.why).toContain('were not given');
  });

  it('writes the groups to the output file, as a workflow reads them', () => {
    const file = changedFiles(['src/site/sections/faq/1/style.css']);
    const output = join(dirname(file), 'output.txt');
    const ran = run(['plan', '--event', 'pull_request', '--changed', file, '--output', output]);
    expect(ran.status).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe('groups=["faq"]\n');
  });

  it('no group at all when no changed file is one the sweep reads, and it says why on one line', () => {
    const cases: [name: string, paths: string[]][] = [
      ['the plan alone', ['plan.md']],
      ['a page of the owner', ['src/pages/Home.tsx', 'content/site.ts']],
      ['the admin panel', ['src/admin/Inbox.tsx']],
      ['a test of the builder', ['tests/unit/design.test.ts']],
      ['another workflow', ['.github/workflows/other.yml']],
    ];
    for (const [name, paths] of cases) {
      const plan = planned(['--event', 'pull_request', '--changed', changedFiles(paths)]);
      expect(plan.groups, name).toEqual([]);
      expect(plan.why, name).toContain(`None of the ${paths.length} changed files is one the sweep reads`);
      expect(plan.why, name).toContain('CI runs no group of the sweep. A push to main runs them all.');
      // The summary of the `groups` job says it in one line.
      expect(plan.why, name).not.toContain('\n');
    }
    // The reason names every path the sweep reads.
    const said = planned(['--event', 'pull_request', '--changed', changedFiles(['README.md'])]).why;
    for (const path of [
      'src/site/**',
      'src/shared/preview/**',
      'tests/sweep/**',
      'tests/helpers/**',
      'tests/fixtures/**',
      'tests/tools/**',
      'public/**',
      'scripts/sweep-groups.mjs',
      'package.json',
      'package-lock.json',
      'vite.config.*',
      'playwright.config.*',
      'tsconfig*.json',
      '.github/workflows/ci.yml',
    ]) {
      expect(said, path).toContain(path);
    }
    // The reason names `public/**` whole and the specs of `tools`, and no longer the fonts alone.
    expect(said).not.toContain('public/fonts/**');
    // Known-bad, each path alone and beside a file the sweep does not read: the groups it gives are named here. A file
    // that every group reads, as a shared stylesheet, gives every group. The specs of `tools` are run by the `tools`
    // group of the sweep and by no other job of CI, so a change under tests/tools/ gives every group, and `tools` among
    // them. A placeholder photo is read from `public/` by the generator, as the fonts are, and gives every group too.
    // A list without `tests/tools/**` and without the rest of `public/` planned no group for either (review of #221).
    const gives: [path: string, groups: string[]][] = [
      ['src/site/themes.ts', every],
      ['src/shared/preview/PreviewFrame.tsx', every],
      ['tests/sweep/layouts.spec.ts', every],
      ['tests/helpers/serve.ts', every],
      ['tests/helpers/vite.ts', every],
      ['tests/helpers/page.ts', every],
      ['tests/fixtures/pages/nav.html', every],
      ['tests/fixtures/input.ts', every],
      ['tests/tools/gallery.spec.ts', every],
      ['tests/tools/sheets.spec.ts', every],
      ['scripts/sweep-groups.mjs', every],
      ['public/fonts/x.woff2', every],
      ['public/placeholders/placeholder-square-480.webp', every],
      ['public/_headers', every],
      ['package.json', every],
      ['package-lock.json', every],
      ['vite.config.ts', every],
      ['playwright.config.ts', every],
      ['tsconfig.json', every],
      ['tsconfig.node.json', every],
      ['.github/workflows/ci.yml', every],
    ];
    for (const [path, groups] of gives) {
      expect(planned(['--event', 'pull_request', '--changed', changedFiles([path])]).groups, `${path} alone`).toEqual(groups);
      expect(planned(['--event', 'pull_request', '--changed', changedFiles([path, 'README.md'])]).groups, `${path} beside README.md`).toEqual(groups);
    }
    // Said apart, as the review of #221 asks: a spec of `tools` alone gives the group `tools`, and a file under
    // `public/` alone gives every group.
    expect(planned(['--event', 'pull_request', '--changed', changedFiles(['tests/tools/sheets.spec.ts'])]).groups).toContain('tools');
    expect(planned(['--event', 'pull_request', '--changed', changedFiles(['public/placeholders/placeholder-square-480.webp'])]).groups).toEqual(every);
    // A name without a folder is read at any depth, so that nothing is left out.
    for (const path of ['tools/vite.config.ts', 'apps/playwright.config.ts', 'client/tsconfig.app.json', 'site/package.json']) {
      expect(planned(['--event', 'pull_request', '--changed', changedFiles([path])]).groups, path).toEqual(every);
    }
    // Known-bad: a push runs every group, whatever changed, so main never goes without its sweep.
    expect(planned(['--event', 'push', '--changed', changedFiles(['README.md'])]).groups).toEqual(every);
    // And where the workflow reads the groups there is an empty list, so that no job of the matrix starts.
    const file = changedFiles(['README.md']);
    const output = join(dirname(file), 'output-none.txt');
    expect(run(['plan', '--event', 'pull_request', '--changed', file, '--output', output]).status).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe('groups=[]\n');
  });

  it('refuses a group that is not one, and names the groups there are', () => {
    // On a scratch tree with hero alone, so that "offers" is no group there whichever layouts the tree on disk holds.
    const ran = run(['run', 'offers'], treeWithOneType());
    expect(ran.status).not.toBe(0);
    expect(ran.out).toContain('"offers" is no group of the sweep');
  });

  it('reads what a pull request changed from git, on a small repository', () => {
    mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
    const folder = mkdtempSync(join(ROOT, 'artifacts', 'sweep-groups-repo-'));
    FOLDERS.push(folder);
    const git = (...args: string[]) => spawnSync('git', args, { cwd: folder, encoding: 'utf8' });
    const commit = (message: string) => git('-c', 'user.name=test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', message);
    // A repository with one layout of hero, and the script itself.
    mkdirSync(join(folder, 'src', 'site', 'sections', 'hero', '1'), { recursive: true });
    mkdirSync(join(folder, 'scripts'), { recursive: true });
    writeFileSync(join(folder, 'src', 'site', 'sections', 'hero', '1', 'index.tsx'), 'export const one = 1;\n');
    writeFileSync(join(folder, 'src', 'site', 'sections', 'hero', '1', 'style.css'), '.s-hero-1 { display: block; }\n');
    writeFileSync(join(folder, SCRIPT), readFileSync(join(ROOT, SCRIPT), 'utf8'));
    expect(git('init', '-q', '-b', 'main').status).toBe(0);
    git('add', '-A');
    expect(commit('the base').status).toBe(0);
    // What a checkout with the whole history knows of the branch a pull request is built on.
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const planHere = () => {
      const ran = spawnSync(process.execPath, [SCRIPT, 'plan', '--event', 'pull_request', '--base', 'main'], { cwd: folder, encoding: 'utf8' });
      return JSON.parse(ran.stdout.split('\n').find((one) => one.startsWith('{"groups"')) ?? '{}') as { groups: string[]; why: string };
    };
    // Known-bad: nothing changed since the base, so the whole sweep runs.
    expect(planHere().groups).toEqual(['hero', 'rest', 'tools']);
    // Only a file under the layout's folder: that type's group alone.
    writeFileSync(join(folder, 'src', 'site', 'sections', 'hero', '1', 'style.css'), '.s-hero-1 { display: grid; }\n');
    git('add', '-A');
    expect(commit('the layout').status).toBe(0);
    expect(planHere()).toMatchObject({ groups: ['hero'] });
    // And then a file outside it: every group.
    writeFileSync(join(folder, 'README.md'), 'A change outside the folder of the type.\n');
    git('add', '-A');
    expect(commit('outside').status).toBe(0);
    expect(planHere().groups).toEqual(['hero', 'rest', 'tools']);
  });
});

// ---------- The workflow ----------

/** Every command the workflow runs, in order: what follows `- run:` on a line of it. */
const commandsOf = (workflow: string): string[] => [...workflow.matchAll(/^\s*- run: (.+)$/gm)].map((found) => found[1]!.trim().replace(/^"(.*)"$/, '$1'));

/** The lines of the block of a top-level key of the workflow, comments and empty lines left out. Nothing when the key is not there. */
function topBlock(workflow: string, key: string): string[] | null {
  const lines = workflow.split('\n');
  const at = lines.indexOf(`${key}:`);
  if (at === -1) return null;
  const end = lines.findIndex((line, i) => i > at && /^[^\s#]/.test(line));
  return lines.slice(at + 1, end === -1 ? undefined : end).filter((line) => line.trim() !== '' && !/^\s*#/.test(line));
}

/** The jobs of the workflow, in its order: the name of each key under `jobs:`, and the lines of its block, comments left out. */
function jobsOf(workflow: string): { name: string; lines: string[] }[] {
  const lines = workflow.split('\n');
  const start = lines.indexOf('jobs:');
  const jobs: { name: string; lines: string[] }[] = [];
  for (const line of start === -1 ? [] : lines.slice(start + 1)) {
    // A key of the first level under `jobs:` opens a job. The block of a job runs to the next one, or to a key of the workflow.
    const key = /^ {2}([\w-]+):\s*$/.exec(line);
    if (key) jobs.push({ name: key[1]!, lines: [] });
    else if (/^[^\s#]/.test(line)) break;
    else if (jobs.length > 0 && line.trim() !== '' && !/^\s*#/.test(line)) jobs.at(-1)!.lines.push(line);
  }
  return jobs;
}

/**
 * What is wrong with the text of the workflow, as a report says it. Nothing wrong gives an empty list. Each command of
 * `check` and of `test:e2e` in package.json is run exactly once over all the jobs; the sweep runs through the script
 * and by no other command; no job may go on after a failure; every group runs when another one fails (issue #184).
 * A superseded run of a pull request is cancelled and a push to main never; no job runs for ever; what `npm ci`
 * installs is cached (issue #220).
 */
function wrongIn(workflow: string): string[] {
  const wrong: string[] = [];
  const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts as Record<string, string>;
  // `npm run check` runs the sweep in sequence on a machine (`npm run test:sweep`). In CI the sweep runs through the script.
  const check = scripts['check']!.split(' && ');
  const inSequence = check.filter((one) => one !== 'npm run test:sweep');
  if (inSequence.length === check.length) wrong.push('"npm run check" no longer runs "npm run test:sweep", so it no longer runs everything on a machine.');
  const wanted = [...inSequence, 'npm run test:e2e'];
  const commands = commandsOf(workflow);
  for (const command of wanted) {
    const times = commands.filter((one) => one === command).length;
    if (times !== 1) wrong.push(`"${command}" is run ${times} times over the jobs of the workflow, and must be run once.`);
  }
  if (commands.includes('npm run check')) wrong.push('The workflow runs "npm run check", which runs the sweep in one job and in sequence.');
  for (const command of commands) {
    const sweep = command.includes('playwright test') || /(^|\s)npm run test:sweep(\s|$)/.test(command);
    if (sweep && !command.startsWith('node scripts/sweep-groups.mjs run')) wrong.push(`"${command}" runs the sweep in another way than through scripts/sweep-groups.mjs.`);
  }
  if (commands.filter((one) => one.startsWith('node scripts/sweep-groups.mjs run')).length !== 1) wrong.push('No job runs a group of the sweep through "node scripts/sweep-groups.mjs run".');
  if (/continue-on-error:\s*true/.test(workflow)) wrong.push('A job goes on after a failure (continue-on-error: true), so the run can be green with a job that failed.');
  if (!/^\s*fail-fast: false\s*$/m.test(workflow)) wrong.push('The matrix of the sweep has no "fail-fast: false", so one failure stops the other groups.');
  // Issue #220: two pushes to one branch leave one workflow, and a push to main is never cancelled.
  const concurrency = topBlock(workflow, 'concurrency');
  if (concurrency === null) wrong.push('The workflow has no top-level "concurrency", so two pushes to one branch run two workflows.');
  else {
    if (!concurrency.includes('  group: ci-${{ github.event.pull_request.number || github.ref }}')) {
      wrong.push('The concurrency group does not name the pull request or the branch (github.event.pull_request.number || github.ref).');
    }
    if (!concurrency.includes(`  cancel-in-progress: \${{ github.event_name == 'pull_request' }}`)) {
      wrong.push('"cancel-in-progress" is not true for a pull request alone: a push to main could be cancelled, or a superseded run would go on.');
    }
  }
  // Issue #220: no job runs for ever, and what `npm ci` installs is cached.
  const jobs = jobsOf(workflow);
  if (jobs.length === 0) wrong.push('The workflow has no job under "jobs:".');
  for (const { name, lines } of jobs) {
    const limit = /^\s*timeout-minutes: (\d+)\s*$/.exec(lines.find((line) => /^\s*timeout-minutes:/.test(line)) ?? '');
    if (!limit) wrong.push(`The job ${name} has no "timeout-minutes", so it can run for ever.`);
    else if (Number(limit[1]) < 1) wrong.push(`The job ${name} has "timeout-minutes: ${limit[1]}", and a job needs at least one minute.`);
    else if (Number(limit[1]) > 25) wrong.push(`The job ${name} may run ${limit[1]} minutes, and no job may run for more than 25.`);
    if (lines.some((line) => /^\s*- run: npm ci\s*$/.test(line)) && !lines.some((line) => /^\s*cache: npm\s*$/.test(line))) {
      wrong.push(`The job ${name} runs "npm ci" without "cache: npm" on actions/setup-node, so every run installs from nothing.`);
    }
  }
  // The plan gives this file as a block, and the readers of the plan take a line of a block that starts with "# " for a heading.
  const comment = workflow.split('\n').find((line) => /^# /.test(line));
  if (comment !== undefined) wrong.push(`A line of the workflow starts with "# ", which the readers of plan.md take for a heading: "${comment.slice(0, 60)}".`);
  return wrong;
}

describe('.github/workflows/ci.yml', () => {
  const workflow = readFileSync(WORKFLOW, 'utf8');

  it('runs each command of npm run check and of npm run test:e2e exactly once over its jobs, and the sweep through the script alone', () => {
    expect(wrongIn(workflow)).toEqual([]);
  });

  it('names every job the sweep has a matrix on, and no step runs the whole sweep in sequence', () => {
    expect(workflow).toMatch(/matrix:\s*\n\s*group: \$\{\{ fromJSON\(needs\.groups\.outputs\.groups\) \}\}/);
    // Known-bad: the readings report a workflow that lacks a command, runs one twice, and lets a job go on after a failure.
    expect(wrongIn(workflow.replace(/^\s*- run: npm run lint\n/m, ''))).toEqual(['"npm run lint" is run 0 times over the jobs of the workflow, and must be run once.']);
    expect(wrongIn(workflow.replace(/^\s*- run: npm run test:e2e\n/m, (line) => `${line}${line}`))).toEqual(['"npm run test:e2e" is run 2 times over the jobs of the workflow, and must be run once.']);
    expect(wrongIn(workflow.replace(/^\s*- run: npm run test\n/m, '      - run: npm run check\n'))).toEqual(
      expect.arrayContaining([
        '"npm run test" is run 0 times over the jobs of the workflow, and must be run once.',
        'The workflow runs "npm run check", which runs the sweep in one job and in sequence.',
      ]),
    );
    expect(wrongIn(workflow.replace('node scripts/sweep-groups.mjs run "${{ matrix.group }}"', 'npx playwright test --project=sweep'))).toEqual(
      expect.arrayContaining([
        '"npx playwright test --project=sweep" runs the sweep in another way than through scripts/sweep-groups.mjs.',
        'No job runs a group of the sweep through "node scripts/sweep-groups.mjs run".',
      ]),
    );
    expect(wrongIn(workflow.replace('      - run: npm run lint\n', '      - continue-on-error: true\n      - run: npm run lint\n'))).toEqual(
      expect.arrayContaining(['A job goes on after a failure (continue-on-error: true), so the run can be green with a job that failed.']),
    );
    expect(wrongIn(workflow.replace('fail-fast: false', 'fail-fast: true'))).toEqual(['The matrix of the sweep has no "fail-fast: false", so one failure stops the other groups.']);
    // Known-bad: a comment at the start of a line is a heading to the readers of the plan, which give this file as a block.
    expect(wrongIn(workflow.replace('jobs:\n', 'jobs:\n# A comment at the start of a line\n'))).toEqual(
      expect.arrayContaining(['A line of the workflow starts with "# ", which the readers of plan.md take for a heading: "# A comment at the start of a line".']),
    );
  });

  it('cancels a superseded run of one pull request and never a push to main, and gives every job a limit and a cache', () => {
    expect(jobsOf(workflow).map((one) => one.name)).toEqual(['groups', 'check', 'sweep']);
    // The limits as they are read from the runs of main (issue #220).
    expect(jobsOf(workflow).map((one) => [one.name, /^\s*timeout-minutes: (\d+)$/m.exec(one.lines.join('\n'))?.[1]])).toEqual([
      ['groups', '25'],
      ['check', '25'],
      ['sweep', '17'],
    ]);
    // Known-bad: no concurrency at all, so two pushes to one branch run two workflows to their end.
    expect(wrongIn(workflow.replace(/^concurrency:\n(?:\x20{2}.*\n)+\n/m, ''))).toEqual(['The workflow has no top-level "concurrency", so two pushes to one branch run two workflows.']);
    // Known-bad: cancelled whatever the event, so a push to main could be cancelled.
    const cancel = "cancel-in-progress: ${{ github.event_name == 'pull_request' }}";
    expect(workflow).toContain(cancel);
    expect(wrongIn(workflow.replace(cancel, 'cancel-in-progress: true'))).toEqual([
      expect.stringContaining('"cancel-in-progress" is not true for a pull request alone'),
    ]);
    // Known-bad: cancelled never, so a superseded run of a pull request goes on.
    expect(wrongIn(workflow.replace(cancel, 'cancel-in-progress: false'))).toEqual([
      expect.stringContaining('"cancel-in-progress" is not true for a pull request alone'),
    ]);
    // Known-bad: a group that names the branch alone.
    const group = 'group: ci-${{ github.event.pull_request.number || github.ref }}';
    expect(workflow).toContain(group);
    expect(wrongIn(workflow.replace(group, 'group: ci-${{ github.ref }}'))).toEqual([expect.stringContaining('The concurrency group does not name the pull request or the branch')]);
    // Known-bad: a job with no limit, one with no minute, and one that may run for an hour.
    expect(workflow).toContain('    timeout-minutes: 25\n');
    expect(wrongIn(workflow.replace('    timeout-minutes: 25\n', ''))).toEqual(['The job groups has no "timeout-minutes", so it can run for ever.']);
    expect(wrongIn(workflow.replace('    timeout-minutes: 25\n', '    timeout-minutes: 0\n'))).toEqual([
      'The job groups has "timeout-minutes: 0", and a job needs at least one minute.',
    ]);
    expect(wrongIn(workflow.replace('    timeout-minutes: 25\n', '    timeout-minutes: 60\n'))).toEqual([
      'The job groups may run 60 minutes, and no job may run for more than 25.',
    ]);
    expect(wrongIn(workflow.replace('    timeout-minutes: 17\n', '    timeout-minutes: 30\n'))).toEqual([
      'The job sweep may run 30 minutes, and no job may run for more than 25.',
    ]);
    // Known-bad: a job that installs from nothing. The cache line of the sweep is the last one.
    const withoutCache = workflow.replace(/(\n\x20{2}sweep:[\s\S]*?)\x20{10}cache: npm\n/, '$1');
    expect(withoutCache).not.toBe(workflow);
    expect(wrongIn(withoutCache)).toEqual(['The job sweep runs "npm ci" without "cache: npm" on actions/setup-node, so every run installs from nothing.']);
  });
});
