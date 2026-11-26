// A probe for issue #117, run by hand and kept out of the repository (artifacts/ is ignored by git).
//
// It runs the plan's own tests of `check-site.mjs` (Task 1.12, the group "describe('check-site.mjs')") before that task
// is built, against a stand-in generator that writes only what those tests read. Two functions of the generator are the
// plan's own, copied from G.2: `replaceAll` and `fillSiteConfig` with its `marker`. `site.config.js` is filled from the
// template of G.3 by them. `check-site.mjs` is the block of K.2, as it is. `src/emails.js` is the reference endpoint's,
// with the closing line written in as G.6 says. It also lints the plan's blocks under the repository's ESLint, and type
// checks the plan's test file in the scratch folder.
//
// usage: node artifacts/probe-task-1-12.mjs [path of a plan.md to read instead of the repository's]

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACTS = join(ROOT, 'artifacts');
const PLAN_PATH = process.argv[2] === undefined ? join(ROOT, 'plan.md') : resolve(process.argv[2]);
const plan = readFileSync(PLAN_PATH, 'utf8').split(/\r?\n/);

// ---------- Reading the plan: a section by its heading, a block by the line above it ----------

const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;

function section(heading) {
  const at = plan.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`The plan has no heading that matches ${heading}.`);
  const end = plan.findIndex((line, i) => i > at && levelOf(line) >= levelOf(plan[at]));
  return { at, lines: plan.slice(at, end === -1 ? undefined : end) };
}

function blocks(part) {
  const out = [];
  for (let at = 0; at < part.lines.length; at += 1) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(part.lines[at]);
    if (!open) continue;
    const body = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close].startsWith(open[1]); close += 1) body.push(part.lines[close]);
    let above = at - 1;
    while (above >= 0 && part.lines[above].trim() === '') above -= 1;
    out.push({ lang: open[2] ?? '', body, at: part.at + at, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above] });
    at = close;
  }
  return out;
}

const named = (part, before = /.*/, lang) => {
  const found = blocks(part).find((one) => (lang === undefined || one.lang === lang) && before.test(one.before));
  if (!found) throw new Error(`The plan gives no block under ${part.lines[0]} whose line above matches ${before}.`);
  return found;
};
const text = (block) => `${block.body.join('\n')}\n`;

