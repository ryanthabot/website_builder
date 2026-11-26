import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Issue #106. Step 4 of Task 1.6 says "The code is in Appendix D": the task copies `src/site/parts/parts.css` out of
 * D.3 of plan.md. Until the file exists, a check that reads the stylesheet of the shared parts reads the block of D.3,
 * as `fileOrPlan` does in tests/unit/card-on-dark-band.test.ts, tests/unit/eyebrow-colour.test.ts,
 * tests/unit/intro-figure-label-colour.test.ts and tests/unit/field-hint.test.ts. Once the file exists, they read the
 * file alone.
 *
 * So a change to D.3 reaches those checks at once while there is no file, and stops reaching them the moment a branch
 * that holds an older copy merges. The checks of that branch pass on the plan as the branch has it, and nothing on the
 * branch says that its copy is old. Measured when this file was written, in a trial merge into `main` at `1699feb`:
 *
 * - #54 (head `cd4ad938`) holds D.3 as `main` had it at `5dca7d9`. Since then #86, #91 and #92 added 13 rules in 24
 *   lines, #100 changed three border lines and #107 added the rule for a focus ring in 7 lines. `npm run check` failed
 *   35 tests in 6 files: 21 in the three files named above that read colours, 4 in
 *   tests/unit/border-declaration.test.ts, 9 in tests/unit/focus-ring-colour.test.ts, and this check.
 * - With the file holding the block of D.3, and nothing else touched, `npm run check` exited 0: 42 files, 681 passed,
 *   2 skipped, and the sweep's 2 passed.
 * - #77 (head `f58ad33b`, on the branch of #54) lacks the same 31 lines, and failed 37 tests in 7 files.
 *
 * This check holds the file to the block that gives it, line for line, while the file exists: every line of D.3 is in
 * the file, and the file holds no line D.3 does not give. A rule, a comment and an empty line all count, because the
 * file is a copy. A line the copy lacks is the fault of issue #106, and a line the copy keeps after D.3 put it out is
 * the fault of the three border lines. Where the file does not exist yet the check is reported as not run: the block
 * would be compared with itself.
 *
 * A section of the plan is found by its heading and a block by the file named above it, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const FILE = 'src/site/parts/parts.css';
const HEADING = /^### D\.3 /;
const HAS_FILE = existsSync(join(ROOT, FILE));

// ---------- The block of D.3 that gives the file ----------

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** One section of the plan: its lines, and the plan line its heading is on. */
function section(heading: RegExp): { lines: string[]; first: number } {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  return { lines: PLAN.slice(start, end === -1 ? undefined : end), first: start + 1 };
}

/** A fenced block of a section: the lines inside it, the plan line its first line is on, its language, and the nearest line above it that says something. */
interface Block {
  lang: string;
  lines: string[];
  first: number;
  before: string;
}

