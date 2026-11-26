// Reproduction for issue #60. Run it from the root of the repository: node artifacts/issue-60/probe.mjs
// It changes nothing in the repository and nothing in the user's home folder. Its scratch files are in the temp
// folder and in this folder, which git ignores.
//
// Exit code 0: neither gap is there, and the checks of the fix hold. Exit code 1: a gap is there, or a check of
// the fix does not hold. Each is printed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const HERE = dirname(fileURLToPath(import.meta.url));
const TEST = 'tests/unit/checkout-bytes.test.ts';
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const CONFIG = join(HERE, 'vitest.probe.config.mjs');
const OLDER = 'never puts the CRLF bytes of an older working tree into a commit';
const scratch = mkdtempSync(join(tmpdir(), 'website-creator-issue-60-'));
const source = readFileSync(join(ROOT, TEST), 'utf8');
let verdict = 0;

function say(...lines) {
  console.log(lines.join('\n'));
}

// Records a check and returns whether it holds.
function check(holds, whenNot, whenYes) {
  say(`   ${holds ? whenYes : whenNot}`);
  if (!holds) verdict = 1;
  return holds;
}

// vitest on one file. The repository's own file runs as vitest.config.ts runs it; a copy (a copyOf: true) runs
// under the probe's config, which has the same settings. With json: the report, else what vitest printed.
function runVitest(file, env, result, json = true, copyOf = false) {
  const args = [VITEST, 'run', file];
  if (copyOf) args.push('--config', CONFIG);
  if (json) args.push('--reporter=json', `--outputFile=${join(HERE, result)}`);
  const run = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: 'utf8' });
  if (run.error) throw run.error;
  return json ? JSON.parse(readFileSync(join(HERE, result), 'utf8')) : `${run.stdout}${run.stderr}`;
}

const testsOf = (report) => report.testResults.flatMap((file) => file.assertionResults);
const failed = (report) => testsOf(report).filter((test) => test.status !== 'passed');
const tally = (report) => `${report.numPassedTests} passed, ${report.numFailedTests} failed of ${report.numTotalTests}`;
const firstLine = (test) => `${test.title}: ${test.failureMessages.join('\n').split('\n')[0]}`;
const where = (test) => /checkout-bytes\.test\.ts:(\d+)|artifacts\/issue-60\/\w+\.test\.ts:(\d+)/.exec(test.failureMessages.join('\n'));
const at = (test) => {
  const found = where(test);
  return found ? ` (line ${found[1] ?? found[2]})` : '';
};

// A copy of the test with each `from` replaced by `to`, run under `env`. Null when a `from` is not there.
function runCopy(name, replacements, env, what, json = true) {
  let text = source;
  for (const [from, to] of replacements) {
    if (!from.test(text)) {
      say(`   Not run: ${TEST} has no ${what}.`);
      return null;
    }
    text = text.replace(from, to);
  }
  const path = join(HERE, `${name}.test.ts`);
  writeFileSync(path, text);
  try {
    return runVitest(path, env, `${name}-result.json`, json, true);
  } finally {
    rmSync(path, { force: true });
  }
}

const scratchFolders = () => readdirSync(tmpdir()).filter((name) => name.startsWith('website-creator-checkout-')).length;
say(`git ${spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout.trim()}; node ${process.version}; ${TEST}`);

// 1. The third test with staged() broken so that it always gives an empty list.
say('\n1. The third test with staged() broken so that it always gives an empty list');
const stagedFunction = /function staged\([^)]*\): string\[\] \{[\s\S]*?\n\}/;
if (!stagedFunction.test(source)) throw new Error(`The probe cannot find the function staged() in ${TEST}`);
const mutant = runCopy('mutant', [[stagedFunction, 'function staged(dir: string): string[] {\n  return [];\n}']], process.env, 'function staged()');
const older = testsOf(mutant).find((test) => test.title === OLDER);
say(`   "${OLDER}": ${older.status}${at(older)}`);
if (older.status === 'failed') say(`      ${firstLine(older)}`);
say(`   ${tally(mutant)}`);
check(older.status === 'failed', 'Gap 1 is THERE: the three checks pass while staged() can never name a file', 'Gap 1 is not there: the broken staged() is reported');

