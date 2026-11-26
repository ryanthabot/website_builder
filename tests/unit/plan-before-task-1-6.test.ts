import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLOUR_ROLES, alphaSteps } from '../../src/site/tokens/roles';

/**
 * plan.md gives its code as blocks in its text, and each task says which files it changes. Before Task 1.6 is built
 * from the plan, this holds it to three corrections that issue #36 asked for and that running the plan's code does not
 * show:
 *
 * - Every see-through step that a stylesheet of the plan leans on, in any code block of the plan, is made by
 *   `alphaSteps()`. The steps below 10 are written with two digits, `--ink-05` and `--ink-08`, as the stylesheets
 *   write them. Appendix C.2 and `src/site/tokens/roles.ts` are one text.
 * - Task 1.15 changes only files that were made before it. The `NavLinks` part is in `src/site/parts/index.tsx`.
 * - Task 1.15 adds nothing to `RenderContext`: `href` is in the contract from Task 1.6 on.
 *
 * The fourth correction, the `Photo` part, is held by the plan's own test of the part, which the test of Tasks 1.6
 * to 1.9 runs.
 *
 * The other tests of the plan copy its code and run it. These read what the plan says. A section is found by its
 * heading and a file by the line that names it, never by line number, so that editing the plan does not break this.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** Where a heading is in the plan, counted from 0. */
function atOf(heading: RegExp): number {
  const at = PLAN.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  return at;
}

/** One section of the plan: from a heading to the next heading of the same or a higher level. */
function section(heading: RegExp): string[] {
  const start = atOf(heading);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  return PLAN.slice(start, end === -1 ? undefined : end);
}

/** The lines of the plan from one heading up to another. */
const between = (from: RegExp, to: RegExp): string[] => PLAN.slice(atOf(from), atOf(to));

/** A fenced block of a run of lines: what language it names, what is inside it, and the nearest line above that says something. */
type Block = { lang: string; body: string[]; before: string };

function blocks(lines: string[]): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < lines.length && !lines[close]!.startsWith(open[1]!); close++) body.push(lines[close]!);
    let above = at - 1;
    while (above >= 0 && lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, before: above === -1 ? '' : lines[above]! });
    at = close;
  }
  return out;
}

/** Every word in backticks on a run of lines. */
const quoted = (lines: string[]): string[] => lines.flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!));

