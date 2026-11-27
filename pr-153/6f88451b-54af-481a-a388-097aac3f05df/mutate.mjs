// Proves that each test of tests/unit/plan-tool.test.ts fails once (issue #147). For each fault, a scratch copy of the
// tool with that fault is put beside a copy of the tests and the plan, with a link to node_modules, and the tests are run
// there. Nothing tracked is touched: the copies go under artifacts/plan-tool/scratch/, which nothing deletes.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const SCRIPT = 'scripts/plan.mjs';
const COPIES = ['tests/unit/plan-tool.test.ts', 'tests/unit/plan-read.ts', 'plan.md', 'package.json'];
const source = readFileSync(join(ROOT, SCRIPT), 'utf8');

/** Each fault is a change to the text of the tool that a test must report. `from` must be on the script exactly once. */
const FAULTS = [
  { name: 'list leaves the first heading out', from: "heads.map(row).join('\\n')", to: "heads.slice(1).map(row).join('\\n')" },
  { name: 'a section runs to the next heading inclusive', from: 'end === -1 ? undefined : end)', to: 'end === -1 ? undefined : end + 1)' },
  { name: 'a section starts after its heading', from: 'lines: plan.slice(at, end', to: 'lines: plan.slice(at + 1, end' },
  { name: 'an id matches as a part of a word: 1.1 names Task 1.10 too', from: 'return whole.test(text);', to: 'return text.includes(id);' },
  { name: 'a section ends at the next heading of any level, the old rule of issue #140', from: 'levelOf(line) > 0 && levelOf(line) <= own', to: 'levelOf(line) > 0' },
  { name: 'a section ends only at a heading of its own level', from: 'levelOf(line) > 0 && levelOf(line) <= own', to: 'levelOf(line) === own' },
  { name: 'what resolves is printed before a wrong id is reported', from: 'const wrong = hits.filter(([, found]) => found.length !== 1);', to: "const wrong = hits.filter(([, found]) => found.length !== 1);\n  if (wrong.length > 0) process.stdout.write(hits.flatMap(([, found]) => found[0]?.lines ?? []).join('\\n') + '\\n');" },
  { name: 'sections come in file order, not in the order asked for', from: 'hits.flatMap(([, found]) => found[0].lines)', to: 'heads.filter((one) => hits.some(([, found]) => found[0] === one)).flatMap((one) => one.lines)' },
  { name: 'an unknown id names no heading on stderr', from: 'const near = found.length > 0 ? found : nearest(heads, id);', to: 'const near = found;' },
  { name: 'an ambiguous id names only its first candidate', from: 'const near = found.length > 0 ? found : nearest(heads, id);', to: 'const near = found.length > 0 ? found.slice(0, 1) : nearest(heads, id);' },
];

const scratch = join(ROOT, 'artifacts', 'plan-tool', 'scratch', String(Date.now()));
const results = [];
for (const [index, fault] of [null, ...FAULTS].entries()) {
  const name = fault ? fault.name : 'the tool as it is';
  const folder = join(scratch, String(index));
  for (const dir of ['scripts', 'tests/unit']) mkdirSync(join(folder, dir), { recursive: true });
  let text = source;
  if (fault) {
    const times = source.split(fault.from).length - 1;
    // A fault that is not planted is never passed over as planted.
    if (times !== 1) throw new Error(`"${name}": its text is on ${times} lines of the script, not on one.`);
    text = source.replace(fault.from, fault.to);
  }
  writeFileSync(join(folder, SCRIPT), text);
  for (const file of COPIES) copyFileSync(join(ROOT, file), join(folder, file));
  symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'), 'junction');
  const ran = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--root', folder, 'tests/unit/plan-tool.test.ts', '--reporter=json'], {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1' },
  });
  // Vitest 5 writes its JSON report to a file of the scratch folder, and names the file on stdout.
  const report = join(folder, '.vitest', 'json', 'output.json');
  if (!existsSync(report)) {
    console.log(`NO RESULT (exit ${ran.status}): ${name}`);
    console.log(`  stdout: ${ran.stdout.slice(0, 1500)}`);
    console.log(`  stderr: ${ran.stderr.slice(0, 1500)}`);
    continue;
  }
  const json = JSON.parse(readFileSync(report, 'utf8'));
  const tests = json.testResults.flatMap((one) => one.assertionResults).map((one) => ({ title: one.title, status: one.status, said: (one.failureMessages ?? [])[0] }));
  results.push({ name, status: ran.status, tests, stderr: ran.stderr });
}

const number = [1, 2, 3, 4];
console.log('The summary: a digit is a test that failed, and a dot one that passed.');
for (const one of results) console.log(`${one.tests.flatMap((test, at) => (test.status === 'failed' ? [number[at]] : [])).join('') || '.'}  ${one.name}`);
for (const one of results) {
  const failed = one.tests.filter((test) => test.status === 'failed');
  console.log(`${one.status === 0 ? 'PASSED' : 'FAILED'} (exit ${one.status}): ${one.name}`);
  console.log(`  ${one.tests.length - failed.length} passed, ${failed.length} failed, of ${one.tests.length}: ${one.tests.map((test, at) => `${number[at]} ${test.status}`).join('; ')}`);
  for (const test of failed) {
    const first = test.said.split('\n').find((line) => line.trim() && !line.startsWith('AssertionError')) ?? test.said.split('\n')[0];
    console.log(`  ${one.tests.indexOf(test) + 1} "${test.title}"`);
    console.log(`    ${test.said.split('\n')[0].slice(0, 200)}`);
    console.log(`    ${first.slice(0, 200)}`);
  }
}
