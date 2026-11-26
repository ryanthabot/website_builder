import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';
import { block, blocks, readPlan, section, testsOf, type Block } from './plan-read';

/**
 * The tests the plan gives for the form of a client site and its endpoint (Tasks 1.10 and 1.11), run before those
 * tasks are built. The generator does not exist yet, so the endpoint is the reference of plan-appendix-h-worker.ts,
 * and the generator is a stand-in that writes only what those tests read: the Worker's files, `site.config.js`,
 * `_headers`, and the `<html>` of the home page, which holds the colour set. Three functions of the generator are the
 * plan's own, copied from G.2: `replaceAll`, the one that fills the Worker's headers from `_headers`, and the one that
 * gives the Worker the colours of its 404 page. The one line of F.5 that writes the colour set on `<html>` is copied
 * too. Everything else is copied from the plan as it stands: the test files, the helper that loads a Worker, the
 * page's scripts, its fixture pages and the helper that opens them.
 *
 * Since #70 the Worker test also reads the `special` wording of B.5, and the two emails as G.6 has them. So the
 * fixture builder of B.5 is copied too, beside the files of `src/site/spec` that are on disk, and the stand-in input
 * builds that wording with it. The reference's two emails name the business in both versions, and the visitor's email
 * ends with the content's `successText`, which the stand-in generator writes in as a string of JavaScript.
 *
 * Since #105 the Worker test also reads the colours, so the stand-in works out the colour set with the tokens that are
 * on disk (`src/site/tokens`), on a light base: the theme's base is not on disk yet, and every theme the tests name
 * has a light one.
 *
 * First the plan's Worker test must pass in full, and its type check and lint must pass on that file. Then each fault
 * of issues #72, #83 and #105 is put into a scratch copy of the endpoint, and the tests that own it must fail, and no
 * other: so no test passes because it looks at nothing, and none is wider than its fault.
 *
 * One workaround, and #24 holds it: the plan's `loadWorker` loads the Worker through `new Function('url', 'return
 * import(url)')`, which this runner refuses with "A dynamic import callback was not specified". The copy here loads
 * it with `createRequire`. Nothing else of the plan's code is changed.
 *
 * The page's script is not made by the plan's `buildClientScript` either: as F.5 writes it, the result is not
 * JavaScript. The stand-in is below, with the reason, and with the tests of the plan's spec that fail as it writes
 * them, which are not run.
 *
 * Each run has its own folder under `artifacts/`, which git ignores, so that it finds the installed packages. All of
 * them are removed after the tests.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const ARTIFACTS = join(ROOT, 'artifacts', 'appendix-h');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const PLAYWRIGHT = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');

// What the plan gives, found by heading and by the line that names a block.

const WORKER_TEST = block(PLAN, /^### Task 1\.11: /, /^`tests\/generated\/worker\.test\.ts`:/);
const GENERATOR = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts');
const STYLES = blocks(section(PLAN, /^### F\.5 /)).find((one) => one.lang === 'ts');
const BEHAVIOURS = blocks(section(PLAN, /^### F\.2 /)).filter((one) => /^`[\w-]+\.js`:$/.test(one.before));
const PAGES = blocks(section(PLAN, /^### F\.3 /)).filter((one) => one.lang === 'html');
const BEHAVIOURS_SPEC = block(PLAN, /^### Task 1\.10: /, /^`tests\/sweep\/behaviours\.spec\.ts`:/);

/** What the plan promises its two test files of Task 1.11 give: `[project tests, worker tests]`. */
function promised(): [number, number] {
  const line = PLAN.find((one) => /^Expected: PASS, \d+ tests in `project\.test\.ts` and \d+ in `worker\.test\.ts`\.$/.test(one));
  const found = /(\d+) tests in `project\.test\.ts` and (\d+) in `worker\.test\.ts`/.exec(line ?? '');
  if (!found) throw new Error('Task 1.11 of the plan no longer says how many tests its two files give.');
  return [Number(found[1]), Number(found[2])];
}

/** What the plan promises the test file of the interactions gives (Step 4 of Task 1.10). */
function promisedBehaviours(): number {
  const line = section(PLAN, /^### Task 1\.10: /).lines.find((one) => /^Expected: PASS, \d+ tests\.$/.test(one));
  const found = /(\d+) tests/.exec(line ?? '');
  if (!found) throw new Error('Task 1.10 of the plan no longer says how many tests its test file gives.');
  return Number(found[1]);
}

/** A function of a block of the plan's code: from the line it starts on to the line that closes it. */
function codeIn(code: Block | undefined, from: RegExp, closes: RegExp, where: string): string {
  const lines = code?.body ?? [];
  const start = lines.findIndex((line) => from.test(line));
  if (start === -1) throw new Error(`${where} of the plan no longer has a line that matches ${from}.`);
  const end = lines.findIndex((line, at) => at >= start && closes.test(line));
  if (end === -1) throw new Error(`The code that starts with ${from} in ${where} is not closed.`);
  return lines.slice(start, end + 1).join('\n');
}

const REPLACE_ALL = codeIn(GENERATOR, /^const replaceAll = /, /whole\)\);$/, 'The generator of G.2');
const HEADERS_FOR_THE_WORKER = codeIn(GENERATOR, /^function headersForTheWorker\(/, /^}$/, 'The generator of G.2');
/** The five colours of the 404 page, as the values of its blanks (Appendix H, row 6). */
const NOT_FOUND_COLOURS = codeIn(GENERATOR, /^function notFoundColours\(/, /^}$/, 'The generator of G.2');
/** The colour set as one inline style, for the `<html>` of a page (F.5). */
const ROLES_AS_STYLE = codeIn(STYLES, /^export const rolesAsStyle = /, /\.join\(';'\);$/, 'The stylesheets of F.5');