/** A path in backticks on a line: the first one, as in "`src/site/parts/parts.css`: …" above a block of the plan. */
const pathNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[^`\s]+|[\w.-]+\.[a-z]+)`/.exec(line)?.[1];

/**
 * Whether a word in backticks names a file: a path, which always has a slash, or a bare name with an ending a file of
 * this project has. "`href`", "`ctx.href`" and "E.5" name none.
 */
const isFile = (word: string | undefined): word is string =>
  word !== undefined &&
  /^[\w./@*<>-]+$/.test(word) &&
  (word.includes('/') || /\.(ts|tsx|js|mjs|cjs|json|jsonc|css|html|xml|md|txt|yml|yaml|svg|webp|woff2?)$/.test(word));

// The see-through steps.

/** Every see-through step that a line leans on, as `var(--ink-05)`, with the line it is on, counted from 1. */
function stepsUsed(lines: string[]): { line: number; name: string }[] {
  const out: { line: number; name: string }[] = [];
  lines.forEach((text, at) => {
    for (const [, name] of text.matchAll(/var\(\s*(--[a-z-]+-\d+)\s*[,)]/g)) {
      const role = name!.slice(2, name!.lastIndexOf('-'));
      if ((COLOUR_ROLES as readonly string[]).includes(role)) out.push({ line: at + 1, name: name! });
    }
  });
  return out;
}

/** The steps that are not in a set of names, each as "plan.md line 1234: var(--ink-05)". */
const notMade = (used: { line: number; name: string }[], defined: Set<string>): string[] =>
  used.filter((step) => !defined.has(step.name)).map((step) => `plan.md line ${step.line}: var(${step.name})`);

/**
 * A line of a test that pairs a stylesheet with the message the stylesheet check must refuse it with: a known-bad
 * example. Such a line may name a step that nothing makes, because it says that the step must be refused (issue #44).
 */
const isKnownBad = (line: string): boolean => /\[\s*(['"`])[^'"`]*\1\s*,\s*\/[^\n]*?\/[a-z]*\s*\]/.test(line);

/** Every code block of the plan, of any language: the lines inside it, and the line its first line is on, counted from 1. */
function codeBlocks(lines: string[] = PLAN): { at: number; lines: string[] }[] {
  const out: { at: number; lines: string[] }[] = [];
  for (let at = 0; at < lines.length; at++) {
    const open = /^(`{3,}|~{3,})\S*\s*$/.exec(lines[at]!);
    if (!open) continue;
    const end = lines.findIndex((line, i) => i > at && line.startsWith(open[1]!));
    if (end === -1) throw new Error(`A code block of plan.md is not closed: ${lines[at]}.`);
    out.push({ at: at + 2, lines: lines.slice(at + 1, end) });
    at = end;
  }
  return out;
}

/**
 * Every see-through step that the plan leans on, with its line in plan.md. Every code block is read, a block of CSS, a
 * TSX string and a block of HTML alike. Only a known-bad example of a test is left out (issue #44, issue #59).
 */
function stepsLeanedOn(lines: string[] = PLAN): { line: number; name: string }[] {
  return codeBlocks(lines).flatMap((block) =>
    stepsUsed(block.lines)
      .filter((step) => !isKnownBad(block.lines[step.line - 1]!))
      .map((step) => ({ ...step, line: block.at + step.line - 1 })),
  );
}

const DEFINED = new Set(Object.keys(alphaSteps()));

// Task 1.15.

const TASK_1_15 = /^### Task 1\.15: /;

/** Every file the plan gives before Task 1.15. */
function madeBefore(): string[] {
  // Part 1 up to Task 1.15, with the code that Tasks 1.2 to 1.14 copy from Appendices A to H and from K. The other
  // appendices come too late to be made by then: N is Task 1.15's own, M is Task 1.16's, L is Stage 2's, O is Stage 3's,
  // and I and J are Stage 4's.
  const lines = [
    ...between(/^## Part 1: /, TASK_1_15),
    ...between(/^## Appendix A: /, /^## Appendix I: /),
    ...between(/^## Appendix K: /, /^## Appendix L: /),
  ];
  const listed = quoted(lines.filter((line) => /^- (Create|Test): /.test(line)));
  const copied = blocks(lines).map((block) => pathNamed(block.before));
  return [...new Set([...listed, ...copied])].filter(isFile);
}

/** The paths on the "Modify" lines of a task, those of its tests included. */
const filesModified = (task: string[]): string[] => quoted(task.filter((line) => /^- Modify( tests)?: /.test(line))).filter(isFile);

/** Whether an entry of a list stands for a file: itself, or one of the files a `*` or a `<name>` in it stands for. */
function standsFor(entry: string, file: string): boolean {
  const pattern = entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\\*', '[^/]*').replace(/<[^>]*>/g, '[^/]*');
  return new RegExp(`^${pattern}$`).test(file);
}

const fromRoot = (file: string): boolean => /^(src|tests|scripts|public)\//.test(file);

/**
 * The files on the "Modify" lines of a task that were not made before Task 1.15.
 * A path from the root of the project must be a file the plan gives. A short name is the end of one of them, or the
 * bare name of one, because one list writes "…, `head.ts`" for a file beside the path before it, and another writes
 * "`src/site/generator/guides/README.md`, `SETUP-GUIDE.md`".
 */
const notMadeBefore = (task: string[], made: string[]): string[] =>
  filesModified(task).filter(
    (file) =>
      !made.some(
        (entry) =>
          standsFor(entry, file) ||
          (!fromRoot(file) && (entry.endsWith(`/${file}`) || entry === file.slice(file.lastIndexOf('/') + 1))),
      ),
  );

/** The lines of a task that speak of `RenderContext`. */
const speaksOfRenderContext = (task: string[]): string[] => task.filter((line) => line.includes('RenderContext'));

describe('the see-through steps of the plan', () => {
  it('are made by alphaSteps() for every step its code blocks lean on', () => {
    const leanedOn = stepsLeanedOn();
    expect(notMade(leanedOn, DEFINED)).toEqual([]);
    // Each one is found where it is in plan.md, so a report says the line.
    for (const step of leanedOn) expect(PLAN[step.line - 1], `${step.name}`).toContain(`var(${step.name})`);
    // The check looked: these are the two that the stylesheets write with two digits and roles.ts wrote with one.
    expect(leanedOn.map((step) => step.name)).toEqual(expect.arrayContaining(['--ink-05', '--ink-08']));
  });

  it('are made the same way in Appendix C.2 and in roles.ts, which are one text', () => {
    const block = blocks(section(/^### C\.2 /)).find((one) => one.lang === 'ts');
    const onDisk = readFileSync(join(ROOT, 'src/site/tokens/roles.ts'), 'utf8').replaceAll('\r\n', '\n');
    expect(block && `${block.body.join('\n')}\n`).toBe(onDisk);
  });
});

describe('Task 1.15 of the plan', () => {
  it('names on its "Modify" lines only files that were made before it, and the file that NavLinks is in', () => {
    // Appendix D.3 gives the shared parts in one file, and `NavLinks` is one of them.
    const parts = blocks(section(/^### D\.3 /)).find((block) => block.body.some((line) => line.startsWith('export function NavLinks')));
    const file = parts ? pathNamed(parts.before) : undefined;
    expect(file).toBe('src/site/parts/index.tsx');
    expect(notMadeBefore(section(TASK_1_15), madeBefore())).toEqual([]);
    expect(filesModified(section(TASK_1_15))).toContain(file);
  });

  it('leaves RenderContext alone, because Task 1.6 already made href part of it', () => {
    // The premise: Task 1.6 creates src/site/contract/section.ts, and the block it copies has href.
    const made = quoted(section(/^### Task 1\.6: /).filter((line) => /^- Create: /.test(line)));
    const contract = blocks(section(/^### E\.1 /)).find((block) => block.lang === 'ts');
    expect(made).toContain('src/site/contract/section.ts');
    expect(contract && contract.body.join('\n')).toMatch(/export interface RenderContext \{[^}]*\bhref: \(target: string\) => string;/);
    // So nothing in Task 1.15 adds to it, and no test changes because of it.
    expect(speaksOfRenderContext(section(TASK_1_15))).toEqual([]);
  });
});

// What follows proves that the checks above can fail, as vision.md asks of every check. Each example is the fault
// issue #36 found, given to the check on its own.

describe('the same checks on the faults of issue #36', () => {
  it('report a stylesheet that leans on a step that is not made', () => {
    // The small shadow of the Sunlit theme. With the steps as roles.ts wrote them before #36, one below 10 has one
    // digit. So the first colour of the shadow is made by nothing, and the second is made.
    const shadow = ['  --shadow-sm: 0 1px 2px var(--ink-05), 0 8px 24px -12px var(--ink-18);'];
    const asBefore = new Set([...DEFINED].map((name) => name.replace(/-0(\d)$/, '-$1')));
    expect(notMade(stepsUsed(shadow), asBefore)).toEqual(['plan.md line 1: var(--ink-05)']);
    // A step that is not in the set at all is told apart from one that is.
    expect(notMade(stepsUsed(['a { color: var(--bg-99); }', 'a { color: var(--bg-90); }']), DEFINED)).toEqual(['plan.md line 1: var(--bg-99)']);
  });

  it('report a file on a "Modify" line of Task 1.15 that no earlier task makes', () => {
    const made = madeBefore();
    expect(notMadeBefore(['- Modify: `src/site/parts/index.tsx`, `src/site/parts/NavLinks.tsx`'], made)).toEqual([
      'src/site/parts/NavLinks.tsx',
    ]);
    // A file made earlier is found by its path, and by a short name: beside a path, and beside a bare name.
    expect(
      notMadeBefore(['- Modify: `src/site/parts/index.tsx`, `head.ts`, `guides/README.md`, `guides/SETUP-GUIDE.md`'], made),
    ).toEqual([]);
    // A word with a dot that is not a file is not taken for one.
    expect(notMadeBefore(['- Modify: `src/site/parts/index.tsx` (its links go through `ctx.href`)'], made)).toEqual([]);
  });

  it('report a line of Task 1.15 that says RenderContext gains a field', () => {
    const line = '- Modify: `src/site/contract/section.ts` (`RenderContext` gains `href`)';
    expect(speaksOfRenderContext([line])).toEqual([line]);
  });
});

// The reading of the steps reads every code block of the plan, and not the blocks of CSS only (issue #59). What follows
// proves it on a scratch copy, and proves that it can fail.

describe('the see-through steps of the plan, in every code block', () => {
  it('report a step that nothing makes, written in a TSX string and in a block of HTML, and leave out only a known-bad example of a test', () => {
    // A scratch copy of plan.md with a layout, a page and a line of a test added at its end. The line of the test pairs
    // a stylesheet with the message it must be refused with, which makes it a known-bad example.
    const first = PLAN.length + 1;
    const scratch = [
      ...PLAN,
      '```tsx',
      '<p class="ui-note" style="color:var(--ink-5)">Open late</p>',
      '```',
      '```html',
      '<span style="color: var(--ink-07)"></span>',
      '```',
      '```ts',
      "      ['.s-faq-1 { color: var(--ink-99); }', /unknown token/],",
      '```',
    ];
    expect(notMade(stepsLeanedOn(scratch), DEFINED)).toEqual([
      `plan.md line ${first + 1}: var(--ink-5)`,
      `plan.md line ${first + 4}: var(--ink-07)`,
    ]);
  });
});
