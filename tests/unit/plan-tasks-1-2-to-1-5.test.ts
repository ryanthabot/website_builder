import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
// The scratch copies go inside the repository, in a folder git ignores, so that they find the installed packages.
// Each is a new folder, and each is removed after the test.
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx vitest" and "npx tsc" run when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

// plan.md gives its code and its tests as blocks in its text. This copies them into a scratch folder, as a builder
// does who follows Tasks 1.2 to 1.5 word for word, and runs what the tasks say to run. So the plan is held to its
// own standard: its code passes its tests, both pass the type check, the accent text gets the visitor's colour,
// and every colour set in its table has its preset file. The blocks are found by their headings, not by line
// number, so that editing the plan does not break this.
//
// The five checks on the plan's own copy are the first `describe`. Each has a known-bad example in the last one: a
// copy with one fault planted in it, which the check must report. So a check that stops reporting its bad example
// turns the run red.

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

  // The two files of Task 1.1 that these tasks use: the type check's settings and the test runner's.
  const skeleton = blocks(section(/^### Task 1\.1: /));
  const settings = skeleton.find((b) => b.lang === 'json' && b.body.some((line) => line.includes('"compilerOptions"')));
  const runner = skeleton.find((b) => b.lang === 'ts' && b.body[0]?.includes("'vitest/config'"));
  if (!settings || !runner) throw new Error('plan.md gives no tsconfig.json or no vitest.config.ts in Task 1.1.');
  put({ file: 'tsconfig.json', body: settings.body, line: settings.line });
  put({ file: 'vitest.config.ts', body: runner.body, line: runner.line });
  return files;
}

// Not from the plan. It is the check issue #4 asks for: for #2ec4b6, on both bases, no role falls back. The plan
// has its own test for it now, in Task 1.5. This one stays, so that the plan is also held to it from outside.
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

// The scratch folders, each removed after the test. The first holds the plan's files exactly as the plan gives them.
const FOLDERS: string[] = [];
let scratch = '';

/** A new, empty scratch folder. */
function newScratch(): string {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-tasks-1-2-to-1-5-'));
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

/** Where a line of a scratch file is in the plan: "src/site/spec/validate.ts, plan.md line 7166". */
function inThePlan(file: string, line: number): string {
  const start = SAID.fromPlan.get(file.replaceAll('\\', '/'))?.line;
  return start === undefined ? `${file}, line ${line}` : `${file}, plan.md line ${start + line - 1}`;
}

/** The name of a file of a scratch folder, from that folder on, with `/` between folders on every system. */
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

type JsonReport = {
  testResults: {
    name: string;
    status: string;
    message: string;
    assertionResults: { fullName: string; status: string; failureMessages: string[] }[];
  }[];
};

/** Runs test files of a scratch folder, as "Step 4: Run and see it pass" does, and reads what the run reported. */
function test(files: string[], cwd: string): { files: TestFile[]; printed: string } {
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', ...files, '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`], cwd);
  if (!existsSync(join(cwd, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(cwd, report), 'utf8')) as JsonReport;
  const reported: TestFile[] = json.testResults.map((file) => {
    const name = inside(cwd, file.name);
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

/** "npm run typecheck" in a scratch folder: each line TypeScript reports, with its place in the plan. */
function typeErrors(cwd: string): string[] {
  const ran = run([TSC, '--noEmit'], cwd);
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

/** The colour sets the plan decides in its table in Task 2.1, each as "id: brand highlight". */
function setsInTheTable(): string[] {
  return section(/^### Task 2\.1: /).lines.flatMap((line) => {
    const row = /^\| `([\w-]+)` \| [^|]+ \| `?(#[0-9a-fA-F]{6})`? \| `?(#[0-9a-fA-F]{6})`? \|/.exec(line);
    return row ? [`${row[1]}: ${(row[2] ?? '').toLowerCase()} ${(row[3] ?? '').toLowerCase()}`] : [];
  });
}

/** The preset files Appendix C.4 gives in a copy, each as "id: brand highlight", in alphabetical order. */
function setsInC4(fromPlan: Map<string, FromPlan>): string[] {
  return [...fromPlan]
    .filter(([file]) => file.startsWith(`${PRESETS}/`) && !/\/(index|types)\.ts$/.test(file))
    .map(([, { body }]) => {
      const said = (key: string): string => new RegExp(`^  ${key}: '([^']*)',$`, 'm').exec(body)?.[1] ?? '';
      return `${said('id')}: ${said('brand').toLowerCase()} ${said('highlight').toLowerCase()}`;
    })
    .sort();
}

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
    `Colour sets: ${setsInTheTable().length} in the table of Task 2.1, ${setsInC4(SAID.fromPlan).length} preset files in Appendix C.4.`,
  ].join('\n');
}

