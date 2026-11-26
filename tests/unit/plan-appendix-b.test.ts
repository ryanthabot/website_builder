import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';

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
//
// The same code is also what the repository has, file for file, for all but fixtures.ts. That is checked here too,
// with the helper in B.2 that nothing calls and the lint refuses.

const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** The first TypeScript block under a heading of a plan, as the plan gives it, and the line its first line is on. */
function codeBlock(plan: string[], heading: RegExp): { body: string; line: number } {
  const start = plan.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`The plan has no heading that matches ${heading}.`);
  const end = plan.findIndex((line, at) => at > start && levelOf(line) >= levelOf(plan[start]!));
  const lines = plan.slice(start + 1, end === -1 ? undefined : end);
  const open = lines.findIndex((line) => /^```ts\s*$/.test(line));
  if (open === -1) throw new Error(`The plan gives no TypeScript block under ${heading}.`);
  const close = lines.findIndex((line, at) => at > open && line.startsWith('```'));
  if (close === -1) throw new Error(`A code block of the plan is not closed: ${heading}.`);
  return { body: `${lines.slice(open + 1, close).join('\n')}\n`, line: start + open + 3 };
}

/** A file as a plan gives it, and the line of the plan it starts on. */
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

/** The files a plan gives for Appendix A and B. */
function filesOf(plan: string[]): Map<string, FromPlan> {
  return new Map(FROM_PLAN.map(([file, heading]) => [file, codeBlock(plan, heading)]));
}

/** Where a plan is not as this test holds it to: a file that differs from the one in the repository, or the unused helper in B.2. */
function differences(plan: string[]): string[] {
  const files = filesOf(plan);
  const differs = IN_THE_REPOSITORY.filter((file) => files.get(file)?.body !== readFileSync(join(ROOT, file), 'utf8'));
  const hasTheHelper = /^const button = /m.test(files.get('src/site/spec/schema.ts')?.body ?? '');
  return [
    ...differs.map((file) => `${file} in the plan is not the file in the repository.`),
    ...(hasTheHelper ? ['B.2 of the plan has the button helper, which nothing calls.'] : []),
  ];
}

// The five sizes of B.5. The fifth, "special", holds the characters that end a string, a template literal, a script or
// a tag (issue #70).
const SIZES = ['default', 'long', 'min', 'many', 'special'] as const;

// The test that runs in a scratch folder. It has no template literal of its own, so it can sit inside one. It prints
// what it finds, as "ISSUES <site> <size> <count>" and "ISSUE <site> <size> <issue>", so that a report can name it.
// A site is "every-type", or one section type on its own.

const FIXTURES_TEST = 'tests/unit/fixtures-valid.test.ts';
const FIXTURES_TEST_SOURCE = `
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { FixtureSize } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';

const SIZES: FixtureSize[] = ['default', 'long', 'min', 'many', 'special'];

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
  for (const size of SIZES) {
    it('has nothing wrong with it on a site with every section type: ' + size, () => {
      const issues = issuesOf(designOf(SECTION_TYPES), size);
      console.log('ISSUES every-type ' + size + ' ' + issues.length);
      for (const issue of issues) console.log('ISSUE every-type ' + size + ' ' + issue);
      expect(issues).toEqual([]);
    });
  }
  for (const type of SECTION_TYPES) {
    for (const size of SIZES) {
      it('has nothing wrong with it on a ' + type + ' section: ' + size, () => {
        const issues = issuesOf(designOf([type]), size);
        console.log('ISSUES ' + type + ' ' + size + ' ' + issues.length);
        for (const issue of issues) console.log('ISSUE ' + type + ' ' + size + ' ' + issue);
        expect(issues).toEqual([]);
      });
    }
  }
});
`;

/** The names of the tests above, as a run reports them. */
const onEverySite = (size: string): string =>
  `the wording B.5 builds has nothing wrong with it on a site with every section type: ${size}`;
const onOneType = (type: string, size: string): string =>
  `the wording B.5 builds has nothing wrong with it on a ${type} section: ${size}`;