// The stand-ins.

const STAND_IN_GENERATOR = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Content } from '../spec/content';
import type { Design } from '../spec/design';
import { resolveColourSet } from '../tokens/presets';

export interface ProjectFile {
  path: string;
  data: string | Uint8Array;
}

export interface GenerateInput {
  slug: string;
  domain: string;
  timeZone?: string;
  design: Design;
  content: Content;
}

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

${REPLACE_ALL}

${HEADERS_FOR_THE_WORKER}

${NOT_FOUND_COLOURS}

${ROLES_AS_STYLE}

/** A colour set with each role in camelCase, which is how a blank of the reference's emails is named. */
const camelCase = (roles: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(roles).map(([role, hex]) => [role.replace(/-([a-z])/g, (_whole, letter: string) => letter.toUpperCase()), hex]));

/** A stand-in for the generator of G.2. It writes what the tests of the Worker read, and nothing else. */
export async function generateProject(input: GenerateInput): Promise<ProjectFile[]> {
  const site = input.content.site;
  // The colour set, as the generator works it out (G.2), on a light base.
  const { roles } = resolveColourSet(input.design.colours, 'light');
  const settings = [
    'export default {',
    '  business: {',
    '    name: ' + JSON.stringify(site.businessName) + ',',
    '    tagline: ' + JSON.stringify(site.tagline ?? '') + ',',
    '    phone: ' + JSON.stringify(site.phone ?? '') + ',',
    '    email: ' + JSON.stringify(site.email ?? '') + ',',
    '    website: ' + JSON.stringify(input.domain + '/') + ',',
    '    timeZone: ' + JSON.stringify(input.timeZone ?? '') + ',',
    '  },',
    '};',
    '',
  ].join('\\n');
  const policy = replaceAll(read('../../../worker/_headers'), { inlineScriptHash: 'AAAA', toolScriptOrigins: '', toolConnectOrigins: '' });
  // The closing line of the visitor's email is the content's successText (G.6). It goes in as a string of JavaScript.
  const contact = Object.values(input.content.sections).find((section) => 'successText' in section) as { successText?: string } | undefined;
  return [
    { path: 'site.config.js', data: settings },
    { path: 'public/_headers', data: policy },
    // The colour set on <html>, as F.4 has every page hold it. A test reads two roles of it from there.
    { path: 'public/index.html', data: '<!doctype html>\\n<html lang="en" data-theme="sunlit" style="' + rolesAsStyle(roles) + '">\\n</html>\\n' },
    // The colours of the 404 page (Appendix H, row 6), and of the emails, each as the reference names its blank (G.6).
    { path: 'src/index.js', data: replaceAll(read('../../../worker/src/index.js'), { ...notFoundColours(roles), securityHeaders: headersForTheWorker(policy) }) },
    { path: 'src/inquiry.js', data: read('../../../worker/src/inquiry.js') },
    { path: 'src/emails.js', data: replaceAll(read('../../../worker/src/emails.js'), { ...camelCase(roles), successText: JSON.stringify(contact?.successText ?? '') }) },
  ];
}
`;

const STAND_IN_INPUT = `
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import type { GenerateInput } from '../../src/site/generator/project';
import { buildFixtureContent } from '../../src/site/spec/fixtures';

/** The design of the seed (Task 1.8): a header, a hero, an FAQ, a contact section and a footer, each named after its type. */
const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: (['header', 'hero', 'faq', 'contact', 'footer'] as const).map((type) => ({ id: type, type, layout: 1 })),
};

/**
 * One business, as the fixture of Task 1.11 gives it: Northside Home Services. The size \`special\` is the wording of B.5
 * that holds, in every text, the characters that end a string, a template literal, a script or a tag (#70). It is built
 * by the plan's own fixture builder, which is copied into the scratch folder.
 */
export function projectInput(size: 'default' | 'special' = 'default'): GenerateInput {
  const content: Content = size === 'special'
    ? buildFixtureContent(design, 'special')
    : { site: { businessName: 'Northside Home Services', phone: '416 555 0134', email: 'hello@northside.example' }, sections: { contact: { heading: 'Get in touch', fields: { message: true }, successText: "Thanks. We'll be in touch soon." } } };
  return {
    slug: 'northside-home-services',
    domain: 'https://northside.example',
    timeZone: 'America/Toronto',
    design,
    content,
  };
}
`;

/** What the interactions are named, as the contract of E.1 has it. Only the type is needed here. */
const CONTRACT = "export type Behaviour = 'nav' | 'reveal' | 'carousel' | 'form' | 'action-bar' | 'consent';\n";

const STAND_IN_SCRIPTS = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raw = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

/** As F.5 says of boot.js: three lines, two comments and 'use strict'. */
const boot = "// Boot.\\n// Every interaction below finds its own elements.\\n'use strict';";

export const INLINE_CLASS_SCRIPT = "document.documentElement.classList.add('js')";

const SOURCES: Record<string, string> = {
  nav: raw('../behaviours/nav.js'),
  reveal: raw('../behaviours/reveal.js'),
  carousel: raw('../behaviours/carousel.js'),
  form: raw('../behaviours/form.js'),
  'action-bar': raw('../behaviours/action-bar.js'),
};

/** As Task 1.10 says: boot.js first, then each interaction asked for, in one function. See the note on the head of the test file. */
export function buildClientScript(behaviours: string[]): string {
  const wanted = Object.keys(SOURCES).filter((name) => behaviours.includes(name));
  return ['// Generated by Website Creator. No dependencies.', ';(function () {', boot, ...wanted.map((name) => SOURCES[name]!), '})();'].join('\\n');
}
`;

