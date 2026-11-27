import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { blocks, readPlan, section, type Part, type Plan } from './plan-read';

/**
 * Task 1.10 of plan.md, copied as the task says, on top of Tasks 1.1 to 1.9, and what the task says to run, run
 * (issue #26). So the plan is held to its own standard for the one task whose tests need a browser:
 *
 * - `npx playwright test --project=sweep --list` lists every test of the sweep, as many as the plan gives;
 * - `npx playwright test --project=sweep tests/sweep/behaviours.spec.ts` passes them all. None is skipped;
 * - `npm run lint` reports nothing;
 * - what the plan's own `buildClientScript` returns is a program: each interaction on its own, all five together,
 *   and none. It is loaded through Vite, which is what resolves `?raw`, and it is never copied;
 * - `npm run typecheck` reports nothing in a file of the task;
 * - the task creates every file it lists.
 *
 * Then the same on copies with faults planted in them, each the fault issue #26 found in the plan or a way of making
 * a check pass on nothing. The check that owns a fault must report it, so no check passes by looking at nothing:
 *
 * - the helper imports `scripts.ts` the plain way, as the plan had it: then no test is listed and none is run. The
 *   loader of Playwright reads a `.js?raw` file as code;
 * - `buildClientScript` leaves one interaction out: then the tests of that interaction fail, and no other. So the
 *   sweep runs the plan's own builder;
 * - the script is wrapped as the plan had it, with no head of a function: then `node --check` refuses it;
 * - a name that no config gives a script: then the lint reports it, so `no-undef` is still on;
 * - before Step 3 of the task, with no `scripts.ts` on disk: then every test of the task fails, for the reason
 *   Step 2 of the task names.
 *
 * What the plan gives in a sentence, `boot.js`, is written from that sentence. The fonts and the icons of Task 1.6
 * Step 3 are not brought in, and the five reference layouts that Task 1.9 only describes are not written: none of
 * these runs reads them. The unit tests are not run here, because they need the kit: Task 1.10 adds none, and
 * plan-tasks-1-6-to-1-9.test.ts runs those of Tasks 1.1 to 1.9.
 *
 * The blocks are found by their headings and by the line that names them, not by line number, so that editing the
 * plan does not break this. Each copy goes inside the repository, in a folder git ignores, so that it finds the
 * installed packages. Each is removed after the tests.
 */

const ROOT = process.cwd();
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx playwright test", "npm run lint", "npm run typecheck" and "npx vitest run" run when the packages are installed.
const PLAYWRIGHT = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const PLAN = readPlan();

/** A file the plan gives, and the line of the plan that its first line is on. */
type File = { file: string; body: string[]; line: number };

