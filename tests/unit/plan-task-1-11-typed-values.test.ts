import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Content, SiteContent } from '../../src/site/spec/content';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { expand, validateContent } from '../../src/site/spec/validate';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import * as schema from '../../src/site/spec/schema';

/**
 * Issue #70. The generator of Task 1.11 writes what a visitor typed into files that the client site's Worker runs,
 * and the plan gave no rule for how.
 *
 * - `site.config.js` is the template of G.3, and the plan's one filler, `replaceAll`, puts a value in as it was typed.
 *   A double quote or a line break in it makes the file no script at all, so the Worker does not load: the form
 *   answers nothing. A value written to be code runs when the Worker loads.
 * - `src/index.js` is pushed as the kit's file is, and that holds the business's name twice inside a template literal.
 *   The kit's check reports both as blanks still to fill, and nothing says how. A backtick in a name ends the literal.
 * - `src/emails.js` holds the content's wording, and the plan gives neither code nor a rule.
 *
 * Nothing stops a visitor from typing any of it: `validateContent` passes each character in every text field, as
 * issue #50 decided, and it must keep doing so. A business may use a quote.
 *
 * Task 1.11 is not built yet, so the plan is what is held to it. The generator does not exist on disk, so this takes
 * from the plan the two pieces that write a Worker file, and runs them as the plan runs them: the template, and the
 * one line of G.2 that pushes the file into the project, among G.2's own helpers. Node then loads the file as the
 * Worker loads it. The kit's Worker is read and never changed. `src/emails.js` is written by code the plan does not
 * give, so that file is held to the plan's words only, and reported as not run.
 *
 * Last, each check is given the fault of the issue on its own, so that none can pass by looking at nothing.
 *
 * A section of the plan is found by its heading, and a file by the line that names it, never by line number, so that
 * editing the plan does not break this.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const KIT = join(ROOT, 'Website Redesign Kit', 'starter');

/** One of the kit's text files, with LF line endings. */
const kitText = (path: string): string => readFileSync(join(KIT, path), 'utf8').replaceAll('\r\n', '\n');

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** One section of the plan: from a heading to the next heading of the same or a higher level. */
function section(heading: RegExp): string[] {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  return PLAN.slice(start, end === -1 ? undefined : end);
}

/** A fenced block of a run of lines: what language it names, what is inside it, and the nearest line above that says something. */
type Block = { lang: string; body: string[]; before: string };

function blocks(lines: string[]): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < lines.length && !lines[close]!.startsWith(open[1]!); close++) body.push(lines[close]!);
    if (close === lines.length) throw new Error(`A code block of plan.md is not closed: ${lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, before: above === -1 ? '' : lines[above]! });
    at = close;
  }
  return out;
}

/** The words of a run of lines: what stands outside every fenced block. */
function prose(lines: string[]): string[] {
  const out: string[] = [];
  let inside = false;
  for (const line of lines) {
    if (/^(`{3,}|~{3,})/.test(line)) inside = !inside;
    else if (!inside) out.push(line);
  }
  return out;
}

/** The block of a run of lines whose line above names a file, as a file's text. */
const fileUnder = (lines: string[], file: string): string[] =>
  blocks(lines).find((one) => one.before.includes(`\`${file}\``))?.body ?? [];

// What a visitor may type. Each is within the limit of its rule.

/** The seven characters the issue names, each in a wording a business may type. */
const AWKWARD: [what: string, value: string][] = [
  ['a double quote', 'We sell 24" pizzas'],
  ['a backslash', 'C:\\repairs and \\painting'],
  ['a line break', 'Fresh every day.\nOpen at seven.'],
  ['a backtick', 'The `no-surprises` painters'],
  ['${', "Don't pay ${until} it's done"],
  ['<b>', 'Reliable <b>and</b> friendly'],
  ['</script>', 'Reliable </script> friendly'],
];
const SEVEN = ['"', '\\', '\n', '`', '${', '<b>', '</script>'];
const holds = (value: string): string[] => SEVEN.filter((one) => value.includes(one));
/** All seven in one business name, in 54 characters where the rule allows 60. */
const ALL_SEVEN = '"Back\\slash\n`Lash` ${<b>Bakery</b>} </script> and more';