/** The plan's helper that loads a Worker, with the one change #24 holds. Throws if the plan's lines are not as #24 left them. */
function projectHelperAsRun(): string {
  const plan = block(PLAN, /^### Task 1\.11: /, /^`tests\/helpers\/project\.ts`:/).body.join('\n');
  const importLine = "import { pathToFileURL } from 'node:url';";
  const newFunction = "  const nativeImport = new Function('url', 'return import(url)') as (url: string) => Promise<{ default: Worker }>;";
  const load = "  return (await nativeImport(pathToFileURL(join(dir, 'src/index.js')).href)).default;";
  if (![importLine, newFunction, load].every((line) => plan.includes(line))) {
    throw new Error('The plan changed loadWorker. This stand-in no longer needs its workaround, or needs a new one.');
  }
  return plan
    .replace(importLine, "import { createRequire } from 'node:module';")
    .replace(newFunction, '')
    .replace(load, "  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default as Worker;");
}

// Scratch folders and runs.

const write = (dir: string, path: string, data: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), data);
};

const MODULE = '{ "type": "module", "private": true }\n';

/** The files of src/site/spec that are on disk. The fixture builder of B.5 reads its rules from the schema among them. */
const SPEC_FILES = ['design', 'content', 'schema', 'validate', 'samples'];
/** The files of src/site/tokens that are on disk. The stand-in works out a colour set with them, as the generator does. */
const TOKEN_FILES = [
  'colour', 'derive', 'roles', 'presets/index', 'presets/types', 'presets/berry', 'presets/copper', 'presets/ember', 'presets/forest', 'presets/ink',
  'presets/ocean', 'presets/olive', 'presets/plum', 'presets/slate-clay', 'presets/teal-sun',
];

/** The fixture builder of B.5, as the plan gives it. */
function fixtureBuilder(): string {
  const builder = blocks(section(PLAN, /^### B\.5 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('FixtureSize')));
  if (!builder) throw new Error('Appendix B.5 of the plan gives no TypeScript block for the fixture builder.');
  return `${builder.body.join('\n')}\n`;
}

function writeWorkerScratch(dir: string): void {
  write(dir, 'package.json', MODULE);
  write(dir, 'vitest.config.ts', "import { defineConfig } from 'vitest/config';\nexport default defineConfig({ test: { include: ['tests/**/*.test.ts'], environment: 'node' } });\n");
  write(dir, 'worker/_headers', `${block(PLAN, /^### G\.4 /, /`src\/site\/generator\/worker\/_headers`/).body.join('\n')}\n`);
  for (const [path, source] of Object.entries(REFERENCE_WORKER)) write(dir, `worker/${path}`, source);
  write(dir, 'src/site/generator/project.ts', STAND_IN_GENERATOR);
  write(dir, 'src/site/spec/fixtures.ts', fixtureBuilder());
  for (const name of SPEC_FILES) write(dir, `src/site/spec/${name}.ts`, readFileSync(join(ROOT, 'src', 'site', 'spec', `${name}.ts`), 'utf8'));
  for (const name of TOKEN_FILES) write(dir, `src/site/tokens/${name}.ts`, readFileSync(join(ROOT, 'src', 'site', 'tokens', `${name}.ts`), 'utf8'));
  write(dir, 'tests/fixtures/input.ts', STAND_IN_INPUT);
  write(dir, 'tests/helpers/project.ts', projectHelperAsRun());
  write(dir, 'tests/generated/worker.test.ts', `${WORKER_TEST.body.join('\n')}\n`);
}

/** The interaction file a line above a block of F.2 names, as in "`nav.js`:". */
const behaviourFile = (before: string): string => /`([\w-]+\.js)`/.exec(before)?.[1] ?? '';
/** The fixture page a line above a block of F.3 names, as in "`form.html`:". */
const fixturePage = (before: string): string => /`([\w-]+\.html)`/.exec(before)?.[1] ?? '';

function writePageScratch(dir: string): void {
  write(dir, 'package.json', MODULE);
  write(dir, 'playwright.config.ts', "import { defineConfig } from '@playwright/test';\nexport default defineConfig({ testDir: './tests/sweep', retries: 0, reporter: 'json' });\n");
  for (const one of BEHAVIOURS) write(dir, `src/site/behaviours/${behaviourFile(one.before)}`, `${one.body.join('\n')}\n`);
  for (const one of PAGES) write(dir, `tests/fixtures/pages/${fixturePage(one.before)}`, `${one.body.join('\n')}\n`);
  write(dir, 'src/site/generator/scripts.ts', STAND_IN_SCRIPTS);
  write(dir, 'src/site/contract/section.ts', CONTRACT);
  write(dir, 'tests/helpers/page.ts', `${block(PLAN, /^### Task 1\.10: /, /^`tests\/helpers\/page\.ts`:/).body.join('\n')}\n`);
  write(dir, 'tests/sweep/behaviours.spec.ts', `${BEHAVIOURS_SPEC.body.join('\n')}\n`);
}

type Run = { status: number; out: string; err: string };

/** Runs Node in a scratch folder. The folder's own `tmp` is the system's temporary folder for that run. */
function runIn(dir: string, args: string[]): Promise<Run> {
  mkdirSync(join(dir, 'tmp'), { recursive: true });
  // What this runner tells its own workers is not for the runner that runs inside it.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: dir,
      windowsHide: true,
      env: { ...env, CI: 'true', NO_COLOR: '1', TMP: join(dir, 'tmp'), TEMP: join(dir, 'tmp'), TMPDIR: join(dir, 'tmp') },
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status: status ?? -1, out, err }));
  });
}

