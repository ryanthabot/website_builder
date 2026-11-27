// Holds each file Task 1.11 writes from a block of plan.md against that block, and checks two things more: a second
// run of scripts/make-placeholders.mjs gives the same bytes, and plan.md differs from main by one line.
// Not committed: artifacts/ is ignored. Usage, from the worktree root:  node artifacts/task-1-11/compare/run.mjs
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { block, blocks, readPlan, section } from '../../../tests/unit/plan-read.ts';

const ROOT = process.cwd();
const PLAN = readPlan();
const onDisk = (path) => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const CODE = ['ts', 'tsx', 'js', 'mjs', 'css', 'json', 'jsonc', 'html'];
const fileNamed = (line) => /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+|[\w.-]+\.(?:ts|tsx|js|mjs|json|jsonc|css|html))`/.exec(line)?.[1];

/** What is wrong with a file against the lines it should hold, as a report says. Nothing wrong gives an empty list. */
function differences(path, lines) {
  const file = onDisk(path).split('\n');
  const wrong = [];
  if (file.at(-1) === '') file.pop();
  const want = [...lines];
  if (want.at(-1) === '') want.pop();
  const most = Math.max(file.length, want.length);
  for (let at = 0; at < most; at++) {
    if (file[at] === want[at]) continue;
    wrong.push(`  line ${at + 1}: file ${file[at] === undefined ? '(nothing)' : JSON.stringify(file[at])} | block ${want[at] === undefined ? '(nothing)' : JSON.stringify(want[at])}`);
  }
  return wrong;
}

// The rule of G.2's head: a line is a later task's when the last thing on it is "(Task 1.15)" or "(Task 1.16)", and a
// "// Task 1.11 writes:" comment stands in the place of the code it gives.
const MARKED = /\(Task 1\.\d+\)\s*(?:\*\/)?\s*$/;
const WRITES = /^(\s*)\/\/ Task 1\.11 writes: /;
const asTask111Writes = (body) => body.flatMap((line) => (MARKED.test(line) ? [] : [line.replace(WRITES, '$1')]));

const rows = [];
const same = (path, lines, note = '') => {
  const wrong = differences(path, lines);
  rows.push(`${wrong.length === 0 ? 'SAME' : 'DIFFERS'}  ${path}  (${lines.length} lines)${note ? `  ${note}` : ''}`);
  for (const one of wrong) rows.push(one);
};

const task = section(PLAN, /^### Task 1\.11: /);
const tests = task.lines.filter((line) => /^- Test: /.test(line)).flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
let next = 0;
for (const one of blocks(task)) {
  if (!CODE.includes(one.lang)) continue;
  const file = fileNamed(one.before) ?? (/^(`{3,}|~{3,})/.test(one.before) ? undefined : tests[next++]);
  if (file) same(file, one.body);
}

