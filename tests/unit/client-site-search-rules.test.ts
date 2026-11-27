import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/site/spec/design';
import * as schema from '../../src/site/spec/schema';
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
 * Measured before the change, on `main` at 2dbea24, by the readings below: K.1 has no row for any of the four codes,
 * and no fault of Task 1.12 or Task 1.15 reported one; with the name "Northside Home Services and Repairs" (35
 * characters) the Accessibility statement's title is 61 characters, and with the longest name a site may carry (60)
 * the four titles are 77, 75, 76 and 86 characters; with a picture drawn, `legalPages` is handed no picture and each
 * of the four pages is given `undefined`. Twelve readings failed and eight passed.
 *
 * What the plan does now. K.1 has the four rows, each an error the kit's check does not see, and each has a fault.
 * A legal page's title comes from `legalTitle` (N.2): the page's name, a bar and the business's name while the whole
 * fits in 60 characters; otherwise the page's name, a bar and as many whole words of the name as fit, with a word
 * that only joins left off; and the page's name alone when not one word fits. G.2 works `og` out once and hands it to
 * `legalPages` in its second argument, and every legal page is given it.
 *
 * While this was being made, #94 was merged (main at fff4fc0). It gives the test of the head of Task 1.11 the four
 * legal pages, and wrote them as pages with no picture and with a title laid end to end. Neither is true any more,
 * so Task 1.15 lists them as the generator writes them: `legalTitle` is exported for it, and each page carries the
 * alt of the picture.
 *
 * The review of the first pull request found a defect in that rule. The line that measures the room counted the
 * spaces between the words kept twice, because `join` already counts them, so a word that fitted was left out. On
 * "Green Acre Landscaping and Garden Maintenance Co" the Terms of use lost "Maintenance", which fills its room
 * exactly. None of the eleven names the list had shows it, because on each the two counts cut at the same word. So
 * the list has three more names, a reading holds every cut title to keeping each word that fits, and Task 1.15's own
 * test tries `EXACT_NAME`, whose cut comes out right only with a space counted once.
 *
 * The plan is read as `link-preview-picture.test.ts` reads the generator: from the file when the repository has it,
 * and until then from its block. The code is run as the plan writes it, with stand-ins for everything it reads that
 * is not looked for here, and each reading stops on anything it cannot read, so none can pass by looking at nothing:
 *
 * - K.1's table, the lists of faults and the number of tests of Task 1.12, read as text.
 * - The lines of G.2 that give the home page its title and its picture, and that hand `legalPages` its second
 *   argument; then `legalPages` itself, the whole module of N.2, on business names of the lengths at which each
 *   page's title crosses 60 characters.
 * - The test "has the four pages" of Task 1.15, read as text, as the generator it tries is not on `main`.
 * - The faults of the four rules, run as the plan writes them with the `edit` and `add` of Task 1.12. Each is planted
 *   into a site put together from what the plan's code gives `renderDocument`, and the site is read by the four rules
 *   as the rows of K.1 say them. The site and the check stand in for `generateProject` and `checkStructure`.
 * - The line of Task 1.15 that gives the test of the head of Task 1.11 its legal pages, run with the plan's own
 *   `LEGAL_PAGES` and `legalTitle`, and read against what `legalPages` gives `renderDocument`. The business name of
 *   the special wording of B.5 comes from the plan's own fixture builder, with the schema of the repository.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number. What follows
 * the readings proves that each can fail, as vision.md asks of every check: one fault at a time is put into a scratch
 * copy of the plan, of a module or of K.1's rows, and neither the plan nor a file is touched.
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
 * A scratch copy of the plan may be given in `plan`.
 *
 * The file is read for the plan as it is alone. A scratch copy is read for what it says, whether or not the file is
 * on disk (#116): a proof that a reading can fail puts its fault into the copy, and the file on disk has no fault in
 * it. So from the day Task 1.15 put `legal/index.ts` on disk, that proof read the file and saw nothing.
 *
 * From the day a file is on disk it is read only when it holds every line of `LINES_READ`: `homeOf` reads `legalPages(`
 * of the generator, which Task 1.11's file does not hold and Task 1.15's does. Until then the plan's block is read, as
 * before the file was there.
 */
/** The lines a test reads of a module on disk. The generator is read only when it holds them. */
const LINES_READ: Record<string, string[]> = { [PROJECT_FILE]: ['legalPages('] };

function moduleOf(heading: RegExp, file: string, holds: RegExp, plan: Plan = PLAN): string {
  if (plan === PLAN && existsSync(join(ROOT, file))) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    if ((LINES_READ[file] ?? []).every((line) => text.includes(line))) return text.replaceAll('\r\n', '\n');
  }
  const found = blocks(section(plan, heading)).find((one) => one.lang === 'ts' && one.body.some((line) => holds.test(line)));
  if (!found) throw new Error(`plan.md gives no ${file} under ${heading}: no ts block there holds a line that matches ${holds}.`);
  return `${found.body.join('\n')}\n`;
}

