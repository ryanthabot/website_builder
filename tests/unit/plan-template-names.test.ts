import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';
import { blocks, edited, readPlan, section, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue #104. Since #73 a typed value goes into a template through `JSON.stringify`, in place of the template's own
 * quotes. So three templates of Task 1.11 hold a blank where a value should be, and each is no script: the template of
 * `site.config.js` (G.3), the template of the Worker's `src/index.js` (Appendix H) and the template of `src/emails.js`
 * (G.6). The plan named all three as `.js` files under `src/`, and `npm run lint` is `eslint .`, whose config ignores five
 * folders and no file of `src/`. So the day Task 1.11 created them, each was a parsing error: `npm run lint` stopped,
 * and with it `npm run check`, the definition of done and CI. The builder could not get out by the plan's own rules,
 * because `eslint.config.js` is not in the Files of Task 1.11 and the appendices are contracts.
 *
 * Measured before the change, on `main` at fff4fc0, with each text at the path the plan named and under the
 * repository's ESLint: 3 problems (3 errors), each `Parsing error: Property assignment expected.`, on the blank of one
 * template. Under the names of this fix the same three files give 0 problems. The other templates of G.4 are read by no
 * linter as code: `_headers`, `gitignore`, `robots.txt`, `sitemap.xml` and `wrangler.jsonc`. And two are scripts, which
 * the lint must keep reading: `worker/inquiry.js` and `check-site.mjs`.
 *
 * The templates are not in the repository yet (Task 1.11 makes them), so each is read where it is written: the file at
 * the path the plan names, when the repository has it, and until then what the plan gives. The path is the one the
 * generator imports the template by (G.2) and, for the emails, the one the Files of Task 1.11 name. Four readings, and
 * each stops on anything it cannot read, so none can pass by looking at nothing:
 *
 * - The lint. For each template that is no script, the repository's ESLint is run on its text as if it stood at the
 *   path the plan names (`lintText`, under the repository's own `eslint.config.js`), and no problem may be reported.
 *   That is what `eslint .` says of the file on the day it is created.
 * - The two scripts. `inquiry.js` and `check-site.mjs` are read by the lint at their paths: neither is ignored. An
 *   ignore that silenced a template could silence them too, and nothing in them would be checked again. What they hold
 *   is not read here: that is for Task 1.11, which writes them, and for Task 1.12, which tests `check-site.mjs`.
 * - One name. No line of the plan names a template by a shorter path, which is the name it had.
 * - G.6 says where the template of `src/emails.js` stands. It gave neither code nor a path.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number, so that editing
 * the plan does not break this.
 */

const ROOT = process.cwd();
const PLAN = readPlan();

// What the plan names, by heading and by the line above a block.

/** The generator of G.2: the block of TypeScript that holds `generateProject`. */
function generator(plan: Plan): Block {
  const found = blocks(section(plan, /^### G\.2 /)).find(
    (one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')),
  );
  if (!found) throw new Error('plan.md gives no generator under G.2: no block of TypeScript there holds "export async function generateProject(".');
  return found;
}

/**
 * The templates the generator reads as text: each import of G.2 that ends in `?raw`, by its path from the root of the
 * repository. `./config/site.config.js.template?raw`, read from `src/site/generator/`, is
 * `src/site/generator/config/site.config.js.template`.
 */
function imports(plan: Plan): string[] {
  return generator(plan).body.flatMap((line) => {
    const found = /^import \w+ from '\.\/([^'?]+)\?raw';$/.exec(line);
    return found ? [`src/site/generator/${found[1]}`] : [];
  });
}

/** Every word in backticks on a run of lines. */
const quoted = (lines: string[]): string[] => lines.flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!));

