import { describe, expect, it } from 'vitest';
import { blocks, edited, readPlan, section, testsOf, type Block, type Edit, type Part, type Plan } from './plan-read';

/**
 * Issue #118. The generator of G.2 is `src/site/generator/project.ts`, which Task 1.11 makes. By rule 0.3.2 a task
 * touches only the paths its Files list, and by 0.4 its tests pass before the task is done. So every file the generator
 * imports must be on a "Create" line of Task 1.11 or of a task before it, or be added by a later task that lists the
 * generator under "Modify": that is the only way such a task may add the import.
 *
 * Measured before the change, on `main` at 989beee:
 *
 * - The generator has 29 imports that start with a dot. Six named no file that any "Create" line of Part 1 named:
 *   `'../emails'`, and the five templates of G.4 that it reads as text, `_headers`, `robots.txt`, `sitemap.xml`,
 *   `wrangler.jsonc` and `gitignore`. Two of the five were on "Modify" lines of Tasks 1.15 and 1.16, which never
 *   create them. G.6 gives the emails in `src/site/emails/emails.ts`, which `'../emails'` did not name: an import
 *   with no ending stands for `src/site/emails.ts` or `src/site/emails/index.ts`, and for no file inside a folder it
 *   does not name.
 * - One more is made too late. `'./check-site.mjs?raw'` named a file that only Task 1.12 created, and Task 1.12 needs
 *   Task 1.11. The test of Task 1.11 lists `check-site.mjs` among the files of a download and runs `node --check` on it.
 *   The same test file imported `src/site/check/structure`, which only Task 1.12 makes too (issue #120).
 * - Run, not only read. A scratch folder held the 79 files the "Create" lines of Tasks 1.1 to 1.11 named (globs left
 *   out), each a stub that exports what the generator imports from it, and one test per import line, beside where
 *   `project.ts` stands and using what it imports. Under vitest 5.1.1, 19 of the 29 loaded and 10 did not: 3 that
 *   Tasks 1.15 and 1.16 add, as G.2 says, and the 7 above. With the 6 files nobody created added, `'../emails'` still
 *   did not load.
 * - The picture of `src/site/` showed `emails/` with the template alone. The Produces line of Task 1.11 named no
 *   `emails`.
 * - G.2 marks the title and the description "(Task 1.15)", and Task 1.15 gives the rule for the description. But the
 *   test of the head in Task 1.11 reads both on the home page, and no line of Task 1.11 outside its code said that its
 *   generator works them out.
 *
 * `main` moved before this change was merged. #122 (issue #120) made `check-site.mjs` Task 1.11's and took the import
 * of the structure check out of the test file of Task 1.11. So on `main` at 9de18cd, where this is rebased, the readings
 * report six of the seven before this change, and the seventh is kept from going back. The reading "Given in time" below
 * was written before #122. `plan-task-order.test.ts`, which came with it, now holds the order of these imports too, and
 * reads more forms of import. This one is kept because it also reports a file that no task makes.
 *
 * Seven readings, each of which stops on anything it cannot read, so none can pass by looking at nothing:
 *
 * - **Created.** Every import of the generator that starts with a dot names a file that a "Create" line of a task of
 *   Part 1 names. An import that ends in `?raw` names one file. Another names the file it says with each ending the
 *   bundler looks for, then the `index` file of that folder, in Vite's own order.
 * - **In time.** That file is created by the task that makes the generator or by one before it, or by a later task
 *   that lists the generator under "Modify".
 * - **Given in time.** The same for every file a task of Part 1 gives as a block of script, its tests and its helpers
 *   included: each import that starts with a dot names a file the task makes or one before it, or a later task that
 *   lists the file under "Modify". A file that no task makes is reported here. The line above a block names its file;
 *   when it names none, the block is the one test file the task gives, if it imports a test runner.
 * - **G.6.** The import that brings `emails` in names the one file of TypeScript G.6 gives.
 * - **The picture.** The line of that file's folder in the picture of `src/site/` names it.
 * - **Produces.** The Produces line of the task that makes the generator names `emails`.
 * - **Said.** A line of that task, outside its Files and its code blocks, says that the generator works out the title
 *   and the description as G.2 does. The reading first looks that G.2 works both out and that a test of the task
 *   reads both, and stops when either is no longer so.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number, so that editing
 * the plan does not break this. The readings read only the plan, so they hold the same before Task 1.11 is built and
 * after it.
 */

const PLAN = readPlan();

// ---------- What the plan says a task makes ----------

/** A task of Part 1: the number after "1." in its heading, and its lines from its heading to the next heading. */
type Task = { order: number; part: Part };

/** Every word in backticks on a line. */
const quoted = (line: string): string[] => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** Whether a word in backticks is a path from the root of the repository: it starts with a folder of the root, or with a dot. */
const isRooted = (word: string): boolean => /^(?:src|tests|scripts|public|content|migrations)\//.test(word) || /^\.\w/.test(word);

/**
 * The paths a "Files" line names, each from the root of the repository. A bracket says why a file changes, and is not
 * read. A name that is not from the root stands in the folder of the last path from the root before it on the line,
 * and is a file of the root when there is none: "`src/site/generator/project.ts`, `styles.ts`" names
 * `src/site/generator/styles.ts`, and "`src/site/generator/legal/index.ts`, `fields.ts`" names
 * `src/site/generator/legal/fields.ts`.
 */
