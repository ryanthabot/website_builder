import { describe, expect, it } from 'vitest';
import { blocks, edited, readPlan, section, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue #120. Task 1.11 could not pass as the plan gave it. Its `tests/generated/project.test.ts` imported
 * `../../src/site/check/structure`, and the generator of G.2 read `./check-site.mjs` as text. The plan made both files
 * Task 1.12's to create, and Task 1.12 needs Task 1.11. So on the day Task 1.11 was built, `npx vitest run
 * tests/generated` stopped on an import that named no file. By rule 0.3.2 a builder touches only the paths its task
 * lists, and by 0.3.4 it does not change an appendix, so the builder could not get out.
 *
 * Two readings, on the plan alone. Each reads every import whose path starts with a dot.
 *
 * - **The code of a task.** A block of TypeScript or JavaScript under a task of Part 1 is code that task writes. Every
 *   file it imports is made by that task or by one before it. The block is the file its line above names. Where that
 *   line names none, the block is a test of the task, and it is read as if it stood in each folder of the test files
 *   its "Test" lines name. The reading stops on a block it cannot place.
 * - **The templates of the generator.** G.2 is the generator that Task 1.11 writes. Each import of it that ends in
 *   `?raw` is a file it ships as it is. The test of Task 1.11 "writes exactly the files of Appendix G.1" expects each
 *   of them in the download, so each is on disk the day the generator is written.
 *
 * A task makes a file when a `- Create:` or a `- Test:` line of its Files names it. A bare file name on such a line
 * continues the folder of the path before it, as the plan writes its lines. The maker of a file is the first task of
 * Part 1 that makes it. Part 1 is one stream, tasks in order (0.2), so a later task never starts before an earlier one
 * is merged.
 *
 * Not read here:
 *
 * - A path that no task's Files make. That is a Files line gone missing, and not an order gone wrong. #118 holds it.
 * - The imports of G.2 that are not `?raw`. Tasks 1.15 and 1.16 add theirs to the generator: each lists `project.ts`
 *   under Modify.
 *
 * Measured before the change, on `main` at 674b732: each reading reports one, and the two are the two of the issue.
 * The first reads the code of every task of Part 1 but Task 1.1, whose code imports nothing by a path that starts with
 * a dot, and finds nothing else.
 *
 * A task is found by its heading and a block by the line above it, never by line number, so that editing the plan does
 * not break this. What follows proves that each reading can fail: the plan as the issue found it is put back into a
 * scratch copy, one fault at a time and both together.
 */

const PLAN = readPlan();

// ---------- What each task makes ----------

/** One task of Part 1. `at` is where its heading is, counted from 0, `makes` is every path its "Create" and "Test" lines name, and `testFolders` the folders of the files its "Test" lines name. */
type Task = { id: string; at: number; lines: string[]; makes: string[]; testFolders: string[] };

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** Every word in backticks on a line. */
const quoted = (line: string): string[] => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** The folder of a path, with its slash. */
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

/**
 * The paths a task's Files name on its "Create" and "Test" lines, or on its "Test" lines alone. A bracket after a path
 * says why, and is not read. A bare file name continues the folder of the path before it, and is read at the root as
 * well: the plan writes `SETUP-GUIDE.md` for the folder before it, and `kit-manifest.json` for the root.
 */
function pathsOf(lines: string[], kinds: RegExp): string[] {
  const out: string[] = [];
  for (const line of lines.filter((one) => kinds.test(one))) {
    let folder = '';
    for (const path of quoted(line.split(' (')[0]!)) {
      if (path.includes('/')) {
        out.push(path);
        folder = folderOf(path);
      } else out.push(path, folder + path);
    }
  }
  return out;
}

/** The tasks of Part 1, in the order of the plan. They are cut here, and not with `section` of plan-read.ts, which ends a heading of the second level at the first heading of the third. */
function tasksOf(plan: Plan): Task[] {
  const first = plan.findIndex((line) => /^## Part 1: /.test(line));
  const after = plan.findIndex((line, at) => at > first && /^## Part 2: /.test(line));
  if (first === -1 || after === -1) throw new Error('plan.md has no Part 1 that Part 2 follows.');
  const out: Task[] = [];
  for (let at = first; at < after; at++) {
    const heading = /^### (Task 1\.\d+): /.exec(plan[at]!);
    if (!heading) continue;
    const end = plan.findIndex((line, i) => i > at && i < after && levelOf(line) > 0 && levelOf(line) <= levelOf(plan[at]!));
    const lines = plan.slice(at, end === -1 ? after : end);
    out.push({
      id: heading[1]!,
      at,
      lines,
      makes: pathsOf(lines, /^- (Create|Test): /),
      testFolders: [...new Set(pathsOf(lines, /^- Test: /).map(folderOf))],
    });
  }
  if (out.length === 0) throw new Error('plan.md has no task under Part 1.');
  return out;
}

// ---------- The file an import names, and the task that makes it ----------

/** Whether a path of a Files line is a path: `*` and a name in angle brackets each stand for one part of it. */
const patternOf = (path: string): RegExp =>
  new RegExp(`^${path.replace(/[.+?^${}()|[\]\\]/g, String.raw`\$&`).replaceAll('*', '[^/]+').replace(/<[^/]*>/g, '[^/]+')}$`);

/** The first task of Part 1 whose Files make `path`, or null when none does. */
const makerOf = (tasks: Task[], path: string): Task | null => tasks.find((task) => task.makes.some((made) => patternOf(made).test(path))) ?? null;

/** What an import with no ending can name after its path, in the order TypeScript and Vite read them. */
const ENDINGS = ['.ts', '.tsx', '/index.ts', '/index.tsx', '.js', '.mjs', '.json'];

/** The repository path that `spec` names from the folder `folder`: `.` and `..` are read, and what follows `?` is left off. */
function resolved(folder: string, spec: string): string {
  const stack: string[] = [];
  for (const part of `${folder}${spec.replace(/\?.*$/, '')}`.split('/')) {
    if (part === '..') stack.pop();
    else if (part !== '.' && part !== '') stack.push(part);
  }
  return stack.join('/');
}

/** The first task that makes the file an import names, and that file. Null when no task of Part 1 makes it. */
function makerOfImport(tasks: Task[], folder: string, spec: string): { path: string; task: Task } | null {
  const base = resolved(folder, spec);
  for (const task of tasks) {
    const path = [base, ...ENDINGS.map((ending) => base + ending)].find((one) => task.makes.some((made) => patternOf(made).test(one)));
    if (path) return { path, task };
  }
  return null;
}

// ---------- What is imported, and from where ----------

/** The paths a block imports that start with a dot. One import is on one line, as the plan writes them, or it ends a line of its own. */
function importsOf(body: string[]): { spec: string; at: number }[] {
  const out: { spec: string; at: number }[] = [];
  body.forEach((line, at) => {
    const found = /^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|^\}\s*from\s*['"]([^'"]+)['"]/.exec(line);
    const spec = found?.[1] ?? found?.[2] ?? found?.[3];
    if (spec?.startsWith('.')) out.push({ spec, at });
  });
  return out;
}

/** The file a block is, as the line above it names it: the first path in backticks that ends in `.ts`, `.tsx`, `.js` or `.mjs`. Null when the line names none. */
const fileOf = (block: Block): string | null => /`([\w./-]+\.(?:ts|tsx|js|mjs))`/.exec(block.before)?.[1] ?? null;

/** Where a code block of a task stands, in the folders it can be read from: the file its line above names, or else a test in each folder of the test files the task's "Test" lines name. */
function placesOf(task: Task, block: Block): { where: string; folder: string }[] {
  const file = fileOf(block);
  if (file) return [{ where: file, folder: folderOf(file) }];
  return task.testFolders.map((folder) => ({ where: `a test in ${folder}`, folder }));
}

/** One import a task writes: the task, the line it is on, the file it is in, the path it names, and the task that makes what it names. */
type Read = { reader: Task; at: number; where: string; spec: string; path: string | null; maker: Task | null };

/** Every relative import in the code the tasks of Part 1 write. */
function readsInTasks(tasks: Task[]): Read[] {
  return tasks.flatMap((task) =>
    blocks({ at: task.at, lines: task.lines }).flatMap((block) => {
      if (!/^(?:ts|tsx|js|mjs)$/.test(block.lang)) return [];
      const imports = importsOf(block.body);
      if (imports.length === 0) return [];
      const places = placesOf(task, block);
      if (places.length === 0) throw new Error(`The reading cannot place a block of ${block.lang} under ${task.id}, at plan.md line ${block.line}: its line above names no file, and the Files of ${task.id} name no test file. Its first line is: ${block.body[0]}`);
      return places.flatMap(({ where, folder }) =>
        imports.map(({ spec, at }) => {
          const made = makerOfImport(tasks, folder, spec);
          return { reader: task, at: block.line + at, where, spec, path: made?.path ?? null, maker: made?.task ?? null };
        }),
      );
    }),
  );
}

/** The generator of G.2: its block, and the file it is, as the first line of G.2 names it. */
function generator(plan: Plan): { block: Block; file: string } {
  const part = section(plan, /^### G\.2 /);
  const block = blocks(part).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
  if (!block) throw new Error('plan.md gives no generator under G.2: no block of TypeScript there holds "export async function generateProject(".');
  const first = part.lines.slice(1).find((line) => line.trim() !== '');
  const file = /^`(src\/[^`]+\.(?:ts|tsx))`\./.exec(first ?? '')?.[1];
  if (!file) throw new Error(`G.2 does not say which file the generator is. Its first line is: ${first}`);
  return { block, file };
}

/** Every template the generator of G.2 reads as text: each import that ends in `?raw`. The task that writes the generator is the first that makes its file. */
function readsInGenerator(tasks: Task[], plan: Plan): Read[] {
  const { block, file } = generator(plan);
  const reader = makerOf(tasks, file);
  if (!reader) throw new Error(`No task of Part 1 makes ${file}, the generator of G.2.`);
  return importsOf(block.body)
    .filter(({ spec }) => spec.endsWith('?raw'))
    .map(({ spec, at }) => {
      const made = makerOfImport(tasks, folderOf(file), spec);
      return { reader, at: block.line + at, where: file, spec, path: made?.path ?? null, maker: made?.task ?? null };
    });
}

// ---------- The readings ----------

/** Whether what an import names is made only by a task that comes after the one that writes the import. */
const madeLater = (tasks: Task[], read: Read): boolean => read.maker !== null && tasks.indexOf(read.maker) > tasks.indexOf(read.reader);

/** How an import that only a later task makes is wrong, as each report of the two readings ends. */
const orderGoneWrong = (read: Read): string =>
  `The first task whose Files make ${read.path} is ${read.maker!.id}, which comes after ${read.reader.id} in the one stream of Part 1. `
  + `On the day ${read.reader.id} is built, the import names no file.`;

/** What is wrong with the imports in the code the tasks write, as a report says it. Nothing wrong gives an empty list. */
function laterImports(plan: Plan): string[] {
  const tasks = tasksOf(plan);
  return readsInTasks(tasks)
    .filter((read) => madeLater(tasks, read))
    .map((read) => `plan.md line ${read.at}: ${read.reader.id} writes ${read.where}, which imports ${read.spec}. ${orderGoneWrong(read)}`);
}

/** What is wrong with the templates the generator reads as text, as a report says it. Nothing wrong gives an empty list. */
function laterTemplates(plan: Plan): string[] {
  const tasks = tasksOf(plan);
  return readsInGenerator(tasks, plan)
    .filter((read) => madeLater(tasks, read))
    .map((read) => `plan.md line ${read.at}: ${read.reader.id} writes ${read.where}, the generator of G.2, which reads ${read.spec} as text. ${orderGoneWrong(read)}`);
}

describe('no task of Part 1 reads a file that only a later task makes', () => {
  it('the code each task writes imports what that task, or an earlier one, makes', () => {
    expect(laterImports(PLAN)).toEqual([]);
  });

  it('the generator of G.2 ships as text only what the task that writes it, or an earlier one, makes', () => {
    expect(laterTemplates(PLAN)).toEqual([]);
  });

  it('and the two readings looked: at the tasks, and at the two places of the issue', () => {
    const tasks = tasksOf(PLAN);
    const reads = readsInTasks(tasks);
    // The task of the issue and the task that needs it are both read, and a test whose block names no file is read too.
    expect([...new Set(reads.map((read) => read.reader.id))]).toEqual(expect.arrayContaining(['Task 1.11', 'Task 1.12']));
    expect(reads.some((read) => read.reader.id === 'Task 1.12' && read.where === 'a test in tests/generated/')).toBe(true);
    // The test file of Task 1.11, named on the line above its block: its import of the generator is made by Task 1.11 itself.
    expect(reads).toContainEqual({ reader: expect.objectContaining({ id: 'Task 1.11' }), at: expect.any(Number), where: 'tests/generated/project.test.ts', spec: '../../src/site/generator/project', path: 'src/site/generator/project.ts', maker: expect.objectContaining({ id: 'Task 1.11' }) });
    // G.2's import of check-site.mjs is read, and the task that makes the file is found.
    expect(readsInGenerator(tasks, PLAN)).toContainEqual({ reader: expect.objectContaining({ id: 'Task 1.11' }), at: expect.any(Number), where: 'src/site/generator/project.ts', spec: './check-site.mjs?raw', path: 'src/site/generator/check-site.mjs', maker: expect.any(Object) });
  });
});

// What follows proves that each reading can fail. Each fault is the plan as issue #120 found it, put back into a
// scratch copy of it with `edited` from tests/unit/plan-read.ts, which refuses a line that is not there exactly once.

/** The import of the structure check, back in the test file of Task 1.11, where the issue found it: above the import that follows it. */
const IMPORT_BACK: Edit = {
  from: /^import \{ projectInput, TEST_WEBP \} from '\.\.\/fixtures\/input';$/,
  to: "import { checkStructure } from '../../src/site/check/structure';\nimport { projectInput, TEST_WEBP } from '../fixtures/input';",
};
/** `check-site.mjs` made by Task 1.12 and by no earlier task, as the issue found it: back on the "Create" line of Task 1.12, and off the Files of Task 1.11. */
const SCRIPT_MOVED: Edit[] = [
  { from: /^- Create: `src\/site\/generator\/check-site\.mjs`$/, to: '' },
  { from: /^- Create: `src\/site\/check\/structure\.ts`/, to: '- Create: `src/site/check/structure.ts`, `src/site/generator/check-site.mjs`' },
];

const STRUCTURE_IMPORT = "import { checkStructure } from '../../src/site/check/structure';";
const CHECK_SITE_IMPORT = "import checkSite from './check-site.mjs?raw';";

/** The number of the line of the plan a report names, counted from 1. */
const lineNamed = (report: string): number => Number(/^plan\.md line (\d+):/.exec(report)?.[1]);

describe('the same readings on a scratch copy of the plan with a fault put in', () => {
  it('report the plan as issue #120 found it: the import of the structure check, and check-site.mjs made by Task 1.12', () => {
    const plan = edited(PLAN, [IMPORT_BACK, ...SCRIPT_MOVED]);
    const imports = laterImports(plan);
    const templates = laterTemplates(plan);
    expect(imports).toEqual([
      expect.stringMatching(/^plan\.md line \d+: Task 1\.11 writes tests\/generated\/project\.test\.ts, which imports \.\.\/\.\.\/src\/site\/check\/structure\. The first task whose Files make src\/site\/check\/structure\.ts is Task 1\.12, which comes after Task 1\.11 in the one stream of Part 1\. On the day Task 1\.11 is built, the import names no file\.$/),
    ]);
    expect(templates).toEqual([
      expect.stringMatching(/^plan\.md line \d+: Task 1\.11 writes src\/site\/generator\/project\.ts, the generator of G\.2, which reads \.\/check-site\.mjs\?raw as text\. The first task whose Files make src\/site\/generator\/check-site\.mjs is Task 1\.12, which comes after Task 1\.11 in the one stream of Part 1\. On the day Task 1\.11 is built, the import names no file\.$/),
    ]);
    // Each names the line its import is on.
    expect(lineNamed(imports[0]!)).toBe(plan.findIndex((line) => line === STRUCTURE_IMPORT) + 1);
    expect(lineNamed(templates[0]!)).toBe(plan.findIndex((line) => line === CHECK_SITE_IMPORT) + 1);
  });

  it('report the import of the structure check on its own, and nothing of the templates', () => {
    const plan = edited(PLAN, [IMPORT_BACK]);
    expect(laterImports(plan)).toEqual([expect.stringMatching(/Task 1\.11 writes tests\/generated\/project\.test\.ts, which imports \.\.\/\.\.\/src\/site\/check\/structure\./)]);
    expect(laterTemplates(plan)).toEqual([]);
  });

  it('report check-site.mjs made by Task 1.12 alone on its own, and nothing of the imports', () => {
    const plan = edited(PLAN, SCRIPT_MOVED);
    expect(laterImports(plan)).toEqual([]);
    expect(laterTemplates(plan)).toEqual([expect.stringMatching(/the generator of G\.2, which reads \.\/check-site\.mjs\?raw as text\./)]);
  });

  it('stop on a block of code they cannot place, so that neither can pass by reading nothing', () => {
    // The "Test" line of Task 1.12 names its one test file. With the line gone, the block of its tests can be placed nowhere.
    const plan = edited(PLAN, [{ from: /^- Test: `tests\/generated\/checks\.test\.ts`$/, to: '' }]);
    expect(() => laterImports(plan)).toThrow(/cannot place a block of ts under Task 1\.12/);
  });
});
