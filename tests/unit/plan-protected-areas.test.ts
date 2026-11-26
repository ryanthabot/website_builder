import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { edited, readPlan, section, type Plan } from './plan-read';

const ROOT = process.cwd();

// Issue #74. On 2026-11-25 the owner cut the protected areas of `vision.md` down to one short list (commit 9a29b59)
// and wrote that everything else is merged by the factory on its own review, CI and tests. `plan.md` was not changed
// with it. The header of a task has a part that opens with "**Protected:**" and says what goes to the owner's inbox.
// In 13 lines that part named 36 paths that the vision no longer protects, and the header of Task 1.11 named
// everything the task makes. A builder reads the header first, and 0.6 says "Stop and report when ... A protected
// area needs a change". Issue #74 changed those lines. This holds them to the vision from now on.
//
// On a line of the plan that has `**Protected:**`, every path in backticks after those words must be one that the
// Protected areas of `vision.md` name in backticks. The other way round, three headers keep naming a path the vision
// still names. Both files are read where the text is: the vision's section is found by its heading, and its list is
// read line by line. So the checks take the protected paths from the vision and from nowhere else, and when the
// owner changes the list, a line of the plan that says the opposite is reported.
//
// What this does not hold, and a person reads it: a "Protected" part that names an act in words and no path, and a
// sentence of the plan that calls something a protected area without the words `**Protected:**`. Of those, 0.3
// rule 6 and 0.6 defer to the vision, and the two sentences that call the blog protected say what is still true.

const PLAN = readPlan();
const VISION = readFileSync(join(ROOT, 'vision.md'), 'utf8').split(/\r?\n/);

// ---- reading both files ----

/** The heading of one task of the plan: "### Task 3.9: ...". */
const headingOf = (task: string): RegExp => new RegExp(`^### Task ${task.replaceAll('.', String.raw`\.`)}: `);