/** The tests and settings a scratch folder holds besides the plan's files. */
const BESIDES: Map<string, FromPlan> = new Map([
  [FIXTURES_TEST, { body: FIXTURES_TEST_SOURCE, line: 0 }],
  ['vitest.config.ts', { body: readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'), line: 0 }],
]);

// What a run said.

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; failures: Failure[] };
/** One issue a test printed: on which site, in which size, and what it is. */
type Issue = { site: string; size: string; issue: string };
/** A run in a scratch folder: what it reported, how many issues each check found, and what those issues were. */
type Said = { files: TestFile[]; counts: Record<string, Record<string, number>>; issues: Issue[] };

const SAID: { plan?: Said } = {};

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

/** Writes the files into a new scratch folder, runs the test there, and reads what the run reported and printed. */
function runInScratch(files: Map<string, FromPlan>): Said {
  const folder = newScratch();
  writeInto(folder, files);
  writeInto(folder, BESIDES);
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', FIXTURES_TEST, '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`], folder);
  if (!existsSync(join(folder, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(folder, report), 'utf8')) as JsonReport;
  const filesRan: TestFile[] = json.testResults.map((file) => {
    const tests = file.assertionResults;
    const failures: Failure[] = tests
      .filter((one) => one.status !== 'passed')
      .map((one) => ({ test: one.fullName, reason: firstLine(one.failureMessages[0] ?? '') || one.status }));
    // A file that could not be loaded reports no tests. Its own message says why.
    if (tests.length === 0 && file.status !== 'passed') {
      failures.push({ test: '(the file could not be run)', reason: firstLine(file.message) });
    }
    return {
      file: inside(folder, file.name),
      total: tests.length,
      passed: tests.filter((one) => one.status === 'passed').length,
      failures,
    };
  });
  if (!filesRan.some((entry) => entry.file === FIXTURES_TEST)) throw new Error(`Vitest found no tests in ${FIXTURES_TEST}.`);

  // What the tests printed: "ISSUES every-type default 11" and "ISSUE every-type default TOO_LONG hero:facts.0.value ...".
  const counts: Said['counts'] = {};
  for (const [, site, size, count] of ran.stdout.matchAll(/^ISSUES (\S+) (\w+) (\d+)$/gm)) {
    (counts[site!] ??= {})[size!] = Number(count);
  }
  const issues: Issue[] = [...ran.stdout.matchAll(/^ISSUE (\S+) (\w+) (.+)$/gm)].map(([, site, size, issue]) => ({
    site: site!,
    size: size!,
    issue: issue!,
  }));
  return { files: filesRan, counts, issues };
}

/** The issues of one site in the five sizes, as "11/0/0/13/0". "Not measured" when the run printed no number. */
const perSize = (said: Said, site: string): string =>
  SIZES.map((size) => said.counts[site]?.[size] ?? 'not measured').join('/');

/** The numbers of a run. They go with every failure. */
function summary(said: Said): string {
  const typesWithIssues = SECTION_TYPES.filter((type) => Object.values(said.counts[type] ?? { none: 0 }).some((count) => count > 0));
  const file = said.files.find((entry) => entry.file === FIXTURES_TEST);
  return [
    `Issues from the validation of B.3 on a site with every section type (default/long/min/many/special): ${perSize(said, 'every-type')}.`,
    ...typesWithIssues.map((type) => `On a ${type} section alone: ${perSize(said, type)}.`),
    `Tests in ${FIXTURES_TEST}, on the plan's files: ${file?.passed ?? 0} of ${file?.total ?? 0} pass.`,
  ].join('\n');
}

const failuresOf = (files: TestFile[]): string[] =>
  files.flatMap((file) => file.failures.map((f) => `${file.file} > ${f.test}: ${f.reason}`));

beforeAll(() => {
  SAID.plan = runInScratch(filesOf(PLAN));
  console.log(summary(SAID.plan));
});

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('Appendix B of plan.md gives the files the repository has', () => {
  it('and B.2 has no helper that nothing calls', () => {
    expect(differences(PLAN)).toEqual([]);
  });
});

describe('the wording B.5 builds, on the plan’s own code', () => {
  it('has nothing wrong with it in any size, for a site with every section type and for each type alone', () => {
    if (!SAID.plan) throw new Error('The test in the scratch folder did not run.');
    expect(failuresOf(SAID.plan.files), summary(SAID.plan)).toEqual([]);
    expect(SAID.plan.issues, summary(SAID.plan)).toEqual([]);
    // 5 sizes for the site with every section type, and 5 for each of the 15 types on its own.
    expect(SAID.plan.files.map((file) => [file.total, file.passed])).toEqual([[80, 80]]);
  });

  it('reports no issue in any size, on a site with every section type and on each type alone', () => {
    // A check that printed no number must not pass as a check that found nothing.
    const nothing = Object.fromEntries(SIZES.map((size) => [size, 0]));
    const expected = Object.fromEntries(['every-type', ...SECTION_TYPES].map((site) => [site, nothing]));
    expect(SAID.plan?.counts, SAID.plan ? summary(SAID.plan) : 'The test in the scratch folder did not run.').toEqual(expected);
  });
});

