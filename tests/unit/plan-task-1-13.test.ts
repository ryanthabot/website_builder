import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderFile } from './plan-files-under-src-site';
import { blocks, edited, readPlan, section, table, type Plan } from './plan-read';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Tasks 1.13 and 1.14 of plan.md and their harness (K.3), copied as the tasks say, and what the tasks say to run, run
 * (issue #49). So the plan is held to its own standard for the sweep, the gallery and the sheets:
 *
 * - `npx playwright test --project=sweep --list` lists as many tests as Step 4 of Task 1.13 says, in the three files it names;
 * - the 37 tests of `layouts.spec.ts` pass, and none is skipped;
 * - the sheets and the gallery exit with 0. A section type that has no layout is skipped with a reason;
 * - `npm run lint` reports nothing, and `npm run typecheck` reports nothing in a file of Task 1.13.
 *
 * Then the same on copies with the faults of #49 put back, and each check that owns a fault must report it, and name
 * the line of the plan: a sweep test or the sheets test that imports the library the plain way (Playwright's loader
 * cannot read `import.meta.glob`, so no test is listed), a context with no `href` (the type check), the two names
 * nothing uses (the lint), and a sheet for a type that has no layout (ten tests that wait for an iframe).
 *
 * What the plan gives in prose only is written from that prose, or is the tracked reference: the five layouts of
 * Task 1.9 (plan-reference-layouts.ts), `renderDocument` (plan-reference-render-document.ts), `boot.js`, a drawing for
 * five icons, and the gallery of K.3. The structure check of Task 1.12 is not written, because K.1 is a table and the
 * plan gives no code: so the type check says one thing about the test of Task 1.12, which is not this task's. Tasks 1.1
 * to 1.5 are taken from the repository, where they are built, and the lint settings are the repository's own file.
 *
 * Each copy goes under `artifacts/`, which git ignores, so that it finds the installed packages, and is removed after
 * the tests. The blocks are found by their headings and by the line that names them, never by line number.
 */

/** The folder of the project: the nearest one above this file that holds the installed packages. */
function projectRoot(start: string): string {
  let folder = start;
  while (!existsSync(join(folder, 'node_modules', 'playwright'))) {
    const up = dirname(folder);
    if (up === folder) throw new Error(`No installed packages were found above ${start}.`);
    folder = up;
  }
  return folder;
}

const ROOT = projectRoot(dirname(fileURLToPath(import.meta.url)));
const ARTIFACTS = join(ROOT, 'artifacts');
// What "npx playwright test", "npm run lint" and "npm run typecheck" run when the packages are installed.
const PLAYWRIGHT = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

const PLAN = readPlan();

// ---------- What each task gives ----------

/** A file the plan gives, and the line of the plan that its first line is on. */
type File = { file: string; body: string[]; line: number };
/** A fault planted in a copy: in `file`, the text `good` of the plan gives way to `fault`. */
type Fault = { file: string; good: string; fault: string };
/** A copy of the plan, in a scratch folder. `line` says where each file of the plan starts in the plan. */
type Copy = { folder: string; line: Map<string, number>; ofTheTask: string[] };

const text = (one: { body: string[] }): string => `${one.body.join('\n')}\n`;
const headingOfTask = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);
const headingOf = (name: string): RegExp => new RegExp(`^### ${name.replaceAll('.', String.raw`\.`)} `);

/** The block under `heading` whose line above includes every string of `named`, as the file `file`. Two such blocks are an error. */
function blockOf(plan: Plan, heading: RegExp, named: string[], file: string): File | undefined {
  const found = blocks(section(plan, heading)).filter((one) => named.every((part) => one.before.includes(part)));
  if (found.length > 1) throw new Error(`plan.md gives ${found.length} blocks under ${heading} for ${file}, and this reads one.`);
  const one = found[0];
  return one ? { file, body: one.body, line: one.line } : undefined;
}

function needed(one: File | undefined, file: string): File {
  if (!one) throw new Error(`plan.md gives no block for ${file} where this reads one.`);
  return one;
}

