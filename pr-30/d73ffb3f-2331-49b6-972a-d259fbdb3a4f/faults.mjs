// Task 1.4. The proof that the checks can fail. It runs on copies: a fault is planted in a copy, never in the branch.
//
//   node artifacts/1.4/tools/faults.mjs          from the root of the repository
//
// 1. Makes artifacts/1.4/faults/<name>/ for each line of COPIES_TO_MAKE below. Each holds the plan's two files, the
//    plan's test (tests/unit/colour.test.ts), the probe (artifacts/1.4/tests/unit/colour-probe.test.ts, unchanged),
//    vitest.config.ts and tsconfig.json. In "real" the two files are the branch's own. In every other copy, one fault
//    is planted in the copy.
// 2. In each copy, runs "vitest run" and "tsc --noEmit", with the copy as the folder it runs in. That is how the plan's
//    own files are run by tests/unit/plan-tasks-1-2-to-1-5.test.ts, and the only way here: Vitest 5.1.1 cannot resolve
//    a relative import from a test file under artifacts/ while the repository is the root.
// 3. Prints what the plan's test did, what the probe did and what the type check said in each copy, and whether each is
//    what was expected. The expectations are written from what each fault does, before the run. A difference is
//    reported, and the script exits with 1.
//
// The branch's files are only read. Their SHA-256 is printed before and after.
// This folder is ignored by git. Nothing here is committed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fromPlan } from './copy-from-plan.mjs';

const ROOT = process.cwd();
const HERE = join(ROOT, 'artifacts', '1.4');
const COPIES = join(HERE, 'faults');
const LOGS = join(COPIES, 'logs');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

const ROLES = 'src/site/tokens/roles.ts';
const COLOUR = 'src/site/tokens/colour.ts';
const PLAN_TEST = 'tests/unit/colour.test.ts';
const PROBE = 'tests/unit/colour-probe.test.ts';
const PROBE_SOURCE = 'artifacts/1.4/tests/unit/colour-probe.test.ts';

// The names of the tests, as this script writes them: the blocks, " > ", the test.
const MATHS = 'colour maths > ';
const SET = 'colour roles > ';
const HOLD = 'what the two files hold > ';
const REFUSE = 'verifyColourSet refuses a colour set that has a failing pair > ';
const P = {
  exports: `${HOLD}export every name of the Produces line of Task 1.4: 13 to call or read, and 4 types`,
  roles: `${HOLD}name the 23 roles of vision.md line 112, in the same order`,
  pairs: `${HOLD}hold 29 pairs: 24 at 4.5:1 and 5 at 3:1, each between two roles, none twice`,
  text: `${REFUSE}text under 4.5:1: muted #777777, the 4.48:1 example of the WCAG working group`,
  border: `${REFUSE}a field border under 3:1: the kit's own #7c9690 on the tint band, 2.80:1`,
  numbers: `${REFUSE}gives the plan's own four numbers for its darker border #76908a: 3.28, 3.43, 3.03 and 3.43`,
  minima: `${REFUSE}does not swap the two minima: text between 3:1 and 4.5:1 fails, a border above 3:1 passes`,
  one: `${REFUSE}one pair only: white text on the highlight. It is refused, and it is the only pair refused`,
  grey: `${REFUSE}the plan's own bad set, where every role is #808080: every pair, at 1.00:1`,
  closed: `${REFUSE}fails closed: a role that is missing, empty or unreadable is refused, never passed`,
  errorTint: `${REFUSE}refuses error text on the tint band only under 3:1. That is the plan's rule, and it is looser than 4.5:1 for text`,
};
const T = {
  hex: `${MATHS}reads and writes hex`,
  wcag: `${MATHS}computes WCAG contrast to two decimal places`,
  lch: `${MATHS}round-trips a colour through OKLCH within one step`,
  range: `${MATHS}never leaves the sRGB colour range`,
  mix: `${MATHS}mixes two colours`,
  refuses: `${SET}checks every required pair and reports the ratio`,
  accepts: `${SET}accepts a set with room to spare`,
};

/** The one place where the plan's own test sees a refusal: the set where every pair is 1.00:1. */
const PLAN_TEST_SEES_A_REFUSAL = [T.refuses];

