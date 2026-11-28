import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { blocks, edited, readPlan, section, testsOf, type Block, type Edit, type Plan } from './plan-read';

/**
 * Issue #25. plan.md's Tasks 1.15 and 1.16, copied as the tasks say, did not pass the plan's own tests.
 *
 * Measured before the change, on `main` at a38f351, by building Tasks 1.1 to 1.16 in a scratch folder from the plan's
 * blocks and running what the issue asks (the builder and its report are in `artifacts/issue-25/`, which git ignores):
 *
 * - `npx tsc --noEmit`: 4 errors on lines of the two tasks. `blank` is used in `pages.ts` and never defined; the tools
 *   mapping of G.2 does not type as `ActiveTool[]`; two lines of Task 1.15 spread a section's wording into `{}`.
 * - `npx vitest run tests/generated/legal.test.ts`: 5 of 11 tests fail. The legal pages were written with the home
 *   page's body, because `PageSpec` had no field for a body; a download made with `legal: false` still linked to
 *   `privacy/`; the hero was never found, because `\ss-hero-\d+` cannot match `class="s-hero-1`; and the test counted
 *   the icons' `href="#i-phone"` as in-page links.
 * - `npx vitest run tests/unit/consent.test.ts`: 1 of 4 fails. The test reads a closed banner by `tabindex="-1" hidden>`
 *   and the banner wrote two attributes after `hidden`.
 * - The sweep was not run: the sweep specs of Tasks 1.15 and 1.16 imported the library directly, which Playwright
 *   cannot read. Since #131 a test in Playwright gets the library through `library()` (K.3).
 * - K.2's `check-site.mjs` read `data-blank` from the second group of its regex alone, where it never is: every blank
 *   was listed as example wording, and Task 1.15's own assertion on "a detail in a legal page that is not set" failed.
 *
 * In the third round the two sweeps ran for the first time, in the copy, with the specs loading through `library()`.
 * Before M.4 was changed, its own test "Accept and Reject are the same size and sit on the same line" failed at
 * 1280px: with `grid-template-columns: 1fr auto` the choices' column was as wide as the two labels, under 230px, and
 * the row of two bases wrapped. M.4 now gives that column at least two bases and the gap, and each button starts from
 * 8rem, so that the two share one line from 320px.
 *
 * In the fourth round the axe test of the banner failed on the banner's link, as the review found: the base takes the
 * underline off every link, and M.4 gave this one a colour only, which is under 3:1 against the sentence around it.
 * M.4 now underlines it. My own copy had missed that: its stand-in for `renderDocument` wrote no colour roles on
 * `<html>`, so every colour in the copy was black. With the roles in place, the plan's `consent.spec.ts` fails that
 * test without the underline (`link-in-text-block`, in both themes) and the rule passes with it.
 *
 * After the change, the same run gives, on this branch rebased on `main`: 0 errors from `tsc` in the whole copy;
 * 10 of 11 in `legal.test.ts` (the one that fails reads the structure check, a stand-in written for the copy); 4 of 4
 * in `consent.test.ts`; and in `checks.test.ts` and `project.test.ts` every test that Tasks 1.15 and 1.16 add passes.
 * The tests that still fail in those two files read a stand-in, the kit's own check, or a line of Tasks 1.11 and 1.12.
 *
 * In the revise round the run showed one more fault of Task 1.16's own: since #130, F.2's `scripts.ts` gives the
 * consent interaction no text, and Task 1.16 did not say that it changes that. So `script.js` held no consent
 * interaction and the test "holds a tool until the visitor says yes" failed. Task 1.16 Step 3 now says what changes.
 *
 * The second revise round found a fault in a sentence the first revise added. Task 1.15 Step 4 said that every call of
 * `generateProject` in the tests of `check-site.mjs` adds `legal: false`, and the assertion the same step adds to the
 * first of those tests reads a blank in a legal page. Step 4 now names the four tests whose call adds it, and says that
 * the first keeps its call.
 *
 * This test holds the plan to each correction by reading it, and runs what can be run: the banner's own code, the
 * script of a client site and `check-site.mjs` on a download held in memory, each against the assertions of the plan's
 * own tests. Each fault is then put back into the plan, in memory only, and the reading must report it: so no reading
 * passes by looking at nothing. A section is found by its heading and a block by what it holds, never by line number.
 */

const PLAN = readPlan();

