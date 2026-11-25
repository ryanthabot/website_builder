// Probe for Task 1.3. Not committed.
// Changes one place in validate.ts at a time to report another issue code, then runs the plan's
// test against each changed copy. A copy the plan's test still passes on is a place it does not guard.
// Usage: node mutate.mjs <root that holds src and tests> <folder for the copies> <plan line of validate.ts line 1> <the repository's tsconfig.json>
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const [rootArg, outArg, planStart, tsconfigArg] = process.argv.slice(2);
const root = resolve(rootArg).replace(/\\/g, '/');
const out = resolve(outArg).replace(/\\/g, '/');
const tsconfig = resolve(tsconfigArg).replace(/\\/g, '/');
const here = dirname(fileURLToPath(import.meta.url));
const CODES = ['REQUIRED', 'TOO_LONG', 'TOO_MANY', 'TOO_FEW', 'BAD_FORMAT', 'EXAMPLE_FACT'];
const file = join(root, 'src/site/spec/validate.ts');
const text = readFileSync(file, 'utf8');
const pattern = /out\.push\(issue\(sectionId, \w+, '(REQUIRED|TOO_LONG|TOO_MANY|TOO_FEW|BAD_FORMAT|EXAMPLE_FACT)'/g;
// The index is that of the opening quote, so the code can be swapped for another of the same list.
const places = [...text.matchAll(pattern)].map((m) => ({ code: m[1], index: m.index + m[0].length - m[1].length - 1, line: text.slice(0, m.index).split('\n').length }));
if (places.length === 0) throw new Error('No place that reports an issue was found.');
rmSync(out, { recursive: true, force: true });

const copy = (name) => {
  const dir = join(out, name);
  for (const part of ['src', 'tests', 'package.json', 'vitest.config.ts']) cpSync(join(root, part), join(dir, part), { recursive: true });
  // The repository's own compiler options, by absolute path, wherever this copy sits.
  writeFileSync(join(dir, 'tsconfig.json'), `${JSON.stringify({ extends: tsconfig, include: ['src', 'tests'] }, null, 2)}\n`, 'utf8');
  return dir;
};
const planTests = (dir) => {
  const result = spawnSync('npx.cmd', ['vitest', 'run', 'tests/unit/content.test.ts'], { cwd: dir, encoding: 'utf8', shell: true, env: { ...process.env, CI: 'true', NO_COLOR: '1' } });
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  const tests = log.match(/Tests\s+(.*)/);
  return { exit: result.status, tests: tests ? tests[1].trim() : 'no summary', log };
};
const knownBad = (dir, name) => {
  const result = spawnSync('node', [join(here, 'run-probes.mjs'), dir, join(out, `${name}-probe`), 'known-bad'], { encoding: 'utf8', env: { ...process.env, CI: 'true', NO_COLOR: '1' } });
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  const tests = log.match(/Tests\s+(.*)/);
  return { exit: result.status, tests: tests ? tests[1].trim() : 'no summary', log };
};

const control = copy('control');
const controlPlan = planTests(control);
const controlKnown = knownBad(control, 'control');
console.log(`control (no change): plan's test: ${controlPlan.tests}; known-bad probe: ${controlKnown.tests}`);
// Nothing below is worth reading unless the unchanged copy passes both.
if (controlPlan.exit !== 0 || !/9 passed/.test(controlPlan.tests) || controlKnown.exit !== 0) {
  throw new Error(`The unchanged copy did not pass, so no changed copy can be judged.\n${controlPlan.log.slice(-1500)}\n${controlKnown.log.slice(-1500)}`);
}

const rows = [];
places.forEach((place, i) => {
  const other = CODES[(CODES.indexOf(place.code) + 1) % CODES.length];
  const dir = copy(`mutant-${i + 1}`);
  // place.index is the first character of the code, inside its quotes.
  writeFileSync(join(dir, 'src/site/spec/validate.ts'), text.slice(0, place.index) + other + text.slice(place.index + place.code.length), 'utf8');
  // A copy that does not parse proves nothing, so its file must differ from the original by exactly the code.
  const written = readFileSync(join(dir, 'src/site/spec/validate.ts'), 'utf8');
  const changed = written.length === text.length + other.length - place.code.length && written.split('\n').length === text.split('\n').length && written.includes(`'${other}'`);
  if (!changed) throw new Error(`Copy ${i + 1} is not a clean swap.`);
  const plan = planTests(dir);
  const bad = knownBad(dir, `mutant-${i + 1}`);
  // "No tests" means the copy did not load. That is a broken probe, not a guarded place.
  if (/no tests/.test(plan.tests) || /no tests/.test(bad.tests)) throw new Error(`Copy ${i + 1} (line ${place.line}) did not load:\n${plan.log.slice(-1200)}`);
  rows.push({ n: i + 1, ...place, other, plan: plan.exit === 0 ? 'still passes' : 'fails', planTests: plan.tests, bad: bad.exit === 0 ? 'still passes' : 'fails', badTests: bad.tests });
  console.log(`${i + 1} of ${places.length}: line ${place.line} ${place.code} -> ${other}: plan's test ${rows.at(-1).plan} (${plan.tests}); known-bad probe ${rows.at(-1).bad} (${bad.tests})`);
});

const guarded = (key) => rows.filter((r) => r[key] === 'fails').length;
const md = [
  '# Every place that reports an issue, changed one at a time',
  '',
  `validate.ts has ${places.length} places that report an issue. Each copy changes one of them to report another code, so the validator still compiles and still reports something, only the wrong code.`,
  '',
  `- The plan's test (9 tests) fails on ${guarded('plan')} of ${places.length} changed copies, and still passes on ${places.length - guarded('plan')}.`,
  `- The known-bad probe fails on ${guarded('bad')} of ${places.length}.`,
  '',
  '| Place | validate.ts line | plan.md line | Reports | Changed to | The plan\'s test | The known-bad probe |',
  '|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.n} | ${r.line} | ${Number(planStart) + r.line - 1} | \`${r.code}\` | \`${r.other}\` | ${r.plan === 'fails' ? '**fails**' : '**still passes**'} | ${r.bad === 'fails' ? 'fails' : '**still passes**'} |`),
  '',
  '## The places the plan\'s test does not guard',
  '',
  ...rows.filter((r) => r.plan !== 'fails').map((r) => `- Line ${r.line} (plan.md ${Number(planStart) + r.line - 1}): \`${r.code}\``),
  '',
].join('\n');
writeFileSync(join(out, 'mutations.md'), md, 'utf8');
console.log(`\nplan's test guards ${guarded('plan')} of ${places.length}; known-bad probe guards ${guarded('bad')} of ${places.length}.`);
console.log(`Written to ${join(out, 'mutations.md')}`);
