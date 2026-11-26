import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import postcss, { type Root, type Rule } from 'postcss';
import { afterAll, describe, expect, it } from 'vitest';
import { blocks, edited, readPlan, section, type Edit } from './plan-read';

/**
 * Issue #112. Pull request #77 joins the select to the rules of a field in the stylesheet of the shared parts, which
 * is fault 2 of issue #71. The rule that gives the controls of a field their edge becomes `.ui-field input, .ui-field
 * textarea, .ui-field select`, and the three rules that reached the input alone, the ring of a field, the red edge of
 * a field in error and its red ring, reach the text area and the select too.
 *
 * Two files of tests came to `main` after #77 was written, and both read the rules of a field as they were:
 *
 * - tests/unit/border-declaration.test.ts named the rule it plants a fault in as `.ui-field input, .ui-field
 *   textarea`. On #77 no rule has that selector, so two of its tests stopped with "Nothing was planted in .ui-field
 *   input, .ui-field textarea".
 * - tests/unit/focus-ring-colour.test.ts read no select and no text area in a field in error, so the two ring rules
 *   #77 adds there were read for nothing: "this check reads no "textarea" in a card", and the same for the select. It
 *   also said that the select and the text area of the form card have no ring of their own, which #77 gives them. Four
 *   of its tests failed.
 *
 * So the six fail the moment #77 merges. Measured before the fix, on a trial merge of #77 into `main` at `d3016e7`
 * and in the scratch copy this file makes: 6 failed and 20 passed, 2 in the first file and 4 in the second.
 *
 * Both files now read a field through the controls its rules name, and never through a selector written in the test.
 * The rule a fault is planted in and the things Chromium draws come from the stylesheet, every control of a field is
 * read in a card and in the form card whether or not a rule reaches it, and which of them have a ring of their own
 * comes from the stylesheet too. So each passes on `main`, where D.3 reaches the input and the text area with an edge
 * and the input alone with a ring, and on #77, where it reaches all three with both, and each holds the same things on
 * both.
 *
 * This file holds the two to the stylesheet #77 brings, without waiting for it. It copies the tree into a scratch
 * folder, joins every control of a field to every rule of a field in the stylesheet of the shared parts, and runs the
 * two files there. It holds three things:
 *
 * - The join reaches the four rules of a field it means to, and each of them then names the input, the text area and
 *   the select. A stylesheet without them stops the check, so it never runs the two files on a stylesheet it did not
 *   change and pass by that.
 * - The two files pass there, every test of each, and each ran tests.
 * - Each reading can fail, as vision.md asks of every check. The join: on a scratch copy where a rule still leaves
 *   the select out, and on one where a rule of a field is not there. The run: with the fault of the issue put back into
 *   scratch copies of the two files, so that they read no select in a field, four tests fail, each saying what it said
 *   before the fix, and no other fails.
 *
 * Where the stylesheet already joins every control to every rule, as it does once #77 merges, there is nothing to
 * join: the run of the two files is then reported as not run, because the scratch copy would be the tree as it is,
 * and the two files read that stylesheet where they stand. The proof that the run can fail is made all the same.
 *
 * The scratch copies go inside the repository, under `artifacts/`, which git and the lint ignore, so that they find
 * the installed packages. Each is a new folder, and each is removed after the tests. The plan's own text and the two
 * files are never touched. A section of the plan is found by its heading and a block by the line that names it, never
 * by line number.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
// What "npx vitest" runs when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
// The scratch copies go inside the repository, in a folder git and the lint ignore, so that they find the installed
// packages.
const ARTIFACTS = join(ROOT, 'artifacts', 'select-in-the-rules-of-a-field');

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3 that gives it. */
const PARTS = 'src/site/parts/parts.css';

/** The two files this check runs. */
const FILES = ['tests/unit/border-declaration.test.ts', 'tests/unit/focus-ring-colour.test.ts'] as const;

// ---------- The stylesheet of the shared parts, as #77 writes it ----------

/** The path a line names in backticks, as in "`src/site/parts/parts.css`:" above a block of the plan. The first one on the line. */
const pathNamed = (line: string): string | undefined => /`((?:src|tests|scripts|public)\/[^`\s]+)`/.exec(line)?.[1];

/** The stylesheet of the shared parts as the tree has it: its file, and until the file exists the css block of D.3 whose line above names it. */
function partsCss(): string {
  if (existsSync(join(ROOT, PARTS))) return readFileSync(join(ROOT, PARTS), 'utf8');
  const found = blocks(section(PLAN, /^### D\.3 /)).filter((one) => one.lang === 'css' && pathNamed(one.before) === PARTS);
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} css blocks under D.3 for ${PARTS}, and this check reads one.`);
  return `${found[0]!.body.join('\n')}\n`;
}

