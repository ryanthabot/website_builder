import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

const ROOT = process.cwd();
// The scratch copy goes inside the repository, in a folder git ignores, so that it finds the installed packages.
// It is a new folder each time, and it is removed after the test.
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx vitest", "npx tsc" and "npm run lint" run when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
const NPM = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
/** The folders of a project that hold the plan's files. */
const DIRS = ['src', 'tests', 'scripts', 'public'];

// plan.md gives its code and its tests as blocks in its text. This copies them into a scratch folder, task by task,
// as a builder does who follows Tasks 1.2 to 1.9 word for word, and runs what each task says to run at the point
// the task says to run it. No workaround is applied. So the plan is held to its own standard:
//
// - each task ends with the tests the plan says it ends with;
// - a task creates the files it lists, and nothing else, and defines the names it says it produces;
// - the files pass the type check and the lint;
// - the catalog gives a layout the stylesheet that is on disk;
// - the stylesheet check accepts the class names the plan tells layouts to use, and still refuses what it must;
// - a layout is given the whole design, so a header can list the sections that have a navigation label.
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

/** A file the plan names on a line, in backticks. The first one on the line: "`src/site/parts/parts.css`: …". */
const fileNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+)`/.exec(line)?.[1];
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
    [/^### B\.5 /, 'src/site/spec/fixtures.ts'],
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

/** What the last step of a task says. Task 1.6: "Expected: PASS, 12 tests." Task 1.9: "… and one for the set: 49." */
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

// What the runs said. It is filled in once, before the tests.

/** Where a file of the scratch copy came from. */
type Origin = 'plan' | 'stand-in' | 'probe';
const ORIGIN = new Map<string, Origin>();
/** For a file from the plan, the line of the plan its first line is on. */
const LINE = new Map<string, number>();

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; failures: Failure[] };
type Run = { files: TestFile[]; status: number | null; errors: string[]; printed: string };
type Ran = { status: number | null; stdout: string; stderr: string };
/** What a task made: every file it added, and how that list stands against the one the plan gives. */
type Created = { added: string[]; missing: string[]; unlisted: string[] };
/** Lines a tool reported, split by whether they are in a file of Tasks 1.6 to 1.9 or in a file of an earlier task. */
type Reported = { ofTheseTasks: string[]; ofEarlierTasks: string[] };

/** One stylesheet the probe gave the plan's check, and what the check said. */
type LintSaid = { group: string; what: string; css: string; expect: 'accept' | 'refuse'; errors?: string[] | string; notRun?: string };
/** What the probe asked the plan's catalog and renderer, and what they answered. */
type RenderSaid = { name: string; html?: string; threw?: string; notRun?: string; differ?: string[] };

type Said = {
  atEndOf: Partial<Record<Task, Run>>;
  all?: Run;
  notBroughtIn?: string;
  fonts?: Ran;
  icons?: Ran;
  created: Partial<Record<Task, Created>>;
  notDefined: Partial<Record<Task, string[]>>;
  typeErrors: Reported;
  lint: Reported;
  stylesheet?: LintSaid[];
  rendered?: RenderSaid[];
  /** A step that could not be run, and why. What comes after it is not run either. */
  stopped: string[];
};

const SAID: Said = { atEndOf: {}, created: {}, notDefined: {}, typeErrors: { ofTheseTasks: [], ofEarlierTasks: [] }, lint: { ofTheseTasks: [], ofEarlierTasks: [] }, stopped: [] };

// The scratch folder is removed after the test. It holds the plan's files exactly as the plan gives them, and then
// the stand-ins and the probes of this test.
const FOLDERS: string[] = [];
let scratch = '';

/** A new, empty scratch folder. */
function newScratch(): string {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-tasks-1-6-to-1-9-'));
  FOLDERS.push(folder);
  return folder;
}

/** Writes one file into a folder, making the folders it needs, and remembers where it came from. */
function write(folder: string, file: string, body: string, origin: Origin, line: number): void {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), body);
  ORIGIN.set(file, origin);
  LINE.set(file, line);
}

/** The text of a block of the plan, as a file: one line after the other, ended by a newline. */
const text = ({ body }: { body: string[] }): string => `${body.join('\n')}\n`;

/** Every file under the four folders of a project, from that project on, with `/` between folders on every system. */
function filesIn(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else out.push(relative(folder, path).split(sep).join('/'));
    }
  };
  for (const dir of DIRS) if (existsSync(join(folder, dir))) walk(join(folder, dir));
  return out.sort();
}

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
  const start = LINE.get(file);
  const origin = ORIGIN.get(file);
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
 * Runs test files of a scratch folder, as "Run and see it pass" does, and reads what the run reported.
 * No files means every test file the settings of Task 1.1 include, which is what `npm run test` runs.
 */
function runTests(files: string[], cwd: string): Run {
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
        const message = plain(one.failureMessages[0] ?? '');
        // The first line of the message, and the line of the test that failed.
        const place = /(tests\/unit\/[\w.-]+\.test\.tsx?):(\d+):\d+/.exec(message);
        return { test: one.fullName, reason: `${firstLine(message) || one.status}${place ? ` (${where(place[1] ?? name, Number(place[2]))})` : ''}` };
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
  return { files: reported, status: ran.status, errors: json.unhandledErrors ?? [], printed: ran.stdout };
}

/**
 * "npx tsc --noEmit" in a scratch folder: each line TypeScript reports, and where it is.
 * A file of an earlier task is kept apart: this test holds Tasks 1.6 to 1.9 to the type check, and only reports the rest.
 */
function typeErrors(cwd: string): Reported {
  const out: Reported = { ofTheseTasks: [], ofEarlierTasks: [] };
  const ran = run([TSC, '--noEmit'], cwd);
  if (ran.status === 0) return out;
  const found = ran.stdout
    .split('\n')
    .map((line) => /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line))
    .filter((match) => match !== null);
  for (const match of found) {
    const file = match[1] ?? '';
    (ofTheseTasks(file) ? out.ofTheseTasks : out.ofEarlierTasks).push(`${where(file, Number(match[2]))}: ${match[3]}`);
  }
  if (found.length === 0) out.ofTheseTasks.push(`tsc exited with code ${ran.status}:\n${ran.stdout}${ran.stderr}`);
  return out;
}

type LintFinding = { filePath: string; messages: { line: number; ruleId: string | null; message: string }[] };

/** "npm run lint" in a scratch folder: each problem ESLint reports, and where it is. Kept apart the same way. */
function lintProblems(cwd: string): Reported {
  const out: Reported = { ofTheseTasks: [], ofEarlierTasks: [] };
  const report = 'eslint-report.json';
  const ran = run([ESLINT, '.', '--format', 'json', '--output-file', report], cwd);
  if (!existsSync(join(cwd, report))) throw new Error(`ESLint did not run:\n${ran.stdout}\n${ran.stderr}`);
  const findings = JSON.parse(readFileSync(join(cwd, report), 'utf8')) as LintFinding[];
  for (const file of findings) {
    const name = inside(cwd, file.filePath);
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

/** Whether a file of the scratch copy is one of Tasks 1.6 to 1.9: made by one of them, or a stand-in or a probe of this test. */
function ofTheseTasks(file: string): boolean {
  const origin = ORIGIN.get(file);
  return TASKS.some((task) => SAID.created[task]?.added.includes(file)) || origin === 'stand-in' || origin === 'probe';
}

/** The names a task says it produces that nothing in the scratch folder exports at the end of the task. */
function notDefined(task: Task, folder: string): string[] {
  const sources = filesIn(folder)
    .filter((file) => file.startsWith('src/') && /\.tsx?$/.test(file))
    .map((file) => readFileSync(join(folder, file), 'utf8'));
  return produced(task).filter(
    (name) => !sources.some((source) => new RegExp(`^export (?:const|let|function|interface|type|class) ${name}\\b`, 'm').test(source)),
  );
}

/** Step 3 of Task 1.6: bring in the fonts and the icons, with the three packages the plan installs. */
function bringIn(folder: string): void {
  const project = JSON.parse(PROJECT.body.join('\n')) as Record<string, unknown>;
  writeFileSync(
    join(folder, 'package.json'),
    `${JSON.stringify({ name: project['name'], private: true, type: project['type'], devDependencies: PACKAGES }, null, 2)}\n`,
  );
  if (!existsSync(NPM)) {
    SAID.notBroughtIn = 'npm was not found next to node, so the packages of Task 1.6 were not installed. Not run.';
    return;
  }
  const installed = run([NPM, 'install', '--no-audit', '--no-fund', '--ignore-scripts', '--no-progress'], folder);
  if (installed.status !== 0) {
    SAID.notBroughtIn = `npm install did not finish, so the two scripts were not run. Not run:\n${installed.stderr.trim()}`;
    return;
  }
  SAID.fonts = run(['scripts/copy-fonts.mjs'], folder);
  SAID.icons = run(['scripts/build-icons.mjs'], folder);
}

/** What a probe printed: one object for each line that starts with its mark. */
function printed(output: string, mark: string): Record<string, unknown>[] {
  return output
    .split('\n')
    .filter((line) => line.startsWith(mark))
    .map((line) => JSON.parse(line.slice(mark.length)) as Record<string, unknown>);
}

/**
 * Runs a probe that this test writes into the scratch copy, and returns what the probe printed.
 * The probe is removed afterwards. When the file could not be run, the one thing it says is why.
 */
function probe<T>(file: string, source: string, mark: string): T[] {
  write(scratch, file, source, 'probe', 1);
  try {
    const ran = runTests([file], scratch);
    const said = printed(ran.printed, mark) as T[];
    if (said.length > 0) return said;
    const reason = ran.files[0]?.failures.map((f) => f.reason).join('; ');
    return [{ notRun: reason || 'the probe printed nothing.' } as T];
  } finally {
    rmSync(join(scratch, file));
  }
}

// The steps, in the order a builder takes them. Each one adds to the scratch copy and runs what its task says to run.

function start(): void {
  scratch = newScratch();
  write(scratch, 'tsconfig.json', text(TSCONFIG), 'plan', TSCONFIG.line);
  write(scratch, 'vitest.config.ts', text(VITEST_CONFIG), 'plan', VITEST_CONFIG.line);
  // The lint settings are the repository's own file. Task 1.1 merged it with one block the plan does not have,
  // which names the two globals a script uses (#2), so this is what `npm run lint` runs.
  writeFileSync(join(scratch, 'eslint.config.js'), readFileSync(join(ROOT, 'eslint.config.js'), 'utf8'));
  for (const file of filesOfTasks1_2To1_5()) write(scratch, file.file, text(file), 'plan', file.line);
}

/** Puts the files of a task into the scratch copy, then runs its tests where the task says to. */
function build(task: Task, code: File[], standIns: boolean): void {
  const before = filesIn(scratch);
  for (const file of code) write(scratch, file.file, text(file), 'plan', file.line);
  if (standIns) {
    for (const [file, body] of Object.entries(REFERENCE_LAYOUTS)) write(scratch, file, body, 'stand-in', 1);
  }
  if (task === '1.6') bringIn(scratch);
  SAID.created[task] = againstTheList(task, before, filesIn(scratch));
  SAID.notDefined[task] = notDefined(task, scratch);
  if (task !== '1.9') SAID.atEndOf[task] = runTests(listed(task).test, scratch);
}

/** Once Task 1.9 is in: everything `npm run check` runs over the files of the plan, except the sweep, which needs a browser. */
function checkAll(): void {
  // A probe for the type check. It says nothing until a layout is given the whole design.
  const probe = 'tests/unit/plan-design-probe.ts';
  write(
    scratch,
    probe,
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
    SAID.all = runTests([], scratch);
    SAID.typeErrors = typeErrors(scratch);
    SAID.lint = lintProblems(scratch);
  } finally {
    rmSync(join(scratch, probe));
  }
}

type LintCase = { group: 'accept' | 'another layout' | 'font' | 'colour'; what: string; css: string };

// What is held up to the stylesheet check of the plan, one stylesheet at a time. The first group is what the plan
// tells every layout to write, starting with the class names of the worked example of E.4. The other three are
// what the vision says the check refuses: "No raw colour and no hard-coded font", and nothing outside its own root.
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
  { group: 'accept', what: 'a keyframe named after the layout', css: '@keyframes s-faq-1-spin { to { rotate: 90deg; } }' },
  { group: 'accept', what: 'an empty stylesheet', css: '' },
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
];

/** The probe for the stylesheet check. It gives the plan's own check each stylesheet and prints what the check said. */
const LINT_PROBE = [
  "import { readFileSync } from 'node:fs';",
  "import { describe, it } from 'vitest';",
  "import { lintLayoutCss } from '../../src/site/contract/lint';",
  '',
  "type Case = { group: string; what: string; css: string; expect: 'accept' | 'refuse' };",
  `const CASES: Case[] = ${JSON.stringify(LINT_CASES.map((c) => ({ ...c, expect: c.group === 'accept' ? 'accept' : 'refuse' })))};`,
  "const OWN: Case = { group: 'accept', what: 'the stylesheet of the plan’s own faq/1', css: readFileSync('src/site/sections/faq/1/style.css', 'utf8'), expect: 'accept' };",
  '',
  'function say(c: Case): void {',
  '  let errors: string[] | string;',
  '  try {',
  "    errors = lintLayoutCss(c.css, 'faq', 1).map((e) => e.message);",
  '  } catch (error) {',
  "    errors = 'the check threw: ' + String((error as Error).message);",
  '  }',
  "  console.log('PLAN-LINT ' + JSON.stringify({ ...c, errors }));",
  '}',
  '',
  "describe('the stylesheet check, as the plan gives it', () => {",
  '  for (const c of [...CASES, OWN]) it(c.what, () => say(c));',
  '});',
  '',
].join('\n');

const LINT_MARK = 'PLAN-LINT ';

function checkStylesheets(): void {
  SAID.stylesheet = probe<LintSaid>('tests/unit/plan-lint-probe.test.ts', LINT_PROBE, LINT_MARK);
}

// Every reference layout of Task 1.9, as "type/number": the plan's own faq/1 and the five stand-ins.
const REFERENCE = [
  'faq/1',
  ...Object.keys(REFERENCE_LAYOUTS)
    .filter((file) => file.endsWith('/style.css'))
    .map((file) => file.slice('src/site/sections/'.length, -'/style.css'.length)),
];

// The probe for the catalog and the renderer. It asks three things and prints what came out.
//
// - Whether the catalog gives each layout the stylesheet that is on disk. A stylesheet that comes out empty lets
//   the contract test of Task 1.9 pass without looking at one rule, and hides a check that refuses every layout.
// - Whether a header can list the sections of a page, and link to its first contact section. It can only do that
//   when the renderer tells it what the other sections are.
const RENDER_PROBE = [
  "import { readFileSync } from 'node:fs';",
  "import { describe, it } from 'vitest';",
  "import { getLayout } from '../../src/site/contract/catalog';",
  "import { renderSection } from '../../src/site/generator/render';",
  "import { buildFixtureContent } from '../../src/site/spec/fixtures';",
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
  "describe('the catalog and the renderer, as the plan gives them', () => {",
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
  '});',
  '',
].join('\n');

const RENDER_MARK = 'PLAN-RENDER ';

function checkCatalogAndRenderer(): void {
  SAID.rendered = probe<RenderSaid>('tests/unit/plan-render-probe.test.ts', RENDER_PROBE, RENDER_MARK);
}

const STEPS: [string, () => void][] = [
  ['Tasks 1.2 to 1.5', start],
  [
    'Task 1.6',
    () => build('1.6', [...filesOf('1.6'), ...filesUnder(/^### D\.1 /), ...filesUnder(/^### D\.2 /), ...filesUnder(/^### D\.3 /)], false),
  ],
  [
    'Task 1.7',
    () => build('1.7', [...filesOf('1.7'), ...filesUnder(/^### E\.1 /), ...filesUnder(/^### E\.2 /), ...filesUnder(/^### E\.3 /)], false),
  ],
  ['Task 1.8', () => build('1.8', [...filesOf('1.8'), ...filesUnder(/^### E\.4 /), ...filesUnder(/^### F\.1 /)], false)],
  ['Task 1.9', () => build('1.9', filesOf('1.9'), true)],
  ['the type check, the lint and every test file', checkAll],
  ['the stylesheet check', checkStylesheets],
  ['the catalog and the renderer', checkCatalogAndRenderer],
];

const runOf = (task: Task): Run | undefined => (task === '1.9' ? SAID.all : SAID.atEndOf[task]);
const filesOfTask = (task: Task): TestFile[] => (runOf(task)?.files ?? []).filter((file) => listed(task).test.includes(file.file));
const totalIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.total, 0);
const passedIn = (files: TestFile[]): number => files.reduce((sum, file) => sum + file.passed, 0);
const failingIn = (files: TestFile[]): string[] =>
  files.flatMap((file) => file.failures.map((f) => `${file.file} > ${f.test}: ${f.reason}`));

/** The numbers of the runs. They are the report, and they go with every failure. */
function summary(): string {
  const count = (what: string, files: TestFile[], run?: Run): string =>
    `${what}: ${passedIn(files)} of ${totalIn(files)} tests pass.` + (run && run.errors.length > 0 ? ` ${run.errors.length} errors outside a test.` : '');
  return [
    ...(['1.6', '1.7', '1.8'] as const).map(
      (task) => `${count(`Task ${task}, at the end of the task`, filesOfTask(task), SAID.atEndOf[task])} The plan promises ${promised(task)}.`,
    ),
    SAID.all
      ? `${count("Task 1.9, its own test file once its layouts are there", filesOfTask('1.9'), SAID.all)} The plan promises ${promised('1.9')}.`
      : 'Task 1.9: not run.',
    SAID.all ? `${count('Every test file of Tasks 1.2 to 1.9, once Task 1.9 is in', SAID.all.files, SAID.all)}` : 'Every test file: not run.',
    `Fonts and icons: ${
      SAID.notBroughtIn ??
      (SAID.icons && SAID.fonts
        ? `${SAID.fonts.stdout.trim().split('\n').length} font lines, then "${lastLine(SAID.icons.stdout)}", exit ${SAID.icons.status}. The plan says "${ICONS_SAID}".`
        : 'not run.')
    }`,
    `Files: ${TASKS.map((task) => `Task ${task} lists ${SAID.created[task]?.missing.length ?? '?'} files it does not create, and creates ${SAID.created[task]?.unlisted.length ?? '?'} files it does not list`).join('; ')}.`,
    `Names: ${TASKS.map((task) => `Task ${task} does not define ${SAID.notDefined[task]?.length ?? '?'} of the names it says it produces`).join('; ')}.`,
    `Type check: ${SAID.typeErrors.ofTheseTasks.length} errors in the files of Tasks 1.6 to 1.9.${elsewhere(SAID.typeErrors)}`,
    `Lint: ${SAID.lint.ofTheseTasks.length} problems in the files of Tasks 1.6 to 1.9.${elsewhere(SAID.lint)}`,
    ...SAID.stopped.map((whySaid) => `NOT RUN, ${whySaid}`),
  ].join('\n');
}

/** What a tool said about the files of earlier tasks. This test reports those and does not fail on them. */
const elsewhere = (reported: Reported): string =>
  reported.ofEarlierTasks.length > 0
    ? ` In the files of earlier tasks, which this test only reports: ${reported.ofEarlierTasks.length}: ${reported.ofEarlierTasks.join(' | ')}`
    : '';

beforeAll(() => {
  for (const [what, step] of STEPS) {
    try {
      step();
    } catch (error) {
      SAID.stopped.push(`${what}: ${(error as Error).message}`);
      break;
    }
  }
  console.log(summary());
}, 300_000);

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('plan.md Tasks 1.6 to 1.9, copied as the tasks say', () => {
  it('end each task as the plan states, with no workaround', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    const counts = TASKS.map((task) => ({
      task,
      ran: totalIn(filesOfTask(task)),
      passed: passedIn(filesOfTask(task)),
      promised: promised(task),
    }));
    expect(TASKS.flatMap((task) => failingIn(filesOfTask(task))), summary()).toEqual([]);
    expect(counts.filter((c) => c.passed !== c.promised || c.ran !== c.promised), summary()).toEqual([]);
  });

  it('bring in the fonts and the icons as Step 3 of Task 1.6 says', () => {
    expect(SAID.notBroughtIn ?? '', summary()).toBe('');
    const fonts = SAID.fonts!.stdout.trim().split('\n');
    const icons = SAID.icons!;
    const said = lastLine(icons.stdout);
    const wrong = [
      ...(SAID.fonts!.status !== 0 ? [`copy-fonts.mjs exited with code ${SAID.fonts!.status}: ${why(SAID.fonts!.stderr)}`] : []),
      ...(fonts.length !== 2 || fonts.some((line) => !/^[a-z-]+: [\w.-]+\.woff2$/.test(line))
        ? [`copy-fonts.mjs printed ${JSON.stringify(fonts)}, and not two font lines.`]
        : []),
      ...(icons.status !== 0 ? [`build-icons.mjs exited with code ${icons.status}.`] : []),
      ...(said !== ICONS_SAID ? [`build-icons.mjs printed "${said}". The plan says "${ICONS_SAID}".`] : []),
    ];
    expect(wrong, summary()).toEqual([]);
    // Each font is there with its licence, and every icon the plan names is there, with its licence.
    expect(
      {
        fonts: ['fraunces', 'inter'].map((id) => existsSync(join(scratch, 'public/fonts', id, 'LICENSE'))),
        symbols: existsSync(join(scratch, 'src/site/icons/symbols')) ? readdirSync(join(scratch, 'src/site/icons/symbols')).length : 0,
        licence: existsSync(join(scratch, 'src/site/icons/LICENSE')),
      },
      summary(),
    ).toEqual({ fonts: [true, true], symbols: Number(/(\d+) icons/.exec(ICONS_SAID ?? '')?.[1]), licence: true });
  });

  it('list every file a task creates, and create every file it lists', () => {
    const wrong = TASKS.flatMap((task) => [
      ...(SAID.created[task]?.missing ?? []).map((path) => `Task ${task} lists ${path}, and nothing creates it.`),
      ...(SAID.created[task]?.unlisted ?? []).map((file) => `Task ${task} creates ${file}, which its list does not name.`),
    ]);
    expect(wrong, summary()).toEqual([]);
  });

  it('define every name a task says it produces', () => {
    const wrong = TASKS.flatMap((task) =>
      (SAID.notDefined[task] ?? []).map((name) => `Task ${task} says it produces ${name}, and nothing defines it by the end of the task.`),
    );
    expect(wrong, summary()).toEqual([]);
  });

  it('pass the type check', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    expect(SAID.typeErrors.ofTheseTasks, summary()).toEqual([]);
  });

  it('pass the lint', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    expect(SAID.lint.ofTheseTasks, summary()).toEqual([]);
  });

  it("keep every earlier test passing once the layouts of Task 1.9 are in", () => {
    expect(SAID.stopped, summary()).toEqual([]);
    expect(failingIn(SAID.all?.files ?? []), summary()).toEqual([]);
    expect(SAID.all?.errors ?? ['the run was not made'], summary()).toEqual([]);
  });
});

/** Whether the check judged one stylesheet as it should, and a line that says what it judged and how. */
function judged(said: LintSaid): { ok: boolean; line: string } {
  const errors = said.errors;
  const ok = Array.isArray(errors) && (said.expect === 'accept' ? errors.length === 0 : errors.length > 0);
  // A stylesheet is shown on one line by how it starts, and a long list of errors by its first three.
  const css = said.css.replace(/\s+/g, ' ').trim();
  const shown = css.length > 90 ? `${css.slice(0, 87)}…` : css;
  const heard = Array.isArray(errors)
    ? JSON.stringify(errors.slice(0, 3)) + (errors.length > 3 ? ` … and ${errors.length - 3} more` : '')
    : JSON.stringify(errors);
  return { ok, line: `${said.expect}: ${said.what}, "${shown}": ${said.notRun ?? heard}` };
}
const stylesheetSaid = (group: string): LintSaid[] => (SAID.stylesheet ?? []).filter((said) => said.group === group);

/** How many stylesheets the probe held up to the check for a group. The plan's own faq/1 stylesheet is one more. */
const heldUp = (group: LintCase['group']): number => LINT_CASES.filter((c) => c.group === group).length + (group === 'accept' ? 1 : 0);

/** For each group, how many stylesheets were held up to the check, and the ones the check did not judge as it should. */
function judgedWrongly(...groups: string[]): { held: number[]; wrong: string[] } {
  return {
    held: groups.map((group) => stylesheetSaid(group).length),
    wrong: groups.flatMap((group) => stylesheetSaid(group).map(judged).filter((v) => !v.ok).map((v) => v.line)),
  };
}

describe('the stylesheet check of the plan', () => {
  it('accepts the class names the plan tells layouts to use, and its own faq/1 stylesheet without an error', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    const { held, wrong } = judgedWrongly('accept');
    expect({ held, wrong }, summary()).toEqual({ held: [heldUp('accept')], wrong: [] });
  });

  it('still refuses the class of another layout and of another layout number', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    const { held, wrong } = judgedWrongly('another layout');
    expect({ held, wrong }, summary()).toEqual({ held: [heldUp('another layout')], wrong: [] });
  });

  it('refuses a hard-coded font, a colour keyword and every colour function', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    const { held, wrong } = judgedWrongly('font', 'colour');
    expect({ held, wrong }, summary()).toEqual({ held: [heldUp('font'), heldUp('colour')], wrong: [] });
  });
});

/**
 * What one thing the probe asked came to. When the plan threw, that is what came of it. When the whole file could not
 * be run, every question gets the reason, so that none of them looks like an empty answer.
 */
function answered(name: string): Record<string, unknown> {
  const all = SAID.rendered ?? [];
  const said = all.find((one) => one.name === name);
  if (said?.notRun || said?.threw) return { said: said.notRun ?? said.threw };
  if (said) return said;
  const notRun = all.find((one) => one.notRun)?.notRun;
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

describe('the catalog and the renderer of the plan', () => {
  it('give each layout the stylesheet that is on disk, so that no check looks at an empty one', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    expect({ layouts: REFERENCE.length, answered: answered('stylesheets') }, summary()).toEqual({ layouts: 6, answered: { differ: [] } });
  });
  it('let a header list the sections that have a navigation label, and link its button to the first contact section', () => {
    expect(SAID.stopped, summary()).toEqual([]);
    const observed = { links: linkedTo(answered('links')), button: linkedTo(answered('button')) };
    const report = (): string => `${summary()}\nThe headers came out as: ${JSON.stringify(observed)}`;
    expect(observed, report()).toEqual({
      links: { menu: ['offers', 'faq'], button: [], marked: true },
      button: { menu: ['ask', 'write'], button: ['ask'], marked: true },
    });
  });
});
