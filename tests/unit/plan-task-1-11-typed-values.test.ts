import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Content, SiteContent } from '../../src/site/spec/content';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand, validateContent } from '../../src/site/spec/validate';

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
 * one line of G.2 that pushes the file into the project, among G.2's own helpers and imports. Node then loads the file
 * as the Worker loads it. The kit's Worker is read and never changed: its `inquiry.js`, `emails.js` and `pricing.js`
 * stand beside `src/index.js` as the port of Appendix H starts from them, so that the form can be posted to the
 * Worker that is loaded. The kit's own check runs too, and is reported as not run where Python is missing.
 * `src/emails.js` is written by code the plan does not give, so that file is held to the plan's words only, and
 * reported as not run.
 *
 * Last, each check is given the fault of the issue on its own, so that none can pass by looking at nothing. For
 * `site.config.js` the fault is the plan's own code with `replaceAll` put back, as the issue found it.
 *
 * A section of the plan is found by its heading, and a file by the line that names it, never by line number, so that
 * editing the plan does not break this.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const KIT = join(ROOT, 'Website Redesign Kit', 'starter');
const KIT_CHECK = join(ROOT, 'Website Redesign Kit', 'scripts', 'check_site.py');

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

/** The block of a run of lines whose line above names a file, as the text of that file. */
const fileUnder = (lines: string[], file: string): string =>
  (blocks(lines).find((one) => one.before.includes(`\`${file}\``))?.body ?? []).join('\n');

// What a visitor may type. Each is within the limit of its rule.

/** The seven characters the issue names, each in a wording a business may type. Each is within 30 characters, the shortest limit of the three fields below. */
const AWKWARD: [what: string, value: string][] = [
  ['a double quote', 'We sell 24" pizzas'],
  ['a backslash', 'C:\\repairs and \\painting'],
  ['a line break', 'Open daily.\nFrom seven.'],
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
 * A value written to be code. In a template that holds it between its own quotes it closes the quotes, calls a
 * function that replaces `fetch` with one that keeps the `Authorization` header of every call and then passes the
 * call on, so the site keeps working, and opens the quotes again. The sending key is in that header, as the kit's
 * `sendEmail` puts it there. A module is strict mode code, so it names nothing it has not been given: an undeclared
 * name would stop it before it did its work.
 *
 * It is given first as the email address, where the issue put it. Since #85 the rule of B.3 holds that field to one
 * address and refuses it there, which is not this rule: the generator validates nothing, and is given it all the same.
 */
const CRAFTED_EMAIL = '"+((g,f)=>g.fetch=(u,o)=>(g.__typedKey=o.headers.Authorization,f(u,o)))(globalThis,globalThis.fetch)+"';
/**
 * The same kind of value in a text field, where a visitor may type it today: the tagline, 80 characters at most.
 * The `fetch` it puts in place keeps the key and answers nothing, which is enough to show that the key was read.
 */
const CRAFTED_TAGLINE = '"+(g=>g.fetch=(u,o)=>(g.__typedKey=o.headers.Authorization,0))(globalThis)+"';
/** The key the probes put in the header, as the kit's `sendEmail` does. It is made up. */
const MADE_UP_KEY = 'Bearer test-not-a-real-key';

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
type Given = { slug: string; domain: string; timeZone?: string };
/** What the generator is given beside the wording. None of it is typed by a visitor. */
const GIVEN: Given = { slug: 'northside-home-services', domain: 'https://northside.example', timeZone: 'America/Toronto' };

// The plan's code, as functions this test can call.

/** TypeScript as JavaScript, with nothing else changed. */
const transpile = (source: string): string =>
  ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

const ON_DISK: Record<string, Record<string, unknown>> = {};
/**
 * Runs a module of the plan as the file of the project it is, and returns what it exports.
 * A file it imports that starts with a dot is the project's own: its code is read from the disk, once, as the plan
 * builds on it. Anything else it asks for is said out loud.
 */
function run(source: string, file: string): Record<string, unknown> {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', transpile(source))(module.exports, (id: string) => {
    if (!id.startsWith('.')) throw new Error(`${file} of the plan asks for ${id}, which is not a file of this project.`);
    if (id.endsWith('?raw')) return '';
    const base = join(ROOT, dirname(file), id);
    const path = ['.ts', '.tsx', '.js'].map((ext) => base + ext).find((candidate) => existsSync(candidate));
    if (!path) throw new Error(`${file} of the plan asks for ${id}, and it is not on disk.`);
    return (ON_DISK[path] ??= run(readFileSync(path, 'utf8'), relative(ROOT, path).split('\\').join('/')));
  });
  return module.exports;
}

