import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
// The scratch copy goes inside the repository, in a folder git ignores, so that it finds the installed packages.
// It is a new folder for each run, and it is removed after the test.
const ARTIFACTS = join(ROOT, 'artifacts');
let scratch = '';
// What "npx vitest" and "npx tsc" run when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

// plan.md gives its code and its tests as blocks in its text. This copies them into a scratch folder, as a builder
// does who follows Tasks 1.2 to 1.5 word for word, and runs what the tasks say to run. So the plan is held to its
// own standard: its code passes its tests, both pass the type check, and the accent text gets the visitor's colour.
// The blocks are found by their headings, not by line number, so that editing the plan does not break this.

const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** A run of lines of the plan. `at` is where the first line is, counted from 0. */
type Part = { at: number; lines: string[] };

/** One section of the plan: from a heading to the next heading of the same or a higher level. */
function section(heading: RegExp): Part {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  return { at: start, lines: PLAN.slice(start, end === -1 ? undefined : end) };
}

/** A fenced block inside a section: the word after the backticks, the lines inside, and where the first one is. */
type Block = { lang: string; body: string[]; line: number };

/** The fenced blocks of a section, in the order the plan has them. `line` counts from 1 in plan.md. */
function blocks(part: Part): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(part.lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close]!.startsWith(open[1]!); close++) body.push(part.lines[close]!);
    if (close === part.lines.length) throw new Error(`A code block of plan.md is not closed: ${part.lines[at]}.`);
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2 });
    at = close;
  }
  return out;
}

/** The TypeScript blocks of one section of the plan. */
const code = (heading: RegExp): Block[] => blocks(section(heading)).filter((block) => block.lang === 'ts');

type Task = { id: string; tests: string[] };

// The tasks this holds to their standard, and the test files the plan gives each, in the order the plan has them.
const TASKS: Task[] = [
  { id: '1.2', tests: ['tests/unit/design.test.ts'] },
  { id: '1.3', tests: ['tests/unit/content.test.ts'] },
  { id: '1.4', tests: ['tests/unit/colour.test.ts'] },
  { id: '1.5', tests: ['tests/unit/derive.test.ts', 'tests/unit/presets.test.ts'] },
];

const headingOf = (task: Task): RegExp => new RegExp(`^### Task ${task.id.replaceAll('.', String.raw`\.`)}: `);

/** What the last step of a task says: "Expected: PASS, 12 tests." */
function testsPromised(task: Task): number {
  const said = section(headingOf(task)).lines.filter((line) => line.includes('Expected: PASS'));
  const count = /Expected: PASS, (\d+) tests/.exec(said.at(-1) ?? '');
  if (!count) throw new Error(`Task ${task.id} of plan.md does not say how many tests pass at its end.`);
  return Number(count[1]);
}

/** A file the plan gives in full, and the line of the plan that its first line is on. */
type FromPlan = { body: string; line: number };
type File = { file: string; body: string[]; line: number };

const PRESETS = 'src/site/tokens/presets';

/** Splits a block into files. Each file starts with a line that names it, as in "// types.ts". */
function filesNamedIn(block: Block): File[] {
  const out: File[] = [];
  for (const [at, line] of block.body.entries()) {
    const name = /^\/\/ (\S+\.ts)$/.exec(line)?.[1];
    if (name) out.push({ file: `${PRESETS}/${name}`, body: [], line: block.line + at + 1 });
    else if (out.length === 0) throw new Error(`A block of plan.md does not say which file it is: ${line}.`);
    else out.at(-1)!.body.push(line);
  }
  return out;
}