/** A selector of a control in a rule of a field, as D.3 writes one: ".ui-field textarea" or ".ui-field-error select:focus-visible". */
const IN_A_RULE_OF_A_FIELD = /^(\.ui-field(?:-error)?) (input|textarea|select)(:focus-visible)?$/;

/** The three controls of a field, in the order D.3 names them. */
const CONTROLS = ['input', 'textarea', 'select'] as const;

/** Where a rule of a field is: the rule it stands in, and whether it waits for the focus. */
type At = readonly [where: string, state: string];

/** The rule that gives the controls of a field their edge. */
const EDGE: At = ['.ui-field', ''];
/** The rule that gives them their ring. */
const RING: At = ['.ui-field', ':focus-visible'];
/** The rule that gives the controls of a field in error the red edge. */
const RED: At = ['.ui-field-error', ''];
/** The rule that gives them their red ring. */
const RED_RING: At = ['.ui-field-error', ':focus-visible'];
/** The four rules of a field. */
const OF_A_FIELD: readonly At[] = [EDGE, RING, RED, RED_RING];

/** The selectors of a control in a field at `at`: ".ui-field textarea", or ".ui-field-error select:focus-visible". */
const selectorOf = ([where, state]: At): RegExp => new RegExp(`^${where.replaceAll('.', '\\.')} (input|textarea|select)${state}$`);

/** The rules of a stylesheet whose every selector is a control in a field at `at`. */
function rulesOfAField(root: Root, at: At): Rule[] {
  const of = selectorOf(at);
  const found: Rule[] = [];
  root.walkRules((rule) => {
    if (rule.selectors.every((one) => of.test(one.trim()))) found.push(rule);
  });
  return found;
}

/**
 * The one rule of a field at `at`, as a report writes its selector, and the controls it names. It stops when the
 * stylesheet has no such rule, or more than one, so a rule is never read in the place of another.
 */
function ruleOf(css: string, at: At): { selector: string; controls: string[] } {
  const of = selectorOf(at);
  const found = rulesOfAField(postcss.parse(css), at).map((rule) => ({
    selector: rule.selector.replace(/\s+/g, ' '),
    controls: rule.selectors.map((one) => of.exec(one.trim())?.[1] ?? ''),
  }));
  if (found.length !== 1) {
    const [where, state] = at;
    throw new Error(`This check cannot read the rule of a field at "${where}" that gives a control ${state ? `its ring under ${state}` : 'its edge'}: the stylesheet has ${found.length} such rules, and this check reads one.`);
  }
  return found[0]!;
}

/** One rule that gained a control. */
interface Joined {
  selector: string;
  gained: string[];
}

/**
 * A copy of the stylesheet with every control of a field joined to every rule of a field, as pull request #77 writes
 * it. A rule counts whose every selector is a control in a field, in error or not, under focus or not. The rule of
 * the hint of a field is left alone: it selects a pseudo-element. To each rule that counts, each control it does not
 * name is added in the place of the one it names, in the order of `CONTROLS`.
 */
function withEveryControlJoined(css: string): { css: string; joined: Joined[] } {
  const root = postcss.parse(css);
  const joined: Joined[] = [];
  root.walkRules((rule) => {
    const found = rule.selectors.map((one) => IN_A_RULE_OF_A_FIELD.exec(one.trim()));
    if (!found.length || found.some((one) => !one)) return;
    const selectors = [...rule.selectors];
    for (const one of found) {
      for (const control of CONTROLS) {
        const selector = `${one![1]} ${control}${one![3] ?? ''}`;
        if (!selectors.includes(selector)) selectors.push(selector);
      }
    }
    if (selectors.length === rule.selectors.length) return;
    joined.push({ selector: rule.selector.replace(/\s+/g, ' '), gained: selectors.slice(rule.selectors.length) });
    rule.selector = selectors.join(rule.selector.includes('\n') ? ',\n' : ', ');
  });
  return { css: root.toString(), joined };
}

/** The stylesheet of the shared parts with every control joined to every rule of a field, and the rules that gained one. */
const JOINED = withEveryControlJoined(partsCss());

/** Each of the four rules of a field names the input, the text area and the select, in a stylesheet. Empty when all is well. */
function joinProblems(css: string = JOINED.css): string[] {
  return OF_A_FIELD.flatMap((at) => {
    const { selector, controls } = ruleOf(css, at);
    return CONTROLS.filter((control) => !controls.includes(control)).map(
      (control) => `"${selector}" names no ${control === 'textarea' ? 'text area' : control}, so the join did not reach it.`,
    );
  });
}

