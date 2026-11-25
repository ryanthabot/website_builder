// Compares what validateContent reported before the fix with what it reported after, case by case.
// Run from the root of the repository: node artifacts/probe-14/compare.mjs
import { readFileSync } from 'node:fs';

const load = (name) => {
  const lines = readFileSync(`artifacts/probe-14/${name}.txt`, 'utf8').split('\n').filter(Boolean);
  return {
    base: lines.filter((line) => line.startsWith('BASE ')).map((line) => line.slice(5)),
    cases: lines.filter((line) => line.startsWith('PROBE ')).map((line) => JSON.parse(line.slice(6))),
  };
};

const before = load('before');
const after = load('after');

console.log('The wording the plan builds for a test (Appendix B.5), for a design with all 15 section types:');
for (const line of after.base) console.log(`- ${line}`);

const rules = new Set(after.cases.map((c) => c.rule));
const required = new Set(after.cases.filter((c) => c.required).map((c) => c.rule));
const values = new Set(after.cases.map((c) => c.value));
console.log(
  `\nCases: ${after.cases.length} in each run: ${rules.size} text fields in that wording (${required.size} required, `
    + `${rules.size - required.size} optional), each given ${values.size} values.`,
);
if (before.cases.length !== after.cases.length) throw new Error('The two runs do not have the same number of cases.');
if (before.cases.some((c, i) => c.rule !== after.cases[i].rule || c.value !== after.cases[i].value)) {
  throw new Error('The two runs do not have the same cases in the same order.');
}

// What was reported on the field that was given the value, and what was reported everywhere else.
const split = (c) => {
  const own = [];
  const rest = [];
  for (const i of c.issues) (i.endsWith(` ${c.rule}`) ? own : rest).push(i.split(' ')[0]);
  return { own: own.sort().join(',') || 'nothing', rest: JSON.stringify(rest) };
};

const movedRest = before.cases.filter((c, i) => split(c).rest !== split(after.cases[i]).rest);
console.log(`Cases where what was reported on any OTHER field changed: ${movedRest.length}.`);

const tally = new Map();
for (const [i, old] of before.cases.entries()) {
  const now = after.cases[i];
  const from = split(old).own;
  const to = split(now).own;
  if (from === to) continue;
  const key = `${now.required ? 'required' : 'optional'} field given "${now.value}": ${from} -> ${to}`;
  tally.set(key, (tally.get(key) ?? 0) + 1);
}
console.log(`\nCases where what was reported on the field itself changed: ${[...tally.values()].reduce((a, b) => a + b, 0)}.`);
for (const [key, n] of tally) console.log(`- ${n} × ${key}`);

console.log('\nFor each value, the fields given it, by what was reported on the field after the fix (before the fix in brackets):');
const table = new Map();
for (const [i, c] of after.cases.entries()) {
  const key = `${c.value} | ${c.required ? 'required' : 'optional'}`;
  const to = split(c).own;
  const from = split(before.cases[i]).own;
  const cell = table.get(key) ?? {};
  cell[`${to} (${from})`] = (cell[`${to} (${from})`] ?? 0) + 1;
  table.set(key, cell);
}
for (const value of values) {
  for (const kind of ['required', 'optional']) {
    const cell = table.get(`${value} | ${kind}`);
    if (cell) console.log(`- ${value}, ${kind}: ${Object.entries(cell).map(([what, n]) => `${n} ${what}`).join('; ')}`);
  }
}
