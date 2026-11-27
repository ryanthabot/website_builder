// The numbers the plan's tests read, and known-bad proofs on the real files: a scratch copy of the tree per fault,
// with the task's own two test files run there. Not committed: artifacts/ is ignored.
// Usage, from the worktree root:  node artifacts/task-1-11/known-bad/run.mjs
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const write = (folder, file, body) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), body);
};
const inside = (folder, path) => relative(folder, path).split(sep).join('/');

function newCopy() {
  mkdirSync(HERE, { recursive: true });
  const folder = mkdtempSync(join(HERE, 'copy-'));
  for (const path of ['src', 'public', 'package.json', 'tsconfig.json', 'vite.config.ts', 'vitest.config.ts', 'tests/fixtures', 'tests/helpers', 'tests/generated']) cpSync(join(ROOT, path), join(folder, path), { recursive: true });
  return folder;
}

function run(args, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  const child = spawnSync(process.execPath, args, { cwd, env: { ...env, CI: '1', NO_COLOR: '1', FORCE_COLOR: '0' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (child.error) throw child.error;
  return { status: child.status, out: (child.stdout ?? '').replaceAll('\r\n', '\n'), err: (child.stderr ?? '').replaceAll('\r\n', '\n') };
}

/** Runs the two test files in a copy: what failed, by its name in its file. With `lines`, the default reporter prints what the run wrote on the console. */
function generated(folder, extra = [], lines = false) {
  if (lines) {
    const ran = run([VITEST, 'run', 'tests/generated/zz-numbers.test.ts', '--reporter=verbose'], folder);
    return { status: ran.status, passed: 0, failed: 0, names: [], said: ran.out.split('\n').map((line) => line.replace(/^(stdout |stderr )?\| tests[^\n]*$/, '').trim()).filter((line) => /^(FILES|SIZE|FIRST|TOTAL|CHECK|MARKS|PLACEHOLDER) /.test(line)) };
  }
  const report = 'vitest-report.json';
  const ran = run([VITEST, 'run', 'tests/generated', ...extra, '--reporter=json', `--outputFile.json=${report}`], folder);
  const json = JSON.parse(readFileSync(join(folder, report), 'utf8'));
  rmSync(join(folder, report), { force: true });
  const failed = json.testResults.flatMap((file) => file.assertionResults.filter((one) => one.status === 'failed').map((one) => `${inside(folder, file.name).split('/').at(-1)}: ${one.title}`));
  const couldNotRun = json.testResults.filter((file) => file.assertionResults.length === 0 && file.status !== 'passed').map((file) => `${inside(folder, file.name).split('/').at(-1)} could not run: ${(file.message ?? '').split('\n')[0]}`);
  return { status: ran.status, passed: json.numPassedTests, failed: json.numFailedTests, names: [...failed, ...couldNotRun], said: [] };
}

// A copy a former run left behind is removed first.
mkdirSync(HERE, { recursive: true });
for (const name of readdirSync(HERE).filter((one) => one.startsWith('copy-'))) rmSync(join(HERE, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
const FOLDERS = [];

// ---------- The numbers ----------
const numbers = newCopy();
FOLDERS.push(numbers);
write(numbers, 'tests/generated/zz-numbers.test.ts', `
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'vitest';
import { generateProject } from '../../src/site/generator/project';
import { projectInput, TEST_WEBP } from '../fixtures/input';
import { bytesOf, textOf, writeProject } from '../helpers/project';
import { PLACEHOLDERS, isPlaceholder, placeholderName } from '../../src/site/placeholders';

it('prints the numbers', async () => {
  const sizeOf = (files, path) => bytesOf(files.find((f) => f.path === path)!.data);
  const files = await generateProject(projectInput());
  const first = ['public/index.html', 'public/styles.css', 'public/script.js', 'public/fonts/fraunces/fraunces-latin-wght-normal.woff2', 'public/fonts/inter/inter-latin-wght-normal.woff2', 'public/images/p-photo-0-hero-phone-640.webp'];
  console.log('FILES ' + files.length + ' files; text ' + files.filter((f) => typeof f.data === 'string').length + ', binary ' + files.filter((f) => typeof f.data !== 'string').length);
  for (const path of first) console.log('SIZE ' + path + ' ' + sizeOf(files, path));
  console.log('FIRST ' + first.reduce((sum, path) => sum + sizeOf(files, path), 0) + ' bytes in ' + first.length + ' requests');
  console.log('TOTAL ' + files.reduce((sum, f) => sum + bytesOf(f.data), 0) + ' bytes');
  const html = textOf(files.find((f) => f.path === 'public/index.html')!.data);
  console.log('MARKS data-sample ' + (html.match(/data-sample/g) ?? []).length + ' in the home page of the default wording; <script ' + (html.match(/<script[ >]/g) ?? []).length + '; h1 ' + (html.match(/<h1[ >]/g) ?? []).length);
  for (const [name, input] of [['default', projectInput()], ['min, no renditions', { ...projectInput('min'), renditions: [] }]]) {
    const project = await generateProject(input);
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-numbers-')), project);
    let status = 0;
    let said = '';
    try { said = execFileSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' }); } catch (error) { status = error.status; said = String(error.stdout); }
    const lines = said.trim().split('\\n');
    const kinds = lines.slice(1).filter((line) => line.startsWith('- ')).reduce((all, line) => { all[line.slice(2)] = (all[line.slice(2)] ?? 0) + 1; return all; }, {});
    console.log('CHECK ' + name + ': node check-site.mjs exits ' + status + '; first line: ' + lines[0] + '; listed: ' + JSON.stringify(kinds));
    rmSync(dir, { recursive: true, force: true });
  }
  const one = readFileSync('public/placeholders/placeholder-avatar-160.webp');
  console.log('PLACEHOLDER ' + PLACEHOLDERS.length + ' recorded; isPlaceholder(a placeholder) ' + (await isPlaceholder(one)) + '; isPlaceholder(a photo) ' + (await isPlaceholder(TEST_WEBP)) + '; placeholderName("card", 480) ' + placeholderName('card', 480));
});
`);
const base = generated(numbers, [], true);
console.log(`\n== Numbers, on the tree as it stands\n${base.said.join('\n')}\n${base.status === 0 ? 'The run exits 0.' : `The run exits ${base.status}.\n${run([VITEST, 'run', 'tests/generated/zz-numbers.test.ts'], numbers).err.slice(-1500)}`}`);
rmSync(numbers, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

// ---------- Known-bad proofs: one fault per copy, and the tests of the task that must report it ----------
const FAULTS = [
  { name: 'the title written as the name with the tagline, over 60 characters', file: 'src/site/generator/project.ts', from: '      .find((candidate) => candidate.length > 0 && candidate.length <= 60) ?? site.businessName;', to: "      .concat(site.businessName + (site.tagline ? ' — ' + site.tagline : '')).at(-1)!;", reports: ['writes what the visitor typed into the head of a page as text, never as markup'] },
  { name: 'no description in the head', file: 'src/site/generator/project.ts', from: "    [heroLine, site.tagline && !marked('site', 'tagline') ? site.tagline : ''].find((line) => line.length >= 70 && line.length <= 160) ?? '';", to: "    '';", reports: ['writes what the visitor typed into the head of a page as text, never as markup'] },
  { name: 'a colour of the kit’s 404 page kept, and not the colour set', file: 'src/site/generator/worker/index.js.template', from: 'background: {{bg}}; color: {{ink}};', to: 'background: #FBFAF7; color: {{ink}};', reports: ['takes the colours of the page for an address that is not there, and of the emails, from the colour set'] },
  { name: 'emails that hold a colour of their own, and not the colour set', file: 'src/site/emails/emails.ts', from: "    bg: roles.bg ?? '',", to: "    bg: '#ffffff',", reports: ['takes the colours of the page for an address that is not there, and of the emails, from the colour set'] },
  { name: 'the security headers left off every answer the port builds', file: 'src/site/generator/worker/inquiry.js', from: 'headers: { ...securityHeaders, "Content-Type": type, "Cache-Control": "no-store" }', to: 'headers: { "Content-Type": type, "Cache-Control": "no-store" }', reports: ['carries the headers of _headers on every answer it builds, and no-store on a page', 'answers a form post with the page on every refusal, before and after its body is read'] },
  { name: 'typed markup shown as markup on the pages the Worker builds', file: 'src/site/generator/worker/inquiry.js', from: 'const shown = (value) => escapeXml(String(value));', to: 'const shown = (value) => String(value);', reports: ['shows typed markup as text on the page for a form post, and makes a link only from what a link may hold'] },
  { name: 'the closing line of the visitor’s email put in as it was typed', file: 'src/site/emails/emails.ts', from: '    successText: JSON.stringify(closing.text),', to: "    successText: '\"' + closing.text + '\"',", reports: ['loads with wording that holds a quote, a backslash, a line break, a backtick and "${", and still sends both emails'] },
  { name: 'the conversation left out of the brief', file: 'src/site/generator/guides.ts', from: '  return list(messages);', to: '  return list([]);', reports: ['writes the three guides from the handover details'] },
  { name: 'a blank of the brief left unfilled', file: 'src/site/generator/guides.ts', from: '    toFix: toFixOf(input, samples, placeholders),', to: '', reports: ['leaves no blank of a template in any text file of the download'] },
  { name: 'the six places of the head written as typed', file: 'src/site/generator/render.tsx', from: "const written = (value: string): string => value.replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' })[c]!);", to: 'const written = (value: string): string => value;', reports: ['writes what the visitor typed into the head of a page as text, never as markup'] },
  { name: 'the action bar written as a link to wherever the button says (no test of the plan reads it)', file: 'src/site/generator/render.tsx', from: "  const toSection = button && input.design.sections.some((section) => '#' + section.id === button.target) ? button : undefined;", to: '  const toSection = button;', reports: [''] },
];

const rows = [];
for (const [at, fault] of FAULTS.entries()) {
  const folder = newCopy();
  FOLDERS.push(folder);
  const path = join(folder, fault.file);
  const text = readFileSync(path, 'utf8');
  if (!text.includes(fault.from)) throw new Error(`The fault "${fault.name}" does not apply: not found in ${fault.file}: ${fault.from}`);
  writeFileSync(path, text.replace(fault.from, () => fault.to));
  const ran = generated(folder);
  const missing = fault.reports.filter((one) => !ran.names.includes(`project.test.ts: ${one}`) && !ran.names.includes(`worker.test.ts: ${one}`));
  rows.push(`${missing.length === 0 ? 'REPORTED' : 'NOT REPORTED'}  ${fault.name}: ${ran.passed} passed, ${ran.failed} failed. ${ran.names.map((one) => one.replace(/\.test\.ts: /, ' > ')).join(' | ') || 'No test failed.'}`);
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
console.log(`\n== Known-bad proofs, one fault per copy of the tree\n${rows.join('\n')}`);
console.log(`\nCleaned up: ${readdirSync(HERE).filter((name) => name.startsWith('copy-')).length === 0}`);