const VITE = 'tests/helpers/vite.ts';
const SERVE = 'tests/helpers/serve.ts';
const SWEEP = 'tests/sweep/sweep.ts';
const LAYOUTS_SPEC = 'tests/sweep/layouts.spec.ts';
const SHEETS_SPEC = 'tests/tools/sheets.spec.ts';
const GALLERY_SPEC = 'tests/tools/gallery.spec.ts';
const BEHAVIOURS = 'src/site/behaviours';
const PAGES = 'tests/fixtures/pages';
const TOOLS_PROJECT = "    { name: 'tools', testMatch: /tests\\/tools\\/.*\\.spec\\.ts/, workers: 4 },";
/** Every file the plan gives for Tasks 1.6 to 1.13, and the `playwright.config.ts` of Task 1.1 as K.3 leaves it. The loader of K.3 is there only when the plan gives it. */
function filesOfThePlan(plan: Plan): { files: File[]; ofTheTask: string[] } {
  const files: File[] = [];
  // A file a later task leaves in a new state is written over the old one.
  const put = (some: File | File[]): void => {
    for (const one of Array.isArray(some) ? some : [some]) {
      const at = files.findIndex((other) => other.file === one.file);
      if (at === -1) files.push(one);
      else files[at] = one;
    }
  };
  const take = (heading: RegExp, named: string[], file: string): File => {
    const one = needed(blockOf(plan, heading, named, file), file);
    put(one);
    return one;
  };
  const task = (id: string, named: string[], file: string): File => take(headingOfTask(id), named, file);
  const appendix = (name: string, named: string[], file: string): File => take(headingOf(name), named, file);

  for (const font of ['fraunces', 'inter']) task('1.6', [`\`src/site/fonts/sources/${font}.json\``], `src/site/fonts/sources/${font}.json`);
  for (const [said, file] of [
    ['`scripts/copy-fonts.mjs`', 'scripts/copy-fonts.mjs'],
    ['`scripts/build-icons.mjs`', 'scripts/build-icons.mjs'],
    ['`src/site/icons/index.ts`', 'src/site/icons/index.ts'],
    ['`vitest.config.ts`, as this task leaves it', 'vitest.config.ts'],
    ['`tests/unit/themes.test.ts`', 'tests/unit/themes.test.ts'],
    ['`tests/unit/parts.test.tsx`', 'tests/unit/parts.test.tsx'],
  ] as const)
    task('1.6', [said], file);
  for (const [id, said, file] of [
    ['1.7', '`tests/unit/lint.test.ts`', 'tests/unit/lint.test.ts'],
    ['1.7', '`tests/unit/bands.test.ts`', 'tests/unit/bands.test.ts'],
    ['1.8', '**Step 1: Write the failing test**', 'tests/unit/render.test.ts'],
    ['1.8', '`tests/fixtures/seed.ts`', 'tests/fixtures/seed.ts'],
    ['1.9', '`tests/unit/contract.test.ts`', 'tests/unit/contract.test.ts'],
    ['1.10', '`tests/helpers/page.ts`', 'tests/helpers/page.ts'],
    ['1.10', '`tests/sweep/behaviours.spec.ts`', 'tests/sweep/behaviours.spec.ts'],
    ['1.11', '`tests/helpers/project.ts`', 'tests/helpers/project.ts'],
    ['1.11', '`tests/fixtures/input.ts`', 'tests/fixtures/input.ts'],
    ['1.11', '`tests/generated/project.test.ts`', 'tests/generated/project.test.ts'],
    ['1.11', '`tests/generated/worker.test.ts`', 'tests/generated/worker.test.ts'],
    ['1.11', '`scripts/make-placeholders.mjs`', 'scripts/make-placeholders.mjs'],
    ['1.12', 'Every fault below is planted', 'tests/generated/checks.test.ts'],
    ['1.13', '`tests/sweep/layouts.spec.ts`', LAYOUTS_SPEC],
    ['1.1', '`playwright.config.ts`:', 'playwright.config.ts'],
  ] as const)
    task(id, [said], file);
  for (const [name, said, file] of [
    ['E.2', '`src/site/contract/lint.ts`', 'src/site/contract/lint.ts'],
    ['E.2', '`src/site/contract/bands.ts`', 'src/site/contract/bands.ts'],
    ['B.5', '`src/site/spec/fixtures.ts`', 'src/site/spec/fixtures.ts'],
    ['D.1', '`src/site/themes/styles/base.css`', 'src/site/themes/styles/base.css'],
    ['D.2', '`src/site/themes/tokens.ts`', 'src/site/themes/tokens.ts'],
    ['D.2', '`src/site/themes/types.ts`', 'src/site/themes/types.ts'],
    ['D.2', '`src/site/themes/index.ts`', 'src/site/themes/index.ts'],
    ['D.2', '`src/site/fonts/index.ts`', 'src/site/fonts/index.ts'],
    ['D.2', '`src/site/themes/sunlit.ts`', 'src/site/themes/sunlit.ts'],
    ['D.2', '`src/site/themes/styles/sunlit.css`', 'src/site/themes/styles/sunlit.css'],
    ['D.3', '`src/site/parts/index.tsx`', 'src/site/parts/index.tsx'],
    ['D.3', '`src/site/parts/parts.css`:', 'src/site/parts/parts.css'],
    ['E.1', '`src/site/contract/section.ts`', 'src/site/contract/section.ts'],
    ['E.4', '`src/site/sections/faq/1/meta.ts`', 'src/site/sections/faq/1/meta.ts'],
    ['E.4', '`src/site/sections/faq/1/index.tsx`', 'src/site/sections/faq/1/index.tsx'],
    ['E.4', '`src/site/sections/faq/1/style.css`', 'src/site/sections/faq/1/style.css'],
    ['F.2', '`src/site/generator/scripts.ts`', 'src/site/generator/scripts.ts'],
    ['F.5', '`src/site/generator/styles.ts`', 'src/site/generator/styles.ts'],
    ['G.2', '`src/site/generator/project.ts`', 'src/site/generator/project.ts'],
    ['G.3', '`src/site/generator/config/site.config.js.template`', 'src/site/generator/config/site.config.js.template'],
    ['G.4', '`src/site/generator/worker/wrangler.jsonc`', 'src/site/generator/worker/wrangler.jsonc'],
    ['G.4', '`src/site/generator/worker/_headers`', 'src/site/generator/worker/_headers'],
    ['G.4', '`src/site/generator/worker/robots.txt`', 'src/site/generator/worker/robots.txt'],
    ['G.4', '`src/site/generator/worker/sitemap.xml`', 'src/site/generator/worker/sitemap.xml'],
    ['G.4', '`src/site/generator/worker/gitignore`', 'src/site/generator/worker/gitignore'],
    ['K.2', '`src/site/generator/check-site.mjs`', 'src/site/generator/check-site.mjs'],
    ['K.3', '`tests/helpers/serve.ts`', SERVE],
    ['K.3', '`tests/sweep/sweep.ts`', SWEEP],
    ['K.3', '`tests/tools/gallery.spec.ts` writes', SHEETS_SPEC],
  ] as const)
    appendix(name, [said], file);

  // The renderer: F.1, the PageSpec of F.4 and `renderDocument`, which F.4 gives as a skeleton. The file is the tracked reference's.
  const renderer = appendix('F.1', ['`src/site/generator/render.tsx`'], 'src/site/generator/render.tsx');
  put({ ...renderer, body: renderFile('1.8').trimEnd().split('\n') });
  // The catalog: E.3, and `ALL_LAYOUT_CSS`, which F.5 says is in the same file.
  const catalog = appendix('E.3', ['`src/site/contract/catalog.ts`'], 'src/site/contract/catalog.ts');
  const allCss = blocks(section(plan, headingOf('F.5'))).find((one) => one.before.includes('`ALL_LAYOUT_CSS` is in `catalog.ts`'));
  if (!allCss) throw new Error('F.5 of plan.md no longer says that `ALL_LAYOUT_CSS` is in `catalog.ts`.');
  put({ ...catalog, body: [...catalog.body, '', ...allCss.body] });
  // The interactions and the fixture pages, each a block whose line above names it, as in "`nav.js`:".
  for (const one of blocks(section(plan, headingOf('F.2')))) {
    const name = /^`([\w-]+\.js)`:$/.exec(one.before)?.[1];
    if (one.lang === 'js' && name) put({ file: `${BEHAVIOURS}/${name}`, body: one.body, line: one.line });
  }
  for (const one of blocks(section(plan, headingOf('F.3')))) {
    const name = /^`([\w-]+\.html)`:$/.exec(one.before)?.[1];
    if (one.lang === 'html' && name) put({ file: `${PAGES}/${name}`, body: one.body, line: one.line });
  }
  // The loader of K.3. The plan as #49 found it has none, and then the copy has none either.
  const loader = blockOf(plan, headingOf('K.3'), ['`tests/helpers/vite.ts`:'], VITE);
  if (loader) put(loader);

  // playwright.config.ts of Task 1.1 gains the project `tools`, as K.3 gives it in prose.
  if (!section(plan, headingOf('K.3')).lines.some((line) => line.includes(`\`${TOOLS_PROJECT.trim().replace(/,$/, '')}\``))) throw new Error('K.3 of plan.md no longer gives the project `tools` of playwright.config.ts.');
  const config = files.find((one) => one.file === 'playwright.config.ts')!;
  const anchor = config.body.findIndex((line) => line.includes("{ name: 'e2e-phone',"));
  if (anchor === -1) throw new Error('playwright.config.ts of Task 1.1 no longer has the line of the project `e2e-phone`, after which K.3 adds `tools`.');
  put({ ...config, body: [...config.body.slice(0, anchor + 1), TOOLS_PROJECT, ...config.body.slice(anchor + 1)] });

  return { files, ofTheTask: [VITE, SERVE, SWEEP, LAYOUTS_SPEC, SHEETS_SPEC].filter((file) => files.some((one) => one.file === file)) };
}

