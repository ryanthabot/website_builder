import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { validateContent } from '../../src/site/spec/validate';
import { block, blocks, edited, readPlan, section, testsOf, type Edit, type Plan } from './plan-read';
import { WITH_LEGAL_LINKS, renderFile, writeLegalPages, writeLibrary, type Step } from './plan-files-under-src-site';
import { RENDER_DOCUMENT } from './plan-reference-render-document';

/**
 * Issue #94. The head of a page of a client site is written by hand in `renderDocument`, from the skeleton of
 * Appendix F.4. Six places of it hold what a visitor typed: `<title>`, and the `content` of `description`,
 * `og:site_name`, `og:title`, `og:description` and `og:image:alt`. F.4 had a rule for one place in the head only, the
 * block of JSON, and said nothing of these six. So nothing held a builder back from writing a value as it was typed:
 * `We sell 24" pizzas` ends the `content` of `og:site_name` at its quote, and `">` followed by a tag puts a visitor's
 * own markup into the head of every page of the site. vision.md says that typed text is shown as text.
 *
 * The body is drawn by preact, which writes text as text, and needs no rule.
 *
 * Task 1.11 is not built yet, so the plan is what is held to it. Three readings, and each stops on anything it cannot
 * read, so none can pass by looking at nothing:
 *
 * - **The note of F.4.** It says that a value a visitor typed is written into the head as text, by one escape for all
 *   six places, and names the four characters it writes as entities.
 * - **The plan's own test.** `tests/generated/project.test.ts` of Task 1.11 holds a test that gives the generator the
 *   special wording of B.5 with a picture, and reads the six places of the head of the home page. Task 1.15, which
 *   makes the legal pages, gives that test a legal page to read.
 * - **`renderDocument`.** It is run where it is written: the file `src/site/generator/render.tsx` when the repository
 *   has it, and until then the reference of plan-reference-render-document.ts, written by hand from F.4's skeleton,
 *   as plan-appendix-h-worker.test.ts runs the plan's Worker test against a reference Worker. Three wordings are
 *   written into the head and read back with the readings the plan's own test uses.
 *
 * A section of the plan is found by its heading and a block by the line above it, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const FILE = 'src/site/generator/render.tsx';

/** Whether the repository has `renderDocument`: the file Task 1.8 makes, holding it. Until then the note of F.4 is what is read. */
const HAS_RENDER_DOCUMENT = existsSync(join(ROOT, FILE)) && readFileSync(join(ROOT, FILE), 'utf8').includes('function renderDocument(');

// ---------- What a visitor may type, and how a page writes it as text ----------

/** As the builder's own pages escape a value (O.5), and as F.4 says the head does: the four characters of a tag and of an attribute. */
const escaped = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const show = (value: string): string => JSON.stringify(value);

/**
 * A name written to put markup into the head. As it is typed, it closes the `content` of the tag it is written in
 * and opens a tag of its own: a refresh to another address, in the head of every page. The address is one that never
 * answers. It is 57 characters, where the rule of B.3 allows 60.
 */
const CRAFTED = '"><meta http-equiv=refresh content=0;url=//example.invalid>';

/** The design of the seed of Task 1.8: header, hero, middle, contact, footer, each named after its type. */
const SEED: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: (['header', 'hero', 'faq', 'contact', 'footer'] as const).map((type) => ({ id: type, type, layout: 1 })),
};

/** A wording with nothing in it that ends a tag: the page that shows how many scripts a page holds. */
const ORDINARY = ['Northside Home Services', 'Done well, every time.'] as const;

// ---------- Running a file of the plan, or of the repository, as the file it is ----------

const REQUIRE = createRequire(join(ROOT, 'package.json'));

/** TypeScript as JavaScript, as the file it is: TSX through preact's runtime. */
const transpile = (source: string): string =>
  ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'preact', esModuleInterop: true },
  }).outputText;

/** The name `import.meta.glob` is given in the JavaScript a module runs as: a parameter `run` hands the module. */
const GLOB = '__viteGlob';

/**
 * The JavaScript of a module with each `import.meta.glob` named as `GLOB`. Vite gives a module `import.meta`, and a
 * script may not hold one: `run` gives a module a script's body, so the first module of the library stopped it with
 * "Cannot use 'import.meta' outside a module". It is found as code: the words inside a string are left as they are.
 * Anything else a module reads from `import.meta` is left too, and stops the run with that error of its own.
 */
function asScript(source: string): string {
  const js = transpile(source);
  const parsed = ts.createSourceFile('module.js', js, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const found: [from: number, to: number][] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && ts.isMetaProperty(node.expression) && node.name.text === 'glob') found.push([node.getStart(parsed), node.getEnd()]);
    node.forEachChild(visit);
  };
  visit(parsed);
  // From the last one back, so that each place is still where it was found.
  return found.sort((a, b) => b[0] - a[0]).reduce((text, [from, to]) => text.slice(0, from) + GLOB + text.slice(to), js);
}

/** What `import.meta.glob` may be given, as the library gives it. */
interface GlobOptions {
  eager?: boolean;
  import?: string;
  query?: string;
}

/**
 * A pattern of `import.meta.glob` as a regular expression over a path with "/" between its folders: "*" is anything
 * but a slash and "**" is anything, and the rest is as it is written.
 */