/** Every file a builder makes for Tasks 1.2 to 1.5, taken from the plan. */
function copyOfThePlan(): Map<string, FromPlan> {
  const files = new Map<string, FromPlan>();
  const put = ({ file, body, line }: File): void => {
    if (files.has(file)) throw new Error(`Two blocks of plan.md both give ${file}.`);
    files.set(file, { body: `${body.join('\n')}\n`, line });
  };
  const first = (heading: RegExp): Block => {
    const block = code(heading)[0];
    if (!block) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
    return block;
  };

  // The tests of each task, then the code of its appendices.
  for (const task of TASKS) {
    const given = code(headingOf(task));
    task.tests.forEach((file, at) => {
      const block = given[at];
      if (!block) throw new Error(`Task ${task.id} of plan.md gives no test for ${file}.`);
      put({ file, body: block.body, line: block.line });
    });
  }
  for (const [heading, file] of [
    [/^## Appendix A: /, 'src/site/spec/design.ts'],
    [/^### B\.1 /, 'src/site/spec/content.ts'],
    [/^### B\.2 /, 'src/site/spec/schema.ts'],
    [/^### B\.3 /, 'src/site/spec/validate.ts'],
    [/^### B\.4 /, 'src/site/spec/samples.ts'],
    [/^### B\.5 /, 'src/site/spec/fixtures.ts'],
    [/^### C\.1 /, 'src/site/tokens/colour.ts'],
    [/^### C\.2 /, 'src/site/tokens/roles.ts'],
    [/^### C\.3 /, 'src/site/tokens/derive.ts'],
  ] as const) {
    const block = first(heading);
    put({ file, body: block.body, line: block.line });
  }
  for (const block of code(/^### C\.4 /)) filesNamedIn(block).forEach(put);

  // The plan gives no file for the one colour set Stage 1 has, although the Sunlit theme uses it. Its four values
  // are the plan's own, from the table of colour sets in Task 2.1, and its shape is "a preset file is small".
  if (!files.has(`${PRESETS}/teal-sun.ts`)) {
    const row = section(/^### Task 2\.1: /).lines.find((line) => line.startsWith('| `teal-sun` |'));
    const cells = row?.split('|').map((cell) => cell.trim().replaceAll('`', '').trim());
    if (!row || !cells || cells.length < 6) throw new Error('plan.md has no row for `teal-sun` in its colour sets.');
    const [id, name, brand, highlight] = cells.slice(1, 5).map((cell) => `'${cell ?? ''}'`);
    put({
      file: `${PRESETS}/teal-sun.ts`,
      line: PLAN.indexOf(row) + 1,
      body: [
        "import type { ColourPreset } from './types';",
        '',
        'export default {',
        `  id: ${id},`,
        `  name: ${name},`,
        `  brand: ${brand},`,
        `  highlight: ${highlight},`,
        '} satisfies ColourPreset;',
      ],
    });
  }

  // The two files of Task 1.1 that these tasks use: the type check's settings and the test runner's.
  const skeleton = blocks(section(/^### Task 1\.1: /));
  const settings = skeleton.find((b) => b.lang === 'json' && b.body.some((line) => line.includes('"compilerOptions"')));
  const runner = skeleton.find((b) => b.lang === 'ts' && b.body[0]?.includes("'vitest/config'"));
  if (!settings || !runner) throw new Error('plan.md gives no tsconfig.json or no vitest.config.ts in Task 1.1.');
  put({ file: 'tsconfig.json', body: settings.body, line: settings.line });
  put({ file: 'vitest.config.ts', body: runner.body, line: runner.line });
  return files;
}

// Not from the plan. The plan's own tests do not notice that two roles never get the visitor's colour, so the
// check that issue #4 asks for is written here: the number of fallbacks for #2ec4b6.
const PROBE_FILE = 'tests/unit/accent-probe.test.ts';
const PROBE = `import { describe, expect, it } from 'vitest';
import { deriveColourSet } from '../../src/site/tokens/derive';

describe("the accent text keeps the visitor's colour", () => {
  for (const base of ['light', 'dark'] as const) {
    it('for #2ec4b6 on a ' + base + ' base', () => {
      const set = deriveColourSet({ brand: '#2ec4b6', base });
      console.log('ACCENT ' + JSON.stringify({
        base, fallbacks: set.fallbacks, 'action-text': set.roles['action-text'], 'action-light': set.roles['action-light'],
      }));
      expect(set.fallbacks).toEqual([]);
    });
  }
});
`;

// What the runs said. It is filled in once, before the tests.

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; failures: Failure[] };
type Accent = { base: string; fallbacks: string[]; 'action-text': string; 'action-light': string };
type Random = { sets: number; fellBack: number };
type Said = {
  /** Each file copied from the plan, and the line of the plan it starts on. */
  fromPlan: Map<string, FromPlan>;
  /** What the plan's five test files did, then what the probe did. */
  tests: TestFile[];
  probe: TestFile[];
  accents: Accent[];
  random?: Random;
  typeErrors: string[];
};

const SAID: Said = { fromPlan: new Map(), tests: [], probe: [], accents: [], typeErrors: [] };

type Ran = { status: number | null; stdout: string; stderr: string };

/**
 * Runs node in the scratch folder, with LF line endings on every system.
 *
 * The variables that mark this process as a test worker, such as VITEST_WORKER_ID, are left out, so that the run
 * inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[]): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)),
  );
  env.NO_COLOR = '1';
  const child = spawnSync(process.execPath, args, { cwd: scratch, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

const firstLine = (text: string): string => text.split('\n')[0] ?? '';

/** Where a line of a scratch file is in the plan: "src/site/spec/validate.ts, plan.md line 7166". */
function inThePlan(file: string, line: number): string {
  const start = SAID.fromPlan.get(file.replaceAll('\\', '/'))?.line;
  return start === undefined ? `${file}, line ${line}` : `${file}, plan.md line ${start + line - 1}`;
}

/** The name of a file of the scratch folder, from that folder on, with `/` between folders on every system. */
const inside = (path: string): string => relative(scratch, path).split(sep).join('/');

type JsonReport = {
  testResults: {
    name: string;
    status: string;
    message: string;
    assertionResults: { fullName: string; status: string; failureMessages: string[] }[];
  }[];
};

/** Runs test files of the scratch folder, as "Step 4: Run and see it pass" does, and reads what the run reported. */
function test(files: string[]): { files: TestFile[]; printed: string } {
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', ...files, '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`]);
  if (!existsSync(join(scratch, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(scratch, report), 'utf8')) as JsonReport;
  const reported: TestFile[] = json.testResults.map((file) => {
    const name = inside(file.name);
    const tests = file.assertionResults;
    const failures: Failure[] = tests
      .filter((one) => one.status !== 'passed')
      .map((one) => {
        const message = one.failureMessages[0] ?? '';
        // The first line of the message, and the line of the test that failed.
        const place = /(tests\/unit\/[\w.-]+\.test\.ts):(\d+):\d+/.exec(message);
        const where = place ? ` (${inThePlan(place[1] ?? name, Number(place[2]))})` : '';
        return { test: one.fullName, reason: `${firstLine(message) || one.status}${where}` };
      });
    // A file that could not be loaded reports no tests. Its own message says why.
    if (tests.length === 0 && file.status !== 'passed') {
      failures.push({ test: '(the file could not be run)', reason: firstLine(file.message) });
    }
    return { file: name, total: tests.length, passed: tests.filter((one) => one.status === 'passed').length, failures };
  });
  for (const file of files) {
    if (!reported.some((entry) => entry.file === file)) throw new Error(`Vitest found no tests in ${file}.`);
  }
  return { files: reported, printed: ran.stdout };
}

/** What the plan's random test prints: "Fallbacks across 20,000 colour sets: 40000". */
function randomFallbacks(printed: string): Random | undefined {
  const said = /Fallbacks across ([\d,]+) colour sets: ([\d,]+)/.exec(printed);
  if (!said) return undefined;
  const count = (digits: string | undefined): number => Number(digits?.replaceAll(',', ''));
  return { sets: count(said[1]), fellBack: count(said[2]) };
}

/** What the probe printed, one line for each base. */
function accents(printed: string): Accent[] {
  return printed
    .split('\n')
    .filter((line) => line.startsWith('ACCENT '))
    .map((line) => JSON.parse(line.slice('ACCENT '.length)) as Accent);
}

/** "npm run typecheck" in the scratch folder: each line TypeScript reports, with its place in the plan. */
function typeErrors(): string[] {
  const ran = run([TSC, '--noEmit']);
  if (ran.status === 0) return [];
  const errors = ran.stdout
    .split('\n')
    .map((line) => /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line))
    .map((found) => (found ? `${inThePlan(found[1] ?? '', Number(found[2]))}: ${found[3]}` : ''))
    .filter((line) => line !== '');
  return errors.length > 0 ? errors : [`tsc exited with code ${ran.status}:\n${ran.stdout}${ran.stderr}`];
}

const testsOf = (task: Task): TestFile[] => SAID.tests.filter((file) => task.tests.includes(file.file));
const passedIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.passed, 0);
const totalIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.total, 0);

/** The numbers of the runs. They are the report, and they go with every failure. */
function summary(): string {
  return [
    ...TASKS.map(
      (task) =>
        `Task ${task.id}: ${passedIn(testsOf(task))} of ${totalIn(testsOf(task))} tests pass. `
        + `The plan promises ${testsPromised(task)}.`,
    ),
    `Type check: ${SAID.typeErrors.length} errors.`,
    ...SAID.accents.map(
      (accent) =>
        `#2ec4b6 on a ${accent.base} base: ${accent.fallbacks.length} roles fell back `
        + `(${accent.fallbacks.join(', ') || 'none'}). `
        + `--action-text ${accent['action-text']}, --action-light ${accent['action-light']}.`,
    ),
    SAID.random
      ? `Random colours: ${SAID.random.fellBack} fallbacks across ${SAID.random.sets} colour sets.`
      : "Random colours: the plan's test printed no number.",
  ].join('\n');
}

beforeAll(() => {
  mkdirSync(ARTIFACTS, { recursive: true });
  scratch = mkdtempSync(join(ARTIFACTS, 'plan-tasks-1-2-to-1-5-'));
  SAID.fromPlan = copyOfThePlan();
  for (const [file, { body }] of SAID.fromPlan) {
    mkdirSync(dirname(join(scratch, file)), { recursive: true });
    writeFileSync(join(scratch, file), body);
  }
  mkdirSync(dirname(join(scratch, PROBE_FILE)), { recursive: true });
  writeFileSync(join(scratch, PROBE_FILE), PROBE);

  const plan = test(TASKS.flatMap((task) => task.tests));
  SAID.tests = plan.files;
  SAID.random = randomFallbacks(plan.printed);
  const probe = test([PROBE_FILE]);
  SAID.probe = probe.files;
  SAID.accents = accents(probe.printed);
  SAID.typeErrors = typeErrors();
  console.log(summary());
});

afterAll(() => {
  if (!scratch) return;
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  expect(statSync(scratch, { throwIfNoEntry: false }), `${scratch} was left behind`).toBeUndefined();
});

describe('plan.md Tasks 1.2 to 1.5, copied as the tasks say', () => {
  it("pass the plan's own tests, as many as the plan promises", () => {
    const failing = SAID.tests.flatMap((file) => file.failures.map((f) => `${file.file} > ${f.test}: ${f.reason}`));
    expect(failing, summary()).toEqual([]);
    const counts = TASKS.map((task) => ({
      task: task.id,
      ran: totalIn(testsOf(task)),
      passed: passedIn(testsOf(task)),
      promised: testsPromised(task),
    }));
    expect(counts.filter((c) => c.passed !== c.promised || c.ran !== c.promised), summary()).toEqual([]);
  });

  it('pass the type check', () => {
    expect(SAID.typeErrors, summary()).toEqual([]);
  });

  it("give the accent text the visitor's colour for #2ec4b6", () => {
    const failing = SAID.probe.flatMap((file) => file.failures.map((f) => `${f.test}: ${f.reason}`));
    expect(failing, summary()).toEqual([]);
    expect(SAID.accents.map((accent) => accent.base), summary()).toEqual(['light', 'dark']);
    expect(SAID.accents.map((accent) => accent.fallbacks), summary()).toEqual([[], []]);
  });

  it('do not fall back on both accent roles for every random colour', () => {
    if (!SAID.random) throw new Error("The plan's random test did not print how many roles fell back.");
    expect(SAID.random.fellBack, summary()).toBeLessThan(2 * SAID.random.sets);
  });
});