const CHECKS_TEST = named(section(/^### Task 1\.12: /), undefined, 'ts');
const CHECK_SITE = named(section(/^### K\.2 /), /^`src\/site\/generator\/check-site\.mjs`/);
const SITE_CONFIG_TEMPLATE = named(section(/^### G\.3 /), /`src\/site\/generator\/config\/site\.config\.js\.template`/);
const PROJECT_HELPER = named(section(/^### Task 1\.11: /), /^`tests\/helpers\/project\.ts`:/);
const G2 = section(/^### G\.2 /);

/** A function of the generator's code (G.2): from the line it starts on to the first line after it whose trimmed text ends in `closes`. */
function generatorCode(from, closes) {
  const lines = blocks(G2).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject('))).body;
  const start = lines.findIndex((line) => from.test(line));
  if (start === -1) throw new Error(`G.2 no longer has a line that matches ${from}.`);
  const end = lines.findIndex((line, at) => at >= start && line.trim().endsWith(closes));
  if (end === -1) throw new Error(`The code that starts with ${from} is not closed by a line that ends in ${closes}.`);
  return lines.slice(start, end + 1).join('\n');
}

const REPLACE_ALL = generatorCode(/^const replaceAll = /, 'whole));');
const MARKER = generatorCode(/^const marker = /, 'not set. ${what}`);');
const FILL_SITE_CONFIG = generatorCode(/^function fillSiteConfig\(/, '}');
const PROJECT_FILE = generatorCode(/^export interface ProjectFile \{/, '}');
const PHOTO_RENDITION = generatorCode(/^export interface PhotoRendition \{/, '}');
const HANDOFF_DATA = generatorCode(/^export interface HandoffData \{/, '}');
const GENERATE_INPUT = generatorCode(/^export interface GenerateInput \{/, '}');

// The reference endpoint's `src/emails.js`, as tests/unit/plan-appendix-h-worker.ts keeps it.
const REFERENCE = readFileSync(join(ROOT, 'tests', 'unit', 'plan-appendix-h-worker.ts'), 'utf8');
const EMAILS_OPEN = "'src/emails.js': String.raw`";
const REFERENCE_EMAILS = REFERENCE.slice(REFERENCE.indexOf(EMAILS_OPEN) + EMAILS_OPEN.length, REFERENCE.lastIndexOf('`,'));

// ---------- The scratch project ----------

const STAND_IN_GENERATOR = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Content, SiteContent } from '../spec/content';
import type { Design } from '../spec/design';
import { isBlank } from '../spec/design';
import { sampleMarks } from '../spec/samples';

${PROJECT_FILE}

${PHOTO_RENDITION}

${HANDOFF_DATA}

${GENERATE_INPUT}

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

${REPLACE_ALL}

${MARKER}

${FILL_SITE_CONFIG}

/** A stand-in for the generator of G.2. It writes only what the tests of check-site.mjs read. */
export async function generateProject(input: GenerateInput): Promise<ProjectFile[]> {
  const site = input.content.site;
  // The size "min" of the stand-in fixture: a draft with nothing set, whose examples still show and whose photos are placeholders.
  const bare = input.examples !== undefined && isBlank(site.businessName);
  const contact = input.content.sections['contact'] as { successText?: string } | undefined;
  const emails = read('./emails.stand-in').replace('{{successText}}', () => JSON.stringify(contact?.successText ?? ''));
  const page =
    '<!doctype html>\\n<html lang="en"><head><title>' + site.businessName + '</title></head><body><main><h1>' + site.businessName + '</h1>' +
    (bare ? '\\n<h2 data-sample="heading">Example heading</h2>' : '') + '\\n</main></body></html>\\n';
  return [
    { path: 'public/index.html', data: page },
    ...(bare ? [{ path: 'public/images/placeholder-hero-phone-640.webp', data: new Uint8Array([0]) }] : []),
    { path: 'check-site.mjs', data: read('./check-site.mjs') },
    { path: 'src/emails.js', data: emails },
    { path: 'site.config.js', data: fillSiteConfig(read('./config/site.config.js.template'), site, input) },
  ];
}
`;

const STAND_IN_STRUCTURE = `
/** A stand-in: the structure check is not at issue in #117. The group of check-site.mjs never calls it. */
export interface CheckIssue { code: string; kind: 'error' | 'sample' | 'placeholder' | 'config'; path: string; detail: string }
export function checkStructure(_files: unknown): { errors: CheckIssue[]; mustFix: CheckIssue[] } {
  return { errors: [], mustFix: [] };
}
`;

const STAND_IN_INPUT = `
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import type { GenerateInput } from '../../src/site/generator/project';

export function projectInput(size: 'default' | 'min' = 'default'): GenerateInput {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: (['header', 'hero', 'faq', 'contact', 'footer'] as const).map((type) => ({ id: type, type, layout: 1 })),
  };
  const full: Content = {
    site: { businessName: 'Northside Home Services', tagline: 'A hand around the home.', phone: '416 555 0134', email: 'hello@northside.example' },
    sections: { contact: { heading: 'Get in touch', fields: { message: true }, successText: "Thanks. We'll be in touch soon." } },
  };
  const content: Content = size === 'min' ? { site: { businessName: '' }, sections: {} } : full;
  return {
    design,
    content,
    examples: content,
    slug: 'northside-home-services',
    domain: 'https://northside.example',
    timeZone: 'America/Toronto',
    renditions: [],
    handoff: { libraryVersion: 'test', createdAt: '2026-11-24T12:00:00.000Z', version: 3, approvedAt: null, contact: { name: 'Jo Smith', email: 'jo@example.com' }, conversation: [] },
    assets: { read: async () => new Uint8Array([0]) },
  };
}
`;

const write = (dir, path, data) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), data);
};

mkdirSync(ARTIFACTS, { recursive: true });
const scratch = mkdtempSync(join(ARTIFACTS, 'task-1-12-'));

write(scratch, 'package.json', '{ "type": "module", "private": true }\n');
write(scratch, 'vitest.config.ts', "import { defineConfig } from 'vitest/config';\nexport default defineConfig({ test: { include: ['tests/generated/**/*.test.ts'], environment: 'node', testTimeout: 60_000 } });\n");
const tsconfig = JSON.parse(readFileSync(join(ROOT, 'tsconfig.json'), 'utf8'));
tsconfig.include = ['src', 'tests'];
write(scratch, 'tsconfig.json', JSON.stringify(tsconfig, null, 2));
for (const name of ['design', 'content', 'schema', 'validate', 'samples']) {
  write(scratch, `src/site/spec/${name}.ts`, readFileSync(join(ROOT, 'src', 'site', 'spec', `${name}.ts`), 'utf8'));
}
write(scratch, 'src/site/generator/project.ts', STAND_IN_GENERATOR);
write(scratch, 'src/site/generator/config/site.config.js.template', text(SITE_CONFIG_TEMPLATE));
write(scratch, 'src/site/generator/check-site.mjs', text(CHECK_SITE));
write(scratch, 'src/site/generator/emails.stand-in', `${REFERENCE_EMAILS}\n`);
write(scratch, 'src/site/check/structure.ts', STAND_IN_STRUCTURE);
write(scratch, 'tests/fixtures/input.ts', STAND_IN_INPUT);
write(scratch, 'tests/helpers/project.ts', text(PROJECT_HELPER));
write(scratch, 'tests/generated/checks.test.ts', text(CHECKS_TEST));

// ---------- The lint, under the repository's ESLint ----------

const eslint = new ESLint({ cwd: ROOT });
const problems = async (text_, path) => {
  const [result] = await eslint.lintText(text_, { filePath: join(ROOT, path) });
  return (result?.messages ?? []).map((one) => `${one.line}:${one.column} ${one.ruleId ? `${one.ruleId}: ` : ''}${one.message}`);
};

// ---------- Runs ----------

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
const run = (args, cwd) => {
  const child = spawnSync(process.execPath, args, { cwd, env: { ...env, NO_COLOR: '1' }, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (child.error) throw child.error;
  return { status: child.status, out: child.stdout.replaceAll('\r\n', '\n'), err: child.stderr.replaceAll('\r\n', '\n') };
};

const out = [];
const say = (line = '') => out.push(line);

say(`plan.md read: ${PLAN_PATH}`);
say(`tests/generated/checks.test.ts: plan.md lines ${CHECKS_TEST.line} to ${CHECKS_TEST.line + CHECKS_TEST.body.length - 1}`);
say(`src/site/generator/check-site.mjs: plan.md lines ${CHECK_SITE.line} to ${CHECK_SITE.line + CHECK_SITE.body.length - 1}`);

say();
say('The lint, under the repository\'s ESLint:');
for (const [label, block, path] of [
  ['K.2, as src/site/generator/check-site.mjs', CHECK_SITE, 'src/site/generator/check-site.mjs'],
  ['Task 1.12, as tests/generated/checks.test.ts', CHECKS_TEST, 'tests/generated/checks.test.ts'],
]) {
  const found = await problems(text(block), path);
  say(`- ${label}: ${found.length} problems`);
  for (const one of found) say(`    ${one}`);
}

say();
const types = run([join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '-p', scratch], scratch);
say(`The type check of the plan's checks.test.ts in the scratch folder (tsc --noEmit): exit ${types.status}`);
if (types.status !== 0) say(types.out.trim() + types.err.trim());

say();
const vitest = run(
  [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/generated/checks.test.ts', '-t', 'check-site.mjs', '--reporter=verbose', '--reporter=json', '--outputFile.json=vitest-report.json'],
  scratch,
);
let report;
try {
  report = JSON.parse(readFileSync(join(scratch, 'vitest-report.json'), 'utf8'));
} catch {
  report = null;
}
say(`The plan's own tests of check-site.mjs (Task 1.12), run against the stand-in generator: exit ${vitest.status}`);
if (report === null) {
  say(vitest.out.slice(-3000));
  say(vitest.err.slice(-3000));
} else {
  for (const file of report.testResults) {
    for (const one of file.assertionResults) {
      const state = one.status === 'passed' ? 'passed' : one.status === 'skipped' ? 'skipped' : one.status;
      say(`- ${state}: ${one.fullName}`);
      if (one.status === 'failed') say(`    ${String(one.failureMessages[0] ?? '').split('\n').slice(0, 14).join('\n    ')}`);
    }
    if (file.assertionResults.length === 0) say(file.message);
  }
  const all = report.testResults.flatMap((file) => file.assertionResults);
  say(`Tests of the file: ${all.length}; of the group check-site.mjs: ${all.filter((one) => one.fullName.startsWith('check-site.mjs')).length}; passed ${all.filter((one) => one.status === 'passed').length}; failed ${all.filter((one) => one.status === 'failed').length}; skipped ${all.filter((one) => one.status === 'skipped').length}.`);
}

rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
console.log(out.join('\n'));
