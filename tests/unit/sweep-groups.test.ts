import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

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
 * - A pull request that changes only files under one `src/site/sections/<type>/` runs that type's group alone; any other
 *   change, and a push, runs every group. The path through git is run on a small repository.
 * - `.github/workflows/ci.yml` runs each command of `npm run check` and of `npm run test:e2e` exactly once over its jobs,
 *   and the sweep through the script alone.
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

/** The groups whose pattern holds a test of this title. */
const holding = (groups: Group[], title: string): string[] =>
  groups.filter((one) => (one.pattern ? (one.invert ? !new RegExp(one.pattern, 'gi').test(title) : new RegExp(one.pattern, 'gi').test(title)) : false)).map((one) => one.name);

describe('every test of the sweep is in exactly one group', () => {
  const groups = groupsOf().filter((one) => one.project === 'sweep');
  const all = sweepTitles([]);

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
  });

  it('is what Playwright itself lists for the command of each group, and the groups add up to the whole sweep', () => {
    let sum = 0;
    for (const group of groups) {
      const listed = sweepTitles([...group.args.slice(1)]);
      sum += listed.length;
      expect(listed.length, group.name).toBe(all.filter((title) => holding(groups, title).includes(group.name)).length);
    }
    expect(sum).toBe(all.length);
  });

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

  it('refuses a group that is not one, and names the groups there are', () => {
    // On a scratch tree with hero alone, so that "offers" is no group there whichever layouts the tree on disk holds.
    const ran = run(['run', 'offers'], treeWithOneType());
    expect(ran.status).not.toBe(0);
    expect(ran.out).toContain('"offers" is no group of the sweep');
  });

  it('reads what a pull request changed from git, on a small repository', () => {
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

/**
 * What is wrong with the text of the workflow, as a report says it. Nothing wrong gives an empty list. Each command of
 * `check` and of `test:e2e` in package.json is run exactly once over all the jobs; the sweep runs through the script
 * and by no other command; no job may go on after a failure; and every group runs when another one fails.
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
});