const CODE = ['ts', 'tsx', 'js', 'mjs', 'css', 'json', 'jsonc', 'html'];
const isFence = (line: string): boolean => /^(`{3,}|~{3,})/.test(line);
/** A file the plan names on a line, in backticks. The first one on the line, or none when the line names no file. */
const fileNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+|[\w.-]+\.(?:ts|tsx|js|mjs|json|jsonc|css|html))`/.exec(line)?.[1];

const headingOf = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);
const text = ({ body }: { body: string[] }): string => `${body.join('\n')}\n`;
/** How many tests a test file of the plan gives: one for each line that starts one. */
const testsIn = (file: File): number => file.body.filter((line) => /^\s*(it|test)\(/.test(line)).length;

/**
 * What a task lists under "Files:": the paths in backticks on its "Create", "Modify" and "Test" lines.
 * A bare name, as in "`src/site/behaviours/boot.js`, `nav.js`", is a file in the folder of the path before it.
 */
function listed(part: Part): { create: string[]; modify: string[]; test: string[] } {
  const out = { create: [] as string[], modify: [] as string[], test: [] as string[] };
  for (const line of part.lines) {
    const row = /^- (Create|Modify|Test): (.*)$/.exec(line);
    if (!row) continue;
    const kind = row[1]!.toLowerCase() as 'create' | 'modify' | 'test';
    let folder = '';
    for (const [, path] of row[2]!.matchAll(/`([^`]+)`/g)) {
      folder = path!.includes('/') ? path!.slice(0, path!.lastIndexOf('/') + 1) : folder;
      out[kind].push(path!.includes('/') ? path! : `${folder}${path}`);
    }
  }
  return out;
}

/**
 * The files a task gives, in the order the plan has them. A block is a file when the line above it names one.
 * A code block that nothing names is the task's next test file. A block that only shows a piece of code is skipped.
 */
function filesOf(plan: Plan, id: string): File[] {
  const out: File[] = [];
  const tests = listed(section(plan, headingOf(id))).test;
  let next = 0;
  for (const one of blocks(section(plan, headingOf(id)))) {
    if (!CODE.includes(one.lang)) continue;
    const file = fileNamed(one.before) ?? (isFence(one.before) ? undefined : tests[next++]);
    if (file) out.push({ file, body: one.body, line: one.line });
  }
  return out;
}

/** The code blocks of an appendix section that are whole files. */
const filesUnder = (plan: Plan, heading: RegExp): File[] =>
  blocks(section(plan, heading)).flatMap((one) => {
    const file = fileNamed(one.before);
    return file && CODE.includes(one.lang) ? [{ file, body: one.body, line: one.line }] : [];
  });

/** The first TypeScript block under a heading of the plan, which is the file of that section, as the tasks say. */
function firstCode(plan: Plan, heading: RegExp): { body: string[]; line: number } {
  const found = blocks(section(plan, heading)).find((one) => one.lang === 'ts');
  if (!found) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  return { body: found.body, line: found.line };
}

const PRESETS = 'src/site/tokens/presets';

/** Splits the blocks of C.4 into files. Each file starts with a line that names it, as in "// types.ts". */
function presetFiles(one: File): File[] {
  const out: File[] = [];
  for (const [at, line] of one.body.entries()) {
    const name = /^\/\/ (\S+\.ts)$/.exec(line)?.[1];
    if (name) out.push({ file: `${PRESETS}/${name}`, body: [], line: one.line + at + 1 });
    else if (out.length === 0) throw new Error(`A block of plan.md does not say which file it is: ${line}.`);
    else out.at(-1)!.body.push(line);
  }
  return out;
}

const BEHAVIOURS = 'src/site/behaviours';
const PAGES = 'tests/fixtures/pages';
const SPEC = 'tests/sweep/behaviours.spec.ts';
const SMOKE = 'tests/sweep/smoke.spec.ts';
const HELPER = 'tests/helpers/page.ts';
const SCRIPTS = 'src/site/generator/scripts.ts';
const BOOT_SAID =
  /^`src\/site\/generator\/scripts\.ts` puts them together\. `boot\.js` holds three lines: two comments and `'use strict';`\.$/;

/** The interaction files of F.2: each block whose line above names it, as in "`nav.js`:". */
const behavioursOf = (plan: Plan): File[] =>
  blocks(section(plan, /^### F\.2 /)).flatMap((one) => {
    const name = /^`([\w-]+\.js)`:$/.exec(one.before)?.[1];
    return one.lang === 'js' && name ? [{ file: `${BEHAVIOURS}/${name}`, body: one.body, line: one.line }] : [];
  });

/** The script builder of F.2: the TypeScript block whose line above names it. */
function scriptsOf(plan: Plan): File {
  const found = blocks(section(plan, /^### F\.2 /)).find((one) => one.lang === 'ts' && one.before.startsWith(`\`${SCRIPTS}\``));
  if (!found) throw new Error(`F.2 of plan.md gives no TypeScript block for ${SCRIPTS}.`);
  return { file: SCRIPTS, body: found.body, line: found.line };
}

/** The fixture pages of F.3: each block whose line above names it, as in "`form.html`:". */
const pagesOf = (plan: Plan): File[] =>
  blocks(section(plan, /^### F\.3 /)).flatMap((one) => {
    const name = /^`([\w-]+\.html)`:$/.exec(one.before)?.[1];
    return one.lang === 'html' && name ? [{ file: `${PAGES}/${name}`, body: one.body, line: one.line }] : [];
  });

/**
 * What F.2 says of `boot.js`: "holds three lines: two comments and `'use strict';`". Throws when the plan says
 * something else. The plan does not give the two comments. They can change nothing, so any two will do.
 */