// A user whose global git attributes file (the default place in the home folder) holds "* -text". The home
// folder is a scratch one, which git finds through HOME or through XDG_CONFIG_HOME.
const home = join(scratch, 'home');
mkdirSync(join(home, '.config', 'git'), { recursive: true });
writeFileSync(join(home, '.config', 'git', 'attributes'), '* -text\n');
const byHome = { ...process.env, HOME: home };
const byXdg = { ...process.env, XDG_CONFIG_HOME: join(home, '.config') };

// 2. What git says about "text" for a file in a scratch repository, under an empty global config and no system
// config, as the lab gives git.
say('\n2. What git says in a scratch repository, with a scratch home folder whose attributes file says "* -text", under an empty global config and no system config as the lab gives git');
const probeRepo = join(scratch, 'probe-repo');
mkdirSync(probeRepo);
const noSettings = join(scratch, 'no-settings.gitconfig');
writeFileSync(noSettings, '');
const noAttributes = join(scratch, 'no-attributes');
writeFileSync(noAttributes, '');
const lab = { ...byHome, GIT_CONFIG_GLOBAL: noSettings, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
function checkAttr(attributes, path, env = lab, args = []) {
  const init = spawnSync('git', ['init', '-q', probeRepo], { env, encoding: 'utf8' });
  if (init.status !== 0) throw new Error(init.stderr);
  const attr = spawnSync('git', [...args, 'check-attr', ...attributes, '--', path], { cwd: probeRepo, env, encoding: 'utf8' });
  if (attr.status !== 0) throw new Error(attr.stderr);
  return attr.stdout.trim().split('\n').join('; ');
}
say(`   the file of the user's, without core.attributesFile:      ${checkAttr(['text'], 'index.html')}`);
say(`   the file of the user's, with core.attributesFile=<empty>: ${checkAttr(['text'], 'index.html', lab, ['-c', `core.attributesFile=${noAttributes.replaceAll('\\', '/')}`])}`);
say(`   the file of the machine's, without GIT_ATTR_NOSYSTEM:     ${checkAttr(['diff'], 'a.doc')}`);
say(`   the file of the machine's, with GIT_ATTR_NOSYSTEM=1:      ${checkAttr(['diff'], 'a.doc', { ...lab, GIT_ATTR_NOSYSTEM: '1' })}`);

// 3. The test file itself, with that file where git looks for the user's.
say('\n3. The test file itself, with a global git attributes file that says "* -text"');
const before = scratchFolders();
const baseline = runVitest(TEST, process.env, 'baseline-result.json');
const after = scratchFolders();
say(`   an ordinary run: ${tally(baseline)}`);
check(baseline.numFailedTests === 0, 'The ordinary run fails', 'The ordinary run passes');
const hostile = [];
for (const [name, env] of [
  ['HOME points at the scratch home folder', byHome],
  ['XDG_CONFIG_HOME points at its .config folder', byXdg],
]) {
  const run = runVitest(TEST, env, 'hostile-result.json');
  hostile.push([name, run]);
  say(`   ${name}: ${tally(run)}`);
  for (const test of failed(run)) say(`      ${firstLine(test)}${at(test)}`);
}
writeFileSync(
  join(HERE, 'hostile-run.txt'),
  runVitest(TEST, byHome, 'hostile-run.txt', false),
);
check(hostile.every(([, run]) => run.numFailedTests === 0), "Gap 2 is THERE: the test reads the user's global git attributes file", 'Gap 2 is not there: the test reads no global git attributes file');

// 4. The lab's line removed from a copy of the test. Under that home folder the copy must fail: so the line is
// what keeps the user's attributes out.
say("\n4. A copy of the test with the lab's attributesFile line removed, with HOME at the scratch home folder");
const unguarded = runCopy(
  'unguarded',
  [[/^( +)writeFileSync\(noSettings, .+\);\n/m, "$1writeFileSync(noSettings, '');\n"]],
  byHome,
  "line that writes the lab's global config",
);
if (unguarded) {
  say(`   ${tally(unguarded)}`);
  for (const test of failed(unguarded)) say(`      ${firstLine(test)}${at(test)}`);
  check(unguarded.numFailedTests > 0, "The copy passes: nothing shows that the lab's line keeps the user's attributes out", "The copy fails: the lab's line is what keeps the user's attributes out");
}

// 5. The values of the run, from a copy of the test that writes them to values.txt.
say('\n5. The values the test compares, written by a copy of it');
const valuesFile = join(HERE, 'values.txt');
rmSync(valuesFile, { force: true });
const note = (number, what, place) =>
  `$1writeFileSync(join(process.cwd(), 'artifacts', 'issue-60', 'values.txt'), 'RESULT ${number}. ${what}: ' + JSON.stringify(${place}) + '\\n', { flag: 'a' });\n$1$2`;
const printed = runCopy(
  'printed',
  [
    [/^( +)(expect\(differentFromCommitted\(withRule\)\)\.toEqual\(\[\]\);)/m, note(1, 'a fresh checkout without .gitattributes, git given the * -text attributes file', 'differentFromCommitted(withRule)')],
    [/^( +)(expect\(differentFromCommitted\(without\)\.sort\(\)\)\.toEqual\(WITH_LINE_ENDINGS\);)/m, note(2, 'the same checkout with the setting of the lab', 'differentFromCommitted(without).sort()')],
    [/^( +)(expect\(staged\(older\), 'A line was added to index\.html)/m, note(3, 'staged() after a line was added to index.html and "git add -A"', 'staged(older)')],
    [
      /^( +)(LAB\.env = \{[\s\S]*?\};)/m,
      "$1$2\n$1labGit(LAB.root, ['init', '-q', join(LAB.root, 'attr-probe')]);\n$1writeFileSync(join(process.cwd(), 'artifacts', 'issue-60', 'values.txt'), 'RESULT 4. what git says about \"diff\" for a.doc under the LAB.env of the file: ' + JSON.stringify(labGit(join(LAB.root, 'attr-probe'), ['check-attr', 'diff', '--', 'a.doc'])) + '\\n', { flag: 'a' });",
    ],
  ],
  process.env,
  'the lines of the fix',
);
const results = printed && existsSync(valuesFile) ? readFileSync(valuesFile, 'utf8').trim().split('\n') : [];
for (const line of results) say(`   ${line}`);
const value = (number) => {
  const line = results.find((entry) => entry.includes(`RESULT ${number}. `));
  return line ? line.slice(line.lastIndexOf(': ') + 2) : undefined;
};
check(value(1) === '[]', 'With the * -text file the checkout does not keep the committed bytes', 'With the * -text file: []');
check(value(2) !== '[]' && value(2) !== undefined, "With the lab's own setting the checkout keeps the committed bytes", "With the lab's own setting: the names of the files that differ");
check(value(3) === '["index.html"]', 'staged() does not name index.html and nothing else', 'staged() names index.html and nothing else');
check(
  results.some((line) => line.includes('RESULT 4.') && line.includes('a.doc: diff: unspecified')),
  "Under LAB.env git reads the attributes file of the machine's",
  "Under LAB.env git reads no attributes file of the machine's",
);

// 6. Scratch folders of the test left behind in the temp folder.
say(`\n6. Scratch folders of the test (website-creator-checkout-*) in the temp folder: ${before} before the ordinary run, ${after} after it, ${scratchFolders()} after every run above`);
check(after === before && scratchFolders() === before, 'The test leaves a scratch folder behind', 'The test leaves no scratch folder behind');

rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
say(`\nResult: exit code ${verdict}`);
process.exit(verdict);
