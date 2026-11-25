// Probe for issue #15. Not committed: git ignores artifacts/.
//
// Changes one place in validate.ts at a time to report another issue code, then runs the given test
// files against each changed copy. The validator still runs and still reports something there, only
// with the wrong code. A copy the tests still pass on is a place no test guards: if that place broke
// in the same way for real, nothing would say so.
//
// The 16 places issue #15 names are found by a piece of the message each reports, not by line number:
// lines move when main moves. Any other place that reports an issue is changed too, and reported apart.
//
// With FULL_CHECK=1 the root must be a whole project (kit, configs and sweep included), and the whole
// of `npm run check` also runs in the control copy and in every changed copy, the way a person runs it.
//
// With IN_PLACE=1 (which needs FULL_CHECK=1) no copy is made. The root itself must then be a whole
// checkout with its own packages. Each place is changed in the root, and the original bytes are put
// back and checked before the next one.
//
// ONLY=47,90 limits the changed copies to those lines of validate.ts. The control always runs.
//
// Usage: node mutate.mjs <root that holds src, tests, package.json and vitest.config.ts> <folder for the logs and copies> <test file>...
// The folder goes under artifacts/, outside the root.
// Exit code 0: every place the issue names is guarded. 1: at least one is not. 2: the probe cannot judge.

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

