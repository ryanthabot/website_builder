import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { block, blocks, edited, readPlan, section, testsOf, type Edit, type Plan } from './plan-read';

/**
 * Issue #82. Task 4.11 draws the link-preview picture, 1200 by 630, in the owner's browser and gives it to the
 * generator as `ogImage`. The generator of G.2 worked the picture out for the page, kept it in `og`, and shipped it
 * as `public/og.jpg`. The object it gave `renderDocument` did not name `og`. The head of F.4 writes `og:image`, its
 * width, its height and its alt, and `twitter:card`, only when the page is given a picture. So a client site shipped
 * the picture, a link to it shared in a chat or on a social network showed none, and Task 4.11 kept drawing it.
 *
 * Measured before the change, on `main` at 425794a: with a picture drawn, the page was given `undefined` as its
 * picture while the download shipped `public/og.jpg`. The repository's ESLint reported 3 errors on the generator's
 * block: `'rolesAsStyle' is defined but never used` (line 16 of the block), `'escapeJsonForHtml' is assigned a value
 * but never used` (77) and `'og' is assigned a value but never used` (203). No test of the plan reads `og:image`.
 *
 * The generator is not in the repository yet (Task 1.11 makes it), so it is read where it is written, as
 * tests/unit/field-hint.test.ts reads a stylesheet: the file `src/site/generator/project.ts` when the repository has
 * it, and until then the block of G.2 that holds `generateProject`. Four readings, and each stops on anything it
 * cannot read, so none can pass by looking at nothing:
 *
 * - The lint. The generator's text is linted by the repository's ESLint under its own `eslint.config.js`, as the file
 *   it is. That lint is what saw the fault on `main`.
 * - The picture. The lint says nothing when the line that works the picture out is deleted, which is the shortest way
 *   to make it green, and which takes the picture out of the plan for good. So the statements of the generator about
 *   the picture are run as the plan writes them, with `renderDocument` a stand-in that keeps what it is given. With a
 *   picture drawn, the page must be given it and the download must ship it. Without one, neither.
 * - The plan's own test. `tests/generated/project.test.ts` of Task 1.11 must hold a test for the picture: the five
 *   tags in the home page and the file, with a picture, and neither without one. It runs for itself once Task 1.11
 *   makes it. Until then nothing else on `main` would notice it gone.
 * - The number of tests that file gives, which is the number Task 1.11 says it gives.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const FILE = 'src/site/generator/project.ts';

/**
 * The lines this file reads of the generator: the call of `renderDocument`, the picture worked out, the file it ships,
 * and the `legalPages(` line that hands the picture on a second time, which two proofs below count on for "the lint
 * says nothing". The file on disk is read only when it holds every one; until then its block of G.2 is, as before the
 * file was there.
 */
const LINES_READ = ['renderDocument(', 'const og = ', "path: 'public/og.jpg'", 'legalPages('];

/** The generator as the repository has it: the file Task 1.11 makes, and until then its block of G.2. */
function generator(): string {
  if (existsSync(join(ROOT, FILE))) {
    const text = readFileSync(join(ROOT, FILE), 'utf8');
    if (LINES_READ.every((line) => text.includes(line))) return text.replaceAll('\r\n', '\n');
  }
  const found = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
  if (!found) throw new Error(`plan.md gives no generator under G.2: no ts block there holds "export async function generateProject(".`);
  return `${found.body.join('\n')}\n`;
}

// ---------- The lint ----------

const eslint = new ESLint({ cwd: ROOT });

/**
 * Each problem the repository's ESLint reports on the generator, as "line:column rule: message". The text is linted
 * as the file it is, so the settings are the ones `npm run lint` uses on it. ESLint linting nothing is not a clean result.
 */
async function lintProblems(code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, FILE) });
  // One warning and no rule is how ESLint says it left the file alone, because a pattern ignores it.
  const leftAlone = result?.messages.find((one) => one.ruleId === null && !one.fatal);
  if (!result || leftAlone) throw new Error(`ESLint did not lint ${FILE}: ${leftAlone?.message ?? 'it reported nothing.'}`);
  return result.messages.map((one) => `${one.line}:${one.column} ${one.ruleId}: ${one.message}`);
}