/** The files of Tasks 1.1 and 1.5 as the repository has them, which is where they are built. */
const ON_DISK = [
  'package.json', 'tsconfig.json', 'vite.config.ts', 'index.html', 'wrangler.jsonc', '.gitignore',
  'src/builder/main.tsx', 'src/server/index.ts', 'src/server/env.d.ts', 'public/_headers',
  'scripts/kit-manifest.mjs', 'kit-manifest.json', 'tests/sweep/smoke.spec.ts',
];
const ON_DISK_FOLDERS = ['src/site/spec', 'src/site/tokens'];

const BOOT_SAID = /`boot\.js` holds three lines: two comments and `'use strict';`\./;
/** The gallery of K.3, which the plan gives in two sentences: it writes every layout page and every sheet page, and an index. */
const GALLERY = [
  "import { mkdirSync, writeFileSync } from 'node:fs';",
  "import { expect, test } from '@playwright/test';",
  "import { library } from '../helpers/vite';",
  '',
  "type Catalog = typeof import('../../src/site/contract/catalog');",
  "type Themes = typeof import('../../src/site/themes');",
  "type Design = typeof import('../../src/site/spec/design');",
  "type Sweep = typeof import('../sweep/sweep');",
  '',
  "const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');",
  "const { THEMES } = await library<Themes>('/src/site/themes/index.ts');",
  "const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');",
  "const { layoutDocument, sheetDocument } = await library<Sweep>('/tests/sweep/sweep.ts');",
  '',
  "test('gallery: every layout page and every sheet page', async () => {",
  '  const links: string[] = [];',
  "  const sizes = ['default', 'long', 'min', 'many'] as const;",
  '  for (const key of LAYOUTS.keys()) {',
  '    for (const theme of THEMES) {',
  '      mkdirSync(`gallery-out/${key}/${theme.id}`, { recursive: true });',
  '      for (const size of sizes) {',
  '        writeFileSync(`gallery-out/${key}/${theme.id}/${size}.html`, layoutDocument(key, theme.id, size));',
  '        links.push(`<li><a href="${key}/${theme.id}/${size}.html">${key} on ${theme.id}, ${size}</a></li>`);',
  '      }',
  '    }',
  '  }',
  '  for (const theme of THEMES) {',
  '    mkdirSync(`gallery-out/__sheet/${theme.id}`, { recursive: true });',
  '    for (const type of SECTION_TYPES) {',
  '      writeFileSync(`gallery-out/__sheet/${theme.id}/${type}.html`, sheetDocument(theme.id, type));',
  '    }',
  '  }',
  '  expect(links.length).toBe(LAYOUTS.size * THEMES.length * 4);',
  "  writeFileSync('gallery-out/index.html', `<!doctype html><h1>Gallery</h1><ul>${links.join('')}</ul>`);",
  '});',
  '',
].join('\n');

// The copies and the runs.

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];

const write = (folder: string, file: string, body: string): void => {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), body);
};

/**
 * A new copy of the plan in a new scratch folder. `faults` are planted where the plan still has the good text, and a
 * fault whose text is not there is an error, never passed over.
 */