/**
 * How many roles may fall back to a neutral across the plan's 20,000 random colour sets.
 *
 * The plan's code gave 0 when this was written, on `main` at d380a88, and in the CI run that issue #139 quotes. The
 * plan's own test prints the number and asks for nothing, so this check is where a fallback is reported. A fallback
 * is reported, never hidden (vision.md), so the bound is 0. A change that must allow some raises it here, and says
 * why, in the same change.
 */
const FALLBACKS_ALLOWED = 0;

// The three colour checks, each written once. Each is given what the runs said about one copy of the plan, and
// returns what it reports for that copy: nothing when the copy passes it. The first `describe` calls them on the
// plan's own copy. The known-bad examples in the last call them on a copy with a fault planted in it, and require
// the report.

/** What the accent check reports: the probe's own failures, a base it says nothing about, and each role that fell back. */
function accentReport({ probe, accents: printed }: Said): string[] {
  const bases = ['light', 'dark'];
  return [
    ...probe.flatMap((file) => file.failures.map((f) => `${f.test}: ${f.reason}`)),
    ...(JSON.stringify(printed.map((accent) => accent.base)) === JSON.stringify(bases)
      ? []
      : [`The probe printed a line for these bases, and not one for light and one for dark: ${printed.map((accent) => accent.base).join(', ') || 'none'}.`]),
    ...bases.flatMap((base) => {
      const accent = printed.find((one) => one.base === base);
      if (!accent) return []; // A base with no line is reported above.
      if (accent.fallbacks === undefined) return [`#2ec4b6 on a ${base} base: the probe's line does not say which roles fell back.`];
      return accent.fallbacks.map((role) => `#2ec4b6 on a ${base} base: the ${role} role fell back to a neutral.`);
    }),
  ];
}

/** What the random check reports: no number to read, or more fallbacks than are allowed. */
function randomReport(said: Said): string[] {
  const { random } = said;
  if (!random) return ["The plan's random test printed no number, so no one can say how many roles fell back."];
  // Printed when the check passes as well, so that a report gives the number without a failure.
  console.log(`Random colours, against the bound: ${random.fellBack} fallbacks across ${random.sets} colour sets. ${FALLBACKS_ALLOWED} are allowed.`);
  return random.fellBack <= FALLBACKS_ALLOWED
    ? []
    : [
        `${random.fellBack} roles fell back to a neutral across ${random.sets} colour sets, and ${FALLBACKS_ALLOWED} are allowed. `
        + 'A fallback is reported, never hidden.',
      ];
}

/** What the preset check reports: fewer than 8 sets in the table, and each set whose preset file is missing or says another colour. */
function presetReport({ fromPlan }: Said): string[] {
  const table = setsInTheTable();
  const given = setsInC4(fromPlan);
  const id = (set: string): string => set.slice(0, set.indexOf(':'));
  const missing = table.filter((set) => !given.includes(set));
  const extra = given.filter((set) => !table.includes(set));
  const other = (set: string): string | undefined => extra.find((one) => id(one) === id(set));
  return [
    ...(table.length >= 8 ? [] : [`The table of Task 2.1 lists ${table.length} colour sets, and the plan promises at least 8.`]),
    ...missing.map((set) =>
      other(set)
        ? `The table of Task 2.1 lists "${set}", and the preset file in Appendix C.4 says "${other(set)}".`
        : `The table of Task 2.1 lists "${set}", and Appendix C.4 gives no preset file for it.`,
    ),
    ...extra.filter((set) => !missing.some((one) => id(one) === id(set))).map((set) => `Appendix C.4 gives a preset file for "${set}", and the table of Task 2.1 does not list it.`),
  ];
}

beforeAll(() => {
  scratch = newScratch();
  SAID.fromPlan = copyOfThePlan();
  writeInto(scratch, SAID.fromPlan);
  writeInto(scratch, new Map([[PROBE_FILE, { body: PROBE, line: 0 }]]));

  const plan = test(TASKS.flatMap((task) => task.tests), scratch);
  SAID.tests = plan.files;
  SAID.random = randomFallbacks(plan.printed);
  const probe = test([PROBE_FILE], scratch);
  SAID.probe = probe.files;
  SAID.accents = accents(probe.printed);
  SAID.typeErrors = typeErrors(scratch);
  console.log(summary());
});

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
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
    expect(accentReport(SAID), summary()).toEqual([]);
  });

  it('give no random colour a role that falls back to a neutral', () => {
    expect(randomReport(SAID), summary()).toEqual([]);
  });

  it("give every colour set of the plan's table its own preset file, with the same brand and highlight", () => {
    // A table that could not be read would make this pass with nothing to compare, so the plan's own minimum holds.
    expect(presetReport(SAID), summary()).toEqual([]);
  });
});

