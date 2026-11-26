import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

const ROOT = process.cwd();
// Each scratch copy goes inside the repository, in a folder git ignores, so that it finds the installed packages.
// Each is a new folder, and each is removed after the test.
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx vitest", "npx tsc" and "npm run lint" run when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
/** The folders of a project that hold the plan's files. */
const DIRS = ['src', 'tests', 'scripts', 'public'];

/**
 * Where npm's own program is. An install of Node keeps it in one place on Windows and in another on Linux, where CI
 * runs. `npm run` also says where it is, in `npm_execpath`.
 */
function findNpm(): string | undefined {
  const nodeDir = dirname(process.execPath);
  const candidates = [
    process.env.npm_execpath,
    join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  return candidates.find((path) => path?.endsWith('npm-cli.js') && existsSync(path));
}

// plan.md gives its code and its tests as blocks in its text. This copies them into a scratch folder, task by task,
// as a builder does who follows Tasks 1.2 to 1.9 word for word, and runs what each task says to run at the point
// the task says to run it. No workaround is applied. So the plan is held to its own standard:
//
// - each task ends with the tests the plan says it ends with;
// - a task creates the files it lists, and nothing else, and defines the names it says it produces;
// - the files pass the type check and the lint;
// - the catalog gives a layout the stylesheet that is on disk;
// - the stylesheet check accepts the class names the plan tells layouts to use, and what a layout may write, such as
//   a font written with tokens and a see-through step of a colour role, and still refuses what it must, such as a
//   system font, a step that nothing makes, an address in url() and a backslash (issue #44);
// - the stylesheet check reads a property without its case, refuses every at-rule but four and a quoted string
//   wherever CSS reads it as a file, refuses a variable that is not the layout's own, and reads what attr() falls
//   back to (issue #59);
// - the stylesheet check refuses a border that names its line style twice, once in var(--border-style) and once in a
//   word beside it, which no browser draws (issue #71);
// - a layout is given the whole design, so a header can list the sections that have a navigation label;
// - the Photo part writes on the <source> of a photo at two shapes only what belongs there (issue #44);
// - the links of the reference layouts go to a section through the context. Written for a page in a folder, as a
//   legal page is written, none of them is a bare `href="#section"`, which goes nowhere there (Task 1.15);
// - a section whose navigation label is empty, only spaces, or made only of characters a reader cannot see is named by
//   the default for its type (issue #50), and never left as a link with no text.
//
// Last, the same is run once more on a copy with faults planted in it. Each fault is one the issue found in the plan,
// and the check that owns it must report it. So no check can pass by looking at nothing.
//
// On the plan as it is, as its last steps, faults that another fault would hide are put back on their own, and
// nothing else. The two faults of the links that issue #38 found: the checks on the links must report them, and the
// plan's own contract test must report the first. The two faults inside the reading of `font` that issue #44 found:
// the stylesheet check must report each.
//
// Last of those, the mark of the label of a figure is taken off hero-1 (issue #71). The contract test of Task 1.9
// once skipped every marketing rule whose path holds a "*" or a "." and never read the rules of the site; it must
// now report that line by its path.
//
// The blocks are found by their headings and by the line that names them, not by line number, so that editing the
// plan does not break this.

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

/** A fenced block inside a section. `line` is where its first line inside is, counted from 1 in plan.md. */
type Block = { lang: string; body: string[]; line: number; before: string };

/**
 * The fenced blocks of a section, in the order the plan has them.
 * `before` is the nearest line above a block that says something. It names the file when the block is one.
 */
function blocks(part: Part): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(part.lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close]!.startsWith(open[1]!); close++) body.push(part.lines[close]!);
    if (close === part.lines.length) throw new Error(`A code block of plan.md is not closed: ${part.lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && part.lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above]! });
    at = close;
  }
  return out;
}

/**
 * A file the plan names on a line, in backticks. The first one on the line: "`src/site/parts/parts.css`: …".
 * A file at the root of the project counts too, such as the test runner's settings.
 */
const fileNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+|[\w.-]+\.(?:ts|tsx|js|mjs|json|jsonc|css))`/.exec(line)?.[1];
const isFence = (line: string): boolean => /^(`{3,}|~{3,})/.test(line);
const isCode = (lang: string): boolean => ['ts', 'tsx', 'js', 'mjs', 'css', 'json'].includes(lang);

/** A file the plan gives, and the line of the plan that its first line is on. */
type File = { file: string; body: string[]; line: number };

const EARLIER: [string, string[]][] = [
  ['1.2', ['tests/unit/design.test.ts']],
  ['1.3', ['tests/unit/content.test.ts']],
  ['1.4', ['tests/unit/colour.test.ts']],
  ['1.5', ['tests/unit/derive.test.ts', 'tests/unit/presets.test.ts']],
];

/** The first TypeScript block under a heading of the plan. */
function firstCode(heading: RegExp): Block {
  const block = blocks(section(heading)).find((b) => b.lang === 'ts');
  if (!block) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  return block;
}

const PRESETS = 'src/site/tokens/presets';

/** Splits the blocks of C.4 into files. Each file starts with a line that names it, as in "// types.ts". */
function presetFiles(block: Block): File[] {
  const out: File[] = [];
  for (const [at, line] of block.body.entries()) {
    const name = /^\/\/ (\S+\.ts)$/.exec(line)?.[1];
    if (name) out.push({ file: `${PRESETS}/${name}`, body: [], line: block.line + at + 1 });
    else if (out.length === 0) throw new Error(`A block of plan.md does not say which file it is: ${line}.`);
    else out.at(-1)!.body.push(line);
  }
  return out;
}

/** Every file a builder makes for Tasks 1.2 to 1.5, taken from the plan: the tests of each task, then its appendices. */
function filesOfTasks1_2To1_5(): File[] {
  const out: File[] = [];
  for (const [id, tests] of EARLIER) {
    const given = blocks(section(new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `))).filter((b) => b.lang === 'ts');
    tests.forEach((file, at) => {
      const block = given[at];
      if (!block) throw new Error(`Task ${id} of plan.md gives no test for ${file}.`);
      out.push({ file, body: block.body, line: block.line });
    });
  }
  for (const [heading, file] of [
    [/^## Appendix A: /, 'src/site/spec/design.ts'],
    [/^### B\.1 /, 'src/site/spec/content.ts'],
    [/^### B\.2 /, 'src/site/spec/schema.ts'],
    [/^### B\.3 /, 'src/site/spec/validate.ts'],
    [/^### B\.4 /, 'src/site/spec/samples.ts'],
    [/^### C\.1 /, 'src/site/tokens/colour.ts'],
    [/^### C\.2 /, 'src/site/tokens/roles.ts'],
    [/^### C\.3 /, 'src/site/tokens/derive.ts'],
  ] as const) {
    const block = firstCode(heading);
    out.push({ file, body: block.body, line: block.line });
  }
  for (const block of blocks(section(/^### C\.4 /))) out.push(...presetFiles(block));
  return out;
}

type Task = '1.6' | '1.7' | '1.8' | '1.9';
const TASKS: Task[] = ['1.6', '1.7', '1.8', '1.9'];
const partOf = (task: Task): Part => section(new RegExp(`^### Task ${task.replaceAll('.', String.raw`\.`)}: `));

/** What a task lists under "Files:": the paths in backticks on its "Create", "Modify" and "Test" lines. */
function listed(task: Task): { create: string[]; modify: string[]; test: string[] } {
  const out = { create: [] as string[], modify: [] as string[], test: [] as string[] };
  for (const line of partOf(task).lines) {
    const row = /^- (Create|Modify|Test): (.*)$/.exec(line);
    if (!row) continue;
    const kind = row[1]!.toLowerCase() as 'create' | 'modify' | 'test';
    for (const [, path] of row[2]!.matchAll(/`([^`]+)`/g)) out[kind].push(path!);
  }
  return out;
}

/**
 * The files a task gives, in the order the plan has them.
 * A block is a file when the line above it names one. A code block that nothing names is the task's next test file.
 * A block that only shows a piece of code, such as one line of a layout, is skipped.
 */
function filesOf(task: Task): File[] {
  const out: File[] = [];
  const tests = listed(task).test;
  let next = 0;
  for (const block of blocks(partOf(task))) {
    if (!isCode(block.lang)) continue;
    const file = fileNamed(block.before) ?? (isFence(block.before) ? undefined : tests[next++]);
    if (file) out.push({ file, body: block.body, line: block.line });
  }
  return out;
}

/** The code blocks of an appendix section that are whole files. */
function filesUnder(heading: RegExp): File[] {
  return blocks(section(heading)).flatMap((block) => {
    const file = fileNamed(block.before);
    return file && isCode(block.lang) ? [{ file, body: block.body, line: block.line }] : [];
  });
}

/** What the last step of a task says. Task 1.6: "Expected: PASS, 14 tests." Task 1.9: "Expected: PASS, 50 tests: …". */
function promised(task: Task): number {
  const said = partOf(task).lines.filter((line) => line.includes('Expected: PASS')).at(-1);
  const count = said ? /\D(\d+)\D*$/.exec(said.trim()) : null;
  if (!count) throw new Error(`Task ${task} of plan.md does not say how many tests pass at its end.`);
  return Number(count[1]);
}

/** The names a task says it produces: the identifiers in backticks on its "Produces" line, with or without their arguments. */
function produced(task: Task): string[] {
  const line = partOf(task).lines.find((l) => l.startsWith('**Produces:**')) ?? '';
  return [...line.matchAll(/`([A-Za-z_]\w*)(?:\([^`]*\))?`/g)].map((m) => m[1]!);
}

// The two settings of Task 1.1 that these tasks use: the type check's and the test runner's.
const skeleton = blocks(section(/^### Task 1\.1: /));
const fromSkeleton = (is: (block: Block) => boolean, what: string): Block => {
  const block = skeleton.find(is);
  if (!block) throw new Error(`plan.md gives no ${what} in Task 1.1.`);
  return block;
};
const TSCONFIG = fromSkeleton((b) => b.lang === 'json' && b.body.some((line) => line.includes('"compilerOptions"')), 'tsconfig.json');
const VITEST_CONFIG = fromSkeleton((b) => b.lang === 'ts' && (b.body[0]?.includes("'vitest/config'") ?? false), 'vitest.config.ts');
const PROJECT = fromSkeleton((b) => b.lang === 'json' && b.body.some((line) => line.includes('"scripts"')), 'package.json');

/** The three packages Step 3 of Task 1.6 brings in, by the line that installs them. */
const installLine = partOf('1.6').lines.find((line) => line.includes('npm install --save-dev ')) ?? '';
const PACKAGES: Record<string, string> = Object.fromEntries(
  (/`npm install --save-dev ([^`]+)`/.exec(installLine)?.[1] ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((spec) => {
      const at = spec.lastIndexOf('@');
      return [spec.slice(0, at), spec.slice(at + 1)];
    }),
);
/** What Step 3 of Task 1.6 says its two scripts print: "Expected: two font lines, then `Copied 44 icons. …`." */
const ICONS_SAID = /then `([^`]+)`/.exec(partOf('1.6').lines.find((line) => line.startsWith('Expected: two font lines')) ?? '')?.[1];

// What the runs said. Every scratch copy has its own.

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; failures: Failure[] };
type Run = { files: TestFile[]; status: number | null; errors: string[]; printed: string };
type Ran = { status: number | null; stdout: string; stderr: string };
/** What a task made: every file it added, and how that list stands against the one the plan gives. */
type Created = { added: string[]; missing: string[]; unlisted: string[] };
/** Lines a tool reported, split by whether they are in a file of Tasks 1.6 to 1.9 or in a file of an earlier task. */
type Reported = { ofTheseTasks: string[]; ofEarlierTasks: string[] };
/** What Step 3 of Task 1.6 left on disk. */
type OnDisk = { fonts: boolean; symbols: number; licence: boolean };
/** One stylesheet the probe gave the plan's check, and what the check said. `says` is what one of its errors must say. */
type LintSaid = {
  group: string;
  what: string;
  css: string;
  expect: 'accept' | 'refuse';
  says?: string;
  errors?: string[] | string;
  notRun?: string;
};
/** What the probe asked the plan's catalog and renderer, and what they answered. */
type RenderSaid = { name: string; html?: string; threw?: string; notRun?: string; differ?: string[] };

type Said = {
  atEndOf: Partial<Record<Task, Run>>;
  all?: Run;
  notBroughtIn?: string;
  fonts?: Ran;
  icons?: Ran;
  onDisk?: OnDisk;
  created: Partial<Record<Task, Created>>;
  notDefined: Partial<Record<Task, string[]>>;
  typeErrors: Reported;
  lint: Reported;
  stylesheet?: LintSaid[];
  rendered?: RenderSaid[];
  /** Only on the plan as it is, as its last steps: the faults put back on their own, and what the runs said then. */
  oldLinks?: { contract: TestFile[]; rendered: RenderSaid[] };
  oldFontReading?: LintSaid[];
  /** The same for the old rule of a navigation label, which issue #50 replaced: what the probe answered then. */
  oldLabelRule?: RenderSaid[];
  /** The same with the mark of the label of a figure taken off hero-1 (issue #71): the plan's own contract test of Task 1.9. */
  oneMarkOff?: TestFile[];
  /** A step that could not be run, and why. What comes after it is not run either. */
  stopped: string[];
};

/** The checks this test makes, by name. */
type Check =
  | 'tests'
  | 'fonts and icons'
  | 'files'
  | 'names'
  | 'type check'
  | 'lint'
  | 'later tests'
  | 'stylesheet accepts'
  | 'stylesheet refuses other layouts'
  | 'stylesheet refuses colours and fonts'
  | 'stylesheet refuses an unknown step'
  | 'stylesheet refuses an address'
  | 'stylesheet refuses an escape'
  | 'stylesheet reads a property without its case'
  | 'stylesheet refuses an at-rule'
  | 'stylesheet refuses a quoted file'
  | 'stylesheet refuses a variable that is not the layout’s own'
  | 'stylesheet reads the fallback of attr()'
  | 'stylesheet refuses a border that names its line style twice'
  | 'stylesheet on disk'
  | 'photo part'
  | 'header links'
  | 'links from a folder'
  | 'empty navigation label';

/** Where a file of a copy came from. */
type Origin = 'plan' | 'stand-in' | 'probe';
/**
 * A fault planted in a copy of the plan. In `file`, the text `good` gives way to `fault`, or a second file, `also`,
 * is made beside it that the plan does not list.
 * `check` is the one that must report it, with a line that `shows` matches.
 * The faults are chosen so that each one hides none of the others. A fault that stops a file from loading, such as
 * leaving a file out, would make every check after it fail for the wrong reason.
 */
type Fault = { file: string; good?: string; fault?: string; also?: { file: string; body: string }; check: Check; shows: RegExp };

/** One copy of the plan, in a scratch folder, and what the runs on it said. */
type Copy = {
  folder: string;
  /** Where each file came from, and for a file of the plan the line of the plan its first line is on. */
  origin: Map<string, Origin>;
  line: Map<string, number>;
  /** The faults that are not in the copy yet. */
  toPlant: Fault[];
  /** The faults the copy holds. */
  planted: Fault[];
  said: Said;
};

// The scratch folders, each removed after the test. The first holds the plan's files exactly as the plan gives them,
// and then the stand-ins and the probes of this test. The second holds the same with faults planted in it.
const FOLDERS: string[] = [];
/** The copy that is being built and run. Nothing reads it after its runs are over. */
let copy: Copy;
/** The copy without a fault, and the copy with faults planted in it. */
let clean: Copy;
let faulty: Copy;

const emptySaid = (): Said => ({
  atEndOf: {},
  created: {},
  notDefined: {},
  typeErrors: { ofTheseTasks: [], ofEarlierTasks: [] },
  lint: { ofTheseTasks: [], ofEarlierTasks: [] },
  stopped: [],
});

/** A new, empty copy in a new scratch folder. */
function newCopy(faults: Fault[]): Copy {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-tasks-1-6-to-1-9-'));
  FOLDERS.push(folder);
  copy = { folder, origin: new Map(), line: new Map(), toPlant: [...faults], planted: [], said: emptySaid() };
  return copy;
}

/**
 * Writes one file into the copy, making the folders it needs, and remembers where it came from.
 * A fault planted for this file goes in where the plan still has the good line.
 */
function write(file: string, body: string, origin: Origin, line: number): void {
  let also: { file: string; body: string } | undefined;
  for (const fault of copy.toPlant.filter((one) => one.file === file)) {
    if (fault.also || (fault.good !== undefined && body.includes(fault.good))) {
      copy.toPlant.splice(copy.toPlant.indexOf(fault), 1);
      copy.planted.push(fault);
      body = body.replace(fault.good ?? '', fault.fault ?? '');
      also = fault.also;
    }
  }
  mkdirSync(dirname(join(copy.folder, file)), { recursive: true });
  writeFileSync(join(copy.folder, file), body);
  copy.origin.set(file, origin);
  copy.line.set(file, line);
  if (also) write(also.file, also.body, 'probe', 1);
}

/** The text of a block of the plan, as a file: one line after the other, ended by a newline. */
const text = ({ body }: { body: string[] }): string => `${body.join('\n')}\n`;

/** Every file under the four folders of the copy, from its folder on, with `/` between folders on every system. */
function filesIn(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else out.push(relative(copy.folder, path).split(sep).join('/'));
    }
  };
  for (const dir of DIRS) if (existsSync(join(copy.folder, dir))) walk(join(copy.folder, dir));
  return out.sort();
}

/**
 * Runs a program in a folder, with LF line endings on every system. It is Node, unless another program is named.
 *
 * The variables that mark this process as a test worker, such as VITEST_WORKER_ID, are left out, so that the run
 * inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[], cwd: string, command = process.execPath, shell = false): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)),
  );
  env.NO_COLOR = '1';
  const child = spawnSync(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell });
  if (child.error) throw child.error;
  const lf = (value: string): string => value.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

const firstLine = (value: string): string => value.split('\n')[0] ?? '';
const lastLine = (value: string): string => value.trimEnd().split('\n').at(-1) ?? '';

/** A message without the colour codes a runner adds, even when it was asked for none. Each one is ESC, then "[", digits and "m". */
function plain(value: string): string {
  const esc = String.fromCharCode(27);
  return value
    .split(esc)
    .map((part, at) => (at === 0 ? part : part.replace(/^\[\d*m/, '')))
    .join('');
}

/** The line of what a run printed that says what went wrong: the first one that names an error, and the one after it. */
function why(output: string): string {
  const lines = plain(output)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');
  const named = lines.findIndex((line) => /error/i.test(line));
  return named === -1 ? (lines[0] ?? '') : lines.slice(named, named + 2).join(' ');
}

/** Where a line of a scratch file is: in the plan for a file of the plan, and in its own file for the others. */
function where(file: string, line: number): string {
  const start = copy.line.get(file);
  const origin = copy.origin.get(file);
  if (start !== undefined && origin === 'plan') return `${file}, plan.md line ${start + line - 1}`;
  const from = origin === 'stand-in' ? ', a stand-in written from the tables of the plan' : origin === 'probe' ? ', a probe of this test' : '';
  return `${file}${from}, line ${line}`;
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
  unhandledErrors?: string[];
};

/**
 * Runs test files of the copy, as "Run and see it pass" does, and reads what the run reported.
 * No files means every test file the settings of Task 1.1 include, which is what `npm run test` runs.
 */
function runTests(files: string[]): Run {
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', ...files, '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`], copy.folder);
  if (!existsSync(join(copy.folder, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as JsonReport;
  const reported: TestFile[] = json.testResults.map((file) => {
    const name = inside(copy.folder, file.name);
    const tests = file.assertionResults;
    const failures: Failure[] = tests
      .filter((one) => one.status !== 'passed')
      .map((one) => {
        const message = plain(one.failureMessages[0] ?? '');
        // The first line of the message, and the line of the test that failed.
        const place = /(tests\/unit\/[\w.-]+\.test\.tsx?):(\d+):\d+/.exec(message);
        return {
          test: one.fullName,
          reason: `${firstLine(message) || one.status}${place ? ` (${where(place[1] ?? name, Number(place[2]))})` : ''}`,
        };
      });
    // A file that could not be loaded reports no tests. Its own message says why.
    if (tests.length === 0 && file.status !== 'passed') {
      failures.push({ test: '(the file could not be run)', reason: why(file.message) });
    }
    return { file: name, total: tests.length, passed: tests.filter((one) => one.status === 'passed').length, failures };
  });
  // A file the run did not look at is said here too, so that it cannot pass by being forgotten.
  for (const file of files) {
    if (!reported.some((entry) => entry.file === file)) {
      reported.push({ file, total: 0, passed: 0, failures: [{ test: '(not run)', reason: 'Vitest found no tests in this file.' }] });
    }
  }
  return { files: reported, status: ran.status, errors: (json.unhandledErrors ?? []).map(plain), printed: ran.stdout };
}

/**
 * "npx tsc --noEmit" in the copy: each line TypeScript reports, and where it is.
 * A file of an earlier task is kept apart: this test holds Tasks 1.6 to 1.9 to the type check, and only reports the rest.
 */
function typeErrors(): Reported {
  const out: Reported = { ofTheseTasks: [], ofEarlierTasks: [] };
  const ran = run([TSC, '--noEmit'], copy.folder);
  if (ran.status === 0) return out;
  const found: [string, number, string][] = [];
  // An error that TypeScript explains over several lines is kept together, so that the line that names the cause is not lost.
  for (const line of plain(ran.stdout).split('\n')) {
    const head = /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line);
    if (head) found.push([head[1] ?? '', Number(head[2]), head[3] ?? '']);
    else if (/^\s+\S/.test(line) && found.length > 0 && found.at(-1)![2].length < 400) found.at(-1)![2] += ` ${line.trim()}`;
  }
  for (const [file, line, message] of found) {
    (ofTheseTasks(file) ? out.ofTheseTasks : out.ofEarlierTasks).push(`${where(file, line)}: ${message}`);
  }
  if (found.length === 0) out.ofTheseTasks.push(`tsc exited with code ${ran.status}:\n${ran.stdout}${ran.stderr}`);
  return out;
}

type LintFinding = { filePath: string; messages: { line: number; ruleId: string | null; message: string }[] };

/** "npm run lint" in the copy: each problem ESLint reports, and where it is. Kept apart the same way. */
function lintProblems(): Reported {
  const out: Reported = { ofTheseTasks: [], ofEarlierTasks: [] };
  const report = 'eslint-report.json';
  const ran = run([ESLINT, '.', '--format', 'json', '--output-file', report], copy.folder);
  if (!existsSync(join(copy.folder, report))) throw new Error(`ESLint did not run:\n${ran.stdout}\n${ran.stderr}`);
  const findings = JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as LintFinding[];
  for (const file of findings) {
    const name = inside(copy.folder, file.filePath);
    const lines = file.messages.map((problem) => `${where(name, problem.line)}: ${problem.message}`);
    (ofTheseTasks(name) ? out.ofTheseTasks : out.ofEarlierTasks).push(...lines);
  }
  return out;
}

/** Whether a line of "Files:" names a file. A `*` in it stands for any name: "`src/site/icons/symbols/*.svg`". */
function isOneOf(named: string, file: string): boolean {
  const pattern = named.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\\*', '[^/]*');
  return new RegExp(`^${pattern}$`).test(file);
}

/** Holds what a task created against what it lists under "Files:": its definition of done. */
function againstTheList(task: Task, before: string[], after: string[]): Created {
  const { create, modify, test } = listed(task);
  const named = [...create, ...modify, ...test];
  const added = after.filter((file) => !before.includes(file));
  return {
    added,
    // A file the task lists that is not there at the end of the task.
    missing: [...create, ...test].filter((path) => !after.some((file) => isOneOf(path, file))),
    // A file the task made that its list does not name.
    unlisted: added.filter((file) => !named.some((path) => isOneOf(path, file))),
  };
}

/** Whether a file of the copy is one of Tasks 1.6 to 1.9: made by one of them, or a stand-in or a probe of this test. */
function ofTheseTasks(file: string): boolean {
  const origin = copy.origin.get(file);
  return TASKS.some((task) => copy.said.created[task]?.added.includes(file)) || origin === 'stand-in' || origin === 'probe';
}

/** The names a task says it produces that nothing in the copy exports at the end of the task. */
function notDefined(task: Task): string[] {
  const sources = filesIn()
    .filter((file) => file.startsWith('src/') && /\.tsx?$/.test(file))
    .map((file) => readFileSync(join(copy.folder, file), 'utf8'));
  return produced(task).filter(
    (name) => !sources.some((source) => new RegExp(`^export (?:const|let|function|interface|type|class) ${name}\\b`, 'm').test(source)),
  );
}

/** Step 3 of Task 1.6: bring in the fonts and the icons, with the three packages the plan installs. */
function bringIn(): void {
  const project = JSON.parse(PROJECT.body.join('\n')) as Record<string, unknown>;
  writeFileSync(
    join(copy.folder, 'package.json'),
    `${JSON.stringify({ name: project['name'], private: true, type: project['type'], devDependencies: PACKAGES }, null, 2)}\n`,
  );
  // When npm's program is not where the three places say, "npm" is asked for through the shell, as a person types it.
  const install = ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--no-progress'];
  const npm = findNpm();
  const installed = npm ? run([npm, ...install], copy.folder) : run(install, copy.folder, 'npm', true);
  if (installed.status !== 0) {
    copy.said.notBroughtIn = `npm install did not finish, so the two scripts were not run. Not run:\n${installed.stderr.trim()}`;
    return;
  }
  copy.said.fonts = run(['scripts/copy-fonts.mjs'], copy.folder);
  copy.said.icons = run(['scripts/build-icons.mjs'], copy.folder);
  const symbols = join(copy.folder, 'src/site/icons/symbols');
  copy.said.onDisk = {
    fonts: ['fraunces', 'inter'].every((id) => existsSync(join(copy.folder, 'public/fonts', id, 'LICENSE'))),
    symbols: existsSync(symbols) ? readdirSync(symbols).length : 0,
    licence: existsSync(join(copy.folder, 'src/site/icons/LICENSE')),
  };
}

/** What a probe printed: one object for each line that starts with its mark. */
function printed(output: string, mark: string): Record<string, unknown>[] {
  return output
    .split('\n')
    .filter((line) => line.startsWith(mark))
    .map((line) => JSON.parse(line.slice(mark.length)) as Record<string, unknown>);
}

/**
 * Runs a probe that this test writes into the copy, and returns what the probe printed.
 * The probe is removed afterwards. When the file could not be run, the one thing it says is why.
 */
function probe<T>(file: string, source: string, mark: string): T[] {
  write(file, source, 'probe', 1);
  try {
    const ran = runTests([file]);
    const said = printed(ran.printed, mark) as T[];
    if (said.length > 0) return said;
    const reason = ran.files[0]?.failures.map((f) => f.reason).join('; ');
    return [{ notRun: reason || 'the probe printed nothing.' } as T];
  } finally {
    rmSync(join(copy.folder, file));
  }
}

// The steps, in the order a builder takes them. Each one adds to the copy and runs what its task says to run.

function start(): void {
  write('tsconfig.json', text(TSCONFIG), 'plan', TSCONFIG.line);
  write('vitest.config.ts', text(VITEST_CONFIG), 'plan', VITEST_CONFIG.line);
  // The lint settings are the repository's own file. Task 1.1 merged it with one block the plan does not have,
  // which names the two globals a script uses (#2), so this is what `npm run lint` runs.
  writeFileSync(join(copy.folder, 'eslint.config.js'), readFileSync(join(ROOT, 'eslint.config.js'), 'utf8'));
  for (const file of filesOfTasks1_2To1_5()) write(file.file, text(file), 'plan', file.line);
}

/** Puts the files of a task into the copy, then runs its tests where the task says to. */
function build(task: Task, code: File[], standIns: boolean): void {
  const before = filesIn();
  for (const file of code) write(file.file, text(file), 'plan', file.line);
  if (standIns) {
    for (const [file, body] of Object.entries(REFERENCE_LAYOUTS)) write(file, body, 'stand-in', 1);
  }
  if (task === '1.6') bringIn();
  copy.said.created[task] = againstTheList(task, before, filesIn());
  copy.said.notDefined[task] = notDefined(task);
  if (task !== '1.9') copy.said.atEndOf[task] = runTests(listed(task).test);
}

/** Once Task 1.9 is in: everything `npm run check` runs over the files of the plan, except the sweep, which needs a browser. */
function checkAll(): void {
  // A probe for the type check. It says nothing until a layout is given the whole design.
  const probeFile = 'tests/unit/plan-design-probe.ts';
  write(
    probeFile,
    [
      "import type { LayoutProps } from '../../src/site/contract/section';",
      "import type { Design } from '../../src/site/spec/design';",
      '',
      '/** A layout is given the whole design. This line is an error until the contract has it. */',
      'export const wholeDesign: Design = ({} as LayoutProps).design;',
      '',
    ].join('\n'),
    'probe',
    1,
  );
  try {
    copy.said.all = runTests([]);
    copy.said.typeErrors = typeErrors();
    copy.said.lint = lintProblems();
  } finally {
    rmSync(join(copy.folder, probeFile));
  }
}

/**
 * `says` is for a stylesheet that must be refused: what one of its errors must say, as a regular expression without
 * its slashes, matched without regard to case. So a stylesheet is not refused rightly by an error about something else.
 */
type LintCase = {
  group: 'accept' | 'another layout' | 'font' | 'colour' | 'step' | 'address' | 'escape' | 'case' | 'at-rule' | 'quoted' | 'variable' | 'fallback' | 'border';
  what: string;
  css: string;
  says?: string;
};

// What is held up to the stylesheet check of the plan, one stylesheet at a time. The first group is what the plan
// tells every layout to write, starting with the class names of the worked example of E.4. The other groups are
// what the vision says the check refuses: "No raw colour and no hard-coded font", and nothing outside its own root.
// The next three are what issue #44 found the check passing: a step is one of the eleven of ALPHA_STEPS, as
// `alphaSteps()` makes it, with two digits; an address in url() and an escape hide a colour from a check that
// reads words.
// The last five are what issue #59 found the check passing: a property is read with its case, so a font under FONT
// is not read; no at-rule is read but @font-face, and that one by its exact case; a quoted string is taken out
// before the words are read, and CSS reads one as a file; a layout sets a font of the theme, a colour role or a
// style token in its own scope; and what follows the comma of attr() is not read. Each says what its error must say.
// The last is what issue #71 found the check passing: a border that writes a line-style word beside
// var(--border-style), which holds the style of the line, so that no browser draws the border.
const LINT_CASES: LintCase[] = [
  { group: 'accept', what: 'the root class on its own', css: '.s-faq-1 { color: var(--ink); background: var(--bg); }' },
  { group: 'accept', what: 'the root class followed by a hyphen', css: '.s-faq-1-inner { display: grid; gap: var(--space-content); }' },
  { group: 'accept', what: 'a rule inside a media query', css: '@media (min-width: 640px) { .s-faq-1 .item { gap: var(--space-gap); } }' },
  { group: 'accept', what: 'a rule that starts with the class the script of the page adds', css: '.js .s-faq-1-item { opacity: 1; }' },
  {
    group: 'accept',
    what: "the layout's own variable",
    css: '.s-faq-1 { --s-faq-1-gap: 4px; gap: var(--s-faq-1-gap); border: 1px solid var(--line-strong); }',
  },
  { group: 'accept', what: 'the smallest touch target', css: '.s-faq-1-question { min-height: var(--tap-min); }' },
  { group: 'accept', what: 'a colour mixed from two tokens', css: '.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }' },
  { group: 'accept', what: 'a rule that sets no colour of its own', css: '.s-faq-1 { background: transparent; color: currentColor; border-color: inherit; }' },
  { group: 'accept', what: 'a font that is a token', css: '.s-faq-1-title { font-family: var(--font-display); font-weight: var(--weight-display); }' },
  { group: 'accept', what: 'a font written with tokens, the short way', css: '.s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); }' },
  { group: 'accept', what: 'a font written with a token, a number and a font that is a token', css: '.s-faq-1 { font: var(--weight-bold) 1.5rem/1.25 var(--font-body); }' },
  {
    group: 'accept',
    what: 'a font whose family is a variable of the layout that holds one',
    css: '.s-faq-1 { --s-faq-1-face: var(--font-body); font: normal var(--text-lg)/var(--leading-snug) var(--s-faq-1-face); }',
  },
  { group: 'accept', what: 'a see-through step of a colour role', css: '.s-faq-1 { color: var(--ink-15); background: var(--on-dark-30); border-color: var(--line-strong-50); }' },
  { group: 'accept', what: 'a see-through step below ten, which two digits write', css: '.s-faq-1 { box-shadow: 0 1px 2px var(--ink-05); }' },
  { group: 'accept', what: 'a keyframe named after the layout', css: '@keyframes s-faq-1-spin { to { rotate: 90deg; } }' },
  { group: 'accept', what: 'an empty stylesheet', css: '' },
  // What must still pass once the check reads a property without its case, and reads at-rules and quoted strings
  // (issue #59). A quoted string is allowed where CSS reads it as text: in content and in the four grid properties.
  { group: 'accept', what: 'a font written with tokens under a property in capitals', css: '.s-faq-1 { FONT: var(--text-2xl)/1.2 var(--font-body); }' },
  { group: 'accept', what: 'under a property in capitals, a family that is a token', css: '.s-faq-1-title { Font-Family: var(--font-display); }' },
  { group: 'accept', what: '@media in capitals', css: '@MEDIA (min-width: 600px) { .s-faq-1 { color: var(--ink) } }' },
  { group: 'accept', what: 'a rule inside @supports', css: '@supports (display: grid) { .s-faq-1 { display: grid; } }' },
  { group: 'accept', what: 'a rule inside @container', css: '@container (min-width: 400px) { .s-faq-1 { gap: var(--space-gap); } }' },
  { group: 'accept', what: 'a keyframe with a prefix', css: '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }' },
  { group: 'accept', what: 'a quoted string in content', css: '.s-faq-1-item::before { content: "→" }' },
  { group: 'accept', what: 'a quoted string in grid-template-areas', css: '.s-faq-1 { display: grid; grid-template-areas: "a b" "a c"; }' },
  { group: 'accept', what: 'a quoted string in grid-area', css: '.s-faq-1-item { grid-area: "a"; }' },
  { group: 'accept', what: 'a quoted string in grid', css: '.s-faq-1 { grid: "a" 1fr "b" 2fr / 1fr; }' },
  { group: 'accept', what: 'a quoted string in grid-template', css: '.s-faq-1 { grid-template: "a" 1fr / 1fr; }' },
  { group: 'accept', what: 'the layout’s own variable, set on its own', css: '.s-faq-1 { --s-faq-1-gap: 4px }' },
  { group: 'accept', what: 'a fallback of attr() that is a token', css: '.s-faq-1 { color: attr(data-tone type(<color>), var(--ink)); }' },
  { group: 'another layout', what: 'the class of another layout number', css: '.s-faq-10-x { color: var(--ink); }' },
  { group: 'another layout', what: 'the class of another layout', css: '.s-faq-2-x { color: var(--ink); }' },
  { group: 'another layout', what: 'the class of another layout inside a rule of its own', css: '.s-faq-1 .s-faq-2-x { color: var(--ink); }' },
  { group: 'another layout', what: 'an element on its own', css: 'h2 { margin: 0; }' },
  { group: 'another layout', what: 'a shared part on its own', css: '.ui-card { margin: 0; }' },
  { group: 'another layout', what: 'a rule inside a media query that is not under the root class', css: '@media (min-width: 640px) { .item { gap: 4px; } }' },
  { group: 'another layout', what: 'an unknown token', css: '.s-faq-1 { color: var(--nope); }' },
  { group: 'font', what: 'a font loaded by a layout', css: '@font-face { font-family: X; }' },
  { group: 'font', what: 'a hard-coded font', css: '.s-faq-1 { font-family: Georgia, serif; }' },
  { group: 'font', what: 'a hard-coded font, the short way', css: '.s-faq-1 { font: bold 1rem Arial; }' },
  { group: 'font', what: 'a system font', css: '.s-faq-1 { font-family: system-ui, sans-serif; }' },
  { group: 'font', what: 'a system font, the short way', css: '.s-faq-1 { font: caption; }' },
  ...['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar'].map(
    (word): LintCase => ({ group: 'font', what: `the system font ${word}, after a size`, css: `.s-faq-1 { font: 1rem ${word}; }` }),
  ),
  ...['aqua', 'fuchsia', 'snow', 'lightblue', 'coral', 'rebeccapurple'].map(
    (keyword): LintCase => ({ group: 'colour', what: `the colour keyword ${keyword}`, css: `.s-faq-1 { color: ${keyword}; }` }),
  ),
  ...['color(display-p3 1 0 0)', 'hwb(90 10% 10%)', 'lab(50% 40 59.5)', 'lch(50% 70 40)', 'rgb(1 2 3)', 'hsl(120 100% 50%)', 'oklab(0.5 0.1 0.1)', 'oklch(0.5 0.1 120)'].map(
    (colour): LintCase => ({ group: 'colour', what: `the colour function ${colour.split('(')[0]}()`, css: `.s-faq-1 { background: ${colour}; }` }),
  ),
  { group: 'colour', what: 'a raw colour', css: '.s-faq-1 { color: #fff; }' },
  { group: 'colour', what: 'a see-through raw colour', css: '.s-faq-1 { background: rgba(0, 0, 0, 0.5); }' },
  { group: 'colour', what: 'a named colour', css: '.s-faq-1 { border-color: white; }' },
  { group: 'colour', what: 'a named colour inside a mix of tokens', css: '.s-faq-1 { color: color-mix(in srgb, var(--ink) 80%, red); }' },
  { group: 'step', what: 'a step written with one digit, which nothing makes', css: '.s-faq-1 { color: var(--ink-5); }' },
  { group: 'step', what: 'a step that none of the eleven is', css: '.s-faq-1 { color: var(--ink-07); }' },
  { group: 'step', what: 'a name that starts like a role and a hyphen', css: '.s-faq-1 { color: var(--action-hover-x); }' },
  { group: 'step', what: 'a step that none of the eleven is, as what a var() falls back to', css: '.s-faq-1 { color: var(--ink, var(--ink-99)); }' },
  {
    group: 'address',
    what: 'a colour inside an address',
    css: `.s-faq-1 { mask-image: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><path fill='%23c0ffee'/></svg>"); }`,
  },
  {
    group: 'address',
    what: 'a colour named with a word inside an address',
    css: `.s-faq-1 { mask-image: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><path fill='white'/></svg>"); }`,
  },
  { group: 'address', what: 'a colour named with a word inside an address that is not quoted', css: '.s-faq-1 { mask-image: url(data:image/svg+xml,<path fill=white/>); }' },
  { group: 'address', what: 'a file linked from a layout', css: '.s-faq-1 { mask-image: url(./arrow.svg); }' },
  { group: 'address', what: 'an address in a variable of the layout', css: '.s-faq-1 { --s-faq-1-mask: url(./arrow.svg); mask-image: var(--s-faq-1-mask); }' },
  { group: 'escape', what: 'a colour written with an escape', css: '.s-faq-1 { color: \\72 ed; }' },
  { group: 'escape', what: 'a colour named with a word and written with an escape', css: '.s-faq-1 { color: r\\65 d; }' },
  { group: 'escape', what: 'the class of another layout, written with an escape in a selector', css: '.s-faq-1 .s-faq-\\32 -x { color: var(--ink); }' },
  { group: 'escape', what: 'a class written with an escape in a selector', css: '.s-faq-1 .it\\65 m { margin: 0; }' },
  // The property was read with its case, so under FONT nothing of a font was read. A colour in the same line was
  // caught all the same, because every value is read for one.
  { group: 'case', what: 'a font named under FONT, in capitals', css: '.s-faq-1 { FONT: 1rem Arial; }', says: 'hard-coded font' },
  { group: 'case', what: 'a family named under FONT-FAMILY, in capitals', css: '.s-faq-1 { FONT-FAMILY: Georgia; }', says: 'hard-coded font' },
  { group: 'case', what: 'a family of the system under FONT-FAMILY, in capitals', css: '.s-faq-1 { FONT-FAMILY: system-ui; }', says: 'hard-coded font' },
  { group: 'case', what: 'a font of the system under Font', css: '.s-faq-1 { Font: caption; }', says: 'font of the system' },
  { group: 'case', what: 'a font of the system under FONT, in capitals', css: '.s-faq-1 { FONT: small-caption; }', says: 'font of the system' },
  { group: 'case', what: 'a family in quotes under font-Family', css: '.s-faq-1 { font-Family: "Comic Sans MS"; }', says: 'hard-coded font' },
  // No at-rule was read but @font-face, and that one by its exact case. The plan allows @media, @supports, @container
  // and @keyframes, and refuses every other at-rule by its name. The first six are the lines of issue #59, and the
  // last two follow from that list.
  { group: 'at-rule', what: 'a stylesheet brought in with @import', css: '@import url(./x.css);', says: '@import' },
  { group: 'at-rule', what: 'a stylesheet of another server, brought in with @import', css: '@import "https://x.test/a.css";', says: '@import' },
  { group: 'at-rule', what: '@import inside @media', css: '@media (min-width: 600px) { @import url(./x.css); }', says: '@import' },
  { group: 'at-rule', what: '@import in capitals', css: '@IMPORT url(./x.css);', says: '@import' },
  { group: 'at-rule', what: '@font-face in another case', css: '@Font-Face { src: local(Arial); }', says: '@font-face' },
  { group: 'at-rule', what: '@namespace, which names an address', css: '@namespace url(http://www.w3.org/1999/xhtml);', says: '@namespace' },
  { group: 'at-rule', what: '@charset', css: '@charset "utf-8";', says: '@charset' },
  { group: 'at-rule', what: '@layer', css: '@layer s-faq-1 { .s-faq-1 { color: var(--ink); } }', says: '@layer' },
  // A quoted string is taken out before the words are read. CSS reads one as a file in these four image functions,
  // where image-set(url(a.svg) 1x) was refused and image-set("a.svg" 1x) was not.
  { group: 'quoted', what: 'a quoted file in image-set()', css: '.s-faq-1 { background-image: image-set("./arrow.svg" 2x); }', says: 'quoted' },
  {
    group: 'quoted',
    what: 'a quoted file in -webkit-image-set()',
    css: '.s-faq-1 { background-image: -webkit-image-set("a.png" 1x, "b.png" 2x); }',
    says: 'quoted',
  },
  { group: 'quoted', what: 'a quoted file in image()', css: '.s-faq-1 { background-image: image("./a.svg"); }', says: 'quoted' },
  { group: 'quoted', what: 'a quoted file in cross-fade()', css: '.s-faq-1 { background-image: cross-fade("a.png", "b.png", 50%); }', says: 'quoted' },
  // A layout sets a variable that is not its own. The first four set a font of the theme, and a browser inside the
  // layout draws it. The last three are what issue #59 leaves to settle, under its one rule: a layout sets no
  // variable but its own. "--ink: var(--accent)" of the issue is refused for another reason, as an unknown token,
  // because no role is named accent, so the role is set to one that exists.
  { group: 'variable', what: 'a font token set to Arial', css: '.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', says: '--font-body' },
  { group: 'variable', what: 'a font token set to a family in quotes', css: '.s-faq-1 { --font-display: "Comic Sans MS"; }', says: '--font-display' },
  { group: 'variable', what: 'a font token set on a class of the layout', css: '.s-faq-1-inner { --font-display: "Comic Sans MS"; }', says: '--font-display' },
  {
    group: 'variable',
    what: 'a font token set to a variable of the layout that holds a family',
    css: '.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }',
    says: '--font-body',
  },
  { group: 'variable', what: 'a colour role set to another role', css: '.s-faq-1 { --ink: var(--action); }', says: '--ink' },
  { group: 'variable', what: 'a style token set by the layout', css: '.s-faq-1 { --text-body: 8px; }', says: '--text-body' },
  { group: 'variable', what: 'the smallest touch target, lowered by the layout', css: '.s-faq-1 { --tap-min: 20px; }', says: '--tap-min' },
  // What follows the comma inside attr() is a fallback, as it is inside var(), and it was not read. A colour written
  // as a number was caught there by chance, and one named with a word was not.
  { group: 'fallback', what: 'a colour named with a word, as what attr() falls back to', css: '.s-faq-1 { color: attr(data-tone type(<color>), red); }', says: 'raw colour' },
  // What must still pass, since the check reads the line style of a border: the way Appendix D.3, E.4 and M write
  // one, and a line style written out beside another token.
  { group: 'accept', what: 'a border that takes its line style from --border-style', css: '.s-faq-1-list { border-top: var(--border-w) var(--border-style) var(--line); }' },
  { group: 'accept', what: 'a border whose line style is written out, beside another token', css: '.s-faq-1 { border: var(--btn-border-w) solid transparent; }' },
  { group: 'border', what: 'a border with --border-style and a line-style word beside it', css: '.s-faq-1-list { border-top: var(--border-w) var(--border-style) solid var(--line); }', says: 'style of the line twice' },
  { group: 'border', what: 'a border with --border-style and dashed beside it', css: '.s-faq-1 { border: var(--border-w) var(--border-style) dashed var(--line-strong); }', says: 'style of the line twice' },
  { group: 'border', what: 'a border with --border-style and none beside it, inside a media query', css: '@media (min-width: 600px) { .s-faq-1 { border-block-end: var(--border-w) var(--border-style) none var(--line); } }', says: 'style of the line twice' },
];

// Every reference layout of Task 1.9, as "type/number": the plan's own faq/1 and the five stand-ins.
const REFERENCE = [
  'faq/1',
  ...Object.keys(REFERENCE_LAYOUTS)
    .filter((file) => file.endsWith('/style.css'))
    .map((file) => file.slice('src/site/sections/'.length, -'/style.css'.length)),
];

/**
 * The probe for the stylesheet check. It gives the plan's own check each stylesheet and prints what the check said.
 * Last, it reads the stylesheet of every reference layout from the disk of the copy, as the catalog does, and holds
 * that up too.
 */
const LINT_PROBE = [
  "import { readFileSync } from 'node:fs';",
  "import { describe, it } from 'vitest';",
  "import { lintLayoutCss } from '../../src/site/contract/lint';",
  "import type { SectionType } from '../../src/site/spec/design';",
  '',
  '/** One stylesheet held up to the check. `key` names a layout whose stylesheet is read from the disk of the copy, as "faq/1". */',
  "type Case = { group: string; what: string; css: string; expect: 'accept' | 'refuse'; key?: string };",
  `const CASES: Case[] = ${JSON.stringify(LINT_CASES.map((c) => ({ ...c, expect: c.group === 'accept' ? 'accept' : 'refuse' })))};`,
  `const ON_DISK: Case[] = ${JSON.stringify(
    REFERENCE.map((key) => ({ group: 'accept', what: `the stylesheet on disk of ${key}`, css: '', key, expect: 'accept' })),
  )};`,
  '',
  'function say(c: Case): void {',
  '  let errors: string[] | string;',
  '  try {',
  "    const [type, n] = (c.key ?? 'faq/1').split('/');",
  "    const css = c.key ? readFileSync('src/site/sections/' + c.key + '/style.css', 'utf8') : c.css;",
  "    errors = lintLayoutCss(css, type as SectionType, Number(n)).map((e) => e.message);",
  '  } catch (error) {',
  "    errors = 'the check threw: ' + String((error as Error).message);",
  '  }',
  "  console.log('PLAN-LINT ' + JSON.stringify({ ...c, css: c.key ? '(read from disk)' : c.css, errors }));",
  '}',
  '',
  "describe('the stylesheet check, as the plan gives it', () => {",
  '  for (const c of [...CASES, ...ON_DISK]) it(c.what, () => say(c));',
  '});',
  '',
].join('\n');

function checkStylesheets(): void {
  copy.said.stylesheet = probe<LintSaid>('tests/unit/plan-lint-probe.test.ts', LINT_PROBE, 'PLAN-LINT ');
}

/**
 * The plan's own `relativeTo` (Appendix G.2), line for line as the plan gives it. Task 1.15 makes it. The probe for
 * links takes it from the plan, so that a page in a folder asks for an address the way a legal page will.
 */
const RELATIVE_TO = (() => {
  const block = blocks(section(/^### G\.2 /)).find((one) => one.body.some((line) => line.startsWith('export function relativeTo(')));
  if (!block) throw new Error('plan.md gives no relativeTo under Appendix G.2.');
  const signature = block.body.findIndex((line) => line.startsWith('export function relativeTo('));
  const close = block.body.findIndex((line, at) => at > signature && line === '}');
  if (close === -1) throw new Error('plan.md does not close relativeTo under Appendix G.2.');
  // The line above the signature is its comment, when it has one.
  return block.body.slice(block.body[signature - 1]?.startsWith('/**') ? signature - 1 : signature, close + 1);
})();

// The probe for the catalog, the renderer and the Photo part. It asks these things and prints what came out.
//
// - Whether the catalog gives each layout the stylesheet that is on disk. A stylesheet that comes out empty lets
//   the contract test of Task 1.9 pass without looking at one rule, and hides a check that refuses every layout.
// - Whether a header can list the sections of a page, and link to its first contact section. It can only do that
//   when the renderer tells it what the other sections are.
// - What the Photo part writes on the <source> of a photo at two shapes, with a photo and without one. The HTML
//   standard forbids src on a <source> inside a <picture> and asks for srcset; style does nothing there.
// - Where the links of a header and a footer go when they are written for a page in a folder, as a legal page is
//   written (Appendix F.1), and what a section with no navigation label of its own is called there.
const RENDER_PROBE = [
  "import { readFileSync } from 'node:fs';",
  "import { describe, it } from 'vitest';",
  "import { h } from 'preact';",
  "import { render } from 'preact-render-to-string';",
  "import { getLayout } from '../../src/site/contract/catalog';",
  "import { DEFAULT_NAV_LABELS } from '../../src/site/contract/section';",
  "import { renderSection } from '../../src/site/generator/render';",
  "import { Photo } from '../../src/site/parts';",
  "import { buildFixtureContent } from '../../src/site/spec/fixtures';",
  "import type { PhotoRef } from '../../src/site/spec/content';",
  "import type { SlotSpec } from '../../src/site/contract/section';",
  "import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';",
  '',
  `const REFERENCE: string[] = ${JSON.stringify(REFERENCE)};`,
  "const ctx = { mode: 'export' as const, href: (target: string) => target, photoSrc: (id: string, shape: string, width: number) => id + '-' + shape + '-' + width + '.webp', placeholderSrc: (shape: string, width: number) => 'placeholder-' + shape + '-' + width + '.webp' };",
  "const header: SectionInstance = { id: 'header', type: 'header', layout: 1 };",
  "const page = (sections: SectionInstance[]): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections });",
  '',
  '/** Says one thing. When the plan throws instead, it says that. */',
  'function say(name: string, find: () => Record<string, unknown>): void {',
  '  try {',
  "    console.log('PLAN-RENDER ' + JSON.stringify({ name, ...find() }));",
  '  } catch (error) {',
  "    console.log('PLAN-RENDER ' + JSON.stringify({ name, threw: String((error as Error).message) }));",
  '  }',
  '}',
  '',
  '/** The header of a page that holds the given sections after it. */',
  'function headerOf(sections: SectionInstance[]): Record<string, unknown> {',
  '  const design = page([header, ...sections]);',
  "  return { html: renderSection({ design, content: buildFixtureContent(design), mode: 'export', ctx }, header) };",
  '}',
  '',
  // The plan's relativeTo, without its export, which a test file does not need.
  ...RELATIVE_TO.map((line) => line.replace(/^export /, '')),
  '',
  'const section = (id: string, type: SectionType): SectionInstance => ({ id, type, layout: 1 });',
  '/** The sections of the page of the seed (Task 1.8) that come after the header: a hero, an FAQ, a contact section and the footer, each named after its type. `label` is what the FAQ is called in the navigation. */',
  'function theRest(label?: string): SectionInstance[] {',
  "  return [section('hero', 'hero'), { ...section('faq', 'faq'), navLabel: label }, section('contact', 'contact'), section('footer', 'footer')];",
  '}',
  '/** One section of that page, written with the context given. A footer with no links of its own lists the sections, so it takes the smallest wording. */',
  "function written(sections: SectionInstance[], context: typeof ctx, of: SectionInstance, size: 'default' | 'min' = 'default'): string {",
  '  const design = page([header, ...sections]);',
  "  return renderSection({ design, content: buildFixtureContent(design, size), mode: 'export', ctx: context }, of);",
  '}',
  '',
  '/** The context of a page that sits in a folder, such as `privacy/`. Its links are worked out from its folder, as the plan does it for a legal page. */',
  "const folder = { ...ctx, href: (target: string) => relativeTo('privacy/', target) };",
  '',
  '/** The tags the Photo part writes at two shapes: the narrow shape’s <source>, and the <img>. */',
  'function photoOf(photo: PhotoRef | undefined): Record<string, unknown> {',
  '  // The photo slot of hero-1 in Appendix E.5: a phone shape below 880px, and a tall one from 880px.',
  "  const slot: SlotSpec = { name: 'photo', shapes: [{ shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' }, { shape: 'hero-tall', sizes: '(min-width: 880px) 45vw' }] };",
  '  const html = render(h(Photo, { ctx, photo, slot }));',
  "  return { source: /<source\\b[^>]*>/.exec(html)?.[0] ?? '', img: /<img\\b[^>]*>/.exec(html)?.[0] ?? '' };",
  '}',
  '',
  "describe('the catalog, the renderer and the Photo part, as the plan gives them', () => {",
  "  it('gives each layout its stylesheet as it is on disk', () => say('stylesheets', () => ({",
  '    differ: REFERENCE.filter((key) => {',
  "      const [type, n] = key.split('/');",
  "      return getLayout(type as SectionType, Number(n))?.css !== readFileSync('src/site/sections/' + key + '/style.css', 'utf8');",
  '    }),',
  '  })));',
  "  it('lists the sections that have a navigation label', () => say('links', () => headerOf([",
  "    { id: 'hero', type: 'hero', layout: 1 }, { id: 'offers', type: 'offers', layout: 1 }, { id: 'faq', type: 'faq', layout: 1 },",
  "    { id: 'cta', type: 'cta', layout: 1 }, { id: 'footer', type: 'footer', layout: 1 },",
  '  ])));',
  "  it('links its button to the first contact section', () => say('button', () => headerOf([",
  "    { id: 'ask', type: 'contact', layout: 1 }, { id: 'write', type: 'contact', layout: 1 }, { id: 'footer', type: 'footer', layout: 1 },",
  '  ])));',
  "  it('the <source> of a photo at two shapes', () => say('photo', () => photoOf({ photoId: 'p1', alt: 'A bright kitchen', focus: { x: 30, y: 40 } })));",
  "  it('the <source> of a missing photo at two shapes', () => say('placeholder', () => photoOf(undefined)));",
  "  it('gives the address of a link from the home page, and from a page in a folder', () => say('address', () => ({",
  "    home: relativeTo('', '#faq'), folder: relativeTo('privacy/', '#faq'),",
  '  })));',
  "  it('calls an FAQ by its default name in the navigation', () => say('default name', () => ({ faq: DEFAULT_NAV_LABELS.faq })));",
  "  it('writes the header and the footer of a page in a folder', () => say('folder', () => ({",
  '    header: written(theRest(), folder, header),',
  "    footer: written(theRest(), folder, section('footer', 'footer'), 'min'),",
  '  })));',
  "  it('names a section whose navigation label is empty', () => say('empty label', () => ({ html: written(theRest(''), ctx, header) })));",
  "  it('names a section whose navigation label is only spaces', () => say('spaces label', () => ({ html: written(theRest('   '), ctx, header) })));",
  "  it('names a section whose navigation label is made only of characters a reader cannot see', () => say('invisible label', () => ({ html: written(theRest('\\u200B'), ctx, header) })));",
  '});',
  '',
].join('\n');

function checkCatalogRendererAndPhoto(): void {
  copy.said.rendered = probe<RenderSaid>('tests/unit/plan-render-probe.test.ts', RENDER_PROBE, 'PLAN-RENDER ');
}

/**
 * The two faults of `NavLinks` that issue #38 found, and the lines of the plan that replaced them. They are put back
 * into the plan as it is, as its last step, to show that the checks on the links can fail and that the plan's own
 * contract test of Task 1.9 reports the first. They are not planted in the copy with every other fault: there a
 * layout is no longer given the design, which stops the header and the footer from being written at all, and that
 * would hide both of these.
 */
const OLD_LINKS = [
  { good: "<a href={ctx.href('#' + section.id)}>", fault: "<a href={'#' + section.id}>" },
  { good: '{navLabelOf(section)}</a>', fault: '{section.navLabel ?? DEFAULT_NAV_LABELS[section.type]}</a>' },
];

/**
 * Two lines of one file of the plan as it is: the one the plan has now, and the fault it replaced. The fault is put
 * back only for the steps given, and the file gets its lines back afterwards. The faults are not planted in the copy
 * with every other fault: there another one would hide them.
 */
function withTheOldLines(file: string, old: { good: string; fault: string }[], then: () => void): void {
  const path = join(copy.folder, file);
  const fixed = readFileSync(path, 'utf8');
  for (const line of old) {
    if (!fixed.includes(line.good)) throw new Error(`${file} of the plan no longer has ${line.good}, the line this step puts back.`);
  }
  writeFileSync(path, old.reduce((text, line) => text.replace(line.good, line.fault), fixed));
  try {
    then();
  } finally {
    writeFileSync(path, fixed);
  }
}

/** The last step on the plan as it is: the two faults of the links are put back, then the probe and the plan's own contract test are run once more. */
function putTheOldLinksBack(): void {
  withTheOldLines('src/site/parts/index.tsx', OLD_LINKS, () => {
    copy.said.oldLinks = {
      contract: runTests(['tests/unit/contract.test.ts']).files,
      rendered: probe<RenderSaid>('tests/unit/plan-render-probe.test.ts', RENDER_PROBE, 'PLAN-RENDER '),
    };
  });
}

/**
 * The two faults inside the reading of `font` that issue #44 found, and the lines of the plan that replaced them:
 * the six system fonts among the words `font` may hold, and a style token refused beside the font. They are put back
 * the same way, and for the same reason: in the copy with every other fault, `font` and `font-family` are not read
 * at all, and that would hide both of these.
 */
const OLD_FONT_READING = [
  {
    good: "'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger',\n]);",
    fault:
      "'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger',\n  'caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar',\n]);",
  },
  { good: 'if (shorthand && STYLE.has(token)) return;', fault: '' },
];

/** The last step on the plan as it is: the two faults inside the reading of `font` are put back, then the stylesheet check is run once more. */
function putTheOldFontReadingBack(): void {
  withTheOldLines('src/site/contract/lint.ts', OLD_FONT_READING, () => {
    copy.said.oldFontReading = probe<LintSaid>('tests/unit/plan-lint-probe.test.ts', LINT_PROBE, 'PLAN-LINT ');
  });
}

/**
 * The old rule of a navigation label, which issue #50 replaced: `trim()` decided, and it keeps a zero-width space, so
 * a section with such a label got a link with no visible text. The line is put back on its own, for the same reason as
 * the two faults of the links: in the copy with every other fault, the header cannot be written at all.
 */
const OLD_LABEL_RULE = [
  {
    good: 'return own !== undefined && !isBlank(own) ? own : DEFAULT_NAV_LABELS[section.type];',
    fault: 'return own?.trim() ? own : DEFAULT_NAV_LABELS[section.type];',
  },
];

/** The last step on the plan as it is: the old rule of a navigation label is put back, then the probe is run once more. */
function putTheOldLabelRuleBack(): void {
  withTheOldLines('src/site/parts/index.tsx', OLD_LABEL_RULE, () => {
    copy.said.oldLabelRule = probe<RenderSaid>('tests/unit/plan-render-probe.test.ts', RENDER_PROBE, 'PLAN-RENDER ');
  });
}

/**
 * The mark of the label of a figure, taken off hero-1. Before issue #71 the contract test of Task 1.9 skipped every
 * marketing rule whose path holds a "*" or a ".", fourteen of them, and never read the rules of the site. So a layout
 * could export "Starting price" three times with no mark, and pass. With the mark taken off and nothing else changed,
 * the test must now report the line by its path.
 */
function takeOneMarkOff(): void {
  const file = join(copy.folder, 'src/site/sections/hero/1/index.tsx');
  const marked = readFileSync(file, 'utf8');
  const mark = " {...isSample(ctx, section.id, 'facts.' + index + '.label', fact.label)}";
  if (!marked.includes(mark)) throw new Error('The reference hero-1 no longer marks the label of a figure as this step expects.');
  writeFileSync(file, marked.replace(mark, ''));
  try {
    copy.said.oneMarkOff = runTests(['tests/unit/contract.test.ts']).files;
  } finally {
    writeFileSync(file, marked);
  }
}

const STEPS: [string, () => void][] = [
  ['Tasks 1.2 to 1.5', start],
  // Task 1.6 makes the section contract, because the shared parts import it. Task 1.7 adds the lint, the bands and the catalog.
  [
    'Task 1.6',
    () =>
      build(
        '1.6',
        [...filesOf('1.6'), ...filesUnder(/^### D\.1 /), ...filesUnder(/^### D\.2 /), ...filesUnder(/^### D\.3 /), ...filesUnder(/^### E\.1 /)],
        false,
      ),
  ],
  ['Task 1.7', () => build('1.7', [...filesOf('1.7'), ...filesUnder(/^### E\.2 /), ...filesUnder(/^### E\.3 /)], false)],
  // Task 1.8 is the first task whose files import the fixture builder of B.5, so it is the task that makes it.
  ['Task 1.8', () => build('1.8', [...filesOf('1.8'), ...filesUnder(/^### B\.5 /), ...filesUnder(/^### E\.4 /), ...filesUnder(/^### F\.1 /)], false)],
  ['Task 1.9', () => build('1.9', filesOf('1.9'), true)],
  ['the type check, the lint and every test file', checkAll],
  ['the stylesheet check', checkStylesheets],
  ['the catalog, the renderer and the Photo part', checkCatalogRendererAndPhoto],
];

/** Copies the plan into a new scratch folder, with the faults planted in it, runs every step on it, and then the last steps given. */
function runThePlan(faults: Fault[], last: [string, () => void][] = []): Copy {
  const made = newCopy(faults);
  for (const [what, step] of [...STEPS, ...last]) {
    try {
      step();
    } catch (error) {
      copy.said.stopped.push(`${what}: ${(error as Error).message}`);
      break;
    }
  }
  return made;
}

// Judging what the runs said. It reads a copy's `said` and nothing else, so that it judges a copy with faults the same way.

const runOf = (said: Said, task: Task): Run | undefined => (task === '1.9' ? said.all : said.atEndOf[task]);
const filesOfTask = (said: Said, task: Task): TestFile[] =>
  (runOf(said, task)?.files ?? []).filter((file) => listed(task).test.includes(file.file));
const totalIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.total, 0);
const passedIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.passed, 0);
const failingIn = (files: TestFile[]): string[] =>
  files.flatMap((file) => file.failures.map((f) => `${file.file} > ${f.test}: ${f.reason}`));

/**
 * How many stylesheets the probe held up to the check for a group. For what it accepts, the stylesheet of every
 * reference layout, read from the disk of the copy, is more.
 */
const heldUp = (group: LintCase['group']): number =>
  LINT_CASES.filter((c) => c.group === group).length + (group === 'accept' ? REFERENCE.length : 0);

/** Whether the check judged one stylesheet as it should, and a line that says what it judged and how. */
function judged(said: LintSaid): { ok: boolean; line: string } {
  const errors = said.errors;
  // A stylesheet that must be refused with a message is refused as it should be only when one of its errors says it.
  const saidIt = !said.says || (Array.isArray(errors) && errors.some((error) => new RegExp(said.says!, 'i').test(error)));
  const ok = Array.isArray(errors) && saidIt && (said.expect === 'accept' ? errors.length === 0 : errors.length > 0);
  // A stylesheet is shown on one line by how it starts, and a long list of errors by its first three.
  const css = said.css.replace(/\s+/g, ' ').trim();
  const shown = css.length > 90 ? `${css.slice(0, 87)}…` : css;
  const heard = Array.isArray(errors)
    ? JSON.stringify(errors.slice(0, 3)) + (errors.length > 3 ? ` … and ${errors.length - 3} more` : '')
    : JSON.stringify(errors);
  // Refused for another reason than the one named: what it said is shown, and that nothing of it is the reason.
  const otherReason = Array.isArray(errors) && errors.length > 0 && !saidIt ? ` Nothing it says matches /${said.says}/i.` : '';
  return { ok, line: `${said.expect}: ${said.what}, "${shown}": ${said.notRun ?? heard}${otherReason}` };
}

/** What one thing the probe asked came to. When the plan threw, that is what came of it. When the whole file could not be run, every question gets the reason. */
function answered(said: Said, name: string): Record<string, unknown> {
  const all = said.rendered ?? [];
  const one = all.find((entry) => entry.name === name);
  if (one?.notRun || one?.threw) return { said: one.notRun ?? one.threw };
  if (one) return one;
  const notRun = all.find((entry) => entry.notRun)?.notRun;
  return notRun ? { said: `the probe could not be run: ${notRun}` } : { nothing: `the probe said nothing about ${name}` };
}

/** What a rendered header links to: the sections in its menu, and where its button goes. The menu is printed twice, in the bar and in the panel. */
function linkedTo(answer: Record<string, unknown>): Record<string, unknown> {
  if ('said' in answer || 'nothing' in answer) return answer;
  const html = String(answer['html'] ?? '');
  return {
    menu: [...new Set([...html.matchAll(/<li><a href="#([\w-]+)">/g)].map((m) => m[1]!))],
    button: [...html.matchAll(/<a class="ui-btn ui-btn-primary" href="#([\w-]+)">/g)].map((m) => m[1]!),
    marked: /\sdata-nav[\s>]/.test(/^<header\b[^>]*>/.exec(html)?.[0] ?? ''),
  };
}

/** What the two headers of the probe must come out as. */
const HEADERS = {
  links: { menu: ['offers', 'faq'], button: [], marked: true },
  button: { menu: ['ask', 'write'], button: ['ask'], marked: true },
};

/** Every link in rendered markup: where it goes, and what it says. */
const linksIn = (html: unknown): [href: string, text: string][] =>
  typeof html === 'string'
    ? [...html.matchAll(/<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1]!, m[2]!])
    : [];
/** Whether a link goes to a section of the home page: "#faq" there, and "../#faq" from a page in a folder. */
const toASection = ([href]: [string, string]): boolean => /^(?:\.\.\/)?#[\w-]+$/.test(href);

/**
 * Where the links to a section of a header and of a footer must go when they are written for a page in a folder:
 * to each section of the seed's page that has a navigation label, on the home page. That is the FAQ and the contact
 * section. The header's button goes to the contact section too.
 */
const FROM_A_FOLDER = ['../#contact', '../#faq'];

/**
 * What is wrong with the links to a section in a header and in a footer that were written for a page in a folder.
 * Task 1.15: "the reference layouts, rendered for a page in a folder, hold no bare `href="#section"`". A link goes
 * through the context there, which gives "../#section". A bare one points at an id that is not on the page.
 */
function linksFromFolder(said: Said): string[] {
  const page = answered(said, 'folder');
  if ('said' in page || 'nothing' in page) return [`The header and the footer were not written for a page in a folder: ${JSON.stringify(page)}`];
  const address = answered(said, 'address');
  const asThePlanWorksIt = 'said' in address || 'nothing' in address
    ? 'relativeTo did not run.'
    : `Appendix G.2 gives "${String(address['folder'])}" for "${String(address['home'])}" there.`;
  return (['header', 'footer'] as const).flatMap((part) => {
    const found = linksIn(page[part]).filter(toASection);
    const to = [...new Set(found.map(([href]) => href))].sort();
    const bare = found.filter(([href]) => !href.startsWith('../#'));
    return [
      ...(found.length === 0 ? [`${part}: no link to a section was found, so nothing was checked.`] : []),
      ...(bare.length === 0
        ? []
        : [
            `${part}: ${bare.length} of ${found.length} links to a section are bare, written without ctx.href: ${JSON.stringify([...new Set(bare.map(([href]) => href))])}. ${asThePlanWorksIt}`,
          ]),
      ...(JSON.stringify(to) === JSON.stringify(FROM_A_FOLDER) ? [] : [`${part}: its links go to ${JSON.stringify(to)}, and not to ${JSON.stringify(FROM_A_FOLDER)}.`]),
    ];
  });
}

/** The ways a section can be left with no navigation label of its own, and how each is written. The last is a zero-width space. */
const NO_LABEL = [['empty label', '""'], ['spaces label', '"   "'], ['invisible label', '"\\u200B"']] as const;

/**
 * What is wrong with the links to the FAQ when its own navigation label is empty, only spaces, or made only of
 * characters a reader cannot see. A design that reaches the renderer with such a label must get the default name for
 * its type, never a link without text. The parts ask `isBlank` (Appendix A), as `validateDesign` does (issue #50).
 */
function namelessLinks(said: Said): string[] {
  const named = answered(said, 'default name');
  if ('said' in named || 'nothing' in named) return [`The default navigation label of an FAQ was not read: ${JSON.stringify(named)}`];
  const defaultName = String(named['faq']);
  return NO_LABEL.flatMap(([name, label]) => {
    const one = answered(said, name);
    if ('said' in one || 'nothing' in one) return [`The header was not written for a section whose navigation label is ${label}: ${JSON.stringify(one)}`];
    const toFaq = linksIn(one['html']).filter(([href]) => /^(?:\.\.\/)?#faq$/.test(href));
    if (toFaq.length === 0) return [`With its navigation label ${label}, the FAQ has no link in the navigation. It should be named "${defaultName}".`];
    const wrong = toFaq.filter(([, text]) => text !== defaultName);
    return wrong.length === 0
      ? []
      : [
          `${wrong.length} of ${toFaq.length} links to the FAQ are not named "${defaultName}" when its navigation label is ${label}: ${JSON.stringify(wrong[0])}.`,
        ];
  });
}

/** Whether a tag carries an attribute, as ` name="…"`. A name is found whole: `src` is not found inside `srcset`. */
const carries = (tag: string, name: string): boolean => new RegExp(`\\s${name}="[^"]*"`).test(tag);

/**
 * What is wrong with the tags the Photo part writes at two shapes (issue #44). The narrow shape's `<source>` names
 * its files and says when, and nothing else: the HTML standard forbids `src` there and asks for `srcset`, `style`
 * does nothing there, and a browser skips a `<source>` that names no file. The focus point belongs to the `<img>`.
 */
function sourceWrong(answer: Record<string, unknown>, photo: boolean): string[] {
  if ('said' in answer || 'nothing' in answer) return [String(answer['said'] ?? answer['nothing'])];
  const what = photo ? 'a photo' : 'a missing photo';
  const source = String(answer['source'] ?? '');
  const img = String(answer['img'] ?? '');
  // The files of the narrow shape: a photo's, or the ones of its placeholder.
  const narrow = `${photo ? 'p1' : 'placeholder'}-hero-phone-`;
  return [
    ...(source && img ? [] : [`The part writes "${source}" and "${img}" for ${what}.`]),
    ...(carries(source, 'src') ? [`The <source> of ${what} carries src, which is not allowed there: ${source}`] : []),
    ...(carries(source, 'style') ? [`The <source> of ${what} carries style, which does nothing there: ${source}`] : []),
    ...(source.includes(`srcset="${narrow}`)
      ? []
      : [`The <source> of ${what} names no file of the narrow shape, so a browser skips it: ${source}`]),
    ...(photo
      ? img.includes('object-position:30% 40%')
        ? []
        : [`The <img> of a photo with a focus point lost it: ${img}`]
      : /\s(?:src|srcset)="placeholder-hero-tall-/.test(img)
        ? []
        : [`The <img> of a missing photo names no file of the wide shape's placeholder: ${img}`]),
  ];
}

/** What is wrong with the fonts and the icons Step 3 of Task 1.6 brought in. */
function fontsWrong(said: Said): string[] {
  if (said.notBroughtIn) return [said.notBroughtIn];
  if (!said.fonts || !said.icons || !said.onDisk) return ['The two scripts were not run.'];
  const fonts = said.fonts.stdout.trim().split('\n');
  const printed = lastLine(said.icons.stdout);
  const wanted = Number(/(\d+) icons/.exec(ICONS_SAID ?? '')?.[1]);
  return [
    ...(said.fonts.status !== 0 ? [`copy-fonts.mjs exited with code ${said.fonts.status}: ${why(said.fonts.stderr)}`] : []),
    ...(fonts.length !== 2 || fonts.some((line) => !/^[a-z-]+: [\w.-]+\.woff2$/.test(line))
      ? [`copy-fonts.mjs printed ${JSON.stringify(fonts)}, and not two font lines.`]
      : []),
    ...(said.icons.status !== 0 ? [`build-icons.mjs exited with code ${said.icons.status}: ${why(said.icons.stderr)}`] : []),
    ...(printed !== ICONS_SAID ? [`build-icons.mjs printed "${printed}". The plan says "${ICONS_SAID}".`] : []),
    ...(said.onDisk.fonts ? [] : ['A font is on disk without its licence.']),
    ...(said.onDisk.symbols === wanted ? [] : [`${said.onDisk.symbols} icons are on disk. The plan says ${wanted}.`]),
    ...(said.onDisk.licence ? [] : ['The icons are on disk without their licence.']),
  ];
}

/** What each check found wrong in a copy. An empty list is a check that passed. */
function findings(said: Said): Record<Check, string[]> {
  const stopped = said.stopped.map((whyStopped) => `Not run: ${whyStopped}`);
  const counts = TASKS.map((task) => ({
    task,
    ran: totalIn(filesOfTask(said, task)),
    passed: passedIn(filesOfTask(said, task)),
    promised: promised(task),
  }));
  const stylesheets = (group: LintCase['group']): string[] => {
    const given = (said.stylesheet ?? []).filter((one) => one.group === group);
    return [
      ...(given.length !== heldUp(group) ? [`The check judged ${given.length} of the ${heldUp(group)} stylesheets of its group.`] : []),
      ...given.map(judged)
        .filter((one) => !one.ok)
        .map((one) => one.line),
    ];
  };
  const disk = answered(said, 'stylesheets');
  const headers = { links: linkedTo(answered(said, 'links')), button: linkedTo(answered(said, 'button')) };
  return {
    tests: [
      ...stopped,
      ...TASKS.flatMap((task) => failingIn(filesOfTask(said, task))),
      ...counts
        .filter((c) => c.passed !== c.promised || c.ran !== c.promised)
        .map((c) => `Task ${c.task}: ${c.passed} of ${c.ran} tests pass. The plan promises ${c.promised}.`),
    ],
    'fonts and icons': [...stopped, ...fontsWrong(said)],
    files: [
      ...stopped,
      ...TASKS.flatMap((task) => [
        ...(said.created[task]?.missing ?? []).map((path) => `Task ${task} lists ${path}, and nothing creates it.`),
        ...(said.created[task]?.unlisted ?? []).map((file) => `Task ${task} creates ${file}, which its list does not name.`),
      ]),
    ],
    names: [
      ...stopped,
      ...TASKS.flatMap((task) =>
        (said.notDefined[task] ?? []).map((name) => `Task ${task} says it produces ${name}, and nothing defines it by the end of the task.`),
      ),
    ],
    'type check': [...stopped, ...said.typeErrors.ofTheseTasks],
    lint: [...stopped, ...said.lint.ofTheseTasks],
    'later tests': [
      ...stopped,
      ...(said.all ? [...said.all.errors, ...failingIn(said.all.files)] : ['The run of every test file was not made.']),
    ],
    'stylesheet accepts': [...stopped, ...stylesheets('accept')],
    'stylesheet refuses other layouts': [...stopped, ...stylesheets('another layout')],
    'stylesheet refuses colours and fonts': [...stopped, ...stylesheets('font'), ...stylesheets('colour')],
    'stylesheet refuses an unknown step': [...stopped, ...stylesheets('step')],
    'stylesheet refuses an address': [...stopped, ...stylesheets('address')],
    'stylesheet refuses an escape': [...stopped, ...stylesheets('escape')],
    'stylesheet reads a property without its case': [...stopped, ...stylesheets('case')],
    'stylesheet refuses an at-rule': [...stopped, ...stylesheets('at-rule')],
    'stylesheet refuses a quoted file': [...stopped, ...stylesheets('quoted')],
    'stylesheet refuses a variable that is not the layout’s own': [...stopped, ...stylesheets('variable')],
    'stylesheet reads the fallback of attr()': [...stopped, ...stylesheets('fallback')],
    'stylesheet refuses a border that names its line style twice': [...stopped, ...stylesheets('border')],
    'stylesheet on disk': [
      ...stopped,
      ...(Array.isArray(disk['differ'])
        ? (disk['differ'] as string[]).map((key) => `${key}: the catalog does not give the stylesheet that is on disk.`)
        : [JSON.stringify(disk)]),
    ],
    'photo part': [...stopped, ...sourceWrong(answered(said, 'photo'), true), ...sourceWrong(answered(said, 'placeholder'), false)],
    'header links': [...stopped, ...(JSON.stringify(headers) === JSON.stringify(HEADERS) ? [] : [`The headers came out as ${JSON.stringify(headers)}.`])],
    'links from a folder': [...stopped, ...linksFromFolder(said)],
    'empty navigation label': [...stopped, ...namelessLinks(said)],
  };
}

/** The stylesheets the probe wrote for the check, one line at a time. Those read from the disk of the copy are not among them. */
const written = (said: Said): LintSaid[] => (said.stylesheet ?? []).filter((one) => !one.what.startsWith('the stylesheet on disk of '));

/** The stylesheets of the reference layouts, read from the disk of the copy and held up to the stylesheet check. */
const onDisk = (said: Said): LintSaid[] => (said.stylesheet ?? []).filter((one) => one.what.startsWith('the stylesheet on disk of '));

/** The numbers of the runs on a copy. They are the report, and they go with every failure. */
function summary(said: Said): string {
  const count = (what: string, files: TestFile[], run?: Run): string =>
    `${what}: ${passedIn(files)} of ${totalIn(files)} tests pass.` + (run && run.errors.length > 0 ? ` ${run.errors.length} errors outside a test.` : '');
  return [
    ...(['1.6', '1.7', '1.8'] as const).map(
      (task) => `${count(`Task ${task}, at the end of the task`, filesOfTask(said, task), said.atEndOf[task])} The plan promises ${promised(task)}.`,
    ),
    said.all
      ? `${count("Task 1.9, its own test file once its layouts are there", filesOfTask(said, '1.9'), said.all)} The plan promises ${promised('1.9')}.`
      : 'Task 1.9: not run.',
    said.all ? `${count('Every test file of Tasks 1.2 to 1.9, once Task 1.9 is in', said.all.files, said.all)}` : 'Every test file: not run.',
    `Fonts and icons: ${
      said.notBroughtIn ??
      (said.icons && said.fonts
        ? `${said.fonts.stdout.trim().split('\n').length} font lines, then "${lastLine(said.icons.stdout)}", exit ${said.icons.status}. The plan says "${ICONS_SAID}".`
        : 'not run.')
    }`,
    `Files: ${TASKS.map((task) => `Task ${task} lists ${said.created[task]?.missing.length ?? '?'} files it does not create, and creates ${said.created[task]?.unlisted.length ?? '?'} files it does not list`).join('; ')}.`,
    `Names: ${TASKS.map((task) => `Task ${task} does not define ${said.notDefined[task]?.length ?? '?'} of the names it says it produces`).join('; ')}.`,
    `Type check: ${said.typeErrors.ofTheseTasks.length} errors in the files of Tasks 1.6 to 1.9.${elsewhere(said.typeErrors)}`,
    `Lint: ${said.lint.ofTheseTasks.length} problems in the files of Tasks 1.6 to 1.9.${elsewhere(said.lint)}`,
    `Stylesheets written for the check: ${written(said).length} held up to the stylesheet check, ${
      written(said).filter((one) => judged(one).ok).length
    } judged as they should be.`,
    `Stylesheets on disk: ${onDisk(said).length} held up to the stylesheet check, ${
      onDisk(said).filter((one) => Array.isArray(one.errors) && one.errors.length === 0).length
    } with no error.`,
    ...said.stopped.map((whyStopped) => `NOT RUN, ${whyStopped}`),
  ].join('\n');
}

/** What a tool said about the files of earlier tasks. This test reports those and does not fail on them. */
const elsewhere = (reported: Reported): string =>
  reported.ofEarlierTasks.length > 0
    ? ` In the files of earlier tasks, which this test only reports: ${reported.ofEarlierTasks.length}: ${reported.ofEarlierTasks.join(' | ')}`
    : '';

/** The numbers of the last step on the plan as it is, with the two faults of the links put back. */
function oldLinksSummary(said: Said): string {
  const old = said.oldLinks;
  if (!old) return 'Not run.';
  const withTheFaults: Said = { ...said, rendered: old.rendered };
  return [
    `The plan's own contract test of Task 1.9: ${passedIn(old.contract)} of ${totalIn(old.contract)} tests pass.`,
    ...failingIn(old.contract),
    ...linksFromFolder(withTheFaults),
    ...namelessLinks(withTheFaults),
  ].join('\n');
}

/** The numbers of the last step on the plan as it is, with the two faults inside the reading of `font` put back. */
function oldFontReadingSummary(said: Said): string {
  const old = said.oldFontReading;
  if (!old) return 'Not run.';
  const wrong = findings({ ...said, stylesheet: old });
  const isSystemFont = /^refuse: (a system font|the system font)/;
  const isTokenFont = /^accept: a font/;
  const other = [...wrong['stylesheet refuses colours and fonts'], ...wrong['stylesheet accepts']].filter(
    (line) => !isSystemFont.test(line) && !isTokenFont.test(line),
  );
  return [
    `System fonts the check passed: ${wrong['stylesheet refuses colours and fonts'].filter((line) => isSystemFont.test(line)).length} of 7.`,
    `Fonts written with tokens the check refused: ${wrong['stylesheet accepts'].filter((line) => isTokenFont.test(line)).length} of 4.`,
    `Other stylesheets it judged wrongly: ${other.length}.`,
  ].join('\n');
}

/** What was wrong with the links once the old rule of a navigation label was put back (issue #50). */
function oldLabelRuleSummary(said: Said): string {
  const old = said.oldLabelRule;
  if (!old) return 'Not run.';
  const wrong = namelessLinks({ ...said, rendered: old });
  return wrong.length > 0 ? wrong.join('\n') : 'Nothing is wrong with the links.';
}

/** What the plan's own contract test of Task 1.9 said once the mark of the label of a figure was taken off hero-1 (issue #71). */
function oneMarkOffSummary(said: Said): string {
  const contract = said.oneMarkOff?.find((file) => file.file === 'tests/unit/contract.test.ts');
  if (!contract) return 'Not run.';
  const ofTheMark = contract.failures.filter((failure) => /marks every marketing line that still shows its example/.test(failure.test));
  return [
    `${passedIn([contract])} of ${contract.total} tests pass.`,
    `The test of the mark fails for: ${ofTheMark.map((failure) => failure.reason).join('; ') || 'no layout, which is wrong'}.`,
  ].join(' ');
}

beforeAll(() => {
  clean = runThePlan([], [
    ['the two faults of the links, put back', putTheOldLinksBack],
    ['the two faults inside the reading of font, put back', putTheOldFontReadingBack],
    ['the old rule of a navigation label, put back', putTheOldLabelRuleBack],
    ['the mark of the label of a figure, taken off hero-1', takeOneMarkOff],
  ]);
  console.log(`The plan as it is:\n${summary(clean.said)}`);
  console.log(`The same with the two faults of the links put back, and nothing else:\n${oldLinksSummary(clean.said)}`);
  console.log(`The same with the two faults inside the reading of font put back, and nothing else:\n${oldFontReadingSummary(clean.said)}`);
  console.log(`The same with the old rule of a navigation label put back, and nothing else:\n${oldLabelRuleSummary(clean.said)}`);
  console.log(`The same with the mark of the label of a figure taken off hero-1, and nothing else:\n${oneMarkOffSummary(clean.said)}`);
  faulty = runThePlan(FAULTS);
  console.log(`The same with ${FAULTS.length} faults planted in it:\n${summary(faulty.said)}`);
}, 300_000);

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

/** What a check found in the plan as it is. Nothing, when the plan is right. */
const found = (check: Check): string[] => findings(clean.said)[check];

describe('plan.md Tasks 1.6 to 1.9, copied as the tasks say', () => {
  it('end each task as the plan states, with no workaround', () => {
    expect(found('tests'), summary(clean.said)).toEqual([]);
  });

  it('bring in the fonts and the icons as Step 3 of Task 1.6 says', () => {
    expect(found('fonts and icons'), summary(clean.said)).toEqual([]);
  });

  it('list every file a task creates, and create every file it lists', () => {
    expect(found('files'), summary(clean.said)).toEqual([]);
  });

  it('define every name a task says it produces', () => {
    expect(found('names'), summary(clean.said)).toEqual([]);
  });

  it('pass the type check', () => {
    expect(found('type check'), summary(clean.said)).toEqual([]);
  });

  it('pass the lint', () => {
    expect(found('lint'), summary(clean.said)).toEqual([]);
  });

  it("keep every earlier test passing once the layouts of Task 1.9 are in", () => {
    expect(found('later tests'), summary(clean.said)).toEqual([]);
  });
});

describe('the stylesheet check of the plan', () => {
  it('accepts the class names the plan tells layouts to use, a font written with tokens and a see-through step, and the stylesheet of faq/1 and of every reference layout without an error', () => {
    expect(found('stylesheet accepts'), summary(clean.said)).toEqual([]);
  });

  it('still refuses the class of another layout and of another layout number', () => {
    expect(found('stylesheet refuses other layouts'), summary(clean.said)).toEqual([]);
  });

  it('refuses a hard-coded font, a system font, a colour keyword and every colour function', () => {
    expect(found('stylesheet refuses colours and fonts'), summary(clean.said)).toEqual([]);
  });

  it('refuses a see-through step that nothing makes, and the name of no token at all', () => {
    expect(found('stylesheet refuses an unknown step'), summary(clean.said)).toEqual([]);
  });

  it('refuses an address in url(), whatever is inside it', () => {
    expect(found('stylesheet refuses an address'), summary(clean.said)).toEqual([]);
  });

  it('refuses a backslash in a value and in a selector', () => {
    expect(found('stylesheet refuses an escape'), summary(clean.said)).toEqual([]);
  });

  it('reads a property without its case, so that a font under FONT and under Font is refused as under font', () => {
    expect(found('stylesheet reads a property without its case'), summary(clean.said)).toEqual([]);
  });

  it('refuses every at-rule but @media, @supports, @container and @keyframes, in any case', () => {
    expect(found('stylesheet refuses an at-rule'), summary(clean.said)).toEqual([]);
  });

  it('refuses a quoted string wherever CSS reads it as a file', () => {
    expect(found('stylesheet refuses a quoted file'), summary(clean.said)).toEqual([]);
  });

  it('refuses a variable that is not the layout’s own: a font token, a colour role and a style token', () => {
    expect(found('stylesheet refuses a variable that is not the layout’s own'), summary(clean.said)).toEqual([]);
  });

  it('reads the fallback of attr() as it reads the fallback of var()', () => {
    expect(found('stylesheet reads the fallback of attr()'), summary(clean.said)).toEqual([]);
  });

  it('refuses a border that names the style of its line twice, beside var(--border-style), and accepts one that takes it from the token', () => {
    expect(found('stylesheet refuses a border that names its line style twice'), summary(clean.said)).toEqual([]);
  });
});

describe('the catalog, the renderer and the Photo part of the plan', () => {
  it('give each layout the stylesheet that is on disk, so that no check looks at an empty one', () => {
    expect(found('stylesheet on disk'), summary(clean.said)).toEqual([]);
  });

  it('let a header list the sections that have a navigation label, and link its button to the first contact section', () => {
    expect(found('header links'), summary(clean.said)).toEqual([]);
  });

  it('writes on the <source> of a photo at two shapes the files only, with a photo and without one', () => {
    expect(found('photo part'), summary(clean.said)).toEqual([]);
  });
});

// Reading what the plan says, where running its code shows nothing (issue #44): the test a builder is told to write
// for the stylesheet check, and what Task 1.7 says it makes.

/** The test of the stylesheet check as Task 1.7 gives it: `tests/unit/lint.test.ts`. */
const PLAN_LINT_TEST = filesOf('1.7').find((file) => file.file === 'tests/unit/lint.test.ts')?.body.join('\n') ?? '';

/**
 * What the plan's own test of the stylesheet check must hold: a known-bad example of each fault the check was
 * written for, and each thing it must accept. A check that has no known-bad example is never proven to fail.
 * Which side of the plan's test an example is on, its own run says: this test runs that test too.
 */
const EXAMPLES: [string, RegExp][] = [
  ['a system font, refused', /font:\s*(?:[\w.]+\s+)?(?:caption|icon|menu|message-box|small-caption|status-bar);/],
  // The names issue #44 gives: one digit, a step that is not one of the eleven, and a name that is no token.
  ['a step that nothing makes, refused', /var\(--(?:ink-5|ink-07|ink-99|action-hover-x)\)/],
  ['an address in url(), refused', /url\(/],
  ['a backslash, refused', /\\[0-9a-f]{2} /],
  // The lines issue #59 gives: one that the check passes, of each kind, and one of each kind that must still pass.
  ['a font under a property in capitals, refused', /FONT: 1rem Arial;/],
  ['a font of the system under a property in capitals, refused', /Font: caption;/],
  ['an at-rule that is not allowed, refused', /@import url\(\.\/x\.css\);/],
  ['a quoted file, refused', /image-set\("\.\/arrow\.svg" 2x\)/],
  ['a font token set by a layout, refused', /--font-body: Arial;/],
  ['a variable that is not the layout’s own, refused', /--tap-min: 20px/],
  ['a raw colour after the comma of attr(), refused', /attr\([^,]*,\s*red\)/],
  // The lines issue #71 gives: a line-style word beside var(--border-style), and the token on its own.
  ['a border with --border-style and a line-style word beside it, refused', /var\(--border-style\) solid var\(--line\)/],
  ['a border that takes its line style from --border-style, accepted', /expect\(lint\('\.s-faq-1-list \{ border-top: var\(--border-w\) var\(--border-style\) var\(--line\); \}'\)\)\.toEqual\(\[\]\)/],
  [
    'a font written with tokens, accepted',
    /font:\s*var\(--weight-\w+\)\s+var\(--text-\w+\)\/var\(--leading-\w+\)\s+var\(--font-(?:display|body)\);/,
  ],
  ['a see-through step, accepted', /var\(--ink-15\)/],
  ['a see-through step of a role that a hyphen writes, accepted', /var\(--on-dark-30\)/],
  ['a font written with tokens under a property in capitals, accepted', /FONT: var\(--text-2xl\)\/1\.2 var\(--font-body\);/],
  ['@media in capitals, accepted', /@MEDIA \(min-width: 600px\)/],
  ['a quoted string in content, accepted', /content: "→"/],
  ['the layout’s own variable, accepted', /\.s-faq-1 \{ --s-faq-1-gap: 4px/],
];

/** The examples a test holds none of, by name. */
const withoutExamples = (test: string): string[] => EXAMPLES.filter(([, example]) => !example.test(test)).map(([kind]) => kind);

/** The lines of a task that say in a word what it makes: its title, and the message of its commit. */
const saysItMakes = (task: string[]): string[] => task.filter((line) => /^### Task [\d.]+: /.test(line) || /git commit -m/.test(line));
/** Which of those lines name the section contract. Task 1.6 makes `src/site/contract/section.ts`, and Task 1.7 does not touch it. */
const namesTheSectionContract = (lines: string[]): string[] => lines.filter((line) => /section contract/i.test(line));

describe('what the plan says about Task 1.7', () => {
  it('gives its test of the stylesheet check an example of each fault the check must refuse, and of each thing it must accept', () => {
    // The premise: the plan's test was found, and it is the one that tries the stylesheet check.
    expect(PLAN_LINT_TEST).toMatch(/describe\('lintLayoutCss'/);
    expect(withoutExamples(PLAN_LINT_TEST)).toEqual([]);
  });

  it('does not say in the title of Task 1.7, or in its commit message, that the task makes the section contract', () => {
    // The premise: Task 1.6 creates the file, and Task 1.7 neither creates it nor modifies it.
    expect(listed('1.6').create).toContain('src/site/contract/section.ts');
    expect([...listed('1.7').create, ...listed('1.7').modify]).not.toContain('src/site/contract/section.ts');
    expect(namesTheSectionContract(saysItMakes(partOf('1.7').lines))).toEqual([]);
  });
});

// The same two checks on text that has the fault, so that neither can pass by reading nothing.
describe('the same two checks on a test and a title that have the fault', () => {
  it('name every kind of which a test holds no example', () => {
    expect(withoutExamples('')).toEqual(EXAMPLES.map(([kind]) => kind));
    // A test that refuses a system font and an address, and holds nothing of the rest.
    const partly = [
      "['.s-faq-1 { font: 1rem menu; }', /hard-coded font/]",
      "['.s-faq-1 { mask-image: url(./arrow.svg); }', /address/]",
    ].join('\n');
    expect(withoutExamples(partly)).toEqual(
      EXAMPLES.map(([kind]) => kind).filter((kind) => !/system font|^an address/.test(kind)),
    );
  });

  it('report a title and a commit message that name the section contract', () => {
    const asItWas = [
      '### Task 1.7: The section contract, the catalog, the lint and the band rhythm',
      'git commit -m "Task 1.7: section contract, catalog, lint and band rhythm"',
    ];
    expect(namesTheSectionContract(saysItMakes(asItWas))).toEqual(asItWas);
    // A line that is neither a title nor a commit message is not read, whatever it names.
    expect(
      namesTheSectionContract(saysItMakes(['The section contract came with Task 1.6.', '### Task 1.7: The catalog, the lint and the band rhythm'])),
    ).toEqual([]);
  });
});

// What the plan says its stylesheet check reads, where running its code shows nothing. It is what a builder reads who
// writes a stylesheet. The check reads a property without its case, the at-rules, a quoted string and the variables a
// layout sets, and what follows the comma of attr() (issue #59), and the words beside the code must say so too.

/** The words of E.2 from "What the check reads" up to the next file it names, or the next block of code. */
function whatTheCheckReads(): string {
  const lines = section(/^### E\.2 /).lines;
  const from = lines.findIndex((line) => /^\*\*What the check reads\.\*\*/.test(line));
  if (from === -1) throw new Error('plan.md does not say in E.2 what its check reads.');
  const to = lines.findIndex((line, at) => at > from && (isFence(line) || fileNamed(line) !== undefined));
  return lines.slice(from, to === -1 ? undefined : to).join('\n');
}

/** Each thing the check reads, and a line of the words that says it. */
const READS: [string, RegExp][] = [
  ['the case of a name, which is not read', /\bcase\b/i],
  ['the four at-rules that are allowed', /@media[\s\S]*@supports[\s\S]*@container[\s\S]*@keyframes/],
  ['that every other at-rule is refused, @import among them', /@import/],
  ['a quoted string', /quoted string/i],
  ['that a layout sets no variable but its own', /sets no variable but its own/i],
  ['the fallback of attr()', /attr\(\)/],
];

/** The things the check reads that a text does not say, each by name. */
const unsaid = (text: string): string[] => READS.filter(([, said]) => !said.test(text)).map(([thing]) => thing);

describe('what the plan says its stylesheet check reads', () => {
  it('says the case of a name, the at-rules, a quoted string and the variables a layout sets, as the code reads them', () => {
    expect(unsaid(whatTheCheckReads()), whatTheCheckReads()).toEqual([]);
  });
});

// The same check on words that lack them, so that it cannot pass by reading nothing.
describe('the same check on words that lack them', () => {
  it('names each thing the words do not say', () => {
    expect(unsaid('')).toEqual(READS.map(([thing]) => thing));
    // Words that say four of the six.
    const partly = [
      '**What the check reads.** It reads every value, and what a `var()` or an `attr()` falls back to. A property is read without its case.',
      '- **Nothing this check cannot read.** Refused: a quoted string outside `content`.',
      '- **Tokens only.** A layout sets no variable but its own.',
    ].join('\n');
    expect(unsaid(partly)).toEqual(['the four at-rules that are allowed', 'that every other at-rule is refused, @import among them']);
  });
});

describe('the links of the reference layouts: for a page in a folder, and for a section with no navigation label', () => {
  it('go to a section through the context: none is a bare href="#section", which goes nowhere there', () => {
    expect(found('links from a folder'), summary(clean.said)).toEqual([]);
  });

  it('name a section whose navigation label is empty, only spaces, or made only of characters a reader cannot see, by the default for its type and never by a link with no text', () => {
    expect(found('empty navigation label'), summary(clean.said)).toEqual([]);
  });
});

// The same for the old rule of a navigation label that issue #50 replaced. It is put back into the plan as it is, as
// its last step, and nothing else is changed there: the parts then name a section by a label nobody can read.
describe('the old rule of a navigation label, put back into the plan as it is', () => {
  const asBefore = (): string[] => {
    const old = clean.said.oldLabelRule;
    return old ? namelessLinks({ ...clean.said, rendered: old }) : ['Not run: the old rule was not put back.'];
  };

  it('leaves a link with no visible text for a label made only of a zero-width space, and nothing else is wrong', () => {
    expect(asBefore(), summary(clean.said)).toEqual([
      `2 of 2 links to the FAQ are not named "FAQ" when its navigation label is "\\u200B": ${JSON.stringify(['#faq', '\u200B'])}.`,
    ]);
  });
});

// What follows proves that the two checks above can fail, as vision.md asks of every check, and that the plan's own
// contract test of Task 1.9 reports a link written by hand. The two faults of the links that issue #38 found are put
// back into the plan as it is, as its last step, and nothing else is changed there.
describe('the two faults of the links, put back into the plan as it is', () => {
  /** What the runs said once the two faults were put back: the probe's answers as they were then, and the plan's own contract test. */
  const asBefore = (): { said: Said; contract: TestFile[] } | undefined => {
    const old = clean.said.oldLinks;
    return old && { said: { ...clean.said, rendered: old.rendered }, contract: old.contract };
  };
  const notRun = ['Not run: the two faults of the links were not put back.'];

  it('report a link whose address is written by hand, in the header and in the footer', () => {
    const before = asBefore();
    const lines = before ? linksFromFolder(before.said) : notRun;
    for (const shows of [
      /^header: 4 of 5 links to a section are bare, written without ctx\.href: \["#faq","#contact"\]/,
      /^footer: 2 of 2 links to a section are bare, written without ctx\.href: \["#faq","#contact"\]/,
    ]) {
      expect(lines.find((line) => shows.test(line)), summary(clean.said)).toBeDefined();
    }
  });

  it('report a link left without text, for a label that is empty and for one that is only spaces', () => {
    const before = asBefore();
    const lines = before ? namelessLinks(before.said) : notRun;
    for (const label of ['""', '"   "']) {
      const said = `2 of 2 links to the FAQ are not named "FAQ" when its navigation label is ${label}: ["#faq",${label}].`;
      expect(lines.includes(said), summary(clean.said)).toBe(true);
    }
  });

  it("and the plan's own contract test of Task 1.9 reports the link written by hand", () => {
    const contract = asBefore()?.contract.find((file) => file.file === 'tests/unit/contract.test.ts');
    const byHand = contract?.failures.filter((failure) => /writes no link to a section by hand/.test(failure.test)) ?? [];
    expect(byHand.length, summary(clean.said)).toBe(1);
    expect(byHand[0]?.reason, summary(clean.said)).toContain('href="#');
  });
});

// The same for the two faults inside the reading of `font` that issue #44 found. In the copy with every other fault,
// `font` and `font-family` are not read at all, which would hide both.
describe('the two faults inside the reading of font, put back into the plan as it is', () => {
  /** The copy as it is, with what the stylesheet check said once the two faults were put back. */
  const asBefore = (): Said | undefined =>
    clean.said.oldFontReading ? { ...clean.said, stylesheet: clean.said.oldFontReading } : undefined;
  const notRun = ['Not run: the two faults inside the reading of font were not put back.'];

  it('report every system font that passes again', () => {
    const before = asBefore();
    const lines = before ? findings(before)['stylesheet refuses colours and fonts'] : notRun;
    // The six system fonts: one alone, and each after a size.
    expect(lines.filter((line) => /^refuse: (a system font|the system font)/.test(line)).length, summary(clean.said)).toBe(7);
  });

  it('report every font written with tokens that is refused again', () => {
    const before = asBefore();
    const lines = before ? findings(before)['stylesheet accepts'] : notRun;
    // A token for the weight, the size or the line height in `font`: the four ways the cases write one, the last under
    // a property in capitals (issue #59).
    expect(lines.filter((line) => /^accept: a font/.test(line)).length, summary(clean.said)).toBe(4);
  });
});

// What follows proves that the contract test of Task 1.9 reads every marketing rule (issue #71). It once skipped every
// path with a "*" or a ".", which is fourteen of the rules, and never read the rules of the site. So a layout could
// export the label of a figure, "Starting price", without the mark and pass. The mark is taken off hero-1 in the copy
// as it is, and nothing else is changed there.
describe('one mark taken off a layout, in the plan as it is', () => {
  /** The plan's own contract test of Task 1.9, as it ran with the mark off. */
  const contract = (): TestFile | undefined => clean.said.oneMarkOff?.find((file) => file.file === 'tests/unit/contract.test.ts');
  const OF_THE_MARK = /marks every marketing line that still shows its example/;

  it('is reported by the plan’s own contract test of Task 1.9, and by the path of the line', () => {
    const reported = contract()?.failures.filter((failure) => OF_THE_MARK.test(failure.test)) ?? [];
    expect(reported.length, oneMarkOffSummary(clean.said)).toBe(1);
    expect(reported[0]?.reason, oneMarkOffSummary(clean.said)).toContain('hero.facts.0.label');
  });

  it('and by that one test alone: the other fifty tests of the file still pass', () => {
    const ran = contract();
    expect(ran && { total: ran.total, passed: ran.passed, failed: ran.failures.map((failure) => failure.test) }, oneMarkOffSummary(clean.said))
      .toEqual({ total: 51, passed: 50, failed: [expect.stringMatching(/hero-1: .* marks every marketing line that still shows its example/)] });
  });
});

// What follows proves that the checks above can fail, as vision.md asks of every check. The faults are planted in a
// second copy, so the plan's own files are never touched. Each fault is one the issue found in plan.md, or the kind
// of fault that a correction could bring back. Each one must be reported by the check that owns it.
const FAULTS: Fault[] = [
  // A test that disagrees with its code, in a file of the plan's own tests.
  {
    file: 'tests/unit/themes.test.ts',
    good: 'expect(THEMES.length).toBeGreaterThanOrEqual(1);',
    fault: 'expect(THEMES.length).toBeGreaterThanOrEqual(2);',
    check: 'tests',
    shows: /themes\.test\.ts > themes every theme is valid: AssertionError/,
  },
  // An icon the list no longer names, so the script prints another number than the plan says.
  {
    file: 'scripts/build-icons.mjs',
    good: "'sparkles', 'star', 'stethoscope', 'truck', 'users', 'utensils', 'wrench', 'x',",
    fault: "'sparkles', 'star', 'stethoscope', 'truck', 'users', 'utensils', 'wrench',",
    check: 'fonts and icons',
    shows: /build-icons\.mjs printed "Copied 43 icons\./,
  },
  // A file a task creates and does not list (issue #5, item 10: themes/tokens.ts in Task 1.6).
  {
    file: 'src/site/contract/bands.ts',
    also: { file: 'src/site/contract/stray.ts', body: 'export const stray = 1;\n' },
    check: 'files',
    shows: /Task 1\.7 creates src\/site\/contract\/stray\.ts, which its list does not name\./,
  },
  // A name a task says it produces and nothing exports (issue #5, item 13).
  {
    file: 'src/site/contract/section.ts',
    good: 'export const SECTION_NAMES: Record<SectionType, string> = {',
    fault: 'export const SECTION_NAMES_OF: Record<SectionType, string> = {',
    check: 'names',
    shows: /Task 1\.6 says it produces SECTION_NAMES, and nothing defines it/,
  },
  // A type error, of the kind issue #5 found in the files of Tasks 1.6 to 1.9.
  {
    file: 'src/site/themes/types.ts',
    good: 'export interface Theme {',
    fault: "export const fault: number = 'not a number';\nexport interface Theme {",
    check: 'type check',
    shows: /src\/site\/themes\/types\.ts, plan\.md line \d+: error TS2322/,
  },
  // An import a test never uses, which the plan's lint settings refuse (issue #5, item 9).
  {
    file: 'tests/unit/bands.test.ts',
    good: "import { describe, expect, it } from 'vitest';",
    fault: "import { readFileSync } from 'node:fs';\nimport { describe, expect, it } from 'vitest';",
    check: 'lint',
    shows: /'readFileSync' is defined but never used/,
  },
  // A test of Task 1.8 that counts the layouts, which Task 1.9 makes six of (issue #5, item 15).
  {
    file: 'tests/unit/render.test.ts',
    good: "    expect(LAYOUTS.has('faq-1')).toBe(true);",
    fault: '    expect(LAYOUTS.size).toBe(1);',
    check: 'later tests',
    shows: /expected 6 to be 1/,
  },
  // The touch target left out of the tokens a layout may use (issue #5, item 12).
  { file: 'src/site/contract/lint.ts', good: "const LAYOUT_TOKENS = ['tap-min'];", fault: 'const LAYOUT_TOKENS = [];', check: 'stylesheet accepts', shows: /accept: the smallest touch target/ },
  // A check that takes the class of every layout number for the layout's own (issue #5, item 12).
  {
    file: 'src/site/contract/lint.ts',
    good: 'const ownClass = new RegExp(`^${root}(?:-[a-z][a-z0-9-]*)?$`);',
    fault: 'const ownClass = /^s-[a-z]+-\\d+(?:-[a-z][a-z0-9-]*)?$/;',
    check: 'stylesheet refuses other layouts',
    shows: /refuse: the class of another layout number/,
  },
  // A font named in a rule, and nothing said (issue #5, item 19).
  {
    file: 'src/site/contract/lint.ts',
    good: "    if (property === 'font' || property === 'font-family') readFont(decl, decl.value, 0);",
    fault: '',
    check: 'stylesheet refuses colours and fonts',
    shows: /refuse: a hard-coded font, "\.s-faq-1 \{ font-family: Georgia, serif; \}"/,
  },
  // The colours CSS can name with a word, forgotten (issue #5, item 19).
  {
    file: 'src/site/contract/lint.ts',
    good: 'const NAMED = new Set<string>(NAMED_COLOURS);',
    fault: 'const NAMED = new Set<string>([]);',
    check: 'stylesheet refuses colours and fonts',
    shows: /refuse: the colour keyword aqua/,
  },
  // Two colour functions the check does not look for (issue #5, item 19).
  {
    file: 'src/site/contract/lint.ts',
    good: "  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'light-dark', 'device-cmyk',",
    fault: "  'rgba', 'hsla',",
    check: 'stylesheet refuses colours and fonts',
    shows: /refuse: the colour function hsl\(\)/,
  },
  // Stylesheets that come to a test empty, which hides every rule (issue #5, item 2).
  { file: 'vitest.config.ts', good: '    css: true,', fault: '', check: 'stylesheet on disk', shows: /the catalog does not give the stylesheet that is on disk/ },
  // A layout that is not given the whole design (issue #5, item 17).
  {
    file: 'src/site/generator/render.tsx',
    good: 'const props = { design: input.design, section,',
    fault: 'const props = { section,',
    check: 'header links',
    shows: /Cannot read properties of undefined/,
  },
  // Any name that starts like a role taken for a step again, so that `--ink-5` passes (issue #44).
  {
    file: 'src/site/contract/lint.ts',
    good: 'if (!known.has(token) && !STEPS.has(token)) {',
    fault: "if (!known.has(token) && !COLOUR_ROLES.some((role) => token.startsWith(`${role}-`))) {",
    check: 'stylesheet refuses an unknown step',
    shows: /refuse: a step written with one digit/,
  },
  // url() no longer looked for (issue #44).
  {
    file: 'src/site/contract/lint.ts',
    good: "if (words(rest).some((word) => word.isFunction && word.name === 'url')) {",
    fault: "if (rest.includes('no address is written this way')) {",
    check: 'stylesheet refuses an address',
    shows: /refuse: a colour inside an address/,
  },
  // A backslash no longer looked for, in a value and then in a selector (issue #44).
  {
    file: 'src/site/contract/lint.ts',
    good: "if (value.replace(WITHOUT_COMMENT, ' ').includes('\\\\')) {",
    fault: "if (value.includes('no backslash is written this way')) {",
    check: 'stylesheet refuses an escape',
    shows: /refuse: a colour written with an escape/,
  },
  {
    file: 'src/site/contract/lint.ts',
    good: "if (rule.selector.includes('\\\\')) {",
    fault: "if (rule.selector.includes('no backslash is written this way')) {",
    check: 'stylesheet refuses an escape',
    shows: /refuse: the class of another layout, written with an escape in a selector/,
  },
  // A property read with its case again, so a font under FONT is not read at all (issue #59).
  {
    file: 'src/site/contract/lint.ts',
    good: 'const propertyOf = (decl: Declaration): string => decl.prop.toLowerCase();',
    fault: 'const propertyOf = (decl: Declaration): string => decl.prop;',
    check: 'stylesheet reads a property without its case',
    shows: /refuse: a font named under FONT/,
  },
  // No at-rule refused any more (issue #59).
  {
    file: 'src/site/contract/lint.ts',
    good: "    if (AT_RULES_ALLOWED.has(name) || name.endsWith('-keyframes')) return;",
    fault: "    if (AT_RULES_ALLOWED.has(name) || name.endsWith('-keyframes') || 'no at-rule is refused'.includes('at-rule')) return;",
    check: 'stylesheet refuses an at-rule',
    shows: /refuse: a stylesheet brought in with @import/,
  },
  // A quoted string no longer looked for (issue #59).
  {
    file: 'src/site/contract/lint.ts',
    good: '    if (quoted && !TEXT_PROPERTIES.has(property)) {',
    fault: "    if (quoted && !TEXT_PROPERTIES.has(property) && decl.value.includes('no quoted string is written here')) {",
    check: 'stylesheet refuses a quoted file',
    shows: /refuse: a quoted file in image-set\(\)/,
  },
  // A layout allowed to set any variable again (issue #59).
  {
    file: 'src/site/contract/lint.ts',
    good: "    if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {",
    fault:
      "    if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`) && decl.prop.includes('no variable is refused here')) {",
    check: 'stylesheet refuses a variable that is not the layout’s own',
    shows: /refuse: a font token set to Arial/,
  },
  // What attr() falls back to no longer read (issue #59).
  {
    file: 'src/site/contract/lint.ts',
    good: "    const noAttr = without('attr', text, (_name, fallback) => readFallback(decl, fallback));",
    fault: "    const noAttr = without('attr', text, () => undefined);",
    check: 'stylesheet reads the fallback of attr()',
    shows: /refuse: a colour named with a word, as what attr\(\) falls back to/,
  },
  // A border with a line-style word beside var(--border-style) passes again, as before issue #71.
  {
    file: 'src/site/contract/lint.ts',
    good: 'const twice = TAKES_STYLE.test(decl.value) ? words(rest).find((word) => !word.isFunction && LINE_STYLES.has(word.name)) : undefined;',
    fault:
      "const twice = TAKES_STYLE.test(decl.value) && 'no line style is read this way'.includes('solid') ? words(rest).find((word) => !word.isFunction && LINE_STYLES.has(word.name)) : undefined;",
    check: 'stylesheet refuses a border that names its line style twice',
    shows: /refuse: a border with --border-style and a line-style word beside it/,
  },
  // The <source> of a photo at two shapes given what belongs to the <img> again (issue #44).
  {
    file: 'src/site/parts/index.tsx',
    good: '<source media={narrow.media} {...sourceProps(ctx, photo, narrow.shape, narrow.sizes)} />',
    fault:
      '<source media={narrow.media} {...(photo ? imageProps(ctx, photo, narrow.shape, narrow.sizes) : sourceProps(ctx, photo, narrow.shape, narrow.sizes))} />',
    check: 'photo part',
    shows: /The <source> of a photo carries src, which is not allowed there/,
  },
  // The narrow <source> of a missing photo that names no file again, as before issue #44.
  {
    file: 'src/site/parts/index.tsx',
    good: 'return { srcset: candidates(fileOf(ctx, photo, shapeId), shape), sizes, width: shape.width, height: shape.height };',
    fault:
      'return { srcset: photo ? candidates(fileOf(ctx, photo, shapeId), shape) : undefined, sizes, width: shape.width, height: shape.height };',
    check: 'photo part',
    shows: /The <source> of a missing photo names no file of the narrow shape/,
  },
];

/** A fault by its file and what it changes. The order faults are planted in is the order of the plan, not of the list. */
const named = (fault: Fault): string => `${fault.file}: ${fault.fault ?? 'a file beside it that the plan does not list'}`;

describe('the same checks on a copy with faults planted in it', () => {
  it('report every fault, and each by the check that owns it', () => {
    // Every fault found its place in the copy, and none was left out.
    expect(faulty.planted.map(named).sort(), 'the faults in the copy').toEqual(FAULTS.map(named).sort());
    expect(faulty.toPlant, 'the faults that found no place').toEqual([]);
    const missed = FAULTS.filter((fault) => !findings(faulty.said)[fault.check].some((line) => fault.shows.test(line)));
    expect(missed.map((fault) => `${named(fault)} was not reported by "${fault.check}".`), summary(faulty.said)).toEqual([]);
  });
});
