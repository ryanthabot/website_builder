import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readPlan, section, type Part, type Plan } from './plan-read';

/**
 * Issue #147. `scripts/plan.mjs` prints the parts of plan.md that a brief names: `list`, every heading with its line
 * and its size; `show`, whole sections. Where a section ends is the rule of plan-read.ts, written once more in the
 * script in plain JavaScript, because a script cannot import the TypeScript of the tests. So everything here is read
 * through the reader, and what it gives is what the tool must print, heading by heading, on the real plan.
 */

/** The root of the repository: the tool reads the plan of the tree it is in. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** The tool, run once. */
const run = (...args: string[]) => spawnSync(process.execPath, ['scripts/plan.mjs', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** A pattern for the whole of one line, and no other. */
const exact = (line: string): RegExp => new RegExp(`^${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

/** One heading of a plan: where its line is, counted from 0, and the section the reader gives it. */
type Heading = { at: number; part: Part };

/** The section the reader gives to a line, or null where the reader throws: the line is inside a fenced block, or names no heading. */
function sectionOfLine(plan: Plan, line: string): Part | null {
  try {
    return section(plan, exact(line));
  } catch {
    return null;
  }
}

/**
 * Every heading of a plan as the reader finds it: each line that starts with a `#` which `section()`, asked for the
 * whole of it, returns, with the section it gives. A line that only looks like a heading, inside a fenced block, names
 * no heading for the reader, so it is left out here as the tool must leave it out.
 */
const headings = (plan: Plan): Heading[] =>
  plan.flatMap((line, at) => {
    const part = sectionOfLine(plan, line);
    return /^#+ /.test(line) && part?.at === at ? [{ at, part }] : [];
  });

/** A heading's text without its hashes, as the tool prints it. */
const textOf = (one: Heading): string => one.part.lines[0]!.replace(/^#+ /, '');

/** A heading as `list` names it: its line right-aligned in six, the number of lines of its section in three, and its text. */
const row = (one: Heading): string => `${String(one.at + 1).padStart(6)}  ${String(one.part.lines.length).padStart(3)}  ${textOf(one)}`;

/** The lines of a section as the tool prints them: each on its own line, and a line break after the last. */
const printed = (part: Part): string => `${part.lines.join('\n')}\n`;

/**
 * Whether `id` is a whole word of a text, which is how an id names a heading: what comes before it and after it is not
 * a word character. So `1.1` is in `Task 1.1: ...`, and is not the start of `Task 1.10: ...`.
 */
function wholeWord(id: string, text: string): boolean {
  const found = [...text.matchAll(new RegExp(id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))];
  return found.some(({ index }) => !/\w/.test(text[index - 1] ?? '') && !/\w/.test(text[index + id.length] ?? ''));
}

describe('scripts/plan.mjs', () => {
  const plan = readPlan();
  const heads = headings(plan);

  it('lists every heading of plan.md with its line and the number of lines of its section, and nothing else', () => {
    // The premises of the helper: the plan has headings, and no two of them share a text, so each names one section.
    expect(heads.length).toBeGreaterThan(0);
    expect(new Set(heads.map(textOf)).size).toBe(heads.length);
    const ran = run('list');
    expect(ran.status).toBe(0);
    expect(ran.stderr).toBe('');
    expect(ran.stdout.trimEnd().split('\n')).toHaveLength(heads.length);
    expect(ran.stdout).toBe(`${heads.map(row).join('\n')}\n`);
  });

  it('shows a section whole, from its heading to before the next heading of the same or a higher level, and several in the order asked for', () => {
    const one = section(plan, /^### Task 1\.9: /);
    const four = section(plan, /^### E\.4 /);
    const last = section(plan, /^### Task 1\.16: /);
    // What the plan holds: Task 1.9 and E.4 are each ended by a heading of their own level, and Task 1.16, the last
    // task of Part 1, by a heading of a higher level.
    expect(plan[one.at + one.lines.length]).toMatch(/^### Task 1\.10: /);
    expect(plan[four.at + four.lines.length]).toMatch(/^### E\.5 /);
    expect(plan[last.at + last.lines.length]).toMatch(/^## Part 2: /);
    const alone = run('show', '1.9');
    expect(alone.status).toBe(0);
    expect(alone.stderr).toBe('');
    expect(alone.stdout).toBe(printed(one));
    const both = run('show', '1.9', 'E.4');
    expect(both.status).toBe(0);
    expect(both.stdout).toBe(printed(one) + printed(four));
    expect(run('show', '1.16').stdout).toBe(printed(last));
  });

  it('refuses an id that names no heading, or more than one, with candidates on stderr and nothing on stdout', () => {
    // What the plan holds: `9.9` is in no heading, and `1` is a whole word of more than one.
    expect(heads.filter((one) => wholeWord('9.9', textOf(one)))).toEqual([]);
    const candidates = heads.filter((one) => wholeWord('1', textOf(one)));
    expect(candidates.length).toBeGreaterThan(1);
    /** The headings that a stderr names, in its order: each line of it that is a heading, as `list` names it. */
    const named = (stderr: string): Heading[] => stderr.split('\n').flatMap((line) => heads.filter((one) => row(one) === line));
    const unknown = run('show', '9.9');
    expect(unknown.status).toBe(2);
    expect(unknown.stdout).toBe('');
    expect(unknown.stderr).toContain('"9.9"');
    // The nearest ten headings, the first of them one character from the id.
    expect(named(unknown.stderr)).toHaveLength(10);
    expect(named(unknown.stderr)[0]?.part.lines[0]).toMatch(/^### Task 1\.9: /);
    const ambiguous = run('show', '1');
    expect(ambiguous.status).toBe(2);
    expect(ambiguous.stdout).toBe('');
    expect(named(ambiguous.stderr)).toEqual(candidates);
    // A good id before a wrong one prints nothing either: every id is resolved before a line is printed.
    const mixed = run('show', '1.9', '9.9');
    expect(mixed.status).toBe(2);
    expect(mixed.stdout).toBe('');
    // An id is a whole word: `1.1` is Task 1.1, and not the start of Task 1.10.
    expect(run('show', '1.1').stdout).toBe(printed(section(plan, /^### Task 1\.1: /)));
    expect(run('show', '1.10').stdout).toBe(printed(section(plan, /^### Task 1\.10: /)));
  });

  it('prints, for every heading of plan.md, the section the reader gives: from the same line to the same line', () => {
    // Asked for from the last heading to the first, so that a section printed wrong can take no line from the section
    // asked for after it, and give none to the one before.
    const asked = [...heads].reverse();
    const ran = run('show', ...asked.map(textOf));
    expect(ran.status).toBe(0);
    expect(ran.stderr).toBe('');
    const lines = ran.stdout.split('\n');
    // The line break after the last line makes one empty string more.
    expect(lines.pop()).toBe('');
    let at = 0;
    for (const one of asked) {
      expect(lines.slice(at, at + one.part.lines.length), textOf(one)).toEqual(one.part.lines);
      at += one.part.lines.length;
    }
    expect(lines).toHaveLength(at);
  });
});