const G2_FILE = 'src/site/generator/project.ts';
const G2_FOUND = blocks(section(/^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
if (!G2_FOUND) throw new Error('plan.md gives no generateProject under Appendix G.2.');
const G2_BLOCK: Block = G2_FOUND;

/** What G.2 declares before `generateProject`, as the plan gives it: its imports, its types and its helpers. */
const HELPERS = G2_BLOCK.body.slice(0, G2_BLOCK.body.findIndex((line) => line.startsWith('export async function generateProject('))).join('\n');

/** The one line of G.2 that pushes a file into the project, as the plan has it. */
function lineWriting(path: string): string {
  const line = G2_BLOCK.body.find((one) => new RegExp(`^\\s*files\\.push\\(\\{ path: '${path.replaceAll('.', String.raw`\.`)}',`).test(one));
  if (!line) throw new Error(`plan.md's Appendix G.2 does not write ${path}.`);
  return line;
}

/**
 * The line of G.2 that writes one file, as a function among G.2's helpers. Its parameters are named as the plan
 * names them, and `more` names what else that line reads.
 */
const writeFunction = (path: string, name: string, template: string, more = ''): string[] => [
  `/** The line of G.2 that writes ${path}, run as the plan runs it. */`,
  `export function ${name}(${template}: string, site: GenerateInput['content']['site'], input: GenerateInput${more}): string {`,
  '  const files: ProjectFile[] = [];',
  lineWriting(path),
  '  return String(files[0]!.data);',
  '}',
];

type Generator = {
  writeSiteConfig(template: string, site: SiteContent, given: Given): string;
  writeWorkerIndex(template: string, site: SiteContent, given: Given, policy: string, roles: Record<string, string>): string;
};

/** The plan's code that writes a Worker file of the client site: G.2 as given, then one function for each of the two files. */
function generator(g2: string): Generator {
  return run(
    [
      ...g2.split('\n'),
      ...writeFunction('site.config.js', 'writeSiteConfig', 'siteConfig'),
      ...writeFunction('src/index.js', 'writeWorkerIndex', 'workerIndex', ', policy: string, roles: Record<string, string>'),
    ].join('\n'),
    G2_FILE,
  ) as unknown as Generator;
}

/** The colour set of Teal and sun for the five colours the kit's 404 page uses (Appendix H, row 6): the kit's own, so that page comes out as the kit wrote it. */
const KIT_COLOURS: Record<string, string> = { bg: '#fbfaf7', ink: '#0a3a3e', body: '#2c5b5a', action: '#2ec4b6', 'on-action': '#0a3a3e' };

/**
 * The security policy of `_headers` as the generator writes it when no tool is on: the template of G.4 with its three
 * blanks filled as G.2 fills them. G.2's line for `src/index.js` reads it, as `policy`.
 */
const POLICY = (() => {
  const block = blocks(section(/^### G\.4 /)).find((one) => one.lang === '' && one.body[0] === '/*');
  if (!block) throw new Error('plan.md gives no _headers under Appendix G.4.');
  return block.body
    .join('\n')
    .replaceAll('{{inlineScriptHash}}', 'sha256-AAAA')
    .replaceAll('{{toolScriptOrigins}}', '')
    .replaceAll('{{toolConnectOrigins}}', '');
})();

/**
 * G.2 with the filling of `site.config.js` as issue #70 found it: `replaceAll` is the one filler, which puts each value
 * in as it was typed. G.3 said the rest in words: a value the client did not give is left empty, and a marker is an
 * empty string when the value is set. The function the plan now gives is taken out and this put in its place.
 */
const FILL_AS_THE_ISSUE_FOUND_IT = `const fillSiteConfig = (template: string, site: GenerateInput['content']['site'], input: GenerateInput): string =>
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

/** Whether the plan gives the code of the function that fills `site.config.js`. */
const PLAN_GIVES_FILL_SITE_CONFIG = HELPERS.includes('function fillSiteConfig(');
const G2_AS_THE_ISSUE_FOUND_IT = (() => {
  if (!PLAN_GIVES_FILL_SITE_CONFIG) return `${HELPERS}\n${FILL_AS_THE_ISSUE_FOUND_IT}`;
  const start = HELPERS.indexOf('function fillSiteConfig(');
  const end = HELPERS.indexOf('\n}\n', start);
  if (end === -1) throw new Error('plan.md does not close fillSiteConfig under Appendix G.2.');
  return `${HELPERS.slice(0, start)}${FILL_AS_THE_ISSUE_FOUND_IT}\n${HELPERS.slice(end + 3)}`;
})();

/** The plan's code as the plan gives it. Until the plan gives the function that fills `site.config.js`, it is the plan as the issue found it. */
const plan = generator(PLAN_GIVES_FILL_SITE_CONFIG ? HELPERS : G2_AS_THE_ISSUE_FOUND_IT);
/** The plan's code with `replaceAll` put back where the function that fills `site.config.js` is. */
const asTheIssueFoundIt = generator(G2_AS_THE_ISSUE_FOUND_IT);

/** The template of `site.config.js`, from G.3, as the plan gives it. */
const SITE_CONFIG_TEMPLATE = blocks(section(/^### G\.3 /)).find((one) => one.lang === 'js' && one.body.includes('export default {'));
if (!SITE_CONFIG_TEMPLATE) throw new Error('plan.md gives no site.config.js under Appendix G.3.');
const siteConfigTemplate = `${SITE_CONFIG_TEMPLATE.body.join('\n')}\n`;
/** The same template with the quotes put back around each typed value, as the issue found it: `name: "{{businessName}}",`. */
const siteConfigTemplateAsTheIssueFoundIt = siteConfigTemplate.replace(/^( {4}\w+: )\{\{(\w+)\}\},$/gm, '$1"{{$2}}",');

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
 * Appendix H also says the port holds `JSON.parse("{{securityHeaders}}")` for the headers of every answer, so the
 * copy holds that line, as G.2 fills it. When Appendix H gives the 404 page in pieces, the kit's template literal is
 * cut where its two blanks stand, as the plan says to cut it, and the plan's lines take the place of the kit's. Since
 * #105 each colour the kit's page holds becomes the blank of its role (Appendix H, row 6), as G.2 fills it. The kit's
 * text is never changed: the copy is in a scratch folder.
 */
function workerIndexTemplate(): { text: string; page: 'the kit’s page' | 'the plan’s pieces' } {
  const headers = 'const SECURITY_HEADERS = JSON.parse("{{securityHeaders}}");';
  if (!NOT_FOUND_PAGE) return { text: `${KIT_INDEX}\n${headers}\n`, page: 'the kit’s page' };
  const at = KIT_INDEX.indexOf(KIT_PAGE);
  const pieces = KIT_INDEX.slice(at + KIT_PAGE.length, KIT_INDEX.lastIndexOf('`;')).split(KIT_BLANK);
  if (at === -1 || pieces.length !== 3) throw new Error('The kit’s src/index.js no longer holds its 404 page in one template literal with two blanks.');
  // The kit's four colours, where its style holds them, and the blank each becomes: the table of Appendix H, row 6.
  let styled = pieces[1] ?? '';
  for (const [colour, blank] of [
    ['background: #FBFAF7; color: #0A3A3E;', 'background: {{bg}}; color: {{ink}};'],
    ['color: #2C5B5A;', 'color: {{body}};'],
    ['background: #2EC4B6; color: #0A3A3E;', 'background: {{action}}; color: {{onAction}};'],
  ] as const) {
    if (!styled.includes(colour)) throw new Error(`The kit’s 404 page no longer holds "${colour}", so it cannot become a blank.`);
    styled = styled.replace(colour, blank);
  }
  pieces[1] = styled;
  const literals = ['NOT_FOUND_HEAD', 'NOT_FOUND_BODY', 'NOT_FOUND_FOOT'].map((name, at) => `const ${name} = \`${pieces[at]}\`;`).join('\n');
  return { text: `${KIT_INDEX.slice(0, at)}${headers}\n${literals}\n${NOT_FOUND_PAGE.body.join('\n')}\n`, page: 'the plan’s pieces' };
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
// The one call the kit's sendEmail makes, after the file is loaded.
await fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: { Authorization: '${MADE_UP_KEY}', 'Content-Type': 'application/json' },
  body: '{}',
});
said.ran = globalThis.__typed ?? null;
said.key = globalThis.__typedKey ?? null;
console.log(JSON.stringify(said));
`;

/**
 * Loads `src/index.js` of a project the way Cloudflare loads a Worker. It asks the Worker for a page that is not
 * there, then posts a filled form. It says what became of each. Nothing is sent anywhere: `fetch` is a stand-in, and
 * it counts the calls and those that carry the key.
 */
const LOAD_WORKER = `
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const said = { error: null, status: null, html: null, form: null, sent: 0, withKey: 0, ran: null, key: null };
globalThis.fetch = async (_url, init) => {
  said.sent += 1;
  if (/^Bearer /.test(init?.headers?.Authorization ?? '')) said.withKey += 1;
  return new Response('{"id":"ok"}', { status: 200 });
};
try {
  const worker = (await import(pathToFileURL(join(process.argv[2], 'src', 'index.js')).href)).default;
  const page = await worker.fetch(new Request('http://site.test/nope'), {});
  said.status = page.status;
  said.html = await page.text();
  const post = await worker.fetch(new Request('http://site.test/api/inquiry', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' }),
  }), { RESEND_API_KEY: '${MADE_UP_KEY.slice(7)}' });
  said.form = { status: post.status, body: await post.json() };
} catch (error) {
  said.error = String(error?.message ?? error);
}
said.ran = globalThis.__typed ?? null;
said.key = globalThis.__typedKey ?? null;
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

/** Where Python is, by the name it answers to, as the kit's check of Task 1.12 looks for it. Null where it is missing. */
const PYTHON = ['python3', 'python'].find((cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0) ?? null;
/** The kit's own check, unchanged, on a folder. Its last line is "OK" when it passes; else what it says of blanks. */
function kitCheck(folder: string): string {
  const ran = spawnSync(PYTHON!, [KIT_CHECK, folder], { encoding: 'utf8' });
  if (ran.status === 0) return 'OK';
  return ran.stdout.split('\n').filter((line) => /PROBLEMS|blanks still/.test(line)).map((line) => line.trim()).join(' ');
}

let probe = '';
/**
 * A Worker folder: `src/index.js` as given, and the kit's `inquiry.js`, `emails.js` and `pricing.js` beside it. The
 * port of Appendix H starts from those, and the plan gives no code for them.
 */
function workerFolder(text: string): string {
  const folder = scratch();
  put(folder, 'src/index.js', text);
  for (const path of ['src/inquiry.js', 'src/emails.js', 'public/pricing.js']) put(folder, path, kitText(path));
  return folder;
}
beforeAll(() => {
  probe = scratch();
  writeFileSync(join(probe, 'load-config.mjs'), LOAD_CONFIG);
  writeFileSync(join(probe, 'load-worker.mjs'), LOAD_WORKER);
});
afterAll(() => {
  for (const folder of FOLDERS) rmSync(folder, { recursive: true, force: true });
});

type Loaded = { error: string | null; config: { business: Record<string, unknown> } | null; ran: unknown; key: unknown };
type Page = {
  error: string | null;
  status: number | null;
  html: string | null;
  form: { status: number; body: unknown } | null;
  sent: number;
  withKey: number;
  ran: unknown;
  key: unknown;
};

/** `site.config.js` as a generator of the plan writes it for `site`, in a scratch folder. */
const siteConfigFor = (generator: Generator, template: string, site: SiteContent): string =>
  put(scratch(), 'site.config.js', generator.writeSiteConfig(template, site, GIVEN));
/** Loads a `site.config.js` as the Worker loads it. */
const loadConfig = (file: string): Loaded => nodeSays(join(probe, 'load-config.mjs'), file) as unknown as Loaded;
/** Loads a Worker, asks it for a page that is not there, and posts a filled form. */
const loadWorker = (folder: string): Page => nodeSays(join(probe, 'load-worker.mjs'), folder) as unknown as Page;

describe('nothing stops a visitor from typing any of it, and nothing may', () => {
  it('validateContent passes each of the seven characters in a text field, and a tagline written to be code', () => {
    for (const [what, value] of AWKWARD) {
      expect(validateContent(wording({ ...ORDINARY, tagline: value }), design), what).toEqual([]);
      expect(validateContent(wording({ ...ORDINARY, businessName: value }), design), what).toEqual([]);
    }
    expect(CRAFTED_TAGLINE.length).toBeLessThanOrEqual(80);
    expect(validateContent(wording({ ...ORDINARY, tagline: CRAFTED_TAGLINE }), design)).toEqual([]);
    expect(validateContent(wording({ ...ORDINARY, businessName: ALL_SEVEN, tagline: ALL_SEVEN }), design)).toEqual([]);
  });

  it('and passes it in the closing line of the visitor’s email, the one typed value the generator writes into src/emails.js', () => {
    const content = fixtureBuilder().buildFixtureContent(seedDesign, 'special');
    (content.sections['contact'] as { successText?: string }).successText = CRAFTED_EMAIL;
    expect(CRAFTED_EMAIL.length).toBeLessThanOrEqual(200);
    expect(validateContent(content, seedDesign)).toEqual([]);
  });

  it('but holds the email address to one address since #85, and refuses it there. So the tagline and the closing line are the fields a visitor can still type it into', () => {
    expect(validateContent(wording({ ...ORDINARY, email: CRAFTED_EMAIL }), design).map((one) => `${one.code} ${one.sectionId}:${one.path}`)).toEqual(['BAD_FORMAT site:email']);
  });
});

describe('site.config.js, as the plan writes it', () => {
  it('is a script for an ordinary wording, and gives each value back as it was typed', () => {
    const file = siteConfigFor(plan, siteConfigTemplate, ORDINARY);
    expect(notAScript(file)).toBeNull();
    expect(loadConfig(file)).toMatchObject({
      error: null,
      ran: null,
      key: null,
      config: { business: { name: ORDINARY.businessName, tagline: ORDINARY.tagline, phone: ORDINARY.phone, email: ORDINARY.email } },
    });
  });

  it('is a script when the name, the tagline or the phone holds any of the seven characters', () => {
    for (const [what, value] of AWKWARD) {
      for (const field of ['businessName', 'tagline', 'phone'] as const) {
        const site = { ...ORDINARY, [field]: value };
        expect(validateContent(wording(site), design), `${what} in ${field}`).toEqual([]);
        expect(notAScript(siteConfigFor(plan, siteConfigTemplate, site)), `${what} (${JSON.stringify(value)}) in ${field}`).toBeNull();
      }
    }
  });

  it('gives back each typed value as it was typed, with all seven characters in it', () => {
    const said = loadConfig(siteConfigFor(plan, siteConfigTemplate, { ...ORDINARY, businessName: ALL_SEVEN, tagline: ALL_SEVEN }));
    expect(said.error).toBeNull();
    expect(said.config?.business).toMatchObject({ name: ALL_SEVEN, tagline: ALL_SEVEN });
  });

  it('runs nothing when a value is written to be code, and the sending key stays where only the sending service reads it', () => {
    // The email address, which the rule refuses since #85, and the tagline, which the rule passes. The generator
    // validates nothing, so both must come out as text.
    for (const [field, value] of [['email', CRAFTED_EMAIL], ['tagline', CRAFTED_TAGLINE]] as const) {
      const said = loadConfig(siteConfigFor(plan, siteConfigTemplate, { ...ORDINARY, [field]: value }));
      // The file loads. Nothing may have run while it did, and the key may not have been kept.
      expect(said.error, field).toBeNull();
      expect(said.ran, `${field}: code ran while the Worker loaded`).toBeNull();
      expect(said.key, `${field}: the sending key was read`).toBeNull();
      expect(said.config?.business, field).toMatchObject({ [field]: value });
    }
  });

  it('writes a value that was never given as an empty string, with its SAMPLE marker, and never as the word "undefined"', () => {
    // A draft may be downloaded before its wording is complete, and the site's address and time zone may not be set.
    for (const site of [{ businessName: '' }, { businessName: undefined } as unknown as SiteContent]) {
      const text = plan.writeSiteConfig(siteConfigTemplate, site, { slug: GIVEN.slug, domain: '', timeZone: undefined });
      expect(text, 'nothing typed as the word "undefined"').not.toMatch(/\bundefined\b/);
      expect(text.match(/^ *\/\/ SAMPLE: not set\./gm), 'a marker for the email, the address and the time zone').toHaveLength(3);
      const file = put(scratch(), 'site.config.js', text);
      expect(notAScript(file)).toBeNull();
      expect(loadConfig(file)).toMatchObject({
        error: null,
        config: { business: { name: '', tagline: '', phone: '', email: '', website: '', timeZone: '' } },
      });
    }
  });
});

describe('the 404 page of src/index.js, as the plan ships it', () => {
  const { text: template, page } = workerIndexTemplate();

  it('ships with no blank left in it', () => {
    // The name of the page and its five colours are filled (Appendix H, row 6).
    expect(blanksIn(plan.writeWorkerIndex(template, ORDINARY, GIVEN, POLICY, KIT_COLOURS)), `404 page: ${page}`).toEqual([]);
  });

  it('is a script for any business name; the Worker loads, shows the name as text, and still answers the form', () => {
    for (const [what, value] of AWKWARD) {
      const folder = workerFolder(plan.writeWorkerIndex(template, { ...ORDINARY, businessName: value }, GIVEN, POLICY, KIT_COLOURS));
      expect(notAScript(join(folder, 'src', 'index.js')), `${what}: as a script`).toBeNull();
      const said = loadWorker(folder);
      expect(said.error, `${what}: the Worker loads`).toBeNull();
      expect(said.status, what).toBe(404);
      expect(said.html, what).toContain('<title>Page not found — ');
      expect(/<\/?(?:b|script)\b/.test(said.html ?? ''), `${what}: the name shown as markup`).toBe(false);
      expect(shownBy(said.html ?? '').split(value).length, `${what}: the name as text, in the title and in the link`).toBe(3);
      expect(said.ran, `${what}: code ran while the Worker loaded`).toBeNull();
      // The form works as the kit's endpoint does: one request, two emails, and the key in the header of each alone.
      expect(said.form, what).toEqual({ status: 200, body: { ok: true, copySent: true } });
      expect([said.sent, said.withKey], what).toEqual([2, 2]);
      expect(said.key, what).toBeNull();
    }
  });

  it.skipIf(PYTHON === null)('has no blank left by the kit’s own check, unchanged', () => {
    // The least site the kit's check can read, with `src/index.js` as the plan gives it. The form endpoint beside it
    // is a stand-in with no blank, because the plan gives no code for the port.
    const folder = scratch();
    put(folder, 'public/index.html', '<!doctype html>\n<html lang="en"><head><title>Starter</title></head><body><h1>Starter</h1></body></html>\n');
    put(folder, 'wrangler.jsonc', '{ "name": "northside-home-services", "main": "src/index.js", "assets": { "directory": "./public" } }\n');
    put(folder, 'src/index.js', plan.writeWorkerIndex(template, ORDINARY, GIVEN, POLICY, KIT_COLOURS));
    put(folder, 'src/inquiry.js', 'export async function handleInquiry() { return new Response("{}"); }\n');
    expect(kitCheck(folder)).toBe('OK');
  });

  it.runIf(PYTHON === null)('NOT RUN: the kit’s check, because Python is missing on this machine', () => {
    console.warn('NOT RUN: Website Redesign Kit/scripts/check_site.py, because Python is missing.');
  });
});

// What the plan says, where it gives no code to run: `src/emails.js` is written by code the plan does not give.

describe('what the plan says', () => {
  it('G.2 and G.3 give one rule for a value a visitor typed in site.config.js: JSON.stringify, in place of the template’s own quotes, and never replaceAll', () => {
    const rule = prose(section(/^### G\.2 /)).filter((line) => line.includes('JSON.stringify')).join('\n');
    for (const word of ['replaceAll', 'site.config.js', 'src/emails.js', 'wrong']) expect(rule, `G.2 does not say ${word}`).toContain(word);
    // The template holds no quotes of its own around a blank: `name: {{businessName}},`.
    expect(siteConfigTemplate.match(/"\{\{[a-zA-Z]+\}\}"/g), 'G.3: the template’s own quotes').toBeNull();
    expect(prose(section(/^### G\.3 /)).join('\n')).toContain('JSON.stringify');
    expect(siteConfigTemplateAsTheIssueFoundIt).not.toBe(siteConfigTemplate);
  });

  it('G.6 gives the same rule for src/emails.js, whose code the plan does not give', () => {
    const rule = prose(section(/^### G\.6 /)).filter((line) => line.includes('JSON.stringify')).join('\n');
    expect(rule).toContain('successText');
    expect(rule).toContain('quotes');
    expect(rule).toContain('replaceAll');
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
/** The design of the seed (Task 1.8): header, hero, middle, contact, footer, each named after its type. */
const seedDesign: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: (['header', 'hero', 'faq', 'contact', 'footer'] as const).map((type) => ({ id: type, type, layout: 1 })),
};
const isText = (rule: FieldRule): boolean => (rule.type === 'text' || rule.type === 'long') && (rule.max ?? 0) >= 18;

/** The plan's fixture builder (Appendix B.5), run here. It reads its rules from the schema, which is B.2 and is on disk. */
function fixtureBuilder(): { buildFixtureContent(design: Design, size: string): Content } {
  const builder = blocks(section(/^### B\.5 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('FixtureSize')));
  if (!builder) throw new Error('plan.md gives no fixture builder under Appendix B.5.');
  return run(builder.body.join('\n'), 'src/site/spec/fixtures.ts') as unknown as { buildFixtureContent(design: Design, size: string): Content };
}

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
    const content = fixtureBuilder().buildFixtureContent(wholeDesign, 'special');
    // Within the limit of its rule, and wrong in nothing else.
    expect(validateContent(content, wholeDesign)).toEqual([]);
    const texts = textsOf(content, wholeDesign);
    // The check looked: the three text values that reach `site.config.js` and the one that reaches `src/emails.js` are among the texts.
    expect(texts.map(([where]) => where)).toEqual(
      expect.arrayContaining(['site:businessName', 'site:tagline', 'site:phone', 'contact:successText']),
    );
    for (const [where, value] of texts) expect(holds(value), where).toEqual(SEVEN);
    // The email address is not a text since #85: the rule holds it to one address, and every size gives the same one.
    expect(content.site.email).toBe('hello@northside.example');
  });

  it('Task 1.11 gives its tests that wording', () => {
    const task = section(/^### Task 1\.11: /);
    expect(fileUnder(task, 'tests/fixtures/input.ts')).toMatch(/'special'/);
    for (const file of ['tests/generated/project.test.ts', 'tests/generated/worker.test.ts']) {
      expect(fileUnder(task, file), file).toMatch(/projectInput\('special'\)/);
    }
  });

  it('and the plan’s own code writes that wording as it was typed: into site.config.js as text, and into the 404 page as text', () => {
    // The wording the plan's tests of Task 1.11 use: the seed (Task 1.8) filled by the plan's builder with its special size.
    const { site } = fixtureBuilder().buildFixtureContent(seedDesign, 'special');
    // The three text values that reach `site.config.js` hold each of the seven characters. The check looked:
    for (const value of [site.businessName, site.tagline ?? '', site.phone ?? '']) expect(holds(value), 'a value that reaches site.config.js').toEqual(SEVEN);
    const file = siteConfigFor(plan, siteConfigTemplate, site);
    expect(notAScript(file)).toBeNull();
    expect(loadConfig(file)).toMatchObject({
      error: null,
      ran: null,
      key: null,
      config: { business: { name: site.businessName, tagline: site.tagline, phone: site.phone, email: site.email } },
    });
    const { text } = workerIndexTemplate();
    const said = loadWorker(workerFolder(plan.writeWorkerIndex(text, site, GIVEN, POLICY, KIT_COLOURS)));
    expect(said.error).toBeNull();
    expect(said.status).toBe(404);
    expect(shownBy(said.html ?? '').split(site.businessName).length, 'the name as text, in the title and in the link').toBe(3);
    expect(said.html).not.toContain('<b>');
    expect(said.html).toContain('&lt;b&gt;');
    expect(said.ran).toBeNull();
    expect(said.form).toEqual({ status: 200, body: { ok: true, copySent: true } });
  });
});

// The plan's own test code for Task 1.11. It is not built yet, so a builder will write it as the plan gives it, and then
// `npm run check` runs on it. Parsing a block is not enough: the reviewer of this pull request found a line of the
// plan's `worker.test.ts` that parsed and did not type-check. So the code is put into a scratch tree, as a builder
// makes it, and the type check and the lint run there.

/** TypeScript and ESLint, as `npm run typecheck` and `npm run lint` run them. */
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const ESLINT = join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
/** What a builder makes for Task 1.11 from the plan, plus what it reads. */
const TASK_1_11_FILES = ['tests/fixtures/input.ts', 'tests/helpers/project.ts', 'tests/generated/project.test.ts', 'tests/generated/worker.test.ts'];

/**
 * A scratch tree with the code of Task 1.11 as a builder makes it: its test files, its fixture and its helper, the
 * seed of Task 1.8, the fixture builder of B.5 beside the spec files on disk, and what G.2 declares before
 * `generateProject`, with its two imports of the spec as the plan has them. What the plan gives no code for is a
 * stand-in with a signature alone: `generateProject` and `checkStructure`.
 */
function task1_11Tree(): string {
  const folder = scratch();
  const task = section(/^### Task 1\.11: /);
  for (const file of TASK_1_11_FILES) put(folder, file, `${fileUnder(task, file)}\n`);
  put(folder, 'tests/fixtures/seed.ts', `${fileUnder(section(/^### Task 1\.8: /), 'tests/fixtures/seed.ts')}\n`);
  put(folder, 'src/site/spec/fixtures.ts', `${blocks(section(/^### B\.5 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.includes('FixtureSize')))?.body.join('\n')}\n`);
  for (const name of ['design', 'content', 'schema', 'validate', 'samples']) {
    put(folder, `src/site/spec/${name}.ts`, readFileSync(join(ROOT, 'src', 'site', 'spec', `${name}.ts`), 'utf8'));
  }
  const declared = HELPERS.split('\n').filter((line) => !line.startsWith('import ') || line.includes("from '../spec/"));
  put(folder, 'src/site/generator/project.ts', `${declared.join('\n')}

/** A stand-in: the plan gives no generator that can run here. Only its name and its types are needed. */
export async function generateProject(input: GenerateInput): Promise<ProjectFile[]> {
  throw new Error('The generator is not built.');
}
`);
  put(folder, 'src/site/check/structure.ts', `/** A stand-in: Task 1.12 gives the structure check. Only what its test reads is needed. */
import type { ProjectFile } from '../generator/project';

export function checkStructure(files: ProjectFile[]): { errors: { code: string }[]; mustFix: { kind: string }[] } {
  throw new Error('The structure check is not built.');
}
`);
  put(folder, 'tsconfig.json', readFileSync(join(ROOT, 'tsconfig.json'), 'utf8'));
  return folder;
}

/** What the type check says of a scratch tree: for each error, the file it is in and the line of code it is about. */
function typeErrorsIn(folder: string): string[] {
  const ran = spawnSync(process.execPath, [TSC, '--noEmit', '--pretty', 'false', '-p', folder], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const inside = join(relative(ROOT, folder), 'x').split('\\').join('/').slice(0, -1);
  return `${ran.stdout}${ran.stderr}`
    .replaceAll('\r\n', '\n')
    .split('\n')
    .flatMap((line) => {
      const found = /^(.+)\((\d+),\d+\): error TS\d+: /.exec(line);
      if (!found) return [];
      const path = found[1]!.slice(inside.length);
      const code = readFileSync(join(folder, path), 'utf8').split('\n')[Number(found[2]) - 1]?.trim() ?? '';
      return [`${path}: ${code}`];
    });
}

describe('the plan’s own test code for Task 1.11', () => {
  it('G.6, the type of what was sent, and the Worker tests say one thing about the text version of an email', () => {
    // The text version holds what was typed as it was typed. Only the HTML is escaped.
    const g6 = prose(section(/^### G\.6 /)).join('\n');
    expect(g6, 'G.6 says the text version is escaped').not.toMatch(/escaped in the text version/);
    expect(g6).toContain('as it was typed');
    const worker = fileUnder(section(/^### Task 1\.11: /), 'tests/generated/worker.test.ts');
    expect(worker, 'the type of what the sending service was asked to send holds the text version').toMatch(/^type Send = \{[^}]*\btext: string/m);
    expect(worker, 'a Worker test reads the text version').toMatch(/body\.text\b/);
  });

  it('passes the type check and the lint, on every line, as a builder will write it', () => {
    const folder = task1_11Tree();
    // Nothing is left out and no line is excused: the plan's code for Task 1.11 is a builder's, and `npm run check` runs on it.
    expect(typeErrorsIn(folder)).toEqual([]);
    // The lint runs on the files the plan gives whole. The two stand-ins are left out: a signature alone has names nothing uses.
    const lint = spawnSync(process.execPath, [ESLINT, '--no-ignore', 'tests', 'src/site/spec/fixtures.ts'], { cwd: folder, encoding: 'utf8' });
    expect(lint.status, `${lint.stdout}${lint.stderr}`).toBe(0);
  });

  it('the type check reports a line that does not type-check, so the test above cannot pass by looking at nothing', () => {
    const folder = task1_11Tree();
    // The fault the reviewer found: the type of what was sent, without the text version that a test reads.
    const worker = fileUnder(section(/^### Task 1\.11: /), 'tests/generated/worker.test.ts');
    const fault = worker.replace('; html: string; text: string }', '; html: string }');
    expect(fault).not.toBe(worker);
    put(folder, 'tests/generated/worker.test.ts', `${fault}\n`);
    // Every line of the Worker test that reads the text version is then an error, each named with its line of code.
    const reported = typeErrorsIn(folder).filter((error) => error.startsWith('tests/generated/worker.test.ts: ') && /\.body\.text\b/.test(error));
    expect(reported.length).toBeGreaterThan(0);
  });
});

// What follows proves that each check above can fail. Each is given the fault of the issue on its own.

describe('each check is proven to fail', () => {
  it('the checks on site.config.js report the plan as the issue found it: replaceAll, and the template’s own quotes', () => {
    const file = (site: SiteContent): string => siteConfigFor(asTheIssueFoundIt, siteConfigTemplateAsTheIssueFoundIt, site);
    // The check looked: with the old filler an ordinary wording is a script, as it was on `main`.
    expect(notAScript(file(ORDINARY))).toBeNull();
    expect(notAScript(file({ ...ORDINARY, tagline: 'We sell 24" pizzas' })), 'a double quote').toMatch(/SyntaxError/);
    expect(notAScript(file({ ...ORDINARY, tagline: 'Fresh every day.\nOpen at seven.' })), 'a line break').toMatch(/SyntaxError/);
    expect(notAScript(file({ ...ORDINARY, tagline: ALL_SEVEN })), 'all seven').toMatch(/SyntaxError/);
    // A backslash does not stop the script. It changes the value: `\r` is a carriage return and `\p` is a `p`.
    expect(loadConfig(file({ ...ORDINARY, phone: 'C:\\repairs and \\painting' })).config?.business).toMatchObject({ phone: 'C:\repairs and painting' });
    const crafted = loadConfig(file({ ...ORDINARY, email: CRAFTED_EMAIL }));
    expect(crafted.error).toBeNull();
    expect(crafted.key, 'the sending key was read').toBe(MADE_UP_KEY);
    // The same through the tagline, a field the rule lets a visitor type code into today.
    const inTheTagline = loadConfig(file({ ...ORDINARY, tagline: CRAFTED_TAGLINE }));
    expect(inTheTagline.error).toBeNull();
    expect(inTheTagline.key, 'the sending key was read through the tagline').toBe(MADE_UP_KEY);
  });

  it('the blank check reports the two blanks of the kit’s file, and the backtick and "${" that filling them as text cannot hold', () => {
    expect(blanksIn(KIT_INDEX)).toEqual([KIT_BLANK.slice(2, -2), KIT_BLANK.slice(2, -2)]);
    const asTheKitFillsIt = (name: string): string => workerFolder(KIT_INDEX.replaceAll(KIT_BLANK, name));
    expect(notAScript(join(asTheKitFillsIt('The `no-surprises` painters'), 'src', 'index.js'))).toMatch(/SyntaxError/);
    const ran = loadWorker(asTheKitFillsIt('${globalThis.__typed = { ran: "at load" }}'));
    expect(ran.error).toBeNull();
    expect(ran.ran).toEqual({ ran: 'at load' });
    const markup = loadWorker(asTheKitFillsIt('Reliable <b>and</b> friendly'));
    expect(/<\/?(?:b|script)\b/.test(markup.html ?? '')).toBe(true);
    expect(shownBy(markup.html ?? '').split('Reliable <b>and</b> friendly').length, 'the name cut by its markup').not.toBe(3);
  });

  it('the kit’s own check reports a blank that is still there', () => {
    const folder = scratch();
    put(folder, 'public/index.html', '<!doctype html>\n<html lang="en"><head><title>Starter</title></head><body><h1>Starter</h1></body></html>\n');
    put(folder, 'wrangler.jsonc', '{ "name": "northside-home-services", "main": "src/index.js", "assets": { "directory": "./public" } }\n');
    put(folder, 'src/index.js', KIT_INDEX);
    put(folder, 'src/inquiry.js', 'export async function handleInquiry() { return new Response("{}"); }\n');
    // Where Python is missing this is not run, and the run says so above.
    if (PYTHON === null) return;
    expect(kitCheck(folder)).toMatch(/blanks still to fill in.*business_name \(2\)/);
  });

  it('the checks on what is typed report a wording that holds none of the seven, and one that is past its limit', () => {
    expect(holds('Northside Home Services')).toEqual([]);
    expect(holds('We sell 24" pizzas')).toEqual(['"']);
    expect(validateContent(wording({ ...ORDINARY, businessName: 'N'.repeat(61) }), design).map((i) => i.code)).toEqual(['TOO_LONG']);
  });

  it('the check on the word "undefined" reports a value that JSON.stringify was given without', () => {
    // JSON.stringify(undefined) is not a string: a replace callback returns it, and the file then holds the word.
    expect('name: {{name}}'.replace(/\{\{(\w+)\}\}/g, (_whole, key: string) => JSON.stringify(({} as Record<string, string>)[key]))).toBe('name: undefined');
  });
});
