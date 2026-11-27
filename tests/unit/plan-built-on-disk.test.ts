import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { blocks, edited, readPlan, section, table, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue #68. Lines of plan.md that a task has already built, read against what is on disk.
 *
 * Each reading returns what is wrong, as a report says it. Nothing wrong gives an empty list.
 *
 * - **Task 1.1.** Its `package.json` and the table of versions give `typescript` and `@types/node` as `package.json` on
 *   disk does, and its `tsconfig.json` gives `types` as `tsconfig.json` on disk does, in the same order.
 * - **The Produces line of Task 1.4.** It names every export of Appendix C.1 and C.2, names nothing else, and each
 *   signature it gives is the one the appendix gives. The two files on disk give each name the same way.
 * - **Step 2 of Task 1.4.** Each message it expects is printed by a run of the plan's own test, in a folder that holds
 *   what a builder has when the task starts, and so nothing of `src/site/tokens`.
 * - **The Files line of Task 1.5.** Every file under `src/site/tokens/presets/` on disk is made by it: a preset by
 *   `<id>.ts`, and any other file by its name.
 * - **Appendix B.5.** It says which size fills a rule up to its limit. What it says is measured on its own code, run in
 *   a scratch folder: which sizes bring a text, an address or a list to the limit of its rule.
 *
 * A section is found by its heading, a block as the first TypeScript block under it, and a line by what it includes,
 * never by line number, so that editing the plan does not break this. What follows proves that each reading can fail:
 * the plan as the issue found it is put back into a copy, one line at a time.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const SIZES = ['default', 'long', 'min', 'many', 'special'];

const headingOf = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);

/** The first TypeScript block under a heading: a file the plan gives in full. */
function fileOf(plan: Plan, heading: RegExp): Block {
  const found = blocks(section(plan, heading)).find((one) => one.lang === 'ts');
  if (!found) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  return found;
}

type Json = Record<string, unknown>;
const parse = (text: string): Json => JSON.parse(text) as Json;
const devDependencies = (file: Json): Record<string, string> => (file['devDependencies'] ?? {}) as Record<string, string>;

/** A setting of Task 1.1 as the plan gives it, read as JSON: its tsconfig.json, or its package.json (the one with "scripts"). */
function settingOf(plan: Plan, what: 'tsconfig.json' | 'package.json'): Json {
  const found = blocks(section(plan, headingOf('1.1'))).find(
    (one) => one.lang === 'json' && one.body.some((line) => (what === 'tsconfig.json' ? line.includes('"compilerOptions"') : line.includes('"scripts"'))),
  );
  if (!found) throw new Error(`plan.md gives no ${what} in Task 1.1.`);
  return parse(found.body.join('\n'));
}

/** Task 1.1 against the two files on disk. */
function theSkeleton(plan: Plan): string[] {
  const wrong: string[] = [];
  const built = devDependencies(parse(readFileSync(join(ROOT, 'package.json'), 'utf8')));
  const given = devDependencies(settingOf(plan, 'package.json'));
  for (const name of ['typescript', '@types/node']) {
    if (given[name] !== built[name]) {
      wrong.push(`Task 1.1's package.json gives ${name} ${given[name] ?? 'no entry'}; package.json on disk gives ${built[name]}.`);
    }
  }
  const rows = table(section(plan, /^## Global Constraints/), /^\| Package \| Version \| Package \| Version \|/).flatMap((cells) => [
    [cells[0] ?? '', cells[1] ?? ''],
    [cells[2] ?? '', cells[3] ?? ''],
  ]);
  const said = rows.find(([pkg]) => pkg === '`typescript`')?.[1];
  if (said !== built['typescript']) wrong.push(`The table of versions gives typescript ${said ?? 'no row'}; package.json on disk gives ${built['typescript']}.`);
  const types = (settingOf(plan, 'tsconfig.json')['compilerOptions'] as Json | undefined)?.['types'];
  const onDisk = (parse(readFileSync(join(ROOT, 'tsconfig.json'), 'utf8'))['compilerOptions'] as Json | undefined)?.['types'];
  if (JSON.stringify(types) !== JSON.stringify(onDisk)) {
    wrong.push(`Task 1.1's tsconfig.json gives types ${JSON.stringify(types)}; tsconfig.json on disk gives ${JSON.stringify(onDisk)}.`);
  }
  return wrong;
}