// ---------- A scratch copy of the tree ----------

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];
afterAll(() => {
  for (const folder of FOLDERS) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** What a scratch copy holds of the tree: everything the two files read when they run, with their helpers. */
const COPIED = ['src', 'tests/unit', 'plan.md', 'package.json', 'tsconfig.json', 'vitest.config.ts'] as const;

/**
 * A scratch copy of the tree, in a new folder under `artifacts/`, with the stylesheet of the shared parts written as
 * the file the two files read.
 */
function scratchTree(parts: string): string {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'tree-'));
  FOLDERS.push(folder);
  for (const path of COPIED) cpSync(join(ROOT, path), join(folder, path), { recursive: true });
  mkdirSync(dirname(join(folder, PARTS)), { recursive: true });
  writeFileSync(join(folder, PARTS), parts);
  return folder;
}

type Ran = { status: number | null; stdout: string; stderr: string };

/**
 * Runs node in a folder, with LF line endings on every system.
 *
 * The variables that mark this process as a test worker, such as VITEST_WORKER_ID, are left out, so that the run
 * inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[], cwd: string): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  const child = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

/** The name of a file of a scratch folder, from that folder on, with "/" between folders on every system. */
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

type JsonReport = {
  testResults: {
    name: string;
    status: string;
    message: string;
    assertionResults: { ancestorTitles: string[]; title: string; status: string; failureMessages: string[] }[];
  }[];
};

/** What a run said of one test: its file, its name, whether it passed, and the first line of why it did not. */
interface Said {
  file: string;
  name: string;
  passed: boolean;
  why: string;
}

