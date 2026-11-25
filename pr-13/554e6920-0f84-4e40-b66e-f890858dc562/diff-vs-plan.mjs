// Probe for Task 1.3. Not committed.
// Compares each committed file with the plan's own lines, and writes the table of every line that differs.
// Usage: node diff-vs-plan.mjs <plan.md> <repository root> <folder for the output>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const [planArg, rootArg, outArg] = process.argv.slice(2);
const plan = readFileSync(planArg, 'utf8').split('\n');
const root = resolve(rootArg);
const out = resolve(outArg);
mkdirSync(join(out, 'plan'), { recursive: true });

const FILES = [
  ['src/site/spec/content.ts', 6675, 6864, 'B.1'],
  ['src/site/spec/schema.ts', 6874, 7133, 'B.2'],
  ['src/site/spec/validate.ts', 7141, 7273, 'B.3'],
  ['src/site/spec/samples.ts', 7281, 7310, 'B.4'],
  ['tests/unit/content.test.ts', 789, 905, 'Task 1.3'],
];

const rows = [];
for (const [file, from, to, part] of FILES) {
  const own = plan.slice(from - 1, to);
  const name = file.replaceAll('/', '__');
  const planFile = join(out, 'plan', `${name}.plan`);
  const realFile = join(root, file);
  writeFileSync(planFile, `${own.join('\n')}\n`, 'utf8');
  const diff = spawnSync('git', ['diff', '--no-index', '--unified=0', '--no-color', '--', planFile, realFile], { encoding: 'utf8', cwd: root });
  const mine = readFileSync(realFile, 'utf8').split('\n');
  const fileLines = mine.at(-1) === '' ? mine.length - 1 : mine.length;
  let unchanged = own.length;
  let added = 0;
  const changes = [];
  let inHunk = false;
  let at = 0; // the next line of the plan's text, 1-based, inside this hunk
  let atFile = 0; // the next line of the file, 1-based, inside this hunk
  // A line the plan has pairs with the next new line of the same hunk, and with nothing else.
  let pending = null;
  for (const line of diff.stdout.split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      inHunk = true;
      at = Number(hunk[1]);
      atFile = Number(hunk[2]);
      pending = null;
      continue;
    }
    if (!inHunk || line.startsWith('\\')) continue;
    if (line.startsWith('-') && !line.startsWith('---')) {
      const change = { planLine: from + at - 1, fileLine: null, was: line.slice(1), is: null };
      changes.push(change);
      pending = change;
      unchanged -= 1;
      at += 1;
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      if (pending && pending.is === null) {
        pending.is = line.slice(1);
        pending.fileLine = atFile;
      } else {
        changes.push({ planLine: null, fileLine: atFile, was: null, is: line.slice(1) });
        added += 1;
      }
      atFile += 1;
    }
  }
  const changed = changes.filter((c) => c.planLine !== null && c.is !== null).length;
  const removed = changes.filter((c) => c.planLine !== null && c.is === null).length;
  if (unchanged !== own.length - changed - removed) throw new Error(`${file}: the counts do not add up.`);
  if (fileLines !== own.length - removed + added) throw new Error(`${file}: ${fileLines} lines in the file, but the counts give ${own.length - removed + added}.`);
  if (changes.length !== changed + removed + added) throw new Error(`${file}: ${changes.length} changes, but the counts give another number.`);
  rows.push({ file, part, plan: `${from} to ${to}`, planLines: own.length, fileLines, unchanged, changed, removed, added, changes });
}

const code = (text) => (text === null ? '' : `\`${text.trim().replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\|/g, '\\|')}\``);
const any = rows.some((r) => r.changes.length);
const md = [
  '# Each file against the lines of plan.md',
  '',
  'The left of each comparison is the plan\'s own text, copied by line number. The right is the committed file.',
  '',
  '| File | Part of the plan | Plan lines | The plan has | The file has | Unchanged | Changed | Removed | Added |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| \`${r.file}\` | ${r.part} | ${r.plan} | ${r.planLines} lines | ${r.fileLines} lines | ${r.unchanged} | ${r.changed} | ${r.removed} | ${r.added} |`),
  '',
  `In the four source files, ${rows.slice(0, 4).reduce((n, r) => n + r.unchanged, 0)} of the plan's ${rows.slice(0, 4).reduce((n, r) => n + r.planLines, 0)} lines are unchanged. In the test, ${rows[4].unchanged} of ${rows[4].planLines}, with ${rows[4].added} line added.`,
  '',
  '## Every line that differs',
  '',
  ...(any ? ['| File | plan.md line | Line in the file | The plan has | Here |', '|---|---|---|---|---|'] : ['Nothing differs.']),
  ...rows.flatMap((r) => r.changes.map((c) => `| \`${r.file}\` | ${c.planLine ?? 'not in the plan'} | ${c.fileLine ?? 'not in the file'} | ${code(c.was) || 'nothing'} | ${code(c.is) || 'nothing'} |`)),
  '',
].join('\n');
writeFileSync(join(out, 'diff-vs-plan.md'), md, 'utf8');
console.log(md);