/** What a file exports, as its name, or as "name(parameters): type" for a function. */
function exportsOf(body: string[]): Map<string, string> {
  const text = body.join('\n');
  const out = new Map<string, string>();
  for (const found of text.matchAll(/^export function (\w+)\(([^)]*)\): (.+?) \{$/gm)) out.set(found[1]!, `${found[1]}(${found[2]}): ${found[3]}`);
  for (const found of text.matchAll(/^export (?:const|let|interface|type) (\w+)/gm)) if (!out.has(found[1]!)) out.set(found[1]!, found[1]!);
  return out;
}

/** The names on the Produces line of a task, each with what the line gives after the name: "alphaSteps()" or a bare name. */
function produced(plan: Plan, id: string): Map<string, string> {
  const line = section(plan, headingOf(id)).lines.find((one) => one.startsWith('**Produces:**'));
  if (!line) throw new Error(`Task ${id} of plan.md has no line "**Produces:**".`);
  return new Map(
    [...line.matchAll(/`([A-Za-z_]\w*)([^`]*)`/g)].map((found): [string, string] => [found[1]!, found[2] ? `${found[1]}${found[2]}` : found[1]!]),
  );
}

/** The Produces line of Task 1.4 against Appendix C.1 and C.2, and against the two files on disk. A bare name is held to exist; a signature is held to be the same. */
function theProducesLine(plan: Plan): string[] {
  const said = produced(plan, '1.4');
  const appendix = new Map([...exportsOf(fileOf(plan, /^### C\.1 /).body), ...exportsOf(fileOf(plan, /^### C\.2 /).body)]);
  const onDisk = new Map(
    ['colour', 'roles'].flatMap((name) => [...exportsOf(readFileSync(join(ROOT, 'src/site/tokens', `${name}.ts`), 'utf8').split(/\r?\n/))]),
  );
  const wrong: string[] = [];
  for (const [name, given] of said) {
    const asInTheAppendix = appendix.get(name);
    const asOnDisk = onDisk.get(name);
    if (asInTheAppendix === undefined) wrong.push(`The Produces line of Task 1.4 names ${name}, which Appendix C.1 and C.2 do not export.`);
    else if (given !== name && given !== asInTheAppendix) wrong.push(`The Produces line of Task 1.4 gives ${given}; Appendix C gives ${asInTheAppendix}.`);
    if (asOnDisk === undefined) wrong.push(`The Produces line of Task 1.4 names ${name}, which the files in src/site/tokens do not export.`);
    else if (given !== name && given !== asOnDisk) wrong.push(`The Produces line of Task 1.4 gives ${given}; the files in src/site/tokens give ${asOnDisk}.`);
  }
  for (const name of appendix.keys()) {
    if (!said.has(name)) wrong.push(`Appendix C exports ${name}, which the Produces line of Task 1.4 does not name.`);
  }
  return wrong;
}

// The scratch folders, each removed after the tests. They go inside the repository, in a folder git ignores.

const FOLDERS: string[] = [];
function newScratch(name: string): string {
  // Two folders under artifacts/, never one. From a folder directly under artifacts/, the run of Step 2 below does not fail
  // as a builder's does: the resolver finds the two files of Task 1.4 in the repository itself, two levels up from there.
  const parent = join(ROOT, 'artifacts', 'plan-built-on-disk');
  mkdirSync(parent, { recursive: true });
  const folder = mkdtempSync(join(parent, `${name}-`));
  FOLDERS.push(folder);
  return folder;
}

/** Writes files into a folder, making the folders they need. */
function writeInto(folder: string, files: Record<string, string>): void {
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), body);
  }
}

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

type Ran = { status: number | null; output: string };

/**
 * Runs node in a folder. The variables that mark this process as a test worker are left out, so that the run inside is
 * a run of its own. No colour is printed, and line endings are LF on every system.
 */
function run(args: string[], cwd: string): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  const child = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  return { status: child.status, output: `${child.stdout}\n${child.stderr}`.replaceAll('\r\n', '\n') };
}

let step2: Ran | undefined;

/** The run of Step 2 of Task 1.4: its own test, as the plan gives it, in a folder that holds what a builder has when the task starts, and so nothing of `src/site/tokens`. */
function runOfStep2(plan: Plan): Ran {
  if (step2) return step2;
  const skeleton = blocks(section(plan, headingOf('1.1')));
  const settings = skeleton.find((one) => one.lang === 'json' && one.body.some((line) => line.includes('"compilerOptions"')));
  const runner = skeleton.find((one) => one.lang === 'ts' && one.body[0]?.includes("'vitest/config'"));
  if (!settings || !runner) throw new Error('plan.md gives no tsconfig.json or no vitest.config.ts in Task 1.1.');
  const folder = newScratch('plan-built-on-disk-step2');
  const files: Record<string, string> = {
    'package.json': '{ "name": "scratch", "private": true, "type": "module" }\n',
    'tsconfig.json': `${settings.body.join('\n')}\n`,
    'vitest.config.ts': `${runner.body.join('\n')}\n`,
    'tests/unit/colour.test.ts': `${fileOf(plan, headingOf('1.4')).body.join('\n')}\n`,
  };
  // What Tasks 1.2 and 1.3 made before, so that the folder is the repository on the day Task 1.4 starts. Without them,
  // the run does not fail as it does for a builder: it finds the two files of Task 1.4 somewhere else.
  for (const [file, heading] of FROM_PLAN) {
    if (!file.endsWith('fixtures.ts')) files[file] = `${fileOf(plan, heading).body.join('\n')}\n`;
  }
  writeInto(folder, files);
  step2 = run([VITEST, 'run', 'tests/unit/colour.test.ts'], folder);
  console.log(`Step 2 of Task 1.4, as the plan gives it to run: exit ${step2.status}. ${step2.output.split('\n').find((line) => /^Error: /.test(line)) ?? 'No line that starts with "Error: "'}`);
  return step2;
}

/** Step 2 of Task 1.4 against its run. */
function theStep2(plan: Plan): string[] {
  const lines = section(plan, headingOf('1.4')).lines;
  const step = lines.findIndex((line) => /\*\*Step 2: Run and see it fail\*\*/.test(line));
  const said = step === -1 ? undefined : lines.slice(step).find((line) => line.startsWith('Expected: '));
  if (!said) throw new Error('Task 1.4 of plan.md has no "Step 2: Run and see it fail" with an "Expected:" line.');
  const ran = runOfStep2(plan);
  const wrong: string[] = [];
  const error = ran.output.split('\n').find((line) => /^Error: /.test(line)) ?? '(no line that starts with "Error: ")';
  if (ran.status === 0) wrong.push("Step 2 of Task 1.4 expects a FAIL, and the run ends with 0.");
  const messages = [...said.matchAll(/`([^`]+)`/g)].map((found) => found[1]!);
  if (messages.length === 0) wrong.push('Step 2 of Task 1.4 expects no message.');
  for (const message of messages) {
    if (!ran.output.includes(message)) wrong.push(`Step 2 of Task 1.4 expects "${message}", and the run does not print it. The run prints: ${error}`);
  }
  return wrong;
}

/** Every file under a folder of the repository, from the root on, with "/" between folders. */
function filesUnder(folder: string): string[] {
  const walk = (at: string): string[] =>
    readdirSync(join(ROOT, at)).flatMap((name) => {
      const file = `${at}/${name}`;
      return statSync(join(ROOT, file)).isDirectory() ? walk(file) : [file];
    });
  return walk(folder);
}

/** The Files line of Task 1.5 against the folder on disk. */
function theFilesOfTask15(plan: Plan): string[] {
  const named = new Set(
    section(plan, headingOf('1.5')).lines
      .filter((line) => line.startsWith('- Create: '))
      .flatMap((line) => [...line.split(' (')[0]!.matchAll(/`([^`]+)`/g)].map((found) => found[1]!)),
  );
  const wrong: string[] = [];
  for (const file of filesUnder('src/site/tokens/presets')) {
    // A preset is a file named after the id it gives, which is what "<id>.ts" stands for. Any other file there the task names as it is.
    const id = /^ {2}id: '([^']+)',$/m.exec(readFileSync(join(ROOT, file), 'utf8'))?.[1];
    if (id !== undefined && file === `src/site/tokens/presets/${id}.ts`) continue;
    if (!named.has(file)) wrong.push(`The Files line of Task 1.5 does not name ${file}, which is on disk and is not a preset.`);
  }
  return wrong;
}

// ---------- Appendix B.5: what each size fills, measured on the plan's own code ----------

/** The files the wording of B.5 needs to run. `fixtures.ts` is made by Task 1.8, so every one comes from the plan. */
const FROM_PLAN = [
  ['src/site/spec/design.ts', /^## Appendix A: /],
  ['src/site/spec/content.ts', /^### B\.1 /],
  ['src/site/spec/schema.ts', /^### B\.2 /],
  ['src/site/spec/validate.ts', /^### B\.3 /],
  ['src/site/spec/samples.ts', /^### B\.4 /],
  ['src/site/spec/fixtures.ts', /^### B\.5 /],
] as const;

// The test that runs in a scratch folder. It has no template literal of its own, so it can sit inside one. For each
// size, on a site with one section of each type, it counts the texts, the addresses and the lists that are at the limit
// of their rule, under it and over it. It prints "SIZE <size> {…}", so that a report can quote the numbers.
const FIXTURES_PROBE = `
import { it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import type { Design } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { FixtureSize } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';
import { SECTION_RULES, SITE_LISTS, SITE_RULES } from '../../src/site/spec/schema';
import type { FieldRule, ListRule } from '../../src/site/spec/schema';

/** Every value a rule builds, where its path lands in what B.5 built. "*" walks a list. A field left out is undefined. */
function valuesOf(root: unknown, path: string): unknown[] {
  const segs = path.split('.');
  const out: unknown[] = [];
  const walk = (node: unknown, at: number): void => {
    if (at === segs.length) {
      out.push(node);
      return;
    }
    if (segs[at] === '*') {
      for (const item of (node as unknown[] | undefined) ?? []) walk(item, at + 1);
      return;
    }
    const record = node as Record<string, unknown> | null | undefined;
    if (record === undefined || record === null) return;
    if (at === segs.length - 1 && record[segs[at]!] === undefined) out.push(undefined);
    else walk(record[segs[at]!], at + 1);
  };
  walk(root, 0);
  return out;
}

it('measures what each size fills', () => {
  const design: Design = {
    v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
  };
  const filled = () => ({ at: 0, under: 0, over: 0 });
  for (const size of ['default', 'long', 'min', 'many', 'special'] as FixtureSize[]) {
    const content = buildFixtureContent(design, size);
    const said = { text: filled(), address: filled(), list: filled() };
    const parts: [FieldRule[], Record<string, ListRule>, Record<string, unknown>][] = [
      [SITE_RULES, SITE_LISTS, content.site as unknown as Record<string, unknown>],
      ...design.sections.map(
        (section): [FieldRule[], Record<string, ListRule>, Record<string, unknown>] => {
          const { fields, lists } = SECTION_RULES[section.type];
          return [fields, lists, content.sections[section.id] as unknown as Record<string, unknown>];
        },
      ),
    ];
    for (const [fields, lists, built] of parts) {
      for (const rule of fields) {
        const into = rule.type === 'text' || rule.type === 'long' ? said.text : rule.type === 'url' || rule.type === 'target' || rule.type === 'email' ? said.address : null;
        if (!into || rule.max === undefined) continue;
        for (const value of valuesOf(built, rule.path)) {
          if (typeof value !== 'string') continue;
          if (value.length === rule.max) into.at += 1;
          else if (value.length < rule.max) into.under += 1;
          else into.over += 1;
        }
      }
      for (const [key, rule] of Object.entries(lists)) {
        const [outer, inner] = key.split('.*.');
        const items = (built[outer!] as Record<string, unknown>[] | undefined) ?? [];
        // A list on a section is counted once. A list inside the items of another list is counted once per outer item.
        const lengths = inner === undefined ? [items.length] : items.map((item) => ((item[inner] as unknown[] | undefined) ?? []).length);
        for (const length of lengths) {
          if (length === rule.max && length !== rule.min) said.list.at += 1;
          else if (length > rule.max || length < rule.min) said.list.over += 1;
          else said.list.under += 1;
        }
      }
    }
    console.log('SIZE ' + size + ' ' + JSON.stringify({ ...said, issues: validateContent(content, design).length }));
  }
});
`;

type Filled = { at: number; under: number; over: number };
type Sizes = { text: Filled; address: Filled; list: Filled; issues: number };

let measured: Map<string, Sizes> | undefined;

/** What each size fills, from one run of the probe on the plan's own Appendix A and B. */
function runOfSizes(plan: Plan): Map<string, Sizes> {
  if (measured) return measured;
  const files: Record<string, string> = {
    'package.json': '{ "name": "scratch", "private": true, "type": "module" }\n',
    'vitest.config.ts': readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'),
    'tests/unit/probe.test.ts': FIXTURES_PROBE,
  };
  for (const [file, heading] of FROM_PLAN) files[file] = `${fileOf(plan, heading).body.join('\n')}\n`;
  const folder = newScratch('plan-built-on-disk-sizes');
  writeInto(folder, files);
  const ran = run([VITEST, 'run', 'tests/unit/probe.test.ts', '--reporter=verbose'], folder);
  const said = new Map(
    ran.output.split('\n').flatMap((line): [string, Sizes][] => {
      const found = /^SIZE (\w+) (.+)$/.exec(line);
      return found ? [[found[1]!, JSON.parse(found[2]!) as Sizes]] : [];
    }),
  );
  if (ran.status !== 0 || said.size !== SIZES.length) {
    throw new Error(`The probe of B.5 did not run as it should: exit ${ran.status}, ${said.size} sizes read.\n${ran.output}`);
  }
  measured = said;
  return said;
}

const OLD_OF_B5 =
  'in every size: a size fills a rule up to its limit and never past it. Its fifth size, `special`, puts into every text the characters that end a string, ' +
  'a template literal, a script or a tag, as many as the limit of its rule has room for. The email address is not a text: the rule of B.3 holds it to one ' +
  'address, which refuses all of these characters but `${`, so every size gives it the same address.';
const NEW_OF_B5 =
  'in every size, and no size goes past the limit of a rule. The `long` size fills a rule up to its limit: every text field, every address and every list is as ' +
  'long as its rule allows, except the business name, which every size but `special` gives as `Northside Home Services`, so that a test can name it. The `many` ' +
  'size gives each list as many items as it holds, and keeps the wording of the `default` size. The `min` size gives only what is required. Its fifth size, ' +
  '`special`, puts into every text the characters that end a string, a template literal, a script or a tag, as many as the limit of its rule has room for. The ' +
  'email address is not a text: the rule of B.3 holds it to one address, which refuses all of these characters but `${`, so the `special` size gives it the same ' +
  'address as the `default` size.';

/** What B.5 says about the sizes, against what its own code does. */
function theWordingOfB5(plan: Plan): string[] {
  const wrong: string[] = [];
  const text = section(plan, /^### B\.5 /).lines.join('\n');
  if (/a size fills a rule up to its limit/.test(text)) wrong.push('B.5 says "a size fills a rule up to its limit", which on its own code is true of the long size only.');
  if (!/The `long` size fills a rule up to its limit/.test(text)) wrong.push('B.5 does not say that the long size fills a rule up to its limit.');
  if (/every size gives it the same address/.test(text)) {
    wrong.push('B.5 says that every size gives the same email address. On its own code the min size gives none, and the long size gives one as long as its limit.');
  }

  const sizes = runOfSizes(plan);
  const count = (size: string, what: 'text' | 'address' | 'list', cell: 'at' | 'under' | 'over'): number => sizes.get(size)?.[what][cell] ?? -1;
  for (const size of SIZES) {
    console.log(`B.5, at size ${size}: ${JSON.stringify(sizes.get(size))}`);
    for (const what of ['text', 'address', 'list'] as const) {
      if (count(size, what, 'over') !== 0) wrong.push(`B.5 says that no size goes past the limit of a rule. At size ${size}, ${count(size, what, 'over')} ${what} values do.`);
    }
    if ((sizes.get(size)?.issues ?? -1) !== 0) wrong.push(`B.5 says that what it builds has nothing wrong with it. At size ${size}, B.3 reports ${sizes.get(size)?.issues} issues.`);
  }
  // What B.5 says of each size, as "some" (more than none) or "none".
  const said: [string, 'text' | 'address' | 'list', 'at' | 'under', 'some' | 'none'][] = [
    ['long', 'text', 'at', 'some'],
    ['long', 'address', 'at', 'some'],
    ['long', 'address', 'under', 'none'],
    ['long', 'list', 'at', 'some'],
    ['long', 'list', 'under', 'none'],
    ['many', 'list', 'at', 'some'],
    ['many', 'list', 'under', 'none'],
    ['many', 'text', 'at', 'none'],
    ['many', 'address', 'at', 'none'],
    ['min', 'text', 'at', 'none'],
    ['min', 'address', 'at', 'none'],
    ['min', 'list', 'at', 'none'],
    ['default', 'text', 'at', 'none'],
    ['default', 'address', 'at', 'none'],
    ['special', 'text', 'at', 'some'],
    ['special', 'address', 'at', 'none'],
  ];
  for (const [size, what, cell, some] of said) {
    const n = count(size, what, cell);
    if ((some === 'some') !== (n > 0) || (some === 'none') !== (n === 0)) {
      wrong.push(`B.5 says ${some} ${what} values are ${cell === 'at' ? 'at the limit of their rule' : 'under it'} at size ${size}. Its code gives ${n}.`);
    }
  }
  return wrong;
}

// ---------- The plan as it is ----------

describe('the lines of plan.md that a task has built say what is on disk', () => {
  it('Task 1.1 gives the typescript and @types/node of package.json on disk, and the types of tsconfig.json on disk', () => {
    expect(theSkeleton(PLAN)).toEqual([]);
  });

  it("The Produces line of Task 1.4 names what Appendix C.1 and C.2 export, with their signatures", () => {
    expect(theProducesLine(PLAN)).toEqual([]);
  });

  it('Step 2 of Task 1.4 expects the message that a run of its test prints', () => {
    expect(theStep2(PLAN)).toEqual([]);
  });

  it('The Files line of Task 1.5 makes every file under src/site/tokens/presets that is on disk', () => {
    expect(theFilesOfTask15(PLAN)).toEqual([]);
  });

  it('Appendix B.5 says which size fills a rule up to its limit, and its code does the same', () => {
    expect(theWordingOfB5(PLAN)).toEqual([]);
  });
});

// ---------- The same readings on the plan as issue #68 found it ----------

const AS_ISSUE_68_FOUND_IT: Edit[] = [
  { from: '| `typescript` | 6.0.3 |', to: '| `typescript` | 7.0.2 |' },
  { from: '"typescript": "6.0.3",', to: '"typescript": "7.0.2",' },
  { from: '"@types/node": "24.19.4",', to: '' },
  { from: '"types": ["node", "@cloudflare/workers-types", "vite/client"]', to: '"types": ["@cloudflare/workers-types", "vite/client"]' },
  {
    from: /^\*\*Produces:\*\* `RGB`, `OKLCH`/,
    to: (line) =>
      line
        .replace('`Role`, `Roles`, `COLOUR_ROLES`, `ALPHA_STEPS`, `REQUIRED_PAIRS`, `PairRule`, `PairResult`', '`Role`, `COLOUR_ROLES`, `REQUIRED_PAIRS`, `PairResult`')
        .replace('`alphaSteps(): Record', '`alphaSteps(roles): Record'),
  },
  { from: "Expected: FAIL, and no test runs: `Cannot find module '../../src/site/tokens/colour'`.", to: 'Expected: FAIL, `Failed to resolve import`.' },
  { from: '`src/site/tokens/derive.ts`, `src/site/tokens/presets/types.ts`, `src/site/tokens/presets/index.ts`', to: (line) => line.replace(', `src/site/tokens/presets/types.ts`', '') },
  { from: /in every size, and no size goes past the limit of a rule\. The `long` size fills a rule up to its limit/, to: (line) => line.replace(NEW_OF_B5, OLD_OF_B5) },
];

describe('the same readings on a copy of the plan as issue #68 found it', () => {
  it('report each line that was wrong, and nothing else', () => {
    const old = edited(PLAN, AS_ISSUE_68_FOUND_IT);
    // The faults are in the copy, and nowhere else.
    expect(old.filter((line) => line.includes('| `typescript` | 7.0.2 |'))).toHaveLength(1);
    expect(old.some((line) => line.includes('a size fills a rule up to its limit'))).toBe(true);
    expect(old.some((line) => line.includes('`alphaSteps(roles)'))).toBe(true);
    expect(PLAN.some((line) => line.includes('a size fills a rule up to its limit'))).toBe(false);

    expect(theSkeleton(old)).toEqual([
      "Task 1.1's package.json gives typescript 7.0.2; package.json on disk gives 6.0.3.",
      "Task 1.1's package.json gives @types/node no entry; package.json on disk gives 24.19.4.",
      'The table of versions gives typescript 7.0.2; package.json on disk gives 6.0.3.',
      'Task 1.1\'s tsconfig.json gives types ["@cloudflare/workers-types","vite/client"]; tsconfig.json on disk gives ["node","@cloudflare/workers-types","vite/client"].',
    ]);
    expect(theProducesLine(old)).toEqual([
      'The Produces line of Task 1.4 gives alphaSteps(roles): Record<string, string>; Appendix C gives alphaSteps(): Record<string, string>.',
      'The Produces line of Task 1.4 gives alphaSteps(roles): Record<string, string>; the files in src/site/tokens give alphaSteps(): Record<string, string>.',
      'Appendix C exports Roles, which the Produces line of Task 1.4 does not name.',
      'Appendix C exports ALPHA_STEPS, which the Produces line of Task 1.4 does not name.',
      'Appendix C exports PairRule, which the Produces line of Task 1.4 does not name.',
    ]);
    expect(theStep2(old)).toEqual([
      expect.stringMatching(
        /^Step 2 of Task 1\.4 expects "Failed to resolve import", and the run does not print it\. The run prints: Error: Cannot find module '\.\.\/\.\.\/src\/site\/tokens\/colour' imported from /,
      ),
    ]);
    expect(theFilesOfTask15(old)).toEqual(['The Files line of Task 1.5 does not name src/site/tokens/presets/types.ts, which is on disk and is not a preset.']);
    expect(theWordingOfB5(old)).toEqual([
      'B.5 says "a size fills a rule up to its limit", which on its own code is true of the long size only.',
      'B.5 does not say that the long size fills a rule up to its limit.',
      'B.5 says that every size gives the same email address. On its own code the min size gives none, and the long size gives one as long as its limit.',
    ]);
  });
});
