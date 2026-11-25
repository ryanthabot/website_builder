import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
// The scratch copies go inside the repository, in a folder git ignores, so that they find the installed packages.
// Each is a new folder, and each is removed after the test.
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx vitest" runs when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

// Issue #27. Appendix B of plan.md gives the wording for a test or a blank design (B.5) and says it "fills every
// field from the rules". It filled five fields past the limit of their own rule, so the validation of B.3 refused
// what it built. Tasks 1.8 and 1.9 build on that wording, and `src/site/spec/fixtures.ts` is not in the repository
// yet. So the wording is checked where it is written: the code the plan gives for Appendix A and B is copied into a
// scratch folder, as plan-tasks-1-2-to-1-5.test.ts does, and a test is run there. The blocks are found by their
// headings, not by line number, so that editing the plan does not break this.

const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** The first TypeScript block under a heading, as the plan gives it, and the line of the plan its first line is on. */
function codeBlock(heading: RegExp): { body: string; line: number } {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  const lines = PLAN.slice(start + 1, end === -1 ? undefined : end);
  const open = lines.findIndex((line) => /^```ts\s*$/.test(line));
  if (open === -1) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  const close = lines.findIndex((line, at) => at > open && line.startsWith('```'));
  if (close === -1) throw new Error(`A code block of plan.md is not closed: ${heading}.`);
  return { body: `${lines.slice(open + 1, close).join('\n')}\n`, line: start + open + 3 };
}

/** A file as the plan gives it, and the line of the plan it starts on. */
type FromPlan = { body: string; line: number };

/** The files the plan gives that the wording of B.5 needs to run. Appendix A is the design, which they read. */
const FROM_PLAN = [
  ['src/site/spec/design.ts', /^## Appendix A: /],
  ['src/site/spec/content.ts', /^### B\.1 /],
  ['src/site/spec/schema.ts', /^### B\.2 /],
  ['src/site/spec/validate.ts', /^### B\.3 /],
  ['src/site/spec/samples.ts', /^### B\.4 /],
  ['src/site/spec/fixtures.ts', /^### B\.5 /],
] as const;

/** The files of Appendix A and B that the repository has. `fixtures.ts` is made by Task 1.8. */
const IN_THE_REPOSITORY = [
  'src/site/spec/design.ts',
  'src/site/spec/content.ts',
  'src/site/spec/schema.ts',
  'src/site/spec/validate.ts',
  'src/site/spec/samples.ts',
] as const;

const SIZES = ['default', 'long', 'min', 'many'] as const;

// The test that runs in a scratch folder. It has no template literal of its own, so it can sit inside one.

const FIXTURES_TEST = 'tests/unit/fixtures-valid.test.ts';
const FIXTURES_TEST_SOURCE = `
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { FixtureSize } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';

const SIZES: FixtureSize[] = ['default', 'long', 'min', 'many'];

/** A design with the given section types, one section each. */
const designOf = (types: readonly SectionType[]): Design => ({
  v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: types.map((type) => ({ id: type, type, layout: 1 })),
});

/** What is at a path such as "facts.0.value". */
const valueAt = (root: unknown, path: string): unknown =>
  path.split('.').reduce((at, key) => (at as Record<string, unknown> | null | undefined)?.[key], root);

/** What B.3 reports on the wording B.5 builds, each issue with the value it is about. */
const issuesOf = (design: Design, size: FixtureSize): string[] => {
  const content = buildFixtureContent(design, size);
  return validateContent(content, design).map((i) => {
    const root = i.sectionId === 'site' ? content.site : content.sections[i.sectionId];
    return i.code + ' ' + i.sectionId + ':' + i.path + ' ' + JSON.stringify(valueAt(root, i.path)) + ' ' + i.message;
  });
};

describe('the wording B.5 builds', () => {
  const every = designOf(SECTION_TYPES);
  for (const size of SIZES) {
    it('has nothing wrong with it on a site with every section type: ' + size, () => {
      const issues = issuesOf(every, size);
      console.log('ISSUES ' + size + ' ' + issues.length);
      expect(issues).toEqual([]);
    });
  }
  for (const type of SECTION_TYPES) {
    for (const size of SIZES) {
      it('has nothing wrong with it on a ' + type + ' section: ' + size, () => {
        const design = designOf([type]);
        expect(issuesOf(design, size)).toEqual([]);
      });
    }
  }
});
`;

/** The names of the tests above, as the run reports them. */
const onEverySite = (size: string): string => `the wording B.5 builds has nothing wrong with it on a site with every section type: ${size}`;
const onOneType = (type: string, size: string): string => `the wording B.5 builds has nothing wrong with it on a ${type} section: ${size}`;

/** The tests and settings a scratch folder holds besides the plan's files. */
const BESIDES: Map<string, FromPlan> = new Map([
  [FIXTURES_TEST, { body: FIXTURES_TEST_SOURCE, line: 0 }],
  ['vitest.config.ts', { body: readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'), line: 0 }],
]);

// What the runs said. It is filled in once, before the tests.

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; failures: Failure[] };

const SAID: { fromPlan: Map<string, FromPlan>; files: TestFile[]; issues: Record<string, number> } = {
  fromPlan: new Map(),
  files: [],
  issues: {},
};

// The scratch folders, each removed after the test. The first holds the plan's files exactly as the plan gives them.
const FOLDERS: string[] = [];

/** A new, empty scratch folder. */
function newScratch(): string {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-appendix-b-'));
  FOLDERS.push(folder);
  return folder;
}

/** Writes files into a folder, making the folders they need. */
function writeInto(folder: string, files: Map<string, FromPlan>): void {
  for (const [file, { body }] of files) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), body);
  }
}

type Ran = { status: number | null; stdout: string; stderr: string };

/**
 * Runs node in a folder, with LF line endings on every system.
 *
 * The variables that mark this process as a test worker, such as VITEST_WORKER_ID, are left out, so that the run
 * inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[], cwd: string): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)),
  );
  env.NO_COLOR = '1';
  const child = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

const firstLine = (text: string): string => text.split('\n')[0] ?? '';

/** The name of a file of a scratch folder, from that folder on, with "/" between folders on every system. */
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

type JsonReport = {
  testResults: {
    name: string;
    status: string;
    message: string;
    assertionResults: { fullName: string; status: string; failureMessages: string[] }[];
  }[];
};

/** Runs test files of a scratch folder, and reads what the run reported and what the tests printed. */
function test(files: string[], cwd: string): { files: TestFile[]; printed: string } {
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', ...files, '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`], cwd);
  if (!existsSync(join(cwd, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(cwd, report), 'utf8')) as JsonReport;
  const reported: TestFile[] = json.testResults.map((file) => {
    const tests = file.assertionResults;
    const failures: Failure[] = tests
      .filter((one) => one.status !== 'passed')
      .map((one) => ({ test: one.fullName, reason: firstLine(one.failureMessages[0] ?? '') || one.status }));
    // A file that could not be loaded reports no tests. Its own message says why.
    if (tests.length === 0 && file.status !== 'passed') {
      failures.push({ test: '(the file could not be run)', reason: firstLine(file.message) });
    }
    return { file: inside(cwd, file.name), total: tests.length, passed: tests.filter((one) => one.status === 'passed').length, failures };
  });
  for (const file of files) {
    if (!reported.some((entry) => entry.file === file)) throw new Error(`Vitest found no tests in ${file}.`);
  }
  return { files: reported, printed: ran.stdout };
}

/** What the tests printed for the site with every section type: "ISSUES default 11". */
function issuesPerSize(printed: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [, size, count] of printed.matchAll(/^ISSUES (\w+) (\d+)$/gm)) out[size!] = Number(count);
  return out;
}

/** The numbers of a run, for a site with every section type. They go with every failure. */
const said = (issues: Record<string, number>): string =>
  `Issues from the validation of B.3 on a site with every section type: ${
    SIZES.map((size) => `${size} ${issues[size] ?? 'not measured'}`).join(', ')}.`;

const failuresOf = (files: TestFile[]): string[] =>
  files.flatMap((file) => file.failures.map((f) => `${file.file} > ${f.test}: ${f.reason}`));

beforeAll(() => {
  for (const [file, heading] of FROM_PLAN) {
    const { body, line } = codeBlock(heading);
    SAID.fromPlan.set(file, { body, line });
  }
  const folder = newScratch();
  writeInto(folder, SAID.fromPlan);
  writeInto(folder, BESIDES);
  const ran = test([FIXTURES_TEST], folder);
  SAID.files = ran.files;
  SAID.issues = issuesPerSize(ran.printed);
  console.log(said(SAID.issues));
});

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('Appendix B of plan.md gives the files the repository has', () => {
  for (const file of IN_THE_REPOSITORY) {
    it(`gives ${file} as it is`, () => {
      expect(SAID.fromPlan.get(file)?.body).toBe(readFileSync(join(ROOT, file), 'utf8'));
    });
  }

  it('gives B.2 without a helper that nothing calls', () => {
    expect(SAID.fromPlan.get('src/site/spec/schema.ts')?.body).not.toMatch(/^const button = /m);
  });
});

describe('the wording B.5 builds, on the plan’s own code', () => {
  it('has nothing wrong with it in any size, for a site with every section type and for each type alone', () => {
    expect(failuresOf(SAID.files), said(SAID.issues)).toEqual([]);
    // 4 sizes for the site with every section type, and 4 for each of the 15 types on its own.
    expect(SAID.files.map((file) => [file.total, file.passed])).toEqual([[64, 64]]);
  });

  it('reports no issue in any size on a site with every section type', () => {
    // A run that printed no number must not pass as a run that found nothing.
    expect(SAID.issues, said(SAID.issues)).toEqual({ default: 0, long: 0, min: 0, many: 0 });
  });
});

// What follows proves that the checks above can fail, as vision.md asks of every check. The fault of issue #27 is put
// back in a second copy, so the plan's own files are never touched.

describe('the same checks on a copy with the fault of issue #27 put back', () => {
  it('is refused by the validation of B.3, in the sizes and the numbers the issue reports', () => {
    const fixtures = SAID.fromPlan.get('src/site/spec/fixtures.ts');
    if (!fixtures) throw new Error('The plan gives no fixtures.ts to plant the fault in.');

    // The fault: a fact is "Test figure 0", whatever the limit of its rule is. 13 characters, where a figure may have 12.
    const good = 'factValue(rule, index)';
    const fault = '`Test ${rule.label.toLowerCase()} ${index}`';
    if (!fixtures.body.includes(good) || fixtures.body.includes(fault)) {
      throw new Error(
        `B.5 of plan.md does not have "${good}", or already has the fault "${fault}". `
          + 'So this known-bad example cannot be planted in a copy of it.',
      );
    }

    const folder = newScratch();
    const broken = new Map(SAID.fromPlan);
    broken.set('src/site/spec/fixtures.ts', { body: fixtures.body.replace(good, fault), line: fixtures.line });
    writeInto(folder, broken);
    writeInto(folder, BESIDES);
    // The fault is in the copy, and nowhere else.
    expect(readFileSync(join(folder, 'src/site/spec/fixtures.ts'), 'utf8')).toContain(fault);
    expect(fixtures.body).toContain(good);
    expect(fixtures.body).not.toContain(fault);

    const ran = test([FIXTURES_TEST], folder);
    const file = ran.files[0];
    if (!file) throw new Error(`Vitest reported no ${FIXTURES_TEST}.`);
    // The hero, the trust section and the about section have figures. The reviews have a platform and a rating. All of
    // them are too long in the two sizes that fill every field, and in no other.
    const tooLong = ['hero', 'trust', 'about', 'reviews'].flatMap((type) => (['default', 'many'] as const).map((size) => onOneType(type, size)));
    expect([...file.failures.map((f) => f.test)].sort(), said(issuesPerSize(ran.printed))).toEqual(
      [...['default', 'many'].map(onEverySite), ...tooLong].sort(),
    );
    expect([file.total, file.passed]).toEqual([64, 54]);
    // Each failure is a value that is too long, and nothing else.
    expect(file.failures.map((f) => f.reason)).toEqual(file.failures.map(() => expect.stringMatching(/^AssertionError: expected \[ 'TOO_LONG /)));

    expect(issuesPerSize(ran.printed)).toEqual({ default: 11, long: 0, min: 0, many: 13 });
  });
});