// G.2 as Task 1.11 writes it, the generator.
const generator = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject(')));
const IMPORT = "import { fillHandoff } from './guides';";
const written = asTask111Writes(generator.body);
const at = written.indexOf("import { buildExportStyles } from './styles';") + 1;
const expected = [...written.slice(0, at), IMPORT, ...written.slice(at)];
same('src/site/generator/project.ts', expected, 'the block as Task 1.11 writes it, and one import line the block lacks, after line ' + at);

// head.ts: the block of G.2 after its label line.
const head = blocks(section(PLAN, /^### G\.2 /)).find((one) => one.lang === 'ts' && one.body[0] === '// head.ts (Task 1.15)');
same('src/site/generator/head.ts', head.body.slice(1));

const under = (heading, path) => {
  const found = blocks(section(PLAN, heading)).filter((one) => one.before.includes(`\`${path}\``));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} blocks under ${heading} for ${path}.`);
  return found[0].body;
};
same('src/site/generator/styles.ts', under(/^### F\.5 /, 'src/site/generator/styles.ts'));
same('src/site/generator/config/site.config.js.template', under(/^### G\.3 /, 'src/site/generator/config/site.config.js.template'));
for (const template of ['wrangler.jsonc', '_headers', 'robots.txt', 'sitemap.xml', 'gitignore']) same(`src/site/generator/worker/${template}`, under(/^### G\.4 /, `src/site/generator/worker/${template}`));
same('src/site/generator/check-site.mjs', blocks(section(PLAN, /^### K\.2 /)).find((one) => one.lang === 'js' && one.body[0] === '#!/usr/bin/env node').body);

// The two files changed apart from the plan's blocks: what each gained.
const catalog = onDisk('src/site/contract/catalog.ts').split('\n');
const e3 = under(/^### E\.3 /, 'src/site/contract/catalog.ts');
const allCss = blocks(section(PLAN, /^### F\.5 /)).find((one) => one.lang === 'ts' && one.body[0].startsWith('/** Every layout'));
const catalogGained = catalog.slice(e3.length);
rows.push(`${JSON.stringify(catalog.slice(0, e3.length)) === JSON.stringify(e3) ? 'SAME' : 'DIFFERS'}  src/site/contract/catalog.ts  (E.3's ${e3.length} lines first) then gained ${catalogGained.filter(Boolean).length} lines: ${JSON.stringify(catalogGained.filter(Boolean)) === JSON.stringify(allCss.body) ? 'exactly the block of F.5' : 'NOT the block of F.5'}`);

const render = onDisk('src/site/generator/render.tsx').split('\n');
const f1 = block(PLAN, /^### F\.1 /, /^`src\/site\/generator\/render\.tsx`:/).body;
const imports = [
  "import { iconSymbols } from '../icons';",
  "import { FONTS } from '../fonts';",
  "import { getTheme } from '../themes';",
  "import { COLOUR_ROLES } from '../tokens/roles';",
  "import { resolveColourSet } from '../tokens/presets';",
];
const f1AsFile = [...f1.slice(0, 8), ...imports, ...f1.slice(8)];
const kept = JSON.stringify(render.slice(0, f1AsFile.length)) === JSON.stringify(f1AsFile);
const spec = blocks(section(PLAN, /^### F\.4 /)).find((one) => one.lang === 'ts' && one.body[0] === 'export interface PageSpec {').body;
const specAt = render.indexOf('export interface PageSpec {');
const specKept = specAt !== -1 && JSON.stringify(render.slice(specAt, specAt + spec.length)) === JSON.stringify(spec);
const doc = blocks(section(PLAN, /^### F\.4 /)).find((one) => one.lang === 'html' && one.body[0] === '<!doctype html>').body;
const docAt = render.findIndex((line) => line.includes('/**') && line.includes('as Appendix F.4 gives its shape'));
rows.push(`${kept && specKept ? 'SAME' : 'DIFFERS'}  src/site/generator/render.tsx  F.1's ${f1.length} lines as they were, with ${imports.length} imports F.4 names after its last one; then PageSpec as F.4 gives it (${specKept ? 'same text' : 'DIFFERS'}), and renderDocument written by hand from F.4's skeleton: ${render.length - f1AsFile.length - spec.length - 2} lines. The page is ${doc.length} lines in the skeleton.`);

// plan.md against main.
const diff = spawnSync('git', ['diff', '--numstat', 'origin/main', '--', 'plan.md'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
rows.push(`plan.md against origin/main (added, removed): ${diff || 'no difference'}`);
const lines = spawnSync('git', ['diff', 'origin/main', '--', 'plan.md'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter((line) => line.startsWith('+') && !line.startsWith('+++'));
for (const line of lines) rows.push(`  ${line}`);

// A second run of the placeholder script gives the same bytes.
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const placeholders = () => Object.fromEntries(readdirSync(join(ROOT, 'public/placeholders')).sort().map((name) => [name, hash(join(ROOT, 'public/placeholders', name))]));
const before = { ...placeholders(), 'placeholders.json': hash(join(ROOT, 'src/site/placeholders/placeholders.json')) };
const statusBefore = spawnSync('git', ['status', '--porcelain', '--', 'public/placeholders', 'src/site/placeholders'], { cwd: ROOT, encoding: 'utf8' }).stdout;
const ran = spawnSync(process.execPath, ['scripts/make-placeholders.mjs'], { cwd: ROOT, encoding: 'utf8' });
const after = { ...placeholders(), 'placeholders.json': hash(join(ROOT, 'src/site/placeholders/placeholders.json')) };
const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
const changed = names.filter((name) => before[name] !== after[name]);
rows.push(`node scripts/make-placeholders.mjs, second run: exit ${ran.status}, said "${ran.stdout.trim()}". ${names.length} files compared by SHA-256, ${changed.length} differ${changed.length ? ': ' + changed.join(', ') : ''}.`);
const statusAfter = spawnSync('git', ['status', '--porcelain', '--', 'public/placeholders', 'src/site/placeholders'], { cwd: ROOT, encoding: 'utf8' }).stdout;
rows.push(`git status --porcelain of public/placeholders and src/site/placeholders, before and after the second run: ${statusBefore === statusAfter ? 'the same' : 'CHANGED'}`);

console.log(rows.join('\n'));
