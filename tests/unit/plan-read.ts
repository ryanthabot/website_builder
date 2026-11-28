import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * How the tests of the plan read plan.md. The plan gives its code and its tests as blocks in its text, and a section
 * is found by its heading and a block by the line that names it, never by line number, so that editing the plan does
 * not break a test. Every function takes the lines it reads, so that a scratch copy of the plan can be checked too.
 */

/** The lines of plan.md. */
export type Plan = string[];

export const readPlan = (): Plan => readFileSync(join(process.cwd(), 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** The line that opens a fenced block: three or more backticks or three or more tildes, then the language it names, or nothing. */
const FENCE = /^(`{3,}|~{3,})(\S*)\s*$/;

/**
 * Whether each line of a plan is inside a fenced block, its two fences included. A line that looks like a heading
 * there is not one: it is what the block shows. A block that is never closed runs on to the end of the plan.
 */
function fenced(plan: Plan): boolean[] {
  const inside = plan.map(() => false);
  for (let at = 0; at < plan.length; at++) {
    const open = FENCE.exec(plan[at]!);
    if (!open) continue;
    let close = at + 1;
    for (; close < plan.length && !plan[close]!.startsWith(open[1]!); close++);
    inside.fill(true, at, Math.min(close + 1, plan.length));
    at = close;
  }
  return inside;
}

/** A run of lines of the plan. `at` is where the first line is, counted from 0. */
export type Part = { at: number; lines: string[] };

/**
 * One section of the plan: from a heading to before the next heading of the same or a higher level. That is how
 * Markdown ends a section, so a deeper heading is part of the section it is in: a `##` holds the `###` sections under
 * it, and the last `###` of a part ends at the `##` that follows it. A heading inside a fenced block is not a heading,
 * so a section is neither ended nor begun by one. A section that no heading ends runs on to the end of the plan.
 */
export function section(plan: Plan, heading: RegExp): Part {
  const inside = fenced(plan);
  const at = plan.findIndex((line, i) => !inside[i] && heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const own = levelOf(plan[at]!);
  // A pattern that matches a line that is not a heading names no section. Reading on from it would lend the test
  // every block below, so it is refused, as a heading that is not there is.
  if (own === 0) throw new Error(`plan.md line ${at + 1} matches ${heading} and is not a heading: ${plan[at]}`);
  const end = plan.findIndex((line, i) => i > at && !inside[i] && levelOf(line) > 0 && levelOf(line) <= own);
  return { at, lines: plan.slice(at, end === -1 ? undefined : end) };
}

/** A fenced block: what language it names, what is inside it, and the nearest line above that says something. */
export type Block = { lang: string; body: string[]; line: number; before: string };

/** The fenced blocks of a section, in the order the plan has them. `line` is where the first line inside is, counted from 1. */
export function blocks(part: Part): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = FENCE.exec(part.lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close]!.startsWith(open[1]!); close++) body.push(part.lines[close]!);
    if (close === part.lines.length) throw new Error(`A code block of plan.md is not closed: ${part.lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && part.lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above]! });
    at = close;
  }
  return out;
}

/** The one block of a section whose line above it matches `named`. */
export function block(plan: Plan, heading: RegExp, named: RegExp): Block {
  const found = blocks(section(plan, heading)).find((one) => named.test(one.before));
  if (!found) throw new Error(`plan.md has no block under ${heading} whose line above matches ${named}.`);
  return found;
}

/**
 * The lines of a section that are outside every fenced block: its prose, each with the line of the plan it is on,
 * counted from 1. A reading of what a task says reads these, and never the code the task gives.
 */
export function prose(part: Part): { line: number; text: string }[] {
  const inside = new Set<number>();
  for (const one of blocks(part)) for (let at = one.line - 1; at <= one.line + one.body.length; at++) inside.add(at);
  return part.lines.flatMap((text, at) => (inside.has(part.at + at + 1) ? [] : [{ line: part.at + at + 1, text }]));
}

/** The blocks of one language under a heading of the plan, in the order the plan has them. */
export function blocksIn(plan: Plan, heading: RegExp, lang: string): Block[] {
  return blocks(section(plan, heading)).filter((one) => one.lang === lang);
}

/** The first block of one language under a heading of the plan. It throws when the plan gives none there. */
export function firstBlock(plan: Plan, heading: RegExp, lang: string): Block {
  const first = blocksIn(plan, heading, lang)[0];
  if (!first) throw new Error(`plan.md gives no ${lang} block under ${heading}.`);
  return first;
}

/** The rows of a Markdown table of a section, each as its cells. The header and the line of dashes are left out. */
export function table(part: Part, header: RegExp): string[][] {
  const at = part.lines.findIndex((line) => header.test(line));
  if (at === -1) throw new Error(`plan.md has no table under ${part.lines[0]} whose header is ${header}.`);
  const rows: string[][] = [];
  for (const line of part.lines.slice(at + 1)) {
    if (!line.startsWith('|')) break;
    rows.push(line.slice(1, -1).split('|').map((cell) => cell.trim()));
  }
  return rows.slice(1);
}

/** Every code block of the plan, of any language: the lines inside it, and the line its first line is on, counted from 1. */
export function codeBlocks(plan: Plan): { at: number; lines: string[] }[] {
  const out: { at: number; lines: string[] }[] = [];
  for (let at = 0; at < plan.length; at++) {
    const open = FENCE.exec(plan[at]!);
    if (!open) continue;
    const end = plan.findIndex((line, i) => i > at && line.startsWith(open[1]!));
    if (end === -1) throw new Error(`A code block of plan.md is not closed: ${plan[at]}.`);
    out.push({ at: at + 2, lines: plan.slice(at + 1, end) });
    at = end;
  }
  return out;
}

/** The tests of a test file the plan gives: each `it(` or `test(` with its lines, up to the next one. */
export function testsOf(file: Block): { name: string; lines: string[] }[] {
  const out: { name: string; lines: string[] }[] = [];
  for (const line of file.body) {
    if (/^\s*(it|test)\(/.test(line)) out.push({ name: line.trim(), lines: [] });
    else if (out.length) out.at(-1)!.lines.push(line);
  }
  return out;
}

/** A line of a section, or of a block, of the plan, as a report names it. */
export const inPart = (part: Part, at: number, text: string): string => `plan.md line ${part.at + at + 1}: ${text.trim()}`;
export const inBlock = (one: Block, at: number): string => `plan.md line ${one.line + at}: ${one.body[at]!.trim()}`;

/** The error code an answer of Appendix H gives, or "ok" when the answer is a success. */
export const codeOf = (answer: string | undefined): string => /error: "([a-z-]+)"/.exec(answer ?? '')?.[1] ?? 'ok';

/** A change to one line of a plan, or to the lines from one up to another. `to` is what replaces them. */
export type Edit = { from: string | RegExp; to: string | ((line: string) => string); until?: string };

/**
 * A copy of a plan with edits applied. A line is found by what it includes, or by a pattern read against the whole
 * line, and must be the only one that matches, so an edit can never land somewhere else. The lines changed run from
 * that one to the next whose text, without its indentation, is `until`. It throws when a line is not found: a fault
 * that was not planted is reported, never passed over.
 */
export function edited(plan: Plan, edits: Edit[]): Plan {
  const out = [...plan];
  for (const { from, to, until } of edits) {
    const found = out.flatMap((line, at) => ((typeof from === 'string' ? line.includes(from) : from.test(line)) ? [at] : []));
    if (found.length !== 1) throw new Error(`"${from}" is on ${found.length} lines of the plan, not on one.`);
    const start = found[0]!;
    let end = start;
    if (until) {
      end = out.findIndex((line, at) => at >= start && line.trim() === until);
      if (end === -1) throw new Error(`No line from "${from}" is "${until}".`);
    }
    const text = typeof to === 'string' ? to : to(out[start]!);
    out.splice(start, end - start + 1, ...text.split('\n').filter((line, at, all) => !(at === all.length - 1 && line === '')));
  }
  return out;
}