/** Runs the two files in a scratch copy, and reads what the run said of each of their tests. It stops when a file ran none, so no file passes by not running. */
function testsIn(folder: string): Said[] {
  const report = join(folder, 'vitest-report.json');
  const ran = run([VITEST, 'run', ...FILES, '--reporter=json', `--outputFile.json=${report}`], folder);
  if (!existsSync(report)) throw new Error(`Vitest did not run in the scratch copy:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(report, 'utf8')) as JsonReport;
  const firstLine = (text: string): string => text.split('\n')[0] ?? '';
  const said: Said[] = [];
  for (const file of json.testResults) {
    const name = inside(folder, file.name);
    for (const one of file.assertionResults) {
      // The name of a test, with the groups it is in above it: "a border that … > is one a browser keeps, under every theme".
      const named = [...one.ancestorTitles, one.title].join(' > ');
      said.push({ file: name, name: named, passed: one.status === 'passed', why: firstLine(one.failureMessages[0] ?? '') || one.status });
    }
    // A file that could not be loaded reports no tests. Its own message says why.
    if (!file.assertionResults.length && file.status !== 'passed') said.push({ file: name, name: '(the file could not be run)', passed: false, why: firstLine(file.message) });
  }
  for (const file of FILES) {
    if (!said.some((one) => one.file === file)) throw new Error(`Vitest found no tests in ${file}.`);
  }
  return said;
}

/** How a report names a test that did not pass: its file, its name, and the first line of why. */
const failed = (one: Said): string => `${one.file}: "${one.name}": ${one.why}`;

// ---------- The fault of the issue, put back ----------

/** The fault of the issue in tests/unit/border-declaration.test.ts: the rule of a field named as `main` had it, with no select. */
const NO_SELECT_IN_THE_BORDER: Edit[] = [{ from: 'EDGE.rule,', to: "'.ui-field input, .ui-field textarea'," }];

/** The fault of the issue in tests/unit/focus-ring-colour.test.ts: it reads no select and no text area of a field, in a card or in the form card. */
const NO_SELECT_IN_THE_RING: Edit[] = [
  { from: "{ tag: 'select', name: 'a choice offered in a field' },", to: '' },
  { from: "{ tag: 'textarea', name: 'a message typed in a field' },", to: '' },
];

/**
 * A scratch copy of the tree, with the stylesheet of the shared parts as #77 writes it and the fault of the issue put
 * back into the two files. Each edit lands on one line alone, as `edited` does, so a fault that was not planted is
 * reported and never passed over.
 */
function scratchTreeReadingNoSelect(): string {
  const folder = scratchTree(JOINED.css);
  for (const [file, faults] of [
    [FILES[0], NO_SELECT_IN_THE_BORDER],
    [FILES[1], NO_SELECT_IN_THE_RING],
  ] as const) {
    writeFileSync(join(folder, file), edited(readFileSync(join(ROOT, file), 'utf8').split(/\r?\n/), faults).join('\n'));
  }
  return folder;
}

/** What each test of a border says of the fault: the rule it names is in no stylesheet. */
const NOT_PLANTED = 'Error: Nothing was planted in .ui-field input, .ui-field textarea: no stylesheet has that rule with a border in the line style of the theme.';

/** What each test of a ring says of the fault: rules that draw a ring are read for nothing. Vitest's first line counts them. */
const RULES_READ_FOR_NOTHING = /^AssertionError: expected \[ …\(\d+\) \] to deeply equal/;

/** The four tests that own the fault, and the first line of what each says of it: the two that plant a fault in the rule of a field, and the two that hold every rule that draws a ring to something it is read for. */
const OWNED: [file: string, name: string, says: string | RegExp][] = [
  [
    FILES[0],
    'the same checks on scratch copies of the stylesheets with the line style written twice, as the plan had it before the fix > the reader reports the ten declarations under each theme, as it did before the fix',
    NOT_PLANTED,
  ],
  [
    FILES[0],
    'the same checks on scratch copies of the stylesheets with the line style written twice, as the plan had it before the fix > Chromium draws no border from a card, a chip or a field on a page whose shared parts have the fault, as it did before the fix',
    NOT_PLANTED,
  ],
  [
    FILES[1],
    'the focus ring in a card on the dark band > reads every rule that draws, moves or takes away a ring, in a theme, in the base, in the shared parts and in contact-1, for something in a card or in the form card',
    RULES_READ_FOR_NOTHING,
  ],
  [
    FILES[1],
    'the same check on a scratch copy of a stylesheet that it cannot read > reports a rule that draws a ring for something no thing here stands for, so that it is never read past',
    RULES_READ_FOR_NOTHING,
  ],
];

// ---------- The checks ----------

/** How long a test that runs the two files in a scratch copy may take: that run starts Chromium and sweeps 10,000 colour sets. */
const A_RUN = 120_000;

describe('the join of every control of a field to every rule of a field', () => {
  it('reaches the four rules of a field, so that the scratch copy is the stylesheet of pull request #77 and not the tree as it is', () => {
    const problems = joinProblems();
    // What the join changed, for a report.
    for (const { selector, gained } of JOINED.joined) console.log(`"${selector}" gained ${gained.map((one) => `"${one}"`).join(', ')}.`);
    console.log(`${JOINED.joined.length} rules of a field gained a control.`);
    expect(problems).toEqual([]);
  });
});

describe('the same reading of the join on a scratch copy of the stylesheet with a fault put in', () => {
  it('reports a rule that still leaves the select out, instead of passing over it', () => {
    const root = postcss.parse(JOINED.css);
    const edge = rulesOfAField(root, EDGE)[0]!;
    const before = edge.selectors.length;
    edge.selectors = edge.selectors.filter((one) => !one.trim().endsWith(' select'));
    // The fault was planted: one selector is gone.
    expect(edge.selectors.length).toBe(before - 1);
    expect(joinProblems(root.toString())).toEqual(['".ui-field input, .ui-field textarea" names no select, so the join did not reach it.']);
  });

  it('stops when a rule of a field is not there, so that the two files are never run on a stylesheet the join did not complete', () => {
    const root = postcss.parse(JOINED.css);
    rulesOfAField(root, RED_RING)[0]!.remove();
    expect(() => joinProblems(root.toString())).toThrow(
      'This check cannot read the rule of a field at ".ui-field-error" that gives a control its ring under :focus-visible: the stylesheet has 0 such rules, and this check reads one.'
    );
  });
});

describe('the tests of a border and of a focus ring on the stylesheet of the shared parts as pull request #77 writes it', () => {
  it.runIf(JOINED.joined.length > 0)('pass: every test of tests/unit/border-declaration.test.ts and of tests/unit/focus-ring-colour.test.ts', () => {
    const said = testsIn(scratchTree(JOINED.css));
    console.log(`In the scratch copy, ${said.filter((one) => one.passed).length} of ${said.length} tests pass.`);
    expect(said.filter((one) => !one.passed).map(failed)).toEqual([]);
  }, A_RUN);

  it.runIf(JOINED.joined.length === 0)('NOT RUN: the two files on a joined stylesheet, because the stylesheet of the shared parts already joins every control to every rule', () => {
    console.warn(
      'NOT RUN: tests/unit/border-declaration.test.ts and tests/unit/focus-ring-colour.test.ts on a joined stylesheet, because the stylesheet of the shared parts joins every control to every rule of a field already. The two files read it where they stand.'
    );
  });
});

describe('the same run with the fault of the issue put back into the two files', () => {
  it('fails on the four tests that own a select in no rule they read, each saying what it said before the fix, and on no other', () => {
    const notPassed = testsIn(scratchTreeReadingNoSelect()).filter((one) => !one.passed);
    expect(notPassed.map((one) => `${one.file}: "${one.name}"`)).toEqual(OWNED.map(([file, name]) => `${file}: "${name}"`));
    for (const [file, name, says] of OWNED) {
      const one = notPassed.find((test) => test.file === file && test.name === name);
      if (says instanceof RegExp) expect(one?.why, name).toMatch(says);
      else expect(one?.why, name).toBe(says);
    }
  }, A_RUN);
});