// What is expected of each copy: the tests that fail, and the errors the type check reports (each as part of its line).
const COPIES_TO_MAKE = [
  {
    name: 'real',
    says: "The branch's own two files, with no fault. Everything passes.",
    faults: [],
    expect: { plan: [], probe: [], types: [] },
  },
  {
    name: 'pass-always',
    says: 'The verdict is forced to pass, whatever the ratio. The check no longer refuses anything.',
    faults: [{ file: ROLES, find: 'pass: ratio >= rule.min', replace: 'pass: true' }],
    expect: {
      plan: PLAN_TEST_SEES_A_REFUSAL,
      probe: [P.text, P.border, P.minima, P.one, P.grey, P.closed, P.errorTint],
      types: [],
    },
  },
  {
    name: 'border-min-2.5',
    says: "The field border's minimum is lowered from 3:1 to 2.5:1. The kit's border, at 2.80:1 on the tint band, passes.",
    faults: [{ file: ROLES, find: "...on('input-border', [...LIGHT, 'field'], 3),", replace: "...on('input-border', [...LIGHT, 'field'], 2.5)," }],
    expect: { plan: [], probe: [P.pairs, P.border], types: [] },
  },
  {
    name: 'border-drops-tint',
    says: "The field border is no longer tried on the tint band. The kit's border, at 2.80:1 there, passes.",
    faults: [{ file: ROLES, find: "...on('input-border', [...LIGHT, 'field'], 3),", replace: "...on('input-border', ['bg', 'surface', 'field'], 3)," }],
    expect: { plan: [], probe: [P.pairs, P.border, P.numbers, P.minima], types: [] },
  },
  {
    name: 'text-min-3',
    says: 'Muted text is held to 3:1 instead of 4.5:1. #777777, at 4.48:1 on white, passes.',
    faults: [{ file: ROLES, find: "...on('muted', LIGHT, 4.5),", replace: "...on('muted', LIGHT, 3)," }],
    expect: { plan: [], probe: [P.pairs, P.text, P.minima], types: [] },
  },
  {
    name: 'contrast-raw-numbers',
    says: 'Luminance is worked out on the raw 0 to 255 numbers, without the curve. That is a wrong formula.',
    faults: [{
      file: COLOUR,
      find: 'return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);',
      replace: 'return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;',
    }],
    expect: { plan: [T.wcag, T.accepts], probe: [P.exports, P.text, P.border, P.numbers, P.minima, P.one, P.closed, P.errorTint], types: [] },
  },
  {
    name: 'type-oklch-not-exported',
    says: 'The type OKLCH is no longer exported. Nothing changes when the files run, so only the type check can see it.',
    faults: [{ file: COLOUR, find: 'export interface OKLCH {', replace: 'interface OKLCH {' }],
    expect: { plan: [], probe: [], types: ["has no exported member named 'OKLCH'"] },
  },
];

const sha256 = (body) => createHash('sha256').update(body).digest('hex');

// What the branch holds, and where each is read from: its place in a copy, and its path on disk. It is read once here,
// and written only into the copies.
const BRANCH_FILES = [COLOUR, ROLES, PLAN_TEST, 'vitest.config.ts', 'tsconfig.json'];
const SOURCES = Object.fromEntries([...BRANCH_FILES, PROBE].map((file) => [file, join(ROOT, file)]));
SOURCES[PROBE] = join(ROOT, PROBE_SOURCE);
const readBranch = () => Object.fromEntries(Object.entries(SOURCES).map(([file, path]) => [file, readFileSync(path, 'utf8')]));
const branch = readBranch();
const before = Object.fromEntries(Object.entries(branch).map(([file, body]) => [file, sha256(body)]));

/** "colour roles > checks every required pair and reports the ratio": Vitest's report keeps the blocks and the test apart. */
const fullName = (one) => [...one.ancestorTitles, one.title].join(' > ');

/** Puts a fault into a copy of a file. The text to replace must be there once, or the fault is not planted. */
function plant(body, fault) {
  const times = body.split(fault.find).length - 1;
  if (times !== 1) throw new Error(`The text to replace is in ${fault.file} ${times} times, not once. No copy was made.`);
  const planted = body.replace(fault.find, () => fault.replace);
  const line = planted.slice(0, planted.indexOf(fault.replace)).split('\n').length;
  return { planted, line };
}

/** Makes one copy and returns its folder and where each fault was planted. */
function makeCopy(copy) {
  const dir = join(COPIES, copy.name);
  rmSync(dir, { recursive: true, force: true });
  const files = { ...branch };
  const planted = copy.faults.map((fault) => {
    const { planted: body, line } = plant(files[fault.file], fault);
    files[fault.file] = body;
    return `${fault.file}, line ${line}`;
  });
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
  return { dir, planted };
}

