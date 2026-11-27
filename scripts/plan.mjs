// Prints the parts of plan.md that a brief names, so that nobody pages through the whole plan. Reads plan.md and writes nothing.
// Usage: node scripts/plan.mjs list                       every heading, with its line and the number of lines of its section
//        node scripts/plan.mjs show <id> [<id>...]       whole sections, in the order asked for
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Where a section of plan.md ends is the rule of tests/unit/plan-read.ts, written once more here in plain JavaScript
 * because a script cannot import the TypeScript of the tests. tests/unit/plan-tool.test.ts holds the two to each other.
 * The plan is read from the folder above this script, so it is always the plan of the tree the script is in.
 */
const plan = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** The line that opens a fenced block: three or more backticks or three or more tildes, then the language it names, or nothing. */
const FENCE = /^(`{3,}|~{3,})(\S*)\s*$/;

/**
 * Whether each line is inside a fenced block, its two fences included. A line that looks like a heading there is not one.
 * A block that is never closed runs on to the end of the plan.
 */
function fenced() {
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

/**
 * Every heading in file order, with the lines of its section: from the heading to the line before the next heading of
 * the same or a higher level, or to the end of the plan. A deeper heading is part of the section it is in.
 */
function headings() {
  const inside = fenced();
  const found = [];
  for (let at = 0; at < plan.length; at++) {
    const own = levelOf(plan[at]);
    if (!own || inside[at]) continue;
    const end = plan.findIndex((line, i) => i > at && !inside[i] && levelOf(line) > 0 && levelOf(line) <= own);
    found.push({ at, lines: plan.slice(at, end === -1 ? undefined : end) });
  }
  return found;
}

/** The text of a heading, without its hashes. */
const textOf = (one) => one.lines[0].replace(/^#+ /, '');

/** A heading as `list` names it: its line right-aligned in six, the number of lines of its section in three, and its text. */
const row = (one) => `${String(one.at + 1).padStart(6)}  ${String(one.lines.length).padStart(3)}  ${textOf(one)}`;

/** Whether `id` is a whole word of a text: `1.1` is one of `Task 1.1: ...`, and is not the start of `Task 1.10: ...`. */
function names(id, text) {
  const whole = new RegExp(`(^|[^\\w])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\w])`);
  return whole.test(text);
}

/** The fewest single-character changes, each an insertion, a deletion or a replacement, that turn `from` into `into`. */
function changes(from, into) {
  let previous = Array.from({ length: into.length + 1 }, (_, at) => at);
  for (let i = 1; i <= from.length; i++) {
    const current = [i];
    for (let j = 1; j <= into.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (from[i - 1] === into[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[into.length];
}

/** The ten headings nearest to an id that names none: by the fewest changes between the id and a word of a heading, then in file order. */
function nearest(heads, id) {
  const far = heads.map((one) => [Math.min(...textOf(one).split(/\s+/).map((word) => changes(id.toLowerCase(), word.toLowerCase().replace(/\W/g, '')))), one]);
  return far.sort((a, b) => a[0] - b[0]).slice(0, 10).map(([, one]) => one);
}

const USAGE = 'Usage: node scripts/plan.mjs list, or node scripts/plan.mjs show <id> [<id>...]\n';
const [command, ...ids] = process.argv.slice(2);
const heads = headings();
if (command === 'list' && ids.length === 0) {
  process.stdout.write(`${heads.map(row).join('\n')}\n`);
} else if (command === 'show' && ids.length > 0) {
  // Every id is resolved before a line is printed, so that a wrong one leaves nothing on stdout, wherever it comes.
  const hits = ids.map((id) => [id, heads.filter((one) => names(id, textOf(one)))]);
  const wrong = hits.filter(([, found]) => found.length !== 1);
  if (wrong.length > 0) {
    for (const [id, found] of wrong) {
      const near = found.length > 0 ? found : nearest(heads, id);
      const said = found.length > 0 ? `"${id}" names ${found.length} headings. Name one of them more fully:` : `"${id}" names no heading of plan.md. The nearest ten headings:`;
      process.stderr.write(`${said}\n${near.map(row).join('\n')}\n`);
    }
    process.exitCode = 2;
  } else {
    process.stdout.write(`${hits.flatMap(([, found]) => found[0].lines).join('\n')}\n`);
  }
} else {
  process.stderr.write(USAGE);
  process.exitCode = 2;
}