const taskOf = (plan: Plan, id: string): string[] => section(plan, new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `)).lines;
const taskBlocks = (plan: Plan, id: string): Block[] => blocks({ at: 0, lines: taskOf(plan, id) });
/** The one block of a section that `is` picks. It throws when the plan gives none, so a reading cannot pass on nothing. */
const appendix = (plan: Plan, heading: RegExp, is: (block: Block) => boolean): string => {
  const found = blocks(section(plan, heading)).find(is);
  if (!found) throw new Error(`plan.md gives no such block under ${heading}.`);
  return found.body.join('\n');
};
const is = (lang: string, first?: string): ((block: Block) => boolean) => (block) => block.lang === lang && (first === undefined || block.body[0]?.startsWith(first) === true);

/** The code the corrections are in. */
const pages = (plan: Plan): string => appendix(plan, /^### N\.2 /, is('ts', 'import notice'));
const pageSpec = (plan: Plan): string => appendix(plan, /^### F\.4 /, is('ts'));
const generator = (plan: Plan): string => appendix(plan, /^### G\.2 /, (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export async function generateProject(')));
const head = (plan: Plan): string => appendix(plan, /^### G\.2 /, is('ts', '// head.ts'));
const legalTest = (plan: Plan): string => taskBlocks(plan, '1.15')[0]!.body.join('\n');
const legalSweep = (plan: Plan): string => taskBlocks(plan, '1.15')[1]!.body.join('\n');
const consentSweep = (plan: Plan): string => taskBlocks(plan, '1.16')[0]!.body.join('\n');
/** The imports of a test in Playwright that load the library or its helpers directly. Playwright cannot read those: it gets them through `library()` (K.3). */
const directImports = (spec: string): string[] =>
  spec.split('\n').filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../helpers/vite';"));
const banner = (plan: Plan): string => appendix(plan, /^### M\.2 /, is('ts'));
const consentTools = (plan: Plan): string => appendix(plan, /^### M\.1 /, is('ts'));
const bannerStyles = (plan: Plan): string => appendix(plan, /^### M\.4 /, is('css'));
const contentRules = (plan: Plan): string => appendix(plan, /^### B\.2 /, is('ts'));
const sweepHarness = (plan: Plan): string => appendix(plan, /^### K\.3 /, (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export function layoutDocument(')));
const scripts = (plan: Plan): string => appendix(plan, /^### F\.2 /, is('ts', 'import { BEHAVIOURS, type Behaviour }'));
const consentScript = (plan: Plan): string => appendix(plan, /^### M\.3 /, is('js'));
const contract = (plan: Plan): string => appendix(plan, /^### E\.1 /, is('ts', "import type { VNode } from 'preact';"));
const checkSite = (plan: Plan): string => appendix(plan, /^### K\.2 /, is('js'));

/** A download held in memory, by its path, with `/` between its folders. */
type Download = Record<string, string>;

/**
 * Runs the plan's `check-site.mjs` on a download held in memory: what it printed, and the code it asked to exit with.
 * The two modules of Node it reads its files through are answered from the download, so the script runs as it is.
 */
function runCheckSite(plan: Plan, download: Download): { printed: string; exit: number | undefined } {
  const printed: string[] = [];
  let exit: number | undefined;
  const inside = (dir: string): string[] => [...new Set(Object.keys(download).filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1).split('/')[0]!))];
  const modules: Record<string, unknown> = {
    'node:fs': {
      readFileSync: (path: string): string => {
        if (!(path in download)) throw new Error(`ENOENT: ${path}`);
        return download[path]!;
      },
      readdirSync: (dir: string): { name: string; isDirectory: () => boolean }[] =>
        inside(dir).map((name) => ({ name, isDirectory: () => inside(`${dir}/${name}`).length > 0 })),
    },
    'node:path': { join: (...parts: string[]): string => parts.join('/') },
  };
  const script = toJs(checkSite(plan).replace(/^#![^\n]*\n/, ''));
  new Function('exports', 'require', 'process', 'console', script)(
    {},
    (id: string) => {
      if (!(id in modules)) throw new Error(`check-site.mjs asks for ${id}, which is not given.`);
      return modules[id];
    },
    { exit: (code: number) => { exit = code; } },
    { log: (line: string) => { printed.push(line); } },
  );
  return { printed: printed.join('\n'), exit };
}

/** A download with one plain sample on its home page and one blank on its privacy page, and nothing else to fix. */
const DOWNLOAD: Download = {
  'public/index.html': '<html><body><main><h2 data-sample>Example heading</h2></main></body></html>',
  'public/privacy/index.html': '<html><body><main><h1>Privacy policy</h1><p>Write to <span data-sample data-blank="email">[SAMPLE: the address that enquiries and requests are sent to]</span>.</p></main></body></html>',
  'site.config.js': ['export default {', '  business: {', '    email: "hello@northside.example",', '  },', '};', ''].join('\n'),
};

/** The source of the regex the plan reads the first hero with, on the line of `code` that holds `needle`. */
const heroSource = (code: string, needle: string): string | undefined =>
  /const hero = \/(.+)\/\.exec\(/.exec(code.split('\n').find((line) => line.includes('const hero = ') && line.includes(needle)) ?? '')?.[1];

/** TypeScript as JavaScript, with nothing else changed. */
const toJs = (source: string): string => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
/** Runs one block of the plan as the file it is. A module it imports that starts with a dot must be in `deps`. */
function run(source: string, deps: Record<string, unknown>): Record<string, unknown> {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', toJs(source))(module.exports, (id: string) => {
    if (!(id in deps)) throw new Error(`A block of the plan asks for ${id}, which is not given.`);
    return deps[id];
  });
  return module.exports;
}
type Banner = (tools: unknown[], options?: Record<string, unknown>) => string;
/** The banner as the plan writes it: M.2 run on M.1. */
const bannerOf = (plan: Plan): Banner => run(banner(plan), { './tools': run(consentTools(plan), {}) }).consentBanner as Banner;
const cloudflareOf = (plan: Plan): Record<string, unknown> => (run(consentTools(plan), {}).CONSENT_TOOLS as Record<string, Record<string, unknown>>).cloudflare!;

/**
 * The script of a client site for the interactions named, built by F.2's `scripts.ts` as Task 1.16 says it changes it.
 * The other five interactions stand in as one line each; the consent interaction is M.3 as the plan writes it.
 */
function clientScript(plan: Plan, behaviours: string[]): string {
  const said = taskOf(plan, '1.16');
  const gainsImport = said.some((line) => line.includes("import consent from '../behaviours/consent.js?raw';"));
  const givesSource = said.some((line) => line.includes('`consent` that text') && line.includes("`consent: ''`"));
  let code = scripts(plan);
  if (gainsImport) code = code.replace("import actionBar from '../behaviours/action-bar.js?raw';\n", "import actionBar from '../behaviours/action-bar.js?raw';\nimport consent from '../behaviours/consent.js?raw';\n");
  if (givesSource) code = code.replace("consent: ''", 'consent');
  // A default import of a file read as text: the module is the text itself.
  const text = (line: string): string => line;
  const built = run(code, {
    '../contract/section': run(contract(plan), {}),
    '../behaviours/boot.js?raw': text("'use strict';"),
    '../behaviours/nav.js?raw': text('// nav'),
    '../behaviours/reveal.js?raw': text('// reveal'),
    '../behaviours/carousel.js?raw': text('// carousel'),
    '../behaviours/form.js?raw': text('// form'),
    '../behaviours/action-bar.js?raw': text('// the action bar'),
    '../behaviours/consent.js?raw': text(consentScript(plan)),
  });
  return (built.buildClientScript as (names: string[]) => string)(behaviours);
}

// ---------- What each task creates, for the reading of imports ----------

const quoted = (line: string): string[] => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
/** The paths on the "Create" lines of Tasks 1.1 to 1.`task`, each from the root. A name that is not from the root stands in the folder of the path before it. */
function createdUpTo(plan: Plan, task: number): string[] {
  const out: string[] = [];
  for (let n = 1; n <= task; n++) {
    for (const line of taskOf(plan, `1.${n}`).filter((one) => one.startsWith('- Create: '))) {
      let folder = '';
      for (const word of quoted(line.replace(/\([^()]*\)/g, ''))) {
        if (/^(?:src|tests|scripts|public)\//.test(word)) folder = word.slice(0, word.lastIndexOf('/') + 1);
        out.push(/^(?:src|tests|scripts|public)\//.test(word) ? word : folder + word);
      }
    }
  }
  return out;
}
/** Where a relative import leads, from the root: one file for `?raw`, and otherwise each ending a bundler looks for. */
function imported(file: string, specifier: string): string[] {
  const base: string[] = [];
  for (const part of `${file.slice(0, file.lastIndexOf('/') + 1)}${specifier.replace(/\?raw$/, '')}`.split('/')) {
    if (part === '..') base.pop();
    else if (part !== '.' && part !== '') base.push(part);
  }
  const full = base.join('/');
  return /\?raw$/.test(specifier) ? [full] : ['ts', 'tsx', 'js', 'index.ts', 'index.tsx', 'index.js'].map((ending) => (ending.startsWith('index') ? `${full}/${ending}` : `${full}.${ending}`));
}
/** The relative imports of a file the plan gives, on lines that are imports. */
function earlyImports(plan: Plan, block: Block, file: string, madeBy: number): string[] {
  const made = createdUpTo(plan, madeBy);
  return block.body.flatMap((line) => {
    // A line a later task writes ends with its marker, as in `import { legalPages } from './legal'; // (Task 1.15)` (#134).
    const found = /^import (?:.* from )?'(\.[^']+)';(?: \/\/ \(Task 1\.\d+\))?$/.exec(line);
    if (!found) return [];
    return imported(file, found[1]!).some((path) => made.includes(path)) ? [] : [found[1]!];
  });
}
/** A block that is a file Task 1.15 or Task 1.16 makes, with its path and the line of the plan it starts on. */
const OWNED: [number, RegExp, string, (block: Block) => boolean][] = [
  [15, /^### N\.1 /, 'src/site/generator/legal/index.ts', (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export const LEGAL_PAGES'))],
  [15, /^### N\.1 /, 'src/site/generator/legal/fields.ts', (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export function formFieldsOf('))],
  [15, /^### N\.2 /, 'src/site/generator/legal/pages.ts', (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export function legalPages('))],
  [16, /^### M\.1 /, 'src/site/consent/tools.ts', (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export const CONSENT_TOOLS'))],
  [16, /^### M\.2 /, 'src/site/consent/banner.ts', (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export function consentBanner('))],
];
/** Every relative import of a file Task 1.15 or Task 1.16 copies from an appendix names a file that the task or an earlier one creates. */
function importsNotMadeInTime(plan: Plan): string[] {
  return OWNED.flatMap(([task, heading, file, is]) => {
    const block = blocks(section(plan, heading)).find(is);
    if (!block) return [`plan.md gives no block for ${file} under ${heading}.`];
    return earlyImports(plan, block, file, task).map((specifier) => `${file} (Task 1.${task}) imports '${specifier}', and no task up to Task 1.${task} creates it.`);
  });
}

/**
 * What Task 1.15 says of the tests of `check-site.mjs`, which Task 1.12 gives, held to what those tests expect. Four of
 * them expect the check to exit with 0, and a download with its legal pages carries blanks by design: each of the four
 * must be named as a test whose call adds `legal: false`. The first must be named as one that keeps its call: the
 * assertion Task 1.15 adds to it reads a blank in a legal page, and a download made with `legal: false` has none.
 */
function legalPagesOfCheckSiteTests(plan: Plan): string[] {
  const file = taskBlocks(plan, '1.12').find((block) => block.lang === 'ts' && block.body.some((line) => line.startsWith("describe('check-site.mjs'")));
  if (!file) return ['Task 1.12: no block holds the tests of `check-site.mjs`.'];
  const open = file.body.findIndex((line) => line.startsWith("describe('check-site.mjs'"));
  const own = file.body.slice(open + 1, file.body.findIndex((line, at) => at > open && line === '});'));
  const tests = testsOf({ ...file, body: own }).map((test) => ({
    name: /^it\('([^']+)', /.exec(test.name)?.[1] ?? test.name,
    passes: test.lines.some((line) => /\.status(?:, [^)]*)?\)\.toBe\(0\)/.test(line)),
  }));
  const first = tests[0]!.name;
  const task = section(plan, /^### Task 1\.15: /);
  const said = task.lines.flatMap((line, at) => (line.includes('`legal: false`') && line.includes('check-site.mjs') ? [{ line, where: `Task 1.15, Step 4 (plan.md line ${task.at + at + 1})` }] : []));
  if (said.length === 0) return ['Task 1.15, Step 4: nothing says which tests of `check-site.mjs` build their site with `legal: false`, and a download with its legal pages carries blanks by design.'];
  const line = said.map((one) => one.line).join(' ');
  const { where } = said[0]!;
  const sentences = line.split('. ');
  // The names are read from the first sentence, the one that says which tests add `legal: false`.
  const named = [...sentences[0]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
  const out: string[] = [];
  // "Every call" takes the legal pages from the first test too, and then its assertion has no blank to read.
  if (line.includes('every call')) {
    out.push(`${where}: the plan says every call of \`generateProject\` in the tests of \`check-site.mjs\` adds \`legal: false\`, so the first test, "${first}", has no legal page, and its assertion on "a detail in a legal page that is not set" fails.`);
  } else {
    for (const { name, passes } of tests) {
      if (passes && !named.includes(name)) out.push(`${where}: "${name}" expects \`check-site.mjs\` to exit with 0, and it is not named as a test whose call adds \`legal: false\`.`);
    }
  }
  const kept = sentences.find((sentence) => sentence.includes(`"${first}"`));
  if (kept === undefined || !kept.includes('is left as it is') || !kept.includes('legal pages')) {
    out.push(`${where}: nothing says that the call of the first test, "${first}", is left as it is, and that test needs the legal pages for its assertion on "a detail in a legal page that is not set".`);
  }
  return out;
}

// ---------- The readings, and the fault each one must report ----------

/** A fault, and where it is put back. `within` is the heading of the section whose lines alone are searched: the same line can stand in another block of the plan too (M.4's rules stand in D.3's block, decision 1 of #175). */
type Fault = { name: string; was: Edit[]; finds: (plan: Plan) => string[]; within?: RegExp };
const M4 = /^### M\.4 /;

const FAULTS: Fault[] = [
  {
    name: '`blank` is defined in `pages.ts`, before its first use',
    was: [{ from: /^const blank = \(name: string, text: string\): string =>/, to: '' }],
    finds: (plan) => {
      const code = pages(plan);
      const defined = code.split('\n').findIndex((line) => /^const blank = \(name: string, text: string\): string => /.test(line));
      const used = code.split('\n').findIndex((line) => line.includes("blank('email'"));
      return defined !== -1 && defined < used ? [] : ['N.2: `blank` is not defined before `writeTo` uses it, so a download without an email throws.'];
    },
  },
  {
    name: 'the Cookie policy page is given the tools, held',
    was: [{ from: /^ {6}heldScripts: tools\.length \? heldScripts\(tools\) : undefined,$/, to: '' }],
    finds: (plan) => {
      const code = pages(plan);
      const open = /const document = renderDocument\(render, \{[\s\S]*?heldScripts: tools\.length \? heldScripts\(tools\) : undefined,/.test(code);
      return open && code.includes("import { consentBanner, heldScripts, type ActiveTool } from '../../consent/banner';") ? [] : ['N.2: `legalPages` passes no `heldScripts` to `renderDocument`, so a yes on /cookies/ never loads the tool.'];
    },
  },
  {
    name: 'a legal page holds its own body, and the home page the body the generator worked on',
    was: [
      { from: /^ {2}body\?: string;$/, to: '' },
      { from: /^ {4}body, \/\/ \(Task 1\.15\)$/, to: '' },
    ],
    finds: (plan) => {
      const out: string[] = [];
      if (!pageSpec(plan).includes('body?: string;')) out.push('F.4: `PageSpec` has no field for the body of a page.');
      if (!/^ {6}body,$/m.test(pages(plan))) out.push('N.2: `legalPages` does not give what `renderSubPage` wrote to `renderDocument` as `body`.');
      // A line of G.2 that a later task writes ends with its marker, as `(Task 1.15)`, which #134 added.
      if (!/^ {4}body,(?: \/\/ \(Task 1\.15\))?$/m.test(generator(plan))) out.push('G.2: the home page is not given the body `prioritiseHero` returned, so its hero is not fetched first and its links ignore `legal`.');
      const prose = section(plan, /^### F\.1 /).lines.join('\n');
      if (!prose.includes('as `page.body`') || !prose.includes('renders the header and the footer from `appendLegalLinks(design, content, ctx.href)` too')) {
        out.push('F.1: the words do not say that `renderDocument` writes `page.body`, and that the footer of a legal page lists the legal pages.');
      }
      return out;
    },
  },
  {
    name: 'the first hero is found by its class as `Section` writes it',
    was: [
      { from: /^ {2}const hero = \/<section\\b\[\^>\]\*\\bs-hero-\\d\+\\b\[\^>\]\*>\/\.exec\(body\);$/, to: '  const hero = /<section[^>]*\\ss-hero-\\d+[^>]*>/.exec(body);' },
      { from: /^ {4}const hero = \/<section\\b\[\^>\]\*\\bs-hero-\\d\+\\b\[\^>\]\*>\/\.exec\(html\);$/, to: '    const hero = /<section[^>]*\\ss-hero-\\d+[^>]*>/.exec(html);' },
    ],
    finds: (plan) => {
      // The root of a layout, as D.3 writes it: the class follows a quote, and a space or a quote follows the number.
      const hero = '<section id="hero" class="s-hero-1 ui-band-page" data-band="page" data-section="hero" aria-labelledby="hero-heading">';
      const another = '<section id="offers" class="s-offers-1 ui-band-page">';
      const last = '<section id="hero" class="ui-band-page s-hero-2">';
      return (
        [
          ['G.2, `prioritiseHero`', head(plan), '.exec(body)'],
          ['Task 1.15, its test', legalTest(plan), '.exec(html)'],
        ] as const
      ).flatMap(([where, code, needle]) => {
        const source = heroSource(code, needle);
        if (!source) return [`${where}: no regex reads the first hero.`];
        const regex = new RegExp(source);
        return regex.test(hero) && regex.test(last) && !regex.test(another) ? [] : [`${where}: the regex does not find the first hero as \`Section\` writes it, or finds another section.`];
      });
    },
  },
  {
    name: 'a download made with `legal: false` has no legal links',
    was: [
      { from: /^ {2}if \(!footer \|\| !legal\) return content;$/, to: '  if (!footer) return content;' },
      { from: /prioritiseHero\(renderBody\(render, input\.legal !== false\)\)/, to: (line) => line.replace('renderBody(render, input.legal !== false)', 'renderBody(render)') },
    ],
    finds: (plan) => {
      const out: string[] = [];
      if (!pages(plan).includes('href: (target: string) => string, legal = true): Content {') || !pages(plan).includes('if (!footer || !legal) return content;')) {
        out.push('N.2: `appendLegalLinks` cannot be told that the download has no legal pages.');
      }
      if (!generator(plan).includes('prioritiseHero(renderBody(render, input.legal !== false))')) out.push('G.2: the generator does not pass `input.legal` to `renderBody`.');
      return out;
    },
  },
  {
    name: "the legal-page test counts links, and not the icons' addresses",
    was: [{ from: /^ {6}expect\(\[\.\.\.html\.matchAll\(\/<a\\b/, to: (line) => line.replace('/<a\\b[^>]*\\shref=', '/\\shref=') }],
    finds: (plan) => {
      const line = legalTest(plan).split('\n').find((one) => one.includes("toEqual(['#main'])")) ?? '';
      // What the test reads on a legal page: its skip link, and the icons its header and footer use.
      const page = '<a class="ui-skip-link" href="#main">Skip to content</a><svg aria-hidden="true"><use href="#i-phone"></use></svg>';
      const read = /matchAll\((\/.*\/g)\)/.exec(line)?.[1];
      if (!read) return ['Task 1.15: the line that counts a legal page\'s in-page links is not found.'];
      const counted = [...page.matchAll(new RegExp(read.slice(1, -2), 'g'))].map((m) => m[1]);
      return counted.includes('#main') && !counted.includes('#i-phone') ? [] : ['Task 1.15: the test counts `<use href="#i-phone">` as an in-page link.'];
    },
  },
  {
    name: 'the sweep clicks a link that is on the page once',
    was: [{ from: /getByRole\('link', \{ name: 'Accessibility', exact: true \}\)\.click\(\);/, to: (line) => line.replace("'Accessibility'", "'Privacy'") }],
    finds: (plan) => {
      // B.5 fills a list with three items by default, and B.2 gives every legal link's label the example "Privacy".
      // `appendLegalLinks` adds one more "Privacy": a locator by that name finds four links.
      const four = contentRules(plan).includes("{ example: 'Privacy', required: true, max: 30 }") && contentRules(plan).includes('legalLinks: { min: 0, max: 3');
      const once = legalSweep(plan).includes("getByRole('link', { name: 'Accessibility', exact: true }).click();") && legalSweep(plan).includes('http://site.test/accessibility/');
      return once || !four ? [] : ['Task 1.15: the sweep clicks a link whose name is on the page four times.'];
    },
  },
  {
    name: "a closed banner ends in `hidden`, as the plan's own test reads it",
    was: [{ from: /^ {4}`<div class="ui-consent" data-consent/, to: (line) => line.replace(" hidden'}>", " hidden data-after=\"1\"'}>") }],
    finds: (plan) => (/tabindex="-1" hidden>/.test(bannerOf(plan)([{ ...cloudflareOf(plan), account: 'abc123' }], { policyUrl: 'cookies/' })) ? [] : ['M.2: `consentBanner` does not end a closed banner in `tabindex="-1" hidden>`, which the test of Task 1.16 reads.']),
  },
  {
    name: 'a tool that is not on the list is typed and refused where it is looked up',
    // The fault as the first run found it: the lookup spread into nothing with no type, which TypeScript refuses (TS2322).
    was: [{ from: /CONSENT_TOOLS\[setting\.id\]!, account: setting\.account/, to: (line) => line.replace('CONSENT_TOOLS[setting.id]!, account', 'CONSENT_TOOLS[setting.id], account') }],
    finds: (plan) => {
      const lines = generator(plan).split('\n');
      const from = lines.findIndex((line) => line.startsWith('  const tools: ActiveTool[] = (input.tools ?? []).map('));
      if (from === -1) return ['G.2: no line looks the tools the owner chose up.'];
      const code: string[] = [];
      for (const line of lines.slice(from)) {
        if (line.startsWith('  const behaviours') || !/\/\/ \(Task 1\.1[56]\)$/.test(line)) break;
        code.push(line.replace(/ \/\/ \(Task 1\.1[56]\)$/, ''));
      }
      // TypeScript must be told the lookup gives a tool: by `!`, or by a callback typed as `ActiveTool`.
      const typed = code.join('\n').includes('CONSENT_TOOLS[setting.id]!') || code.join('\n').includes('): ActiveTool =>');
      // And the plan's code, run, refuses a tool that is not on the list and keeps one that is.
      const source = ['const look = (input: { tools?: { id: string; account: string }[] }, CONSENT_TOOLS: Record<string, { id: string }>) => {', ...code, 'return tools;', '};'].join('\n');
      const look = new Function(`${toJs(source)}\nreturn look;`)() as (input: { tools?: { id: string; account: string }[] }, tools: Record<string, { id: string }>) => { id: string; account: string }[];
      const known = run(consentTools(plan), {}).CONSENT_TOOLS as Record<string, { id: string }>;
      let refused = false;
      try {
        look({ tools: [{ id: 'ga4', account: 'G-XXXX' }] }, known);
      } catch {
        refused = true;
      }
      const kept = look({ tools: [{ id: 'cloudflare', account: 'abc123' }] }, known);
      return typed && refused && kept[0]?.id === 'cloudflare' && kept[0]?.account === 'abc123' ? [] : ['G.2: a tool that is not on the list is spread into nothing, which does not type as `ActiveTool`, or is not refused when it is looked up.'];
    },
  },
  {
    name: "in G.2, every line that needs a consent file is Task 1.15's, which makes those files",
    was: [{ from: /from '\.\.\/consent\/banner'; \/\/ \(Task 1\.15\)$/, to: (line) => line.replace('// (Task 1.15)', '// (Task 1.16)') }],
    finds: (plan) => {
      // A line of G.2 is a later task's when it ends with its marker (#134). Task 1.15 makes the two consent files (#25).
      const needs = /consentBanner|heldScripts\(|CONSENT_TOOLS|ActiveTool|\btools\b/;
      const block = blocks(section(plan, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
      if (!block) return ['plan.md gives no generator under Appendix G.2.'];
      const wrong = block.body.flatMap((line, at) => {
        // A line of code that needs a consent file is marked, and a marked comment names the task. A comment with no marker explains and asks for nothing.
        const asks = !/^\s*\/\//.test(line) || /\(Task 1\.1[56]\)$/.test(line);
        return needs.test(line) && asks && !/\(Task 1\.15\)$/.test(line) ? [`plan.md line ${block.line + at}: ${line.trim().slice(0, 90)}`] : [];
      });
      const origins = blocks(section(plan, /^### G\.2 /)).find((one) => one.body[0]?.startsWith('// project.ts'));
      if (origins?.body[0] !== '// project.ts (Task 1.15)') wrong.push(`plan.md line ${origins?.line}: the piece that gives originsOf names a task other than Task 1.15.`);
      return wrong;
    },
  },
  {
    name: "the two lines of Task 1.15 that spread a section's wording are typed as a section",
    was: [{ from: /as \(typeof input\.content\.sections\)\[string\];$/, to: (line) => line.replace(' as (typeof input.content.sections)[string]', '') }],
    finds: (plan) => {
      const code = taskBlocks(plan, '1.15').flatMap((block) => block.body).join('\n');
      return code.includes('} as (typeof input.content.sections)[string];') && code.includes('} as (typeof long.content.sections)[string];') ? [] : ['Task 1.15: a line spreads `sections[id]` into `{ subheadline }`, which is not a section.'];
    },
  },
  {
    // #131 reached main first with the same `href`, written with its type. The reading follows main's text.
    name: 'the harness of the sweep gives its context an `href`',
    was: [{ from: /ctx: \{ mode: 'preview', href: \(target: string\) => target,/, to: (line) => line.replace('href: (target: string) => target, ', '') }],
    finds: (plan) => (sweepHarness(plan).includes("ctx: { mode: 'preview', href: (target: string) => target,") ? [] : ['K.3: `layoutDocument` gives a context with no `href`, which `RenderContext` has asked for since E.1.']),
  },
  {
    name: "the banner's link is told apart from the sentence by more than its colour",
    within: M4,
    was: [{ from: /^\.ui-consent-text a \{ color: var\(--action-text\); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0\.25em; \}$/, to: '.ui-consent-text a { color: var(--action-text); }' }],
    finds: (plan) => {
      // The base takes the underline off every link (D.1), and the link's colour is held to 4.5:1 against the banner's
      // fill, not against the sentence: there it is under 3:1 in Sunlit and in Bold, and axe reports `link-in-text-block`.
      const rule = /^\.ui-consent-text a \{ ([^}]*) \}$/m.exec(bannerStyles(plan))?.[1] ?? '';
      return /text-decoration: underline;/.test(rule) && /color: var\(--action-text\);/.test(rule) ? [] : ["M.4: the banner's link has no underline or has lost its colour, so it is told apart by colour alone or not at all."];
    },
  },
  {
    name: "the banner's styles name the see-through steps with two digits",
    within: M4,
    was: [{ from: /^\.ui-consent-reject:hover \{ background: var\(--ink-08\); \}$/, to: (line) => line.replace('--ink-08', '--ink-8') }],
    finds: (plan) => (/var\(--[a-z-]+-\d\)/.test(bannerStyles(plan)) ? ['M.4: a see-through step is written with one digit, which `alphaSteps()` does not make.'] : []),
  },
  {
    name: 'check-site.mjs lists a blank under its own name, and example wording under its',
    was: [{ from: /^ {4}const blank = \/\\sdata-blank=\/\.test\(match\[2\] \+ match\[3\]\);$/, to: '    const blank = /\\sdata-blank=/.test(match[2]);' }],
    finds: (plan) => {
      const { printed, exit } = runCheckSite(plan, DOWNLOAD);
      const blank = '- a detail in a legal page that is not set\n    public/privacy/index.html';
      const sample = '- still example wording\n    public/index.html';
      return printed.includes(blank) && printed.includes(sample) && exit === 1 ? [] : ['K.2: `check-site.mjs` does not list the blank as "a detail in a legal page that is not set", or lists the example wording as a blank.'];
    },
  },
  {
    name: 'Task 1.16 Step 2 says what fails now that Task 1.15 makes the banner',
    was: [{ from: /^Expected: the sweep fails, because no page holds a banner until this task\./, to: 'Expected: FAIL, `Failed to resolve import` for `../../src/site/consent/banner`, and the sweep finds no banner.' }],
    finds: (plan) => {
      const lines = taskOf(plan, '1.16');
      const run = lines.findIndex((line) => line.startsWith('Run: `npx vitest run tests/unit/consent.test.ts && npx playwright test'));
      const said = run === -1 ? '' : (lines[run + 1] ?? '');
      // The banner's four tests read the two files Task 1.15 now makes, so that run passes: only the sweep fails.
      return !said.includes('Failed to resolve import') && said.includes('passes 4 of 4') ? [] : ['Task 1.16, Step 2: the plan still says `tests/unit/consent.test.ts` cannot resolve its import, and Task 1.15 now makes `banner.ts`.'];
    },
  },
  {
    name: 'the tests of check-site.mjs that expect it to pass build their site without legal pages, and the first keeps its legal pages',
    was: [{ from: /^From this task on, four tests of `check-site\.mjs` add `legal: false` to their call of `generateProject`: /, to: 'From this task on, every call of `generateProject` in the tests of `check-site.mjs` adds `legal: false`. A download with its legal pages carries blanks by design, so with the pages on the check never prints `OK`, and four of those tests expect a status of 0.' }],
    finds: legalPagesOfCheckSiteTests,
  },
  {
    name: 'Task 1.16 says how `scripts.ts` gains the consent interaction, and the script of a client site then holds it',
    was: [{ from: /^`src\/site\/generator\/scripts\.ts` changes in this task, as its Files line says\./, to: '' }],
    finds: (plan) => {
      const withTool = clientScript(plan, ['nav', 'consent']);
      const without = clientScript(plan, ['nav']);
      return withTool.includes('data-consent-tool') && withTool.includes('[data-consent]') && !without.includes('data-consent') ? [] : ['Task 1.16, Step 3: nothing says how `scripts.ts` gains `consent.js`, so the script of a client site holds no consent interaction and the test "holds a tool until the visitor says yes" fails on `script.js`.'];
    },
  },
  {
    name: "at a desktop width the banner's column for the choices is wide enough for both on one line",
    within: M4,
    was: [{ from: /^ {2}\.ui-consent \{ grid-template-columns: 1fr minmax\(calc\(16rem \+ var\(--space-gap\)\), auto\); align-items: center; \}$/, to: '  .ui-consent { grid-template-columns: 1fr auto; align-items: center; }' }],
    finds: (plan) => {
      const css = bannerStyles(plan);
      const basis = Number(/\.ui-consent button \{\s*flex: 1 1 ([\d.]+)rem;/.exec(css)?.[1]);
      const column = Number(/@media \(min-width: 60rem\) \{\s*\.ui-consent \{ grid-template-columns: 1fr minmax\(calc\((\d+)rem \+ var\(--space-gap\)\), auto\); align-items: center; \}/.exec(css)?.[1]);
      // With `auto` alone, Chromium gives the column the width of the two labels, under 230px, and the row of two bases wraps.
      // The first of the two rules gives the columns to every banner and the second takes them back from the Cookie policy page's, as `:not()` did (#176).
      return basis > 0 && column === 2 * basis && /\.ui-consent \{ grid-template-columns: 1fr minmax\(calc\(\d+rem \+ var\(--space-gap\)\), auto\); align-items: center; \}\s*\.ui-consent\[data-consent-always\] \{ grid-template-columns: none; align-items: normal; \}/.test(css) ? [] : ['M.4: from 60rem the banner gives the choices a column narrower than two bases and the gap, so "Reject" wraps under "Accept".'];
    },
  },
  {
    name: 'the sweep specs of Tasks 1.15 and 1.16 load the library through `library()`, as every test in Playwright does',
    was: [
      { from: /^const \{ LEGAL_PAGES \} = await library<typeof import\('\.\.\/\.\.\/src\/site\/generator\/legal'\)>\('\/src\/site\/generator\/legal\/index\.ts'\);$/, to: "import { LEGAL_PAGES } from '../../src/site/generator/legal';" },
      { from: /^const BANNER = \{ name: 'Cookies on this website' \};$/, to: "import { THEMES } from '../../src/site/themes';\nconst BANNER = { name: 'Cookies on this website' };" },
    ],
    finds: (plan) => [
      ...directImports(legalSweep(plan)).map((line) => `Task 1.15, tests/sweep/legal.spec.ts: ${line.trim()} loads the library directly, which Playwright cannot read.`),
      ...directImports(consentSweep(plan)).map((line) => `Task 1.16, tests/sweep/consent.spec.ts: ${line.trim()} loads the library directly, which Playwright cannot read.`),
      ...(['1.15', '1.16'].flatMap((id) => {
        const spec = id === '1.15' ? legalSweep(plan) : consentSweep(plan);
        return spec.includes("import { library } from '../helpers/vite';") && spec.includes('await library<') ? [] : [`Task ${id}: its sweep spec does not load what it needs through library().`];
      })),
    ],
  },
  {
    name: "every import of Task 1.15's and Task 1.16's files names a file made in time",
    was: [{ from: /^- Create: `src\/site\/consent\/tools\.ts`, `src\/site\/consent\/banner\.ts` \(M\.1 and M\.2/, to: '' }],
    finds: importsNotMadeInTime,
  },
];

describe('plan.md Tasks 1.15 and 1.16, after issue #25', () => {
  for (const fault of FAULTS) {
    it(fault.name, () => {
      expect(fault.finds(PLAN), fault.name).toEqual([]);
    });

    it(`${fault.name}: reported when the fault is put back`, () => {
      const before = edited(fault.within ? section(PLAN, fault.within).lines : PLAN, fault.was);
      expect(fault.finds(before).length, `${fault.name}: nothing was reported with the fault put back`).toBeGreaterThan(0);
    });
  }
});

describe('the banner, as the plan writes it, against the assertions of its own test', () => {
  const tools = (): unknown[] => [{ ...cloudflareOf(PLAN), account: 'abc123' }];

  it('is closed and out of the tab order until the consent script opens it, and names the tool and the policy', () => {
    const html = bannerOf(PLAN)(tools(), { policyUrl: 'cookies/' });
    expect(html).toContain('Cloudflare Web Analytics');
    expect(html).toContain('href="cookies/"');
    expect(html).toMatch(/tabindex="-1" hidden>/);
  });

  it('is open on the Cookie policy page, and needs no link to itself', () => {
    const html = bannerOf(PLAN)(tools(), { open: true });
    expect(html).toContain('data-consent-always');
    expect(html).not.toMatch(/tabindex="-1" hidden>/);
    expect(html).not.toContain('<a ');
  });

  it('gives Accept and Reject the same markup apart from their names', () => {
    const html = bannerOf(PLAN)(tools(), { policyUrl: 'cookies/' });
    const buttons = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.replace(/accept/gi, 'x')).toBe(buttons[1]!.replace(/reject/gi, 'x'));
  });
});

describe("the same reading on the generator, which is Task 1.11's", () => {
  it("reports which imports of G.2's block Task 1.11 leaves out, because a later task makes their files (issue #24's, settled by #134: not this pull request's to fix)", () => {
    const block = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
    if (!block) throw new Error('plan.md gives no generator under Appendix G.2.');
    expect(earlyImports(PLAN, block, 'src/site/generator/project.ts', 11).sort()).toEqual(['../consent/banner', '../consent/tools', './legal']);
  });
});