// ---------- The picture ----------

/** The picture of a download, as F.4, G.1 and Task 4.11 decide it: the file the download ships, at the site's address, 1200 by 630, named after the business. */
const PICTURE = { url: 'https://northside.example/og.jpg', width: 1200, height: 630, alt: 'Northside Home Services' };

/** A few bytes that stand in for the picture the owner's browser draws. */
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

/** A download as far as the picture goes: what the page was given, and what was shipped. */
interface Given {
  /** The spec `renderDocument` was given, or undefined when it was not called. */
  page: Record<string, unknown> | undefined;
  files: { path: string; data: unknown }[];
}

/**
 * Runs the statements of the generator about the picture, as the plan writes them: the line that works it out, the
 * call that gives the page its spec, and the line that ships the file. Everything else they read is a stand-in, and
 * `renderDocument` keeps what it is given instead of writing a page. A name they read that is not on the list is an
 * error, so the run cannot quietly hand them something else.
 */
function run(code: string, ogImage: Uint8Array | undefined): Given {
  const lines = code.split('\n');
  const theOne = (what: RegExp, named: string): string => {
    const found = lines.filter((line) => what.test(line));
    if (found.length !== 1) throw new Error(`The generator has ${found.length} lines that are ${named}, and this check reads one.`);
    return found[0]!;
  };
  const start = lines.indexOf(theOne(/renderDocument\(/, 'a call of renderDocument'));
  // The spec is an object written out in the call, so the call closes with "});".
  const end = lines.findIndex((line, at) => at >= start && line.trim() === '});');
  if (end === -1) throw new Error('The call of renderDocument is not closed by a line that is "});".');
  const given: Given = { page: undefined, files: [] };
  const standIns: Record<string, unknown> = {
    input: { ogImage, domain: 'https://northside.example' },
    site: { businessName: PICTURE.alt },
    render: {},
    roles: { bg: '#ffffff' },
    tools: [],
    title: 'TITLE',
    description: 'DESCRIPTION',
    structuredData: {},
    notice: 'NOTICE',
    icons: [],
    INLINE_CLASS_SCRIPT: 'INLINE_CLASS_SCRIPT',
    preloadImage: undefined,
    // Since #25 the call also gives the page the body the generator worked on.
    body: 'BODY',
    renderDocument: (_render: unknown, page: Record<string, unknown>): string => {
      given.page = page;
      return '<!doctype html>';
    },
    consentBanner: (): string => 'BANNER',
    heldScripts: (): string => '',
    files: given.files,
  };
  const statements = [
    theOne(/^ {2}const og = /, 'a line that works out the picture'),
    ...lines.slice(start, end + 1),
    theOne(/path: 'public\/og\.jpg'/, 'a line that ships public/og.jpg'),
  ];
  const go = new Function(...Object.keys(standIns), `"use strict";\n${statements.join('\n')}`) as (...args: unknown[]) => void;
  go(...Object.values(standIns));
  return given;
}

/** Whether a value is the picture of PICTURE, and nothing else. */
const isPicture = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false;
  const entries = Object.entries(value);
  return entries.length === 4 && entries.every(([key, one]) => one === (PICTURE as Record<string, unknown>)[key]);
};

const show = (value: unknown): string => JSON.stringify(value) ?? String(value);

/** What is wrong with what the generator does with the picture, as a report says it. Nothing wrong gives an empty list. */
function pictureProblems(code: string): string[] {
  const wrong: string[] = [];
  const drawn = run(code, BYTES);
  if (!drawn.page) wrong.push('renderDocument is not called, so there is no page.');
  else if (!isPicture(drawn.page.og)) {
    wrong.push(`With a picture drawn, the page is given ${show(drawn.page.og)} as its link-preview picture, so its head names none.`);
  }
  if (!drawn.files.some((file) => file.path === 'public/og.jpg' && file.data === BYTES)) {
    wrong.push('With a picture drawn, the download does not ship the picture that was drawn as public/og.jpg.');
  }
  const bare = run(code, undefined);
  if (bare.page?.og !== undefined) wrong.push(`With no picture drawn, the page is given ${show(bare.page.og)} as its link-preview picture.`);
  if (bare.files.length) wrong.push(`With no picture drawn, the download ships ${show(bare.files.map((file) => file.path))}.`);
  return wrong;
}