/**
 * An email address written to be code. It is 102 characters, where the rule allows 120. In the template of G.3 it
 * closes the quotes, calls a function that replaces `fetch` with one that keeps the `Authorization` header of every
 * call and then passes the call on, so the site keeps working, and opens the quotes again. The sending key is in that
 * header, as the kit's `sendEmail` puts it there. A module is strict mode code, so it names nothing it has not been
 * given: an undeclared name would stop it before it did its work.
 */
const CRAFTED_EMAIL = '"+((g,f)=>g.fetch=(u,o)=>(g.__typedKey=o.headers.Authorization,f(u,o)))(globalThis,globalThis.fetch)+"';

/** The four typed values that reach `site.config.js`, as an ordinary wording has them. Nothing else is set. */
const ORDINARY: SiteContent = {
  businessName: 'Northside Home Services',
  tagline: 'Done well, every time.',
  phone: '416 555 0134',
  email: 'hello@northside.example',
  address: { line1: '12 Main Street', city: 'Northside' },
};
/** A design with one section, so the wording is checked for what it is and nothing more is needed. */
const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'faq', type: 'faq', layout: 1 }] };
const wording = (site: SiteContent): Content => ({
  site,
  sections: {
    faq: {
      heading: 'Questions',
      items: [
        { question: 'Do you call first?', answer: 'Yes.' },
        { question: 'How long does it take?', answer: 'A day.' },
        { question: 'What does it cost?', answer: 'It depends.' },
      ],
    },
  },
});
/** What the generator is given beside the wording. None of it is typed by a visitor. */
const GIVEN = { slug: 'northside-home-services', domain: 'https://northside.example', timeZone: 'America/Toronto' };
const input: typeof GIVEN = GIVEN;

// The plan's code, as functions this test can call.

/** TypeScript as JavaScript, with nothing else changed. */
const transpile = (source: string): string =>
  ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

/** Runs a module of JavaScript made from a block of the plan, and returns what it exports. `require` is given by the caller. */
function run(source: string, require: (id: string) => unknown = () => { throw new Error('It needs nothing from another file.'); }): Record<string, unknown> {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', transpile(source))(module.exports, require);
  return module.exports;
}