function pathsOf(line: string): string[] {
  let folder = '';
  return quoted(line.replace(/\([^()]*\)/g, '')).map((word) => {
    if (isRooted(word)) folder = word.slice(0, word.lastIndexOf('/') + 1);
    return isRooted(word) ? word : folder + word;
  });
}

/** The tasks of Part 1, in the order the plan has them. Part 1 runs from its heading to the next heading of level 1 or 2. */
function tasksOfPart1(plan: Plan): Task[] {
  const first = plan.findIndex((line) => /^## Part 1: /.test(line));
  if (first === -1) throw new Error('plan.md has no heading "## Part 1: ".');
  const last = plan.findIndex((line, at) => at > first && /^#{1,2} /.test(line));
  if (last === -1) throw new Error('No heading of level 1 or 2 follows "## Part 1: " in plan.md.');
  const heads = plan.flatMap((line, at) => (at > first && at < last && /^### Task 1\.\d+: /.test(line) ? [at] : []));
  if (heads.length === 0) throw new Error('Part 1 of plan.md holds no task: no heading "### Task 1.N: " is under "## Part 1: ".');
  return heads.map((at, n) => ({
    order: Number(/^### Task 1\.(\d+): /.exec(plan[at]!)![1]),
    part: { at, lines: plan.slice(at, heads[n + 1] ?? last) },
  }));
}

/** The paths on the "Create" lines of a task's Files: the files it creates. */
const creates = (task: Task): string[] => task.part.lines.filter((line) => /^- Create: /.test(line)).flatMap(pathsOf);

/** The paths on the "Modify" lines of a task's Files: the files already made that it may change, its tests included. */
const modifies = (task: Task): string[] => task.part.lines.filter((line) => /^- Modify( tests)?: /.test(line)).flatMap(pathsOf);

/** The files a task makes: those on its "Create" lines, and the tests it gives on its "Test" lines. */
const makes = (task: Task): string[] => [...creates(task), ...task.part.lines.filter((line) => /^- Test: /.test(line)).flatMap(pathsOf)];

/** How a report names a task. */
const named = (task: Task): string => `Task 1.${task.order}`;

// ---------- What a file imports ----------

/** An import that starts with a dot: what it says, and its line in plan.md, counted from 1. */
type Import = { specifier: string; line: number };

/**
 * Every import of a block that starts with a dot. An import this cannot read stops the reading: it is never passed
 * over. One that does not start with a dot is a package or a module of the run time, and names no file of this project.
 */
function relativeImports(block: Block): Import[] {
  const out: Import[] = [];
  block.body.forEach((line, at) => {
    // A line that opens with "import:" or "import." names a member of an object or a property, and is no import.
    if (!/^import /.test(line)) return;
    // A line of G.2 that is a later task's ends with the comment "(Task 1.15)" or "(Task 1.16)" (G.2, at its head).
    const found = /^import (?:.* from )?'([^']+)';(?:\s*\/\/ \(Task 1\.\d+\))?$/.exec(line);
    if (!found) throw new Error(`plan.md line ${block.line + at}: an import that this reading cannot read: ${line.trim()}`);
    if (found[1]!.startsWith('.')) out.push({ specifier: found[1]!, line: block.line + at });
  });
  return out;
}

/** The endings the bundler looks for when an import names no ending: Vite's own list, in its order. */
const ENDINGS = ['mjs', 'js', 'mts', 'ts', 'jsx', 'tsx', 'json'];

/**
 * The files an import of the file at `path` can name, each from the root of the repository, in the order the bundler
 * looks for them. An import that ends in `?raw` names one file. Another names the file it says with each ending, and
 * then the `index` file of the folder it says.
 */
function filesOf(path: string, specifier: string): string[] {
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  const base: string[] = [];
  for (const part of `${folder}${specifier.replace(/\?raw$/, '')}`.split('/')) {
    if (part === '.') continue;
    if (part === '..') base.pop();
    else base.push(part);
  }
  const full = base.join('/');
  if (/\?raw$/.test(specifier)) return [full];
  return [...ENDINGS.map((ending) => `${full}.${ending}`), ...ENDINGS.map((ending) => `${full}/index.${ending}`)];
}

/** The two files of TypeScript that an import with no ending stands for first: the file it says, and the `index` file of the folder it says. */
const typeScriptFilesOf = (path: string, specifier: string): string[] => {
  const files = filesOf(path, specifier);
  return [files.find((file) => /\.ts$/.test(file))!, files.find((file) => file.endsWith('/index.ts'))!];
};

/** How a report says what an import names: the one file of a `?raw` import, or the two files of TypeScript another stands for. */
function standsFor(path: string, specifier: string): string {
  const files = filesOf(path, specifier);
  return files.length === 1
    ? `the file it reads, ${files[0]}`
    : `a file it can stand for. That is ${typeScriptFilesOf(path, specifier).join(' or ')}, or the same with another ending the bundler looks for`;
}

// ---------- The generator of G.2 ----------

/** The generator of G.2: its block of TypeScript, and its path, which the line above the block names first under `src/`. */
function generatorOf(plan: Plan): { path: string; block: Block } {
  const block = blocks(section(plan, /^### G\.2 /)).find(
    (one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')),
  );
  if (!block) throw new Error('plan.md gives no generator under G.2: no block of TypeScript there holds "export async function generateProject(".');
  const path = quoted(block.before).find((word) => /^src\/\S+\.(?:ts|tsx)$/.test(word));
  if (!path) throw new Error(`The line above the generator of G.2 names no file under src/: ${block.before}`);
  return { path, block };
}

/** The generator and every import of it that starts with a dot. It stops when there is none, so no reading of them can pass on nothing. */
function importsOfGenerator(plan: Plan): { path: string; imports: Import[] } {
  const { path, block } = generatorOf(plan);
  const imports = relativeImports(block);
  if (imports.length === 0) throw new Error('The generator of G.2 imports nothing that starts with a dot, so this reading would read nothing.');
  return { path, imports };
}

/** Each file a "Create" line of a task of Part 1 names, with the task that names it. */
type Created = { path: string; task: Task };
const createdOf = (plan: Plan): Created[] => tasksOfPart1(plan).flatMap((task) => creates(task).map((path) => ({ path, task })));

/** The task of Part 1 whose "Create" lines name the generator. There is one: a file is made once. */
function makerOf(plan: Plan, path: string): Task {
  const found = tasksOfPart1(plan).filter((task) => creates(task).includes(path));
  if (found.length !== 1) throw new Error(`${found.length} tasks of Part 1 create ${path}, not one.`);
  return found[0]!;
}

/** The tasks, each once, that make one of `files`, by what `made` says each task makes. */
const makersOf = (tasks: Task[], made: (task: Task) => string[], files: string[]): Task[] => [
  ...new Map(tasks.filter((task) => made(task).some((file) => files.includes(file))).map((task) => [task.order, task])).values(),
];

/** Whether a file is made in time for the task `reader` to import it: by that task or one before it, or by a later task that lists the reading file under "Modify", so it may add the import. */
const madeInTime = (makers: Task[], reader: Task, path: string): boolean =>
  makers.some((task) => task.order <= reader.order || modifies(task).includes(path));

/** How a report says why the tasks that make a file cannot be the ones that add the import: each comes after the task that reads it, and none lists the file that reads it under "Modify". */
function cannotAdd(makers: Task[], reader: Task, path: string): string {
  const single = makers.length === 1;
  return (
    `${single ? 'It comes' : 'They come'} after ${named(reader)} and ${single ? 'it does not list' : 'none of them lists'} ${path} under "Modify", ` +
    `so ${single ? 'it is not a task that adds' : 'none is a task that adds'} this import. The file is not there when the tests of ${named(reader)} run.`
  );
}

// ---------- The readings. Each gives what is wrong, and nothing wrong gives an empty list. ----------

/** Created: each import of the generator that names no file a "Create" line of a task of Part 1 names. */
function notCreated(plan: Plan): string[] {
  const { path, imports } = importsOfGenerator(plan);
  const created = new Set(createdOf(plan).map((one) => one.path));
  return imports.flatMap((one) => {
    if (filesOf(path, one.specifier).some((file) => created.has(file))) return [];
    return [`plan.md line ${one.line}: G.2's generator imports '${one.specifier}', and no "Create" line of a task of Part 1 names ${standsFor(path, one.specifier)}.`];
  });
}

/**
 * In time: each import of the generator whose file only tasks after the generator's own create, when none of them
 * lists the generator under "Modify". Such a task may not add the import (0.3.2), and it starts after the generator's
 * task is merged (0.3.1). So the file is not there when the tests of the generator's task run.
 */
function notMadeInTime(plan: Plan): string[] {
  const { path, imports } = importsOfGenerator(plan);
  const maker = makerOf(plan, path);
  const tasks = tasksOfPart1(plan);
  return imports.flatMap((one) => {
    const files = filesOf(path, one.specifier);
    const makers = makersOf(tasks, creates, files);
    // Created by no task is the first reading's to report.
    if (makers.length === 0 || madeInTime(makers, maker, path)) return [];
    const file = files.find((candidate) => makers.some((task) => creates(task).includes(candidate)))!;
    const single = makers.length === 1;
    return [
      `plan.md line ${one.line}: G.2's generator imports '${one.specifier}', the file ${file}. Only ${makers.map(named).join(' and ')} create${single ? 's' : ''} that file. ` +
        cannotAdd(makers, maker, path),
    ];
  });
}

/** A file a task gives: its path, and the block of script that is the file, or a part of it. */
type Given = { path: string; block: Block };

/** Whether a word in backticks is a file of the code: under `src/`, `tests/` or `scripts/`. */
const isCode = (word: string): boolean => /^(?:src|tests|scripts)\//.test(word);

/**
 * Every file a task gives as a block of TypeScript or of JavaScript. The line above the block names the file: under
 * `src/`, `tests/` or `scripts/`, or a file of the root alone on the line. A block of another language imports nothing.
 * When the line above names no file, the block is the one test file the task gives, if it imports a test runner: a
 * step that says "Write the failing test" opens it without naming it again.
 */
function filesGivenBy(task: Task): Given[] {
  const tests = task.part.lines.filter((line) => /^- Test: /.test(line)).flatMap(pathsOf);
  return blocks(task.part).flatMap((one) => {
    if (!/^(?:ts|tsx|mts|js|jsx|mjs|cjs)$/.test(one.lang)) return [];
    const named = quoted(one.before).find(isCode) ?? /^`([\w.-]+\.[a-z]+)`:$/.exec(one.before.trim())?.[1];
    if (named) return [{ path: named, block: one }];
    const ofTheRunner = tests.length === 1 && one.body.some((line) => /^import .* from '(?:vitest|@playwright\/test)';$/.test(line));
    return ofTheRunner ? [{ path: tests[0]!, block: one }] : [];
  });
}

/**
 * Given in time: for every import that starts with a dot in every file a task of Part 1 gives, the file it names is
 * made by that task or by one before it, or by a later task that lists the file under "Modify". A file that no task
 * makes is reported here too. It stops when it would read nothing.
 */
function givenNotMadeInTime(plan: Plan): string[] {
  const tasks = tasksOfPart1(plan);
  const read = tasks.flatMap((task) => filesGivenBy(task).map((given) => ({ task, ...given, imports: relativeImports(given.block) })));
  if (read.every((one) => one.imports.length === 0)) throw new Error('No file that a task of Part 1 gives imports anything that starts with a dot, so this reading would read nothing.');
  return read.flatMap(({ task, path, imports }) =>
    imports.flatMap((one) => {
      const files = filesOf(path, one.specifier);
      const makers = makersOf(tasks, makes, files);
      if (madeInTime(makers, task, path)) return [];
      const said = `plan.md line ${one.line}: ${named(task)} gives ${path}, which imports '${one.specifier}'`;
      const file = files.find((candidate) => makers.some((other) => makes(other).includes(candidate)));
      if (file === undefined) return [`${said}, and no task of Part 1 makes ${standsFor(path, one.specifier)}.`];
      const single = makers.length === 1;
      return [`${said}, the file ${file}. Only ${makers.map(named).join(' and ')} make${single ? 's' : ''} that file. ${cannotAdd(makers, task, path)}`];
    }),
  );
}

/** The import of the generator that brings `emails` in, as G.2 has it: `import { emails } from '…';`. */
function emailsImport(block: Block): Import {
  const at = block.body.findIndex((line) => /^import \{ emails \} from '\.[^']+';$/.test(line));
  if (at === -1) throw new Error("G.2's generator no longer imports emails from a path that starts with a dot.");
  return { specifier: /from '([^']+)'/.exec(block.body[at]!)![1]!, line: block.line + at };
}

/** The one file of TypeScript G.6 names: the one it says writes `src/emails.js`. */
function emailsFileOfG6(plan: Plan): string {
  const found = [...new Set(section(plan, /^### G\.6 /).lines.flatMap(quoted).filter((word) => /^src\/\S+\.tsx?$/.test(word)))];
  if (found.length !== 1) throw new Error(`G.6 names ${found.length} files of TypeScript, not one: ${found.join(', ') || 'none'}.`);
  return found[0]!;
}

/** G.6: the import that brings `emails` in names the file G.6 gives. */
function emailsNotFromG6(plan: Plan): string[] {
  const { path, block } = generatorOf(plan);
  const one = emailsImport(block);
  const file = emailsFileOfG6(plan);
  if (filesOf(path, one.specifier).includes(file)) return [];
  return [
    `plan.md line ${one.line}: G.2's generator imports emails from '${one.specifier}', which names no file G.6 gives. ` +
      `G.6 gives the emails in ${file}, and '${one.specifier}' stands for ${typeScriptFilesOf(path, one.specifier).join(' or ')}, or the same with another ending the bundler looks for.`,
  ];
}

/** The picture of what sits in `src/site/`: the block of the plan under the line that says "The parts, in one picture". */
function pictureOf(plan: Plan): Block {
  const found = blocks({ at: 0, lines: plan }).find((one) => one.before.includes('The parts, in one picture'));
  if (!found) throw new Error('plan.md no longer shows the parts of src/site/ in one picture.');
  return found;
}

/** The picture: the line of the folder of the file G.6 gives names that file. */
function emailsNotInThePicture(plan: Plan): string[] {
  const picture = pictureOf(plan);
  const root = picture.body[0]!.trim();
  const file = emailsFileOfG6(plan);
  if (!file.startsWith(root) || file === root) throw new Error(`The picture shows ${root}, and G.6 gives the emails in ${file}, which is not a file under it.`);
  const inside = file.slice(root.length);
  const cut = inside.lastIndexOf('/') + 1;
  const folder = inside.slice(0, cut);
  const name = inside.slice(cut);
  // The first line is the root. Each other line names a folder, then what is in it. A file of the root itself is a line of its own.
  const key = folder || name;
  const at = picture.body.findIndex((line, i) => i > 0 && line.trimStart().startsWith(key));
  const where = `The picture of ${root} (plan.md line ${picture.line + Math.max(at, 0)})`;
  if (at === -1) return [`${where} has no line that starts with ${key}, where G.6 gives the emails, in ${name}.`];
  const shown = picture.body[at]!.trim().slice(key.length).split(/\s+/).filter(Boolean);
  if (folder === '' || shown.includes(name)) return [];
  return [`${where} names ${shown.join(' and ')} on the line of ${folder}, and not ${name}, the file G.6 gives the emails in.`];
}

/** The Produces line of a task. Each task has one. */
function producesOf(task: Task): string {
  const found = task.part.lines.find((line) => /^\*\*Produces:\*\* /.test(line));
  if (!found) throw new Error(`${named(task)} has no line "**Produces:**".`);
  return found;
}

/** Produces: the Produces line of the task that makes the generator names `emails`, which G.2's generator imports. */
function emailsNotProduced(plan: Plan): string[] {
  const { path } = generatorOf(plan);
  const maker = makerOf(plan, path);
  if (/`emails\(/.test(producesOf(maker))) return [];
  return [`The Produces line of ${named(maker)} does not name emails. G.2's generator imports it, and G.6 gives it in ${emailsFileOfG6(plan)}.`];
}

/** The lines of a task that say something: neither inside a code block, nor from its "**Files:**" line up to its "**Needs:**" line. */
function saysOf(task: Task): string[] {
  const { lines } = task.part;
  const inCode = new Set<number>();
  // `line` of a block is where its first line inside is, counted from 1. The fences are the lines before and after.
  for (const one of blocks(task.part)) for (let at = one.line - 2; at < one.line + one.body.length; at++) inCode.add(at - task.part.at);
  const files = lines.indexOf('**Files:**');
  const needs = lines.findIndex((line) => /^\*\*Needs:\*\* /.test(line));
  if (files === -1 || needs < files) throw new Error(`${named(task)} has no Files block, from "**Files:**" to a "**Needs:**" line.`);
  return lines.filter((line, at) => !inCode.has(at) && (at < files || at >= needs));
}

/** Whether a line says that the generator works out the title and the description as G.2 does. */
const saysBoth = (line: string): boolean => /\btitle\b/.test(line) && /\bdescription\b/.test(line) && /\bG\.2\b/.test(line);

/** A test of a task that reads the title and the description of the head of a page. `name` is the line that opens it. */
function headTestOf(task: Task): { name: string } {
  const reads = (word: string) => (line: string): boolean => line.includes(word);
  const found = blocks(task.part)
    .filter((one) => one.lang === 'ts')
    .flatMap(testsOf)
    .find((test) => test.lines.some(reads('name="description"')) && test.lines.some(reads('<title>')));
  if (!found) throw new Error(`No test of ${named(task)} reads the title and the description of the head of a page, so its generator need not work them out.`);
  return found;
}

/**
 * Said: a line of the generator's task, outside its Files and its code blocks, says that the generator works out the
 * title and the description as G.2 does. The reading first looks that G.2 works both out, and that a test of the task
 * reads both in the head of a page.
 */
function titleNotSaid(plan: Plan): string[] {
  const { path, block } = generatorOf(plan);
  if (!['const title =', 'const description ='].every((start) => block.body.some((line) => line.trimStart().startsWith(start)))) {
    throw new Error("G.2's generator no longer works out a title and a description, so its task has nothing to say of them.");
  }
  const maker = makerOf(plan, path);
  const test = headTestOf(maker);
  if (saysOf(maker).some(saysBoth)) return [];
  const title = /^(?:it|test)\('([^']+)'/.exec(test.name)?.[1] ?? test.name;
  return [
    `No line of ${named(maker)} outside its Files and its code blocks says that its generator works out the title and the description as G.2 does. ` +
      `Its own test, "${title}", reads both in the head of a page.`,
  ];
}

// ---------- The readings, on the plan as it is ----------

describe('what the generator of G.2 imports, and the files the plan says a task makes', () => {
  it('names a file that a "Create" line of a task of Part 1 names, for every import that starts with a dot', () => {
    expect(notCreated(PLAN)).toEqual([]);
  });

  it('names a file that is made in time: by the task that makes the generator or one before it, or by a later task that lists the generator under "Modify"', () => {
    expect(notMadeInTime(PLAN)).toEqual([]);
  });

  it('imports the emails from the file G.6 gives', () => {
    expect(emailsNotFromG6(PLAN)).toEqual([]);
  });

  it('and the picture of src/site/ shows that file', () => {
    expect(emailsNotInThePicture(PLAN)).toEqual([]);
  });

  it('names emails on the Produces line of the task that makes the generator', () => {
    expect(emailsNotProduced(PLAN)).toEqual([]);
  });

  it('and that task says that its generator works out the title and the description as G.2 does', () => {
    expect(titleNotSaid(PLAN)).toEqual([]);
  });
});

describe('what each file a task of Part 1 gives imports', () => {
  it('names a file made in time: by that task or one before it, or by a later task that lists the file under "Modify", for every import that starts with a dot', () => {
    expect(givenNotMadeInTime(PLAN)).toEqual([]);
  });

  it('and the reading looks: it reads the test files of Task 1.11 and of Task 1.12, and a file of more than one task', () => {
    const tasks = tasksOfPart1(PLAN);
    const maker = makerOf(PLAN, generatorOf(PLAN).path);
    const given = tasks.flatMap(filesGivenBy).map((one) => one.path);
    // The check looked: the two test files that issues #118 and #120 are about are among them, named or not.
    expect(filesGivenBy(maker).map((one) => one.path)).toContain('tests/generated/project.test.ts');
    expect(given).toContain('tests/generated/checks.test.ts');
    expect(tasks.filter((task) => filesGivenBy(task).length > 0).length).toBeGreaterThan(1);
    expect(filesGivenBy(maker).flatMap((one) => relativeImports(one.block)).length).toBeGreaterThan(0);
  });
});

// What follows proves that each reading can fail. First on the plan as issues #118 and #120 found it: each fault is put
// back where the change took it out, with `edited`, which throws when a line to change is not there, so a fault is never
// passed over as planted. Then with one fault at a time in the plan as it is.

/** The seven files of the issue: what the generator reads, and no "Create" line of Task 1.11 named. */
const SEVEN = [
  'src/site/emails/emails.ts',
  'src/site/generator/worker/wrangler.jsonc',
  'src/site/generator/worker/_headers',
  'src/site/generator/worker/robots.txt',
  'src/site/generator/worker/sitemap.xml',
  'src/site/generator/worker/gitignore',
  'src/site/generator/check-site.mjs',
];

/** The test of the structure check that the test file of Task 1.11 held, as issue #120 found it. It is what two tests of Task 1.12 hold. */
const STRUCTURE_TEST = [
  "  it('has no structural errors, and lists what the owner must still fix', async () => {",
  '    const result = checkStructure(await generateProject(projectInput(\'min\')));',
  '    expect(result.errors).toEqual([]);',
  "    expect(result.mustFix.some((m) => m.kind === 'sample')).toBe(true);",
  "    expect(result.mustFix.some((m) => m.kind === 'placeholder')).toBe(true);",
  "    expect(result.mustFix.some((m) => m.kind === 'config')).toBe(true);",
  '  });',
].join('\n');

/** The plan as issues #118 and #120 found it: each fault put back where the change took it out. */
const AS_FOUND: Edit[] = [
  // The picture of src/site/ showed the folder with the template alone.
  { from: /^ {2}emails\/ +emails\.ts {2}emails\.js\.template$/, to: '  emails/      emails.js.template' },
  // The Files of Task 1.11 named neither emails.ts, nor the five templates of G.4, nor check-site.mjs.
  { from: /^- Create: `src\/site\/generator\/project\.ts`, `styles\.ts`/, to: (line) => line.replace(', `src/site/emails/emails.ts`', '') },
  { from: /^- Create: `src\/site\/generator\/worker\/index\.js\.template`/, to: '- Create: `src/site/generator/worker/index.js.template`, `src/site/generator/worker/inquiry.js`' },
  { from: /^- Create: `src\/site\/generator\/check-site\.mjs`$/, to: '' },
  // Its Produces line named no emails, and no line said that the generator works out the title and the description.
  { from: /^\*\*Produces:\*\* `ProjectFile`/, to: (line) => line.replace(', `emails({ roles, content, samples })`', '') },
  { from: /^\*\*The generator works out the title and the description of the home page in this task\*\*/, to: '' },
  // G.2 imported the emails from '../emails', which names no file G.6 gives.
  { from: /^import \{ emails \} from '\.\.\/emails\/emails';$/, to: "import { emails } from '../emails';" },
  // Only Task 1.12 created check-site.mjs, and the test file of Task 1.11 read the structure check.
  { from: /^- Create: `src\/site\/check\/structure\.ts`$/, to: '- Create: `src/site/check/structure.ts`, `src/site/generator/check-site.mjs`' },
  { from: /^- Modify: `src\/site\/generator\/check-site\.mjs` \(Task 1\.11 writes it/, to: '' },
  { from: /^import \{ projectInput, TEST_WEBP \} from '\.\.\/fixtures\/input';$/, to: (line) => `import { checkStructure } from '../../src/site/check/structure';\n${line}` },
  { from: /^ {2}it\('keeps the first screen of a phone within 300 KB and 15 requests'/, to: (line) => `${STRUCTURE_TEST}\n\n${line}` },
];

/** What a report says an import is, of a fault that names one. */
const imported = (fault: string): string => /imports '([^']+)'/.exec(fault)![1]!;

describe('the same readings, on the plan as issues #118 and #120 found it', () => {
  const found = edited(PLAN, AS_FOUND);

  it('report the seven files: six that no "Create" line of a task of Part 1 names, and check-site.mjs, made only by Task 1.12', () => {
    // `edited` throws when a line to change is not there, so a fault is never passed over as planted.
    expect(found).not.toEqual(PLAN);
    expect(notCreated(found).map(imported)).toEqual(['./worker/_headers?raw', './worker/robots.txt?raw', './worker/sitemap.xml?raw', './worker/wrangler.jsonc?raw', './worker/gitignore?raw', '../emails']);
    const { imports } = importsOfGenerator(found);
    const line = (specifier: string): number => imports.find((one) => one.specifier === specifier)!.line;
    expect(notMadeInTime(found)).toEqual([
      `plan.md line ${line('./check-site.mjs?raw')}: G.2's generator imports './check-site.mjs?raw', the file src/site/generator/check-site.mjs. Only Task 1.12 creates that file. ` +
        'It comes after Task 1.11 and it does not list src/site/generator/project.ts under "Modify", so it is not a task that adds this import. The file is not there when the tests of Task 1.11 run.',
    ]);
    // Seven faults between the two readings, one for each file of the issue.
    expect(notCreated(found).length + notMadeInTime(found).length).toBe(SEVEN.length);
  });

  it('report a test of Task 1.11 that reads the structure check, which only Task 1.12 makes', () => {
    // The import was put back before the line of the fixtures, so it stands where that line stood.
    const line = found.indexOf("import { projectInput, TEST_WEBP } from '../fixtures/input';");
    expect(found[line - 1]).toBe("import { checkStructure } from '../../src/site/check/structure';");
    expect(givenNotMadeInTime(found)).toEqual([
      `plan.md line ${line}: Task 1.11 gives tests/generated/project.test.ts, which imports '../../src/site/check/structure', the file src/site/check/structure.ts. Only Task 1.12 makes that file. ` +
        'It comes after Task 1.11 and it does not list tests/generated/project.test.ts under "Modify", so it is not a task that adds this import. The file is not there when the tests of Task 1.11 run.',
    ]);
  });

  it('report G.2 importing the emails from a path that names no file G.6 gives', () => {
    const { path, block } = generatorOf(found);
    const one = emailsImport(block);
    expect(emailsNotFromG6(found)).toEqual([
      `plan.md line ${one.line}: G.2's generator imports emails from '../emails', which names no file G.6 gives. ` +
        `G.6 gives the emails in src/site/emails/emails.ts, and '../emails' stands for ${typeScriptFilesOf(path, one.specifier).join(' or ')}, or the same with another ending the bundler looks for.`,
    ]);
  });

  it('report the picture with the template alone, a Produces line that names no emails, and a task that does not say its generator works out the title and the description', () => {
    const picture = pictureOf(PLAN);
    const emails = picture.line + picture.body.findIndex((line) => line.trimStart().startsWith('emails/'));
    expect(emailsNotInThePicture(found)).toEqual([`The picture of src/site/ (plan.md line ${emails}) names emails.js.template on the line of emails/, and not emails.ts, the file G.6 gives the emails in.`]);
    expect(emailsNotProduced(found)).toEqual(['The Produces line of Task 1.11 does not name emails. G.2\'s generator imports it, and G.6 gives it in src/site/emails/emails.ts.']);
    expect(titleNotSaid(found)).toEqual([
      'No line of Task 1.11 outside its Files and its code blocks says that its generator works out the title and the description as G.2 does. ' +
        'Its own test, "writes what the visitor typed into the head of a page as text, never as markup", reads both in the head of a page.',
    ]);
  });
});

/** The "Create" line of Task 1.11 that names the five templates of G.4. */
const TEMPLATES = /^- Create: `src\/site\/generator\/worker\/index\.js\.template`, `src\/site\/generator\/worker\/inquiry\.js`, `src\/site\/generator\/worker\/wrangler\.jsonc`/;
/** The "Create" line of Task 1.11 that names the generator, and the emails with it. */
const CODE = /^- Create: `src\/site\/generator\/project\.ts`, `styles\.ts`, `head\.ts`, `photos\.ts`, `guides\.ts`, `src\/site\/emails\/emails\.ts`$/;

/** Leaving each of the seven out of the Files of Task 1.11, one at a time. */
const LEFT_OUT: [file: string, edit: Edit][] = [
  ['src/site/emails/emails.ts', { from: CODE, to: (line) => line.replace(', `src/site/emails/emails.ts`', '') }],
  ['src/site/generator/worker/wrangler.jsonc', { from: TEMPLATES, to: (line) => line.replace('`src/site/generator/worker/wrangler.jsonc`, ', '') }],
  ['src/site/generator/worker/_headers', { from: TEMPLATES, to: (line) => line.replace(', `src/site/generator/worker/_headers`', '') }],
  ['src/site/generator/worker/robots.txt', { from: TEMPLATES, to: (line) => line.replace(', `src/site/generator/worker/robots.txt`', '') }],
  ['src/site/generator/worker/sitemap.xml', { from: TEMPLATES, to: (line) => line.replace(', `src/site/generator/worker/sitemap.xml`', '') }],
  ['src/site/generator/worker/gitignore', { from: TEMPLATES, to: (line) => line.replace(', `src/site/generator/worker/gitignore`', '') }],
  ['src/site/generator/check-site.mjs', { from: /^- Create: `src\/site\/generator\/check-site\.mjs`$/, to: '' }],
];

describe('the same readings, on a scratch copy of the plan with one fault put in', () => {
  it.each(LEFT_OUT)('report %s left out of the Files of Task 1.11', (file, edit) => {
    // An edit that changed nothing would leave no fault, and fail here.
    const faults = notCreated(edited(PLAN, [edit]));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain(file);
  });

  it('report a file left out of the "Create" lines of its task that is no file of the issue', () => {
    // `src/site/generator/head.ts` stands beside `project.ts` on the first "Create" line of Task 1.11, and the generator imports './head'.
    const scratch = edited(PLAN, [{ from: CODE, to: (line) => line.replace('`head.ts`, ', '') }]);
    const line = importsOfGenerator(PLAN).imports.find((one) => one.specifier === './head')!.line;
    expect(notCreated(scratch)).toEqual([
      `plan.md line ${line}: G.2's generator imports './head', and no "Create" line of a task of Part 1 names a file it can stand for. ` +
        'That is src/site/generator/head.ts or src/site/generator/head/index.ts, or the same with another ending the bundler looks for.',
    ]);
  });

  it('report check-site.mjs made only by Task 1.12 again, which needs Task 1.11', () => {
    const scratch = edited(PLAN, [
      { from: /^- Create: `src\/site\/generator\/check-site\.mjs`$/, to: '' },
      { from: /^- Create: `src\/site\/check\/structure\.ts`$/, to: '- Create: `src/site/check/structure.ts`, `src/site/generator/check-site.mjs`' },
      { from: /^- Modify: `src\/site\/generator\/check-site\.mjs` \(Task 1\.11 writes it/, to: '' },
    ]);
    // A "Create" line names it, so the first reading is silent. It is made too late for the generator all the same.
    expect(notCreated(scratch)).toEqual([]);
    const line = importsOfGenerator(scratch).imports.find((one) => one.specifier === './check-site.mjs?raw')!.line;
    expect(notMadeInTime(scratch)).toEqual([
      `plan.md line ${line}: G.2's generator imports './check-site.mjs?raw', the file src/site/generator/check-site.mjs. Only Task 1.12 creates that file. ` +
        'It comes after Task 1.11 and it does not list src/site/generator/project.ts under "Modify", so it is not a task that adds this import. The file is not there when the tests of Task 1.11 run.',
    ]);
  });

  it('report a file that only a later task makes, when that task does not list the generator under "Modify"', () => {
    // Task 1.15 creates src/site/consent/banner.ts, src/site/consent/tools.ts (since #25: N.2's pages.ts imports them) and
    // src/site/generator/legal/index.ts. With the generator taken off its "Modify" line, Task 1.15 may not add those imports.
    const scratch = edited(PLAN, [{ from: /^- Modify: `src\/site\/generator\/project\.ts`, `render\.tsx`/, to: '- Modify: `src/site/generator/render.tsx`,' }]);
    const imports = importsOfGenerator(PLAN).imports;
    const said = (specifier: string, file: string): string => {
      const line = imports.find((one) => one.specifier === specifier)!.line;
      return (
        `plan.md line ${line}: G.2's generator imports '${specifier}', the file ${file}. Only Task 1.15 creates that file. ` +
        'It comes after Task 1.11 and it does not list src/site/generator/project.ts under "Modify", so it is not a task that adds this import. The file is not there when the tests of Task 1.11 run.'
      );
    };
    expect(notMadeInTime(scratch)).toEqual([
      said('../consent/banner', 'src/site/consent/banner.ts'),
      said('../consent/tools', 'src/site/consent/tools.ts'),
      said('./legal', 'src/site/generator/legal/index.ts'),
    ]);
  });

  it('report a file of a task that imports what no task makes, and one that imports what only a later task makes without listing it under "Modify"', () => {
    // The test of Task 1.12 imports a helper that no task of Part 1 gives.
    const noSuch = edited(PLAN, [{ from: /^import \{ writeProject \} from '\.\.\/helpers\/project';$/, to: (line) => `${line}\nimport noSuchHelper from '../helpers/no-such-helper';` }]);
    const line = noSuch.indexOf("import noSuchHelper from '../helpers/no-such-helper';") + 1;
    expect(givenNotMadeInTime(noSuch)).toEqual([
      `plan.md line ${line}: Task 1.12 gives tests/generated/checks.test.ts, which imports '../helpers/no-such-helper', and no task of Part 1 makes a file it can stand for. ` +
        'That is tests/helpers/no-such-helper.ts or tests/helpers/no-such-helper/index.ts, or the same with another ending the bundler looks for.',
    ]);
    // The helper of Task 1.11 imports the structure check. Task 1.12 makes it and lists nothing under "Modify", so it may not add the import.
    const helper = edited(PLAN, [{ from: /^import type \{ ProjectFile \} from '\.\.\/\.\.\/src\/site\/generator\/project';$/, to: (line) => `${line}\nimport { checkStructure } from '../../src/site/check/structure';` }]);
    const at = helper.indexOf("import { checkStructure } from '../../src/site/check/structure';") + 1;
    expect(givenNotMadeInTime(helper)).toEqual([
      `plan.md line ${at}: Task 1.11 gives tests/helpers/project.ts, which imports '../../src/site/check/structure', the file src/site/check/structure.ts. Only Task 1.12 makes that file. ` +
        'It comes after Task 1.11 and it does not list tests/helpers/project.ts under "Modify", so it is not a task that adds this import. The file is not there when the tests of Task 1.11 run.',
    ]);
  });

  it('report an import of the emails that names no file G.6 gives, and a picture with no line for its folder', () => {
    const generator = generatorOf(PLAN);
    const one = emailsImport(generator.block);
    const moved: Edit = { from: /^`src\/site\/emails\/[^`]+` fills the template /, to: (line) => line.replace(/^`src\/site\/emails\/[^`]+`/, '`src/site/letters/emails.ts`') };
    const scratch = edited(PLAN, [moved]);
    expect(emailsNotFromG6(scratch)).toEqual([
      `plan.md line ${one.line}: G.2's generator imports emails from '${one.specifier}', which names no file G.6 gives. ` +
        `G.6 gives the emails in src/site/letters/emails.ts, and '${one.specifier}' stands for ${typeScriptFilesOf(generator.path, one.specifier).join(' or ')}, or the same with another ending the bundler looks for.`,
    ]);
    expect(emailsNotInThePicture(scratch)).toEqual([`The picture of src/site/ (plan.md line ${pictureOf(PLAN).line}) has no line that starts with letters/, where G.6 gives the emails, in emails.ts.`]);
  });
});