function blocks(of: ReturnType<typeof section>): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < of.lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(of.lines[at]!);
    if (!open) continue;
    const lines: string[] = [];
    let close = at + 1;
    for (; close < of.lines.length && !of.lines[close]!.startsWith(open[1]!); close++) lines.push(of.lines[close]!);
    if (close === of.lines.length) throw new Error(`A code block of plan.md is not closed: ${of.lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && of.lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', lines, first: of.first + at + 1, before: above === -1 ? '' : of.lines[above]! });
    at = close;
  }
  return out;
}

/** The path a line names in backticks, as in "`src/site/parts/parts.css`:" above a block of the plan. The first one on the line. */
const pathNamed = (line: string): string | undefined => /`((?:src|tests|scripts|public)\/[^`\s]+)`/.exec(line)?.[1];

/** The css block of D.3 whose line above names `FILE`. It stops when the plan gives none, or more than one, so that another block is never read in its place. */
const BLOCK: Block = (() => {
  const found = blocks(section(HEADING)).filter((one) => one.lang === 'css' && pathNamed(one.before) === FILE);
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} css blocks under D.3 for ${FILE}, and this check reads one.`);
  return found[0]!;
})();

// ---------- Two texts, line by line ----------

/**
 * A text the check compares, and how a report names it: the whole of it ("src/site/parts/parts.css"), the same as the
 * subject of a sentence ("the file"), and one of its lines ("src/site/parts/parts.css 39").
 */
interface Text {
  name: string;
  it: string;
  lines: string[];
  where: (line: number) => string;
}

/**
 * The lines of a file. A line ends with "\n" or with "\r\n". The empty lines after the last word are left out, so a
 * file that ends with a line break is read as a block of the plan is, which ends with none.
 */
function linesOf(file: string): string[] {
  const lines = file.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines.at(-1) === '') lines.pop();
  return lines;
}

/** One line of a text, and where it is, counted from 1. */
interface Line {
  at: number;
  text: string;
}

/**
 * What two texts do not share, line by line: the lines of the first that the second lacks, and the lines of the
 * second that the first lacks. Each keeps its order. A line both have stands as shared, whatever stands around it.
 */
function differences(expected: string[], actual: string[]): { lacking: Line[]; extra: Line[] } {
  // The length of the longest run of lines that line i of one and line j of the other still share.
  const common = Array.from({ length: expected.length + 1 }, () => new Uint16Array(actual.length + 1));
  for (let i = expected.length - 1; i >= 0; i--) {
    for (let j = actual.length - 1; j >= 0; j--) {
      common[i]![j]! = expected[i] === actual[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const lacking: Line[] = [];
  const extra: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < expected.length || j < actual.length) {
    if (i < expected.length && j < actual.length && expected[i] === actual[j]) {
      i++;
      j++;
    } else if (j === actual.length || (i < expected.length && common[i + 1]![j]! >= common[i]![j + 1]!)) {
      lacking.push({ at: i + 1, text: expected[i]! });
      i++;
    } else {
      extra.push({ at: j + 1, text: actual[j]! });
      j++;
    }
  }
  return { lacking, extra };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/** The first letter of a line as a capital, as a sentence starts. */
const capitalised = (line: string): string => line.charAt(0).toUpperCase() + line.slice(1);

/**
 * Where a copy is not the text of its source. Empty when the two are one text. A failure says how many lines differ,
 * then each one with where it is, so that a report holds all that was found.
 */
function problems(source: Text, copy: Text): string[] {
  const { lacking, extra } = differences(source.lines, copy.lines);
  if (!lacking.length && !extra.length) return [];
  return [
    `${copy.name} is not the text of ${source.name}: ${copy.it} lacks ${withCommas(lacking.length)} of the ${withCommas(source.lines.length)} lines, `
      + `and holds ${withCommas(extra.length)} lines ${source.it} does not give.`,
    ...(lacking.length ? [`${capitalised(source.it)} gives, and ${copy.it} lacks:`, ...lacking.map((line) => `  ${source.where(line.at)}: ${line.text}`)] : []),
    ...(extra.length ? [`${capitalised(copy.it)} holds, and ${source.it} does not give:`, ...extra.map((line) => `  ${copy.where(line.at)}: ${line.text}`)] : []),
  ];
}

/** The stylesheet of D.3, as the source of the copy. */
const D3: Text = {
  name: `the stylesheet D.3 gives in plan.md (${BLOCK.first} to ${BLOCK.first + BLOCK.lines.length - 1})`,
  it: 'D.3',
  lines: BLOCK.lines,
  where: (line) => `plan.md ${BLOCK.first + line - 1}`,
};

// ---------- The file, beside the block ----------

describe('the stylesheet of the shared parts', () => {
  it.skipIf(!HAS_FILE)('src/site/parts/parts.css is the text of D.3, line for line', () => {
    const file: Text = { name: FILE, it: 'the file', lines: linesOf(readFileSync(join(ROOT, FILE), 'utf8')), where: (line) => `${FILE} ${line}` };
    const found = problems(D3, file);
    if (!found.length) console.log(`${FILE}: ${withCommas(file.lines.length)} lines, the same as D.3 (plan.md ${BLOCK.first} to ${BLOCK.first + BLOCK.lines.length - 1}).`);
    expect(found).toEqual([]);
  });

  it.runIf(!HAS_FILE)('NOT RUN: the comparison with D.3, because src/site/parts/parts.css does not exist yet', () => {
    console.warn(`NOT RUN: ${FILE} beside the block of D.3 that gives it, because the file does not exist yet. Task 1.6 makes it. Until then a check reads the block of D.3 itself, so there is no copy to compare.`);
  });
});

// What follows proves that the comparison can fail, as vision.md asks of every check. Each fault is put into a copy of
// the lines of D.3, in memory, so the plan's own text is never touched.

/** A copy of the lines of D.3, read where the file would be. */
const copyOf = (lines: string[]): Text => ({ name: 'The copy', it: 'the copy', lines, where: (line) => `the copy ${line}` });

/** The first line of the stylesheet of D.3 that matches `pattern`, and where it is. It stops when no line does, so a fault is never planted in a line that is not there. */
function lineMatching(pattern: RegExp): Line {
  const at = D3.lines.findIndex((line) => pattern.test(line));
  if (at === -1) throw new Error(`No line of the stylesheet of D.3 matches ${pattern}.`);
  return { at: at + 1, text: D3.lines[at]! };
}

/** The lines of D.3 without their line `gone`. It stops when nothing was taken out, so a fault that was not planted is never passed off as one. */
function without(gone: Line): string[] {
  const out = D3.lines.filter((_, at) => at !== gone.at - 1);
  expect(out).toHaveLength(D3.lines.length - 1);
  return out;
}

/** The first line of what the check says of a copy that lacks `lacking` lines and holds `extra` lines D.3 does not give. */
const says = (lacking: number, extra: number): string =>
  `The copy is not the text of ${D3.name}: the copy lacks ${withCommas(lacking)} of the ${withCommas(D3.lines.length)} lines, and holds ${withCommas(extra)} lines D.3 does not give.`;

describe('the same comparison on a copy of the stylesheet of D.3 with a fault put into it', () => {
  it('reports a rule the copy lacks, and nothing else', () => {
    // The fault of issue #106: D.3 gained a rule after the copy was made.
    const rule = lineMatching(/\{[^{}]*\}$/);
    expect(problems(D3, copyOf(without(rule)))).toEqual([says(1, 0), 'D.3 gives, and the copy lacks:', `  ${D3.where(rule.at)}: ${rule.text}`]);
  });

  it('reports a line the copy changed, once as lacking and once as held', () => {
    // The fault of the three border lines: D.3 changed a line after the copy was made, and the copy keeps the old one.
    const declaration = lineMatching(/^ +[\w-]+: [^;]+;$/);
    const changed = declaration.text.replace(/: .*;$/, ': var(--line);');
    expect(changed).not.toBe(declaration.text);
    const copy = copyOf(D3.lines.map((line, at) => (at === declaration.at - 1 ? changed : line)));
    expect(problems(D3, copy)).toEqual([
      says(1, 1),
      'D.3 gives, and the copy lacks:',
      `  ${D3.where(declaration.at)}: ${declaration.text}`,
      'The copy holds, and D.3 does not give:',
      `  the copy ${declaration.at}: ${changed}`,
    ]);
  });

  it('reports a line the copy holds that D.3 does not give', () => {
    // A rule written into the copy alone: the plan no longer says what a page draws.
    const added = '.ui-field select { width: 100%; }';
    expect(problems(D3, copyOf([...D3.lines, added]))).toEqual([
      says(0, 1),
      'The copy holds, and D.3 does not give:',
      `  the copy ${D3.lines.length + 1}: ${added}`,
    ]);
  });

  it('reports a comment the copy lacks, so a copy is held to every line of D.3 and not only to its rules', () => {
    const comment = lineMatching(/^\/\*/);
    expect(problems(D3, copyOf(without(comment)))).toEqual([says(1, 0), 'D.3 gives, and the copy lacks:', `  ${D3.where(comment.at)}: ${comment.text}`]);
  });

  it('reports a line the copy holds in another place, though both hold the same lines', () => {
    const first = lineMatching(/^\.ui-section-heading /);
    const second = lineMatching(/^\.ui-heading /);
    expect(second.at).toBe(first.at + 1);
    const copy = copyOf(D3.lines.map((line, at) => (at === first.at - 1 ? second.text : at === second.at - 1 ? first.text : line)));
    expect([...copy.lines].sort()).toEqual([...D3.lines].sort());
    expect(problems(D3, copy)).toEqual([
      says(1, 1),
      'D.3 gives, and the copy lacks:',
      `  ${D3.where(first.at)}: ${first.text}`,
      'The copy holds, and D.3 does not give:',
      `  the copy ${second.at}: ${first.text}`,
    ]);
  });

  it('reports nothing for a copy that is the stylesheet of D.3 as it is', () => {
    expect(problems(D3, copyOf([...D3.lines]))).toEqual([]);
  });
});
