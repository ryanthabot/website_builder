import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { blocks, edited, readPlan, section, type Block, type Edit, type Plan } from './plan-read';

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
 * - The sweep was not run: Playwright cannot load the plan's specs, which import the generator, which imports its
 *   templates with `?raw`.
 *
 * After the change, the same run gives: 0 errors on the lines of these two tasks (1 remains in Task 1.10's helper);
 * 10 of 11 in `legal.test.ts` (the one that fails reads the structure check, a stand-in written for the copy); 4 of 4
 * in `consent.test.ts`.
 *
 * This test holds the plan to each correction by reading it, and runs what can be run: the banner's own code against
 * the assertions of its own test. Each fault is then put back into the plan, in memory only, and the reading must
 * report it: so no reading passes by looking at nothing. A section is found by its heading and a block by what it
 * holds, never by line number.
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
const banner = (plan: Plan): string => appendix(plan, /^### M\.2 /, is('ts'));
const consentTools = (plan: Plan): string => appendix(plan, /^### M\.1 /, is('ts'));
const bannerStyles = (plan: Plan): string => appendix(plan, /^### M\.4 /, is('css'));
const contentRules = (plan: Plan): string => appendix(plan, /^### B\.2 /, is('ts'));
const sweepHarness = (plan: Plan): string => appendix(plan, /^### K\.3 /, (block) => block.lang === 'ts' && block.body.some((line) => line.startsWith('export function layoutDocument(')));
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
    const found = /^import (?:.* from )?'(\.[^']+)';$/.exec(line);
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

// ---------- The readings, and the fault each one must report ----------

type Fault = { name: string; was: Edit[]; finds: (plan: Plan) => string[] };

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
      { from: /`legal` says\. Left out, `renderDocument` would write the body again/, until: 'body,', to: '' },
    ],
    finds: (plan) => {
      const out: string[] = [];
      if (!pageSpec(plan).includes('body?: string;')) out.push('F.4: `PageSpec` has no field for the body of a page.');
      if (!/^ {6}body,$/m.test(pages(plan))) out.push('N.2: `legalPages` does not give what `renderSubPage` wrote to `renderDocument` as `body`.');
      if (!/^ {4}body,$/m.test(generator(plan))) out.push('G.2: the home page is not given the body `prioritiseHero` returned, so its hero is not fetched first and its links ignore `legal`.');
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
    name: 'a tool that is not on the list is refused where it is looked up',
    was: [{ from: /^ {2}const behaviours = /, to: (line) => "  if (tools.some((tool) => !tool.id)) throw new Error('A tool was chosen that is not a tool on the list.');\n" + line }],
    finds: (plan) => {
      const code = generator(plan);
      const looked = code.includes('if (!tool) throw new Error(') && code.includes('return { ...tool, account: setting.account };');
      return looked && !code.includes('tools.some((tool) => !tool.id)') ? [] : ['G.2: a tool that is not on the list is spread into nothing, which does not type as `ActiveTool`.'];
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
    name: 'the harness of the sweep gives its context an `href`',
    was: [{ from: /ctx: \{ mode: 'preview', href: \(target\) => target,/, to: (line) => line.replace('href: (target) => target, ', '') }],
    finds: (plan) => (sweepHarness(plan).includes("ctx: { mode: 'preview', href: (target) => target,") ? [] : ['K.3: `layoutDocument` gives a context with no `href`, which `RenderContext` has asked for since E.1.']),
  },
  {
    name: "the banner's styles name the see-through steps with two digits",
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
    name: 'the tests of check-site.mjs that expect it to pass build their site without legal pages',
    was: [{ from: /^From this task on, every call of `generateProject` in the tests of `check-site\.mjs` adds `legal: false`\./, to: '' }],
    finds: (plan) => {
      const said = taskOf(plan, '1.15').some((line) => line.startsWith('From this task on, every call of `generateProject` in the tests of `check-site.mjs` adds `legal: false`.'));
      return said ? [] : ['Task 1.15, Step 4: nothing says that the tests of `check-site.mjs` build their site with `legal: false`, and a download with its legal pages carries blanks by design.'];
    },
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
      const before = edited(PLAN, fault.was);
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
  it("reports what G.2 imports before the task that makes it (issue #24's: not fixed here, only shown to be found)", () => {
    const block = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
    if (!block) throw new Error('plan.md gives no generator under Appendix G.2.');
    expect(earlyImports(PLAN, block, 'src/site/generator/project.ts', 11).sort()).toEqual(['../consent/banner', '../consent/tools', './legal']);
  });
});