// What follows proves that the checks above can fail, as vision.md asks of every check. Each fault of issue #27 is
// put back in a copy, of the plan's lines or of its files, so the plan's own text and files are never touched.

describe('the same checks on copies with the faults of issue #27 put back', () => {
  it('report the button helper when it is put back into B.2', () => {
    // The helper as plan.md had it before #23 took it out, on the line after the intro helper.
    const intro = "const intro = (example: string) => f('intro', 'marketing', 'long', 'Sentence under the heading', { example, max: 160 });";
    const helper = "const button = (label: string, required = false) => f('button', 'interface', 'button', 'Button', { example: label, required });";
    const b2 = PLAN.findIndex((line) => /^### B\.2 /.test(line));
    const at = PLAN.findIndex((line, i) => i > b2 && line === intro);
    if (b2 === -1 || at === -1 || PLAN.includes(helper)) {
      throw new Error(
        `B.2 of plan.md does not have the line "${intro}", or already has the helper "${helper}". `
          + 'So this known-bad example cannot be planted in a copy of it.',
      );
    }
    const copy = [...PLAN.slice(0, at + 1), helper, ...PLAN.slice(at + 1)];
    expect(differences(copy)).toEqual([
      'src/site/spec/schema.ts in the plan is not the file in the repository.',
      'B.2 of the plan has the button helper, which nothing calls.',
    ]);
  });

  it('are refused by the validation of B.3 when a fact is too long again, with the five values and the numbers the issue reports', () => {
    const files = filesOf(PLAN);
    const fixtures = files.get('src/site/spec/fixtures.ts');

    // The fault: a fact is "Test figure 0", whatever the limit of its rule is. 13 characters, where a figure may have
    // 12. It is the line valueFor had before the fix: the helper that shortens a value is not called.
    const good = '? factValue(rule, index) :';
    const fault = '? `Test ${rule.label.toLowerCase()} ${index}` :';
    if (!fixtures?.body.includes(good) || fixtures.body.includes(fault)) {
      throw new Error(
        `B.5 of plan.md does not have "${good}", or already has the fault "${fault}". `
          + 'So this known-bad example cannot be planted in a copy of it.',
      );
    }

    const broken = new Map(files);
    broken.set('src/site/spec/fixtures.ts', { body: fixtures.body.replace(good, fault), line: fixtures.line });
    const said = runInScratch(broken);
    // The fault is in the copy, and nowhere else.
    expect(said.issues.length).toBeGreaterThan(0);
    expect(fixtures.body).toContain(good);
    expect(fixtures.body).not.toContain(fault);

    // The hero, the trust section and the about section have figures. The reviews have a platform and a rating. All of
    // them are too long in the two sizes that fill every field and reach the line the fault is on, and in no other:
    // the special wording returns before that line.
    const tooLong = ['hero', 'trust', 'about', 'reviews'].flatMap((type) =>
      (['default', 'many'] as const).map((size) => onOneType(type, size)),
    );
    const file = said.files.find((entry) => entry.file === FIXTURES_TEST);
    expect(file?.failures.map((f) => f.test).sort(), summary(said)).toEqual([...['default', 'many'].map(onEverySite), ...tooLong].sort());
    expect([file?.total, file?.passed]).toEqual([80, 70]);
    expect(said.counts['every-type'], summary(said)).toEqual({ default: 11, long: 0, min: 0, many: 13, special: 0 });

    // 48 values are too long, and nothing else is reported. They are the five values the issue names. The number of
    // an item, in the path and at the end of the value, is left out of the comparison.
    expect(said.issues.filter((one) => !one.issue.startsWith('TOO_LONG '))).toEqual([]);
    expect(said.issues.length).toBe(48);
    expect(new Set(said.issues.map((one) => one.issue.replace(/\.\d+\./g, '.N.').replace(/"(.*)\d+"/, '"$1"')))).toEqual(
      new Set([
        'TOO_LONG hero:facts.N.value "Test figure " Figure is at most 12 characters.',
        'TOO_LONG trust:figures.N.value "Test figure " Figure is at most 12 characters.',
        'TOO_LONG about:figures.N.value "Test figure " Figure is at most 12 characters.',
        'TOO_LONG reviews:source.platform "Test where the reviews are from " Where the reviews are from is at most 30 characters.',
        'TOO_LONG reviews:source.rating "Test rating " Rating is at most 8 characters.',
      ]),
    );
  });
});