function newCopy(plan: Plan, faults: Fault[] = []): Copy {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'plan-task-1-13-'));
  FOLDERS.push(folder);
  const { files, ofTheTask } = filesOfThePlan(plan);
  const copy: Copy = { folder, line: new Map(), ofTheTask: [...ofTheTask, GALLERY_SPEC] };
  for (const given of files) {
    let body = text(given);
    for (const fault of faults.filter((one) => one.file === given.file)) {
      if (!body.includes(fault.good)) throw new Error(`The plan no longer has "${fault.good}" in ${fault.file}, so this fault cannot be planted in a copy of it.`);
      body = body.replace(fault.good, () => fault.fault);
    }
    write(folder, given.file, body);
    copy.line.set(given.file, given.line);
  }
  for (const file of ON_DISK) write(folder, file, readFileSync(join(ROOT, file), 'utf8'));
  for (const dir of ON_DISK_FOLDERS) cpSync(join(ROOT, dir), join(folder, dir), { recursive: true });
  // The lint settings are the repository's own file, which is what `npm run lint` runs on the day of Task 1.13.
  write(folder, 'eslint.config.js', readFileSync(join(ROOT, 'eslint.config.js'), 'utf8'));
  if (!PLAN.some((line) => BOOT_SAID.test(line))) throw new Error('F.2 of plan.md no longer says of boot.js that it holds three lines: two comments and \'use strict\';.');
  write(folder, `${BEHAVIOURS}/boot.js`, "// Boot.\n// Every interaction below finds its own elements.\n'use strict';\n");
  // The five layouts of Task 1.9, as the tracked reference writes them from the tables of the plan.
  for (const [file, body] of Object.entries(REFERENCE_LAYOUTS)) write(folder, file, body);
  // A drawing for each icon the reference layouts name. Task 1.6 copies the real ones out of a package.
  for (const icon of ['clock', 'mail', 'menu', 'phone', 'plus']) write(folder, `src/site/icons/symbols/${icon}.svg`, '<circle cx="12" cy="12" r="10" />\n');
  write(folder, 'src/site/icons/LICENSE', 'The licence of the icons.\n');
  // The gallery has no block of its own in the plan.
  if (existsSync(join(folder, VITE))) write(folder, GALLERY_SPEC, GALLERY);
  return copy;
}

type Ran = { status: number | null; stdout: string; stderr: string };

/** Runs node in a folder, with LF line endings on every system and no colour. The scripts of the folder find the packages through the project's `.bin`. */
function run(args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): Ran {
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  const pathKey = Object.keys(kept).find((name) => name.toLowerCase() === 'path') ?? 'PATH';
  kept[pathKey] = `${join(ROOT, 'node_modules', '.bin')}${delimiter}${kept[pathKey] ?? ''}`;
  const child = spawnSync(process.execPath, args, { cwd, env: { ...kept, NO_COLOR: '1', FORCE_COLOR: '0', CI: '1', ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (value: string): string => value.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout), stderr: lf(child.stderr) };
}

/** A message without the colour codes a runner adds. Each one is ESC, then "[", digits and "m". */
const plain = (value: string): string => value.split(String.fromCharCode(27)).map((part, at) => (at === 0 ? part : part.replace(/^\[\d*m/, ''))).join('');
const firstLine = (value: string): string => value.split('\n')[0] ?? '';
/** What a run printed, without its empty lines. */
const printed = (ran: Ran): string => plain(`${ran.stdout}\n${ran.stderr}`).split('\n').map((line) => line.trimEnd()).filter((line) => line.trim() !== '').join('\n');
const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');
/** The end of a path of a test file, from `tests/`: "sweep/layouts.spec.ts". */
const short = (file: string): string => file.replaceAll('\\', '/').split('/tests/').at(-1) ?? file;

/** Where a line of a file of a copy is: in the plan for a file of the plan. */
function where(copy: Copy, file: string, line: number): string {
  const start = copy.line.get(file);
  return start === undefined ? `${file}, line ${line}` : `${file}, plan.md line ${start + line - 1}`;
}

type Suite = { file: string; specs: { title: string; tests: { status: string; results: { error?: { message?: string }; annotations?: { type?: string; description?: string }[] }[] }[] }[]; suites?: Suite[] };
type Spec = { title: string; file: string; status: string; why: string; reasons: string[] };

/** Every test of a report, with its file, its status, the first line of why it failed, and why it was skipped. */
function specsIn(suites: Suite[]): Spec[] {
  return suites.flatMap((suite) => [
    ...suite.specs.map((spec) => {
      const last = spec.tests[0]?.results.at(-1);
      return {
        title: spec.title,
        file: short(suite.file),
        status: spec.tests[0]?.status ?? 'none',
        why: firstLine(plain(last?.error?.message ?? '')),
        reasons: (last?.annotations ?? []).filter((one) => one.type === 'skip').map((one) => one.description ?? ''),
      };
    }),
    ...specsIn(suite.suites ?? []),
  ]);
}

/** A Playwright run in the copy, as `--reporter=json` tells it. */
function play(args: string[], copy: Copy, report: string): { status: number | null; specs: Spec[]; errors: string[]; said: string } {
  const ran = run([PLAYWRIGHT, 'test', ...args, '--reporter=json'], copy.folder, { PLAYWRIGHT_JSON_OUTPUT_NAME: report });
  const file = join(copy.folder, report);
  const said: { errors: { message: string }[]; suites: Suite[] } | undefined = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { errors: { message: string }[]; suites: Suite[] }) : undefined;
  return { status: ran.status, specs: said ? specsIn(said.suites) : [], errors: said?.errors.map((one) => firstLine(plain(one.message))) ?? [], said: printed(ran) };
}

/** The tests of a report that are in one file of `tests/`, as "sweep/layouts.spec.ts". */
const inFile = (specs: Spec[], file: string): Spec[] => specs.filter((one) => one.file === file);
const passed = (specs: Spec[]): Spec[] => specs.filter((one) => one.status === 'expected');
const failed = (specs: Spec[]): Spec[] => specs.filter((one) => one.status === 'unexpected');
const skipped = (specs: Spec[]): Spec[] => specs.filter((one) => one.status !== 'expected' && one.status !== 'unexpected');
/** What a Playwright run said, in a few lines. It is the report, and it goes with every failure. */
const ofRun = (ran: { status: number | null; specs: Spec[]; errors: string[] }): string[] => [
  `Exit ${ran.status}. ${passed(ran.specs).length} passed, ${failed(ran.specs).length} failed, ${skipped(ran.specs).length} skipped.`,
  ...ran.specs.filter((one) => one.status !== 'expected').map((one) => `  ${one.status}: ${one.file}: ${one.title}${one.why ? `: ${one.why}` : ''}`),
  ...ran.errors.map((one) => `  error: ${one}`),
];

type LintFinding = { filePath: string; errorCount: number; warningCount: number; messages: { line: number; ruleId: string | null; message: string }[] };

/** `npm run lint` in the copy: each problem ESLint reports, and where it is. */
function linted(copy: Copy): { status: number | null; problems: string[]; said: string } {
  const report = 'eslint-report.json';
  const ran = run([ESLINT, '.', '--format', 'json', '--output-file', report], copy.folder);
  if (!existsSync(join(copy.folder, report))) return { status: ran.status, problems: [`ESLint wrote no report:\n${printed(ran)}`], said: printed(ran) };
  const findings = JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as LintFinding[];
  const problems = findings.flatMap((file) => file.messages.map((one) => `${where(copy, inside(copy.folder, file.filePath), one.line)}: ${one.message}${one.ruleId ? ` (${one.ruleId})` : ''}`));
  return { status: ran.status, problems: [...problems, ...(ran.status !== 0 && problems.length === 0 ? [`ESLint exited with code ${ran.status}:\n${printed(ran)}`] : [])], said: printed(ran) };
}

/** `npm run typecheck` in the copy: each line TypeScript reports in a file of Task 1.13, and each line it reports elsewhere. */
function typed(copy: Copy): { status: number | null; ofTheTask: string[]; elsewhere: string[] } {
  const ran = run([TSC, '--noEmit'], copy.folder);
  const out = { status: ran.status, ofTheTask: [] as string[], elsewhere: [] as string[] };
  for (const line of plain(ran.stdout).split('\n')) {
    const head = /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line);
    if (!head) continue;
    const file = head[1]!.replaceAll('\\', '/');
    (copy.ofTheTask.includes(file) ? out.ofTheTask : out.elsewhere).push(`${where(copy, file, Number(head[2]))}: ${head[3]}`);
  }
  if (ran.status !== 0 && out.ofTheTask.length + out.elsewhere.length === 0) out.ofTheTask.push(`tsc exited with code ${ran.status}:\n${printed(ran)}`);
  return out;
}