/** The repository's own TypeScript settings and lint settings, for the files of a scratch folder. */
function writeCheckSettings(dir: string): void {
  const { compilerOptions } = JSON.parse(readFileSync(join(ROOT, 'tsconfig.json'), 'utf8')) as { compilerOptions: Record<string, unknown> };
  write(dir, 'tsconfig.json', `${JSON.stringify({ compilerOptions, include: ['src', 'tests', '*.ts'] }, null, 2)}\n`);
  write(dir, 'eslint.config.js', readFileSync(join(ROOT, 'eslint.config.js'), 'utf8'));
}

/**
 * The lint, and the type check where it is asked for, as `npm run typecheck` and `npm run lint` run them, on the
 * given files of a scratch folder. The lint runs only on files that passed the type check.
 */
async function checkedIn(dir: string, lint: string[], types: boolean): Promise<{ status: number; why: string }> {
  const checked = types ? await oneAtATime(() => runIn(dir, [TSC, '--noEmit', '-p', 'tsconfig.json'])) : { status: 0, out: '', err: '' };
  const linted = checked.status === 0 ? await oneAtATime(() => runIn(dir, [ESLINT, ...lint])) : { status: -1, out: '', err: '' };
  const why = [
    ...(types ? [checked.status === 0 ? 'The type check passed.' : 'The type check said:', checked.out + checked.err] : []),
    linted.status === 0 ? 'The lint passed.' : 'The lint said:',
    linted.out + linted.err,
  ]
    .filter((text) => text !== '')
    .join('\n');
  return { status: checked.status === 0 ? linted.status : checked.status, why };
}

/** At most four runs at a time: each is a test runner with a worker of its own. */
let running = 0;
const waiting: (() => void)[] = [];
async function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  while (running >= 4) await new Promise<void>((go) => waiting.push(go));
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

type VitestReport = {
  numPassedTests: number;
  numFailedTests: number;
  testResults: { assertionResults: { title: string; status: string; failureMessages?: string[] }[] }[];
};

/** What a run printed, cut to its last 4000 characters: a report on a failure, not a flood. */
const tail = (text: string): string => (text.length > 4000 ? `…${text.slice(-4000)}` : text);

async function vitestIn(dir: string): Promise<{ status: number; report: VitestReport; failed: string[]; why: string }> {
  const run = await oneAtATime(() => runIn(dir, [VITEST, 'run', '--root', dir, '--reporter=json', `--outputFile.json=${join(dir, 'result.json')}`]));
  const report = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')) as VitestReport;
  const failed = report.testResults.flatMap((file) => file.assertionResults.filter((test) => test.status === 'failed'));
  const why = [`Failed: ${failed.map((test) => test.title).join(' | ') || 'none'}`, ...failed.map((test) => test.failureMessages?.[0] ?? ''), tail(run.err)].join('\n');
  return { status: run.status, report, failed: failed.map((test) => test.title), why };
}

type Spec = { title: string; ok: boolean; tests?: { results?: { error?: { message?: string } }[] }[] };
type Suite = { title: string; suites?: Suite[]; specs?: Spec[] };
type PlaywrightReport = { stats: { expected: number; unexpected: number; skipped: number }; suites: Suite[]; errors?: { message?: string }[] };

const specsOf = (suites: Suite[]): Spec[] => suites.flatMap((suite) => [...(suite.specs ?? []), ...specsOf(suite.suites ?? [])]);

async function playwrightIn(dir: string): Promise<{ status: number; report: PlaywrightReport; failed: string[]; why: string }> {
  const run = await oneAtATime(() => runIn(dir, [PLAYWRIGHT, 'test', '--config', 'playwright.config.ts', '--grep', NOTE_TESTS]));
  const report = JSON.parse(run.out.slice(run.out.indexOf('{'))) as PlaywrightReport;
  const failed = specsOf(report.suites).filter((spec) => !spec.ok);
  const why = [
    `Failed: ${failed.map((spec) => spec.title).join(' | ') || 'none'}`,
    ...failed.map((spec) => spec.tests?.[0]?.results?.[0]?.error?.message ?? ''),
    ...(report.errors ?? []).map((error) => error.message ?? ''),
    tail(run.err),
  ].join('\n');
  return { status: run.status, report, failed: failed.map((spec) => spec.title), why };
}

afterAll(() => {
  rmSync(ARTIFACTS, { recursive: true, force: true });
});

// The endpoint.