// What follows proves that the checks above can fail, as vision.md asks of every check. The faults are planted in
// a second copy, so the plan's own files are never touched. Each planting proves that its fault is in the copy.

/** A copy of what the plan gives for `file`, with its line `good` replaced by `fault`. The plan's own text is not touched. */
function withFault(file: string, good: string, fault: string): FromPlan {
  const fromPlan = SAID.fromPlan.get(file);
  if (!fromPlan) throw new Error(`The plan gives no ${file} to plant a fault in.`);
  if (!fromPlan.body.includes(good) || fromPlan.body.includes(fault)) {
    throw new Error(
      `${file} of plan.md does not have "${good}", or already has the fault "${fault}". `
        + 'So this known-bad example cannot be planted in a copy of it.',
    );
  }
  return { body: fromPlan.body.replace(good, fault), line: fromPlan.line };
}

/** Proves that `fault` is in the copy in `folder`, for `file`, and that the plan's own text still has `good` and not `fault`. */
function faultIsInTheCopy(folder: string, file: string, good: string, fault: string): void {
  expect(readFileSync(join(folder, file), 'utf8')).toContain(fault);
  expect(SAID.fromPlan.get(file)?.body).toContain(good);
  expect(SAID.fromPlan.get(file)?.body).not.toContain(fault);
}

/** What the runs say about a copy whose files are in `folder`: its tests in `files`, and the probe. Nothing is type-checked. */
function lookAt(folder: string, fromPlan: Map<string, FromPlan>, files: string[]): Said {
  writeInto(folder, new Map([[PROBE_FILE, { body: PROBE, line: 0 }]]));
  const ran = test([...files, PROBE_FILE], folder);
  const of = (name: string): TestFile[] => ran.files.filter((file) => file.file === name);
  return {
    fromPlan,
    tests: files.flatMap(of),
    probe: of(PROBE_FILE),
    accents: accents(ran.printed),
    random: randomFallbacks(ran.printed),
    typeErrors: [],
  };
}

/** What the runs say about a copy that nothing was run on: only what the plan gives for it is known. */
const nothingRun = (fromPlan: Map<string, FromPlan>): Said => ({ fromPlan, tests: [], probe: [], accents: [], typeErrors: [] });