// What the plan promises, read from its Expected lines.

/** What Step 4 of Task 1.13 says: "Expected: PASS. 50 tests in 3 files ... `layouts.spec.ts` runs 37 (... 24 sweep tests, 12 accessibility tests and 1 test of the sweep), ... `behaviours.spec.ts` 11 and ... `smoke.spec.ts` 2." */
function promised(plan: Plan): { total: number; files: number; layouts: number; sweep: number; a11y: number; self: number; behaviours: number; smoke: number } {
  const said = section(plan, headingOfTask('1.13')).lines.find((line) => /^Expected: PASS\. \d+ tests in \d+ files, and all of them pass/.test(line)) ?? '';
  const found = /^Expected: PASS\. (\d+) tests in (\d+) files, and all of them pass: this task's `layouts\.spec\.ts` runs (\d+) \([^)]*so (\d+) sweep tests, (\d+) accessibility tests and (\d+) test of the sweep\), Task 1\.10's `behaviours\.spec\.ts` (\d+) and Task 1\.1's `smoke\.spec\.ts` (\d+)\./.exec(said);
  if (!found) throw new Error(`Step 4 of Task 1.13 does not say how many tests pass, in the form this test reads: "${said}"`);
  const number = (at: number): number => Number(found![at]);
  return { total: number(1), files: number(2), layouts: number(3), sweep: number(4), a11y: number(5), self: number(6), behaviours: number(7), smoke: number(8) };
}

/** What Step 5 of Task 1.13 says of the sheets: "`npm run sheets` runs 15 tests: 5 pass ... and 10 are skipped". */
function promisedSheets(plan: Plan): { total: number; passed: number; skipped: number } {
  const said = section(plan, headingOfTask('1.13')).lines.find((line) => line.startsWith('Expected: both exit with 0.')) ?? '';
  const found = /`npm run sheets` runs (\d+) tests: (\d+) pass .*? and (\d+) are skipped/.exec(said);
  if (!found) throw new Error(`Step 5 of Task 1.13 does not say how many of the sheets pass and how many are skipped, in the form this test reads: "${said}"`);
  return { total: Number(found[1]), passed: Number(found[2]), skipped: Number(found[3]) };
}

// Every copy of this file, clean or with faults, is removed once the last test is over.
afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

