import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';
import { renderFile } from './plan-files-under-src-site';
import { blocks, edited, readPlan, section, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue #24. plan.md gives its code and its tests as blocks in its text. This copies what a builder makes for Tasks 1.1
 * to 1.12 into a scratch folder, task by task, and runs what Tasks 1.11 and 1.12 say to run. No workaround is applied. So
 * the plan is held to its own standard for the two tasks:
 *
 * - `scripts/make-placeholders.mjs` (Task 1.11, Step 4) records the 16 placeholders, named as the generator reads them;
 * - `npx vitest run tests/generated` passes as many tests as the plan promises: 18 in `project.test.ts`, 31 in
 *   `worker.test.ts` (Step 6 of Task 1.11), and 28 in `checks.test.ts` (Step 4 of Task 1.12), the 29th being the test
 *   that reports the kit's check as not run where Python is missing;
 * - `npx tsc --noEmit` reports nothing in a file the plan gives;
 * - the kit's own `check_site.py`, unchanged, passes on a generated site, which is one of those tests;
 * - the security policy of a generated site is whole: no placeholder of a template is left in `_headers` or in the
 *   headers the Worker answers with. No check of the kit, of Task 1.11 or of Task 1.12 saw the one the first pull
 *   request of issue #24 left there: the kit reads lower-case names in files of certain extensions, `_headers` being
 *   none of them.
 *
 * Tasks 1.1 to 1.5 are built, so their files are the repository's. Tasks 1.6 to 1.12 are the plan's blocks, and the
 * generator (G.2) is written as G.2 says at its head: without the lines marked `(Task 1.15)` and `(Task 1.16)`, and with
 * the line each `// Task 1.11 writes:` comment gives.
 *
 * What the plan gives no code for stands in, each written as the plan's words say, under
 * `tests/unit/plan-tasks-1-11-stand-ins/` or made below. A stand-in is never a file of the plan: it is marked as one.
 *
 * - The five layouts of Task 1.9, which it only describes (plan-reference-layouts.ts).
 * - `renderDocument` of Task 1.8: F.4 gives a shape and no code (plan-files-under-src-site.ts).
 * - The Worker port of Appendix H: `src/index.js` from the kit's own file and the table; `src/inquiry.js` and the two
 *   emails from plan-appendix-h-worker.ts; `emails.ts` (G.6).
 * - The three guides of G.5, `fillHandoff`, `photos.ts` and `placeholders/index.ts`, from their prose.
 * - `src/site/check/structure.ts`: ported rule for rule from the kit's `check_site.py`, plus the rows of K.1.
 *
 * Last, the same is run on copies with the faults of the issue put back into the plan, each fault where it was. The
 * check that owns a fault must report it, so none passes by looking at nothing. One fault is the first pull request's
 * own: the security policy Task 1.11 wrote with two placeholders left in it.
 *
 * The blocks are found by their headings and by the line that names them, not by line number, so that editing the plan
 * does not break this. Each copy goes inside the repository, under `artifacts/`, in a folder git ignores, so that it finds
 * the installed packages. Each is removed after the tests.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const ARTIFACTS = join(ROOT, 'artifacts', 'plan-tasks-1-11-to-1-12');
const STAND_INS = join(ROOT, 'tests', 'unit', 'plan-tasks-1-11-stand-ins');
// What "npx vitest" and "npx tsc" run when the packages are installed.
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

/** The three packages Step 3 of Task 1.6 brings in, for the copy's two scripts. */
const PACKAGES = ['@fontsource-variable/fraunces@5.3.0', '@fontsource-variable/inter@5.3.0', 'lucide-static@1.79.0'];
/** The files of main that Tasks 1.1 to 1.5 made: the settings and the formats. (`src/server` is a tree of its own: since Task 4.1 its `index.ts` imports its sibling files.) */
const OF_MAIN = ['package.json', 'tsconfig.json', 'vite.config.ts', 'playwright.config.ts', 'wrangler.jsonc', 'eslint.config.js', 'src/builder/main.tsx'] as const;
const TREES_OF_MAIN = ['src/site/spec', 'src/site/tokens', 'src/server'] as const;
const PROJECT = 'tests/generated/project.test.ts';
const WORKER = 'tests/generated/worker.test.ts';
const CHECKS = 'tests/generated/checks.test.ts';

// ---------- Reading the plan ----------

const headingOf = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);
const text = (body: string[]): string => `${body.join('\n')}\n`;
const CODE = ['ts', 'tsx', 'js', 'mjs', 'css', 'json', 'jsonc', 'html'];
const isFence = (line: string): boolean => /^(`{3,}|~{3,})/.test(line);
/** A file the plan names on a line, in backticks. The first one on the line. */
const fileNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+|[\w.-]+\.(?:ts|tsx|js|mjs|json|jsonc|css|html))`/.exec(line)?.[1];

/** A file the plan gives, and the line of the plan that its first line is on. */
type Given = { file: string; body: string[]; line: number };

/** What a task lists under "Files:": the paths in backticks on its "Test" lines. A bare name continues the folder before it. */
function testsOfTask(part: { lines: string[] }): string[] {
  const out: string[] = [];
  for (const line of part.lines) {
    const row = /^- Test: (.*)$/.exec(line);
    if (!row) continue;
    let folder = '';
    for (const [, path] of row[1]!.matchAll(/`([^`]+)`/g)) {
      folder = path!.includes('/') ? path!.slice(0, path!.lastIndexOf('/') + 1) : folder;
      out.push(path!.includes('/') ? path! : `${folder}${path}`);
    }
  }
  return out;
}

/**
 * The files a task gives, in the order the plan has them. A block is a file when the line above it names one. A code
 * block that nothing names is the task's next test file. A block that only shows a piece of code is skipped.
 */
function filesOf(plan: Plan, id: string): Given[] {
  const out: Given[] = [];
  const tests = testsOfTask(section(plan, headingOf(id)));
  let next = 0;
  for (const one of blocks(section(plan, headingOf(id)))) {
    if (!CODE.includes(one.lang)) continue;
    const file = fileNamed(one.before) ?? (isFence(one.before) ? undefined : tests[next++]);
    if (file) out.push({ file, body: one.body, line: one.line });
  }
  return out;
}

/** The code blocks of an appendix section that are whole files. */
const filesUnder = (plan: Plan, heading: RegExp): Given[] =>
  blocks(section(plan, heading)).flatMap((one) => {
    const file = fileNamed(one.before);
    return file && CODE.includes(one.lang) ? [{ file, body: one.body, line: one.line }] : [];
  });

/** The block of a section whose line above names the file at `path` in backticks. It stops when there is not exactly one. */
function fileUnder(plan: Plan, heading: RegExp, path: string): Given {
  const found = blocks(section(plan, heading)).filter((one) => one.before.includes(`\`${path}\``));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} blocks under ${heading} for ${path}, and this reads one.`);
  return { file: path, body: found[0]!.body, line: found[0]!.line };
}

/** The block of a section that holds `code`, which names no file: its body, and the line its first line is on. */
function unnamed(plan: Plan, heading: RegExp, is: (one: Block) => boolean, what: string): { body: string[]; line: number } {
  const found = blocks(section(plan, heading)).find((one) => is(one));
  if (!found) throw new Error(`plan.md gives no ${what} under ${heading}.`);
  return { body: found.body, line: found.line };
}

const BOOT_SAID = /^`src\/site\/generator\/scripts\.ts` puts them together\. `boot\.js` holds three lines: two comments and `'use strict';`\.$/;

/** What Tasks 1.6 to 1.10 give, in the order a builder makes them. A file a later task leaves in a new state is written over. */
function tasks1_6To1_10(plan: Plan): Given[] {
  const files = new Map<string, Given>();
  const put = (one: Given): void => {
    files.set(one.file, one);
  };
  for (const one of filesOf(plan, '1.6')) put(one);
  put({ ...unnamed(plan, headingOf('1.6'), (one) => one.lang === 'ts' && one.body.some((line) => line.includes("'vitest/config'")), 'vitest.config.ts in Task 1.6'), file: 'vitest.config.ts' });
  for (const one of [...filesUnder(plan, /^### D\.1 /), ...filesUnder(plan, /^### D\.2 /), ...filesUnder(plan, /^### D\.3 /), ...filesUnder(plan, /^### E\.1 /)]) put(one);
  for (const one of [...filesOf(plan, '1.7'), ...filesUnder(plan, /^### E\.2 /), ...filesUnder(plan, /^### E\.3 /)]) put(one);
  for (const one of [...filesOf(plan, '1.8'), ...filesUnder(plan, /^### B\.5 /), ...filesUnder(plan, /^### E\.4 /), ...filesUnder(plan, /^### F\.1 /)]) put(one);
  for (const one of filesOf(plan, '1.9')) put(one);
  // Task 1.10, Step 3: the interactions, the script builder, the fixture pages and boot.js.
  const f2 = section(plan, /^### F\.2 /);
  for (const one of blocks(f2)) {
    const named = /^`([\w-]+\.js)`:$/.exec(one.before)?.[1];
    if (one.lang === 'js' && named) put({ file: `src/site/behaviours/${named}`, body: one.body, line: one.line });
  }
  put({ ...fileUnder(plan, /^### F\.2 /, 'src/site/generator/scripts.ts'), file: 'src/site/generator/scripts.ts' });
  for (const one of blocks(section(plan, /^### F\.3 /))) {
    const named = /^`([\w-]+\.html)`:$/.exec(one.before)?.[1];
    if (one.lang === 'html' && named) put({ file: `tests/fixtures/pages/${named}`, body: one.body, line: one.line });
  }
  const said = plan.findIndex((line) => BOOT_SAID.test(line));
  if (said === -1) throw new Error('F.2 of plan.md no longer says of boot.js that it holds three lines.');
  put({ file: 'src/site/behaviours/boot.js', body: ['// Boot.', '// Every interaction below finds its own elements.', "'use strict';"], line: said + 1 });
  for (const one of filesOf(plan, '1.10')) put(one);
  return [...files.values()];
}

// ---------- The generator of G.2, as Task 1.11 writes it ----------

/** A line is a later task's when the last thing on it is the comment `(Task 1.15)` or `(Task 1.16)` (G.2, at its head). */
const MARKED = /\(Task 1\.\d+\)\s*(?:\*\/)?\s*$/;
/** The comment that gives Task 1.11 a line of its own where a marked line stands. It keeps its indentation. */
const WRITES = /^(\s*)\/\/ Task 1\.11 writes: /;

/** G.2 as Task 1.11 writes it: its marked lines left out, and each `// Task 1.11 writes:` comment as the code it gives. */
const asTask111Writes = (body: string[]): string[] =>
  body.flatMap((line) => (MARKED.test(line) ? [] : [line.replace(WRITES, '$1')]));

