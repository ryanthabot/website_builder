// Task 1.4. Copies the task's three files out of plan.md, or checks that the files on disk are those of the plan.
//
//   node artifacts/1.4/tools/copy-from-plan.mjs write <file> [<file> ...]   writes each file, only when it is missing
//   node artifacts/1.4/tools/copy-from-plan.mjs check                       compares the three, exits 1 on any difference
//
// The blocks are found by their headings, the way tests/unit/plan-tasks-1-2-to-1-5.test.ts finds them, so that what is
// committed and what that test runs come from the same lines of plan.md. Nothing is retyped by hand.
// This folder is ignored by git. Nothing here is committed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** The lines from a heading to the next heading of the same or a higher level. */
function section(heading) {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]));
  return PLAN.slice(start, end === -1 ? undefined : end);
}

/** The body of the first TypeScript block of a section. */
export function firstTsBlock(heading) {
  const lines = section(heading);
  const open = lines.findIndex((line) => /^(`{3,}|~{3,})ts\s*$/.test(line));
  if (open === -1) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  const fence = lines[open].slice(0, 3);
  const close = lines.findIndex((line, at) => at > open && line.startsWith(fence));
  if (close === -1) throw new Error(`A code block of plan.md is not closed: ${heading}`);
  return lines.slice(open + 1, close);
}

export const TARGETS = [
  { file: 'tests/unit/colour.test.ts', heading: /^### Task 1\.4: / },
  { file: 'src/site/tokens/colour.ts', heading: /^### C\.1 / },
  { file: 'src/site/tokens/roles.ts', heading: /^### C\.2 / },
];

export const targetFor = (file) => {
  const target = TARGETS.find((t) => t.file === file);
  if (!target) throw new Error(`Task 1.4 does not make ${file}.`);
  return target;
};

/** What the plan gives for a file: the block, with a new line at the end of every line and after the last. */
export const fromPlan = (file) => `${firstTsBlock(targetFor(file).heading).join('\n')}\n`;

const [mode, ...wanted] = process.argv.slice(2);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (mode === 'write') {
    for (const file of wanted) {
      const path = join(ROOT, file);
      if (existsSync(path)) throw new Error(`${file} already exists. Nothing was written.`);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, fromPlan(file));
      console.log(`wrote ${file} (${firstTsBlock(targetFor(file).heading).length} lines)`);
    }
  } else if (mode === 'check') {
    let differences = 0;
    for (const { file } of TARGETS) {
      const path = join(ROOT, file);
      const expected = fromPlan(file);
      if (!existsSync(path)) {
        console.log(`DIFFERENT ${file}: missing`);
        differences++;
        continue;
      }
      const actual = readFileSync(path, 'utf8');
      const a = actual.split('\n');
      const e = expected.split('\n');
      const first = a.findIndex((line, at) => line !== e[at]);
      const same = actual === expected;
      if (!same) differences++;
      console.log(
        `${same ? 'identical' : 'DIFFERENT'} ${file}: `
          + `${e.length - 1} lines in the plan, ${a.length - 1} on disk, `
          + `${actual.includes('\r') ? 'has CR line endings, ' : ''}`
          + (same ? '0 differing lines' : `first differing line ${first + 1}`),
      );
    }
    console.log(differences === 0 ? 'All three files are those of plan.md, byte for byte.' : `${differences} file(s) differ.`);
    process.exit(differences === 0 ? 0 : 1);
  } else {
    throw new Error('Usage: copy-from-plan.mjs write <file> ... | check');
  }
}