const patternOf = (pattern: string): RegExp =>
  new RegExp(`^${pattern.split('**').map((part) => part.split('*').map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);

/**
 * Every file under `folder`, in alphabetical order, each named from `folder` on with "/" between its folders. As
 * Vite's glob, nothing under `node_modules`. Nothing when there is no such folder.
 */
function filesUnder(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.name !== 'node_modules')
    .flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)).map((under) => `${entry.name}/${under}`) : [entry.name]))
    .sort();
}

/** Whether there is a file at `path`, and not a folder. */
const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/**
 * `import.meta.glob` for the module at `at`, as Vite gives it for what the library asks of it: a pattern or a list of
 * them, all in one folder, whose later ones may start with "!" to leave files out. Each file that matches is read
 * from the disk under `root`: with `?raw` as its text, a JSON file as its `default`, and any other through `load`, as
 * the module it is. `eager` gives the value, and without it a function that gives a promise of it. `import: 'default'`
 * gives the `default` alone. A pattern with "{", patterns in more than one folder and any other option are said out
 * loud, so a module is never given something else in their place.
 */
function globOf(at: string, root: string, load: (path: string) => Record<string, unknown>): (patterns: string | string[], options?: GlobOptions) => Record<string, unknown> {
  return (patterns, options = {}) => {
    const list = (Array.isArray(patterns) ? patterns : [patterns]).map((pattern) => ({ pattern, except: pattern.startsWith('!') }));
    const first = list.find((one) => !one.except)?.pattern;
    // The folder the patterns name: up to the last "/" before the first "*". What follows it there tells the files.
    const cut = first?.indexOf('*') ?? -1;
    const base = first && cut !== -1 && first.lastIndexOf('/', cut) !== -1 ? first.slice(0, first.lastIndexOf('/', cut) + 1) : './';
    const inTheFolder = (pattern: string): boolean => pattern.replace(/^\.\//, '').startsWith(base.replace(/^\.\//, ''));
    const known: Record<string, true> = { eager: true, import: true, query: true };
    if (
      !first ||
      list.some((one) => /[{]/.test(one.pattern)) ||
      list.some((one) => !one.except && !inTheFolder(one.pattern)) ||
      Object.keys(options).some((name) => !(name in known)) ||
      (options.import !== undefined && options.import !== '*' && options.import !== 'default')
    ) {
      throw new Error(`${at} asks import.meta.glob for ${JSON.stringify(patterns)} with ${JSON.stringify(options)}, and this run has no stand-in for it.`);
    }
    const folder = base.startsWith('/') ? resolve(root, `.${base}`) : resolve(dirname(at), base);
    const text = (options.query ?? '').includes('raw');
    const out: Record<string, unknown> = {};
    for (const key of filesUnder(folder)) {
      const whole = base + key;
      if (!list.some((one) => !one.except && patternOf(one.pattern).test(whole))) continue;
      if (list.some((one) => one.except && patternOf(one.pattern.slice(1)).test(whole))) continue;
      const path = join(folder, key);
      let value: unknown = text ? readFileSync(path, 'utf8') : key.endsWith('.json') ? { default: JSON.parse(readFileSync(path, 'utf8')) } : load(path);
      // With `?raw` the default is the text itself: `import: 'default'` names it, and does not reach into the text again.
      if (options.import === 'default' && !text) value = (value as Record<string, unknown>).default;
      out[whole] = options.eager ? value : (): Promise<unknown> => Promise.resolve(value);
    }
    return out;
  };
}

/**
 * The modules that stand in here, because this reads the head and they draw the body or write a page:
 *
 * - The three F.1 has `render.tsx` import to draw the body. Every layout renders nothing, so none of the library has
 *   to exist for `renderDocument` to run.
 * - The three N.2 has `legal/pages` import that other tasks make, as N.2 names them from where it stands: the banner
 *   (Task 1.16), the addresses relative to a page (Task 1.15, in `head.ts`) and the one line of the page's script
 *   (Task 1.10). No value a visitor typed reaches the head through them.
 */
const STAND_INS: Record<string, unknown> = {
  '../contract/bands': { resolveBands: (bands: string[]): string[] => bands },
  '../contract/catalog': { getLayout: (): unknown => ({ default: (): null => null, meta: { band: 'page' } }) },
  '../parts': { BandContext: (REQUIRE('preact') as { createContext: (value: string) => unknown }).createContext('page') },
  '../../consent/banner': { consentBanner: (): string => '' },
  '../head': { relativeTo: (from: string, target: string): string => (from ? `../${target.replace(/^\//, '')}` : target.replace(/^\//, '')) },
  '../scripts': { INLINE_CLASS_SCRIPT: '' },
};

const ON_DISK = new Map<string, Record<string, unknown>>();

// The scratch folders. Each is removed after the test.
const FOLDERS: string[] = [];
afterAll(() => {
  for (const folder of FOLDERS) rmSync(folder, { recursive: true, force: true });
});

/** A scratch copy of the project, in a new folder under `artifacts/`, which is ignored by git and by the lint. */
function scratchProject(): string {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'typed-text-in-the-head-'));
  FOLDERS.push(folder);
  return folder;
}

/** A file of a scratch project, written from its text. */
const put = (folder: string, path: string, text: string): string => {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
  return join(folder, path);
};

/**
 * The exports of the file at `path` under `root`, read from the disk once. A module that is still being read, as one
 * that imports what imports it, is given as it is and has the rest by the time it is used.
 */
function loaded(path: string, root: string): Record<string, unknown> {
  const read = ON_DISK.get(path);
  if (read) return read;
  const held = { exports: {} as Record<string, unknown> };
  ON_DISK.set(path, held);
  Object.assign(held, run(readFileSync(path, 'utf8'), path, root));
  return held;
}