/** The generator of G.2: the block of TypeScript that holds `generateProject`. */
function generatorOf(plan: Plan): Block {
  const found = blocks(section(plan, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
  if (!found) throw new Error('plan.md gives no generator under G.2: no block of TypeScript there holds "export async function generateProject(".');
  return found;
}

/** The block of G.2 that comes from a later task: the one whose first line is the label, as in "// head.ts (Task 1.15)". */
function fromALaterTask(plan: Plan, label: string): { body: string[]; line: number } {
  const found = blocks(section(plan, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body[0] === label);
  if (!found) throw new Error(`plan.md gives no block under G.2 whose first line is "${label}".`);
  return { body: found.body.slice(1), line: found.line + 1 };
}

/** Every width of every shape of E.1, as the names the generator reads a placeholder by: "placeholder-<shape>-<width>.webp". */
function placeholdersRead(plan: Plan): string[] {
  const shapes = blocks(section(plan, /^### E\.1 /)).find((one) => one.body.some((line) => line.startsWith('export const PHOTO_SHAPES')));
  if (!shapes) throw new Error('plan.md gives no PHOTO_SHAPES under E.1.');
  return shapes.body.flatMap((line) => {
    const row = /^ {2}'?([\w-]+)'?: \{ id: '[\w-]+', width: \d+, height: \d+, srcset: \[([\d, ]+)\] \},$/.exec(line);
    return row ? row[2]!.split(', ').map((width) => `placeholder-${row[1]}-${width}.webp`) : [];
  });
}

// ---------- The stand-ins ----------

const standIn = (name: string): string => readFileSync(join(STAND_INS, name), 'utf8').replaceAll('\r\n', '\n');

/** `src/index.js` of a client site: the kit's own file with the rows of the table of Appendix H applied, as the plan says to. */
function workerIndex(plan: Plan): string {
  const kit = readFileSync(join(ROOT, 'Website Redesign Kit', 'starter', 'src', 'index.js'), 'utf8').replaceAll('\r\n', '\n');
  const page = blocks(section(plan, /^## Appendix H: /)).find((one) => one.lang === 'js' && one.body.some((line) => line.startsWith('const NOT_FOUND_PAGE = ')));
  if (!page) throw new Error('Appendix H of plan.md gives no lines for the 404 page of src/index.js.');
  const open = 'const NOT_FOUND_PAGE = `';
  const start = kit.indexOf(open);
  const pieces = kit.slice(start + open.length, kit.lastIndexOf('`;')).split('{{business_name}}');
  if (start === -1 || pieces.length !== 3) throw new Error('The kit’s src/index.js no longer holds its 404 page in one template literal with two blanks.');
  // Row 6: each colour the kit's page holds becomes the blank of its role, where the kit's page has it.
  for (const [colour, blank] of [
    ['background: #FBFAF7; color: #0A3A3E;', 'background: {{bg}}; color: {{ink}};'],
    ['color: #2C5B5A;', 'color: {{body}};'],
    ['background: #2EC4B6; color: #0A3A3E;', 'background: {{action}}; color: {{onAction}};'],
  ] as const) {
    const where = pieces.findIndex((piece) => piece.includes(colour));
    if (where === -1) throw new Error(`The kit’s 404 page no longer holds "${colour}".`);
    pieces[where] = pieces[where]!.replace(colour, blank);
  }
  return [
    '// A STAND-IN, not a file of the plan. Appendix H gives no code for the Worker: it starts as a copy of the kit\'s file.',
    '// Cloudflare Worker for the site.',
    '//',
    '// Cloudflare serves the static files in /public directly. This Worker only',
    '// receives requests that match no file there: the quote form\'s endpoint,',
    '// and addresses that do not exist.',
    '',
    'import { handleInquiry } from "./inquiry.js";',
    '',
    '// Every answer the Worker builds is made by one of the two functions below, with the headers that _headers sets on',
    '// every file (Appendix H, row 7). Cloudflare applies that file to the files it serves, never to what a Worker answers.',
    'const SECURITY_HEADERS = JSON.parse("{{securityHeaders}}");',
    'const json = (payload, status = 200) =>',
    '  new Response(JSON.stringify(payload), { status, headers: { ...SECURITY_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" } });',
    'const page = (html, status = 200) =>',
    '  new Response(html, { status, headers: { ...SECURITY_HEADERS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });',
    '',
    'export default {',
    '  async fetch(request, env) {',
    '    const { pathname } = new URL(request.url);',
    '    let answer;',
    '    if (pathname === "/api/inquiry") answer = await handleInquiry(request, env, json, page);',
    '    else if (pathname.startsWith("/api/")) answer = json({ ok: false, error: "Not found." }, 404);',
    '    else answer = page(NOT_FOUND_PAGE, 404);',
    '    // One line per request (Appendix H, row 8): the method, the path and the status.',
    '    console.log(request.method, pathname, answer.status);',
    '    return answer;',
    '  },',
    '};',
    '',
    ...['NOT_FOUND_HEAD', 'NOT_FOUND_BODY', 'NOT_FOUND_FOOT'].map((name, at) => `const ${name} = \`${pieces[at]}\`;`),
    ...page.body,
    '',
  ].join('\n');
}

// ---------- A copy of the plan, and what the runs said ----------

type Origin = 'plan' | 'stand-in' | 'main';
/** A copy of the plan in a scratch folder: where each file came from, and for a file of the plan the line its first line is on. */
type Copy = { folder: string; origin: Map<string, Origin>; line: Map<string, number> };

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];
afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

function newCopy(plan: Plan): Copy {
  mkdirSync(ARTIFACTS, { recursive: true });
  const folder = mkdtempSync(join(ARTIFACTS, 'copy-'));
  FOLDERS.push(folder);
  const copy: Copy = { folder, origin: new Map(), line: new Map() };
  const write = (file: string, body: string, origin: Origin, line = 0): void => {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), body);
    copy.origin.set(file, origin);
    copy.line.set(file, line);
  };
  const given = (one: Given): void => write(one.file, text(one.body), 'plan', one.line);

  // Tasks 1.1 to 1.5 are built: their files are the repository's.
  for (const file of OF_MAIN) write(file, readFileSync(join(ROOT, file), 'utf8'), 'main');
  for (const tree of TREES_OF_MAIN) {
    for (const name of readdirSync(join(ROOT, tree))) {
      const path = join(tree, name);
      if (statSync(join(ROOT, path)).isFile()) write(path, readFileSync(join(ROOT, path), 'utf8'), 'main');
      else for (const inner of readdirSync(join(ROOT, path))) write(join(path, inner).split(sep).join('/'), readFileSync(join(ROOT, path, inner), 'utf8'), 'main');
    }
  }
  // The kit, read by two scripts and by the test of Task 1.12. It is copied and never changed.
  cpSync(join(ROOT, 'Website Redesign Kit'), join(folder, 'Website Redesign Kit'), { recursive: true });

  for (const one of tasks1_6To1_10(plan)) given(one);
  // The five layouts Task 1.9 only describes.
  for (const [file, body] of Object.entries(REFERENCE_LAYOUTS)) write(file, body, 'stand-in');

  // ---- Task 1.11 ----
  for (const one of filesOf(plan, '1.11')) given(one);
  const generator = generatorOf(plan);
  const head = fromALaterTask(plan, '// head.ts (Task 1.15)');
  // G.2 imports fillHandoff from ./guides, which Task 1.11 makes from its prose (G.5). A stand-in import here would be a second one (#137).
  write('src/site/generator/project.ts', `${asTask111Writes(generator.body).join('\n')}\n`, 'plan', generator.line);
  // Task 1.11 makes head.ts with both its functions, which are plain code. The generator imports it from Task 1.15.
  write('src/site/generator/head.ts', text(head.body), 'plan', head.line);
  given(fileUnder(plan, /^### G\.3 /, 'src/site/generator/config/site.config.js.template'));
  for (const template of ['wrangler.jsonc', '_headers', 'robots.txt', 'sitemap.xml', 'gitignore']) given(fileUnder(plan, /^### G\.4 /, `src/site/generator/worker/${template}`));
  // F.5: styles.ts, which the first "Create" line of Task 1.11 names, and ALL_LAYOUT_CSS, which F.5 says is in catalog.ts.
  given(fileUnder(plan, /^### F\.5 /, 'src/site/generator/styles.ts'));
  const all = unnamed(plan, /^### F\.5 /, (one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export const ALL_LAYOUT_CSS')), 'ALL_LAYOUT_CSS in F.5');
  const catalog = copy.line.get('src/site/contract/catalog.ts');
  if (catalog === undefined) throw new Error('Task 1.7 gives no src/site/contract/catalog.ts.');
  write('src/site/contract/catalog.ts', `${readFileSync(join(folder, 'src/site/contract/catalog.ts'), 'utf8')}\n${all.body.join('\n')}\n`, 'plan', catalog);
  // K.2: check-site.mjs, which Task 1.11 writes from K.2.
  given({ ...unnamed(plan, /^### K\.2 /, (one) => one.lang === 'js' && one.body[0] === '#!/usr/bin/env node', 'check-site.mjs in K.2'), file: 'src/site/generator/check-site.mjs' });

  // ---- What the plan gives no code for: the stand-ins ----
  write('src/site/generator/render.tsx', renderFile('1.8'), 'stand-in');
  write('src/site/generator/worker/index.js.template', workerIndex(plan), 'stand-in');
  write('src/site/generator/worker/inquiry.js', REFERENCE_WORKER['src/inquiry.js'] ?? '', 'stand-in');
  write('src/site/emails/emails.js.template', REFERENCE_WORKER['src/emails.js'] ?? '', 'stand-in');
  if (!REFERENCE_WORKER['src/inquiry.js'] || !REFERENCE_WORKER['src/emails.js']) throw new Error('The reference endpoint no longer holds src/inquiry.js and src/emails.js.');
  for (const [name, file] of [
    ['emails.ts.txt', 'src/site/emails/emails.ts'],
    ['guides.ts.txt', 'src/site/generator/guides.ts'],
    ['photos.ts.txt', 'src/site/generator/photos.ts'],
    ['placeholders-index.ts.txt', 'src/site/placeholders/index.ts'],
    ['README.md.txt', 'src/site/generator/guides/README.md'],
    ['SETUP-GUIDE.md.txt', 'src/site/generator/guides/SETUP-GUIDE.md'],
    ['HANDOFF.md.txt', 'src/site/generator/guides/HANDOFF.md'],
  ] as const) {
    write(file, standIn(name), 'stand-in');
  }

  // ---- Task 1.12: its test from the plan, and the structure check, which the plan gives no code for ----
  for (const one of filesOf(plan, '1.12')) given(one);
  write('src/site/check/structure.ts', standIn('structure.ts.txt'), 'stand-in');
  return copy;
}

type Ran = { status: number | null; stdout: string; stderr: string };

/**
 * Runs node in a folder, with LF line endings on every system. The variables that mark this process as a test worker are
 * left out, so that the run inside is a run of its own. No colour is printed, because the output is read.
 */
function run(args: string[], cwd: string): Ran {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  env.NO_COLOR = '1';
  env.CI = '1';
  const child = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  const lf = (value: string): string => value.replaceAll('\r\n', '\n');
  return { status: child.status, stdout: lf(child.stdout ?? ''), stderr: lf(child.stderr ?? '') };
}

/**
 * Where npm's own program is. An install of Node keeps it in one place on Windows and in another on Linux, where CI
 * runs. `npm run` also says where it is, in `npm_execpath`.
 */
function findNpm(): string {
  const candidates = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  const found = candidates.find((path) => path?.endsWith('npm-cli.js') && existsSync(path));
  if (!found) throw new Error('npm-cli.js was not found, so the three packages of Task 1.6 cannot be installed.');
  return found;
}

let packages = '';
/** The three packages of Task 1.6 Step 3, installed once beside the copies. */
function installed(): string {
  if (!packages) {
    packages = mkdtempSync(join(ARTIFACTS, 'packages-'));
    FOLDERS.push(packages);
    writeFileSync(join(packages, 'package.json'), '{ "name": "plan-tasks-1-11-to-1-12-packages", "private": true }\n');
    const ran = run([findNpm(), 'install', '--no-audit', '--no-fund', '--no-progress', ...PACKAGES], packages);
    if (ran.status !== 0) throw new Error(`npm install did not finish:\n${ran.stdout}${ran.stderr}`);
  }
  return packages;
}

type Assets = { fonts: Ran; icons: Ran; placeholders: Ran; files: string[] };

/** Task 1.6 Step 3 and Task 1.11 Step 4: the three scripts that make the assets the generator reads. */
function makeAssets(copy: Copy): Assets {
  const from = installed();
  for (const pkg of ['@fontsource-variable', 'lucide-static']) cpSync(join(from, 'node_modules', pkg), join(copy.folder, 'node_modules', pkg), { recursive: true });
  const fonts = run(['scripts/copy-fonts.mjs'], copy.folder);
  const icons = run(['scripts/build-icons.mjs'], copy.folder);
  const placeholders = run(['scripts/make-placeholders.mjs'], copy.folder);
  const dir = join(copy.folder, 'public', 'placeholders');
  return { fonts, icons, placeholders, files: existsSync(dir) ? readdirSync(dir).sort() : [] };
}

const firstLine = (value: string): string => value.split('\n')[0] ?? '';
/** A message without the colour codes a runner adds. Each one is ESC, then "[", digits and ";" and a letter. */
const plain = (value: string): string => value.split(String.fromCharCode(27)).map((part, at) => (at === 0 ? part : part.replace(/^\[[\d;]*[A-Za-z]/, ''))).join('');

/** Where a line of a file of a copy is: in the plan for a file of the plan, and in its own file for the others. */
function where(copy: Copy, file: string, line: number): string {
  const start = copy.line.get(file);
  const origin = copy.origin.get(file);
  if (start !== undefined && origin === 'plan') return `${file}, plan.md line ${start + line - 1}`;
  return `${file}${origin === 'stand-in' ? ', a stand-in' : origin === 'main' ? ', a file of main' : ''}, line ${line}`;
}

const inside = (folder: string, path: string): string => relative(folder, path).split(sep).join('/');

type Failure = { test: string; reason: string };
type TestFile = { file: string; total: number; passed: number; skipped: string[]; failures: Failure[]; couldNotRun: string };
type JsonReport = { testResults: { name: string; status: string; message: string; assertionResults: { fullName: string; status: string; failureMessages: string[] }[] }[] };

/** Runs test files of a copy, as "Run and see it pass" does, and reads what the run reported. */
function test(files: string[], copy: Copy): { status: number | null; files: TestFile[] } {
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', ...files, '--reporter=json', `--outputFile.json=${report}`], copy.folder);
  if (!existsSync(join(copy.folder, report))) throw new Error(`Vitest did not run:\n${ran.stdout}\n${ran.stderr}`);
  const json = JSON.parse(readFileSync(join(copy.folder, report), 'utf8')) as JsonReport;
  rmSync(join(copy.folder, report), { force: true });
  const reported: TestFile[] = json.testResults.map((file) => {
    const name = inside(copy.folder, file.name);
    const tests = file.assertionResults;
    const failures: Failure[] = tests
      .filter((one) => one.status !== 'passed' && one.status !== 'skipped' && one.status !== 'pending' && one.status !== 'todo' && one.status !== 'disabled')
      .map((one) => {
        const message = plain(one.failureMessages[0] ?? '');
        // The first line of the message, and the lines of the copy it names.
        const places = [...new Set([...message.split('\n').slice(0, 12).join('\n').matchAll(/\b((?:src|tests)\/[\w./-]+\.(?:tsx?|jsx?|mjs)):(\d+):\d+/g)].map((m) => where(copy, m[1]!, Number(m[2]))))];
        return { test: one.fullName, reason: `${firstLine(message) || one.status}${places.length > 0 ? ` (${places.slice(0, 3).join('; ')})` : ''}` };
      });
    // A file that could not be loaded reports no tests. Its own message says why, and where.
    if (tests.length === 0 && file.status !== 'passed') failures.push({ test: '(the file could not be run)', reason: firstLine(plain(file.message)) || file.status });
    return {
      file: name,
      total: tests.length,
      passed: tests.filter((one) => one.status === 'passed').length,
      skipped: tests.filter((one) => one.status !== 'passed' && !failures.some((failure) => failure.test === one.fullName)).map((one) => one.fullName),
      failures,
      couldNotRun:
        tests.length === 0 && file.status !== 'passed'
          ? plain(file.message)
              .split('\n')
              .map((line) => line.replaceAll(/[│╭╰─┬]/g, '').trim())
              .filter((line) => line !== '')
              .slice(0, 12)
              .join(' ')
          : '',
    };
  });
  for (const file of files) {
    if (!reported.some((one) => one.file === file)) reported.push({ file, total: 0, passed: 0, skipped: [], failures: [{ test: '(not run)', reason: 'Vitest found no tests in this file.' }], couldNotRun: '' });
  }
  return { status: ran.status, files: reported };
}

/** `npx tsc --noEmit` in a copy: each line TypeScript reports, with its place in the plan. */
function types(copy: Copy): string[] {
  const ran = run([TSC, '--noEmit'], copy.folder);
  if (ran.status === 0) return [];
  const errors = plain(ran.stdout)
    .split('\n')
    .map((line) => /^(.+?)\((\d+),\d+\): (error TS\d+:.*)$/.exec(line))
    .filter((found): found is RegExpExecArray => found !== null)
    .map((found) => `${where(copy, found[1]!.replaceAll('\\', '/'), Number(found[2]))}: ${found[3]}`);
  return errors.length > 0 ? errors : [`tsc exited with code ${ran.status}:\n${ran.stdout}${ran.stderr}`];
}

/** What a run said of each file, as a report names it: "18 of 18 pass", and why a file could not be run. */
const saidOf = (files: TestFile[]): string =>
  files
    .map((one) => `${one.file}: ${one.passed} of ${one.total} pass${one.skipped.length ? `, ${one.skipped.length} skipped` : ''}.${one.couldNotRun ? ` Could not be run: ${one.couldNotRun}` : ''}`)
    .join(' ');
const failing = (files: TestFile[]): string[] => files.flatMap((one) => one.failures.map((failure) => `${one.file} > ${failure.test}: ${failure.reason}`));
const names = (files: TestFile[], file: string): string[] => (files.find((one) => one.file === file)?.failures.map((failure) => failure.test) ?? []).sort();

/** What the last steps of Tasks 1.11 and 1.12 promise: `[project tests, worker tests, checks tests]`. */
function promised(): [number, number, number] {
  const line = section(PLAN, headingOf('1.11')).lines.find((one) => /^Expected: PASS, \d+ tests in `project\.test\.ts` and \d+ in `worker\.test\.ts`\.$/.test(one));
  const found = /PASS, (\d+) tests in `project\.test\.ts` and (\d+) in `worker\.test\.ts`/.exec(line ?? '');
  const checks = /Expected: PASS, (\d+) tests, or \d+ when Python is missing/.exec(section(PLAN, headingOf('1.12')).lines.find((one) => one.startsWith('Expected: PASS, ')) ?? '');
  if (!found || !checks) throw new Error('Tasks 1.11 and 1.12 of plan.md no longer say how many tests their files give.');
  return [Number(found[1]), Number(found[2]), Number(checks[1])];
}

/** Where Python is, by the name it answers to, as the test of Task 1.12 looks for it. Null where it is missing. */
const PYTHON = ['python3', 'python'].find((cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0) ?? null;
/** The tests of `checks.test.ts` that need Python: the two that run the kit's check, and the one that reports it as not run. */
const OF_PYTHON = /the kit’s own structure check/;

/** A placeholder of a template, as G.2's `replaceAll` reads one: a name in double braces. The name may hold capitals. */
const BLANK = /\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/g;

/**
 * A test written into a copy, which makes the copy's generator write a site and keeps the two files that hold its
 * security policy: `_headers`, and the Worker's `src/index.js`, whose every answer carries the same policy.
 */
const POLICY_PROBE = 'tests/generated/zz-the-policy.test.ts';
const POLICY_PROBE_SOURCE = [
  "import { writeFileSync } from 'node:fs';",
  "import { it } from 'vitest';",
  "import { generateProject } from '../../src/site/generator/project';",
  "import { projectInput } from '../fixtures/input';",
  "import { textOf } from '../helpers/project';",
  '',
  "it('keeps the two files that hold the security policy', async () => {",
  '  const files = await generateProject(projectInput());',
  "  const kept = files.filter((f) => f.path === 'public/_headers' || f.path === 'src/index.js');",
  "  writeFileSync('the-policy.json', JSON.stringify(kept.map((f) => ({ path: f.path, text: textOf(f.data) }))));",
  '});',
  '',
].join('\n');

/** The security policy of a site the copy's generator makes: every placeholder left in the two files that hold it, each as "the file: {{the placeholder}}", the policy of `_headers`, and the text of the Worker. */
function policyOf(copy: Copy): { blanks: string[]; policy: string; worker: string } {
  writeFileSync(join(copy.folder, POLICY_PROBE), POLICY_PROBE_SOURCE);
  try {
    const ran = test([POLICY_PROBE], copy);
    const failures = ran.files.flatMap((one) => one.failures);
    if (failures.length > 0 || ran.status !== 0) throw new Error(`The generator of the copy did not write a site: ${failures.map((one) => `${one.test}: ${one.reason}`).join('; ')}`);
    if (!existsSync(join(copy.folder, 'the-policy.json'))) throw new Error('The probe wrote nothing.');
    const kept = JSON.parse(readFileSync(join(copy.folder, 'the-policy.json'), 'utf8')) as { path: string; text: string }[];
    const headers = kept.find((one) => one.path === 'public/_headers')?.text ?? '';
    const worker = kept.find((one) => one.path === 'src/index.js')?.text ?? '';
    return {
      blanks: kept.flatMap((one) => [...one.text.matchAll(BLANK)].map((found) => `${one.path}: ${found[0]}`)),
      policy: headers.split('\n').find((line) => line.startsWith('  Content-Security-Policy: '))?.slice('  Content-Security-Policy: '.length) ?? '',
      worker,
    };
  } finally {
    rmSync(join(copy.folder, POLICY_PROBE), { force: true });
    rmSync(join(copy.folder, 'the-policy.json'), { force: true });
  }
}

/** How long a copy may take: three scripts, a test runner with a worker of its own, and a type check. */
const A_COPY = 420_000;

describe('plan.md Tasks 1.11 and 1.12, copied as the tasks say', () => {
  let clean: Copy;
  let assets: Assets;

  it('Task 1.11 Step 4 records the 16 placeholders, named as the generator reads them', () => {
    clean = newCopy(PLAN);
    assets = makeAssets(clean);
    expect(assets.fonts.status, assets.fonts.stderr).toBe(0);
    expect(assets.icons.stdout.trim(), assets.icons.stderr).toMatch(/^Copied 44 icons\. Missing: none$/);
    const said = section(PLAN, headingOf('1.11')).lines.find((one) => one.startsWith('Expected: `Recorded ')) ?? '';
    expect(assets.placeholders.status, `${assets.placeholders.stderr.trim().split('\n').slice(0, 6).join(' ')}`).toBe(0);
    // What Step 4 says the script prints, between its backticks: "Recorded 16 placeholders."
    expect(assets.placeholders.stdout.trim()).toBe(/^Expected: `(.+)`$/.exec(said)?.[1]);
    expect(assets.files).toEqual(placeholdersRead(PLAN).sort());
    expect(JSON.parse(readFileSync(join(clean.folder, 'src/site/placeholders/placeholders.json'), 'utf8'))).toHaveLength(16);
  }, A_COPY);

  it("pass the plan's own tests, as many as the plan promises", () => {
    const ran = test([PROJECT, WORKER, CHECKS], clean);
    const [project, worker, checks] = promised();
    const said = saidOf(ran.files);
    expect(failing(ran.files), said).toEqual([]);
    expect(ran.files.find((one) => one.file === PROJECT), said).toMatchObject({ total: project, passed: project });
    expect(ran.files.find((one) => one.file === WORKER), said).toMatchObject({ total: worker, passed: worker });
    const last = ran.files.find((one) => one.file === CHECKS);
    // The file holds one test more than Step 4 counts: the one that reports the kit's check as not run where Python is
    // missing. Where Python is, that test is skipped, the kit's check runs on a good generated site, and 28 pass.
    expect(last, said).toMatchObject({ total: checks + 1 });
    expect(last?.skipped.every((name) => OF_PYTHON.test(name)), said).toBe(true);
    expect(last?.passed, said).toBe(PYTHON === null ? checks - 1 : checks);
    expect(ran.status, said).toBe(0);
    console.log(said);
  }, A_COPY);

  it('pass the type check', () => {
    const errors = types(clean);
    expect(errors).toEqual([]);
  }, A_COPY);

  it('leave no placeholder in the security policy: `_headers` and the Worker’s headers are whole', () => {
    // The policy of a client site must be valid from the first download that has it (G.4, Appendix H row 7). Task 1.11
    // fills every blank of its template: no tool is on before Task 1.16.
    const { blanks, policy, worker } = policyOf(clean);
    expect(blanks).toEqual([]);
    // One inline script, by its hash, and nothing from another server.
    expect(policy).toMatch(/^default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-[A-Za-z0-9+/=]+'; font-src 'self'; connect-src 'self'; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'$/);
    // It is written once: the Worker holds the same policy, as the text of a JSON string (G.2, `headersForTheWorker`).
    expect(worker).toContain(JSON.stringify(policy).slice(1, -1));
  }, A_COPY);
});

// ---------- The faults of the issue, each put back into a copy of the plan ----------

/** A line of G.2 is a later task's: the marker. */
const MARKER = / \/\/ \(Task 1\.\d+\)$/;
const TAKE_OFF_MARKER = (line: string): string => line.replace(MARKER, '');

/** The line `edited` found, as the issue found it: `good` gives way to `fault`. It throws when `good` is not on the line, so a fault is never passed over as planted. */
const asFound =
  (good: string, fault: string) =>
  (line: string): string => {
    if (!line.includes(good)) throw new Error(`The plan no longer has "${good}" on the line this fault is planted in.`);
    return line.replace(good, () => fault);
  };

/** G.2's generator, as the issue found it: `imagePaths` is a Set and the plan calls `filter` on it; the stylesheet is given to its file as an array; the favicon takes a role that is not one. */
const GENERATOR_AS_FOUND: Edit[] = [
  { from: "[...imagePaths].filter((p) => p.includes('placeholder-'))", to: asFound('[...imagePaths].filter(', 'imagePaths.filter(') },
  { from: "data: buildExportStyles(design, theme.id).join('\\n') })", to: asFound(".join('\\n') })", ' })') },
  { from: 'fill="${roles[\'on-action\']}"', to: asFound("roles['on-action']", 'roles.onAction') },
];

/** The helper that loads a Worker, as the issue found it: a dynamic import made with `new Function`, which has no import callback under vitest. */
const LOAD_AS_FOUND: Edit[] = [
  { from: "import { createRequire } from 'node:module';", to: "import { pathToFileURL } from 'node:url';" },
  {
    from: "  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default as Worker;",
    to:
      "  const nativeImport = new Function('url', 'return import(url)') as (url: string) => Promise<{ default: Worker }>;\n" +
      "  return (await nativeImport(pathToFileURL(join(dir, 'src/index.js')).href)).default;",
  },
];

/** The three imports of G.2 that name the files of Tasks 1.15 and 1.16, marked for no task: the plan as the issue found it, before G.2 said what Task 1.11 writes. The fourth, `./head`, names a file Task 1.11 makes itself. */
const UNMARKED: Edit[] = [
  "import { consentBanner, heldScripts, type ActiveTool } from '../consent/banner'; // (Task 1.15)",
  "import { CONSENT_TOOLS } from '../consent/tools'; // (Task 1.15)",
  "import { legalPages } from './legal'; // (Task 1.15)",
].map((line) => ({ from: line, to: TAKE_OFF_MARKER }));

/** Step 4 of Task 1.11, as the run found it: the kit's photos copied under names the generator does not read. */
const PLACEHOLDERS_AS_FOUND: Edit[] = [
  {
    from: 'for (const [shape, width, file] of FROM_KIT) copyFileSync(join(KIT, file), join(OUT, `placeholder-${shape}-${width}.webp`));',
    to: "for (const [shape, , file] of FROM_KIT) copyFileSync(join(KIT, file), join(OUT, `placeholder-${shape}-${file.replace(/^[a-z0-9]+-(\\d+)\\.webp$/, '$1')}.webp`));",
  },
];

/** The plan's tests where they disagreed with its prose or with the kit's script, as the run found them. */
const TESTS_AS_FOUND: Edit[] = [
  { from: /expect\(await page\.text\(\)\)\.toContain\("isn't here"\);/, to: "    expect(await page.text()).toContain('isn’t here');" },
  { from: /expect\(html\)\.toContain\("isn't here"\);/, to: "    expect(html).toContain('isn’t here');" },
  { from: "expect(text(files, 'HANDOFF.md')).toContain('Version 3');", to: "    expect(text(files, 'HANDOFF.md')).toContain('version 3');" },
  {
    from: "{ name: 'a module script loaded the wrong way', code: 'SCRIPT_MODULE_NOT_MODULE', kit: true, plant: (f) => {",
    // The fault took type="module" off the page's script and nothing else: the script uses no import and no export, so nothing broke.
    to: (line) =>
      asFound("plant: (f) => { edit(f, 'public/script.js', '// Generated by Website Creator. No dependencies.', \"export {};\\n// Generated by Website Creator. No dependencies.\"); ", 'plant: (f) => { ')(line),
  },
  {
    from: 'expect(out.stdout.trim().split(\'\\n\').at(-1)).toMatch(/^OK: /);',
    to: "    expect(out.stdout.trim().split('\\n').at(-1)).toBe('OK');",
  },
  {
    from: "expect(out.status, `${fault.name}\\n${out.stdout}${out.stderr}`).toBe(1);",
    to: "      expect(out.stdout.trim().split('\\n').at(-1), fault.name).not.toBe('OK');",
  },
];

/** The wording the tests are run on, as the run found it: a logo with no rendition, footer links to a section the design has not, and a font asked for outside the folder it ships in. */
const WORDING_AS_FOUND: Edit[] = [
  {
    from: "renditions: [...HERO_SHAPES.map(([shapeId, width]) => ({ photoId: 'p-photo-0', shapeId, width, data: TEST_WEBP })), { ...LOGO, data: TEST_WEBP }],",
    to: "    renditions: HERO_SHAPES.map(([shapeId, width]) => ({ photoId: 'p-photo-0', shapeId, width, data: TEST_WEBP })),",
  },
  { from: "'public/fonts/inter/inter-latin-wght-normal.woff2', 'public/images/p-logo-0-avatar-160.webp',", to: "      'public/fonts/inter/inter-latin-wght-normal.woff2'," },
  { from: /^ {2}\/\/ A link to a section of the page must have a target/, to: 'return { site, sections };', until: 'return { site, sections };' },
  { from: 'url("${at}/${id}/${font.file}")', to: asFound('${id}/${font.file}', '${font.file}') },
];

/** The security policy as Task 1.11 wrote it in the first pull request of issue #24: the hash was filled, and the two blanks of the tools were left in the policy. */
const POLICY_AS_FOUND: Edit[] = [
  {
    from: "// Task 1.11 writes: const policy = replaceAll(headers, { inlineScriptHash: inlineHash, toolScriptOrigins: '', toolConnectOrigins: '' });",
    to: '// Task 1.11 writes: const policy = replaceAll(headers, { inlineScriptHash: inlineHash });',
  },
];

describe('the same checks on a copy with the faults of issue #24 put back into the plan', () => {
  it('report the generator as the issue found it: a Set that is filtered, a stylesheet that is an array, a role that is not one', () => {
    const copy = newCopy(edited(PLAN, [...GENERATOR_AS_FOUND, ...LOAD_AS_FOUND]));
    makeAssets(copy);
    // TypeScript names each line: the Set that is filtered, twice; the stylesheet that is an array; the role that is not one.
    const errors = types(copy);
    const said = errors.join('\n');
    expect(errors, said).toHaveLength(4);
    expect(errors.filter((one) => one.includes('TS2339') && one.includes("'filter' does not exist on type 'Set<string>'")), said).toHaveLength(1);
    expect(errors.filter((one) => one.includes('TS7006')), said).toHaveLength(1);
    expect(errors.filter((one) => one.includes('TS2322') && one.includes("Type 'string[]' is not assignable to type 'string | Uint8Array")), said).toHaveLength(1);
    expect(errors.filter((one) => one.includes('TS2551') && one.includes("'onAction' does not exist on type 'Roles'")), said).toHaveLength(1);
    // At run time the generator throws on every design, so no test of the three files passes.
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const saidOfRun = saidOf(ran.files);
    const project = ran.files.find((one) => one.file === PROJECT);
    const worker = ran.files.find((one) => one.file === WORKER);
    expect([project?.total, project?.passed], saidOfRun).toEqual([0, 0]);
    expect(project?.couldNotRun, saidOfRun).toContain('imagePaths.filter is not a function');
    expect([worker?.total, worker?.passed], saidOfRun).toEqual([31, 0]);
    expect(failing(ran.files).every((one) => one.includes('imagePaths.filter is not a function')), saidOfRun).toBe(true);
    expect(worker?.failures[0]?.reason, saidOfRun).toMatch(/^TypeError: imagePaths\.filter is not a function \(src\/site\/generator\/project\.ts, plan\.md line \d+/);
  }, A_COPY);

  it('report the helper that loads a Worker through `new Function`, on its own: every Worker test fails before it runs', () => {
    const copy = newCopy(edited(PLAN, LOAD_AS_FOUND));
    makeAssets(copy);
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const said = saidOf(ran.files);
    // The other two files pass as they do on the plan as it is.
    expect(names(ran.files, PROJECT), said).toEqual([]);
    expect(names(ran.files, CHECKS), said).toEqual([]);
    const worker = ran.files.find((one) => one.file === WORKER);
    expect(worker?.failures, said).toHaveLength(31);
    expect(worker?.failures.every((failure) => failure.reason.startsWith('TypeError: A dynamic import callback was not specified')), said).toBe(true);
    expect(worker?.failures[0]?.reason, said).toMatch(/^TypeError: A dynamic import callback was not specified\. \(tests\/helpers\/project\.ts, plan\.md line \d+/);
  }, A_COPY);

  it('report the three imports of Tasks 1.15 and 1.16 left for Task 1.11 to write, and the placeholder script as the run found it', () => {
    const copy = newCopy(edited(PLAN, [...UNMARKED, ...PLACEHOLDERS_AS_FOUND]));
    const assets = makeAssets(copy);
    expect(assets.placeholders.status).not.toBe(0);
    expect(assets.files).not.toEqual(placeholdersRead(PLAN).sort());
    // The generator of Task 1.11 names three files that no task before Task 1.15 makes.
    const errors = types(copy);
    const said = errors.join('\n');
    for (const specifier of ["'./legal'", "'../consent/tools'", "'../consent/banner'"]) {
      expect(errors.filter((one) => one.includes(`Cannot find module ${specifier}`)), said).toHaveLength(1);
    }
    expect(errors.filter((one) => !one.includes('Cannot find module')), said).toEqual([]);
    // So no test of the three files can be loaded.
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const saidOfRun = saidOf(ran.files);
    expect([PROJECT, WORKER, CHECKS].map((file) => ran.files.find((one) => one.file === file)?.total), saidOfRun).toEqual([0, 0, 0]);
    expect([PROJECT, WORKER, CHECKS].every((file) => /Cannot find module '\.\.\/consent\/banner'/.test(ran.files.find((one) => one.file === file)?.couldNotRun ?? '')), saidOfRun).toBe(true);
  }, A_COPY);

  it('report the plan’s tests where they disagreed with its prose and with the kit’s script: the kit’s apostrophe, the guide’s "Version", a module-script fault nothing can see, and a last line the kit never prints', () => {
    const copy = newCopy(edited(PLAN, TESTS_AS_FOUND));
    makeAssets(copy);
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const said = saidOf(ran.files);
    expect(names(ran.files, WORKER), said).toEqual([
      'the client-site form endpoint answers 404 to an unknown API path, and a page to an unknown page',
      'the client-site form endpoint shows the business’s name as text on the page for an address that is not there, whatever the name holds',
    ]);
    expect(names(ran.files, PROJECT), said).toEqual(['generateProject writes the three guides from the handover details']);
    expect(names(ran.files, CHECKS), said).toEqual([
      // The old reading of the kit's last line, "OK", is one the kit's script never prints: it prints "OK: tags, ids, …".
      // So, on a good site, the test that expects "OK" fails. And with the module-script fault as the run found it, the kit
      // prints its OK on that fault too: the test that makes the kit fail on every fault it covers fails.
      ...(PYTHON === null ? [] : ['the kit’s own structure check fails on every fault it covers', 'the kit’s own structure check passes on an untouched generated site']),
      // A structure check ported from the rule reports nothing, because the page's script uses no import and no export.
      'the structure check reports a module script loaded the wrong way',
    ]);
  }, A_COPY);

  it('report the wording the tests run on, as the run found it: a logo with no rendition, links to #offers, a font outside its folder', () => {
    const copy = newCopy(edited(PLAN, WORDING_AS_FOUND));
    makeAssets(copy);
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const said = saidOf(ran.files);
    expect(names(ran.files, WORKER), said).toEqual([]);
    expect(names(ran.files, PROJECT), said).toEqual([
      'generateProject has one h1, working in-page links, alt text on every image and a label on every field',
      'generateProject ships the theme’s two fonts with their licences',
      'generateProject writes exactly the files of Appendix G.1',
    ]);
    expect(names(ran.files, CHECKS), said).toEqual([
      'check-site.mjs lists a line for the address typed by hand, and a file with no line for it',
      'check-site.mjs passes once they are gone',
      'check-site.mjs prints OK for a site whose typed name, tagline and closing line hold SAMPLE, and lists the marker alone',
      'check-site.mjs reads a file written with CR LF as one with LF, with a comment after the address and without',
      ...(PYTHON === null ? [] : ['the kit’s own structure check passes on an untouched generated site']),
      'the structure check reports an email address that is not an address',
      'the structure check reports nothing structural on an untouched generated site',
    ]);
  }, A_COPY);

  it('report the security policy of Task 1.11 with its two placeholders left in it, naming each file and each placeholder', () => {
    const copy = newCopy(edited(PLAN, POLICY_AS_FOUND));
    makeAssets(copy);
    const { blanks, policy } = policyOf(copy);
    expect(blanks).toEqual([
      'public/_headers: {{toolScriptOrigins}}',
      'public/_headers: {{toolConnectOrigins}}',
      'src/index.js: {{toolScriptOrigins}}',
      'src/index.js: {{toolConnectOrigins}}',
    ]);
    // So the hash of the one inline script is glued to a placeholder, and is no source a browser can read.
    expect(policy).toMatch(/'sha256-[A-Za-z0-9+/=]+'\{\{toolScriptOrigins\}\}; font-src 'self'; connect-src 'self'\{\{toolConnectOrigins\}\};/);
    // The plan's own test of Task 1.11 reports it, by name, and nothing else in the three files fails.
    const ran = test([PROJECT, WORKER, CHECKS], copy);
    const said = saidOf(ran.files);
    expect(names(ran.files, PROJECT), said).toEqual(['generateProject leaves no blank of a template in any text file of the download']);
    expect(names(ran.files, WORKER), said).toEqual([]);
    expect(names(ran.files, CHECKS), said).toEqual([]);
  }, A_COPY);
});

// ---------- Issue #137, item 7: the script makes the folder of its record ----------

/** What is wrong with `scripts/make-placeholders.mjs` as the plan gives it, about the folder of its record. Nothing wrong gives an empty list. */
function makesTheFolderOfItsRecord(plan: Plan): string[] {
  const script = fileUnder(plan, headingOf('1.11'), 'scripts/make-placeholders.mjs').body;
  const makes = script.findIndex((line) => line.startsWith("mkdirSync('src/site/placeholders', { recursive: true });"));
  const writes = script.findIndex((line) => line.startsWith("writeFileSync('src/site/placeholders/placeholders.json'"));
  return makes !== -1 && writes !== -1 && makes < writes
    ? []
    : ['scripts/make-placeholders.mjs does not make src/site/placeholders before it writes placeholders.json there, so in a checkout without that folder the write fails with ENOENT.'];
}

describe('scripts/make-placeholders.mjs makes the folder of its record before it writes the record (#137)', () => {
  it('as the plan gives it', () => {
    expect(makesTheFolderOfItsRecord(PLAN)).toEqual([]);
  });

  it('and the script as it was, which wrote its record into a folder it never made, is reported', () => {
    expect(makesTheFolderOfItsRecord(edited(PLAN, [{ from: /^mkdirSync\('src\/site\/placeholders'/, to: '' }]))).toHaveLength(1);
  });
});