/** Runs node in a copy, with LF line endings on every system and without the marks of the test worker this runs in. */
function runIn(args, dir) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  env.TASK14_REPO = ROOT;
  const child = spawnSync(process.execPath, args, { cwd: dir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  return `${child.stdout}\n${child.stderr}`.replaceAll('\r\n', '\n');
}

/** Runs the tests of a copy and reads what Vitest reported, per file. */
function test(dir) {
  const report = 'vitest-report.json';
  const out = runIn([VITEST, 'run', '--reporter=verbose', '--reporter=json', `--outputFile.json=${report}`], dir);
  const json = JSON.parse(readFileSync(join(dir, report), 'utf8'));
  const files = Object.fromEntries(
    json.testResults.map((result) => [
      result.name.replaceAll('\\', '/').split('/').slice(-3).join('/'),
      {
        total: result.assertionResults.length,
        failed: result.assertionResults.filter((one) => one.status !== 'passed').map(fullName),
        // A file that could not be loaded reports no tests. Its own message says why.
        loadError: result.assertionResults.length === 0 && result.status !== 'passed' ? (result.message ?? '').split('\n')[0] : '',
      },
    ]),
  );
  return { files, out };
}

/** "npm run typecheck" in a copy: each line TypeScript reports. */
function typeErrors(dir) {
  const out = runIn([TSC, '--noEmit'], dir);
  const errors = out.split('\n').map((line) => /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line)).filter((found) => found);
  if (errors.length > 0) return errors.map((found) => `${found[1]} (${found[2]}): ${found[3]}`);
  return /error TS\d+/.test(out) ? [`tsc reported an error in a line this script cannot read:\n${out.trim()}`] : [];
}

/** "7 of 7 pass" or "6 of 7 pass. Failed: ..." */
const said = (ran) => (ran.failed.length === 0 && !ran.loadError
  ? `${ran.total} of ${ran.total} pass`
  : `${ran.total - ran.failed.length} of ${ran.total} pass.${ran.loadError ? ` The file could not be run: ${ran.loadError}` : ''}`
    + `${ran.failed.length ? ` Failed:\n      ${ran.failed.join('\n      ')}` : ''}`);

const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// The branch's files are those of the plan, or this proves nothing about the plan.
for (const file of [COLOUR, ROLES, PLAN_TEST]) {
  if (branch[file] !== fromPlan(file)) throw new Error(`${file} on the branch is not what plan.md gives. Nothing was run.`);
}

console.log('SHA-256 of the files that are read, before:');
for (const file of Object.keys(branch)) console.log(`  ${before[file]}  ${relative(ROOT, SOURCES[file]).split(sep).join('/')}`);

let allAsExpected = true;
const logs = {};
for (const copy of COPIES_TO_MAKE) {
  const { dir, planted } = makeCopy(copy);
  const { files, out } = test(dir);
  const types = typeErrors(dir);
  mkdirSync(LOGS, { recursive: true });
  logs[copy.name] = out;
  writeFileSync(join(LOGS, `${copy.name}.log`), out);
  const plan = files[PLAN_TEST] ?? { total: 0, failed: [], loadError: 'Vitest did not report this file.' };
  const probe = files[PROBE] ?? { total: 0, failed: [], loadError: 'Vitest did not report this file.' };
  const asExpected = {
    plan: same(plan.failed, copy.expect.plan) && plan.total === 7,
    probe: same(probe.failed, copy.expect.probe) && probe.total === 11,
    // As many errors as expected, and each expected one is in an error.
    types: types.length === copy.expect.types.length && copy.expect.types.every((part) => types.some((line) => line.includes(part))),
  };
  allAsExpected = allAsExpected && Object.values(asExpected).every(Boolean);
  console.log(`\n${copy.name}: ${copy.says}`);
  console.log(planted.length ? `  Planted in the copy, at ${planted.join(' and at ')}.` : '  Nothing is planted.');
  console.log(`  The plan's test: ${said(plan)}`);
  console.log(`  The probe:       ${said(probe)}`);
  console.log(`  The type check:  ${types.length} error${types.length === 1 ? '' : 's'}.${types.length ? `\n      ${types.join('\n      ')}` : ''}`);
  console.log(`  ${Object.values(asExpected).every(Boolean) ? 'All three are as expected.' : 'NOT AS EXPECTED. See COPIES_TO_MAKE in this script.'}`);
}

// The branch's files, read again: nothing of this run may have changed them.
const after = readBranch();
const untouched = Object.keys(branch).every((file) => before[file] === sha256(after[file]));
console.log(`\nSHA-256 of the files on the branch, after: ${untouched ? `the same, all ${Object.keys(branch).length}` : 'CHANGED'}`);
console.log(allAsExpected ? 'Every copy did what was expected of it.' : 'At least one copy did not do what was expected of it.');

// What the probe printed against the branch's own files, for the report. A line with a tag, then the lines under it.
const TAGS = /^(EXPORTS|ROLES|PAIRS|GOOD|REFUSED|MINIMA|CLOSED|OBSERVATION) /;
const quoted = [];
let keep = false;
for (const line of (logs.real ?? '').split('\n')) {
  if (TAGS.test(line)) {
    quoted.push(line);
    keep = true;
  } else if (keep && line.startsWith('  ')) {
    quoted.push(line);
  } else if (line.trim() !== '') {
    keep = false;
  }
}
console.log('\nWhat the probe printed against the branch\'s own files:\n');
console.log(quoted.join('\n'));

process.exit(allAsExpected && untouched ? 0 : 1);