/** The files the "Create" lines of Task 1.11 name. */
const created = (plan: Plan): string[] => quoted(section(plan, /^### Task 1\.11: /).lines.filter((line) => /^- Create: /.test(line)));

/**
 * The template of `src/emails.js`: the one file under `src/site/emails/` that the Files of Task 1.11 create and that is
 * not the TypeScript which fills it (G.6). `emails()` reads it as text.
 */
function emailTemplate(plan: Plan): string {
  const found = created(plan).find((one) => one.startsWith('src/site/emails/') && !/\.tsx?$/.test(one));
  if (!found) throw new Error('The Files of Task 1.11 name no template under src/site/emails/: no file there that is not TypeScript.');
  return found;
}

// The text of each template, as the repository or the plan gives it.

/** How a template's text was read. */
type From = 'the file' | 'the plan' | 'the kit and Appendix H' | 'the reference endpoint' | 'nothing';

type Template = {
  /** The template's path from the root of the repository, as the plan names it. */
  path: string;
  /** Its text, or null when nothing gives it. */
  text: string | null;
  from: From;
};

/** The file at `path` in the repository, with LF line endings, or null where there is none. */
const onDisk = (path: string): string | null => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n') : null);

/** The block of the plan whose line above names the file at `path`, as the text of that file. Null when no line above a block names it. */
function blockNaming(plan: Plan, path: string): string | null {
  const found = blocks({ at: 0, lines: plan }).find((one) => one.before.includes(`\`${path}\``));
  return found ? `${found.body.join('\n')}\n` : null;
}

/** How the kit's `src/index.js` opens its 404 page, and the kit's blank in it for the business's name. */
const KIT_PAGE = 'const NOT_FOUND_PAGE = `';
const KIT_BLANK = '{{business_name}}';
const KIT_INDEX = readFileSync(join(ROOT, 'Website Redesign Kit', 'starter', 'src', 'index.js'), 'utf8').replaceAll('\r\n', '\n');

/**
 * The template of the Worker's `src/index.js` as the plan makes it. Appendix H gives no block for the whole file: the
 * port starts as a copy of the kit's file, with the line of row 7 and the six lines of Appendix H where the kit's 404
 * page was. Null when Appendix H gives no such lines.
 */
function workerTemplate(plan: Plan): string | null {
  const page = blocks(section(plan, /^## Appendix H: /)).find(
    (one) => one.lang === 'js' && one.body.some((line) => line.startsWith('const NOT_FOUND_PAGE = ')),
  );
  if (!page) return null;
  const start = KIT_INDEX.indexOf(KIT_PAGE);
  const pieces = KIT_INDEX.slice(start + KIT_PAGE.length, KIT_INDEX.lastIndexOf('`;')).split(KIT_BLANK);
  if (start === -1 || pieces.length !== 3) throw new Error('The kit’s src/index.js no longer holds its 404 page in one template literal with two blanks.');
  const names = ['NOT_FOUND_HEAD', 'NOT_FOUND_BODY', 'NOT_FOUND_FOOT'];
  const lines = [
    // The kit's file up to where its 404 page began, without the line ending that closed that line.
    KIT_INDEX.slice(0, start).replace(/\n$/, ''),
    'const SECURITY_HEADERS = JSON.parse("{{securityHeaders}}");',
    ...names.map((name, at) => `const ${name} = \`${pieces[at]}\`;`),
    ...page.body,
    '',
  ];
  return lines.join('\n');
}

/** The emails of the reference endpoint (plan-appendix-h-worker.ts): the text of `src/emails.js`, the file of a download. */
const REFERENCE_EMAILS = REFERENCE_WORKER['src/emails.js'] ?? null;
if (REFERENCE_EMAILS === null || !/= \{\{\w+\}\};/m.test(REFERENCE_EMAILS)) {
  throw new Error('The reference endpoint no longer keeps a typed value in src/emails.js as a blank with no quotes of its own, as G.6 says.');
}

/**
 * The text of the template at `path`: the file when the repository has it, and until then what the plan gives. G.3 and
 * G.4 give a block under the line that names the file. The Worker's template is made from the kit and Appendix H. The
 * plan gives no code for the two emails, so the reference endpoint stands in for the port: it keeps the line G.6 speaks
 * of, a typed value where a value should be. A guide is prose (G.5), and has no text until its file exists.
 */
function textOf(plan: Plan, path: string): { text: string | null; from: From } {
  const file = onDisk(path);
  if (file !== null) return { text: file, from: 'the file' };
  const block = blockNaming(plan, path);
  if (block !== null) return { text: block, from: 'the plan' };
  if (/\/index\.js(\.\w+)?$/.test(path)) {
    const worker = workerTemplate(plan);
    if (worker !== null) return { text: worker, from: 'the kit and Appendix H' };
  }
  if (/\/emails\.js(\.\w+)?$/.test(path) && REFERENCE_EMAILS !== null) return { text: REFERENCE_EMAILS, from: 'the reference endpoint' };
  return { text: null, from: 'nothing' };
}

/**
 * The two templates that are scripts, which the lint must keep reading. An ignore that silenced a template could
 * silence these too, and nothing in them would be checked again.
 */
const SCRIPTS = ['src/site/generator/worker/inquiry.js', 'src/site/generator/check-site.mjs'];

/** Every template of Appendix G that is no script, at the path the plan names it: those the generator reads as text, and the emails. */
const templates = (plan: Plan): Template[] =>
  [...imports(plan).filter((path) => !SCRIPTS.includes(path)), emailTemplate(plan)].map((path) => ({ path, ...textOf(plan, path) }));

// ---------- The lint ----------

const eslint = new ESLint({ cwd: ROOT });

/** A statement no script of this project may hold. Wherever the lint reads a file as code, it reports this. */
const FAULT = 'debugger;\n';

/**
 * Each problem the ESLint given reports on `text` as the file at `path`, as "line:column rule: message". The text is
 * linted under the repository's own `eslint.config.js`, which is what `npm run lint` reads a file with there. A message
 * that says the file was ignored is no problem: the lint then read nothing, because the name is not one it looks for.
 */
async function problemsIn(lint: ESLint, text: string, path: string): Promise<string[]> {
  const [result] = await lint.lintText(text, { filePath: join(ROOT, path) });
  return (result?.messages ?? [])
    .filter((one) => !/^File ignored because/.test(one.message))
    .map((one) => `${one.line}:${one.column} ${one.ruleId ? `${one.ruleId}: ` : ''}${one.message}`);
}

/**
 * What is wrong with one template, as a report says it. Nothing wrong gives an empty list. A template whose text
 * nothing gives is reported, unless it is a guide: the lint reads no Markdown, and the plan gives a guide as prose.
 */
async function templateProblems(lint: ESLint, one: Template): Promise<string[]> {
  if (one.text === null) {
    return one.path.endsWith('.md') ? [] : [`Nothing gives the text of the template at ${one.path}: the repository has no such file, and the plan gives no block under that path.`];
  }
  return (await problemsIn(lint, one.text, one.path)).map((problem) => `${one.path}: ${problem}`);
}

/** What is wrong with each template of a list, as a report says it. */
const allTemplateProblems = (lint: ESLint, all: Template[]): Promise<string[]> => Promise.all(all.map((one) => templateProblems(lint, one))).then((found) => found.flat());

/** What is wrong with the two scripts, as a report says it. Nothing wrong gives an empty list. */
async function scriptProblems(lint: ESLint, plan: Plan): Promise<string[]> {
  const wrong: string[] = [];
  const read = imports(plan);
  for (const path of SCRIPTS) {
    if (!read.includes(path)) wrong.push(`G.2 no longer reads ${path} as text. The list of the scripts this check reads is out of date.`);
    // Read as code, a fault in the file is reported. Left alone, nothing in it is ever checked.
    if ((await problemsIn(lint, FAULT, path)).length === 0) {
      wrong.push(`The lint leaves ${path} alone: an ignore pattern covers it, or no configuration of the repository matches it.`);
    }
  }
  return wrong;
}

// ---------- One name, and where the emails stand ----------

/** Whether `shorter` is the beginning of `path` and names a file, not a folder: "`…/site.config.js`" of "`…/site.config.js.template`". */
const isOldNameOf = (shorter: string, path: string): boolean =>
  path.startsWith(shorter) && shorter !== path && /\.\w+$/.test(shorter.slice(shorter.lastIndexOf('/') + 1));

/**
 * The lines of the plan that name a template by a shorter path. A path that is the beginning of a template's path is
 * the name the template had, before a suffix said it is not code. The plan would then name one template by two paths.
 */
function oldNames(plan: Plan): string[] {
  const paths = templates(plan).map((one) => one.path);
  const wrong: string[] = [];
  plan.forEach((line, at) => {
    for (const word of quoted([line])) {
      const of = paths.find((path) => isOldNameOf(word, path));
      if (of) wrong.push(`plan.md line ${at + 1} names the template ${of} by the shorter path ${word}: ${line.trim()}`);
    }
  });
  return wrong;
}

/** Whether G.6 says where the template of `src/emails.js` stands: its words name the path the Files of Task 1.11 give it. */
function emailsStand(plan: Plan): string[] {
  const path = emailTemplate(plan);
  return section(plan, /^### G\.6 /).lines.some((line) => line.includes(`\`${path}\``))
    ? []
    : [`G.6 does not name the template at ${path}, which the Files of Task 1.11 create. It says neither where the template of src/emails.js stands nor how it is named.`];
}

describe('the templates of Appendix G, at the paths the plan names them', () => {
  it.each(templates(PLAN).map((one) => [one.path, one] as const))('are clean under the lint: %s', async (_path, one) => {
    expect(await templateProblems(eslint, one)).toEqual([]);
  });

  it('and the two that are scripts are still read by the lint: inquiry.js and check-site.mjs', async () => {
    expect(await scriptProblems(eslint, PLAN)).toEqual([]);
  });

  it('the plan names each by one path', () => {
    expect(oldNames(PLAN)).toEqual([]);
  });

  it('and G.6 says where the template of src/emails.js stands', () => {
    expect(emailsStand(PLAN)).toEqual([]);
  });
});

// What follows proves that each reading can fail. Each fault is the plan as issue #104 found it, put back into a
// scratch copy, and the reading that owns it must report it.

/** The old name put back on a line: every `.js.template` on it is `.js` again. */
const OLD_NAME = (line: string): string => line.replaceAll('.js.template', '.js');

/** The plan as issue #104 found it: the three templates named as `.js` files, wherever the plan names them. */
const AS_THE_ISSUE_FOUND_IT: Edit[] = [
  { from: /^ {2}emails\/ +emails\.ts {2}emails\.js\.template$/, to: OLD_NAME },
  { from: /^- Create: `src\/site\/generator\/worker\/index\.js\.template`/, to: OLD_NAME },
  { from: /^- Create: `src\/site\/generator\/config\//, to: OLD_NAME },
  { from: /^import siteConfig from '\.\/config\//, to: OLD_NAME },
  { from: /^import workerIndex from '\.\/worker\//, to: OLD_NAME },
  { from: /^The template, `src\/site\/generator\/config\//, to: OLD_NAME },
  { from: /^`src\/site\/generator\/worker\/index\.js\.template` and /, to: OLD_NAME },
  { from: /^`src\/site\/emails\/emails\.ts` /, to: OLD_NAME },
];

/** The number of the line of `text` that holds `part`, counted from 1. Zero when no line does. */
const lineOf = (text: string, part: string): number => text.split('\n').findIndex((line) => line.includes(part)) + 1;

const PARSING_ERROR = 'Parsing error: Property assignment expected.';
const SITE_CONFIG = 'src/site/generator/config/site.config.js';
const WORKER = 'src/site/generator/worker/index.js';
const EMAILS = 'src/site/emails/emails.js';

describe('the same readings, on the plan as issue #104 found it', () => {
  // Each fault is read from the plan alone, from a lint with one more config, or names a file that is never there. So
  // each holds the same before Task 1.11 makes the files and after it.
  it('report the three templates named as scripts, and each a parsing error where its blank stands', async () => {
    // `edited` throws when a line to change is not there, so a fault is never passed over as planted.
    const asFound = templates(edited(PLAN, AS_THE_ISSUE_FOUND_IT));
    const textOf = (path: string): string => asFound.find((one) => one.path === path)?.text ?? '';
    // Each line is where its blank stands, and each column is where the blank opens.
    expect(await allTemplateProblems(eslint, asFound)).toEqual([
      `${SITE_CONFIG}: ${lineOf(textOf(SITE_CONFIG), '{{businessName}}')}:11 ${PARSING_ERROR}`,
      `${WORKER}: ${lineOf(textOf(WORKER), '{{businessName}}')}:23 ${PARSING_ERROR}`,
      `${EMAILS}: ${lineOf(textOf(EMAILS), '{{successText}}')}:22 ${PARSING_ERROR}`,
    ]);
  });

  it('report the two scripts when an ignore silences them, as one that silenced a template might', async () => {
    // A lint with one more config, which changes nothing on disk.
    const ignoring = new ESLint({ cwd: ROOT, overrideConfig: [{ ignores: SCRIPTS }] });
    expect(await scriptProblems(ignoring, PLAN)).toEqual([
      `The lint leaves ${SCRIPTS[0]} alone: an ignore pattern covers it, or no configuration of the repository matches it.`,
      `The lint leaves ${SCRIPTS[1]} alone: an ignore pattern covers it, or no configuration of the repository matches it.`,
    ]);
  });

  it('report a template the generator imports and nothing gives the text of, so the lint reading cannot pass on nothing', async () => {
    const noSuch = 'src/site/generator/config/no-such-template.js.template';
    const found = templates(
      edited(PLAN, [{ from: /^import siteConfig from '\.\/config\/site\.config\.js\.template\?raw';$/, to: `import siteConfig from './config/no-such-template.js.template?raw';` }]),
    );
    expect(await allTemplateProblems(eslint, found)).toEqual([
      `Nothing gives the text of the template at ${noSuch}: the repository has no such file, and the plan gives no block under that path.`,
    ]);
  });

  it('report a G.3 that names its template by its old path: the plan then names one template by two paths', () => {
    const found = oldNames(edited(PLAN, [{ from: /^The template, `src\/site\/generator\/config\//, to: OLD_NAME }]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(
      new RegExp(`^plan\\.md line \\d+ names the template ${SITE_CONFIG.replaceAll('.', String.raw`\.`)}\\.template by the shorter path ${SITE_CONFIG.replaceAll('.', String.raw`\.`)}: The template, `),
    );
  });

  it('report a G.6 that does not say where the template of src/emails.js stands', () => {
    expect(emailsStand(edited(PLAN, [{ from: /^`src\/site\/emails\/emails\.ts` /, to: OLD_NAME }]))).toEqual([
      `G.6 does not name the template at ${EMAILS}.template, which the Files of Task 1.11 create. It says neither where the template of src/emails.js stands nor how it is named.`,
    ]);
  });
});