describe('plan.md Task 1.13, copied as the task says', () => {
  let clean: Copy;

  beforeAll(() => {
    clean = newCopy(PLAN);
  });

  // The numbers of the runs. They are printed, so that a report can quote them.
  const say = (lines: string[]): void => console.log(lines[0]);

  it('lists as many tests as Step 4 of the task says, in the files it names', () => {
    const ran = play(['--project=sweep', '--list'], clean, 'list-report.json');
    const said = promised(PLAN);
    const layouts = inFile(ran.specs, 'sweep/layouts.spec.ts').length;
    const behaviours = inFile(ran.specs, 'sweep/behaviours.spec.ts').length;
    const smoke = inFile(ran.specs, 'sweep/smoke.spec.ts').length;
    const files = new Set(ran.specs.map((one) => one.file)).size;
    say(ofRun(ran));
    expect(
      [
        ...(ran.status !== 0 ? [`playwright test --project=sweep --list exited with code ${ran.status}.`] : []),
        ...(ran.specs.length !== said.total || files !== said.files ? [`It lists ${ran.specs.length} tests in ${files} files. Step 4 of Task 1.13 says ${said.total} in ${said.files}.`] : []),
        ...(layouts !== said.layouts ? [`It lists ${layouts} tests of layouts.spec.ts. Step 4 says ${said.layouts}.`] : []),
        ...(behaviours !== said.behaviours ? [`It lists ${behaviours} tests of behaviours.spec.ts. Step 4 says ${said.behaviours}.`] : []),
        ...(smoke !== said.smoke ? [`It lists ${smoke} tests of smoke.spec.ts. Step 4 says ${said.smoke}.`] : []),
        ...(said.layouts !== said.sweep + said.a11y + said.self ? [`Step 4 says ${said.layouts} tests of layouts.spec.ts, and ${said.sweep} + ${said.a11y} + ${said.self} is not that.`] : []),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 180_000);

  it('passes the tests of layouts.spec.ts, and skips none', () => {
    const ran = play(['--project=sweep', LAYOUTS_SPEC.slice('tests/'.length)], clean, 'layouts-report.json');
    const said = promised(PLAN);
    say(ofRun(ran));
    expect(
      [
        ...(ran.status !== 0 ? [`playwright test --project=sweep tests/sweep/layouts.spec.ts exited with code ${ran.status}.`] : []),
        ...(passed(ran.specs).length !== said.layouts || ran.specs.length !== said.layouts || ran.errors.length > 0
          ? [`${passed(ran.specs).length} of ${ran.specs.length} listed tests pass, ${failed(ran.specs).length} fail and ${skipped(ran.specs).length} are skipped. Step 4 of Task 1.13 says ${said.layouts}.`]
          : []),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 240_000);

  it('writes the sheets, and skips a type that has no layout, each with a reason', () => {
    const ran = play(['--project=tools', SHEETS_SPEC.slice('tests/'.length)], clean, 'sheets-report.json');
    const said = promisedSheets(PLAN);
    const reasons = skipped(ran.specs).flatMap((one) => one.reasons);
    say(ofRun(ran));
    expect(
      [
        ...(ran.status !== 0 ? [`playwright test --project=tools tests/tools/sheets.spec.ts exited with code ${ran.status}.`] : []),
        ...(ran.specs.length !== said.total || passed(ran.specs).length !== said.passed || skipped(ran.specs).length !== said.skipped || failed(ran.specs).length > 0
          ? [`${ran.specs.length} tests ran: ${passed(ran.specs).length} passed, ${failed(ran.specs).length} failed and ${skipped(ran.specs).length} skipped. Step 5 of Task 1.13 says ${said.total}: ${said.passed} pass and ${said.skipped} are skipped.`]
          : []),
        ...(reasons.length === skipped(ran.specs).length && reasons.every((one) => /^no layout of the type [\w-]+ is built yet$/.test(one)) ? [] : [`The skipped tests give these reasons: ${reasons.join(' | ') || 'none'}.`]),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 240_000);

  it('writes the gallery', () => {
    const ran = play(['--project=tools', GALLERY_SPEC.slice('tests/'.length)], clean, 'gallery-report.json');
    say(ofRun(ran));
    expect(ran.status === 0 && ran.specs.length > 0 && failed(ran.specs).length === 0 ? [] : ofRun(ran), ofRun(ran).join('\n')).toEqual([]);
  }, 180_000);

  it('passes the lint', () => {
    const lint = linted(clean);
    console.log(`Lint: exit ${lint.status}, ${lint.problems.length} problems.`);
    expect(lint.problems, lint.said).toEqual([]);
  }, 180_000);

  it('passes the type check in every file of the task', () => {
    const type = typed(clean);
    // What the other files say is printed too: the generator of Task 1.11 and the test of Task 1.12 are not this task's.
    for (const line of [`Type check: ${type.ofTheTask.length} errors in a file of Task 1.13, ${type.elsewhere.length} elsewhere, exit ${type.status}.`, ...type.elsewhere.map((one) => `  ${one}`)]) console.log(line);
    expect(type.ofTheTask).toEqual([]);
  }, 240_000);
});

// The faults. Each is the plan as issue #49 found it.

/** A sweep test that imports the library the plain way, as the plan had it. Playwright's loader then reads `import.meta.glob`, which is not a function in Node. */
const PLAIN_IN_LAYOUTS: Fault = {
  file: LAYOUTS_SPEC,
  good: [
    "const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');",
    "const { THEMES } = await library<Themes>('/src/site/themes/index.ts');",
    "const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');",
    "const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');",
  ].join('\n'),
  fault: [
    "import { LAYOUTS } from '../../src/site/contract/catalog';",
    "import { THEMES } from '../../src/site/themes';",
    "import { serveGallery } from '../helpers/serve';",
    "import { WIDTHS, measure } from './sweep';",
  ].join('\n'),
};
/** The sheets test that imports the library the plain way. */
const PLAIN_IN_SHEETS: Fault = {
  file: SHEETS_SPEC,
  good: [
    "const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');",
    "const { THEMES } = await library<Themes>('/src/site/themes/index.ts');",
    "const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');",
    "const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');",
  ].join('\n'),
  fault: [
    "import { LAYOUTS } from '../../src/site/contract/catalog';",
    "import { THEMES } from '../../src/site/themes';",
    "import { SECTION_TYPES } from '../../src/site/spec/design';",
    "import { serveGallery } from '../helpers/serve';",
  ].join('\n'),
};
/** The context of a layout page with no `href`, as the plan had it. */
const NO_HREF: Fault = { file: SWEEP, good: 'href: (target: string) => target, ', fault: '' };
/** A name that nothing uses, as the plan had it, in each of two files. */
const UNUSED_MOD: Fault = { file: LAYOUTS_SPEC, good: 'for (const key of LAYOUTS.keys()) {', fault: 'for (const [key, mod] of LAYOUTS) {' };
const UNUSED_WRITE: Fault = { file: SHEETS_SPEC, good: "import { mkdirSync } from 'node:fs';", fault: "import { mkdirSync, writeFileSync } from 'node:fs';" };
/** No skip for a type that has no layout, as the plan had it: the test waits for an iframe that is not there. */
const NO_SKIP: Fault = { file: SHEETS_SPEC, good: 'test.skip(![...LAYOUTS.keys()].some((key) => key.startsWith(`${type}-`)), `no layout of the type ${type} is built yet`);', fault: '' };

const NOT_A_FUNCTION = /glob is not a function/;

describe('the same checks on copies with the faults of #49 put back', () => {
  it('list no sweep test at all when one imports the library the plain way, and say why', () => {
    const ran = play(['--project=sweep', '--list'], newCopy(PLAN, [PLAIN_IN_LAYOUTS]), 'list-report.json');
    expect(
      [
        ...(ran.status === 0 ? ['playwright test --project=sweep --list passed with the plain import.'] : []),
        ...(ran.specs.length > 0 ? [`It lists ${ran.specs.length} tests.`] : []),
        ...(ran.errors.some((one) => NOT_A_FUNCTION.test(one)) ? [] : ['It does not say that `glob` is not a function.']),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 180_000);

  it('run no sheet when the sheets test imports the library the plain way, and say why', () => {
    const ran = play(['--project=tools', SHEETS_SPEC.slice('tests/'.length)], newCopy(PLAN, [PLAIN_IN_SHEETS]), 'sheets-report.json');
    expect(
      [
        ...(ran.status === 0 ? ['The sheets passed with the plain import.'] : []),
        ...(ran.specs.length > 0 ? [`${ran.specs.length} tests ran.`] : []),
        ...(ran.errors.some((one) => NOT_A_FUNCTION.test(one)) ? [] : ['It does not say that `glob` is not a function.']),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 180_000);

  it("report a context with no `href`, in tests/sweep/sweep.ts, on its line of the plan", () => {
    const type = typed(newCopy(PLAN, [NO_HREF]));
    expect(type.ofTheTask, type.ofTheTask.join('\n')).toEqual([expect.stringMatching(/^tests\/sweep\/sweep\.ts, plan\.md line \d+: error TS2741: Property 'href' is missing/)]);
  }, 240_000);

  it("report each name that nothing uses, on its line of the plan: 'mod' and 'writeFileSync'", () => {
    const lint = linted(newCopy(PLAN, [UNUSED_MOD, UNUSED_WRITE]));
    expect(lint.problems, lint.said).toEqual([
      expect.stringMatching(/^tests\/sweep\/layouts\.spec\.ts, plan\.md line \d+: 'mod' is assigned a value but never used\./),
      expect.stringMatching(/^tests\/tools\/sheets\.spec\.ts, plan\.md line \d+: 'writeFileSync' is defined but never used\./),
    ]);
  }, 180_000);

  it('fail the sheet of every type that has no layout, when nothing skips it', () => {
    const said = promisedSheets(PLAN);
    // A short wait for each: the fault is that each test waits for an iframe that is not there.
    const ran = play(['--project=tools', SHEETS_SPEC.slice('tests/'.length), '--timeout=1500'], newCopy(PLAN, [NO_SKIP]), 'sheets-report.json');
    const waiting = failed(ran.specs).filter((one) => /timeout|toBeVisible/i.test(one.why)).length;
    expect(
      [
        ...(ran.status === 0 ? ['The sheets passed with no skip for a type that has no layout.'] : []),
        ...(failed(ran.specs).length !== said.skipped || waiting !== said.skipped ? [`${failed(ran.specs).length} tests fail, ${waiting} of them waiting until the test times out. Step 5 of Task 1.13 says ${said.skipped} types have no layout.`] : []),
        ...(passed(ran.specs).length !== said.passed ? [`${passed(ran.specs).length} pass. Step 5 says ${said.passed}.`] : []),
      ],
      ofRun(ran).join('\n'),
    ).toEqual([]);
  }, 240_000);
});

// What is read in the plan and not run: Task 1.14 and the two helpers.

/** The version the table of Global Constraints gives the Fontsource packages, and the one Step 3 of Task 1.14 installs `archivo` at. */
function archivoVersions(plan: Plan): { table: string | undefined; step: string | undefined } {
  const row = table(section(plan, /^## Global Constraints/), /^\| Package \| Version \| Package \| Version \|$/).find((cells) => cells.includes('Fontsource packages'));
  const said = section(plan, headingOfTask('1.14')).lines.find((line) => line.startsWith('Add `src/site/fonts/sources/archivo.json`')) ?? '';
  return { table: row?.[row.indexOf('Fontsource packages') + 1], step: /npm install --save-dev @fontsource-variable\/archivo@(\d+\.\d+\.\d+)/.exec(said)?.[1] };
}

/** The lines that import a value from the library the plain way, in a block of the plan. */
const plainImports = (one: { body: string[] }): string[] => one.body.filter((line) => /^import\s+(?!type\b)[^;]*from\s+'\.\.\/\.\.\/src\/site\//.test(line));

/** The options the helper of a block gives `createServer`, line by line. */
function serverOptions(one: { body: string[] } | undefined): string[] | undefined {
  const at = one?.body.findIndex((line) => line.includes('createServer({')) ?? -1;
  if (!one || at === -1) return undefined;
  const end = one.body.findIndex((line, index) => index > at && line.trimStart().startsWith('})'));
  return one.body.slice(at + 1, end === -1 ? undefined : end).map((line) => line.trim());
}

/**
 * What is wrong with the loader of K.3, given the options the helper of Task 1.10 gives its own server, line by line.
 * It gives every one of them, and two of its own: nothing to look for to bundle, and a cache folder made for its process
 * and never under `node_modules`. Nothing wrong gives an empty list.
 */
function wrongLoader(loader: { body: string[] } | undefined, asPage: string[] | undefined): string[] {
  if (!loader) return ['K.3 gives no `tests/helpers/vite.ts`, so a sweep, gallery or sheet test cannot load the library.'];
  const wrong: string[] = [];
  const given = serverOptions(loader) ?? [];
  for (const line of asPage ?? []) {
    if (!given.includes(line)) wrong.push(`\`tests/helpers/vite.ts\` starts its Vite server without an option \`tests/helpers/page.ts\` of Task 1.10 gives: ${line}`);
  }
  if (!loader.body.some((line) => line.trim() === 'optimizeDeps: { noDiscovery: true },')) wrong.push('`tests/helpers/vite.ts` does not tell its Vite server to look for no dependencies to bundle: with nothing telling it where to start, the server crawls `index.html`, and so the whole builder.');
  const cache = loader.body.find((line) => line.trimStart().startsWith('cacheDir:'));
  if (!cache) wrong.push('`tests/helpers/vite.ts` gives its Vite server no cache folder of its own.');
  else if (!cache.includes('mkdtempSync(') || cache.includes('node_modules')) wrong.push(`\`tests/helpers/vite.ts\` keeps its cache in a folder that is not made for its process, or that is under \`node_modules\`: ${cache.trim()}`);
  return wrong;
}

/** What is wrong with Task 1.14 and the two helpers, as a reading of the plan. Nothing wrong gives an empty list. */
function readWrongly(plan: Plan): string[] {
  const wrong: string[] = [];
  const versions = archivoVersions(plan);
  if (!versions.step) wrong.push('Step 3 of Task 1.14 installs `@fontsource-variable/archivo` at no version.');
  else if (versions.table !== versions.step) wrong.push(`Step 3 of Task 1.14 installs \`archivo\` at ${versions.step}, and the table of Global Constraints gives ${versions.table ?? 'no version'} for the Fontsource packages.`);
  if (blocks(section(plan, headingOf('D.4'))).some((one) => one.before.includes('`src/site/tokens/presets/ember.ts`'))) wrong.push('D.4 prints `src/site/tokens/presets/ember.ts`, which Task 1.5 made.');
  const page = blockOf(plan, headingOfTask('1.14'), ['`tests/sweep/page.spec.ts`'], 'tests/sweep/page.spec.ts');
  for (const line of plainImports(needed(page, 'tests/sweep/page.spec.ts'))) wrong.push(`page.spec.ts imports the library the plain way: ${line}`);
  if (section(plan, headingOfTask('1.14')).lines.some((line) => /\*\*Protected:\*\*/.test(line))) wrong.push('Task 1.14 has a **Protected:** part, and the vision protects none of its files.');
  const pageHelper = blockOf(plan, headingOfTask('1.10'), ['`tests/helpers/page.ts`'], 'tests/helpers/page.ts');
  const loader = blockOf(plan, headingOf('K.3'), ['`tests/helpers/vite.ts`:'], VITE);
  wrong.push(...wrongLoader(loader, serverOptions(needed(pageHelper, 'tests/helpers/page.ts'))));
  return wrong;
}

/** The Step 3 of Task 1.14 as the plan had it: the package is installed at no version. */
const NO_VERSION: Parameters<typeof edited>[1][number] = {
  from: /^Add `src\/site\/fonts\/sources\/archivo\.json` with `@fontsource-variable\/archivo` and the file `archivo-latin-wght-normal\.woff2`\. Install that package at the version/,
  to: 'Add `src/site/fonts/sources/archivo.json` with `@fontsource-variable/archivo` and the file `archivo-latin-wght-normal.woff2`, install that package, and run `node scripts/copy-fonts.mjs`.',
};
/** D.4 as the plan had it: the preset Task 1.5 made, printed again. */
const EMBER_AGAIN = [
  '`src/site/tokens/presets/ember.ts`:',
  '',
  '```ts',
  'import type { ColourPreset } from \'./types\';',
  '',
  'export default {',
  "  id: 'ember',",
  '} satisfies ColourPreset;',
  '```',
  '',
].join('\n');

describe('Task 1.14 and the two helpers, read in the plan', () => {
  it('are as #49 asks', () => {
    expect(readWrongly(PLAN)).toEqual([]);
  });

  it('and the reading reports each fault when it is put back into a copy of the plan', () => {
    expect(readWrongly(edited(PLAN, [NO_VERSION]))).toEqual(['Step 3 of Task 1.14 installs `@fontsource-variable/archivo` at no version.']);
    expect(readWrongly(edited(PLAN, [{ from: '`src/site/themes/styles/bold.css`:', to: (line: string) => EMBER_AGAIN + line }]))).toContain('D.4 prints `src/site/tokens/presets/ember.ts`, which Task 1.5 made.');
    expect(readWrongly(edited(PLAN, [{ from: "type Project = typeof import('../../src/site/generator/project');", to: "import { generateProject } from '../../src/site/generator/project';" }]))).toEqual([
      expect.stringMatching(/^page\.spec\.ts imports the library the plain way: import \{ generateProject \} from '\.\.\/\.\.\/src\/site\/generator\/project';$/),
    ]);
    expect(readWrongly(edited(PLAN, [{ from: /^- Create: `src\/site\/fonts\/sources\/archivo\.json`, `public\/fonts\/archivo\/\*`$/, to: (line: string) => `${line}\n**Protected:** \`public/fonts/**\`.` }]))).toContain('Task 1.14 has a **Protected:** part, and the vision protects none of its files.');
    const loader = needed(blockOf(PLAN, headingOf('K.3'), ['`tests/helpers/vite.ts`:'], VITE), VITE);
    const asPage = serverOptions(needed(blockOf(PLAN, headingOfTask('1.10'), ['`tests/helpers/page.ts`'], 'tests/helpers/page.ts'), 'tests/helpers/page.ts'));
    // The loader with `ws: false` taken out again, as it was before issue #143: its server then lacks an option of Task 1.10's helper.
    const withoutSocket = { ...loader, body: loader.body.map((line: string) => line.replace('server: { middlewareMode: true, ws: false },', 'server: { middlewareMode: true },')) };
    expect(wrongLoader(withoutSocket, asPage)).toEqual(['`tests/helpers/vite.ts` starts its Vite server without an option `tests/helpers/page.ts` of Task 1.10 gives: server: { middlewareMode: true, ws: false },']);
    // With nothing said about dependencies, the server would crawl the builder again (pull request #194).
    expect(wrongLoader({ ...loader, body: loader.body.filter((line: string) => !line.includes('optimizeDeps:')) }, asPage)).toEqual(['`tests/helpers/vite.ts` does not tell its Vite server to look for no dependencies to bundle: with nothing telling it where to start, the server crawls `index.html`, and so the whole builder.']);
    // With its cache where the test server keeps its own, a server in a worker would write over what that one bundled (pull request #194).
    expect(wrongLoader({ ...loader, body: loader.body.map((line: string) => (line.trimStart().startsWith('cacheDir:') ? "    cacheDir: 'node_modules/.vite'," : line)) }, asPage)).toEqual(['`tests/helpers/vite.ts` keeps its cache in a folder that is not made for its process, or that is under `node_modules`: cacheDir: \'node_modules/.vite\',']);
    expect(readWrongly(edited(PLAN, [{ from: /^`tests\/helpers\/vite\.ts`:$/, to: '`tests/helpers/none.ts`:' }]))).toEqual(['K.3 gives no `tests/helpers/vite.ts`, so a sweep, gallery or sheet test cannot load the library.']);
  });
});