/**
 * Runs a module as the file it is, under `root`, and returns what it exports. A file it imports that starts with a
 * dot is the project's own: its code is read from the disk under `root`, once, and looked for from the folder of the
 * file that asks for it. With `?raw` it is read as text, whatever its ending or with none. A module built with
 * `import.meta.glob` is given the files it names, under `root`. A bare name is a package, from the repository's
 * `node_modules`. Anything else it asks for is said out loud.
 */
function run(source: string, file: string, root = ROOT): Record<string, unknown> {
  // Where the file is: a module it imports is looked for from its own folder.
  const at = resolve(root, file);
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', GLOB, asScript(source))(module.exports, (id: string) => {
    if (id in STAND_INS) return STAND_INS[id];
    if (!id.startsWith('.')) return REQUIRE(id);
    const text = id.endsWith('?raw');
    const base = resolve(dirname(at), id.replace(/\?raw$/, ''));
    const path = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.tsx')].find(isFile);
    if (!path) throw new Error(`${file} asks for ${id}, and it is not under ${root}.`);
    return text ? readFileSync(path, 'utf8') : loaded(path, root);
  }, globOf(at, root, (path) => loaded(path, root)));
  return module.exports;
}

type Module = Record<string, unknown>;

/** What `renderDocument` is given: the design, the wording of the site, and where its addresses come from. */
const renderWith = (name: string): Module => ({
  design: SEED,
  content: { site: { businessName: name }, sections: {} },
  mode: 'export',
  ctx: { mode: 'export', href: (target: string) => target, photoSrc: () => '', placeholderSrc: () => '' },
});

/** The spec of a page with a picture, as G.2 gives the home page: its title, its description and the alt of its picture hold what is given. */
const pageWith = (name: string, title: string, description: string): Module => ({
  title,
  description,
  url: 'https://northside.example/',
  themeColor: '#ffffff',
  styles: ['styles.css'],
  // The block of JSON holds the name too.
  structuredData: { '@context': 'https://schema.org', '@type': 'LocalBusiness', name },
  iconNotice: 'NOTICE',
  icons: [],
  inlineScript: "document.documentElement.classList.add('js');",
  script: 'script.js',
  og: { url: 'https://northside.example/og.jpg', width: 1200, height: 630, alt: name },
});

type RenderDocument = (render: Module, page: Module) => string;

/** The page a `renderDocument` writes for a wording. The name is the title and the alt of the picture too. */
const pageFrom = (renderDocument: RenderDocument, name: string, title: string, description: string): string =>
  renderDocument(renderWith(name), pageWith(name, title, description));

// ---------- Reading the head of a page ----------

/** What a visitor typed, as the head of a page with a picture holds it. */
interface Typed {
  title: string;
  description: string;
  name: string;
  alt: string;
}

/** The value of the content of a tag of the head, between its quotes, or undefined when the head holds no such tag. */
const contentOf = (html: string, attribute: string): string | undefined =>
  new RegExp(`\\s${attribute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} content="([^"]*)"`).exec(html)?.[1];

/**
 * What is wrong with the head of a page about what a visitor typed, as a report says it. Nothing wrong gives an empty
 * list. `scripts` is how many "</script>" the same page holds when none of its values holds one of the characters.
 */
function headProblems(html: string, typed: Typed, scripts: number): string[] {
  const wrong: string[] = [];
  if (html.includes('<b>')) wrong.push('The page holds a "<b>" tag: a visitor typed it, and it is markup.');
  const count = html.match(/<\/script>/g)?.length ?? 0;
  if (count !== scripts) wrong.push(`The page holds ${count} "</script>", and the same page holds ${scripts} when nothing typed has one.`);
  const shown = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1];
  if (shown === undefined) wrong.push('The page has no title.');
  else if (shown.includes('<')) wrong.push(`The title holds "<": ${show(shown)}.`);
  else if (shown !== escaped(typed.title)) wrong.push(`The title is ${show(shown)}, and not the title as entities: ${show(escaped(typed.title))}.`);
  const attributes: [attribute: string, value: string, what: string][] = [
    ['name="description"', typed.description, 'the description'],
    ['property="og:site_name"', typed.name, 'the name of the site'],
    ['property="og:title"', typed.title, 'the title'],
    ['property="og:description"', typed.description, 'the description'],
    ['property="og:image:alt"', typed.alt, 'the alt of the picture'],
  ];
  for (const [attribute, value, what] of attributes) {
    const found = contentOf(html, attribute);
    if (found === undefined) wrong.push(`The head does not hold ${attribute} content="…".`);
    else if (found !== escaped(value)) wrong.push(`The content of ${what} is ${show(found)}, and not ${what} as entities: ${show(escaped(value))}.`);
  }
  return wrong;
}

type Wording = readonly [what: string, name: string, description: string];

/** What is wrong with a `renderDocument` about typed text: each wording is written into the head, and read back. */
function documentProblems(renderDocument: RenderDocument, wordings: readonly Wording[]): string[] {
  // How many scripts the page holds when nothing typed has one of the characters.
  const scripts = pageFrom(renderDocument, ORDINARY[0], ORDINARY[0], ORDINARY[1]).match(/<\/script>/g)?.length ?? 0;
  return wordings.flatMap(([what, name, description]) =>
    headProblems(pageFrom(renderDocument, name, name, description), { title: name, description, name, alt: name }, scripts).map((one) => `${what}: ${one}`),
  );
}

// ---------- The plan's own wording, and where renderDocument is written ----------