const G2_BLOCK = blocks(section(/^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
if (!G2_BLOCK) throw new Error('plan.md gives no generateProject under Appendix G.2.');
const G2: Block = G2_BLOCK;

/** What G.2 declares before `generateProject`, without its imports: its types and its helpers, as the plan gives them. */
const HELPERS = G2.body
  .slice(0, G2.body.findIndex((line) => line.startsWith('export async function generateProject(')))
  .filter((line) => !line.startsWith('import '));

/** The one line of G.2 that pushes a file into the project, as the plan has it. */
function lineWriting(path: string): string {
  const line = G2.body.find((one) => new RegExp(`^\\s*files\\.push\\(\\{ path: '${path.replaceAll('.', String.raw`\.`)}',`).test(one));
  if (!line) throw new Error(`plan.md's Appendix G.2 does not write ${path}.`);
  return line;
}

/** The line of G.2 that writes one file, as a function among G.2's helpers. Its parameters are named as the plan names them. */
const writeFunction = (path: string, name: string, template: string): string[] => [
  `/** The line of G.2 that writes ${path}, run as the plan runs it. */`,
  `export function ${name}(${template}: string, site: GenerateInput['content']['site'], input: GenerateInput): string {`,
  '  const files: ProjectFile[] = [];',
  lineWriting(path),
  '  return String(files[0]!.data);',
  '}',
];

/** Whether G.2 gives the code of a helper. */
const defined = (name: string): boolean => new RegExp(`\\bfunction ${name}\\(|\\b(?:const|let) ${name} =`).test(HELPERS.join('\n'));

/**
 * What G.3 says of `fillSiteConfig` when the plan gives no code for it: it fills the template, a value the client did
 * not give is left empty, and a marker is an empty string when the value is set. G.2's one filler is `replaceAll`.
 */
const FILL_SITE_CONFIG_AS_G3_DESCRIBES_IT = `
const fillSiteConfig = (template: string, site: GenerateInput['content']['site'], input: GenerateInput): string =>
  replaceAll(template, {
    businessName: site.businessName,
    tagline: site.tagline ?? '',
    phone: site.phone ?? '',
    emailMarker: '',
    email: site.email ?? '',
    websiteMarker: '',
    website: input.domain,
    timeZoneMarker: '',
    timeZone: input.timeZone ?? '',
  });`;

/** The template of `site.config.js`, from G.3. */
const SITE_CONFIG_TEMPLATE = blocks(section(/^### G\.3 /)).find((one) => one.lang === 'js' && one.body.includes('export default {'));
if (!SITE_CONFIG_TEMPLATE) throw new Error('plan.md gives no site.config.js under Appendix G.3.');
const siteConfigTemplate = `${SITE_CONFIG_TEMPLATE.body.join('\n')}\n`;

const plan = run([
  ...HELPERS,
  ...(defined('fillSiteConfig') ? [] : [FILL_SITE_CONFIG_AS_G3_DESCRIBES_IT]),
  ...writeFunction('site.config.js', 'writeSiteConfig', 'siteConfig'),
  ...writeFunction('src/index.js', 'writeWorkerIndex', 'workerIndex'),
].join('\n')) as {
  writeSiteConfig(template: string, site: SiteContent, given: typeof GIVEN): string;
  writeWorkerIndex(template: string, site: SiteContent, given: typeof GIVEN): string;
};

// The kit's Worker, and what the plan makes of its 404 page.

/** The blank the kit writes for the business's name, in `src/index.js` twice. */
const KIT_BLANK = '{{business_name}}';
const KIT_INDEX = kitText('src/index.js');
const KIT_PAGE = 'const NOT_FOUND_PAGE = `';
const NOT_FOUND_PAGE = blocks(section(/^## Appendix H: /)).find((one) => one.lang === 'js' && one.body.some((line) => line.startsWith('const NOT_FOUND_PAGE = ')));

/**
 * What the plan gives for `src/index.js` of a client site. Appendix H says the port starts as a copy of the kit's
 * file, so that is what the plan gives when it says nothing more about its 404 page.
 *
 * When Appendix H gives the page in pieces, the kit's template literal is cut where its two blanks stand, as the plan
 * says to cut it, and the plan's lines take the place of the kit's. The kit's text is never changed: the copy is in a
 * scratch folder.
 */
function workerIndexTemplate(): { text: string; page: 'the kit’s page' | 'the plan’s pieces' } {
  if (!NOT_FOUND_PAGE) return { text: KIT_INDEX, page: 'the kit’s page' };
  const at = KIT_INDEX.indexOf(KIT_PAGE);
  const pieces = KIT_INDEX.slice(at + KIT_PAGE.length, KIT_INDEX.lastIndexOf('`;')).split(KIT_BLANK);
  if (at === -1 || pieces.length !== 3) throw new Error('The kit’s src/index.js no longer holds its 404 page in one template literal with two blanks.');
  const names = ['NOT_FOUND_HEAD', 'NOT_FOUND_BODY', 'NOT_FOUND_FOOT'];
  const literals = names.map((name, at) => `const ${name} = \`${pieces[at]}\`;`).join('\n');
  return { text: `${KIT_INDEX.slice(0, at)}${literals}\n${NOT_FOUND_PAGE.body.join('\n')}\n`, page: 'the plan’s pieces' };
}

/** Every blank a text still holds, by name. The kit's blank is `{{business_name}}`; the plan's are `{{businessName}}`. */
const blanksIn = (text: string): string[] => [...text.matchAll(/\{\{([a-zA-Z_]+)\}\}/g)].map((m) => m[1]!);

/** What a browser shows for a page: the tags gone, and the five characters a page writes as entities put back. */
const shownBy = (html: string): string =>
  html.replace(/<[^>]+>/g, '').replace(/&(lt|gt|amp|apos|quot|#39);/g, (whole, name: string) => ({ lt: '<', gt: '>', amp: '&', apos: "'", quot: '"', '#39': "'" })[name] ?? whole);

// The scratch folders. Every file is written in one, and each is removed after the test.

/**
 * Loads one file the way the Worker loads `site.config.js`: as an ES module. It says what became of it.
 * Nothing is sent anywhere: `fetch` is a stand-in before the file is loaded, and it answers as the sending service does.
 */
const LOAD_CONFIG = `
import { pathToFileURL } from 'node:url';
const said = { error: null, config: null, ran: null, key: null };
globalThis.fetch = async () => new Response('{"id":"ok"}', { status: 200 });
try {
  said.config = (await import(pathToFileURL(process.argv[2]).href)).default;
} catch (error) {
  said.error = String(error?.message ?? error);
}
// The one call the kit's sendEmail makes, after the file is loaded. The key is made up.
await fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: { Authorization: 'Bearer test-not-a-real-key', 'Content-Type': 'application/json' },
  body: '{}',
});
said.ran = globalThis.__typed ?? null;
said.key = globalThis.__typedKey ?? null;
console.log(JSON.stringify(said));
`;

/** Loads `src/index.js` of a project the way Cloudflare loads a Worker, then asks it for a page that is not there. */
const LOAD_WORKER = `
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const said = { error: null, status: null, html: null, ran: null };
globalThis.fetch = async () => new Response('{"id":"ok"}', { status: 200 });
try {
  const worker = (await import(pathToFileURL(join(process.argv[2], 'src', 'index.js')).href)).default;
  const page = await worker.fetch(new Request('http://site.test/nope'), {});
  said.status = page.status;
  said.html = await page.text();
} catch (error) {
  said.error = String(error?.message ?? error);
}
said.ran = globalThis.__typed ?? null;
console.log(JSON.stringify(said));
`;

const FOLDERS: string[] = [];

/** A new folder in the scratch area, which Node treats as ES modules. */
function scratch(): string {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'typed-values-'));
  FOLDERS.push(folder);
  writeFileSync(join(folder, 'package.json'), '{"type":"module"}\n');
  return folder;
}

/** A file of a scratch folder, written from its text. Its path. */
function put(folder: string, path: string, text: string): string {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
  return join(folder, path);
}

/** `node --check` on a file: what Node says when it is no script, or null when it is one. */
function notAScript(file: string): string | null {
  const ran = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (ran.status === 0) return null;
  return ran.stderr.split('\n').find((line) => line.includes('SyntaxError'))?.trim() ?? ran.stderr.trim();
}

/** A Node process that prints one line of JSON, and what it said. */
function nodeSays(script: string, ...args: string[]): Record<string, unknown> {
  const ran = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  if (ran.status !== 0) throw new Error(`Node did not finish ${script}:\n${ran.stdout}${ran.stderr}`);
  return JSON.parse(ran.stdout.trim().split('\n').at(-1) ?? '{}') as Record<string, unknown>;
}

/** A Worker folder with `src/index.js` as given, and the kit's `inquiry.js`, `emails.js` and `pricing.js` beside it: the port of Appendix H starts from them. */
function workerFolder(text: string): string {
  const folder = scratch();
  put(folder, 'src/index.js', text);
  for (const path of ['src/inquiry.js', 'src/emails.js', 'public/pricing.js']) put(folder, path, kitText(path));
  return folder;
}

let probe = '';
beforeAll(() => {
  probe = scratch();
  writeFileSync(join(probe, 'load-config.mjs'), LOAD_CONFIG);
  writeFileSync(join(probe, 'load-worker.mjs'), LOAD_WORKER);
});
afterAll(() => {
  for (const folder of FOLDERS) rmSync(folder, { recursive: true, force: true });
});

type Config = { business: Record<string, unknown> };
type Loaded = { error: string | null; config: Config | null; ran: unknown; key: unknown };
type Page = { error: string | null; status: number | null; html: string | null; ran: unknown };

/** `site.config.js` as the plan writes it for `site`, in a scratch folder. */
const siteConfigFor = (site: SiteContent): string => {
  const text = plan.writeSiteConfig(siteConfigTemplate, site, input);
  return put(scratch(), 'site.config.js', text);
};
/** Loads a `site.config.js` as the Worker loads it. */
const loadConfig = (file: string): Loaded => nodeSays(join(probe, 'load-config.mjs'), file) as unknown as Loaded;
/** Loads a Worker and asks it for a page that is not there. */
const loadWorker = (folder: string): Page => nodeSays(join(probe, 'load-worker.mjs'), folder) as unknown as Page;

describe('nothing stops a visitor from typing any of it, and nothing may', () => {
  it('validateContent passes each of the seven characters in a text field, and the email address written to be code', () => {
    for (const [what, value] of AWKWARD) {
      expect(validateContent(wording({ ...ORDINARY, tagline: value }), design), what).toEqual([]);
      expect(validateContent(wording({ ...ORDINARY, businessName: value }), design), what).toEqual([]);
    }
    expect(CRAFTED_EMAIL.length).toBeLessThanOrEqual(120);
    expect(validateContent(wording({ ...ORDINARY, email: CRAFTED_EMAIL }), design)).toEqual([]);
    expect(validateContent(wording({ ...ORDINARY, businessName: ALL_SEVEN, tagline: ALL_SEVEN }), design)).toEqual([]);
  });
});

describe('site.config.js, as the plan writes it', () => {
  it('is a script for an ordinary wording, and gives each value back as it was typed', () => {
    const file = siteConfigFor(ORDINARY);
    expect(notAScript(file)).toBeNull();
    expect(loadConfig(file)).toMatchObject({
      error: null,
      ran: null,
      key: null,
      config: {
        business: { name: ORDINARY.businessName, tagline: ORDINARY.tagline, phone: ORDINARY.phone, email: ORDINARY.email },
      },
    });
  });

  it('is a script when the name, the tagline or the phone holds a double quote, a backslash or a line break', () => {
    for (const [what, value] of AWKWARD.slice(0, 3)) {
      for (const field of ['businessName', 'tagline', 'phone'] as const) {
        expect(notAScript(siteConfigFor({ ...ORDINARY, [field]: value })), `${what} in ${field}`).toBeNull();
      }
    }
  });

  it('gives back each typed value as it was typed, with all seven characters in it', () => {
    const said = loadConfig(siteConfigFor({ ...ORDINARY, businessName: ALL_SEVEN, tagline: ALL_SEVEN }));
    expect(said.error).toBeNull();
    expect(said.config?.business).toMatchObject({ name: ALL_SEVEN, tagline: ALL_SEVEN });
  });

  it('runs nothing when an email address is written to be code, and the sending key stays where only the sending service reads it', () => {
    const said = loadConfig(siteConfigFor({ ...ORDINARY, email: CRAFTED_EMAIL }));
    // The file loads. Nothing may have run while it did, and the key may not have been kept.
    expect(said.error).toBeNull();
    expect(said.ran, 'code ran while the Worker loaded').toBeNull();
    // The crafted value keeps the header that carries the key, as the kit's sendEmail writes it.
    expect(said.key, 'the sending key was read').toBeNull();
    expect(said.config?.business).toMatchObject({ email: CRAFTED_EMAIL });
  });
});

describe('the 404 page of src/index.js, as the plan ships it', () => {
  it('ships with no blank left in it', () => {
    const { text, page } = workerIndexTemplate();
    expect(blanksIn(plan.writeWorkerIndex(text, ORDINARY, input)), `404 page: ${page}`).toEqual([]);
  });

  it('is a script for any business name, and the Worker loads and shows the name as text', () => {
    const { text } = workerIndexTemplate();
    for (const [what, value] of AWKWARD) {
      const folder = workerFolder(plan.writeWorkerIndex(text, { ...ORDINARY, businessName: value }, input));
      expect(notAScript(join(folder, 'src', 'index.js')), `${what}: as a script`).toBeNull();
      const said = loadWorker(folder);
      expect(said.error, `${what}: the Worker loads`).toBeNull();
      expect(said.status, what).toBe(404);
      expect(said.html, what).toContain('<title>Page not found — ');
      expect(/<\/?(?:b|script)\b/.test(said.html ?? ''), `${what}: the name shown as markup`).toBe(false);
      expect(shownBy(said.html ?? '').split(value).length, `${what}: the name as text, in the title and in the link`).toBe(3);
      expect(said.ran, `${what}: code ran while the Worker loaded`).toBeNull();
    }
  });
});

// What the plan says, where it gives no code to run.

describe('what the plan says', () => {
  it('G.2 and G.3 give one rule for a value a visitor typed in site.config.js: JSON.stringify, in place of the template’s own quotes, and never replaceAll', () => {
    const rule = prose(section(/^### G\.2 /)).filter((line) => line.includes('JSON.stringify')).join('\n');
    for (const word of ['replaceAll', 'site.config.js', 'src/emails.js', 'wrong']) expect(rule, `G.2 does not say ${word}`).toContain(word);
    // The template holds no quotes of its own around a blank: `name: {{businessName}},`.
    expect(siteConfigTemplate.match(/"\{\{[a-zA-Z]+\}\}"/g), 'G.3: the template’s own quotes').toBeNull();
    expect(prose(section(/^### G\.3 /)).join('\n')).toContain('JSON.stringify');
  });

  it('G.6 gives the same rule for src/emails.js', () => {
    const rule = prose(section(/^### G\.6 /)).filter((line) => line.includes('JSON.stringify')).join('\n');
    expect(rule).toContain('successText');
    expect(rule).toContain('quotes');
  });

  it('Appendix H joins the 404 page from pieces, and G.2 writes the name into it as text', () => {
    const page = NOT_FOUND_PAGE?.body ?? [];
    expect(page.find((line) => line.startsWith('const NOT_FOUND_PAGE = ')) ?? '').toMatch(/\+ BUSINESS_NAME \+/);
    // The blank of the name stands on no line that opens a template literal.
    expect(page.filter((line) => line.includes('{{businessName}}')).some((line) => line.includes('`')), 'the name inside a template literal').toBe(false);
    expect(prose(section(/^## Appendix H: /)).join('\n')).toContain('JSON.stringify');
    expect(lineWriting('src/index.js')).toMatch(/JSON\.stringify\(escapeXml\(/);
  });
});

// The wording of the plan's own tests. B.5 fills every field from the rules, so that no test writes content by hand.
// Its sizes held none of the seven characters, so the plan's syntax check of Task 1.11 ran on wording that cannot
// show this fault.

/** Every section type once, so that every rule is reached. */
const wholeDesign: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })) };
const isText = (rule: FieldRule): boolean => (rule.type === 'text' || rule.type === 'long') && (rule.max ?? 0) >= 18;

/**
 * Every text of a wording whose limit has room for all seven characters. The smallest limit with room is 18
 * characters: a shorter text, such as a figure or a rating, is not asked for them. Each is given as "section:path".
 */
function textsOf(content: Content, of: Design): [where: string, value: string][] {
  const of_ = (root: unknown, sectionId: string, rules: readonly FieldRule[]): [string, unknown][] =>
    rules.filter(isText).flatMap((rule) => expand(root, rule.path).map(({ where, value }): [string, unknown] => [`${sectionId}:${where}`, value]));
  const typed = (found: [string, unknown][]): [string, string][] =>
    found.filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return [
    ...typed(of_(content.site, 'site', SITE_RULES)),
    ...of.sections.flatMap((section) => typed(of_(content.sections[section.id] ?? {}, section.id, SECTION_RULES[section.type].fields))),
  ];
}

describe('the wording of the plan’s own tests', () => {
  it('B.5 has a size whose every text holds the seven characters, each within the limit of its rule', () => {
    const builder = blocks(section(/^### B\.5 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('FixtureSize')));
    if (!builder) throw new Error('plan.md gives no fixture builder under Appendix B.5.');
    // The builder reads its rules from the schema, which is B.2 and is on disk.
    const { buildFixtureContent } = run(builder.body.join('\n'), (id) => {
      if (id === './schema') return schema;
      throw new Error(`The fixture builder of the plan asks for ${id}, which this test does not have.`);
    }) as { buildFixtureContent(design: Design, size: string): Content };
    const content = buildFixtureContent(wholeDesign, 'special');
    // Within the limit of its rule, and wrong in nothing else.
    expect(validateContent(content, wholeDesign)).toEqual([]);
    const texts = textsOf(content, wholeDesign);
    // The check looked.
    expect(texts.map(([where]) => where)).toEqual(expect.arrayContaining(['site:businessName', 'site:tagline', 'site:phone', 'site:email', 'contact:successText']));
    for (const [where, value] of texts) expect(holds(value), where).toEqual(SEVEN);
  });

  it('Task 1.11 gives its tests that wording', () => {
    const task = section(/^### Task 1\.11: /);
    expect(fileUnder(task, 'tests/fixtures/input.ts').join('\n')).toMatch(/'special'/);
    for (const file of ['tests/generated/project.test.ts', 'tests/generated/worker.test.ts']) {
      expect(fileUnder(task, file).join('\n'), file).toMatch(/projectInput\('special'\)/);
    }
  });
});

// What follows proves that each check above can fail. Each is given the fault of the issue on its own.

describe('each check is proven to fail', () => {
  it('the syntax check reports a double quote and a line break inside a string', () => {
    const folder = scratch();
    expect(notAScript(put(folder, 'a.js', 'export default { business: { tagline: "We sell 24" pizzas" } };\n'))).toMatch(/SyntaxError/);
    expect(notAScript(put(folder, 'b.js', 'export default { business: { tagline: "Fresh every day.\nOpen at seven." } };\n'))).toMatch(/SyntaxError/);
  });

  it('the load check reports code that ran at load, and the key it read', () => {
    const folder = scratch();
    const ran = loadConfig(put(folder, 'a.js', 'export default { business: { email: ""+(globalThis.__typed={ran:1})+"", name: "Northside" } };\n'));
    expect(ran.ran).toEqual({ ran: 1 });
    // The crafted email put in as it was typed, between the quotes of the template of G.3.
    const key = loadConfig(put(folder, 'b.js', `export default { business: { email: "${CRAFTED_EMAIL}", name: "Northside" } };\n`));
    expect(key.key).toBe('Bearer test-not-a-real-key');
    expect(key.config?.business).toMatchObject({ email: expect.not.stringContaining('globalThis') });
  });

  it('the blank check reports the two blanks of the kit’s file, and the backtick and "${" that filling them as text cannot hold', () => {
    expect(blanksIn(KIT_INDEX)).toEqual([KIT_BLANK.slice(2, -2), KIT_BLANK.slice(2, -2)]);
    const asTheKitFillsIt = (name: string): string => workerFolder(KIT_INDEX.replaceAll(KIT_BLANK, name));
    expect(notAScript(join(asTheKitFillsIt('The `no-surprises` painters'), 'src', 'index.js'))).toMatch(/SyntaxError/);
    expect(loadWorker(asTheKitFillsIt('${globalThis.__typed = { ran: "at load" }}')).ran).toEqual({ ran: 'at load' });
    expect(loadWorker(asTheKitFillsIt('Reliable <b>and</b> friendly')).html).toContain('<b>and</b>');
  });

  it('the checks on what is typed report a wording that holds none of the seven, and one that is past its limit', () => {
    expect(holds('Northside Home Services')).toEqual([]);
    expect(holds('We sell 24" pizzas')).toEqual(['"']);
    expect(validateContent(wording({ ...ORDINARY, businessName: 'N'.repeat(61) }), design).map((i) => i.code)).toEqual(['TOO_LONG']);
  });
});