describe('the same checks on a copy with faults planted in it', () => {
  it('report a test that disagrees with the code, and a type error', () => {
    const design = SAID.fromPlan.get('tests/unit/design.test.ts');
    const samples = SAID.fromPlan.get('src/site/spec/samples.ts');
    if (!design || !samples) throw new Error('The plan gives no design test and no samples.ts to plant faults in.');

    // The fault issue #4 found in Task 1.2: 20 sections, which the code rightly allows, expected to be refused.
    const good = 'Array.from({ length: 19 }';
    const fault = 'Array.from({ length: 18 }';
    if (!design.body.includes(good) || design.body.includes(fault)) {
      throw new Error(
        `The design test of plan.md does not have "${good}", or already has the fault "${fault}". `
          + 'So this known-bad example cannot be planted in a copy of it.',
      );
    }
    const broken = new Map(SAID.fromPlan);
    broken.set('tests/unit/design.test.ts', { body: design.body.replace(good, fault), line: design.line });
    // A type error, of the kind issue #4 found in the files of Tasks 1.2 to 1.5.
    const notANumber = "const fault: number = 'not a number';";
    broken.set('src/site/spec/samples.ts', { body: `${samples.body}${notANumber}\n`, line: samples.line });

    const folder = newScratch();
    writeInto(folder, broken);
    // The faults are in the copy, and nowhere else.
    expect(readFileSync(join(folder, 'tests/unit/design.test.ts'), 'utf8')).toContain(fault);
    expect(readFileSync(join(folder, 'src/site/spec/samples.ts'), 'utf8')).toContain(notANumber);
    expect(design.body).toContain(good);
    expect(samples.body).not.toContain(notANumber);

    const ran = test(['tests/unit/design.test.ts'], folder);
    expect(ran.files.map((file) => [file.total, file.passed, file.failures.map((f) => f.test)])).toEqual([
      [12, 11, ['validateDesign requires at least 4 sections and at most 20']],
    ]);
    // The failure is the test's own, not a file that could not be loaded.
    expect(ran.files[0]?.failures[0]?.reason).toMatch(
      /^AssertionError: expected \[\] to include 'TOO_MANY_SECTIONS' \(tests\/unit\/design\.test\.ts, plan\.md line \d+\)$/,
    );
    expect(typeErrors(folder)).toEqual([
      expect.stringMatching(/^src\/site\/spec\/samples\.ts, plan\.md line \d+: error TS2322: /),
    ]);
  });

  it("report an accent text that fell back to a neutral for #2ec4b6", () => {
    // The fault issue #4 found, in one role: the accent text is never the visitor's colour. It is what the ink is,
    // and it says so.
    const file = 'src/site/tokens/derive.ts';
    const good = "  settle('action-text', towardText, readable, roles.ink);";
    const fault = "  roles['action-text'] = roles.ink; fallbacks.push('action-text');";
    const broken = new Map(SAID.fromPlan);
    broken.set(file, withFault(file, good, fault));

    const folder = newScratch();
    writeInto(folder, broken);
    faultIsInTheCopy(folder, file, good, fault);

    const report = accentReport(lookAt(folder, broken, []));
    expect(report).toHaveLength(4);
    expect(report[0]).toContain("for #2ec4b6 on a light base: AssertionError: expected [ 'action-text' ] to deeply equal []");
    expect(report[1]).toContain("for #2ec4b6 on a dark base: AssertionError: expected [ 'action-text' ] to deeply equal []");
    expect(report.slice(2)).toEqual([
      '#2ec4b6 on a light base: the action-text role fell back to a neutral.',
      '#2ec4b6 on a dark base: the action-text role fell back to a neutral.',
    ]);
  });

  it('report a role that falls back to a neutral for random colours', () => {
    // For brands of one hue in six, a neutral stands in for the accent text on dark bands, and says so. The plan's
    // own tests allow a role to fall back, so only this check can see it.
    const file = 'src/site/tokens/derive.ts';
    const good = '  return { roles, pairs: verifyColourSet(roles), fallbacks };';
    const fault = "  if (brand.H >= 200 && brand.H < 260) { roles['action-light'] = roles['on-dark']; fallbacks.push('action-light'); }";
    const broken = new Map(SAID.fromPlan);
    broken.set(file, withFault(file, good, `${fault}\n${good}`));

    const folder = newScratch();
    writeInto(folder, broken);
    faultIsInTheCopy(folder, file, good, fault);

    const said = lookAt(folder, broken, ['tests/unit/derive.test.ts']);
    expect(said.tests.flatMap((one) => one.failures.map((f) => `${one.file} > ${f.test}`))).toEqual([]);
    if (!said.random) throw new Error("The plan's random test printed no number on the copy.");
    const { fellBack, sets } = said.random;
    // More than the bound allows, and few enough that the old bound, fewer than 2 roles for every colour set, passed it.
    expect(fellBack).toBeGreaterThan(FALLBACKS_ALLOWED);
    expect(fellBack).toBeLessThan(2 * sets);
    expect(randomReport(said)).toEqual([
      `${fellBack} roles fell back to a neutral across ${sets} colour sets, and ${FALLBACKS_ALLOWED} are allowed. `
        + 'A fallback is reported, never hidden.',
    ]);
  });

  it('report a colour set of the table that has no preset file', () => {
    const file = `${PRESETS}/olive.ts`;
    if (!SAID.fromPlan.has(file)) throw new Error('The plan gives no olive.ts, so there is no preset file to leave out of a copy.');
    const broken = new Map(SAID.fromPlan);
    broken.delete(file);

    const folder = newScratch();
    writeInto(folder, broken);
    // The fault is in the copy, and nowhere else: the plan's own copy still has the file.
    expect(existsSync(join(folder, file))).toBe(false);
    expect(existsSync(join(scratch, file))).toBe(true);

    expect(presetReport(nothingRun(broken))).toEqual([
      'The table of Task 2.1 lists "olive: #6b9a2f #fcd34d", and Appendix C.4 gives no preset file for it.',
    ]);
  });

  it('report a preset file whose brand is not the one the table gives', () => {
    const file = `${PRESETS}/forest.ts`;
    const good = "  brand: '#5bc48f',";
    const fault = "  brand: '#5bc490',";
    const broken = new Map(SAID.fromPlan);
    broken.set(file, withFault(file, good, fault));

    const folder = newScratch();
    writeInto(folder, broken);
    faultIsInTheCopy(folder, file, good, fault);

    expect(presetReport(nothingRun(broken))).toEqual([
      'The table of Task 2.1 lists "forest: #5bc48f #f9d45c", and the preset file in Appendix C.4 says "forest: #5bc490 #f9d45c".',
    ]);
  });
});
