import js from '@eslint/js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint, type Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import tseslint from 'typescript-eslint';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';
import { block, blocks, edited, readPlan, section, type Edit, type Plan } from './plan-read';

/**
 * Issue #113. `npm run lint` is `eslint .`, and it reads every file that is plain JavaScript as code. A flat config
 * assumes no global, so each such script fails with `no-undef` until the config names the globals of its runtime that
 * it uses. The repository's config named two, `console` and `process`, for the `.mjs` files of `scripts/` alone, and
 * the block the plan gave for the config named none. So Task 1.11 could not pass `npm run check` on the day it made
 * its files, and it could not get out by the plan's own rules: `eslint.config.js` was not in its Files (0.3.2), and a
 * check is never weakened (0.3.7).
 *
 * Measured before the change, under the repository's `eslint.config.js`, each text at the path the plan names it:
 *
 * - `src/site/generator/check-site.mjs` (K.2): 4 errors, all `no-undef`: `console` three times and `process` once.
 * - `src/site/generator/worker/inquiry.js`, as the port starts, a copy of the kit's file: 3 errors, all `no-undef`:
 *   `URL`, `fetch` and `Response`. With the four above, these are the issue's seven.
 * - The same file as the reference endpoint has it (plan-appendix-h-worker.ts, written from Appendix H): 6, all
 *   `no-undef`.
 * - `scripts/make-placeholders.mjs`, which Task 1.11 creates too: 2, `no-undef`, `document` and `Image`, which it uses
 *   inside the browser page it draws in. The issue does not name it. It fails the same way, so it is held here too.
 *
 * Under the block the plan gave for `eslint.config.js` (Task 1.1), which named no global at all, the same 15 and 4 more
 * in the two scripts of `scripts/` (`console`, `process`): 19.
 *
 * Since #105 the reference endpoint does one thing more: it puts a line on the console when the sending service
 * refuses a send (Appendix H, row 5). So it uses `console` twice, and `URL` once more for the path of the request. Its
 * count is 9 where it was 6, and the plan's 22 where they were 19. The readings held as they were, and caught it: the
 * first merge of #114 named no `console` for the port, in the repository's config or in the block the plan gives.
 *
 * Three readings, each under two configs, on the scripts of plain JavaScript that Task 1.1 and Task 1.11 give and on
 * the one K.2 gives. Under the repository's own file, each script is read from its file when the repository has it,
 * and until then from where the plan gives it. Under the block the plan gives, each script is read from the plan
 * alone: Task 1.11 may finish the list for its port in the file, and the plan keeps what it gave.
 *
 * - The lint. Each script, at its path, gives no problem.
 * - The names. Each global a script uses is given to it, and each is given `readonly`. And a name is given only where
 *   a script uses it: none is given to scripts that all leave it alone, so a mistyped name is still reported. The plan
 *   gives no code for the port of `inquiry.js`: its names are what the kit's file and the reference endpoint use between
 *   them.
 * - The lint still reads each script, with `no-undef` on. A `debugger` statement, a name it is not given, and a write
 *   to each name it is given are each reported. An ignore, or a rule switched off, would pass the first reading on
 *   nothing.
 *
 * And Task 1.11 may change `eslint.config.js`: the port is written in that task, so the list for it is the task's to
 * finish. A global of a Worker that the port uses and the list does not name is added, and one it does not use is taken
 * out. By rule 0.3.2 it may touch only the paths its Files list.
 *
 * Task 1.10 lists the config too, for the interaction files of a client site (`src/site/behaviours/*.js`), which fail
 * the same way (#26). They are not read here: plan-task-1-10.test.ts reads them in a copy of Tasks 1.1 to 1.10, under
 * the repository's config, and proves that `no-undef` is still on for them. The consent script of M.3 that Task 1.16
 * gives fails the same way, and is not read anywhere yet.
 */

const ROOT = process.cwd();
const PLAN = readPlan();

// ---------- What the lint reads ----------