function bootAsSaid(plan: Plan): File {
  const at = plan.findIndex((one) => BOOT_SAID.test(one));
  if (at === -1) throw new Error(`F.2 of plan.md no longer says of boot.js that it holds three lines: two comments and 'use strict';.`);
  return { file: `${BEHAVIOURS}/boot.js`, body: ['// Boot.', '// Every interaction below finds its own elements.', "'use strict';"], line: at + 1 };
}

/** Every file a builder makes for Tasks 1.1 to 1.10, taken from the plan, with the files of Task 1.10 last. */
function copyOfThePlan(plan: Plan): { files: File[]; ofTheTask: string[]; step3: string[] } {
  const files: File[] = [];
  // A file a later task leaves in a new state, such as `vitest.config.ts` after Task 1.6, is written over the old one.
  const put = (file: File): void => {
    const at = files.findIndex((one) => one.file === file.file);
    if (at === -1) files.push(file);
    else files[at] = file;
  };
  for (const file of filesOf(plan, '1.1')) put(file);
  for (const [id, tests] of [
    ['1.2', ['tests/unit/design.test.ts']],
    ['1.3', ['tests/unit/content.test.ts']],
    ['1.4', ['tests/unit/colour.test.ts']],
    ['1.5', ['tests/unit/derive.test.ts', 'tests/unit/presets.test.ts']],
  ] as const) {
    const given = filesOf(plan, id);
    tests.forEach((file, at) => {
      if (given[at]?.file !== file) throw new Error(`Task ${id} of plan.md gives no test for ${file}.`);
      put(given[at]!);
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
    const found = firstCode(plan, heading);
    put({ file, body: found.body, line: found.line });
  }
  for (const one of blocks(section(plan, /^### C\.4 /))) if (one.lang === 'ts') presetFiles({ file: '', body: one.body, line: one.line }).forEach(put);
  // Task 1.6 makes the section contract, because the shared parts import it. Task 1.7 adds the lint, the bands and the catalog.
  for (const file of [...filesOf(plan, '1.6'), ...filesUnder(plan, /^### D\.1 /), ...filesUnder(plan, /^### D\.2 /), ...filesUnder(plan, /^### D\.3 /), ...filesUnder(plan, /^### E\.1 /)]) put(file);
  for (const file of [...filesOf(plan, '1.7'), ...filesUnder(plan, /^### E\.2 /), ...filesUnder(plan, /^### E\.3 /)]) put(file);
  // Task 1.8 is the first task whose files import the fixture builder of B.5, so it is the task that makes it.
  for (const file of [...filesOf(plan, '1.8'), ...filesUnder(plan, /^### B\.5 /), ...filesUnder(plan, /^### E\.4 /), ...filesUnder(plan, /^### F\.1 /)]) put(file);
  for (const file of filesOf(plan, '1.9')) put(file);
  // Task 1.10: Step 1 writes its test file and its helper. Step 3 writes the rest, from F.2 and F.3.
  const step1 = filesOf(plan, '1.10');
  const step3 = [...behavioursOf(plan), scriptsOf(plan), ...pagesOf(plan), bootAsSaid(plan)];
  for (const file of [...step1, ...step3]) put(file);
  return { files, ofTheTask: [...step1, ...step3].map((one) => one.file), step3: step3.map((one) => one.file) };
}

/** The plan's test file of Task 1.10. */
function specOf(plan: Plan): File {
  const found = filesOf(plan, '1.10').find((one) => one.file === SPEC);
  if (!found) throw new Error(`Task 1.10 of plan.md gives no ${SPEC}.`);
  return found;
}

/** What Step 4 of Task 1.10 says: "Expected: PASS, 11 tests." */
function promised(plan: Plan): number {
  const said = section(plan, headingOf('1.10')).lines.find((line) => /^Expected: PASS, \d+ tests\.$/.test(line));
  const count = /Expected: PASS, (\d+) tests\./.exec(said ?? '');
  if (!count) throw new Error('Task 1.10 of plan.md does not say how many tests pass at its end.');
  return Number(count[1]);
}

// The copies and the runs.

/** A copy of the plan, in a scratch folder. `line` says where each file starts in the plan. */
type Copy = { folder: string; line: Map<string, number>; ofTheTask: string[]; created: string[] };
/** A fault planted in a copy: in `file`, the text `good` of the plan gives way to `fault`. */
type Fault = { file: string; good: string; fault: string };

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];

/**
 * A new copy of the plan in a new scratch folder. `faults` are planted where the plan still has the good text, and
 * a fault whose text is not there is an error, never passed over. A file `without` names is left out, as before a
 * step of the task wrote it.
 */
function newCopy(plan: Plan, faults: Fault[] = [], without: (file: string) => boolean = () => false): Copy {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-task-1-10-'));
  FOLDERS.push(folder);
  const { files, ofTheTask } = copyOfThePlan(plan);
  const copy: Copy = { folder, line: new Map(), ofTheTask, created: [] };
  for (const given of files) {
    if (without(given.file)) continue;
    let body = text(given);
    for (const fault of faults.filter((one) => one.file === given.file)) {
      if (!body.includes(fault.good)) throw new Error(`The plan no longer has "${fault.good}" in ${fault.file}, so this fault cannot be planted in a copy of it.`);
      body = body.replace(fault.good, () => fault.fault);
    }
    mkdirSync(dirname(join(folder, given.file)), { recursive: true });
    writeFileSync(join(folder, given.file), body);
    copy.line.set(given.file, given.line);
    copy.created.push(given.file);
  }
  // The lint settings are the repository's own file, which is what `npm run lint` runs on the day of Task 1.10.
  writeFileSync(join(folder, 'eslint.config.js'), readFileSync(join(ROOT, 'eslint.config.js'), 'utf8'));
  return copy;
}

type Ran = { status: number | null; stdout: string; stderr: string };

/** Runs node in a folder, with LF line endings on every system and no colour. */
function run(args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): Ran {
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  const child = spawnSync(process.execPath, args, {
    cwd,
    env: { ...kept, NO_COLOR: '1', FORCE_COLOR: '0', CI: '1', ...env },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (child.error) throw child.error;
  const lf = (value: string): string => value.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

/** A message without the colour codes a runner adds. Each one is ESC, then "[", digits and "m". */
const plain = (value: string): string => value.split(String.fromCharCode(27)).map((part, at) => (at === 0 ? part : part.replace(/^\[\d*m/, ''))).join('');
const firstLine = (value: string): string => value.split('\n')[0] ?? '';
/** What a run printed, without its empty lines. */
const printed = (ran: Ran): string => plain(`${ran.stdout}\n${ran.stderr}`).split('\n').map((line) => line.trimEnd()).filter((line) => line.trim() !== '').join('\n');
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

/** Where a line of a file of a copy is: in the plan for a file of the plan. */
function where(copy: Copy, file: string, line: number): string {
  const start = copy.line.get(file);
  return start === undefined ? `${file}, line ${line}` : `${file}, plan.md line ${start + line - 1}`;
}

type PlaywrightReport = {
  errors: { message: string; location?: { file?: string; line?: number; column?: number } }[];
  suites: Suite[];
};
type Suite = {
  file: string;
  title: string;
  specs: { title: string; tests: { status: string; results: { error?: { message: string } }[] }[] }[];
  suites?: Suite[];
};

/** Every test of a report, with its file, its status and, when it failed, the first line of why. */
function specsIn(suites: Suite[]): { title: string; file: string; status: string; why: string }[] {
  return suites.flatMap((suite) => [
    ...suite.specs.map((spec) => ({ title: spec.title, file: suite.file.replaceAll('\\', '/'), status: spec.tests[0]?.status ?? 'none', why: firstLine(plain(spec.tests[0]?.results.at(-1)?.error?.message ?? '')) })),
    ...specsIn(suite.suites ?? []),
  ]);
}

/** A Playwright run of the sweep in the copy, as `--reporter=json` tells it. */
function play(args: string[], copy: Copy, report: string): { status: number | null; said: PlaywrightReport | undefined; printed: string } {
  const ran = run([PLAYWRIGHT, 'test', '--project=sweep', ...args, '--reporter=json'], copy.folder, { PLAYWRIGHT_JSON_OUTPUT_NAME: report });
  const file = join(copy.folder, report);
  return {
    status: ran.status,
    said: existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PlaywrightReport) : undefined,
    printed: printed(ran),
  };
}

/** What `--list` says: the tests it lists in each file of the sweep, and each error that stopped it. */
function listedBy(copy: Copy): { status: number | null; behaviours: string[]; smoke: string[]; errors: string[]; said: string } {
  const ran = play(['--list'], copy, 'list-report.json');
  const specs = ran.said ? specsIn(ran.said.suites) : [];
  return {
    status: ran.status,
    behaviours: specs.filter((one) => one.file.endsWith(SPEC.slice('tests/'.length))).map((one) => one.title),
    smoke: specs.filter((one) => one.file.endsWith(SMOKE.slice('tests/'.length))).map((one) => one.title),
    errors: ran.said?.errors.map((one) => firstLine(plain(one.message))) ?? [],
    said: ran.printed,
  };
}

/** What the sweep run said: each test by its status, each failure, and each error that is no test. */
function swept(copy: Copy): { status: number | null; passed: string[]; failed: { title: string; why: string }[]; skipped: string[]; errors: string[]; said: string } {
  const ran = play([SPEC], copy, 'playwright-report.json');
  const specs = ran.said ? specsIn(ran.said.suites) : [];
  return {
    status: ran.status,
    passed: specs.filter((one) => one.status === 'expected').map((one) => one.title),
    failed: specs.filter((one) => one.status === 'unexpected').map((one) => ({ title: one.title, why: one.why })),
    skipped: specs.filter((one) => one.status !== 'expected' && one.status !== 'unexpected').map((one) => `${one.title} (${one.status})`),
    errors: ran.said?.errors.map((one) => firstLine(plain(one.message))) ?? [],
    said: ran.printed,
  };
}

type LintFinding = { filePath: string; errorCount: number; warningCount: number; messages: { line: number; ruleId: string | null; message: string }[] };

/** `npm run lint` in the copy: each problem ESLint reports, and where it is. */
function linted(copy: Copy): { status: number | null; errors: number; warnings: number; problems: string[]; said: string } {
  const report = 'eslint-report.json';
  const ran = run([ESLINT, '.', '--format', 'json', '--output-file', report], copy.folder);
  if (!existsSync(join(copy.folder, report))) return { status: ran.status, errors: 0, warnings: 0, problems: [], said: `ESLint wrote no report:\n${printed(ran)}` };
  const findings = JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as LintFinding[];
  return {
    status: ran.status,
    errors: findings.reduce((sum, file) => sum + file.errorCount, 0),
    warnings: findings.reduce((sum, file) => sum + file.warningCount, 0),
    problems: findings.flatMap((file) =>
      file.messages.map((one) => `${where(copy, inside(copy.folder, file.filePath), one.line)}: ${one.message}${one.ruleId ? ` (${one.ruleId})` : ''}`),
    ),
    said: printed(ran),
  };
}

/** `npm run typecheck` in the copy: each line TypeScript reports, and where it is. */
function typed(copy: Copy): { status: number | null; ofTheTask: string[]; ofEarlierTasks: string[]; said: string } {
  const ran = run([TSC, '--noEmit'], copy.folder);
  const out = { status: ran.status, ofTheTask: [] as string[], ofEarlierTasks: [] as string[], said: '' };
  for (const line of plain(ran.stdout).split('\n')) {
    const head = /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line);
    if (!head) continue;
    const file = head[1]!.replaceAll('\\', '/');
    (copy.ofTheTask.includes(file) ? out.ofTheTask : out.ofEarlierTasks).push(`${where(copy, file, Number(head[2]))}: ${head[3]}`);
  }
  if (ran.status !== 0 && out.ofTheTask.length + out.ofEarlierTasks.length === 0) out.ofTheTask.push(`tsc exited with code ${ran.status}:\n${printed(ran)}`);
  return out;
}

// The probe for the script. It loads the plan's own `scripts.ts` through Vite, which is what resolves `?raw`, and
// writes what its `buildClientScript` returns: each interaction on its own, all five together, and none.
const PROBE = 'tests/unit/plan-script-probe.test.ts';
const PROBE_SOURCE = `import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { createServer } from 'vite';

it('writes what the plan\\'s builder returns', async () => {
  const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { buildClientScript } = await vite.ssrLoadModule('/src/site/generator/scripts.ts');
    const each = [['nav'], ['reveal'], ['carousel'], ['form'], ['action-bar']];
    for (const behaviours of [...each, ['nav', 'reveal', 'carousel', 'form', 'action-bar'], []]) {
      writeFileSync('script-' + (behaviours.join('+') || 'none') + '.cjs', buildClientScript(behaviours));
    }
  } finally {
    await vite.close();
  }
});
`;
const BUILT = ['nav', 'reveal', 'carousel', 'form', 'action-bar', 'nav+reveal+carousel+form+action-bar', 'none'].map((name) => `script-${name}.cjs`);

type JsonReport = { testResults: { name: string; status: string; message: string; assertionResults: { status: string; failureMessages: string[] }[] }[] };

/** `node --check` on each script the plan's builder makes. When the plan's builder cannot be loaded, that is said, and nothing is checked. */
function checked(copy: Copy): { notRun?: string; refused: string[] } {
  writeFileSync(join(copy.folder, PROBE), PROBE_SOURCE);
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', PROBE, '--reporter=json', `--outputFile.json=${report}`], copy.folder);
  if (ran.status !== 0) {
    const why: string[] = existsSync(join(copy.folder, report))
      ? (JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as JsonReport).testResults.flatMap((file) => [
          ...file.assertionResults.flatMap((one) => one.failureMessages.map((message) => firstLine(plain(message)))),
          ...(file.assertionResults.length === 0 ? [firstLine(plain(file.message))] : []),
        ])
      : [];
    return { notRun: why.filter((line) => line !== '').join(' ') || printed(ran), refused: [] };
  }
  const refused = BUILT.flatMap((file) => {
    const check = run(['--check', file], copy.folder);
    const line = check.stderr.split('\n').find((one) => one.startsWith('SyntaxError'));
    return check.status === 0 ? [] : [line ?? `${file}: node --check exited with code ${check.status}.`];
  });
  return { refused };
}

// What a run said, in a few lines. It is the report, and it goes with every failure.

const saidOf = {
  list: (list: ReturnType<typeof listedBy>): string[] => [
    `Listed: exit ${list.status}. ${list.behaviours.length} in behaviours.spec.ts and ${list.smoke.length} in smoke.spec.ts.`,
    ...list.errors.map((one) => `  error: ${one}`),
  ],
  sweep: (sweep: ReturnType<typeof swept>): string[] => [
    `Swept: exit ${sweep.status}. ${sweep.passed.length} passed, ${sweep.failed.length} failed, ${sweep.skipped.length} skipped.`,
    ...sweep.failed.map((one) => `  failed: ${one.title}: ${one.why}`),
    ...sweep.skipped.map((one) => `  skipped: ${one}`),
    ...sweep.errors.map((one) => `  error: ${one}`),
  ],
  lint: (lint: ReturnType<typeof linted>): string[] => [`Lint: ${lint.errors} errors and ${lint.warnings} warnings, exit ${lint.status}.`, ...lint.problems.map((one) => `  ${one}`)],
  script: (script: ReturnType<typeof checked>): string[] => [
    `Script: ${script.notRun ? `not run. ${script.notRun}` : `${script.refused.length} of ${BUILT.length} refused by node --check.`}`,
    ...script.refused.map((one) => `  ${one}`),
  ],
  typed: (type: ReturnType<typeof typed>): string[] => [
    `Type check: ${type.ofTheTask.length} errors in a file of Task 1.10, ${type.ofEarlierTasks.length} in a file of an earlier task, exit ${type.status}.`,
    ...type.ofTheTask.map((one) => `  ${one}`),
  ],
};

const smokeTests = (plan: Plan): number => {
  const found = filesOf(plan, '1.1').find((one) => one.file === SMOKE);
  if (!found) throw new Error(`Task 1.1 of plan.md gives no ${SMOKE}.`);
  return testsIn(found);
};

// Every copy of this file, clean or with faults, is removed once the last test is over.
afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('plan.md Task 1.10, copied as the task says', () => {
  let clean: Copy;

  beforeAll(() => {
    clean = newCopy(PLAN);
  });

  // The numbers of the runs. They are printed, so that a report can quote them.
  const say = (lines: string[]): void => console.log(lines[0]);

  it('lists every test of the sweep, as many as the plan gives', () => {
    const list = listedBy(clean);
    const smoke = smokeTests(PLAN);
    say(saidOf.list(list));
    expect(
      [
        ...(list.status !== 0 ? [`playwright test --project=sweep --list exited with code ${list.status}.`] : []),
        ...(list.behaviours.length !== promised(PLAN) ? [`It lists ${list.behaviours.length} tests of behaviours.spec.ts. Step 4 of Task 1.10 promises ${promised(PLAN)}.`] : []),
        ...(list.smoke.length !== smoke ? [`It lists ${list.smoke.length} tests of smoke.spec.ts. The plan gives ${smoke}.`] : []),
      ],
      saidOf.list(list).join('\n'),
    ).toEqual([]);
  }, 180_000);

  it('passes them all, and skips none', () => {
    const sweep = swept(clean);
    const given = promised(PLAN);
    say(saidOf.sweep(sweep));
    expect(
      [
        ...(sweep.status !== 0 ? [`playwright test --project=sweep tests/sweep/behaviours.spec.ts exited with code ${sweep.status}.`] : []),
        ...(sweep.passed.length !== given || sweep.failed.length > 0 || sweep.skipped.length > 0 || sweep.errors.length > 0
          ? [`${sweep.passed.length} of ${given} tests pass, ${sweep.failed.length} fail and ${sweep.skipped.length} are skipped.`]
          : []),
      ],
      saidOf.sweep(sweep).join('\n'),
    ).toEqual([]);
  }, 240_000);

  it('passes the lint', () => {
    const lint = linted(clean);
    say(saidOf.lint(lint));
    expect(lint.problems, [...saidOf.lint(lint), lint.said].join('\n')).toEqual([]);
  }, 120_000);

  it("builds a script that is a program, with the plan's own buildClientScript", () => {
    const script = checked(clean);
    say(saidOf.script(script));
    expect(script.notRun ? [`The plan's builder could not be loaded, so node --check ran on nothing: ${script.notRun}`] : script.refused, saidOf.script(script).join('\n')).toEqual([]);
  }, 120_000);

  it('passes the type check in every file of the task', () => {
    const type = typed(clean);
    // What the earlier files say is printed too: this copy brings in no fonts and no icons, and Task 1.6 reads them.
    for (const line of [...saidOf.typed(type), ...type.ofEarlierTasks.map((one) => `  ${one}`)]) console.log(line);
    expect(type.ofTheTask, saidOf.typed(type).join('\n')).toEqual([]);
  }, 180_000);

  it('creates every file it lists', () => {
    const missing = listed(section(PLAN, headingOf('1.10'))).create.filter((path) => !clean.created.includes(path));
    expect(missing, missing.map((one) => `Task 1.10 lists ${one}, and the plan gives nothing for it.`).join(' ')).toEqual([]);
  });
});

// The faults. Each is the plan as issue #26 found it, or a way of making a check pass on nothing.

/** The helper as the plan had it: it imports `scripts.ts` the plain way and has no loader through Vite. */
const PLAIN_IMPORT: Fault[] = [
  { file: HELPER, good: "import { createServer } from 'vite';", fault: "import { buildClientScript } from '../../src/site/generator/scripts';" },
  { file: HELPER, good: '  const { buildClientScript } = await builder();', fault: '' },
];
/** What the loader of Playwright then says: it loads a `.js?raw` file as code, and that code exports nothing. */
const NOT_TEXT = /The requested module '\.\.\/behaviours\/[\w-]+\.js\?raw' does not provide an export named 'default'/;
/** The builder leaves the menu out of every script. */
const NO_MENU: Fault = { file: SCRIPTS, good: '{ nav, reveal,', fault: "{ nav: '', reveal," };
/** The wrapper as the plan had it: a `(` and no head of a function. */
const NO_HEAD: Fault = { file: SCRIPTS, good: '(function () {\\n${boot}', fault: '(${boot}' };
/** A name that no config gives any script. */
const STRAY: Fault = { file: `${BEHAVIOURS}/reveal.js`, good: "item.classList.add('is-in');", fault: 'item.classList.add(nosuchglobal);' };

const MENU_TESTS = 3;
const allOf = (plan: Plan): number => testsIn(specOf(plan));

describe('the same checks on a copy with the helper as issue #26 found it', () => {
  it('list no test at all: the loader of Playwright does not read `?raw`', () => {
    const list = listedBy(newCopy(PLAN, PLAIN_IMPORT));
    expect(
      [
        ...(list.status === 0 ? ['playwright test --project=sweep --list passed.'] : []),
        ...(list.behaviours.length > 0 || list.smoke.length > 0 ? [`It lists ${list.behaviours.length + list.smoke.length} tests.`] : []),
        ...(list.errors.some((one) => NOT_TEXT.test(one)) ? [] : ['It does not say that a file read with `?raw` gives no default export.']),
      ],
      saidOf.list(list).join('\n'),
    ).toEqual([]);
  }, 120_000);

  it('run no test at all, and say why', () => {
    const sweep = swept(newCopy(PLAN, PLAIN_IMPORT));
    expect(
      [
        ...(sweep.status === 0 ? ['The sweep passed with the helper as the plan had it.'] : []),
        ...(sweep.passed.length > 0 || sweep.failed.length > 0 ? [`${sweep.passed.length} pass and ${sweep.failed.length} fail; the plan gives ${allOf(PLAN)} tests.`] : []),
        ...(sweep.errors.some((one) => NOT_TEXT.test(one)) ? [] : ['It does not say that a file read with `?raw` gives no default export.']),
      ],
      saidOf.sweep(sweep).join('\n'),
    ).toEqual([]);
  }, 240_000);
});

describe('the same checks on a copy where the builder leaves one interaction out', () => {
  it('fail the tests of that interaction, and no other', () => {
    const copy = newCopy(PLAN, [NO_MENU]);
    const sweep = swept(copy);
    const menu = sweep.failed.filter((one) => /menu|header|page does not scroll/.test(one.title)).length;
    expect(
      [
        ...(sweep.status === 0 ? ['The sweep passed with the menu left out of every script.'] : []),
        ...(sweep.failed.length !== MENU_TESTS || menu !== MENU_TESTS ? [`${sweep.failed.length} tests fail: ${sweep.failed.map((one) => one.title).join('; ')}.`] : []),
        ...(sweep.passed.length !== allOf(PLAN) - MENU_TESTS ? [`${sweep.passed.length} pass; the plan gives ${allOf(PLAN)} tests.`] : []),
      ],
      saidOf.sweep(sweep).join('\n'),
    ).toEqual([]);
  }, 240_000);
});

describe('the same checks on a copy with the wrapper of the issue and a stray name', () => {
  it('refuse every script: it is no program', () => {
    const script = checked(newCopy(PLAN, [NO_HEAD]));
    expect(script.notRun ? [`The plan's builder could not be loaded: ${script.notRun}`] : script.refused, saidOf.script(script).join('\n')).toEqual(
      BUILT.map(() => "SyntaxError: Unexpected token ';'"),
    );
  }, 120_000);

  it('report the stray name, and nothing else', () => {
    const copy = newCopy(PLAN, [STRAY]);
    const lint = linted(copy);
    expect(lint.problems, saidOf.lint(lint).join('\n')).toEqual([expect.stringMatching(/^src\/site\/behaviours\/reveal\.js, plan\.md line \d+: 'nosuchglobal' is not defined\. \(no-undef\)$/)]);
  }, 120_000);
});

describe("the plan's tests before Step 3 of Task 1.10, with no script builder on disk", () => {
  it('all fail for the reason Step 2 of the task names', () => {
    const { step3 } = copyOfThePlan(PLAN);
    const sweep = swept(newCopy(PLAN, [], (file) => step3.includes(file)));
    const step2 = section(PLAN, headingOf('1.10')).lines.find((line) => line.startsWith('Expected: FAIL')) ?? '';
    const why = /Failed to load url \/src\/site\/generator\/scripts\.ts/;
    expect(
      [
        ...(sweep.status === 0 ? ['The sweep passed with no script builder on disk.'] : []),
        ...(sweep.passed.length > 0 || sweep.failed.length !== promised(PLAN) ? [`${sweep.failed.length} fail and ${sweep.passed.length} pass; the plan gives ${promised(PLAN)}.`] : []),
        ...(sweep.failed.every((one) => why.test(one.why)) ? [] : ['A test fails for another reason than the missing builder.']),
        ...(why.test(step2) ? [] : [`Step 2 of Task 1.10 says "${step2}", and does not name what the run shows: ${why.source}.`]),
      ],
      saidOf.sweep(sweep).join('\n'),
    ).toEqual([]);
  }, 240_000);
});