const pagesSource = (plan: Plan = PLAN): string => moduleOf(/^### N\.2 /, PAGES_FILE, /^export function legalPages\(/, plan);
const indexSource = (plan: Plan = PLAN): string => moduleOf(/^### N\.1 /, INDEX_FILE, /^export const LEGAL_PAGES\b/, plan);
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

/** What N.2 exports that this test calls: the four pages as N.1 lists them, and the title of a legal page. */
interface LegalModule {
  LEGAL_PAGES: LegalPage[];
  legalTitle: (pageTitle: string, businessName: string) => string;
}

/** The four legal pages as N.1 lists them, run from the plan's own list: a title is never copied into this test. */
function legalPagesOf(index: string): LegalPage[] {
  const { LEGAL_PAGES } = runModule(index, INDEX_FILE, { './pages': { legalPages: (): [] => [], legalTitle: (): string => '' } });
  if (!Array.isArray(LEGAL_PAGES)) throw new Error(`${INDEX_FILE} exports no list as LEGAL_PAGES.`);
  return LEGAL_PAGES as LegalPage[];
}

/** What `legalPages` imports, as stand-ins. `renderDocument` keeps each spec it is given in `specs`. */
function standInsFor(list: unknown, specs: PageSpec[]): Record<string, unknown> {
  return {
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
    './index': { LEGAL_PAGES: list },
    './accessibility.html?raw': '',
    './cookies.html?raw': '',
    './privacy.html?raw': '',
    './terms.html?raw': '',
  };
}

/**
 * N.1 and N.2 as the plan writes them, N.2 run first because N.1 re-exports from it. It stops when N.1 does not export
 * `LEGAL_PAGES` and `legalTitle`, as the test of the head of Task 1.11 needs both.
 */
function legalModule(pages: string, index: string): LegalModule {
  const written = runModule(pages, PAGES_FILE, standInsFor(legalPagesOf(index), []));
  const { LEGAL_PAGES, legalTitle } = runModule(index, INDEX_FILE, { './pages': written });
  if (!Array.isArray(LEGAL_PAGES) || typeof legalTitle !== 'function') throw new Error(`${INDEX_FILE} does not export LEGAL_PAGES and legalTitle, as the test of the head of Task 1.11 imports them.`);
  return { LEGAL_PAGES: LEGAL_PAGES as LegalPage[], legalTitle: legalTitle as (pageTitle: string, businessName: string) => string };
}

/**
 * Runs `legalPages` as the plan writes it, and returns what it gives `renderDocument`: one spec a page, in the order
 * of `LEGAL_PAGES`. Everything it reads is a stand-in. No tool is on, the form is empty and the four templates are
 * empty, so a run comes to the title and the picture and to nothing else that is not looked for here.
 */
function legalSpecs(pages: string, index: string, site: { businessName: string }, picture?: { drawn: Uint8Array; og: unknown }): PageSpec[] {
  const LEGAL_PAGES = legalPagesOf(index);
  const specs: PageSpec[] = [];
  const { legalPages } = runModule(pages, PAGES_FILE, standInsFor(LEGAL_PAGES, specs));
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

/** The design of the seed of Task 1.8: header, hero, FAQ, contact and footer, each named after its type. */
const SEED: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: (['header', 'hero', 'faq', 'contact', 'footer'] as const).map((type) => ({ id: type, type, layout: 1 })),
};

/**
 * The business name of the special wording of B.5, run from the plan's own fixture builder with the schema of the
 * repository. It is 60 characters, the most a name may be, and it holds a line break, a quote, "<b>" and "</script>":
 * the characters that end a tag and an attribute.
 */
function specialName(): string {
  const file = 'src/site/spec/fixtures.ts';
  const { buildFixtureContent } = runModule(moduleOf(/^### B\.5 /, file, /FixtureSize/), file, { './schema': schema });
  return (buildFixtureContent as (design: Design, size: string) => { site: { businessName: string } })(SEED, 'special').site.businessName;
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

// ---------- The lint ----------

const eslint = new ESLint({ cwd: ROOT });

/**
 * Each problem the repository's ESLint reports on a module of the plan, as "line:column rule: message". The text is
 * linted as the file it is, so the settings are the ones `npm run lint` uses on it. ESLint linting nothing is not a
 * clean result.
 */
async function lintProblems(code: string, file: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, file) });
  // One warning and no rule is how ESLint says it left the file alone, because a pattern ignores it.
  const leftAlone = result?.messages.find((one) => one.ruleId === null && !one.fatal);
  if (!result || leftAlone) throw new Error(`ESLint did not lint ${file}: ${leftAlone?.message ?? 'it reported nothing.'}`);
  return result.messages.map((one) => `${one.line}:${one.column} ${one.ruleId}: ${one.message}`);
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
  { length: 23, name: 'Northside Home Services', why: 'the business name every fixture of the plan uses' },
  { length: 34, name: 'Northside Home Services and Repair', why: 'the longest name every page still holds whole' },
  { length: 35, name: 'Northside Home Services and Repairs', why: 'the Accessibility statement no longer holds it whole' },
  { length: 43, name: 'Northside Home Services and Repairs for You', why: 'the longest name the Privacy policy still holds whole' },
  { length: 44, name: 'Northside Home Services and Repairs for Home', why: 'the Privacy policy no longer holds it whole' },
  { length: 45, name: 'Northside Home Services and Repairs for Homes', why: 'the Cookie policy no longer holds it whole' },
  { length: 46, name: 'Northside Home Services and Repairs for Houses', why: 'the Terms of use no longer holds it whole' },
  { length: 60, name: 'Northside Home Services and Repairs for Houses and Flats Ltd', why: 'the most characters a business name may have' },
  { length: 44, name: 'NorthsideandSurroundingAreasHomeServices Ltd', why: 'a first word too long for the Accessibility statement to hold' },
  { length: 39, name: 'Harrington, Watkins, Templeton & Barnes', why: 'a name the cut leaves right after "&"' },
  { length: 42, name: 'Fitzgerald, Worthington, Pennington and Co', why: 'a name whose words before the cut all end in a comma' },
  // The three the review of the first pull request brought: a word that fits is left out when a space is counted twice.
  { length: 48, name: 'Green Acre Landscaping and Garden Maintenance Co', why: '"Maintenance" fills the Terms of use exactly' },
  { length: 48, name: 'Bright Smile Dental Care and Cosmetic Clinic Ltd', why: '"Clinic" fills the Terms of use and the Cookie policy' },
  { length: 47, name: 'St Marys Church of England Primary School Trust', why: '"School" fits on every page' },
];

/** A word that only joins two others, or one that ends in a comma. A title cut between words is not left ending in one: "Northside Home Services and" is not a name. */
const JOINER = /^(and|or|nor|for|of|the|at|in|on|to|by|from|with|en|et|de|du|des|la|le|les|del|della|di|van|von|der|den|und|&|\+|[-–—/|])$|[,;:]$/i;

/** The words of a business name, as a cut title keeps them one by one. */
const wordsOf = (businessName: string): string[] => businessName.split(/\s+/).filter(Boolean);

/**
 * The words that fit and are not in a cut title, or undefined when there are none. What a cut title keeps has to be
 * the longest run of whole words of the business's name that fits in `room` characters, counted as the client typed
 * them, with a joining word left off its end. `kept` is a run of those words from the start.
 */
function wordsLeftOut(words: string[], kept: string[], room: number): string[] | undefined {
  const fit: string[] = [];
  for (const word of words) {
    // The words so far, with a space between each two, a space, and this word.
    if (fit.join(' ').length + 1 + word.length > room) break;
    fit.push(word);
  }
  const leftOut = fit.slice(kept.length);
  return leftOut.every((word) => JOINER.test(word)) ? undefined : leftOut;
}

/**
 * The title of a legal page as the rule of N.2 says it, written here for comparison: the whole while it fits in 60
 * characters, otherwise the words that fit, with a joining word left off the end. A fault counts a space once too
 * often, as the review of the first pull request found the plan doing.
 */
function cutTitle(pageTitle: string, businessName: string, aSpaceTooMany: boolean): string {
  const whole = `${pageTitle} | ${businessName}`;
  if (whole.length <= TITLE_MAX) return whole;
  const words: string[] = [];
  for (const word of wordsOf(businessName)) {
    if (words.join(' ').length + (aSpaceTooMany ? words.length : 1) + word.length > TITLE_MAX - pageTitle.length - 3) break;
    words.push(word);
  }
  while (words.length && JOINER.test(words.at(-1)!)) words.pop();
  return words.length ? `${pageTitle} | ${words.join(' ')}` : pageTitle;
}

/** The titles of a site for one business name: the home page's, then each legal page's, each with the page it is on. */
function titlesOf(pages: string, index: string, generator: string, businessName: string): [page: string, title: unknown][] {
  const legal = legalPagesOf(index);
  const specs = legalSpecs(pages, index, { businessName });
  return [['home', homeOf(generator, { businessName }, undefined).page.title], ...legal.map((page, at): [string, unknown] => [page.slug, specs[at]?.title])];
}

/** The message of a legal page's title that is over 60 characters, as the reading writes it. */
const tooLong = (length: number, slug: string, title: string): string =>
  `With a business name of ${length} characters, the ${slug} page's title is ${title.length} characters, over ${TITLE_MAX}: "${title}".`;

/** The message of titles that are not all different, as the reading writes it. */
const notDifferent = (length: number, distinct: number, of: number): string => `With a business name of ${length} characters, ${distinct} of the ${of} titles of the site are different.`;

/** The message of a legal page's title that is not its own name and then whole words of the business's name, as the reading writes it. */
const notWholeWords = (length: number, slug: string, title: string): string =>
  `With a business name of ${length} characters, the ${slug} page's title is "${title}": what follows the page's name is not a run of whole words of the business's name, or ends in a word that only joins.`;

/** The message of a cut title that leaves out words that fit, as the reading writes it. */
const wordsMissed = (length: number, slug: string, title: string, leftOut: string[]): string =>
  `With a business name of ${length} characters, the ${slug} page's title is "${title}": ${show(leftOut.join(' '))} ${leftOut.length === 1 ? 'fits' : 'fit'} after the words it keeps, and ${leftOut.length === 1 ? 'is' : 'are'} left out.`;

/**
 * What is wrong with the titles of a site's five pages for each business name of `cases`, as a report says it.
 * Nothing wrong gives an empty list: every title is at most 60 characters, the five differ, and a legal page's title
 * is its own name and then whole words of the business's name, every one that fits and none that does not.
 */
function titleProblems(pages: string, index: string, generator: string, cases: { length: number; name: string }[] = NAMES): string[] {
  const wrong: string[] = [];
  const legal = legalPagesOf(index);
  for (const { length, name } of cases) {
    const titled = titlesOf(pages, index, generator, name);
    for (const [page, title] of titled) {
      if (typeof title !== 'string') wrong.push(`With a business name of ${length} characters, the ${page} page's title is ${show(title)}, and not a line of text.`);
      else if (title.length > TITLE_MAX) wrong.push(tooLong(length, page, title));
    }
    const texts = titled.map(([, title]) => String(title));
    const distinct = new Set(texts).size;
    if (distinct !== texts.length) wrong.push(notDifferent(length, distinct, texts.length));
    const words = wordsOf(name);
    legal.forEach((page, at) => {
      const title = texts[at + 1] ?? '';
      if (title.length > TITLE_MAX) return;
      // The page's name alone, or its name, a bar, and what follows.
      const after = title.startsWith(`${page.title} | `) ? title.slice(page.title.length + 3) : title === page.title ? '' : undefined;
      const kept = after === '' ? [] : after?.split(' ');
      if (!kept || !kept.every((word, at) => word === words[at]) || (kept.length > 0 && JOINER.test(kept.at(-1)!))) {
        wrong.push(notWholeWords(length, page.slug, title));
        return;
      }
      const leftOut = wordsLeftOut(words, kept, TITLE_MAX - page.title.length - 3);
      if (leftOut) wrong.push(wordsMissed(length, page.slug, title, leftOut));
    });
  }
  return wrong;
}

// ---------- K.1, the faults and the number of tests ----------

const K1_ROWS = /^\| Code \| Kind \| What it looks for \| The kit's check sees it too \|/;

/** The rows of K.1's table of a plan, each as its cells: code, kind, what it looks for, and whether the kit's check sees it. */
const k1Of = (plan: Plan): string[][] => table(section(plan, /^### K\.1 /), K1_ROWS);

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
function checksTest(plan: Plan): string {
  const found = blocks(section(plan, /^### Task 1\.12: /)).find((one) => one.lang === 'ts' && one.body.includes('const faults: Fault[] = ['));
  if (!found) throw new Error('plan.md gives no tests/generated/checks.test.ts under Task 1.12: no ts block there holds "const faults: Fault[] = [".');
  return found.body.join('\n');
}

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

// ---------- The faults, run on a site as the plan writes it ----------

/** A file of a site in memory, as `ProjectFile` is. */
interface SiteFile {
  path: string;
  data: string | Uint8Array;
}

/** The home page's description in the fixture of Task 1.15: a sentence of a known length. */
const SENTENCE = 'A sentence of a known length between seventy and one hundred and sixty characters.';

/**
 * A site as the plan writes it, in the smallest form the four rules read. What each page is given comes from the
 * plan's own code: the home page's spec from the lines of G.2, and each legal page's from `legalPages`, which is handed
 * the home page's picture. Each is laid out as the head of F.4 orders it: a title, a description where there is one,
 * `og:title`, `og:description`, `og:url`, and the picture's five tags when the page was given one. The body has one
 * `h1` and an `h2` under it. It stands in for what `generateProject` makes, which is not on `main`.
 */
function standInSite(pages: string, index: string, generator: string, drawn: boolean): SiteFile[] {
  const home = homeOf(generator, SITE, drawn ? BYTES : undefined);
  const listed = legalPagesOf(index);
  const specs = legalSpecs(pages, index, SITE, drawn ? { drawn: BYTES, og: home.page.og } : undefined);
  const document = (spec: PageSpec, description: string, heading: string, url: string): string => {
    const picture = typeof spec.og === 'object' && spec.og !== null ? (spec.og as { url: string }).url : undefined;
    return [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8" />',
      `  <title>${spec.title}</title>`,
      ...(description ? [`  <meta name="description" content="${description}" />`] : []),
      `  <link rel="canonical" href="${url}" />`,
      '  <meta property="og:type" content="website" />',
      `  <meta property="og:site_name" content="${SITE.businessName}" />`,
      `  <meta property="og:title" content="${spec.title}" />`,
      ...(description ? [`  <meta property="og:description" content="${description}" />`] : []),
      `  <meta property="og:url" content="${url}" />`,
      ...(picture
        ? [
            `  <meta property="og:image" content="${picture}" />`,
            '  <meta property="og:image:width" content="1200" />',
            '  <meta property="og:image:height" content="630" />',
            `  <meta property="og:image:alt" content="${SITE.businessName}" />`,
            '  <meta name="twitter:card" content="summary_large_image" />',
          ]
        : []),
      '</head>',
      '<body>',
      '  <main id="main">',
      `    <h1>${heading}</h1>`,
      '    <h2>First</h2>',
      '    <p>Some words.</p>',
      '  </main>',
      '</body>',
      '</html>',
    ].join('\n');
  };
  const files: SiteFile[] = [
    { path: 'public/index.html', data: document(home.page, SENTENCE, SITE.businessName, 'https://northside.example/') },
    ...listed.map((page, at) => ({
      path: `public/${page.slug}/index.html`,
      data: document(specs[at]!, page.description, page.title, `https://northside.example/${page.slug}/`),
    })),
  ];
  if (drawn) files.push({ path: 'public/og.jpg', data: BYTES });
  return files;
}

/**
 * The four rules as the rows of K.1 say them, on a site in memory: each page a rule refuses, with the rule's code.
 * It stands in for `checkStructure`, which is not on `main`.
 */
function standInCheck(files: SiteFile[]): { path: string; code: string }[] {
  const text = (file: SiteFile): string => (typeof file.data === 'string' ? file.data : new TextDecoder().decode(file.data));
  const refused: { path: string; code: string }[] = [];
  const titled = new Set<string>();
  const described = new Set<string>();
  const shipsPicture = files.some((file) => file.path === 'public/og.jpg');
  const pages = files.filter((file) => file.path === 'public/index.html' || /^public\/[^/]+\/index\.html$/.test(file.path));
  for (const page of pages) {
    const html = text(page);
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
    if (titled.has(title)) refused.push({ path: page.path, code: 'TITLE_USED' });
    titled.add(title);
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    if (described.has(description)) refused.push({ path: page.path, code: 'DESCRIPTION_USED' });
    described.add(description);
    let level = 1;
    for (const [, heading] of html.matchAll(/<(h[1-6])\b[^>]*>/g)) {
      const next = Number(heading!.charAt(1));
      if (next > level + 1) refused.push({ path: page.path, code: 'HEADING_SKIPPED' });
      level = next;
    }
    const has = (tag: string): boolean => html.includes(`<meta property="${tag}"`) || html.includes(`<meta name="${tag}"`);
    const picture = ['og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card'].every(has);
    if (!has('og:title') || !has('og:url') || (description && !has('og:description')) || (shipsPicture && !picture)) {
      refused.push({ path: page.path, code: 'SHARE_TAGS' });
    }
  }
  return refused;
}

/** A fault as this test can run it: what it is called, the rule it reports, and what it plants. */
interface FaultToRun {
  name: string;
  code: string;
  plant: (files: SiteFile[]) => void;
}

/**
 * The faults of the four rules as the plan writes them, with the `edit` and `add` of Task 1.12 to plant them with.
 * They are run as the code they are, so a fault that cannot apply to a site as the plan writes it says so.
 */
function faultsRun(early: string, late: string[]): FaultToRun[] {
  const lines = early.split('\n');
  const at = lines.findIndex((line) => line.startsWith('const edit = ('));
  const end = lines.findIndex((line, i) => i > at && line === '};');
  const add = lines.find((line) => line.startsWith('const add = '));
  if (at === -1 || end === -1 || !add) throw new Error('Task 1.12 no longer defines edit and add as this check reads them.');
  const mine = [...lines, ...late.join('\n').split('\n')].filter((line) => /\{ name: '[^']+', code: '(HEADING_SKIPPED|TITLE_USED|DESCRIPTION_USED|SHARE_TAGS)'/.test(line));
  const source = ["import { LEGAL_PAGES } from './index';", ...lines.slice(at, end + 1), add, 'export const faults = [', ...mine, '];'].join('\n');
  const { faults } = runModule(source, 'tests/generated/checks.test.ts', { './index': { LEGAL_PAGES: legalPagesOf(indexSource()) } });
  return faults as FaultToRun[];
}

/** What is wrong with the faults of the four rules, each planted into a site as the plan writes it, as a report says it. Nothing wrong gives an empty list. */
function plantedProblems(faults: FaultToRun[], site: () => SiteFile[]): string[] {
  const wrong: string[] = [];
  const untouched = standInCheck(site()).map((one) => one.code);
  if (untouched.length) wrong.push(`A site as the plan writes it is already refused by the four rules: ${show(untouched)}.`);
  for (const fault of faults) {
    const files = site().map((file) => ({ ...file, data: typeof file.data === 'string' ? file.data : file.data.slice() }));
    try {
      fault.plant(files);
    } catch (error) {
      wrong.push(`The fault "${fault.name}" does not apply: ${String(error)}`);
      continue;
    }
    const refused = standInCheck(files).map((one) => one.code);
    if (!refused.includes(fault.code)) wrong.push(`The fault "${fault.name}" plants what the four rules do not refuse under ${fault.code}: they refuse ${show(refused)}.`);
  }
  return wrong;
}

// ---------- The plan's own test of Task 1.15 ----------

const LEGAL_TEST = /^`tests\/generated\/legal\.test\.ts`:/;
const FOUR_PAGES = /^it\('has the four pages/;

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

/** The lines of the test "has the four pages" of Task 1.15, as the plan gives it, or undefined when there is none. */
function fourPages(plan: Plan): { name: string; lines: string[] } | undefined {
  return testsOf(block(plan, /^### Task 1\.15: /, LEGAL_TEST)).find((one) => FOUR_PAGES.test(one.name));
}

/** What is wrong with what the test "has the four pages" of Task 1.15 reads, as a report says it. Nothing wrong gives an empty list. */
function testProblems(plan: Plan): string[] {
  const wrong: string[] = [];
  const file = block(plan, /^### Task 1\.15: /, LEGAL_TEST);
  const tests = testsOf(file);
  const test = tests.find((one) => FOUR_PAGES.test(one.name));
  if (!test) {
    wrong.push(`tests/generated/legal.test.ts has no test that begins "has the four pages": its ${tests.length} tests are ${tests.map((one) => one.name).join(', ')}.`);
    return wrong;
  }
  const name = `The test "has the four pages"`;
  const body = test.lines.join('\n');
  // A business name of 60 characters, as a line of the file gives it.
  const longest = [...file.body.join('\n').matchAll(/^const (\w+) = '([^'\n]+)';$/gm)].filter(([, , value]) => value!.length === NAME_MAX).map(([, named]) => named!);
  if (!longest.length) wrong.push(`tests/generated/legal.test.ts holds no business name of ${NAME_MAX} characters, so the longest a title has to hold is never tried.`);
  else if (!longest.some((named) => new RegExp(`\\b${named}\\b`).test(body))) {
    wrong.push(`${name} does not run with the business name of ${NAME_MAX} characters that the file holds: ${longest.join(', ')}.`);
  }
  const needs: [what: string, need: RegExp][] = [
    ["that every page's title is at most 60 characters", /toBeLessThanOrEqual\(60\)/],
    ['that the five titles of the site differ', /new Set\([^)\n]*\)\.size\)\.toBe\(5\)/],
    // Not ".not.toContain(tag)", which is the next reading.
    ['the tags on a legal page, one by one', /(?<!not\.)toContain\(tag\)/],
    ['that a download with no picture names none of them', /\.not\.toContain\(tag\)/],
  ];
  for (const [what, need] of needs) if (!need.test(body)) wrong.push(`${name} does not read ${what}: ${test.name}`);
  for (const tag of TAGS) if (!holdsTag(body, tag)) wrong.push(`${name} does not hold the tag ${tag}.`);
  return wrong;
}

/** The line of a plan as JavaScript gives it: a value, with the names the file of the test holds in `constants`. */
const valueOf = (text: string, constants: Record<string, string> = {}): unknown =>
  new Function(...Object.keys(constants), `return (${text});`)(...Object.values(constants));

/**
 * What is wrong with the names the test "has the four pages" of Task 1.15 tries, read against `legalTitle` as the
 * plan writes it, as a report says it. Nothing wrong gives an empty list: the title the test expects is the one the
 * generator writes, and one cut at least tells a space counted once from a space counted twice, so that the test
 * cannot pass with a line that counts a space twice.
 */
function triedProblems(plan: Plan, pages: string, index: string): string[] {
  const wrong: string[] = [];
  const test = fourPages(plan);
  if (!test) return wrong;
  // The names the file holds in a line of its own, such as LONGEST_NAME.
  const constants: Record<string, string> = {};
  for (const line of block(plan, /^### Task 1\.15: /, LEGAL_TEST).body) {
    const found = /^const (\w+) = '([^'\n]+)';$/.exec(line);
    if (found) constants[found[1]!] = found[2]!;
  }
  const { LEGAL_PAGES, legalTitle } = legalModule(pages, index);
  let tried = 0;
  let telling = 0;
  for (const line of test.lines) {
    const found = /^ +\{ businessName: (.+), after: (\{.*\}) \},$/.exec(line);
    if (!found) continue;
    const businessName = valueOf(found[1]!, constants) as string;
    const after = valueOf(found[2]!.replace(/ as Record<string, string>$/, '')) as Record<string, string>;
    tried += 1;
    for (const page of LEGAL_PAGES) {
      // What the test looks for in the page: the page's name, a bar, and what the entry says stands after it.
      const expected = `${page.title} | ${after[page.slug] ?? businessName}`;
      const written = legalTitle(page.title, businessName);
      if (expected !== written) {
        wrong.push(`The test "has the four pages" expects the title of the ${page.slug} page for the business name ${show(businessName)} to be ${show(expected)}, and the generator writes ${show(written)}.`);
      }
      if (written !== cutTitle(page.title, businessName, true)) telling += 1;
    }
  }
  if (tried === 0) wrong.push('The test "has the four pages" tries no business name: its list of names is not one this check reads.');
  else if (telling === 0) wrong.push('No name the test "has the four pages" tries has a cut that tells a space counted once from a space counted twice.');
  return wrong;
}

// ---------- The test of the head of Task 1.11, which Task 1.15 gives the legal pages ----------

/** One page as the test of the head of Task 1.11 lists it: where it is, and the typed values its head holds. */
interface Head {
  path: string;
  title: string;
  description: string;
  alt?: string;
}

/** The lines of Task 1.15 that add the legal pages to the test of the head of Task 1.11, the one #94 gave it. */
const headLines = (plan: Plan): string[] =>
  section(plan, /^### Task 1\.15: /).lines.filter((line) => line.includes('LEGAL_PAGES.map(') && line.includes('index.html'));

/** What is wrong with what N.2 and N.1 export for that test, as a report says it. Nothing wrong gives an empty list. */
function exportProblems(pages: string, index: string): string[] {
  const wrong: string[] = [];
  const written = runModule(pages, PAGES_FILE, standInsFor([], []));
  const fromIndex = runModule(index, INDEX_FILE, { './pages': written }).legalTitle;
  if (typeof written.legalTitle !== 'function') {
    wrong.push('N.2 does not export legalTitle, so the test of the head of Task 1.11 cannot know the title of a legal page as the generator writes it.');
  }
  if (fromIndex !== written.legalTitle) wrong.push("The index of the legal pages (N.1) does not re-export legalTitle from './pages'.");
  return wrong;
}

/**
 * What is wrong with the pages Task 1.15 gives the test of the head of Task 1.11, as a report says it. The line is run
 * with the plan's own `LEGAL_PAGES` and `legalTitle`, and what it lists is read against what `legalPages` gives
 * `renderDocument` for a download with a picture. Nothing wrong gives an empty list.
 */
function headProblems(pages: string, index: string, plan: Plan, names: string[]): string[] {
  const wrong: string[] = [];
  const lines = headLines(plan);
  if (lines.length !== 1) return [`Task 1.15 has ${lines.length} lines that add the legal pages to the test of the head of Task 1.11, and it has one.`];
  for (const businessName of names) {
    const { LEGAL_PAGES, legalTitle } = legalModule(pages, index);
    const given: Head[] = [];
    try {
      new Function('LEGAL_PAGES', 'legalTitle', 'site', 'pages', transpile(lines[0]!))(LEGAL_PAGES, legalTitle, { businessName }, given);
    } catch (error) {
      wrong.push(`With the business name ${show(businessName)}, the line of Task 1.15 does not run: ${String(error)}`);
      continue;
    }
    const specs = legalSpecs(pages, index, { businessName }, { drawn: BYTES, og: pictureOf(businessName) });
    LEGAL_PAGES.forEach((page, at) => {
      const head = given.find((one) => one.path === `public/${page.slug}/index.html`);
      if (!head) {
        wrong.push(`With the business name ${show(businessName)}, the test of the head is not given the ${page.slug} page.`);
        return;
      }
      const spec = specs[at]!;
      const alt = typeof spec.og === 'object' && spec.og !== null ? (spec.og as { alt?: string }).alt : undefined;
      if (head.title !== spec.title) {
        wrong.push(`With the business name ${show(businessName)}, the test of the head expects the title of the ${page.slug} page to be ${show(head.title)}, and the generator writes ${show(spec.title)}.`);
      }
      if (head.alt !== alt) {
        wrong.push(`With the business name ${show(businessName)}, the test of the head expects the alt of the picture of the ${page.slug} page to be ${show(head.alt)}, and the generator writes ${show(alt)}.`);
      }
      if (head.description !== page.description) {
        wrong.push(`With the business name ${show(businessName)}, the test of the head expects the description of the ${page.slug} page to be ${show(head.description)}, and the generator writes ${show(page.description)}.`);
      }
    });
  }
  return wrong;
}

// ---------- The readings, on the plan as it is ----------

describe('the four rules of the search check that a client site had no row for, in Appendix K.1', () => {
  it('K.1 has a row for each, and each is an error', () => {
    expect(k1Problems(k1Of(PLAN))).toEqual([]);
  });

  it('the list of faults has one for each, where the rule can first be planted', () => {
    expect(faultProblems(checksTest(PLAN), addedFaults(PLAN))).toEqual([]);
  });

  it('Task 1.12 says the number of tests its checks.test.ts gives', () => {
    expect(countProblems(PLAN)).toEqual([]);
  });
});

describe('the faults of the four rules, run on a site as the plan writes it', () => {
  const faults = faultsRun(checksTest(PLAN), addedFaults(PLAN));

  it('there is one for each rule', () => {
    expect(faults.map((fault) => fault.code).sort()).toEqual(Object.keys(HOME_OF_THE_FAULT).sort());
  });

  // The faults are planted into the site the fixture makes, and the fixture draws no picture.
  it('each plants what its rule refuses, and the site untouched is refused by none', () => {
    expect(plantedProblems(faults, () => standInSite(pagesSource(), indexSource(), generatorSource(), false))).toEqual([]);
  });

  it('a site with a picture drawn is refused by none of the four rules either', () => {
    expect(standInCheck(standInSite(pagesSource(), indexSource(), generatorSource(), true))).toEqual([]);
  });
});

describe('the faults of the four rules, run on a scratch copy with a fault put in', () => {
  const site = (): SiteFile[] => standInSite(pagesSource(), indexSource(), generatorSource(), false);

  it('report the plan as issue #95 found it, seen by the four rules: a site with a picture whose legal pages name none', () => {
    const without = (pages: string): string => pages.split('\n').filter((line) => !/^ {6}og\b/.test(line)).join('\n');
    expect(standInCheck(standInSite(without(pagesSource()), indexSource(), generatorSource(), true))).toEqual(
      legal.map((page) => ({ path: `public/${page.slug}/index.html`, code: 'SHARE_TAGS' })),
    );
  });
  it('report a fault that does not apply to a site as the plan writes it', () => {
    const named: Edit[] = [{ from: /code: 'TITLE_USED'/, to: (line: string) => line.replace("'<title>Terms of use | Northside Home Services</title>'", "'<title>Terms | Northside Home Services</title>'") }];
    const plan = edited(PLAN, named);
    expect(plantedProblems(faultsRun(checksTest(plan), addedFaults(plan)), site)).toEqual([
      'The fault "a title that another page uses" does not apply: Error: The fault does not apply to public/terms/index.html: <title>Terms | Northside Home Services</title>',
    ]);
  });

  it('report a fault that plants nothing its rule refuses', () => {
    const named: Edit[] = [{ from: /code: 'HEADING_SKIPPED'/, to: (line: string) => line.replace('</h1><h4>A level is skipped</h4>', '</h1><h2>No level is skipped</h2>') }];
    const plan = edited(PLAN, named);
    expect(plantedProblems(faultsRun(checksTest(plan), addedFaults(plan)), site)).toEqual([
      'The fault "a heading level skipped" plants what the four rules do not refuse under HEADING_SKIPPED: they refuse [].',
    ]);
  });
});

describe('the title of a legal page, on the lines of N.2 and G.2', () => {
  it('the module of N.2 passes the lint, under the settings of the repository', async () => {
    expect(await lintProblems(pagesSource(), PAGES_FILE)).toEqual([]);
  });

  for (const named of NAMES) {
    it(`is at most ${TITLE_MAX} characters, cut between words, and one of five that differ, for a business name of ${named.length} characters: ${named.why}`, () => {
      expect(titleProblems(pagesSource(), indexSource(), generatorSource(), [named])).toEqual([]);
    });
  }

  it('the names it tries are as long as they say, and no longer than a business name may be', () => {
    for (const { length, name } of NAMES) expect([name.length, name.length <= NAME_MAX], name).toEqual([length, true]);
  });

  it("Task 1.15's test expects the titles the generator writes, and one of its names has a cut that counts a space once", () => {
    expect(triedProblems(PLAN, pagesSource(), indexSource())).toEqual([]);
  });

  it(`is at most ${TITLE_MAX} characters, cut between words, and one of five that differ, for the special wording of B.5`, () => {
    const name = specialName();
    // The name of that wording is as long as a name may be, and holds what ends a tag and an attribute.
    expect(name.length).toBe(NAME_MAX);
    for (const character of ['\n', '"', '<b>', '</script>']) expect(name, character).toContain(character);
    expect(titleProblems(pagesSource(), indexSource(), generatorSource(), [{ length: name.length, name }])).toEqual([]);
  });
});

describe("the test of the head of Task 1.11, which Task 1.15 gives the legal pages", () => {
  // Since #94 that test reads the head of every page. Since this issue a legal page has the picture and a title that
  // is cut, so what Task 1.15 lists for it has to be what the generator writes.
  const names = (): string[] => [SITE.businessName, specialName()];

  it('legalTitle is exported by N.2, and again by the index of the legal pages', () => {
    expect(exportProblems(pagesSource(), indexSource())).toEqual([]);
  });

  it('every legal page is listed with the title and the alt of the picture that the generator gives it', () => {
    expect(headProblems(pagesSource(), indexSource(), PLAN, names())).toEqual([]);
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

const legal = legalPagesOf(indexSource());

// The title.

/** The title of a legal page as issue #95 found it: the page's name, a bar, and the whole business name, however long. */
const TITLE_AS_FOUND = [{ from: /^ {6}title: /, to: '      title: `${page.title} | ${site.businessName}`,' }];

/** Faults of the title of a legal page. The first two change the line of `legalPages` that gives the title; the third takes the line out of `legalTitle` that drops a joining word. */
const TITLE_FAULT = {
  theNameOnEveryPage: [{ from: /^ {6}title: /, to: '      title: site.businessName,' }],
  cutInsideAWord: [{ from: /^ {6}title: /, to: '      title: `${page.title} | ${site.businessName}`.slice(0, 60),' }],
  aJoinerLeftAtTheEnd: [{ from: /^ {2}while \(words\.length && JOINER/, to: '' }],
} satisfies Record<string, Edit[]>;

/** The line of `legalTitle` as the review of the first pull request found it: `join` already counts the spaces between the words kept, and the line counts them again. */
const SPACES_TWICE: Edit[] = [
  {
    from: /^ {4}if \(words\.join\(' '\)\.length \+ 1 \+ word\.length > room\) break;$/,
    to: "    if (words.join(' ').length + words.length + word.length > room) break;",
  },
];

/** For each name, the pages where that line leaves out words that fit: the page, the words, and the title that line writes. */
const LEFT_OUT_BY_THE_REVIEW: Record<string, [slug: string, leftOut: string, title: string][]> = {
  'Green Acre Landscaping and Garden Maintenance Co': [
    ['terms', 'Maintenance', 'Terms of use | Green Acre Landscaping and Garden'],
    ['accessibility', 'and Garden', 'Accessibility statement | Green Acre Landscaping'],
  ],
  'Bright Smile Dental Care and Cosmetic Clinic Ltd': [
    ['terms', 'Clinic', 'Terms of use | Bright Smile Dental Care and Cosmetic'],
    ['cookies', 'Clinic', 'Cookie policy | Bright Smile Dental Care and Cosmetic'],
  ],
  'St Marys Church of England Primary School Trust': [
    ['privacy', 'School', 'Privacy policy | St Marys Church of England Primary'],
    ['terms', 'School', 'Terms of use | St Marys Church of England Primary'],
    ['cookies', 'School', 'Cookie policy | St Marys Church of England Primary'],
    ['accessibility', 'Primary', 'Accessibility statement | St Marys Church of England'],
  ],
};

/** What stands before the business's name in each legal page's title, as issue #95 measured it from the plan's own list. */
const BEFORE = { privacy: 17, terms: 15, cookies: 16, accessibility: 26 };

/** Each name with every page whose title does not hold it whole. */
const notHeldWhole: { length: number; name: string; page: LegalPage }[] = NAMES.flatMap(({ length, name }) =>
  legal.filter((page) => BEFORE[page.slug as keyof typeof BEFORE]! + name.length > TITLE_MAX).map((page) => ({ length, name, page })),
);

/**
 * For each name that is cut, the pages whose title the cut leaves ending in a joining word when that word is kept.
 * "Accessibility statement" has room for 34 characters of the name, "Terms of use" for 45, "Cookie policy" for 44
 * and "Privacy policy" for 43.
 */
const LEFT_ENDING_IN_A_JOINER: Record<string, [slug: string, last: string][]> = {
  'Northside Home Services and Repairs': [['accessibility', 'and']],
  'Northside Home Services and Repairs for You': [['accessibility', 'and']],
  'Northside Home Services and Repairs for Home': [['privacy', 'for'], ['accessibility', 'and']],
  'Northside Home Services and Repairs for Homes': [['privacy', 'for'], ['cookies', 'for'], ['accessibility', 'and']],
  'Northside Home Services and Repairs for Houses': [['privacy', 'for'], ['terms', 'for'], ['cookies', 'for'], ['accessibility', 'and']],
  'Northside Home Services and Repairs for Houses and Flats Ltd': [['privacy', 'for'], ['terms', 'for'], ['cookies', 'for'], ['accessibility', 'and']],
  'Harrington, Watkins, Templeton & Barnes': [['accessibility', '&']],
  'Fitzgerald, Worthington, Pennington and Co': [['accessibility', 'Worthington,']],
  'Bright Smile Dental Care and Cosmetic Clinic Ltd': [['accessibility', 'and']],
};

describe('the title of a legal page, on a scratch copy with a fault put in', () => {
  it("report the title as issue #95 found it: over 60 on 31 pages' worth of names, and on the longest name on all four", () => {
    expect(Object.fromEntries(legal.map((page) => [page.slug, `${page.title} | `.length]))).toEqual(BEFORE);
    expect(notHeldWhole.filter((one) => one.length === NAME_MAX).map((one) => one.page.slug)).toEqual(['privacy', 'terms', 'cookies', 'accessibility']);
    expect(notHeldWhole).toHaveLength(31);
    expect(titleProblems(reEdited(pagesSource(), TITLE_AS_FOUND), indexSource(), generatorSource())).toEqual(
      notHeldWhole.map(({ length, name, page }) => tooLong(length, page.slug, `${page.title} | ${name}`)),
    );
  });

  it('report the business name as the title of every page, where no title is over 60: five titles that are one', () => {
    expect(titleProblems(reEdited(pagesSource(), TITLE_FAULT.theNameOnEveryPage), indexSource(), generatorSource())).toEqual(
      NAMES.flatMap(({ length, name }) => [notDifferent(length, 1, 5), ...legal.map((page) => notWholeWords(length, page.slug, name))]),
    );
  });

  it('report a title cut inside a word, where none is over 60', () => {
    // On three pages the cut at the 60th character lands between two words, and on those it is what the rule gives.
    const cutInside = notHeldWhole.filter(({ name, page }) => `${page.title} | ${name}`.slice(0, TITLE_MAX) !== cutTitle(page.title, name, false));
    expect(cutInside).toHaveLength(28);
    expect(titleProblems(reEdited(pagesSource(), TITLE_FAULT.cutInsideAWord), indexSource(), generatorSource())).toEqual(
      cutInside.map(({ length, name, page }) => notWholeWords(length, page.slug, `${page.title} | ${name}`.slice(0, TITLE_MAX))),
    );
  });

  it('report a title left ending in a word that only joins, such as "and" or "for"', () => {
    const title = (slug: string, name: string, last: string): string => `${legal.find((page) => page.slug === slug)!.title} | ${name.slice(0, name.indexOf(last) + last.length)}`;
    expect(titleProblems(reEdited(pagesSource(), TITLE_FAULT.aJoinerLeftAtTheEnd), indexSource(), generatorSource())).toEqual(
      NAMES.flatMap(({ length, name }) => (LEFT_ENDING_IN_A_JOINER[name] ?? []).map(([slug, last]) => notWholeWords(length, slug, title(slug, name, last)))),
    );
  });

  it('report a cut title that leaves out words that fit: the line of legalTitle as the review found it', () => {
    const found = titleProblems(reEdited(pagesSource(), SPACES_TWICE), indexSource(), generatorSource());
    expect(found).toEqual(
      NAMES.flatMap(({ length, name }) => (LEFT_OUT_BY_THE_REVIEW[name] ?? []).map(([slug, leftOut, title]) => wordsMissed(length, slug, title, leftOut.split(' ')))),
    );
    // The three names of the review, on eight pages. The eleven names the list had before show nothing: that is why nothing saw it.
    expect(found).toHaveLength(8);
  });

  it("report a test that expects another title than the generator writes, on one of the names it tries", () => {
    const asTwice: Edit[] = [
      { from: '{ businessName: EXACT_NAME, after:', to: (line: string) => line.replace("terms: 'Green Acre Landscaping and Garden Maintenance'", "terms: 'Green Acre Landscaping and Garden'") },
    ];
    expect(triedProblems(edited(PLAN, asTwice), pagesSource(), indexSource())).toEqual([
      'The test "has the four pages" expects the title of the terms page for the business name "Green Acre Landscaping and Garden Maintenance Co" to be "Terms of use | Green Acre Landscaping and Garden", and the generator writes "Terms of use | Green Acre Landscaping and Garden Maintenance".',
    ]);
  });

  it("report a test whose names all cut the same with a space counted once and with it counted twice", () => {
    const withoutTheExactName: Edit[] = [{ from: '{ businessName: EXACT_NAME, after:', to: '' }];
    expect(triedProblems(edited(PLAN, withoutTheExactName), pagesSource(), indexSource())).toEqual([
      'No name the test "has the four pages" tries has a cut that tells a space counted once from a space counted twice.',
    ]);
  });

  it('report a module of N.2 with a name nothing uses', async () => {
    const found = await lintProblems(`const unused = 1;\n${pagesSource()}`, PAGES_FILE);
    expect(found).toHaveLength(1);
    // The message goes on to say what an unused name may match under the settings of the repository. Nothing else is reported.
    expect(found[0]).toMatch(/^\d+:\d+ @typescript-eslint\/no-unused-vars: 'unused' is assigned a value but never used\./);
  });
});

// K.1.

/** Faults of the rows K.1 has for the four rules. */
const ROW_FAULT = {
  noRow: [{ from: /^\| `TITLE_USED` \|/, to: '' }],
  twice: [{ from: /^\| `TITLE_USED` \|/, to: (line: string) => `${line}\n${line}` }],
  aMustFix: [{ from: /^\| `SHARE_TAGS` \| error \|/, to: (line: string) => line.replace('| error |', '| mustFix |') }],
  seenByTheKit: [{ from: /^\| `HEADING_SKIPPED` \|/, to: (line: string) => line.replace(/\| no \|$/, '| yes |') }],
  aTagLeftOut: [{ from: /^\| `SHARE_TAGS` \|/, to: (line: string) => line.replace('`og:image:height`, `og:image:alt` or', '`og:image:height` or') }],
} satisfies Record<string, Edit[]>;

describe('K.1, on a scratch copy with a fault put in', () => {
  const row: [fault: Edit[], reported: string][] = [
    [ROW_FAULT.noRow, 'K.1 has no row for TITLE_USED, so the structure check does not report it.'],
    [ROW_FAULT.twice, 'K.1 has 2 rows for TITLE_USED, and it has one.'],
    [ROW_FAULT.aMustFix, 'The row of SHARE_TAGS in K.1 makes it "mustFix", and it is an error: the generator wrote something wrong.'],
    [ROW_FAULT.seenByTheKit, `The row of HEADING_SKIPPED in K.1 says of the kit's check "yes", and the kit's check reads the home page only and looks for none of these.`],
    [ROW_FAULT.aTagLeftOut, 'The row of SHARE_TAGS in K.1 does not name og:image:alt.'],
  ];
  for (const [fault, reported] of row) {
    it(`report ${reported}`, () => {
      expect(k1Problems(k1Of(edited(PLAN, fault)))).toEqual([reported]);
    });
  }
});

// The faults and the number of tests.

/** A second fault for a rule, as a line of the list of Task 1.12. */
const TOO_EARLY = (line: string): string => `${line}\n  { name: 'a page with the title of another', code: 'TITLE_USED', plant: (f) => f },`;

/** Faults of the faults the plan plants for the four rules. */
const FAULT_FAULT = {
  none: [{ from: /code: 'TITLE_USED'/, to: '' }],
  two: [{ from: /code: 'HEADING_SKIPPED'/, to: TOO_EARLY }],
  tooEarly: [
    { from: /code: 'TITLE_USED'/, to: '' },
    { from: /code: 'HEADING_SKIPPED'/, to: TOO_EARLY },
  ],
  markedKit: [{ from: /code: 'DESCRIPTION_USED', plant/, to: (line: string) => line.replace(', plant', ', kit: true, plant') }],
  markedFix: [{ from: /code: 'SHARE_TAGS', plant/, to: (line: string) => line.replace(', plant', ', fix: true, plant') }],
} satisfies Record<string, Edit[]>;

describe('the faults of the four rules and the number of tests, on a scratch copy with a fault put in', () => {
  const fault: [named: Edit[], reported: string][] = [
    [FAULT_FAULT.none, 'No fault of checks.test.ts reports TITLE_USED, so nothing proves the check can.'],
    [FAULT_FAULT.two, '2 faults of checks.test.ts report TITLE_USED, and there is one.'],
    [FAULT_FAULT.tooEarly, 'The fault "a page with the title of another" reports TITLE_USED from the list of Task 1.12, and that rule needs what Task 1.15 first makes.'],
    [FAULT_FAULT.markedKit, 'The fault "a description that another page uses" reports DESCRIPTION_USED and is marked kit, and the kit\'s check does not see it.'],
    [FAULT_FAULT.markedFix, 'The fault "a site that ships a picture no page names" reports SHARE_TAGS and is marked fix, and it is an error.'],
  ];
  for (const [named, reported] of fault) {
    it(`report ${reported}`, () => {
      const plan = edited(PLAN, named);
      expect(faultProblems(checksTest(plan), addedFaults(plan))).toEqual([reported]);
    });
  }

  it('report a number of tests that is not the number the file gives', () => {
    const oneMore: Edit = { from: /^Expected: PASS, \d+ tests, or \d+ when Python is missing/, to: (line) => line.replace(/PASS, (\d+) tests/, (_whole, said: string) => `PASS, ${Number(said) + 1} tests`) };
    const [said, without] = promised(PLAN);
    expect(countProblems(edited(PLAN, [oneMore]))).toEqual([
      `Task 1.12 says its \`checks.test.ts\` gives ${said + 1} tests, or ${without} when Python is missing, and the file it gives has ${said} and ${without}.`,
    ]);
  });
});

// The plan's own test of Task 1.15.

/** Faults of the test "has the four pages". */
const TEST_FAULT = {
  aTagLeftOut: [{ from: '`<meta property="og:image:alt" content="${businessName}" />`,', to: '' }],
  thePictureNotRead: [{ from: 'for (const tag of tags) expect(html, `${businessName}: ${page.slug}`).toContain(tag);', to: '' }],
  aBarePageNotRead: [{ from: "for (const tag of tagsOf('Northside Home Services')) expect(html, page.slug).not.toContain(tag);", to: (line: string) => line.replace('.not.', '.') }],
  theLongestNameNotTried: [{ from: '{ businessName: LONGEST_NAME, after:', to: (line: string) => line.replace('LONGEST_NAME', "'Northside Home Services'") }],
  theLongestNameNotHeld: [{ from: /^const LONGEST_NAME = '/, to: (line: string) => line.replace(" Ltd';", " Ltd Group';") }],
  titlesNotMeasured: [{ from: 'for (const title of titles) expect(title.length, title).toBeLessThanOrEqual(60);', to: '' }],
  titlesNotCompared: [{ from: 'expect(new Set(titles).size).toBe(5);', to: '' }],
} satisfies Record<string, Edit[]>;

describe("the plan's own test of Task 1.15, on a scratch copy with a fault put in", () => {
  const test = fourPages(PLAN);
  if (!test) throw new Error('plan.md has no test "has the four pages" to put a fault into.');
  const name = `The test "has the four pages"`;
  const fault: [named: Edit[], reported: string][] = [
    [TEST_FAULT.aTagLeftOut, `${name} does not hold the tag ${TAGS[3]}.`],
    [TEST_FAULT.thePictureNotRead, `${name} does not read the tags on a legal page, one by one: ${test.name}`],
    [TEST_FAULT.aBarePageNotRead, `${name} does not read that a download with no picture names none of them: ${test.name}`],
    [TEST_FAULT.theLongestNameNotTried, `${name} does not run with the business name of ${NAME_MAX} characters that the file holds: LONGEST_NAME.`],
    [TEST_FAULT.theLongestNameNotHeld, `tests/generated/legal.test.ts holds no business name of ${NAME_MAX} characters, so the longest a title has to hold is never tried.`],
    [TEST_FAULT.titlesNotMeasured, `${name} does not read that every page's title is at most 60 characters: ${test.name}`],
    [TEST_FAULT.titlesNotCompared, `${name} does not read that the five titles of the site differ: ${test.name}`],
  ];
  for (const [named, reported] of fault) {
    it(`report ${reported}`, () => {
      expect(testProblems(edited(PLAN, named))).toEqual([reported]);
    });
  }
});

// The picture.

describe('the link-preview picture of a legal page, on a scratch copy with a fault put in', () => {
  it('report a generator that hands legalPages no picture', () => {
    const without = (generator: string): string => generator.split('\n').map((line) => (line.includes('legalPages(') ? line.replace(', og }', ' }') : line)).join('\n');
    expect(handoffProblems(without(generatorSource()))).toEqual([
      `With a picture drawn, legalPages is handed undefined as the picture, and the home page was given ${show(pictureOf(SITE.businessName))}.`,
    ]);
  });

  it('report legal pages that are given no picture', () => {
    const without = (pages: string): string => pages.split('\n').filter((line) => !/^ {6}og\b/.test(line)).join('\n');
    expect(legalPictureProblems(without(pagesSource()), indexSource())).toEqual(
      legal.map((page) => `With a picture drawn, the ${page.slug} page is given undefined as its link-preview picture, so its head names none.`),
    );
  });

  it('report legal pages that are given a picture when none was drawn', () => {
    // The picture is given unconditionally: the line of the call is the same as the one above with "undefined" in place of "home.og".
    const always = (pages: string): string =>
      pages.split('\n').map((line) => (/^ {6}og: home\.og,$/.test(line) ? line.replace('home.og', "{ url: 'https://northside.example/og.jpg', width: 1200, height: 630, alt: 'Northside Home Services' }") : line)).join('\n');
    expect(legalPictureProblems(always(pagesSource()), indexSource())).toEqual(
      legal.map((page) => `With no picture drawn, the ${page.slug} page is given ${show(pictureOf(SITE.businessName))} as its link-preview picture.`),
    );
  });
});

// The test of the head of Task 1.11.

describe('the test of the head of Task 1.11, on a scratch copy with a fault put in', () => {
  // The line of Task 1.15 as #94 wrote it, before a legal page had the picture (this issue) or a title that is cut.
  const AS_94_WROTE_IT: Edit = {
    from: 'pages.push(...LEGAL_PAGES.map(',
    to: '    pages.push(...LEGAL_PAGES.map((page) => ({ path: `public/${page.slug}/index.html`, title: `${page.title} | ${site.businessName}`, description: page.description })));',
  };

  it('report the title as issue #95 found it, on the special wording of B.5: over 60 on all four pages', () => {
    const name = specialName();
    expect(titleProblems(reEdited(pagesSource(), TITLE_AS_FOUND), indexSource(), generatorSource(), [{ length: name.length, name }])).toEqual(
      legal.map((page) => tooLong(name.length, page.slug, `${page.title} | ${name}`)),
    );
  });

  it('report N.2 that keeps legalTitle to itself', () => {
    const keptIn: Edit[] = [{ from: /^export function legalTitle\(/, to: (line: string) => line.replace('export function', 'function') }];
    expect(exportProblems(reEdited(pagesSource(), keptIn), indexSource())).toEqual([
      'N.2 does not export legalTitle, so the test of the head of Task 1.11 cannot know the title of a legal page as the generator writes it.',
    ]);
  });

  it("report N.1 that does not hand legalTitle on", () => {
    const plan = edited(PLAN, [{ from: /^export \{ legalPages, legalTitle \};$/, to: 'export { legalPages };' }]);
    expect(exportProblems(pagesSource(plan), indexSource(plan))).toEqual(["The index of the legal pages (N.1) does not re-export legalTitle from './pages'."]);
  });

  it('report the line of Task 1.15 as #94 wrote it: a legal page with no alt, and a title laid end to end', () => {
    const [ordinary, special] = [SITE.businessName, specialName()];
    const { legalTitle } = legalModule(pagesSource(), indexSource());
    expect(headProblems(pagesSource(), indexSource(), edited(PLAN, [AS_94_WROTE_IT]), [ordinary, special])).toEqual([
      ...legal.map(
        (page) =>
          `With the business name ${show(ordinary)}, the test of the head expects the alt of the picture of the ${page.slug} page to be undefined, and the generator writes ${show(ordinary)}.`,
      ),
      ...legal.flatMap((page) => [
        `With the business name ${show(special)}, the test of the head expects the title of the ${page.slug} page to be ${show(`${page.title} | ${special}`)}, and the generator writes ${show(legalTitle(page.title, special))}.`,
        `With the business name ${show(special)}, the test of the head expects the alt of the picture of the ${page.slug} page to be undefined, and the generator writes ${show(special)}.`,
      ]),
    ]);
  });
});