/** The plan's fixture builder (Appendix B.5), run here. It reads its rules from the schema, which is B.2 and is on disk. */
function fixtureBuilder(): { buildFixtureContent(design: Design, size: string): Content } {
  const builder = blocks(section(PLAN, /^### B\.5 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('FixtureSize')));
  if (!builder) throw new Error('plan.md gives no fixture builder under Appendix B.5.');
  return run(builder.body.join('\n'), 'src/site/spec/fixtures.ts') as unknown as { buildFixtureContent(design: Design, size: string): Content };
}

/** The special wording of B.5, on the seed of Task 1.8: every text holds the characters that end a tag and an attribute. */
const SPECIAL = fixtureBuilder().buildFixtureContent(SEED, 'special');
/** The special name, and the hero's sentence of the special wording: at 100 characters, it is the description G.2 gives on that wording. */
const [SPECIAL_NAME, SPECIAL_LINE] = [SPECIAL.site.businessName, (SPECIAL.sections['hero'] as { subheadline?: string }).subheadline ?? ''];

/** Three wordings: [what they are, the name of the business, the description]. */
const WORDINGS: Wording[] = [
  ['the special wording of B.5', SPECIAL_NAME, SPECIAL_LINE],
  ['the name of the issue', 'We sell 24" pizzas', 'Fresh every day.'],
  ['a name written to put markup into the head', CRAFTED, 'Fresh every day.'],
];

/** The file of F.1 and F.4 as the plan gives it, with `renderDocument` written by hand from the skeleton: the text of the reference. */
const REFERENCE = (() => {
  const f1 = block(PLAN, /^### F\.1 /, /^`src\/site\/generator\/render\.tsx`:/);
  const spec = blocks(section(PLAN, /^### F\.4 /)).find((one) => one.lang === 'ts' && one.body[0] === 'export interface PageSpec {');
  if (!spec) throw new Error('plan.md gives no PageSpec under Appendix F.4.');
  return [...f1.body, '', ...spec.body, RENDER_DOCUMENT].join('\n');
})();

/** `renderDocument` of a text, run as `src/site/generator/render.tsx` is. */
const renderDocumentOf = (code: string, root = ROOT): RenderDocument => run(code, FILE, root).renderDocument as RenderDocument;

// ---------- The note of F.4 ----------

/** What the note of F.4 must say, and what a report names when it does not. */
const NEEDS_OF_THE_NOTE: [what: string, need: RegExp][] = [
  ['that a value a visitor typed is written as text, and never as markup', /value a visitor typed is written into the head as text, never as markup/],
  ['`<title>` among the places', /`<title>`/],
  ['`description` among the places', /`description`/],
  ['`og:site_name` among the places', /`og:site_name`/],
  ['`og:title` among the places', /`og:title`/],
  ['`og:description` among the places', /`og:description`/],
  ['`og:image:alt` among the places', /`og:image:alt`/],
  ['that one escape writes all six places', /writes all six through one escape/],
  ['that nothing else writes them', /nothing else writes them/],
  ['where: in `<title>` and in the `content` of an attribute', /in `<title>` and in the `content` of an attribute/],
  ['that `&`, `<`, `>` and `"` are written as entities', /`&`, `<`, `>` and `"` are written as entities/],
  ['that the test of Task 1.11 runs on the special wording of B.5', /test of Task 1\.11[\s\S]*special wording/],
];

/** What is wrong with what F.4 says of a value a visitor typed in the head, as a report says it. */
function noteProblems(f4: string[]): string[] {
  const notes = f4.filter((line) => line.startsWith('- '));
  const found = notes.filter((line) => /value a visitor typed/.test(line) && /head/.test(line));
  if (found.length === 0) return [`Appendix F.4 has no note on how a value a visitor typed is written into the head: none of its ${notes.length} notes speaks of one.`];
  if (found.length > 1) return [`Appendix F.4 has ${found.length} notes on how a value a visitor typed is written into the head, and this check reads one.`];
  return NEEDS_OF_THE_NOTE.filter(([, need]) => !need.test(found[0]!)).map(([what]) => `The note of F.4 on typed text in the head does not say ${what}.`);
}

// ---------- The plan's own test ----------

const PROJECT_TEST = /^`tests\/generated\/project\.test\.ts`:/;
/** The test of the head, by words of its name that no other test of the file has. */
const HEAD_TEST = /typed into the head/;
/** The five attributes of the head whose content holds what a visitor typed. */
const ATTRIBUTES = ['name="description"', 'property="og:site_name"', 'property="og:title"', 'property="og:description"', 'property="og:image:alt"'];

/** What is wrong with what the plan says of the head of a page in its own test of Task 1.11, and in Task 1.15, as a report says it. */
function testProblems(plan: Plan): string[] {
  const wrong: string[] = [];
  const tests = testsOf(block(plan, /^### Task 1\.11: /, PROJECT_TEST));
  const test = tests.find((one) => HEAD_TEST.test(one.name));
  if (!test) {
    wrong.push(`tests/generated/project.test.ts has no test of what a visitor typed into the head: none of its ${tests.length} tests is named for it.`);
  } else {
    const body = test.lines.join('\n');
    const needs: [what: string, need: RegExp][] = [
      ['the special wording of B.5', /projectInput\('special'\)/],
      ['a picture, so that the alt of the picture is written', /\bogImage:/],
      ['the head of the home page', /'public\/index\.html'/],
      ['that the page holds no tag a visitor typed', /not\.toContain\('<b>'\)/],
      ['as many scripts as the page holds on the ordinary wording', /html\.match\(\/<\\\/script>\/g\)[^\n]*text\(files,/],
      ['the title between its tags', /<title>\([\s\S]*?<\\\/title>/],
      ['that the title holds no "<"', /not\.toContain\('<'\)/],
    ];
    for (const [what, need] of needs) if (!need.test(body)) wrong.push(`The test of the head does not read ${what}: ${test.name}`);
    for (const attribute of ATTRIBUTES) {
      if (!body.includes(attribute)) wrong.push(`The test of the head does not read the content of ${attribute}: ${test.name}`);
    }
  }
  // Task 1.15 makes the legal pages, and gives the test of the head the head of each.
  const task = section(plan, /^### Task 1\.15: /);
  const adds = task.lines.filter((line) => line.includes('LEGAL_PAGES.map(') && line.includes('index.html'));
  const names = task.lines.some((line) => line.startsWith('- ') && HEAD_TEST.test(line));
  if (adds.length !== 1 || !names) {
    wrong.push('Task 1.15 does not give the test of the head the legal pages to read: it does not add the pages of LEGAL_PAGES to the test it names.');
  }
  return wrong;
}

// ---------- The checks ----------

describe('what a visitor typed in the head of a page of a client site', () => {
  it('nothing stops a visitor from typing it, and nothing may', () => {
    expect(validateContent(SPECIAL, SEED)).toEqual([]);
    // The check looked: the special name holds the characters that end a tag and an attribute.
    for (const character of ['"', '<b>', '</script>']) expect(SPECIAL_NAME, character).toContain(character);
    for (const [, name] of WORDINGS) {
      expect(name.length, 'within the 60 characters of its rule').toBeLessThanOrEqual(60);
      expect(validateContent({ ...SPECIAL, site: { ...SPECIAL.site, businessName: name } }, SEED), name).toEqual([]);
    }
  });
});

describe('the plan is held to it, until renderDocument is built', () => {
  it.skipIf(HAS_RENDER_DOCUMENT)('F.4 says that a value a visitor typed is written into the head as text, by one escape for all six places', () => {
    expect(noteProblems(section(PLAN, /^### F\.4 /).lines)).toEqual([]);
  });

  it("the plan's project.test.ts tests it on the special wording, and Task 1.15 gives it a legal page", () => {
    expect(testProblems(PLAN)).toEqual([]);
  });
});

describe('renderDocument, where it is written', () => {
  it('the reference, written by hand from the skeleton of F.4, writes the six places as text', () => {
    expect(documentProblems(renderDocumentOf(REFERENCE), WORDINGS)).toEqual([]);
  });

  it('the reference leaves out what a page was not given, as the skeleton of F.4 says: a description, a picture and a block of JSON', () => {
    // A legal page is given none of the three (N.2). Each is written only when there is one.
    const page = { ...pageWith(ORDINARY[0], ORDINARY[0], ORDINARY[1]), description: '', og: undefined, structuredData: undefined };
    const bare = renderDocumentOf(REFERENCE)(renderWith(ORDINARY[0]), page);
    for (const tag of ['name="description"', 'og:description', 'og:image', 'application/ld+json']) expect(bare).not.toContain(tag);
  });

  it.skipIf(!HAS_RENDER_DOCUMENT)('the renderDocument of src/site/generator/render.tsx writes the six places as text', () => {
    expect(documentProblems(renderDocumentOf(readFileSync(join(ROOT, FILE), 'utf8')), WORDINGS)).toEqual([]);
  });

  it.runIf(!HAS_RENDER_DOCUMENT)('NOT RUN: the renderDocument of src/site/generator/render.tsx, because the repository has none yet', () => {
    console.warn('NOT RUN: renderDocument of src/site/generator/render.tsx. The note of F.4 and the reference are what is read.');
  });
});

// What follows proves that each reading of a page can fail, as vision.md asks of every check. Each fault is put into
// a scratch copy of the reference, so nothing committed is touched. The first is the head as issue #94 found F.4
// leaving it to a builder: F.4 gave no rule, so a value went in as it was typed. The others put one fault at a time
// into the reference as it is, to show that the reading sees each of the six places on its own.

/** A scratch copy of the reference with edits applied, as `edited` applies them: a line is found by what it includes, and must be the only one. */
const referenceWith = (edits: Edit[]): string => edited(REFERENCE.split('\n'), edits).join('\n');

/** What `renderDocument` did to a typed value while F.4 gave no rule. */
const AS_TYPED: Edit = { from: /^const written = /, to: 'const written = (value: string): string => value;' };

/** The name of the issue, written as typed into a head whose description has nothing to escape. */
const PIZZAS_AS_TYPED = [
  'the name of the issue: The title is "We sell 24\\" pizzas", and not the title as entities: "We sell 24&quot; pizzas".',
  'the name of the issue: The content of the name of the site is "We sell 24", and not the name of the site as entities: "We sell 24&quot; pizzas".',
  'the name of the issue: The content of the title is "We sell 24", and not the title as entities: "We sell 24&quot; pizzas".',
  'the name of the issue: The content of the alt of the picture is "We sell 24", and not the alt of the picture as entities: "We sell 24&quot; pizzas".',
];

describe('the same reading on a scratch copy of the reference with a fault put in', () => {
  it('reports the head as issue #94 found F.4 leaving it to a builder, on the special wording of B.5: every place holds the value as it was typed', () => {
    const found = documentProblems(renderDocumentOf(referenceWith([AS_TYPED])), [WORDINGS[0]!]);
    expect(found).toEqual([
      'the special wording of B.5: The page holds a "<b>" tag: a visitor typed it, and it is markup.',
      'the special wording of B.5: The page holds 9 "</script>", and the same page holds 3 when nothing typed has one.',
      `the special wording of B.5: The title holds "<": ${show(SPECIAL_NAME)}.`,
      `the special wording of B.5: The content of the description is "", and not the description as entities: ${show(escaped(SPECIAL_LINE))}.`,
      `the special wording of B.5: The content of the name of the site is "", and not the name of the site as entities: ${show(escaped(SPECIAL_NAME))}.`,
      `the special wording of B.5: The content of the title is "", and not the title as entities: ${show(escaped(SPECIAL_NAME))}.`,
      `the special wording of B.5: The content of the description is "", and not the description as entities: ${show(escaped(SPECIAL_LINE))}.`,
      `the special wording of B.5: The content of the alt of the picture is "", and not the alt of the picture as entities: ${show(escaped(SPECIAL_NAME))}.`,
    ]);
  });

  it('reports it on the name of the issue: the quote ends the content of three attributes, and the title is not as entities', () => {
    expect(documentProblems(renderDocumentOf(referenceWith([AS_TYPED])), [WORDINGS[1]!])).toEqual(PIZZAS_AS_TYPED);
  });

  it('reports it on a name written to put markup into the head: its tag stands in the head, where it was typed', () => {
    const found = documentProblems(renderDocumentOf(referenceWith([AS_TYPED])), [WORDINGS[2]!]);
    const what = 'a name written to put markup into the head';
    expect(found).toEqual([
      `${what}: The title holds "<": ${show(CRAFTED)}.`,
      `${what}: The content of the name of the site is "", and not the name of the site as entities: ${show(escaped(CRAFTED))}.`,
      `${what}: The content of the title is "", and not the title as entities: ${show(escaped(CRAFTED))}.`,
      `${what}: The content of the alt of the picture is "", and not the alt of the picture as entities: ${show(escaped(CRAFTED))}.`,
    ]);
    // The check looked: the tag the visitor typed is in the head of the page, as a tag.
    expect(pageFrom(renderDocumentOf(referenceWith([AS_TYPED])), CRAFTED, CRAFTED, 'Fresh every day.')).toContain('<meta http-equiv=refresh ');
    expect(pageFrom(renderDocumentOf(REFERENCE), CRAFTED, CRAFTED, 'Fresh every day.')).not.toContain('<meta http-equiv=');
  });

  // One place at a time from here. The special wording holds "<b>" and "</script>" in its name and in its tagline, so
  // wherever one of them is written as typed the page holds a tag and one script more: two lines are reported for
  // it, and one line for each of the other two wordings.
  const AS_MARKUP = [
    'the special wording of B.5: The page holds a "<b>" tag: a visitor typed it, and it is markup.',
    'the special wording of B.5: The page holds 4 "</script>", and the same page holds 3 when nothing typed has one.',
  ];

  it('reports the title written as typed, where the other five places are as entities', () => {
    const found = documentProblems(renderDocumentOf(referenceWith([{ from: "'  <title>' + written(page.title) + '</title>',", to: "'  <title>' + page.title + '</title>'," }])), WORDINGS);
    expect(found).toEqual([
      ...AS_MARKUP,
      `the special wording of B.5: The title holds "<": ${show(SPECIAL_NAME)}.`,
      'the name of the issue: The title is "We sell 24\\" pizzas", and not the title as entities: "We sell 24&quot; pizzas".',
      `a name written to put markup into the head: The title holds "<": ${show(CRAFTED)}.`,
    ]);
  });

  /** What is reported when `what` alone, of the five places that hold the name or the title, is written as typed. */
  const notEntities = (what: string): string[] => [
    ...AS_MARKUP,
    `the special wording of B.5: The content of ${what} is "", and not ${what} as entities: ${show(escaped(SPECIAL_NAME))}.`,
    `the name of the issue: The content of ${what} is "We sell 24", and not ${what} as entities: "We sell 24&quot; pizzas".`,
    `a name written to put markup into the head: The content of ${what} is "", and not ${what} as entities: ${show(escaped(CRAFTED))}.`,
  ];
  const descriptionAsTyped = (what: string): string[] => [
    ...AS_MARKUP,
    `the special wording of B.5: The content of ${what} is "", and not ${what} as entities: ${show(escaped(SPECIAL_LINE))}.`,
  ];
  const onePlace: [fault: Edit, what: string, reported: string[]][] = [
    [{ from: "page.description ? tag('name=\"description\"', written(page.description)) : '',", to: "page.description ? tag('name=\"description\"', page.description) : ''," }, 'the description', descriptionAsTyped('the description')],
    [{ from: "tag('property=\"og:site_name\"', written(name)),", to: "tag('property=\"og:site_name\"', name)," }, 'the name of the site', notEntities('the name of the site')],
    [{ from: "tag('property=\"og:title\"', written(page.title)),", to: "tag('property=\"og:title\"', page.title)," }, 'the title in og:title', notEntities('the title')],
    [{ from: "page.description ? tag('property=\"og:description\"', written(page.description)) : '',", to: "page.description ? tag('property=\"og:description\"', page.description) : ''," }, 'the description in og:description', descriptionAsTyped('the description')],
    [{ from: "page.og ? tag('property=\"og:image:alt\"', written(page.og.alt)) : '',", to: "page.og ? tag('property=\"og:image:alt\"', page.og.alt) : ''," }, 'the alt of the picture', notEntities('the alt of the picture')],
  ];
  for (const [fault, what, reported] of onePlace) {
    it(`reports ${what} written as typed, where the other five places are as entities`, () => {
      expect(documentProblems(renderDocumentOf(referenceWith([fault])), WORDINGS)).toEqual(reported);
    });
  }

  it('reports an escape that leaves the quote out: the content of every attribute is cut at the quote of the issue', () => {
    expect(documentProblems(renderDocumentOf(referenceWith([{ from: /^const written = /, to: (line: string) => line.replace('/[&<>"]/g', '/[&<>]/g') }])), [WORDINGS[1]!])).toEqual(PIZZAS_AS_TYPED);
  });

  it('reads the escape from another file of the project, as the real file may: it passes as the note asks, and is reported as typed', () => {
    // The real render.tsx imports the project's own files. head.ts is one the plan gives the generator (Task 1.11,
    // and Task 1.15 adds to it), so the escape may live there: a copy of the project imports it from `./head`.
    const importing = (escape: string): (() => RenderDocument) => {
      const project = scratchProject();
      const render = put(project, 'src/site/generator/render.tsx', referenceWith([{ from: /^const written = /, to: "import { written } from './head';" }]));
      put(project, 'src/site/generator/head.ts', `export const written = ${escape};\n`);
      return (): RenderDocument => renderDocumentOf(readFileSync(render, 'utf8'), project);
    };
    const asTheNoteAsks = importing(
      '(value: string): string => value.replace(/[&<>"]/g, (c) => ({ \'&\': \'&amp;\', \'<\': \'&lt;\', \'>\': \'&gt;\', \'"\': \'&quot;\' })[c]!)',
    );
    expect(documentProblems(asTheNoteAsks(), WORDINGS)).toEqual([]);
    expect(documentProblems(importing('(value: string): string => value')(), [WORDINGS[1]!])).toEqual(PIZZAS_AS_TYPED);
  });
});

// What follows is issue #116. From the day Task 1.8 puts the real file on disk, the reading above runs it, and `run`
// has to run what the file imports. F.4 says `renderDocument` uses `iconSymbols` from `../icons`, and written from
// F.4's skeleton it needs the fonts, the theme and the colour roles as well. Each of those modules is built with
// `import.meta.glob`, which a script may not hold, and `run` gives a module a script's body. After Task 1.15 the file
// imports `./legal/pages`, which reads its four texts and the licence of the icons with `?raw`: endings `run` did not
// look for. That module imports in its turn (`./fields`, `./index`), and `run` looked for what a module imports next
// to the file it was first given, not next to the module that asks. So on the file the plan says each task makes, the
// reading stopped on the file's first import.
//
// What is run here is that file, in a scratch copy of the project that holds the library of Task 1.6 and, from Task
// 1.15, the legal pages, each as the plan gives it (plan-files-under-src-site.ts). The three modules F.1 imports to
// draw the body stay stand-ins, as above.

describe('what the file of Task 1.8 imports, as the real render.tsx does', () => {
  /** A scratch copy of the project with the library of Task 1.6 as the plan gives it, with the legal pages of Task 1.15 from `step` 1.15, and with `render.tsx` as `step` leaves it. */
  function projectAs(step: Step): string {
    const project = scratchProject();
    writeLibrary(project);
    if (step === '1.15') writeLegalPages(project);
    put(project, FILE, renderFile(step));
    return project;
  }

  it('runs the icons, the fonts and the themes of Task 1.6, each a module built with import.meta.glob', () => {
    expect(documentProblems(renderDocumentOf(renderFile('1.8'), projectAs('1.8')), WORDINGS)).toEqual([]);
  });

  it("runs a `?raw` import of a file of any ending, as the legal pages of Task 1.15 read their texts and the licence of the icons", () => {
    // The reference, with the one import Task 1.15 adds to the file. The module it asks for is the smallest that reads
    // two files as text: one whose ending is ".html", and one with no ending at all.
    const project = scratchProject();
    writeLibrary(project);
    put(
      project,
      'src/site/generator/legal/pages.ts',
      [
        "import accessibility from './accessibility.html?raw';",
        "import notice from '../../icons/LICENSE?raw';",
        '',
        '/** A stand-in: it reads a text and the licence as text, and gives the wording back as it was. */',
        'export function appendLegalLinks(design: unknown, content: unknown): unknown {',
        '  return accessibility.length && notice.length ? content : content;',
        '}',
        '',
      ].join('\n'),
    );
    put(project, 'src/site/generator/legal/accessibility.html', '<p>The accessibility statement.</p>\n');
    expect(documentProblems(renderDocumentOf(referenceWith(WITH_LEGAL_LINKS), project), WORDINGS)).toEqual([]);
  });

  it('runs the same file as Task 1.15 leaves it, with the legal pages as the plan gives them', () => {
    expect(documentProblems(renderDocumentOf(renderFile('1.15'), projectAs('1.15')), WORDINGS)).toEqual([]);
  });

  it('reports the head as issue #94 found it, on a scratch copy of the file as Task 1.15 leaves it with the fault put in', () => {
    // The same fault as above, in the file that imports what the real one does: every place holds the value as typed.
    const asTyped = edited(renderFile('1.15').split('\n'), [AS_TYPED]).join('\n');
    const found = documentProblems(renderDocumentOf(asTyped, projectAs('1.15')), WORDINGS);
    // What the reference with the fault reports, which the tests above hold to their lines.
    expect(found).toEqual(documentProblems(renderDocumentOf(referenceWith([AS_TYPED])), WORDINGS));
    expect(found).not.toEqual([]);
    expect(found[0]).toBe('the special wording of B.5: The page holds a "<b>" tag: a visitor typed it, and it is markup.');
  });
});

// What follows proves that each reading of the plan can fail. Each fault is put into a scratch copy of the plan with
// `edited` from tests/unit/plan-read.ts, which refuses a line that is not there exactly once. The plan's own text is
// never touched. The first of each list is the plan as issue #94 found it, on `main` at 2906f04.

/** The note of F.4, by the words `edited` finds its line by. */
const NOTE = '- **Every value a visitor typed is written into the head as text, never as markup.**';
/** The test of the head in the plan's project.test.ts: its first line, by which `edited` finds it, up to the line `});`. */
const HEAD = "it('writes what the visitor typed into the head of a page as text, never as markup', async () => {";

/** The notes of F.4 in a scratch copy of the plan. */
const notesOf = (copy: Plan): string[] => section(copy, /^### F\.4 /).lines;

describe('the same reading of F.4 on a scratch copy of the plan with a fault put in', () => {
  it('reports F.4 as issue #94 found it: no note on typed text in the head', () => {
    expect(noteProblems(notesOf(edited(PLAN, [{ from: NOTE, to: '' }])))).toEqual([
      'Appendix F.4 has no note on how a value a visitor typed is written into the head: none of its 7 notes speaks of one.',
    ]);
  });

  const faults: [fault: Edit, what: string, reported: string][] = [
    [
      { from: NOTE, to: (line) => line.replace('`og:description` and `og:image:alt`', '`og:description` and `og:image:url`') },
      'a note that leaves the alt of the picture out of the places',
      'The note of F.4 on typed text in the head does not say `og:image:alt` among the places.',
    ],
    [
      { from: NOTE, to: (line) => line.replace('writes all six through one escape', 'writes each through an escape of its own') },
      'a note that gives each place an escape of its own',
      'The note of F.4 on typed text in the head does not say that one escape writes all six places.',
    ],
    [
      { from: NOTE, to: (line) => line.replace('one escape, and nothing else writes them', 'one escape') },
      'a note that lets something else write them',
      'The note of F.4 on typed text in the head does not say that nothing else writes them.',
    ],
    [
      { from: NOTE, to: (line) => line.replace('in `<title>` and in the `content` of an attribute, ', '') },
      'a note that does not say where',
      'The note of F.4 on typed text in the head does not say where: in `<title>` and in the `content` of an attribute.',
    ],
    [
      { from: NOTE, to: (line) => line.replace('`&`, `<`, `>` and `"` are written as entities', '`&`, `<` and `>` are written as entities') },
      'a note that leaves the quote out of the four characters',
      'The note of F.4 on typed text in the head does not say that `&`, `<`, `>` and `"` are written as entities.',
    ],
    [
      { from: NOTE, to: (line) => line.replace(' The test of Task 1.11 that reads the head runs on the special wording of B.5, whose every text holds these characters.', '') },
      'a note that lets the test of Task 1.11 run on the ordinary wording alone',
      'The note of F.4 on typed text in the head does not say that the test of Task 1.11 runs on the special wording of B.5.',
    ],
  ];
  for (const [fault, what, reported] of faults) {
    it(`reports ${what}`, () => {
      // The fault is a change of the note, so the note is still found, and one thing alone is not said.
      expect(noteProblems(notesOf(edited(PLAN, [fault])))).toEqual([reported]);
    });
  }
});

describe("the same reading of the plan's project.test.ts and of Task 1.15 on a scratch copy of the plan with a fault put in", () => {
  it("reports the plan's project.test.ts as issue #94 found it: no test of the head", () => {
    // The file with one test fewer: the fault takes the test of the head out. The number is read from the plan, so that a
    // test added to the file (issue #24 added one) does not break this.
    const left = testsOf(block(PLAN, /^### Task 1\.11: /, PROJECT_TEST)).length - 1;
    expect(testProblems(edited(PLAN, [{ from: HEAD, until: '});', to: '' }]))).toEqual([
      `tests/generated/project.test.ts has no test of what a visitor typed into the head: none of its ${left} tests is named for it.`,
    ]);
  });

  // Each fault takes one reading out of the test of the head. One line is reported, and nothing else.
  const doesNotRead = (what: string): string => `The test of the head does not read ${what}: ${HEAD}`;
  const faults: [fault: Edit, what: string, reported: string][] = [
    [{ from: "const input = projectInput('special');", to: 'const input = projectInput();' }, 'the ordinary wording', doesNotRead('the special wording of B.5')],
    [
      { from: 'generateProject({ ...input, ogImage: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) })', to: 'generateProject(input)' },
      'no picture',
      doesNotRead('a picture, so that the alt of the picture is written'),
    ],
    [{ from: "expect(html, `${path}: a tag a visitor typed`).not.toContain('<b>');", to: '' }, 'no check for "<b>"', doesNotRead('that the page holds no tag a visitor typed')],
    [{ from: /expect\(html\.match\(\/<\\\/script>\/g\), /, to: '' }, 'no count of the scripts', doesNotRead('as many scripts as the page holds on the ordinary wording')],
    [{ from: "expect(shown, `${path}: the title`).not.toContain('<');", to: '' }, 'no check for "<" in the title', doesNotRead('that the title holds no "<"')],
    [
      { from: "if (alt) typed.push(['property=\"og:image:alt\"', alt]);", to: '' },
      'no reading of og:image:alt',
      'The test of the head does not read the content of property="og:image:alt": ' + HEAD,
    ],
  ];
  for (const [fault, what, reported] of faults) {
    it(`reports a test of the head with ${what}`, () => {
      expect(testProblems(edited(PLAN, [fault]))).toEqual([reported]);
    });
  }

  it('reports Task 1.15 when it leaves the legal pages out of the test of the head', () => {
    const added = ' The test "writes what the visitor typed into the head';
    const found = testProblems(
      edited(PLAN, [
        { from: new RegExp(added), to: (line) => line.slice(0, line.indexOf(added)) },
        { from: 'pages.push(...LEGAL_PAGES.map(', to: '' },
      ]),
    );
    expect(found).toEqual(['Task 1.15 does not give the test of the head the legal pages to read: it does not add the pages of LEGAL_PAGES to the test it names.']);
  });
});