const [rootArg, outArg, ...testFiles] = process.argv.slice(2);
const FULL_CHECK = process.env.FULL_CHECK === '1';
const IN_PLACE = process.env.IN_PLACE === '1';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const shown = (path) => path.split(sep).join('/');
const plain = (text) => text.replace(/\u001b\[[0-9;]*m/g, '');
const die = (why) => {
  console.error(`The probe cannot judge: ${why}`);
  process.exit(2);
};

if (!rootArg || !outArg || testFiles.length === 0) {
  console.error('Usage: node mutate.mjs <root that holds src, tests, package.json and vitest.config.ts> <folder for the logs and copies> <test file>...');
  process.exit(2);
}
if (IN_PLACE && !FULL_CHECK) die('IN_PLACE=1 needs FULL_CHECK=1.');
const root = resolve(rootArg);
const out = resolve(outArg);
if (!out.split(sep).includes('artifacts')) die('the folder for the logs and copies must be under artifacts/, which git ignores.');
const contains = (a, b) => shown(b) === shown(a) || shown(b).startsWith(`${shown(a)}/`);
if (contains(root, out) || contains(out, root)) die('the root and the folder for the logs and copies must not contain each other.');

// Outside IN_PLACE, the copies sit in a folder git ignores, inside the repository, so they find the
// installed packages the way Node does: by walking up.
function upwards(start, tail) {
  for (let dir = start; ; dir = dirname(dir)) {
    const at = join(dir, tail);
    if (existsSync(at)) return at;
    if (dirname(dir) === dir) return null;
  }
}
const vitest = upwards(root, join('node_modules', 'vitest', 'vitest.mjs'));
if (!vitest) die(`no installed vitest was found above ${shown(root)}.`);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const CODES = ['REQUIRED', 'TOO_LONG', 'TOO_MANY', 'TOO_FEW', 'BAD_FORMAT', 'EXAMPLE_FACT'];
// The 16 places issue #15 names, in the order they come in validate.ts. Each is found by a piece of the message it
// reports. Five say "is needed." and are told apart by their order. The third column is the line each had in pull
// request #13, for reference only.
const NAMED = [
  ['is needed.', 41],
  ['is needed.', 45],
  ['needs a description', 47],
  ['is needed.', 54],
  ['needs words on it', 59],
  ['at most 24 characters', 60],
  ['can point to a section', 62],
  ['is needed.', 69],
  ['is a number, or', 79],
  ['is an icon.', 84],
  ['is needed.', 90],
  ['is text.', 94],
  ['is at most ${rule.max} characters', 98],
  ['still shows the hint', 100],
  ['Add at least', 112],
  ['are at most ${rule.max}', 113],
];
// Which of the 16, counted from 1, the issue says have no known-bad test.
const UNGUARDED = [1, 2, 4, 5, 6, 7, 8, 9, 10, 12, 16];

const file = join('src', 'site', 'spec', 'validate.ts');
const text = readFileSync(join(root, file), 'utf8');
const lines = text.split('\n');
const pattern = /out\.push\(issue\(sectionId, \w+, '(REQUIRED|TOO_LONG|TOO_MANY|TOO_FEW|BAD_FORMAT|EXAMPLE_FACT)'/g;
// `at` is the first character of the code, inside its quotes. `n` is the place the issue gives it, or null.
let next = 0;
const places = [...text.matchAll(pattern)].map((m) => {
  const line = text.slice(0, m.index).split('\n').length;
  const named = next < NAMED.length && lines[line - 1].includes(NAMED[next][0]) ? NAMED[next++] : null;
  return {
    n: named ? next : null,
    issueLine: named ? named[1] : null,
    code: m[1],
    at: m.index + m[0].length - m[1].length - 1,
    line,
  };
});
if (next !== NAMED.length) {
  die(`validate.ts is not the file issue #15 describes. Only ${next} of its ${NAMED.length} places were found. It reports an issue at ${JSON.stringify(places.map((place) => `${place.line} ${place.code}`))}.`);
}
const namedPlaces = places.filter((place) => place.n !== null);
const otherPlaces = places.filter((place) => place.n === null);
const moved = namedPlaces.filter((place) => place.line !== place.issueLine);

// In IN_PLACE mode the root's validate.ts is changed. Whatever ends the probe, even an error, puts the original back.
const restore = () => {
  if (existsSync(join(root, file)) && readFileSync(join(root, file), 'utf8') !== text) writeFileSync(join(root, file), text, 'utf8');
};
if (IN_PLACE) process.on('exit', restore);

// A copy holds only what a unit test needs. For the whole of `npm run check` it holds the whole tree,
// less what a run leaves behind. In IN_PLACE mode the root is used as it is.
function copy(name) {
  if (IN_PLACE) return root;
  const dir = join(out, name);
  if (!FULL_CHECK) {
    for (const part of ['src', 'tests', 'package.json', 'vitest.config.ts']) cpSync(join(root, part), join(dir, part), { recursive: true });
    return dir;
  }
  const leftBehind = new Set(['node_modules', '.wrangler', 'dist', 'artifacts', 'test-results', 'playwright-report']);
  cpSync(root, dir, { recursive: true, filter: (src) => !leftBehind.has(basename(src)) });
  return dir;
}

const ENV = { ...process.env, CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0' };

function run(dir, name) {
  const json = join(out, `${name}.json`);
  const result = spawnSync(
    process.execPath,
    [vitest, 'run', ...testFiles, '--reporter=default', '--reporter=json', `--outputFile.json=${json}`],
    { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: ENV },
  );
  const output = plain(`${result.stdout ?? ''}${result.stderr ?? ''}`);
  writeFileSync(join(out, `${name}.log`), output, 'utf8');
  let report = null;
  try {
    report = JSON.parse(readFileSync(json, 'utf8'));
  } catch {
    report = null;
  }
  if (result.error || result.status === null || !report) die(`the "${name}" copy gave no test report:\n${output.slice(-1500)}`);
  const files = report.testResults ?? [];
  const failedTests = files.flatMap((f) => (f.assertionResults ?? []).filter((a) => a.status === 'failed').map((a) => a.fullName));
  // A file that did not load has no failed test of its own.
  const unloaded = files.filter((f) => f.status === 'failed' && !(f.assertionResults ?? []).some((a) => a.status === 'failed'));
  const line = output.match(/Test Files\s+([^\n]*)/);
  const summary = line ? line[1].trim() : `${files.filter((f) => f.status === 'failed').length} file(s) failed`;
  return { exit: result.status, total: report.numTotalTests, failed: failedTests.length, failedTests, unloaded, summary };
}

// The whole of `npm run check`, the way a person runs it, in a copy that holds the whole tree.
function npmRunCheck(dir, name) {
  const result = spawnSync(npm, ['run', 'check'], { cwd: dir, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: ENV });
  const output = plain(`${result.stdout ?? ''}${result.stderr ?? ''}`);
  writeFileSync(join(out, `${name}.check.log`), output, 'utf8');
  if (result.error || result.status === null) die(`the "${name}" copy gave no result for \`npm run check\`:\n${output.slice(-1500)}`);
  // The steps that ran, in order, from the line npm prints for each one: "> website-creator@0.0.0 typecheck".
  // The command line under it, "> tsc --noEmit", has no "@" and is not a step.
  const steps = [...output.matchAll(/^> (\S+@\S+) (\S+)\s*$/gm)].map((m) => m[2]);
  const tests = output.match(/Tests\s+([^\n]*)/);
  const sweep = output.match(/^\s+(\d+ passed \([^)]*\))/m);
  const summary = `exit ${result.status}; ran ${steps.join(', ')}; unit tests ${tests ? tests[1].trim() : 'not reached'}; sweep ${sweep ? sweep[1] : 'not reached'}`;
  return { exit: result.status, steps, summary };
}

if (!IN_PLACE) {
  rmSync(out, { recursive: true, force: true });
} else if (existsSync(out)) {
  die(`${shown(out)} already exists. Give a new folder, so no log of an earlier run is lost.`);
}
mkdirSync(out, { recursive: true });

// Nothing below is worth reading unless the unchanged copy passes.
const controlDir = copy('control');
const control = run(controlDir, 'control');
const controlCheck = FULL_CHECK ? npmRunCheck(controlDir, 'control') : null;
console.log(`validate.ts has ${places.length} places that report an issue: the ${namedPlaces.length} the issue names${otherPlaces.length ? `, and ${otherPlaces.length} more it does not (line ${otherPlaces.map((place) => place.line).join(', ')})` : ''}.`);
console.log(
  moved.length
    ? `Not on the lines the issue names: ${moved.map((place) => `place ${place.n} (issue line ${place.issueLine}) is on line ${place.line}`).join('; ')}.`
    : 'They are on the lines the issue names.',
);
console.log(`Tests: ${testFiles.join(', ')}`);
console.log(`control (no change): vitest exit ${control.exit}, ${control.summary}, ${control.total} tests.`);
if (control.exit !== 0 || control.failed !== 0 || control.total === 0 || control.unloaded.length > 0) {
  die('the unchanged copy did not pass, so no changed copy can be judged.');
}
if (controlCheck) {
  console.log(`control (no change): npm run check ${controlCheck.summary}`);
  if (controlCheck.exit !== 0) die('the unchanged copy did not pass `npm run check`, so no changed copy can be judged by it.');
}

const label = (place) => (place.n === null ? `line ${String(place.line).padStart(3)} (not named)` : `place ${String(place.n).padStart(2)}, line ${String(place.line).padStart(3)}`);
const chosen = places.filter((place) => !ONLY || ONLY.includes(place.line));
const rows = chosen.map((place, i) => {
  const other = CODES[(CODES.indexOf(place.code) + 1) % CODES.length];
  const dir = copy(`line-${place.line}`);
  const mutant = text.slice(0, place.at) + other + text.slice(place.at + place.code.length);
  writeFileSync(join(dir, file), mutant, 'utf8');
  // A copy that does not parse proves nothing: its file must be the original with only the code swapped.
  const written = readFileSync(join(dir, file), 'utf8');
  if (written !== mutant || written.split('\n').length !== text.split('\n').length) {
    die(`the copy of line ${place.line} is not a clean swap.`);
  }
  const result = run(dir, `line-${place.line}`);
  const check = FULL_CHECK ? npmRunCheck(dir, `line-${place.line}`) : null;
  // In IN_PLACE mode the root must be itself again before anything is judged.
  if (IN_PLACE) {
    restore();
    if (readFileSync(join(root, file), 'utf8') !== text) die(`the original validate.ts was not put back after line ${place.line}.`);
  }
  // "No tests" or a file that did not load means the copy broke. That is a broken probe, not a guarded place.
  if (result.total === 0 || result.unloaded.length > 0) die(`the copy of line ${place.line} did not load:\n${result.summary}`);
  const verdict = result.exit === 0 && result.failed === 0 ? 'survives' : 'killed';
  const row = { ...place, other, verdict, ...result, check };
  console.log(
    `${String(i + 1).padStart(2)} of ${chosen.length}: ${label(place)} ${place.code} -> ${other}: `
      + `${verdict === 'survives' ? 'NO TEST GOES RED' : 'a test goes red'} (vitest exit ${result.exit}, ${result.summary})`
      + (check ? `; npm run check ${check.exit === 0 ? 'STAYS GREEN' : 'GOES RED'} (${check.summary})` : ''),
  );
  for (const name of result.failedTests) console.log(`${''.padEnd(14)}red: ${name}`);
  return row;
});

// Only the places the issue names decide the verdict and the exit code.
const issueRows = rows.filter((row) => row.n !== null);
const otherRows = rows.filter((row) => row.n === null);
const survivors = issueRows.filter((row) => row.verdict === 'survives');
const green = FULL_CHECK ? issueRows.filter((row) => row.check.exit === 0) : [];
const scope = ONLY ? `of the ${issueRows.length} places run` : `of ${issueRows.length} places`;
const byLine = (list) => list.map((row) => row.line).join(', ') || 'none';

console.log('');
console.log(`The places issue #15 names (${issueRows.length}):`);
console.log(`  The tests go red on ${issueRows.length - survivors.length} ${scope}.`);
console.log(`  The tests stay green on ${survivors.length} ${scope}: lines ${byLine(survivors)}.`);
if (FULL_CHECK) {
  console.log(`  \`npm run check\` goes red on ${issueRows.length - green.length} ${scope}.`);
  console.log(`  \`npm run check\` stays green on ${green.length} ${scope}: lines ${byLine(green)}.`);
}
if (otherRows.length) {
  const otherGreen = otherRows.filter((row) => row.verdict === 'survives');
  console.log(`Places the issue does not name (${otherRows.length}), changed the same way: ${otherRows.length - otherGreen.length} go red, ${otherGreen.length} stay green${otherGreen.length ? ` (line ${otherGreen.map((row) => row.line).join(', ')})` : ''}.`);
}
// A full run, with no place left out, is compared with the list the issue names.
if (!ONLY) {
  const survivorPlaces = survivors.map((row) => row.n);
  const nowGuarded = UNGUARDED.filter((n) => !survivorPlaces.includes(n));
  const notNamed = survivorPlaces.filter((n) => !UNGUARDED.includes(n));
  const name = (n) => `place ${n} (issue line ${NAMED[n - 1][1]})`;
  if (survivorPlaces.join() === UNGUARDED.join()) {
    console.log('That is the list issue #15 names.');
  } else {
    if (nowGuarded.length) console.log(`Guarded here, although the issue names them: ${nowGuarded.map(name).join('; ')}.`);
    if (notNamed.length) console.log(`Still green, although the issue does not name them: ${notNamed.map(name).join('; ')}.`);
  }
}

// A cell of a Markdown table cannot hold a "|", and vitest's summary has one: "1 failed | 1 passed (2)".
const cell = (text) => text.replace(/\s*\|\s*/g, ', ');

const md = [
  '# Every place that reports an issue, changed one at a time',
  '',
  `validate.ts has ${places.length} places that report an issue: the ${namedPlaces.length} issue #15 names${otherPlaces.length ? ` and ${otherPlaces.length} more it does not (line ${otherPlaces.map((place) => place.line).join(', ')})` : ''}. Each copy changes one of them to report another code, so the validator still runs and still reports something, only with the wrong code.${ONLY ? ` This run changed the ${chosen.length} places asked for.` : ''}`,
  moved.length ? `The place numbers are those of issue #15. ${moved.length === 1 ? 'One is' : 'Some are'} not on the line the issue names: ${moved.map((place) => `place ${place.n} is on line ${place.line}, not ${place.issueLine}`).join('; ')}.` : 'They are on the lines the issue names.',
  '',
  `Tests run against each copy: ${testFiles.map((t) => `\`${t}\``).join(', ')}.`,
  '',
  `- The tests go red on **${issueRows.length - survivors.length} of ${issueRows.length}** places the issue names.`,
  `- The tests stay green on **${survivors.length} of ${issueRows.length}**: ${byLine(survivors)}.`,
  ...(FULL_CHECK
    ? [
        `- The whole of \`npm run check\` goes red on **${issueRows.length - green.length} of ${issueRows.length}**.`,
        `- The whole of \`npm run check\` stays green on **${green.length} of ${issueRows.length}**: ${byLine(green)}.`,
      ]
    : []),
  '',
  `| Place | Line in the issue | Line here | Reports | Changed to | The tests | Vitest |${FULL_CHECK ? ' `npm run check` |' : ''}`,
  `|---|---|---|---|---|---|---|${FULL_CHECK ? '---|' : ''}`,
  ...rows.map(
    (row) =>
      `| ${row.n ?? 'not named'} | ${row.issueLine ?? '—'} | ${row.line} | \`${row.code}\` | \`${row.other}\` | ${row.verdict === 'survives' ? '**stay green**' : 'go red'} | ${cell(row.summary)} |${
        FULL_CHECK ? ` ${row.check.exit === 0 ? `**stays green** (exit ${row.check.exit})` : `**goes red** (exit ${row.check.exit}, after ${row.check.steps.join(', ')})`} |` : ''
      }`,
  ),
  '',
  '## The tests that go red, per changed copy',
  '',
  ...rows.filter((row) => row.failedTests.length > 0).flatMap((row) => [`- ${row.n === null ? `Line ${row.line} (not named)` : `Place ${row.n}, line ${row.line}`} (\`${row.code}\` -> \`${row.other}\`):`, ...row.failedTests.map((name) => `  - ${name}`)]),
  '',
].join('\n');
writeFileSync(join(out, 'mutations.md'), md, 'utf8');
console.log(`Written to ${shown(join(out, 'mutations.md'))}`);

// The exit code goes into a file as well, so that it is on record even if the console output is cut off.
const exitCode = survivors.length === 0 && green.length === 0 ? 0 : 1;
writeFileSync(join(out, 'exit-code.txt'), `${exitCode}\n`, 'utf8');
process.exit(exitCode);