// ---------- The plan's own test, and the number of its tests ----------

const PROJECT_TEST = /^`tests\/generated\/project\.test\.ts`:/;

/** The five tags the head of F.4 writes for a picture, with the values the plan's fixture gives them: its domain and its business name. */
const TAGS = [
  '<meta property="og:image" content="https://northside.example/og.jpg" />',
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  '<meta property="og:image:alt" content="Northside Home Services" />',
  '<meta name="twitter:card" content="summary_large_image" />',
];

/** What is wrong with what the plan's `tests/generated/project.test.ts` of Task 1.11 says about the picture, as a report says it. */
function testProblems(plan: Plan): string[] {
  const wrong: string[] = [];
  const tests = testsOf(block(plan, /^### Task 1\.11: /, PROJECT_TEST));
  // By its name, and not as the one test that names `ogImage`: since #94 a second test of the file gives the
  // generator a picture, for the alt of the picture.
  const test = tests.find((one) => /link-preview picture/.test(one.name));
  if (!test) {
    wrong.push(`tests/generated/project.test.ts has no test that gives the generator a picture: none of its ${tests.length} tests is named for the link-preview picture.`);
  } else {
    const body = test.lines.join('\n');
    const needs: [what: string, need: RegExp][] = [
      ['a picture given to the generator', /\bogImage:/],
      ['that the download ships public/og.jpg', /toContain\('public\/og\.jpg'\)/],
      ['that a download with no picture ships none', /not\.toContain\('public\/og\.jpg'\)/],
      ['the tags in the home page, one by one', /\.toContain\(tag\)/],
      ['that a download with no picture names none of them', /\.not\.toContain\(tag\)/],
    ];
    for (const [what, need] of needs) if (!need.test(body)) wrong.push(`The test of the link-preview picture does not read ${what}: ${test.name}`);
    for (const tag of TAGS) if (!body.includes(tag)) wrong.push(`The test of the link-preview picture does not hold the tag ${tag}.`);
  }
  const exactly = tests.find((one) => /writes exactly the files of Appendix G\.1/.test(one.name));
  if (!exactly) wrong.push('tests/generated/project.test.ts has no test "writes exactly the files of Appendix G.1".');
  else if (/og\.jpg/.test(exactly.lines.join('\n'))) {
    wrong.push('The list of "writes exactly the files of Appendix G.1" names og.jpg, and the site whose files it lists draws no picture.');
  }
  return wrong;
}

/** What Task 1.11 says its two test files give: `[tests of project.test.ts, tests of worker.test.ts]`. */
function promised(plan: Plan): [number, number] {
  const line = section(plan, /^### Task 1\.11: /).lines.find((one) => /^Expected: PASS, \d+ tests in `project\.test\.ts` and \d+ in `worker\.test\.ts`\.$/.test(one));
  const found = /(\d+) tests in `project\.test\.ts` and (\d+) in `worker\.test\.ts`/.exec(line ?? '');
  if (!found) throw new Error('Task 1.11 of the plan no longer says how many tests its two files give.');
  return [Number(found[1]), Number(found[2])];
}

/** What is wrong with the number of tests Task 1.11 says `project.test.ts` gives, as a report says it. */
function countProblems(plan: Plan): string[] {
  const [said] = promised(plan);
  const given = testsOf(block(plan, /^### Task 1\.11: /, PROJECT_TEST)).length;
  return said === given ? [] : [`Task 1.11 says its \`project.test.ts\` gives ${said} tests, and the file it gives has ${given}.`];
}

describe('the link-preview picture of a client site, in the generator of Appendix G.2', () => {
  it('the generator passes the lint, under the settings of the repository', async () => {
    expect(await lintProblems(generator())).toEqual([]);
  });

  it('the page is given the picture, and the download ships it, only when one was drawn', () => {
    expect(pictureProblems(generator())).toEqual([]);
  });

  it("the plan's project.test.ts holds the generator to it", () => {
    expect(testProblems(PLAN)).toEqual([]);
  });

  it('that file gives the number of tests Task 1.11 says it gives', () => {
    expect(countProblems(PLAN)).toEqual([]);
  });
});

// What follows proves that each reading can fail, as vision.md asks of every check. Each fault is put into a scratch
// copy, of the generator's text or of the plan, so neither is touched. The first is the generator as issue #82 found
// it at 425794a. The others put one fault at a time into the generator as it is now, to show that no reading is wider
// than its own fault.

/** Two lines of the generator as issue #82 found it. */
const AS_FOUND = {
  styles: "import { buildExportStyles, rolesAsStyle } from './styles';",
  escapeJsonForHtml: "const escapeJsonForHtml = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\\\u003c');",
};

/** A fault of the generator. */
const FAULT = {
  thePictureNotGiven: [{ from: /^ {4}og,$/, to: '' }],
  thePictureNotWorkedOut: [{ from: /^ {2}const og = /, to: '' }],
  rolesAsStyleImported: [{ from: "import { buildExportStyles } from './styles';", to: AS_FOUND.styles }],
  escapeJsonForHtmlKept: [{ from: /^const escapeXml = /, to: (line: string) => `${line}\n${AS_FOUND.escapeJsonForHtml}` }],
  aPictureWithoutOne: [{ from: /^ {2}const og = input\.ogImage \? /, to: (line: string) => line.replace('input.ogImage ? ', '').replace(/ : undefined;$/, ';') }],
  otherBytesShipped: [{ from: /path: 'public\/og\.jpg'/, to: (line: string) => line.replace('data: input.ogImage', 'data: new Uint8Array([0])') }],
  shippedWithoutOne: [{ from: /path: 'public\/og\.jpg'/, to: (line: string) => line.replace('if (input.ogImage) ', '') }],
} satisfies Record<string, Edit[]>;

const AS_THE_ISSUE_FOUND_IT: Edit[] = [...FAULT.thePictureNotGiven, ...FAULT.rolesAsStyleImported, ...FAULT.escapeJsonForHtmlKept];

const UNUSED = "@typescript-eslint/no-unused-vars: ";

/** A copy of the plan with edits applied to the lines of one block only, so a line another block holds too is left alone. */
function blockEdited(plan: Plan, heading: RegExp, named: RegExp, edits: Edit[]): Plan {
  const found = block(plan, heading, named);
  const out = [...plan];
  out.splice(found.line - 1, found.body.length, ...edited(found.body, edits));
  return out;
}

describe('the same readings on a scratch copy with a fault put in', () => {
  it('report the generator as issue #82 found it: two names that nothing uses, and a page that is given no picture', async () => {
    const code = edited(generator().split('\n'), AS_THE_ISSUE_FOUND_IT);
    const found = (await lintProblems(code.join('\n'))).map((one) => one.replace(/^\d+:\d+ /, ''));
    // `og` was the third name at 425794a. Since #95 the generator hands the picture to the legal pages as well, so a
    // home page that is not given it leaves the name used, and only the reading of the picture sees it.
    const expected = [
      `${UNUSED}'rolesAsStyle' is defined but never used.`,
      `${UNUSED}'escapeJsonForHtml' is assigned a value but never used.`,
    ];
    // Each problem is the start of ESLint's message, which goes on to say what an unused name may match. Nothing else is reported.
    expect(found.map((one) => expected.find((want) => one.startsWith(want)))).toEqual(expected);
    expect(pictureProblems(code.join('\n'))).toEqual(['With a picture drawn, the page is given undefined as its link-preview picture, so its head names none.']);
  });

  it('report a generator that no longer works the picture out, where the lint says nothing', async () => {
    const code = edited(generator().split('\n'), FAULT.thePictureNotWorkedOut).join('\n');
    expect(await lintProblems(code)).toEqual([]);
    expect(() => pictureProblems(code)).toThrow(/The generator has 0 lines that are a line that works out the picture/);
  });

  it('report the import of rolesAsStyle again, and nothing else', async () => {
    const found = await lintProblems(edited(generator().split('\n'), FAULT.rolesAsStyleImported).join('\n'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^\d+:\d+ @typescript-eslint\/no-unused-vars: 'rolesAsStyle' is defined but never used\./);
  });

  it('report escapeJsonForHtml put back, and nothing else', async () => {
    const found = await lintProblems(edited(generator().split('\n'), FAULT.escapeJsonForHtmlKept).join('\n'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^\d+:\d+ @typescript-eslint\/no-unused-vars: 'escapeJsonForHtml' is assigned a value but never used\./);
  });

  // Four faults the lint cannot see: every name is still used, so it has nothing to report. Since #95 the generator
  // hands `og` to the legal pages as well, so a home page that is not given it is one of them.
  const unseen: [fault: Edit[], what: string, reported: string][] = [
    [FAULT.thePictureNotGiven, 'a call that does not give the home page the picture', 'With a picture drawn, the page is given undefined as its link-preview picture, so its head names none.'],
    [FAULT.aPictureWithoutOne, 'a page that is given a picture when none was drawn', `With no picture drawn, the page is given ${show(PICTURE)} as its link-preview picture.`],
    [FAULT.otherBytesShipped, 'a download that ships other bytes than the picture that was drawn', 'With a picture drawn, the download does not ship the picture that was drawn as public/og.jpg.'],
    [FAULT.shippedWithoutOne, 'a download that ships a picture when none was drawn', 'With no picture drawn, the download ships ["public/og.jpg"].'],
  ];
  for (const [fault, what, reported] of unseen) {
    it(`report ${what}, where the lint says nothing`, async () => {
      const code = edited(generator().split('\n'), fault).join('\n');
      expect(await lintProblems(code)).toEqual([]);
      expect(pictureProblems(code)).toEqual([reported]);
    });
  }

  it("report the plan's project.test.ts with no test of the picture", () => {
    // The test is taken out, so one fewer than the file gives is what is left.
    const left = testsOf(block(PLAN, /^### Task 1\.11: /, PROJECT_TEST)).length - 1;
    const found = testProblems(edited(PLAN, [{ from: "it('names the link-preview picture in the page", until: '});', to: '' }]));
    expect(found).toEqual([`tests/generated/project.test.ts has no test that gives the generator a picture: none of its ${left} tests is named for the link-preview picture.`]);
  });

  it('report the list of the files of Appendix G.1 with the picture in it', () => {
    const found = testProblems(edited(PLAN, [{ from: "'public/index.html', 'public/robots.txt', 'public/script.js',", to: (line) => line.replace("'public/index.html',", "'public/index.html', 'public/og.jpg',") }]));
    expect(found).toEqual(['The list of "writes exactly the files of Appendix G.1" names og.jpg, and the site whose files it lists draws no picture.']);
  });

  it('report a test of the picture that holds one tag fewer, and does not read that a download with no picture names none', () => {
    const name = "it('names the link-preview picture in the page, and ships it, only when one was drawn', async () => {";
    // Of the five tags, the first is the only one that is on one line of Task 1.11: the builder's own pages write the
    // other four too. Since #95 the test of Task 1.15 writes it again, so the edit is made in the block of Task 1.11 alone.
    const found = testProblems(
      blockEdited(PLAN, /^### Task 1\.11: /, PROJECT_TEST, [
        { from: `'${TAGS[0]}',`, to: '' },
        { from: 'for (const tag of tags) expect(text(bare,', to: '' },
      ]),
    );
    expect(found).toEqual([
      `The test of the link-preview picture does not read that a download with no picture names none of them: ${name}`,
      `The test of the link-preview picture does not hold the tag ${TAGS[0]}.`,
    ]);
  });

  it('report a number of tests that is not the number the file gives', () => {
    const oneMore: Edit = { from: /^Expected: PASS, \d+ tests in `project\.test\.ts`/, to: (line) => line.replace(/PASS, (\d+) tests/, (_whole, said: string) => `PASS, ${Number(said) + 1} tests`) };
    const [said] = promised(PLAN);
    expect(countProblems(edited(PLAN, [oneMore]))).toEqual([`Task 1.11 says its \`project.test.ts\` gives ${said + 1} tests, and the file it gives has ${said}.`]);
  });
});