/** Every word in backticks on a line. */
const quoted = (line: string): string[] => [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/**
 * The lines of the Protected areas of a vision, from that heading to before the next heading. The section opens
 * with "Paths (globs in backticks) and topics", and each of the two is one line of the list that follows.
 */
function protectedAreas(vision: string[]): string[] {
  const start = vision.findIndex((line) => /^## Protected areas\s*$/.test(line));
  if (start === -1) throw new Error('vision.md has no heading "## Protected areas".');
  const end = vision.findIndex((line, at) => at > start && levelOf(line) >= levelOf(vision[start]!));
  return vision.slice(start + 1, end === -1 ? undefined : end);
}

/**
 * The paths that the Protected areas of a vision name in backticks. Only the list is read: prose around it may name
 * a file without making it a protected area.
 */
function protectedPaths(vision: string[]): string[] {
  return protectedAreas(vision).filter((line) => line.startsWith('- ')).flatMap(quoted);
}

/**
 * Whether a word in backticks is a path, as the list writes paths. A path has a slash in it, or a `*` that stands
 * for any name, or it begins with a dot, or it is the name of a file with its ending. "`draft: true`" and "`4.1`"
 * are not paths, so a header may say them after "**Protected:**".
 */
const isPath = (word: string): boolean =>
  word.includes('/') || word.includes('*') || word.startsWith('.') || /\S\.[a-z]+$/i.test(word);

/** The words on a line of the plan that open the part about what goes to the owner's inbox. */
const PROTECTED = '**Protected:**';

/** Every word in backticks after `**Protected:**` on a line. A line without those words gives none. */
const afterProtected = (line: string): string[] =>
  line.includes(PROTECTED) ? quoted(line.slice(line.indexOf(PROTECTED) + PROTECTED.length)) : [];

/** The first line of a task of the plan, after its heading, that has `**Protected:**`. A task without one gives nothing. */
const protectedLine = (plan: Plan, task: string): string | undefined =>
  section(plan, headingOf(task)).lines.slice(1).find((line) => line.includes(PROTECTED));

// ---- the checks ----

/**
 * Every path that the plan calls protected and the vision does not name: on each line of the plan that has
 * `**Protected:**`, every path in backticks after those words that is not in the Protected areas of the vision.
 * Each is given as "plan.md line 202: `package.json`", so that a report can say the line.
 */
function notNamed(plan: Plan, vision: string[]): string[] {
  const named = new Set(protectedPaths(vision));
  return plan.flatMap((line, at) =>
    afterProtected(line)
      .filter((word) => isPath(word) && !named.has(word))
      .map((word) => `plan.md line ${at + 1}: \`${word}\``),
  );
}

/**
 * The tasks whose header named a path that the vision still protected after 2026-11-25, and that path
 * (issue #74, step 2). The owner's details are in `content/site.ts`, which Task 3.9 makes and Task 3.11 changes.
 * The owner's posts are in `content/blog/**`, which Task 3.10 reads.
 */
const KEPT: readonly (readonly [string, string])[] = [
  ['3.9', 'content/site.ts'],
  ['3.10', 'content/blog/**'],
  ['3.11', 'content/site.ts'],
];

/**
 * The paths of the list above that a header no longer names while the vision still names them, each as
 * "Task 3.10: `content/blog/**`". The vision leads: when the owner takes a path out of its list, no header has to
 * name it any more, and the first check asks a header that still does to let it go.
 */
function noLongerNamed(plan: Plan, vision: string[]): string[] {
  const named = new Set(protectedPaths(vision));
  return KEPT.filter(([, path]) => named.has(path)).flatMap(([task, path]) => {
    const line = protectedLine(plan, task);
    return line && afterProtected(line).includes(path) ? [] : [`Task ${task}: \`${path}\``];
  });
}

describe('the "Protected" part of a line of plan.md', () => {
  it('names only paths that the Protected areas of vision.md name in backticks', () => {
    expect(
      notNamed(PLAN, VISION),
      'plan.md calls these paths protected, and the Protected areas of vision.md do not name them. The owner cut '
        + 'that list down on 2026-11-25: the factory merges everything else on its own review, CI and tests, so a line '
        + 'of the plan must not send that work to the owner\'s inbox.',
    ).toEqual([]);
  });

  it('keeps naming the paths the vision still protects, in the three tasks that are about one', () => {
    expect(
      noLongerNamed(PLAN, VISION),
      'These headers of plan.md no longer say that a path the vision still protects goes to the owner\'s inbox.',
    ).toEqual([]);
  });

  it('reads every path of that list as a path', () => {
    // A path of the list that isPath() does not know is one the first check cannot see: if the owner takes it out
    // of the list one day and a header still names it, nothing is reported. So this fails first, when the list
    // names such a path, and the reading of a path is widened then. The list is the owner's.
    const named = protectedPaths(VISION);
    expect(named.length).toBeGreaterThan(0);
    for (const path of named) expect(isPath(path), `"${path}"`).toBe(true);
  });

  it('reads a path by its spelling, so that a header may say other words in backticks', () => {
    const paths = [
      'package.json', 'wrangler.jsonc', '.github/workflows/ci.yml', '**/auth/**', 'public/fonts/**', '.env*', 'Website Redesign Kit/**',
    ];
    const otherWords = ['draft: true', 'npm run check', '4.1', 'fetch', 'false', 'generateProject(input)'];
    for (const word of paths) expect(isPath(word), `"${word}" is a path`).toBe(true);
    for (const word of otherWords) expect(isPath(word), `"${word}" is not a path`).toBe(false);
  });
});

// What follows proves that the checks can fail, as vision.md asks of every check. Each header is given to the check
// on its own, and each is a task header of plan.md as it was before issue #74 was fixed, so the plan's own text is
// never touched. The vision is a small one written here, so the examples stay the same when the owner changes the
// list.

/** A vision whose Protected areas name two paths in backticks: `vision.md` and `content/blog/**`. */
const SMALL_VISION = [
  '# Vision',
  '',
  '## Protected areas',
  '',
  '- `vision.md`',
  '- `content/blog/**`: the owner\'s published words',
  '- payments',
  '',
  'Everything else is merged by the factory on its own review, CI and tests.',
  '',
];

/** The header of Task 3.10 as it was: one path the small vision names, and one it does not. */
const BLOG_HEADER = '**Needs:** Task 3.9. **Protected:** `content/blog/**`, `src/pages/seo.ts`.';

describe('the first check on the task headers of issue #74', () => {
  it('reports every path of the header of Task 1.11, each with the line it is on', () => {
    const header =
      '**Protected:** `src/site/generator/worker/**`, `src/site/generator/config/**`, `src/site/emails/**`, '
      + '`src/site/generator/guides/**`, `src/site/placeholders/**`, `public/placeholders/**`.';
    const plan = ['### Task 1.11: The generator and the client-site Worker', '', '**Needs:** Task 1.10.', header, ''];
    expect(notNamed(plan, SMALL_VISION)).toEqual([
      'plan.md line 4: `src/site/generator/worker/**`',
      'plan.md line 4: `src/site/generator/config/**`',
      'plan.md line 4: `src/site/emails/**`',
      'plan.md line 4: `src/site/generator/guides/**`',
      'plan.md line 4: `src/site/placeholders/**`',
      'plan.md line 4: `public/placeholders/**`',
    ]);
  });

  it('reports a path the vision does not name beside one it names, and leaves the named one alone', () => {
    expect(notNamed([BLOG_HEADER], SMALL_VISION)).toEqual(['plan.md line 1: `src/pages/seo.ts`']);
    // The header of Task 3.11 as it was, with a vision that also names `content/site.ts`.
    const legal =
      '**Needs:** Task 3.9 and Task 4.6. **Protected:** `content/legal/**`, `content/site.ts`, `src/site/consent/**`.';
    expect(notNamed([legal], [...SMALL_VISION, '- `content/site.ts`', ''])).toEqual([
      'plan.md line 1: `content/legal/**`',
      'plan.md line 1: `src/site/consent/**`',
    ]);
  });

  it('reports a header again when the owner takes its path out of the vision', () => {
    // The check reads the vision. It holds no list of its own.
    const withoutTheBlog = SMALL_VISION.filter((line) => !line.includes('`content/blog/**`'));
    expect(notNamed([BLOG_HEADER], withoutTheBlog)).toEqual([
      'plan.md line 1: `content/blog/**`',
      'plan.md line 1: `src/pages/seo.ts`',
    ]);
    // And the other way round: a vision that names both paths leaves the header alone.
    expect(notNamed([BLOG_HEADER], [...SMALL_VISION, '- `src/pages/seo.ts`', ''])).toEqual([]);
  });

  it('takes a path as named only when the vision names it as it is written', () => {
    // A post is under `content/blog/**`, so it is protected. The vision does not name the post, so a header says
    // the folder. A folder that holds a protected path is not protected itself: `content/` holds the home page too.
    expect(notNamed(['**Protected:** `content/blog/2026-11-26-example.md`.'], SMALL_VISION)).toEqual([
      'plan.md line 1: `content/blog/2026-11-26-example.md`',
    ]);
    expect(notNamed(['**Protected:** `content/`.'], SMALL_VISION)).toEqual(['plan.md line 1: `content/`']);
  });

  it('reads only the part after the words, and only paths in it', () => {
    // What a line says before "**Protected:**" is not read: here a path stands in its "Needs" part, and it is left
    // alone. A word in backticks that is not a path is left alone too: a header may say how a post is published.
    const line =
      '**Needs:** `package.json` (it gains `content`). **Protected:** `content/blog/**`: publishing is `draft: true` to `false`.';
    expect(notNamed([line], SMALL_VISION)).toEqual([]);
    // The check looked: the same path, after the words, is reported.
    const moved = line.replace('**Protected:** `content/blog/**`', '**Protected:** `package.json`');
    expect(moved).not.toBe(line);
    expect(notNamed([moved], SMALL_VISION)).toEqual(['plan.md line 1: `package.json`']);
  });
});

// The faults, each put into a copy of the plan. A copy of the plan's lines gets one fault, on the line where it
// belongs and nowhere else, and the plan itself is never touched. With that one line, a check reports it and nothing
// else. So it is the plan's present text that makes the checks pass, and not a reading that has gone blind.

describe('copies of plan.md, each with one fault', () => {
  it('are reported by the first check when Task 1.6 has its old "Protected" part again, by the line it is on', () => {
    // The header of Task 1.6 as it was on main at 5dca7d9. edited() finds the one line of the plan that is the
    // header without that part, and puts the old line in its place.
    const old = '**Needs:** Task 1.5. **Protected:** `public/fonts/**`.';
    const copy = edited(PLAN, [{ from: '**Needs:** Task 1.5.', to: old }]);
    // The copy holds the old line, and the plan does not have it any more.
    expect(copy.includes(old)).toBe(true);
    expect(PLAN.includes(old)).toBe(false);
    expect(notNamed(copy, VISION)).toEqual([`plan.md line ${copy.indexOf(old) + 1}: \`public/fonts/**\``]);
  });

  it('are reported by the second check when Task 3.10 has lost the part that says the blog is the owner\'s', () => {
    const line = protectedLine(PLAN, '3.10');
    if (line === undefined) throw new Error('Task 3.10 of plan.md has no line with "**Protected:**".');
    // The same line without that part.
    const copy = edited(PLAN, [{ from: line, to: line.slice(0, line.indexOf(PROTECTED)).trimEnd() }]);
    expect(noLongerNamed(copy, VISION)).toEqual(['Task 3.10: `content/blog/**`']);
    // The vision leads: when it no longer names the blog, no header has to.
    const withoutTheBlog = VISION.filter((one) => !one.includes('`content/blog/**`'));
    expect(noLongerNamed(copy, withoutTheBlog)).toEqual([]);
  });
});
