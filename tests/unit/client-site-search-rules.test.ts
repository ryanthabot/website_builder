import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { block, blocks, edited, readPlan, section, table, testsOf, type Edit, type Plan } from './plan-read';

/**
 * Issue #95. Three faults of plan.md. None of them is code on `main` yet: the generator, the legal pages and the
 * structure check are made by Tasks 1.11, 1.12 and 1.15, so each is read where the plan writes it.
 *
 * 1. `vision.md` 208 lists what the search check refuses, and O.7 says of its own rules: "A client site has its own
 *    versions of these in the structure check (Appendix K.1)". K.1 had a version of eight of the twelve and of none
 *    of these four: a heading level skipped, a title another page uses, a description another page uses, and a
 *    missing tag for link previews. The first three can only be the generator's doing, which is what an error of
 *    the structure check is for. The fourth is how the plan wrote its legal pages (part 3).
 * 2. `legalPages` (N.2) wrote every legal page's title as `<page> | <business name>`. A business name may be 60
 *    characters (`schema.ts`, `businessName`) and `TITLE_TOO_LONG` is an error of K.1. Before the name stands
 *    "Privacy policy | " (17 characters), "Terms of use | " (15), "Cookie policy | " (16) and "Accessibility
 *    statement | " (26), so the title was over 60 once the name was over 43, 45, 44 and 34 characters.
 * 3. `legalPages` gave `renderDocument` no `og`. The head of F.4 writes `og:image`, its width, its height, its alt
 *    and `twitter:card` only when the page is given a picture. G.2 worked the picture out for the home page alone,
 *    and a download always has one (Task 4.11). So a link to a legal page showed no picture.
 *
 * Measured before the change, on `main` at 9304072, by the readings below: K.1 has no row for any of the four codes;
 * with the name "Northside Home Services and Repairs" (35 characters) the Accessibility statement's title is 61
 * characters, and with the longest name a site may carry (60) the four titles are 77, 75, 76 and 86 characters; with a
 * picture drawn, `legalPages` is handed no picture and each of the four pages is given `undefined`.
 *
 * The plan is read as `link-preview-picture.test.ts` reads the generator: from the file when the repository has it,
 * and until then from its block. The code is run as the plan writes it, with stand-ins for everything it reads that
 * is not looked for here, and each reading stops on anything it cannot read, so none can pass by looking at nothing:
 *
 * - K.1's table, and the lists of faults and the number of tests of Task 1.12, read as text.
 * - The lines of G.2 that give the home page its title and its picture, and that hand `legalPages` its second
 *   argument; then `legalPages` itself, the whole module of N.2, on business names of the lengths at which each
 *   page's title crosses 60 characters.
 * - The test "has the four pages" of Task 1.15, read as text, as the generator it tries is not on `main`.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readPlan();

/** A title may be this long at most: `TITLE_TOO_LONG` in K.1, `title-length` in O.7. */
const TITLE_MAX = 60;
/** The most characters a business name may have (`SITE_RULES`, `businessName`). */
const NAME_MAX = 60;

const PAGES_FILE = 'src/site/generator/legal/pages.ts';
const INDEX_FILE = 'src/site/generator/legal/index.ts';
const PROJECT_FILE = 'src/site/generator/project.ts';

/** The business of the plan's own fixtures. */
const SITE = { businessName: 'Northside Home Services' };

// ---------- The plan's code, as functions this test can call ----------

/**
 * A module of the client site's generator as the repository has it: the file the task that makes it copies from the
 * plan, and until the file is there its block of the plan. The block is the ts one that holds a line `holds`.
 */
function moduleOf(heading: RegExp, file: string, holds: RegExp): string {
  if (existsSync(join(ROOT, file))) return readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
  const found = blocks(section(PLAN, heading)).find((one) => one.lang === 'ts' && one.body.some((line) => holds.test(line)));
  if (!found) throw new Error(`plan.md gives no ${file} under ${heading}: no ts block there holds a line that matches ${holds}.`);
  return `${found.body.join('\n')}\n`;
}

