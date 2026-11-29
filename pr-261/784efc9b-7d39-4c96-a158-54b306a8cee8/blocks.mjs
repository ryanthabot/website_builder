// Compares the plan's five blocks with their files, line for line. Reads plan.md and those files, and writes nothing.
// Standalone, under artifacts/ (which git ignores), so that nothing is added to the repository: the carried head is
// changed in no file.
// Usage: node artifacts/carry-4-13/blocks.mjs
//
// The five are the files the plan gives as whole blocks that Task 4.13 touches or names: its two spec blocks, Task 4.10's
// block of the unit file the task changed, Task 4.3's block of the helper the task changed, and J.3's block of the API
// client the task names (not changed by the task). A block is found by its section's heading and by the file that the
// nearest line above it names, never by line number: the rule of tests/unit/plan-read.ts, written once more here in
// plain JavaScript because a script cannot import the TypeScript of the tests.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const plan = readFileSync('plan.md', 'utf8').split(/\r?\n/);
const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;
const FENCE = /^(`{3,}|~{3,})(\S*)\s*$/;
const PATH = /`([^`\s]+\.(?:ts|tsx|js|mjs|cjs|css|html|json|md|py|toml|ya?ml|sql|txt|sh|jsonc))`/g;

// Whether each line is inside a fenced block. A line that looks like a heading there is not one.
const inside = plan.map(() => false);
for (let at = 0; at < plan.length; at++) {
  const open = FENCE.exec(plan[at]);
  if (!open) continue;
  let close = at + 1;
  for (; close < plan.length && !plan[close].startsWith(open[1]); close++);
  inside.fill(true, at, Math.min(close + 1, plan.length));
  at = close;
}

// Every heading, with where its section ends: the next heading of the same or a higher level.
const heads = [];
for (let at = 0; at < plan.length; at++) {
  const own = levelOf(plan[at]);
  if (!own || inside[at]) continue;
  const end = plan.findIndex((line, i) => i > at && !inside[i] && levelOf(line) > 0 && levelOf(line) <= own);
  heads.push({ at, end: end === -1 ? plan.length : end, text: plan[at] });
}
// The deepest heading a line is under.
const deepest = (at) => heads.filter((one) => one.at <= at && at < one.end).at(-1)?.text ?? '(none)';

// Every fenced block with the nearest line above it, outside every fence, that names a file.
const blocks = [];
for (let at = 0; at < plan.length; at++) {
  const open = FENCE.exec(plan[at]);
  if (!open) continue;
  const body = [];
  let close = at + 1;
  for (; close < plan.length && !plan[close].startsWith(open[1]); close++) body.push(plan[close]);
  let above = at - 1;
  while (above >= 0 && ![...plan[above].matchAll(PATH)].length) above--;
  const named = above === -1 ? [] : [...plan[above].matchAll(PATH)].map((one) => one[1]);
  blocks.push({ at, body, line: at + 2, named });
  at = close;
}

const FIVE = [
  ['^### Task 4\\.13: ', 'tests/e2e/api/erase.spec.ts'],
  ['^### Task 4\\.13: ', 'tests/e2e/erase.spec.ts'],
  ['^### Task 4\\.10: ', 'tests/unit/admin-design.test.tsx'],
  ['^### Task 4\\.3: ', 'tests/helpers/server.ts'],
  ['^### J\\.3 ', 'src/shared/api.ts'],
];

const normal = (text) => text.replace(/\r\n/g, '\n').replace(/\n+$/, '');
const onDisk = (path) => (existsSync(path) ? normal(readFileSync(path, 'utf8')) : null);
// The files as main holds them: the `origin/main` this head was fetched against and merged with.
const MAIN = execFileSync('git', ['rev-parse', 'origin/main'], { encoding: 'utf8' }).trim();
const onMain = (path) => {
  try {
    return normal(execFileSync('git', ['show', `${MAIN}:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {
    return null;
  }
};

// The blocks of a section, in the order the plan has them, that the line above names as `path`.
const candidates = (heading, path) => {
  // A heading is matched on its whole line, hashes included, so `### Task 1.1: ` cannot match `### Task 1.10: `.
  const head = heads.find((one) => new RegExp(heading).test(one.text));
  if (!head) throw new Error(`plan.md has no heading that matches ${heading}`);
  return blocks.filter((one) => one.at >= head.at && one.at < head.end && one.named.includes(path));
};

const compare = (title, read) => {
  console.log(`\n${title}`);
  let same = 0;
  for (const [heading, path] of FIVE) {
    const found = candidates(heading, path);
    const file = read(path);
    // A block is counted as the same when one of its candidates equals the file whole: the line above a block may name
    // more files than one, and every candidate is printed.
    const verdicts = found.map((one) => (file !== null && one.body.join('\n') === file ? 'same' : 'differs'));
    const block = found[verdicts.indexOf('same')] ?? found[0];
    const ok = verdicts.includes('same');
    if (ok) same++;
    const where = block ? `the block at plan.md line ${block.line}, ${block.body.length} lines` : 'no block names it in that section';
    console.log(`${ok ? 'same   ' : 'DIFFERS'} ${path}: ${where}, for ${file === null ? 'no file' : `${file.split('\n').length} lines in the file`}; section "${block ? deepest(block.at) : heading}"${found.length > 1 ? `; ${found.length} candidates, ${verdicts.filter((one) => one === 'same').length} the same` : ''}`);
  }
  console.log(`${same} of ${FIVE.length} ${same === FIVE.length ? 'the same as their blocks' : 'NOT all the same'}`);
  return same;
};

const now = compare("The plan's five blocks against their files on this head:", onDisk);
// Known-bad: the same blocks against the files as main holds them. The head changed four of the five, so four must
// differ there; if the comparison read nothing, it would say "same" for all.
let expected = 0;
console.log(`\nKnown-bad: the same blocks against the files as main (${MAIN.slice(0, 7)}) holds them (four are expected to differ):`);
for (const [heading, path] of FIVE) {
  const file = onMain(path);
  const found = candidates(heading, path);
  const ok = file !== null && found.some((one) => one.body.join('\n') === file);
  if (!ok) expected++;
  console.log(`${ok ? 'same   ' : 'differs'} ${path}`);
}
console.log(`${expected} of ${FIVE.length} differ on main`);
process.exitCode = now === FIVE.length && expected === 4 ? 0 : 1;
