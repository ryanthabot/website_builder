// A one-off tool for issue #148. It writes three files of Task 1.6 out of plan.md again, each from the fenced block
// whose nearest line above names its file, under the heading the plan gives it:
//
//   src/site/parts/parts.css      the css block of D.3
//   src/site/parts/index.tsx      the tsx block of D.3
//   src/site/themes/styles/base.css   the css block of D.1
//
// A section is found by its heading and a block by the line that names its file, never by line number, as the tests of
// the plan read it. A heading inside a fenced block is no heading. It stops when a heading gives no such block, or more
// than one, so that another block is never read in its place. A file is written with LF line endings and one line break
// after its last line, as each file had. Then each file is read back and held to its block.
//
// Run from the worktree root: node artifacts/issue-148/copy-the-plan.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const PLAN = readFileSync('plan.md', 'utf8').split(/\r?\n/);

const TARGETS = [
  { file: 'src/site/themes/styles/base.css', heading: /^### D\.1 /, lang: 'css' },
  { file: 'src/site/parts/index.tsx', heading: /^### D\.3 /, lang: 'tsx' },
  { file: 'src/site/parts/parts.css', heading: /^### D\.3 /, lang: 'css' },
];

// ---------- Reading the plan, as tests/unit/plan-read.ts does ----------

const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;
const FENCE = /^(`{3,}|~{3,})(\S*)\s*$/;

/** Whether each line of the plan is inside a fenced block, its two fences included. */
function fenced(plan) {
  const inside = plan.map(() => false);
  for (let at = 0; at < plan.length; at++) {
    const open = FENCE.exec(plan[at]);
    if (!open) continue;
    let close = at + 1;
    for (; close < plan.length && !plan[close].startsWith(open[1]); close++);
    inside.fill(true, at, Math.min(close + 1, plan.length));
    at = close;
  }
  return inside;
}

/** One section of the plan: from a heading to the next heading of the same or a higher level. `at` counts from 0. */
function section(heading) {
  const inside = fenced(PLAN);
  const at = PLAN.findIndex((line, i) => !inside[i] && heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, i) => i > at && !inside[i] && levelOf(line) >= levelOf(PLAN[at]));
  return { at, lines: PLAN.slice(at, end === -1 ? undefined : end) };
}

/** The fenced blocks of a section. `line` is where the first line inside is, counted from 1. */
function blocks(part) {
  const out = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = FENCE.exec(part.lines[at]);
    if (!open) continue;
    const body = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close].startsWith(open[1]); close++) body.push(part.lines[close]);
    if (close === part.lines.length) throw new Error(`A code block of plan.md is not closed: ${part.lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && part.lines[above].trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above] });
    at = close;
  }
  return out;
}

/** Every path a line names in backticks. */
const named = (line) => [...line.matchAll(/`((?:src|tests|scripts|public)\/[^`\s]+)`/g)].map((one) => one[1]);

/** The lines of a text. A line ends with "\n" or with "\r\n". The empty lines after the last word are left out. */
function linesOf(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines.at(-1) === '') lines.pop();
  return lines;
}

// ---------- Writing each file from its block, and reading it back ----------

let allSame = true;
for (const { file, heading, lang } of TARGETS) {
  const found = blocks(section(heading)).filter((one) => one.lang === lang && named(one.before).includes(file));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} ${lang} blocks under ${heading} whose line above names ${file}, and this tool writes one.`);
  const block = found[0];
  const was = readFileSync(file, 'utf8');
  writeFileSync(file, block.body.join('\n') + '\n');
  const now = readFileSync(file, 'utf8');
  const sameBytes = now === block.body.join('\n') + '\n';
  const sameLines = linesOf(now).join('\n') === block.body.join('\n');
  allSame &&= sameBytes && sameLines;
  console.log(
    `${file}: written from plan.md ${block.line} to ${block.line + block.body.length - 1} (${lang}, under ${PLAN[section(heading).at]}), `
      + `${block.body.length} lines. Before: ${linesOf(was).length} lines. Read back: ${sameBytes ? 'the same bytes' : 'NOT the same bytes'}, `
      + `${sameLines ? 'the same lines, line for line' : 'NOT the same lines'}.`,
  );
}
console.log(allSame ? 'All three files are the text of their blocks.' : 'A file is not the text of its block.');
process.exitCode = allSame ? 0 : 1;