const pagesSource = (): string => moduleOf(/^### N\.2 /, PAGES_FILE, /^export function legalPages\(/);
const indexSource = (): string => moduleOf(/^### N\.1 /, INDEX_FILE, /^export const LEGAL_PAGES\b/);
const generatorSource = (): string => moduleOf(/^### G\.2 /, PROJECT_FILE, /^export async function generateProject\(/);

/** TypeScript as JavaScript, with nothing else changed. */
const transpile = (source: string): string =>
  ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;

/**
 * Runs a module of the plan as the file it is, and returns what it exports. A module it imports is whatever
 * `standIns` holds for its path. A path that is not there stops the run, so it cannot quietly be given something else.
 */
function runModule(source: string, file: string, standIns: Record<string, unknown>): Record<string, unknown> {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', transpile(source))(module.exports, (id: string) => {
    if (!(id in standIns)) throw new Error(`${file} asks for "${id}", and this run has no stand-in for it.`);
    return standIns[id];
  });
  return module.exports;
}

/** A page as N.1 lists it. */
interface LegalPage {
  slug: string;
  title: string;
  navLabel: string;
  description: string;
}

/** What `renderDocument` is given for a page, as far as these readings go. */
interface PageSpec {
  title: string;
  og?: unknown;
  [key: string]: unknown;
}

/** The four legal pages as N.1 lists them, run from the plan's own list: a title is never copied into this test. */
function legalPagesOf(index: string): LegalPage[] {
  const { LEGAL_PAGES } = runModule(index, INDEX_FILE, { './pages': { legalPages: (): [] => [] } });
  if (!Array.isArray(LEGAL_PAGES)) throw new Error(`${INDEX_FILE} exports no list as LEGAL_PAGES.`);
  return LEGAL_PAGES as LegalPage[];
}

/**
 * Runs `legalPages` as the plan writes it, and returns what it gives `renderDocument`: one spec a page, in the order
 * of `LEGAL_PAGES`. Everything it reads is a stand-in. No tool is on, the form is empty and the four templates are
 * empty, so a run comes to the title and the picture and to nothing else that is not looked for here.
 */
function legalSpecs(pages: string, index: string, site: { businessName: string }, picture?: { drawn: Uint8Array; og: unknown }): PageSpec[] {
  const LEGAL_PAGES = legalPagesOf(index);
  const specs: PageSpec[] = [];
  const standIns: Record<string, unknown> = {
    '../../icons/LICENSE?raw': 'NOTICE',
    '../../consent/banner': { consentBanner: (): string => 'BANNER' },
    '../../tokens/presets': { resolveColourSet: (): { roles: { bg: string } } => ({ roles: { bg: '#ffffff' } }) },
    '../../themes': { getTheme: (): { id: string } => ({ id: 'sunlit' }) },
    '../head': { relativeTo: (from: string, target: string): string => (from ? `../${target.replace(/^\//, '')}` : target.replace(/^\//, '')) },
    '../render': {
      renderDocument: (_render: unknown, page: PageSpec): string => {
        specs.push(page);
        return '<!doctype html>';
      },
      renderSubPage: (_render: unknown, article: { title: string; html: string }): string => `<h1>${article.title}</h1>${article.html}`,
    },
    '../scripts': { INLINE_CLASS_SCRIPT: 'INLINE_CLASS_SCRIPT' },
    './fields': { formFieldsOf: (): [] => [] },
    './index': { LEGAL_PAGES },
    './accessibility.html?raw': '',
    './cookies.html?raw': '',
    './privacy.html?raw': '',
    './terms.html?raw': '',
  };
  const { legalPages } = runModule(pages, PAGES_FILE, standIns);
  const input = {
    design: { theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [] },
    content: { site: { businessName: site.businessName, email: 'hello@northside.example' }, sections: {} },
    examples: undefined,
    renditions: [],
    domain: 'https://northside.example',
    ogImage: picture?.drawn,
  };
  const home = { body: '', tools: [], today: '2026-11-24', og: picture?.og };
  (legalPages as (input: unknown, home: unknown, remember: () => void) => unknown[])(input, home, () => {});
  return specs;
}

/**
 * Runs the statements of the generator about the home page's title and the picture, as the plan writes them: the
 * lines that work out the title, the line that works out the picture, the call that gives the home page its spec,
 * and the call that hands `legalPages` its second argument. Everything else they read is a stand-in. `legalPages`
 * keeps what it is handed in place of writing the pages.
 */
function homeOf(generator: string, site: { businessName: string }, drawn: Uint8Array | undefined): { page: PageSpec; home: Record<string, unknown> } {
  const lines = generator.split('\n');
  const theOne = (what: RegExp, named: string): string => {
    const found = lines.filter((line) => what.test(line));
    if (found.length !== 1) throw new Error(`The generator has ${found.length} lines that are ${named}, and this check reads one.`);
    return found[0]!;
  };
  const call = (opens: RegExp, named: string): string[] => {
    const start = lines.indexOf(theOne(opens, named));
    // The spec is an object written out in the call, so the call closes with "});".
    const end = lines.findIndex((line, at) => at >= start && line.trim() === '});');
    if (end === -1) throw new Error(`The ${named} is not closed by a line that is "});".`);
    return lines.slice(start, end + 1);
  };
  const titleAt = lines.indexOf(theOne(/^ {2}const title =/, "the line that begins the home page's title"));
  const titleEnd = lines.findIndex((line, at) => at >= titleAt && line.endsWith(';'));
  if (titleEnd === -1) throw new Error("The home page's title is not closed by a line that ends in \";\".");
  const given: { page: PageSpec; home: Record<string, unknown> } = { page: { title: '' }, home: {} };
  const standIns: Record<string, unknown> = {
    input: { ogImage: drawn, domain: 'https://northside.example' },
    site,
    design: { sections: [] },
    content: { sections: {} },
    marked: (): boolean => false,
    render: {},
    roles: { bg: '#ffffff' },
    tools: [],
    description: '',
    structuredData: {},
    notice: 'NOTICE',
    icons: [],
    INLINE_CLASS_SCRIPT: 'INLINE_CLASS_SCRIPT',
    preloadImage: undefined,
    renderDocument: (_render: unknown, page: PageSpec): string => {
      given.page = page;
      return '<!doctype html>';
    },
    consentBanner: (): string => 'BANNER',
    heldScripts: (): string => '',
    legalPages: (_input: unknown, home: Record<string, unknown>): [] => {
      given.home = home;
      return [];
    },
    body: '<main id="main"></main>',
    lastmod: '2026-11-24',
    remember: (): void => {},
  };
  const statements = [
    theOne(/^ {2}const area = /, 'a line that works out the area'),
    theOne(/^ {2}const offersSection = /, 'a line that finds the offers'),
    theOne(/^ {2}const sold = /, 'a line that works out what is sold'),
    ...lines.slice(titleAt, titleEnd + 1),
    theOne(/^ {2}const og = /, 'a line that works out the picture'),
    ...call(/renderDocument\(/, 'call of renderDocument'),
    theOne(/legalPages\(/, 'call of legalPages'),
  ];
  new Function(...Object.keys(standIns), transpile(statements.join('\n')))(...Object.values(standIns));
  return given;
}

// ---------- The picture ----------

/** A few bytes that stand in for the picture the owner's browser draws. */
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

/** The picture of a download, as F.4, G.1 and Task 4.11 decide it: the file the download ships, at the site's address, 1200 by 630, named after the business. */
const pictureOf = (businessName: string): { url: string; width: number; height: number; alt: string } => ({
  url: 'https://northside.example/og.jpg',
  width: 1200,
  height: 630,
  alt: businessName,
});

const show = (value: unknown): string => JSON.stringify(value) ?? String(value);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What is wrong with what the generator does with the picture on its way to the legal pages, as a report says it. Nothing wrong gives an empty list. */
function handoffProblems(generator: string): string[] {
  const wrong: string[] = [];
  const drawn = homeOf(generator, SITE, BYTES);
  if (!same(drawn.page.og, pictureOf(SITE.businessName))) wrong.push(`With a picture drawn, the home page is given ${show(drawn.page.og)} as its link-preview picture.`);
  if (!same(drawn.home.og, drawn.page.og)) {
    wrong.push(`With a picture drawn, legalPages is handed ${show(drawn.home.og)} as the picture, and the home page was given ${show(drawn.page.og)}.`);
  }
  const bare = homeOf(generator, SITE, undefined);
  if (bare.home.og !== undefined) wrong.push(`With no picture drawn, legalPages is handed ${show(bare.home.og)} as the picture.`);
  return wrong;
}

/** What is wrong with the picture each legal page is given, as a report says it. Nothing wrong gives an empty list. */
function legalPictureProblems(pages: string, index: string): string[] {
  const wrong: string[] = [];
  const slugs = legalPagesOf(index).map((page) => page.slug);
  const page = (at: number): string => slugs[at] ?? `page ${at + 1}`;
  const want = pictureOf(SITE.businessName);
  legalSpecs(pages, index, SITE, { drawn: BYTES, og: want }).forEach((spec, at) => {
    if (!same(spec.og, want)) {
      wrong.push(`With a picture drawn, the ${page(at)} page is given ${show(spec.og)} as its link-preview picture, so its head names none.`);
    }
  });
  legalSpecs(pages, index, SITE).forEach((spec, at) => {
    if (spec.og !== undefined) wrong.push(`With no picture drawn, the ${page(at)} page is given ${show(spec.og)} as its link-preview picture.`);
  });
  return wrong;
}

// ---------- The title ----------

/**
 * Business names to try, and why. Each is made up, on the name of the plan's own fixture. The lengths are those at
 * which a page's title crosses 60 characters: the longest each page still holds whole, and the first it does not.
 */
const NAMES: { length: number; name: string; why: string }[] = [
  { length: 34, name: 'Northside Home Services and Repair', why: 'the longest name every page still holds whole' },
  { length: 35, name: 'Northside Home Services and Repairs', why: 'the Accessibility statement no longer holds it whole' },
  { length: 43, name: 'Northside Home Services and Repairs for You', why: 'the longest name the Privacy policy still holds whole' },
  { length: 44, name: 'Northside Home Services and Repairs for Home', why: 'the Privacy policy no longer holds it whole' },
  { length: 45, name: 'Northside Home Services and Repairs for Homes', why: 'the Cookie policy no longer holds it whole' },
  { length: 46, name: 'Northside Home Services and Repairs for Houses', why: 'the Terms of use no longer holds it whole' },
  { length: 60, name: 'Northside Home Services and Repairs for Houses and Flats Ltd', why: 'the most characters a business name may have' },
  { length: 44, name: 'NorthsideandSurroundingAreasHomeServices Ltd', why: 'a first word too long for the Accessibility statement to hold' },
];

/** A word that only joins two others. A title cut between words is not left ending in one: "Northside Home Services and" is not a name. */
const JOINER = /^(and|or|nor|for|of|the|at|in|on|to|by|from|with|&|\+|[-–—/|])$|[,;:]$/i;

/** Whether what follows a page's name in a title is the business's name, or a run of whole words from its start that is not left ending in a word that only joins. */
const isCutBetweenWords = (after: string, businessName: string): boolean => {
  const words = businessName.split(/\s+/).filter(Boolean);
  const kept = after.split(' ');
  return kept.every((word, at) => word === words[at]) && !JOINER.test(kept.at(-1) ?? '');
};

/** The titles of a site for one business name: the home page's, then each legal page's, each with the page it is on. */
function titlesOf(pages: string, index: string, generator: string, businessName: string): [page: string, title: unknown][] {
  const legal = legalPagesOf(index);
  const specs = legalSpecs(pages, index, { businessName });
  return [['home', homeOf(generator, { businessName }, undefined).page.title], ...legal.map((page, at): [string, unknown] => [page.slug, specs[at]?.title])];
}

/**
 * What is wrong with the titles of a site's five pages for each business name of `cases`, as a report says it.
 * Nothing wrong gives an empty list: every title is at most 60 characters, the five differ, and a legal page's title
 * is its own name, then the business's name cut between words.
 */
function titleProblems(pages: string, index: string, generator: string, cases: { length: number; name: string }[] = NAMES): string[] {
  const wrong: string[] = [];
  const legal = legalPagesOf(index);
  for (const { length, name } of cases) {
    const titled = titlesOf(pages, index, generator, name);
    for (const [page, title] of titled) {
      if (typeof title !== 'string') wrong.push(`With a business name of ${length} characters, the ${page} page's title is ${show(title)}, and not a line of text.`);
      else if (title.length > TITLE_MAX) wrong.push(`With a business name of ${length} characters, the ${page} page's title is ${title.length} characters, over ${TITLE_MAX}: "${title}".`);
    }
    const texts = titled.map(([, title]) => String(title));
    const distinct = new Set(texts).size;
    if (distinct !== texts.length) wrong.push(`With a business name of ${length} characters, ${distinct} of the ${texts.length} titles of the site are different.`);
    legal.forEach((page, at) => {
      const title = texts[at + 1] ?? '';
      if (title.length > TITLE_MAX || title === page.title) return;
      const after = title.startsWith(`${page.title} | `) ? title.slice(page.title.length + 3) : '';
      if (after === '' || !isCutBetweenWords(after, name)) {
        wrong.push(`With a business name of ${length} characters, the ${page.slug} page's title is "${title}": what follows the page's name is not a run of whole words of the business's name, or ends in a word that only joins.`);
      }
    });
  }
  return wrong;
}

// ---------- K.1, the faults and the number of tests ----------

/** The four rules of `vision.md` 208 that K.1 had no row for, with what each row has to say. */
const NEW_ROWS = [
  { code: 'HEADING_SKIPPED', says: /more than one level/, names: [] },
  { code: 'TITLE_USED', says: /another page/, names: [] },
  { code: 'DESCRIPTION_USED', says: /another page/, names: [] },
  { code: 'SHARE_TAGS', says: /public\/og\.jpg/, names: ['og:title', 'og:url', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card'] },
];

/** What is wrong with the rows K.1 has for the four rules, as a report says it. Nothing wrong gives an empty list. */
function k1Problems(rows: string[][]): string[] {
  const wrong: string[] = [];
  for (const { code, says, names } of NEW_ROWS) {
    const mine = rows.filter((row) => row[0] === `\`${code}\``);
    if (mine.length !== 1) {
      wrong.push(mine.length ? `K.1 has ${mine.length} rows for ${code}, and it has one.` : `K.1 has no row for ${code}, so the structure check does not report it.`);
      continue;
    }
    const [, kind, what, kit] = mine[0]!;
    if (kind !== 'error') wrong.push(`The row of ${code} in K.1 makes it ${show(kind)}, and it is an error: the generator wrote something wrong.`);
    if (kit !== 'no') wrong.push(`The row of ${code} in K.1 says of the kit's check ${show(kit)}, and the kit's check reads the home page only and looks for none of these.`);
    if (!says.test(what ?? '')) wrong.push(`The row of ${code} in K.1 does not say what it looks for: ${show(what)}`);
    for (const tag of names) if (!what?.includes(tag)) wrong.push(`The row of SHARE_TAGS in K.1 does not name ${tag}.`);
  }
  return wrong;
}

/** A fault of the list in `tests/generated/checks.test.ts`: its code, and whether it is marked `kit` or `fix`. */
interface Fault {
  name: string;
  code: string;
  kit: boolean;
  fix: boolean;
}

const faultsOf = (text: string): Fault[] =>
  [...text.matchAll(/\{ name: '([^']+)', code: '([^']+)'((?:, (?:kit|fix): true)*)/g)].map(([, name, code, marks]) => ({
    name: name!,
    code: code!,
    kit: /\bkit: true/.test(marks ?? ''),
    fix: /\bfix: true/.test(marks ?? ''),
  }));

/** The test file of Task 1.12, as the plan gives it: the ts block under the task that holds its list of faults. */
const checksTest = (plan: Plan): string => {
  const found = blocks(section(plan, /^### Task 1\.12: /)).find((one) => one.lang === 'ts' && one.body.includes('const faults: Fault[] = ['));
  if (!found) throw new Error('plan.md gives no tests/generated/checks.test.ts under Task 1.12: no ts block there holds "const faults: Fault[] = [".');
  return found.body.join('\n');
};

/** The blocks of Task 1.15 that add faults to that file. */
const addedFaults = (plan: Plan): string[] =>
  blocks(section(plan, /^### Task 1\.15: /))
    .filter((one) => one.lang === 'ts' && faultsOf(one.body.join('\n')).length > 0)
    .map((one) => one.body.join('\n'));

/**
 * Where the fault for each rule lives. One that needs a single page is in the list Task 1.12 makes. One that needs a
 * second page, or the tags for link previews, is in the list Task 1.15 adds: before it the home page is the only
 * page (G.1), it has no tag for link previews (Task 1.15 writes them), and the check reads one page at a time (K.1).
 */
const HOME_OF_THE_FAULT: Record<string, string> = { HEADING_SKIPPED: 'Task 1.12', TITLE_USED: 'Task 1.15', DESCRIPTION_USED: 'Task 1.15', SHARE_TAGS: 'Task 1.15' };

/** What is wrong with the faults the plan plants for the four rules, as a report says it. Nothing wrong gives an empty list. */
function faultProblems(early: string, late: string[]): string[] {
  const all = [
    ...faultsOf(early).map((fault) => ({ ...fault, list: 'Task 1.12' })),
    ...late.flatMap((text) => faultsOf(text)).map((fault) => ({ ...fault, list: 'Task 1.15' })),
  ];
  const wrong: string[] = [];
  for (const [code, home] of Object.entries(HOME_OF_THE_FAULT)) {
    const mine = all.filter((fault) => fault.code === code);
    if (mine.length !== 1) {
      wrong.push(mine.length ? `${mine.length} faults of checks.test.ts report ${code}, and there is one.` : `No fault of checks.test.ts reports ${code}, so nothing proves the check can.`);
      continue;
    }
    const [fault] = mine;
    if (fault!.list !== home) wrong.push(`The fault "${fault!.name}" reports ${code} from the list of ${fault!.list}, and that rule needs what ${home} first makes.`);
    if (fault!.fix) wrong.push(`The fault "${fault!.name}" reports ${code} and is marked fix, and it is an error.`);
    if (fault!.kit) wrong.push(`The fault "${fault!.name}" reports ${code} and is marked kit, and the kit's check does not see it.`);
  }
  return wrong;
}

/** What Task 1.12 says its `checks.test.ts` gives: `[with Python, without it]`. */
function promised(plan: Plan): [number, number] {
  const line = section(plan, /^### Task 1\.12: /).lines.find((one) => /^Expected: PASS, \d+ tests, or \d+ when Python is missing/.test(one));
  const found = /PASS, (\d+) tests, or (\d+) when Python is missing/.exec(line ?? '');
  if (!found) throw new Error('Task 1.12 of the plan no longer says how many tests its checks.test.ts gives, with Python and without it.');
  return [Number(found[1]), Number(found[2])];
}

/** How many tests the `checks.test.ts` of Task 1.12 gives: one an `it` but the one that loops over the faults, which gives one a fault. A test the machine has no Python for does not run. */
function given(early: string): [number, number] {
  const its = early.split('\n').filter((line) => /^\s*it(\.(skipIf|runIf))?\(/.test(line));
  const count = (kind: RegExp): number => its.filter((line) => kind.test(line)).length;
  const rest = its.length - count(/^\s*it\(`reports \$\{fault\.name\}`/) + faultsOf(early).length;
  return [rest - count(/^\s*it\.runIf\(/), rest - count(/^\s*it\.skipIf\(/)];
}

/** What is wrong with the number of tests Task 1.12 says its `checks.test.ts` gives, as a report says it. */
const countProblems = (plan: Plan): string[] => {
  const [withPython, without] = promised(plan);
  const [made, madeWithout] = given(checksTest(plan));
  return withPython === made && without === madeWithout
    ? []
    : [`Task 1.12 says its \`checks.test.ts\` gives ${withPython} tests, or ${without} when Python is missing, and the file it gives has ${made} and ${madeWithout}.`];
};

// ---------- The plan's own test of Task 1.15 ----------

const LEGAL_TEST = /^`tests\/generated\/legal\.test\.ts`:/;

/** The five tags the head of F.4 writes for a picture, with the values the plan's fixture gives them: its domain and its business name. */
const TAGS = [
  '<meta property="og:image" content="https://northside.example/og.jpg" />',
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  '<meta property="og:image:alt" content="Northside Home Services" />',
  '<meta name="twitter:card" content="summary_large_image" />',
];

/** Whether a test holds a tag as F.4 writes it. The business name in it may be written out or be a `${name}` of the test. */
function holdsTag(body: string, tag: string): boolean {
  const pattern = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('Northside Home Services', '(?:Northside Home Services|\\$\\{\\w+\\})');
  return new RegExp(pattern).test(body);
}

/** What is wrong with what the test "has the four pages" of Task 1.15 reads, as a report says it. Nothing wrong gives an empty list. */
function testProblems(plan: Plan): string[] {
  const wrong: string[] = [];
  const file = block(plan, /^### Task 1\.15: /, LEGAL_TEST);
  const tests = testsOf(file);
  const test = tests.find((one) => /^it\('has the four pages/.test(one.name));
  if (!test) {
    wrong.push(`tests/generated/legal.test.ts has no test that begins "has the four pages": its ${tests.length} tests are ${tests.map((one) => one.name).join(', ')}.`);
    return wrong;
  }
  const body = test.lines.join('\n');
  // A business name of 60 characters, as a line of the file gives it.
  const longest = [...file.body.join('\n').matchAll(/^const (\w+) = '([^'\n]+)';$/gm)].filter(([, , value]) => value!.length === NAME_MAX).map(([, name]) => name!);
  if (!longest.length) wrong.push(`tests/generated/legal.test.ts holds no business name of ${NAME_MAX} characters, so the longest a title has to hold is never tried.`);
  else if (!longest.some((name) => new RegExp(`\\b${name}\\b`).test(body))) {
    wrong.push(`The test "has the four pages" does not run with the business name of ${NAME_MAX} characters that the file holds: ${longest.join(', ')}.`);
  }
  const needs: [what: string, need: RegExp][] = [
    ["that every page's title is at most 60 characters", /toBeLessThanOrEqual\(60\)/],
    ['that the five titles of the site differ', /new Set\([^)\n]*\)\.size\)\.toBe\(5\)/],
    ['the tags on a legal page, one by one', /toContain\(tag\)/],
    ['that a download with no picture names none of them', /\.not\.toContain\(tag\)/],
  ];
  for (const [what, need] of needs) if (!need.test(body)) wrong.push(`The test "has the four pages" does not read ${what}: ${test.name}`);
  for (const tag of TAGS) if (!holdsTag(body, tag)) wrong.push(`The test "has the four pages" does not hold the tag ${tag}.`);
  return wrong;
}

// ---------- The readings, on the plan as it is ----------

describe('the four rules of the search check that a client site had no row for, in Appendix K.1', () => {
  it('K.1 has a row for each, and each is an error', () => {
    expect(k1Problems(table(section(PLAN, /^### K\.1 /), /^\| Code \| Kind \| What it looks for \| The kit's check sees it too \|/))).toEqual([]);
  });

  it('the list of faults has one for each, where the rule can first be planted', () => {
    expect(faultProblems(checksTest(PLAN), addedFaults(PLAN))).toEqual([]);
  });

  it('Task 1.12 says the number of tests its checks.test.ts gives', () => {
    expect(countProblems(PLAN)).toEqual([]);
  });
});

describe('the title of a legal page, on the lines of N.2 and G.2', () => {
  for (const named of NAMES) {
    it(`is at most ${TITLE_MAX} characters, cut between words, and one of five that differ, for a business name of ${named.length} characters: ${named.why}`, () => {
      expect(titleProblems(pagesSource(), indexSource(), generatorSource(), [named])).toEqual([]);
    });
  }

  it('the names it tries are as long as they say, and no longer than a business name may be', () => {
    for (const { length, name } of NAMES) expect([name.length, name.length <= NAME_MAX], name).toEqual([length, true]);
  });
});

describe('the link-preview picture of a legal page', () => {
  it('the generator hands legalPages the picture it worked out for the home page, and only when one was drawn', () => {
    expect(handoffProblems(generatorSource())).toEqual([]);
  });

  it('every legal page is given that picture, and none is given one when none was drawn', () => {
    expect(legalPictureProblems(pagesSource(), indexSource())).toEqual([]);
  });

  it("Task 1.15's legal.test.ts holds the generator to it", () => {
    expect(testProblems(PLAN)).toEqual([]);
  });
});

// ---------- The same readings on a scratch copy with a fault put in ----------

/** A source with edits applied to its lines, as `edited` applies them to a plan. */
const reEdited = (source: string, edits: Edit[]): string => edited(source.split('\n'), edits).join('\n');

/** The title of a legal page as issue #95 found it: the page's name, a bar, and the whole business name, however long. */
const TITLE_AS_FOUND = [{ from: /^ {6}title: /, to: '      title: `${page.title} | ${site.businessName}`,' }];

/** Faults of the title of a legal page, one line of `legalPages` each. */
const TITLE_FAULT = {
  theNameOnEveryPage: [{ from: /^ {6}title: /, to: '      title: site.businessName,' }],
  cutInsideAWord: [{ from: /^ {6}title: /, to: '      title: `${page.title} | ${site.businessName}`.slice(0, 60),' }],
} satisfies Record<string, Edit[]>;

/** What stands before the business's name in each legal page's title, as issue #95 measured it from the plan's own list. */
const BEFORE = { privacy: 17, terms: 15, cookies: 16, accessibility: 26 };

/** The message of a title over 60 characters, as the reading writes it, for the title as the issue found it. */
const over = (length: number, page: LegalPage, name: string): string => {
  const whole = `${page.title} | ${name}`;
  return `With a business name of ${length} characters, the ${page.slug} page's title is ${whole.length} characters, over ${TITLE_MAX}: "${whole}".`;
};

/** The message of a title that is not the page's name and then whole words of the business's name, as the reading writes it. */
const notWholeWords = (length: number, slug: string, title: string): string =>
  `With a business name of ${length} characters, the ${slug} page's title is "${title}": what follows the page's name is not a run of whole words of the business's name, or ends in a word that only joins.`;

/** The message of titles that are not all different, as the reading writes it. */
const notDifferent = (length: number, distinct: number): string => `With a business name of ${length} characters, ${distinct} of the 5 titles of the site are different.`;

describe('the same readings on a scratch copy with a fault put in', () => {
  // The plan's own list gives what stands before the name. It is what the issue measured, so the numbers below are its.
  const legal = legalPagesOf(indexSource());
  const overWhole: { length: number; name: string; page: LegalPage }[] = NAMES.flatMap(({ length, name }) =>
    legal.filter((page) => BEFORE[page.slug as keyof typeof BEFORE]! + name.length > TITLE_MAX).map((page) => ({ length, name, page })),
  );

  it("report the title as issue #95 found it: over 60 characters on 17 pages' worth of names, and on the longest name on all four", () => {
    expect(Object.fromEntries(legal.map((page) => [page.slug, `${page.title} | `.length]))).toEqual(BEFORE);
    expect(overWhole.filter((one) => one.length === NAME_MAX).map((one) => one.page.slug)).toEqual(['privacy', 'terms', 'cookies', 'accessibility']);
    expect(titleProblems(reEdited(pagesSource(), TITLE_AS_FOUND), indexSource(), generatorSource())).toEqual(overWhole.map((one) => over(one.length, one.page, one.name)));
  });

  it('report the business name as the title of every page, where no title is over 60: five titles that are one', () => {
    expect(titleProblems(reEdited(pagesSource(), TITLE_FAULT.theNameOnEveryPage), indexSource(), generatorSource())).toEqual(
      NAMES.flatMap(({ length, name }) => [notDifferent(length, 1), ...legal.map((page) => notWholeWords(length, page.slug, name))]),
    );
  });

  it('report a title cut inside a word, where none is over 60', () => {
    expect(titleProblems(reEdited(pagesSource(), TITLE_FAULT.cutInsideAWord), indexSource(), generatorSource())).toEqual(
      overWhole.map(({ length, name, page }) => notWholeWords(length, page.slug, `${page.title} | ${name}`.slice(0, TITLE_MAX))),
    );
  });

  it('report a generator that hands legalPages no picture', () => {
    const without = (generator: string): string => generator.split('\n').map((line) => (line.includes('legalPages(') ? line.replace(', og }', ' }') : line)).join('\n');
    expect(handoffProblems(without(generatorSource()))).toEqual([`With a picture drawn, legalPages is handed undefined as the picture, and the home page was given ${show(pictureOf(SITE.businessName))}.`]);
  });

  it('report legal pages that are given no picture', () => {
    const without = (pages: string): string => pages.split('\n').filter((line) => !/^ {6}og\b/.test(line)).join('\n');
    expect(legalPictureProblems(without(pagesSource()), indexSource())).toEqual(
      legal.map((page) => `With a picture drawn, the ${page.slug} page is given undefined as its link-preview picture, so its head names none.`),
    );
  });
});