/** A text of a script, and where it was read. */
type Text = { text: string; from: string };
/** A file the plan gives as plain JavaScript, at the path the plan names it. `eslint .` reads such a file as code. */
type Script = { path: string; texts: Text[] };

/** The file at `path` in the repository, with LF line endings, or null where there is none. */
const onDisk = (path: string): string | null => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n') : null);

/** The block of a section whose line above holds every one of `words`, as the text of the file it names. */
function givenAs(plan: Plan, heading: RegExp, words: string[]): string {
  const found = blocks(section(plan, heading)).find((one) => words.every((word) => one.before.includes(word)));
  if (!found) throw new Error(`plan.md gives no block under ${heading} whose line above holds ${words.join(' and ')}.`);
  return `${found.body.join('\n')}\n`;
}

const INQUIRY = 'src/site/generator/worker/inquiry.js';

/**
 * The port of the kit's form endpoint. Appendix H says it starts as a copy of the kit's `starter/src/inquiry.js` and
 * gives no code for it, so two texts stand in for it: the kit's file, as the port starts, and the reference endpoint,
 * which is written from the table of Appendix H.
 */
function thePort(plan: Plan): Text[] {
  const copy = section(plan, /^## Appendix H: /).lines.find((line) => line.includes(`\`${INQUIRY}\``) && line.includes('`starter/src/inquiry.js`'));
  if (!copy) throw new Error(`Appendix H no longer says that \`${INQUIRY}\` starts as a copy of the kit’s \`starter/src/inquiry.js\`.`);
  const reference = REFERENCE_WORKER['src/inquiry.js'];
  if (reference === undefined) throw new Error('The reference endpoint of plan-appendix-h-worker.ts no longer holds src/inquiry.js.');
  return [
    { text: readFileSync(join(ROOT, 'Website Redesign Kit', 'starter', 'src', 'inquiry.js'), 'utf8').replaceAll('\r\n', '\n'), from: 'the kit’s file' },
    { text: reference, from: 'the reference endpoint' },
  ];
}

/** Where the plan gives a script: its path, and a function that reads its text where the plan gives it. */
type Given = { path: string; texts: () => Text[] };

/** Where the plan gives each script: those of Task 1.1 and Task 1.11, and the one of K.2, which Task 1.11 writes and the generator reads as text. In the order of their paths. */
function whereThePlanGives(plan: Plan): Given[] {
  return [
    { path: 'scripts/kit-manifest.mjs', texts: () => [{ text: givenAs(plan, /^### Task 1\.1: /, ['`scripts/kit-manifest.mjs`']), from: 'the plan' }] },
    { path: 'scripts/make-placeholders.mjs', texts: () => [{ text: givenAs(plan, /^### Task 1\.11: /, ['`scripts/make-placeholders.mjs`:']), from: 'the plan' }] },
    { path: 'src/site/generator/check-site.mjs', texts: () => [{ text: givenAs(plan, /^### K\.2 /, ['`src/site/generator/check-site.mjs`']), from: 'the plan' }] },
    { path: INQUIRY, texts: () => thePort(plan) },
  ];
}

/** Each script as the plan has given it by the end of Task 1.11: read from its file when the repository has it, and until then from where the plan gives it. */
const scripts = (plan: Plan): Script[] =>
  whereThePlanGives(plan).map(({ path, texts }) => {
    const file = onDisk(path);
    return { path, texts: file === null ? texts() : [{ text: file, from: 'the file' }] };
  });

/** The same scripts, read from the plan alone: what the plan gives reads the same before a task is built and after it. */
const givenOnly = (plan: Plan): Script[] => whereThePlanGives(plan).map(({ path, texts }) => ({ path, texts: texts() }));

// ---------- The lint, under one config ----------

/** The lint under one config: how a report names it, the options it was built with, and the lint itself. */
type Config = { name: string; options: ESLint.Options; lint: ESLint };

/** The entries of an `eslint.config.js` as the lint reads the file: those of the array it exports. `where` names the file in an error. */
function entriesOf(text: string, where: string): Linter.Config[] {
  // A file ends with a line break, and a block of the plan does not: both are read the same.
  const shape = /^import js from '@eslint\/js';\nimport tseslint from 'typescript-eslint';\n\nexport default tseslint\.config\(\n([\s\S]*)\n\);$/.exec(text.trimEnd());
  if (!shape) throw new Error(`${where} no longer imports @eslint/js and typescript-eslint, and exports what tseslint.config returns.`);
  return new Function('js', 'tseslint', `return tseslint.config(\n${shape[1]}\n);`)(js, tseslint) as Linter.Config[];
}

/** The `eslint.config.js` the plan gives, read as the lint reads the file. */
const planConfig = (plan: Plan): Linter.Config[] => entriesOf(block(plan, /^### Task 1\.1: /, /^`eslint\.config\.js`:/).body.join('\n'), 'The eslint.config.js of Task 1.1');

/** The options of a lint that reads the plan's config alone, and looks for no file. */
const ofThePlan = (plan: Plan): ESLint.Options => ({ cwd: ROOT, overrideConfigFile: true, overrideConfig: planConfig(plan) });

const REPOSITORY: Config = { name: 'the repository’s eslint.config.js', options: { cwd: ROOT }, lint: new ESLint({ cwd: ROOT }) };
const PLAN_OPTIONS = ofThePlan(PLAN);
const OF_THE_PLAN: Config = { name: 'the eslint.config.js the plan gives', options: PLAN_OPTIONS, lint: new ESLint(PLAN_OPTIONS) };

/** A lint of `config` with `more` on top of its config. It changes nothing on disk. */
function plus(config: Config, more: Linter.Config[]): ESLint {
  const own = config.options.overrideConfig ?? [];
  return new ESLint({ ...config.options, overrideConfig: [...(Array.isArray(own) ? own : [own]), ...more] });
}

/** Each problem the lint reports on `text` as the file at `path`, as "line:column rule: message". A message that says the file was ignored is no problem: the lint then read nothing. */
async function problemsIn(lint: ESLint, text: string, path: string): Promise<string[]> {
  const [result] = await lint.lintText(text, { filePath: join(ROOT, path) });
  return (result?.messages ?? [])
    .filter((one) => !/^File ignored because/.test(one.message))
    .map((one) => `${one.line}:${one.column} ${one.ruleId ? `${one.ruleId}: ` : ''}${one.message}`);
}

/** How a report names a script, and which of its texts, when it is read from more than one. */
const said = (one: Script, from: string): string => (one.texts.length > 1 ? `${one.path} (${from})` : one.path);

/** The globals the lint of `config` gives the file at `path`, each with how a script may use it. The globals of ECMAScript itself are not among them: the lint adds those from its language version, and no config needs to name them. */
async function globalsFor(config: Config, path: string): Promise<Record<string, string>> {
  const found: { languageOptions?: { globals?: Record<string, string> } } = await config.lint.calculateConfigForFile(join(ROOT, path));
  return found.languageOptions?.globals ?? {};
}

/** A lint of `config` with every name any script is given switched off. `no-undef` then reports each name a script uses. */
async function namesOff(config: Config, all: Script[]): Promise<ESLint> {
  const given = await Promise.all(all.map((one) => globalsFor(config, one.path)));
  const off = Object.fromEntries([...new Set(given.flatMap((names) => Object.keys(names)))].map((name) => [name, 'off']));
  return plus(config, [{ files: all.map((one) => one.path), languageOptions: { globals: off } }]);
}

// ---------- The readings. Each gives what is wrong, and nothing wrong gives an empty list. ----------

/** The lint: each script, each of its texts, at its path. */
async function clean(config: Config, all: Script[]): Promise<string[]> {
  const found = await Promise.all(all.map((one) => Promise.all(one.texts.map(async (a) => (await problemsIn(config.lint, a.text, one.path)).map((problem) => `${said(one, a.from)}: ${problem}`)))));
  return found.flat(2);
}

/**
 * The names: each global a script uses is given to it, each is given `readonly`, and a name is given only where a
 * script uses it. A line of the config may name a folder, and a script in it that does not use one of its names is
 * no fault: the plan's later scripts may. So the last holds for the scripts that are given the name, together.
 */
async function names(config: Config, all: Script[]): Promise<string[]> {
  const bare = await namesOff(config, all);
  // Each script, and the names it is given.
  const given = new Map<string, string[]>();
  // Each name, and the scripts that use it.
  const usedBy = new Map<string, string[]>();
  const wrong: string[] = [];
  for (const one of all) {
    for (const [name, how] of Object.entries(await globalsFor(config, one.path))) {
      given.set(one.path, [...(given.get(one.path) ?? []), name]);
      if (how !== 'readonly') wrong.push(`${config.name} gives ${name} to ${one.path} as "${how}". It is given readonly.`);
    }
    for (const a of one.texts) {
      for (const problem of await problemsIn(bare, a.text, one.path)) {
        const name = /no-undef: '([^']+)' is not defined\./.exec(problem)?.[1];
        if (name && !usedBy.get(name)?.includes(one.path)) usedBy.set(name, [...(usedBy.get(name) ?? []), one.path]);
      }
    }
  }
  for (const [name, paths] of usedBy) {
    for (const path of paths) if (!given.get(path)?.includes(name)) wrong.push(`${config.name} does not give ${name} to ${path}, which uses it.`);
  }
  // Each name, and the scripts it is given to.
  const givenTo = new Map<string, string[]>();
  for (const [path, names] of given) for (const name of names) givenTo.set(name, [...(givenTo.get(name) ?? []), path]);
  for (const [name, paths] of givenTo) {
    if (!usedBy.has(name)) wrong.push(`${config.name} gives ${name} to ${paths.join(', ')}, and none of them uses it.`);
  }
  return wrong;
}

/** A statement no script of this project may hold. Wherever the lint reads a file as code, it reports this. */
const FAULT = 'debugger;\n';
/** A name no config gives any script. */
const STRAY = 'nosuchglobal';

/**
 * The lint still reads each script, with `no-undef` on. On the first thing it does not report, the script is named and
 * the next is read: an ignored script, or one with the rule off, reports nothing at all.
 */
async function stillReads(config: Config, all: Script[]): Promise<string[]> {
  const wrong: string[] = [];
  for (const one of all) {
    // The first text stands for the script: the lint either reads the file or leaves it alone.
    const text = one.texts[0]!.text;
    const planted = async (more: string): Promise<string[]> => problemsIn(config.lint, `${text}\n${more}`, one.path);
    if (!(await planted(FAULT)).some((problem) => problem.includes('no-debugger: '))) {
      wrong.push(`The lint of ${config.name} leaves ${one.path} alone: it reports no debugger statement in it.`);
      continue;
    }
    if (!(await planted(`const stray = ${STRAY};\n`)).some((problem) => problem.includes(`no-undef: '${STRAY}' is not defined.`))) {
      wrong.push(`no-undef is off for ${one.path} in ${config.name}: a name that no config gives it is not reported.`);
      continue;
    }
    for (const named of Object.keys(await globalsFor(config, one.path))) {
      if (!(await planted(`${named} = 1;\n`)).some((problem) => problem.includes(`no-global-assign: Read-only global '${named}'`))) {
        wrong.push(`${config.name} lets ${one.path} write ${named}. It is not given readonly, or the lint no longer reports a write to a global.`);
      }
    }
  }
  return wrong;
}

/** The paths on the "Modify" lines of a task's Files. A bracket after a path says why, and is not read. */
const modifies = (plan: Plan, task: RegExp): string[] =>
  section(plan, task).lines
    .filter((line) => /^- Modify: /.test(line))
    .flatMap((line) => [...line.split(' (')[0]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!));

const NOT_LISTED = 'The Files of Task 1.11 do not list eslint.config.js under "Modify". By rule 0.3.2 the task may not change it.';

/** Task 1.11 may change `eslint.config.js`, and its text says why: a line outside its Files names the config and `no-undef`. */
function mayChange(plan: Plan): string[] {
  const wrong: string[] = [];
  if (!modifies(plan, /^### Task 1\.11: /).includes('eslint.config.js')) wrong.push(NOT_LISTED);
  const says = section(plan, /^### Task 1\.11: /).lines.some(
    (line) => !/^- (Create|Modify|Test): /.test(line) && line.includes('`eslint.config.js`') && line.includes('`no-undef`'),
  );
  if (!says) wrong.push('No line of Task 1.11 outside its Files names eslint.config.js and no-undef together. The plan does not say why the task may change the config.');
  return wrong;
}

// ---------- The readings, on the plan and the config as they are ----------

/**
 * Each config with the scripts it is read against. The repository's config is what `npm run lint` runs, so it is read
 * against the scripts as the repository has them. The plan's config is read against the scripts as the plan gives them:
 * Task 1.11 may finish the list for its port in the file, and the plan keeps what it gave for the port to read.
 */
const READINGS = [
  { config: REPOSITORY, all: scripts(PLAN) },
  { config: OF_THE_PLAN, all: givenOnly(PLAN) },
] as const;

describe('the scripts the lint reads as code, and the globals each is given', () => {
  it('Task 1.11 may change eslint.config.js, and the plan says why', () => {
    expect(mayChange(PLAN)).toEqual([]);
  });

  describe.each(READINGS)('$config.name', ({ config, all }) => {
    it('gives each script no problem, at its path', async () => {
      expect(await clean(config, all)).toEqual([]);
    });

    it('gives each script each name it uses, each readonly, and no name where no script uses it', async () => {
      expect(await names(config, all)).toEqual([]);
    });

    it('still reads each script, with no-undef on', async () => {
      expect(await stillReads(config, all)).toEqual([]);
    });
  });
});

// What follows proves that each reading can fail. Each fault is the config or the plan as issue #113 found it, or a way
// of making the lint pass that weakens it, and the reading that owns it must report it.

/**
 * How a script uses a global of its runtime, as its text shows it and not as the lint reports it: a member of the one
 * object, or a call of a constructor. Counted in the text, it is what the lint has to report when the name is not given.
 */
const USES: Record<string, RegExp> = {
  console: /\bconsole\./g,
  document: /\bdocument\./g,
  fetch: /\bfetch\(/g,
  Image: /\bnew Image\(/g,
  process: /\bprocess\./g,
  Response: /\bnew Response\(/g,
  TextDecoder: /\bnew TextDecoder\(/g,
  URL: /\bnew URL\(/g,
  URLSearchParams: /\bnew URLSearchParams\(/g,
};

/** The number of times `name` is used in `text`, as `USES` reads it. */
const usesOf = (text: string, name: string): number => [...text.matchAll(USES[name] ?? /$^/g)].length;

/** One text of one script, how a report names it, and how many times the lint reports each name in it as not defined. */
type NotDefined = { of: string; text: string; counts: Record<string, number> };

const total = (counts: Record<string, number>): number => Object.values(counts).reduce((sum, times) => sum + times, 0);

/** For each text of each script, how many times the lint reports each name as not defined. */
async function undefinedNames(lint: ESLint, all: Script[]): Promise<NotDefined[]> {
  const found: NotDefined[] = [];
  for (const one of all) {
    for (const a of one.texts) {
      const counts: Record<string, number> = {};
      for (const problem of await problemsIn(lint, a.text, one.path)) {
        const name = /no-undef: '([^']+)' is not defined\./.exec(problem)?.[1];
        if (name) counts[name] = (counts[name] ?? 0) + 1;
      }
      found.push({ of: said(one, a.from), text: a.text, counts });
    }
  }
  return found;
}

const CHECK_SITE = 'src/site/generator/check-site.mjs';
const MAKE_PLACEHOLDERS = 'scripts/make-placeholders.mjs';
const KIT_MANIFEST = 'scripts/kit-manifest.mjs';

/** The plan as the issue found it: each block of its config that names a script's globals is emptied, and Task 1.11 does not list the config. A block is read from its `files:` line to the line that closes it. */
const AS_THE_ISSUE_FOUND_IT: Edit[] = [
  ...[/^ {4}files: \[.*scripts\/\*\*\/\*\.mjs/, /^ {4}files: \[.*scripts\/make-placeholders\.mjs/, /^ {4}files: \[.*generator\/worker\/inquiry\.js/].map(
    (from) => ({ from, to: '  },', until: '},' }),
  ),
  // Task 1.10 lists the config too, for the interactions of a client site (#26). This is Task 1.11's line alone.
  { from: /^- Modify: `eslint\.config\.js` \(the list of globals for `src\/site\/generator\/worker\/inquiry\.js`/, to: '' },
];

describe('the same readings, on the config and the plan as issue #113 found it', () => {
  const all = scripts(PLAN);

  it('report the two scripts of the issue with no global named: 7 no-undef, 4 and 3, and the port and the other scripts the same way', async () => {
    // The texts as the plan gives them, so that this holds the same after Task 1.11 is built, under the repository's
    // config with every name it gives switched off, which is what a flat config assumes.
    const given = givenOnly(PLAN);
    const found = await undefinedNames(await namesOff(REPOSITORY, given), given);
    const count = (of: string): number => total(found.find((one) => one.of === of)?.counts ?? {});
    // Each name is reported as many times as its script uses it, as the script's own text shows.
    for (const one of found) for (const [name, times] of Object.entries(one.counts)) expect(times, `${one.of}: ${name}`).toBe(usesOf(one.text, name));
    // The issue's seven.
    expect(count(CHECK_SITE)).toBe(4);
    expect(count(`${INQUIRY} (the kit’s file)`)).toBe(3);
    expect(count(CHECK_SITE) + count(`${INQUIRY} (the kit’s file)`)).toBe(7);
    // Found with them. Since #105 the reference endpoint also logs a refused send (Appendix H, row 5): `console`
    // twice, and `URL` once more for the path of the request. So 9 where there were 6.
    expect(count(`${INQUIRY} (the reference endpoint)`)).toBe(9);
    expect(count(MAKE_PLACEHOLDERS)).toBe(3);
    expect(count(KIT_MANIFEST)).toBe(3);
    expect(found).toHaveLength(5);
  });

  it('report the plan as the issue found it: its config names no global of a script, and Task 1.11 may not change the config', async () => {
    // `edited` throws when a line to change is not there, so a fault is never passed over as planted.
    const asFound = edited(PLAN, AS_THE_ISSUE_FOUND_IT);
    expect(mayChange(asFound)).toEqual([NOT_LISTED]);
    const given = givenOnly(asFound);
    const found = await undefinedNames(new ESLint(ofThePlan(asFound)), given);
    const count = (of: string): number => total(found.find((one) => one.of === of)?.counts ?? {});
    // The plan's block named no global at all, so every script fails.
    expect(count(KIT_MANIFEST)).toBe(3);
    expect(count(MAKE_PLACEHOLDERS)).toBe(3);
    expect(count(CHECK_SITE)).toBe(4);
    expect(count(`${INQUIRY} (the kit’s file)`)).toBe(3);
    // 9 since #105, for the `console` of a refused send and one more `URL`.
    expect(count(`${INQUIRY} (the reference endpoint)`)).toBe(9);
    // 19 as the issue found it, and 3 more since #105.
    expect(found.reduce((sum, one) => sum + total(one.counts), 0)).toBe(22);
  });

  it('report an ignore that silences the scripts', async () => {
    const ignoring: Config = { ...REPOSITORY, lint: plus(REPOSITORY, [{ ignores: all.map((one) => one.path) }]) };
    expect(await stillReads(ignoring, all)).toEqual(
      all.map((one) => `The lint of the repository’s eslint.config.js leaves ${one.path} alone: it reports no debugger statement in it.`),
    );
  });

  it('report no-undef switched off for the scripts, which the first reading alone would pass', async () => {
    const silenced: Config = { ...REPOSITORY, lint: plus(REPOSITORY, [{ files: all.map((one) => one.path), rules: { 'no-undef': 'off' } }]) };
    // With the names missing and the rule off, no script gives the lint a problem.
    expect(await clean(silenced, all)).toEqual([]);
    expect(await stillReads(silenced, all)).toEqual(
      all.map((one) => `no-undef is off for ${one.path} in the repository’s eslint.config.js: a name that no config gives it is not reported.`),
    );
  });

  it('report a name no script uses, and a name a script may write', async () => {
    const widened: Config = {
      ...REPOSITORY,
      lint: plus(REPOSITORY, [
        { files: [CHECK_SITE], languageOptions: { globals: { Buffer: 'readonly' } } },
        { files: [INQUIRY], languageOptions: { globals: { URL: 'writable' } } },
      ]),
    };
    expect(await names(widened, all)).toEqual([
      `the repository’s eslint.config.js gives URL to ${INQUIRY} as "writable". It is given readonly.`,
      `the repository’s eslint.config.js gives Buffer to ${CHECK_SITE}, and none of them uses it.`,
    ]);
    expect(await stillReads(widened, all)).toEqual([
      `the repository’s eslint.config.js lets ${INQUIRY} write URL. It is not given readonly, or the lint no longer reports a write to a global.`,
    ]);
  });
});

describe('the same readings, on both configs as the first merge of #114 left them', () => {
  it('report the console that the port uses and that neither config gave it', async () => {
    // #105 made the port put a line on the console for a refused send, and the first merge of #114 named no `console`
    // for the port: not in the repository's config, and not in the block the plan gives. The lint of `main` failed on it.
    const listed = "languageOptions: { globals: { console: 'readonly', fetch: 'readonly',";
    const unlisted = "languageOptions: { globals: { fetch: 'readonly',";
    const file = onDisk('eslint.config.js');
    if (file === null || !file.includes(listed)) throw new Error("The repository's eslint.config.js no longer gives console to the port of the kit's form endpoint.");
    const ofTheFile = (entries: Linter.Config[]): ESLint.Options => ({ cwd: ROOT, overrideConfigFile: true, overrideConfig: entries });
    const fileOptions = ofTheFile(entriesOf(file.replace(listed, unlisted), 'The repository’s eslint.config.js'));
    const planOptions = ofThePlan(edited(PLAN, [{ from: listed, to: (line) => line.replace(listed, unlisted) }]));
    const given = givenOnly(PLAN);
    // Each place the reference endpoint uses the console, as the lint names it: the line and the column.
    const uses = REFERENCE_WORKER['src/inquiry.js']!.split('\n').flatMap((line, at) => [...line.matchAll(/\bconsole\./g)].map((use) => `${at + 1}:${use.index + 1}`));
    expect(uses).toHaveLength(2);
    const asMerged: Config[] = [
      { name: 'the repository’s eslint.config.js', options: fileOptions, lint: new ESLint(fileOptions) },
      { name: 'the eslint.config.js the plan gives', options: planOptions, lint: new ESLint(planOptions) },
    ];
    for (const config of asMerged) {
      expect(await clean(config, given), config.name).toEqual(uses.map((use) => `${INQUIRY} (the reference endpoint): ${use} no-undef: 'console' is not defined.`));
      expect(await names(config, given), config.name).toEqual([`${config.name} does not give console to ${INQUIRY}, which uses it.`]);
    }
  });
});