/** The titles of the tests the plan gives for the endpoint, as a runner reports them. */
const TITLES: string[] = testsOf(WORKER_TEST).map((one) => /^it\('(.+)', async \(\) => \{$/.exec(one.name)?.[1] ?? one.name);

/** A fault of issues #72, #83 and #105 put into the reference: a text to change in a file of the scratch, and the tests that must then fail, and no others. */
type Fault = { name: string; edits: [path: string, from: string, to: string][]; reports: RegExp[] };

const SPAM_FIELD = '  // The spam field: bots fill hidden fields. Answered politely, and nothing is sent.';
/** The titles of two tests of the plan that several faults of issue #83 name. */
const PAGE_ON_EVERY_REFUSAL = /answers a form post with the page on every refusal/;
const ORIGIN_NOT_AN_ADDRESS = /refuses a request whose Origin header is not a web address/;
/**
 * The titles of the tests of the plan that the faults of issue #105 name. The test of an empty Origin header reads the
 * check of the site a request comes from, and the test of the console reads a 403 of it, so the older faults that break
 * that check name those two as well: a test of the check must fail when the check is broken.
 */
const FOUR_CHOICES = /shows the four choices in both emails/;
const SENDER_NAME = /quotes the sender’s name/;
const LINE_PER_REQUEST = /logs one line per request/;
const REFUSED_SEND = /logs a send the service refuses/;
const COLOURS = /takes the colours of the page for an address that is not there/;
const EMPTY_ORIGIN = /Origin header is empty/;

const FAULTS: Fault[] = [
  {
    name: 'the body read and understood before the caller is checked',
    edits: [
      [
        'src/inquiry.js',
        'const ORDER = ["method", "settings", "size", "ownSite", "rateLimit"];',
        'const ORDER = ["method", "settings", "size", "parse", "ownSite", "rateLimit"];\nCHECKS.parse = async (request) => {\n  const body = await readTheBody(request);\n  return body === null && { status: 400, error: "bad-request" };\n};',
      ],
    ],
    reports: [/refuses a request from another site, and one over the limit, before it reads the body/, ORIGIN_NOT_AN_ADDRESS, EMPTY_ORIGIN],
  },
  {
    name: 'no cap on the body, by its Content-Length header',
    edits: [['src/inquiry.js', 'Number(request.headers.get("content-length")) > CAP &&', 'false &&']],
    reports: [/refuses a body over the cap by its Content-Length header/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    name: 'no cap on the body, when its bytes are counted',
    edits: [['src/inquiry.js', 'if (size > cap) {', 'if (size > Infinity) {']],
    reports: [/refuses a body over the cap by its Content-Length header/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    name: 'a cap that counts characters, not bytes',
    edits: [['src/inquiry.js', 'size += value.byteLength;', 'size += new TextDecoder().decode(value).length;']],
    reports: [/refuses a body over the cap by its Content-Length header/],
  },
  {
    name: 'a missing limiter binding that lets the request through',
    edits: [['src/inquiry.js', '(!env.RESEND_API_KEY || !env.INQUIRY_LIMITER) &&', '!env.RESEND_API_KEY &&']],
    reports: [/says the server is not configured when the sending key is missing/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    name: 'a rate limit that refuses nobody',
    edits: [['src/inquiry.js', 'return !success && { status: 429, error: "too-many" };', 'return false && { status: 429, error: "too-many" };']],
    reports: [/refuses a request from another site, and one over the limit, before it reads the body/, /lets five requests a minute through from one visitor, and refuses the sixth/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    name: 'no check of the site the request comes from',
    edits: [['src/inquiry.js', 'return hostOf(origin) !== new URL(request.url).host', 'return false && new URL(origin).host']],
    reports: [/refuses a request from another site, and one over the limit, before it reads the body/, PAGE_ON_EVERY_REFUSAL, ORIGIN_NOT_AN_ADDRESS, EMPTY_ORIGIN, LINE_PER_REQUEST],
  },
  {
    name: 'an Origin header that is not a web address, which throws',
    edits: [['src/inquiry.js', 'return hostOf(origin) !== new URL(request.url).host', 'return new URL(origin).host !== new URL(request.url).host']],
    reports: [ORIGIN_NOT_AN_ADDRESS, EMPTY_ORIGIN],
  },
  {
    name: 'a request with no Origin header, refused',
    edits: [['src/inquiry.js', 'if (origin === null) return false;', 'if (origin === null) return { status: 403, error: "cross-origin" };']],
    reports: [ORIGIN_NOT_AN_ADDRESS],
  },
  {
    name: 'a POST with no body, which throws',
    edits: [['src/inquiry.js', 'if (request.body === null) return null;', '']],
    reports: [/answers a POST with no body/],
  },
  {
    name: 'a form post answered with JSON before its body is read',
    edits: [
      ['src/inquiry.js', 'if (refusal) return refuse(refusal.status, refusal.error);', 'if (refusal) return json({ ok: false, error: refusal.error }, refusal.status);'],
      ['src/inquiry.js', 'if (body && body.tooLarge) return refuse(413, "too-large");', 'if (body && body.tooLarge) return json({ ok: false, error: "too-large" }, 413);'],
    ],
    reports: [PAGE_ON_EVERY_REFUSAL],
  },
  {
    name: 'the bot check, switched on by a secret left on the Worker',
    edits: [
      [
        'src/inquiry.js',
        SPAM_FIELD,
        '  // Row 3 of Appendix H, as the plan had it.\n  if (env.TURNSTILE_SECRET_KEY) {\n    const check = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {\n      method: "POST",\n      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: String(body.turnstileToken ?? "") }),\n    });\n    if ((await check.json().catch(() => ({}))).success !== true) return refuse(403, "bot");\n  }\n\n' + SPAM_FIELD,
      ],
    ],
    reports: [/is not changed by a bot-check secret left on the Worker/],
  },
  {
    name: 'answers with no security header',
    edits: [
      ['src/index.js', 'headers: { ...SECURITY_HEADERS, "Content-Type": "application/json"', 'headers: { "Content-Type": "application/json"'],
      ['src/index.js', 'headers: { ...SECURITY_HEADERS, "Content-Type": "text/html', 'headers: { "Content-Type": "text/html'],
    ],
    reports: [/carries the headers of _headers on every answer it builds/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    // Two pages of the Worker build show the business's name through `shown`: the page for a form post, and the 404 page. The test of the 404 page is the plan's (#70).
    name: 'typed markup shown as markup on the page',
    edits: [['src/inquiry.js', 'const shown = (value) => escapeXml(String(value));', 'const shown = (value) => String(value);']],
    reports: [/shows typed markup as text on the page for a form post/, /shows the business’s name as text on the page for an address that is not there/],
  },
  {
    name: 'a link made from what a link may not hold',
    edits: [['src/inquiry.js', 'return allowed.test(value) ?', 'return true ?']],
    reports: [/shows typed markup as text on the page for a form post/],
  },
  {
    name: 'a security policy of its own, and not the one of _headers',
    edits: [['src/site/generator/project.ts', 'securityHeaders: headersForTheWorker(policy)', "securityHeaders: JSON.stringify(JSON.stringify({ 'X-Content-Type-Options': 'nosniff' })).slice(1, -1)"]],
    reports: [/carries the headers of _headers on every answer it builds/, PAGE_ON_EVERY_REFUSAL],
  },
  {
    // The closing line of the visitor's email is the content's successText (G.6): the one typed value that the generator writes into src/emails.js. It is taken out of both versions.
    name: 'the closing line left out of the visitor’s email',
    edits: [
      ['src/emails.js', ' + "<p>" + escapeXml(SUCCESS_TEXT) + "</p>"', ''],
      ['src/emails.js', ' + "\\n\\n" + SUCCESS_TEXT', ''],
    ],
    reports: [/shows the content’s own wording as text in both emails/],
  },
  {
    // The line is there, but its line break is a space: the text version no longer holds what was typed.
    name: 'the closing line’s line break flattened in the text version',
    edits: [['src/emails.js', ' + "\\n\\n" + SUCCESS_TEXT + signOffText()', ' + "\\n\\n" + SUCCESS_TEXT.replace(/\\n/g, " ") + signOffText()']],
    reports: [/shows the content’s own wording as text in both emails/],
  },
  {
    // The same in the HTML, where a line break may stay a line break or become the kit's <br>, but may not be lost.
    name: 'the closing line’s line break flattened in the HTML',
    edits: [['src/emails.js', ' + "<p>" + escapeXml(SUCCESS_TEXT) + "</p>"', ' + "<p>" + escapeXml(SUCCESS_TEXT).replace(/\\n/g, " ") + "</p>"']],
    reports: [/shows the content’s own wording as text in both emails/],
  },

  // Issue #105. The four choices (row 2).
  {
    name: 'the four choices dropped before the emails are made',
    edits: [
      [
        'src/inquiry.js',
        '    service: choice(body.service, KNOWN.service),\n    date: choice(body.date, KNOWN.date),\n    time: choice(body.time, KNOWN.time),\n    party: choice(body.party, KNOWN.party),\n',
        '',
      ],
    ],
    reports: [FOUR_CHOICES],
  },
  {
    name: 'a value of any shape kept as a choice',
    edits: [
      [
        'src/inquiry.js',
        'const choice = (value, known) => {\n  const text = String(value ?? "").trim();\n  return known(text) ? text : "";\n};',
        'const choice = (value) => String(value ?? "").trim();',
      ],
    ],
    reports: [FOUR_CHOICES],
  },
  {
    name: 'a choice shown as markup in an email',
    edits: [
      [
        'src/emails.js',
        'const rows = CHOSEN.map(([label, field]) => line(label, details[field])).join("");',
        'const rows = CHOSEN.map(([label, field]) => (details[field] ? "<p><strong>" + label + ":</strong> " + details[field] + "</p>" : "")).join("");',
      ],
    ],
    reports: [FOUR_CHOICES],
  },
  {
    name: 'a visitor’s copy without the choices',
    edits: [
      [
        'src/emails.js',
        '"<h1>We received your request</h1>" + choicesHtml(details) + line("Message", details.message)',
        '"<h1>We received your request</h1>" + line("Message", details.message)',
      ],
      [
        'src/emails.js',
        'text: choicesText(details) + "Message: " + details.message + "\\n\\n" + SUCCESS_TEXT + signOffText(),',
        'text: "Message: " + details.message + "\\n\\n" + SUCCESS_TEXT + signOffText(),',
      ],
    ],
    reports: [FOUR_CHOICES],
  },

  // The sender's name (row 4). A real fetch refuses a header value with a line break, so that one loses every send.
  {
    name: 'a sender’s name with its line break kept',
    edits: [
      [
        'src/inquiry.js',
        '.replace(/["\\\\<]/g, "")\n    .replace(/[\\r\\n\\t]+/g, " ")\n    .replace(/\\s{2,}/g, " ")\n    .trim();',
        '.replace(/["\\\\<]/g, "");',
      ],
    ],
    reports: [SENDER_NAME],
  },
  {
    name: 'a sender’s name not in double quotes',
    edits: [
      ['src/inquiry.js', 'return name ? \'"\' + name + \'" <\' + address + ">" : address;', 'return name ? name + " <" + address + ">" : address;'],
    ],
    reports: [SENDER_NAME],
  },
  {
    name: 'a sender’s name with its double quote kept',
    edits: [['src/inquiry.js', '.replace(/["\\\\<]/g, "")', '.replace(/[\\\\<]/g, "")']],
    reports: [SENDER_NAME],
  },
  {
    name: 'a sender’s name with "<" kept in it',
    edits: [['src/inquiry.js', '.replace(/["\\\\<]/g, "")', '.replace(/["\\\\]/g, "")']],
    reports: [SENDER_NAME],
  },

  // The two lines for the console (rows 8 and 5).
  {
    name: 'no line on the console for a request',
    edits: [['src/index.js', 'console.log(request.method, pathname, answer.status);', '']],
    reports: [LINE_PER_REQUEST],
  },
  {
    name: 'a line for a request with no status',
    edits: [['src/index.js', 'console.log(request.method, pathname, answer.status);', 'console.log(request.method, pathname);']],
    reports: [LINE_PER_REQUEST],
  },
  {
    name: 'a line on the console for each email sent, beside the one for the request',
    edits: [
      ['src/inquiry.js', '  return ok;\n}\n\nfunction senderAddress()', '  if (ok) console.log(method, pathname, "sent");\n  return ok;\n}\n\nfunction senderAddress()'],
    ],
    reports: [LINE_PER_REQUEST],
  },
  {
    name: 'a send the service refuses, of which nothing is logged',
    edits: [['src/inquiry.js', '  if (!ok) console.log(method, pathname, "the sending service refused " + which + ":", status, code);\n', '']],
    reports: [REFUSED_SEND],
  },
  {
    name: 'a refused send logged without its error code',
    edits: [['src/inquiry.js', '"the sending service refused " + which + ":", status, code);', '"the sending service refused " + which + ":", status);']],
    reports: [REFUSED_SEND],
  },
  {
    name: 'what the visitor typed, put on the console',
    edits: [
      [
        'src/inquiry.js',
        '"the sending service refused " + which + ":", status, code);',
        '"the sending service refused " + which + ":", status, code, JSON.stringify(message));',
      ],
    ],
    reports: [REFUSED_SEND],
  },

  // The colours (row 6).
  {
    name: 'the colours of the kit’s page kept, and not those of the colour set',
    edits: [
      ['src/site/generator/project.ts', '...notFoundColours(roles),', "bg: '#fbfaf7', ink: '#0a3a3e', body: '#2c5b5a', action: '#2ec4b6', onAction: '#0a3a3e',"],
    ],
    reports: [COLOURS],
  },
  {
    name: 'the colour blanks of the page left unfilled',
    edits: [['src/site/generator/project.ts', '...notFoundColours(roles),', '']],
    reports: [COLOURS],
  },
  {
    name: 'emails that hold no colour of the set',
    edits: [['src/site/generator/project.ts', '{ ...camelCase(roles), successText:', '{ successText:']],
    reports: [COLOURS],
  },

  // The fourth check.
  {
    name: 'an empty Origin header, let through',
    edits: [['src/inquiry.js', 'if (origin === null) return false;', 'if (!origin) return false;']],
    reports: [EMPTY_ORIGIN],
  },
];

/** Puts a fault into a scratch copy. Throws when the text to change is not there, so a fault is never passed over as planted. */
function plant(dir: string, fault: Fault): void {
  for (const [path, from, to] of fault.edits) {
    const file = join(dir, path === 'src/site/generator/project.ts' ? path : join('worker', path));
    const text = readFileSync(file, 'utf8');
    if (!text.includes(from)) throw new Error(`The fault "${fault.name}" does not apply to ${path}. Not found: ${from}`);
    writeFileSync(file, text.replace(from, () => to));
  }
}

/** Every fault put into its own scratch copy, ready to run. */
function planted(name: string, fault: Fault): string {
  const dir = join(ARTIFACTS, name);
  rmSync(dir, { recursive: true, force: true });
  writeWorkerScratch(dir);
  plant(dir, fault);
  return dir;
}

describe('the Worker test the plan gives for the endpoint of a client site (Task 1.11)', () => {
  it('passes in full on the endpoint as Appendix H says, and has the number of tests the plan promises', async () => {
    expect(testsOf(WORKER_TEST)).toHaveLength(promised()[1]);
    const dir = join(ARTIFACTS, 'clean');
    writeWorkerScratch(dir);
    const { status, report, why } = await vitestIn(dir);
    expect(status, why).toBe(0);
    expect(report.numFailedTests).toBe(0);
    expect(report.numPassedTests).toBe(promised()[1]);
  });

  it('has a test file that passes the type check and the lint, with the stand-ins', async () => {
    const dir = join(ARTIFACTS, 'worker-checked');
    writeWorkerScratch(dir);
    writeCheckSettings(dir);
    const { status, why } = await checkedIn(dir, ['src', 'tests', 'vitest.config.ts'], true);
    expect(status, why).toBe(0);
  });

  for (const [at, fault] of FAULTS.entries()) {
    it(`fails where it must, and only there, on ${fault.name}`, async () => {
      // The tests of the plan that own this fault, and no other. A fault that broke the whole run would pass a looser
      // test, so every other test must still pass.
      const owners = TITLES.filter((title) => fault.reports.some((own) => own.test(title)));
      expect(owners, 'each pattern names one test of the plan').toHaveLength(fault.reports.length);
      const dir = planted(`worker-${at + 1}`, fault);
      const { failed, why } = await vitestIn(dir);
      expect([...failed].sort(), why).toEqual([...owners].sort());
    });
  }
});

// The page.

/** The note of form.js as the plan has it now, and as issue #72 found it. */
const NOTE =
  "        say('Sending failed just now, so we opened your email program with the message filled in.' + (phone ? ' You can also call us on ' + phone + '.' : ''));";
const OLD_NOTE = "        say('Sending failed just now, so we opened your email program with the message filled in. You can also call us.');";

/**
 * The tests of the plan's spec that are about what the form says when sending fails. The others are not run here.
 * With the script made by the stand-in below, eight of the eleven pass as the plan writes them. Three fail for
 * reasons of their own, which this issue does not touch and which are reported with it:
 *
 * - "the form names a missing field and sends nothing" expects the invalid elements of the fixture to be `name` and
 *   `email`. Chromium 159 also counts the form itself, so the list it reads is `["", "name", "email"]`.
 * - "the form promises a copy only when the server sent one" never sees the success, because the helper answers with
 *   `route.fulfill({ response })` and a fetch `Response` where Playwright 1.65.1 reads an `APIResponse`: the body
 *   is dropped, the page reads no JSON, and it falls back to the email program.
 * - "the action bar appears after the main button and hides at the form": the bar stays hidden. Its cause was not
 *   looked for.
 *
 * One more, which stands in the way of all of them: `buildClientScript` of F.5 joins `boot.js`, the interactions and
 * `})();` with no head of a function between, and what it writes is not JavaScript (`Unexpected token ';'`). So the
 * script here is not that function: the stand-in puts the same files inside a function.
 */
const NOTE_TESTS = 'falls back to the email program|offers no call|gives the phone number';
const NOTE_TEST_COUNT = 3;

describe('the tests of the interactions the plan gives (Task 1.10), on the pages as the plan gives them', () => {
  it('pass, those about the form when sending fails, with the form script of F.2 and the helper that opens a fixture', async () => {
    expect(testsOf(BEHAVIOURS_SPEC)).toHaveLength(promisedBehaviours());
    const dir = join(ARTIFACTS, 'page-clean');
    writePageScratch(dir);
    const { status, report, failed, why } = await playwrightIn(dir);
    expect(status, why).toBe(0);
    expect(failed).toEqual([]);
    expect(report.stats.unexpected).toBe(0);
    expect(report.stats.expected).toBe(NOTE_TEST_COUNT);
  });

  it('fail as they must on the note that offers a call with no phone number', async () => {
    const dir = join(ARTIFACTS, 'page-old-note');
    writePageScratch(dir);
    const script = join(dir, 'src/site/behaviours/form.js');
    const text = readFileSync(script, 'utf8');
    if (!text.includes(NOTE)) throw new Error('The note of form.js is not as this test expects the plan to have it.');
    writeFileSync(script, text.replace(NOTE, () => OLD_NOTE));
    const { status, failed, why } = await playwrightIn(dir);
    expect(status, why).not.toBe(0);
    expect(failed).toEqual([
      'the note offers no call when the business gave no phone number',
      'the note gives the phone number when the business has one',
    ]);
  });

  it('have a test file and a helper that pass the lint, with the stand-ins', async () => {
    // Two things are not asked of these files. The type check: the helper answers a form post with
    // `route.fulfill({ response })` and a fetch `Response`, where Playwright reads an `APIResponse`. TypeScript
    // refuses it, and at run time the body is dropped. That is the second of the three faults listed above. And the
    // lint of the interaction files, the `.js` files of F.2: the repository's lint names no global for a plain
    // script, so `document` and `window` are not defined to it. Neither is of this issue.
    const dir = join(ARTIFACTS, 'page-checked');
    writePageScratch(dir);
    writeCheckSettings(dir);
    const { status, why } = await checkedIn(
      dir,
      ['tests/sweep/behaviours.spec.ts', 'tests/helpers/page.ts', 'src/site/generator/scripts.ts', 'src/site/contract/section.ts', 'playwright.config.ts'],
      false,
    );
    expect(status, why).toBe(0);
  });
});

// Each file these runs copied is one the plan names, so nothing else was taken for it.

describe('what these runs copied from the plan', () => {
  it('is the five interaction files of F.2, the five fixture pages of F.3, and five functions of the generator and the styles', () => {
    expect(BEHAVIOURS.map((one) => one.before)).toEqual(['`nav.js`:', '`reveal.js`:', '`carousel.js`:', '`form.js`:', '`action-bar.js`:']);
    expect(PAGES.map((one) => one.before)).toEqual(['`nav.html`:', '`reveal.html`:', '`carousel.html`:', '`form.html`:', '`action-bar.html`:']);
    expect(REPLACE_ALL).toContain('text.replace(/\\{\\{([a-zA-Z]+)\\}\\}/g');
    expect(HEADERS_FOR_THE_WORKER).toContain('return JSON.stringify(JSON.stringify(headers)).slice(1, -1);');
    // One colour for each that the kit's page uses, and the set on <html>, as F.4 shows it.
    expect(NOT_FOUND_COLOURS).toContain("{ bg: roles.bg!, ink: roles.ink!, body: roles.body!, action: roles.action!, onAction: roles['on-action']! }");
    expect(ROLES_AS_STYLE).toContain('`--${role}:${hex}`');
  });
});
