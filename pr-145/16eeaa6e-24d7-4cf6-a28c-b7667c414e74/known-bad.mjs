/**
 * Issue #143. The committed test, tests/unit/playwright-config-ports.test.ts, on scratch copies of the tree with each
 * fault put back on disk: in the files, and in the plan. Each copy goes under artifacts/i143/known-bad/, which git
 * ignores, and nothing is deleted.
 *
 *   node artifacts/i143/known-bad.mjs
 *
 * The first copy has no fault: it shows that a copy of the tree alone does not fail the test. Each other copy has one
 * fault, in the file or in the plan, and the test must fail there. Exit 0 when the clean copy passes and every other
 * copy fails.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'known-bad', new Date().toISOString().replaceAll(/[:.]/g, '-'));
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TEST = 'tests/unit/playwright-config-ports.test.ts';
const SKIPPED = ['Website Redesign Kit/', 'docs/', '.codeden/'];

const files = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' })
  .stdout.split('\0')
  .filter((file) => file && !SKIPPED.some((start) => file.startsWith(start)));
if (!files.includes(TEST)) throw new Error(`${TEST} is not in the tree: add it, or it is ignored.`);

/** Puts one text in place of another in a file of the copy. The text must be there, or the fault was not planted. */
function put(tree, file, from, to) {
  const path = join(tree, file);
  const before = readFileSync(path, 'utf8');
  if (!before.includes(from)) throw new Error(`${file} no longer has "${from}", so this fault cannot be planted.`);
  writeFileSync(path, before.replace(from, () => to));
}

const CONFIG = 'playwright.config.ts';
const GOOD_COMMAND = '    command: `npm run dev -- --port ${port} --strictPort`,';
const OLD_COMMAND = "    command: 'npm run dev -- --port 5199',";
const GOOD_SOCKET = '    server: { middlewareMode: true, ws: false },';
const OLD_SOCKET = '    server: { middlewareMode: true },';
const OLD_BASE_URL = "Add `baseURL: 'http://localhost:5199'` to `use` in `playwright.config.ts`, and remove `passWithNoTests`.";

const COPIES = [
  ['clean', null, 'no fault'],
  ['file-fixed-port', (tree) => put(tree, CONFIG, GOOD_COMMAND, OLD_COMMAND) || put(tree, CONFIG, '    port,\n', '    port: 5199,\n'), 'the fixed port, in playwright.config.ts'],
  ['file-silent-reuse', (tree) => put(tree, CONFIG, 'reuseExistingServer: false,', 'reuseExistingServer: true,'), 'the silent reuse, in playwright.config.ts'],
  ['file-moves-port', (tree) => put(tree, CONFIG, ' --strictPort`', '`'), 'no --strictPort, in playwright.config.ts'],
  ['file-fixed-inspector', (tree) => put(tree, 'vite.config.ts', 'cloudflare({ inspectorPort: 0 })', 'cloudflare({ inspectorPort: 9229 })'), 'the fixed inspector port, in vite.config.ts'],
  ['plan-fixed-port', (tree) => put(tree, 'plan.md', GOOD_COMMAND, OLD_COMMAND) || put(tree, 'plan.md', '    port,\n    reuseExistingServer', '    port: 5199,\n    reuseExistingServer'), 'the fixed port, in the block of Task 1.1'],
  ['plan-silent-reuse', (tree) => put(tree, 'plan.md', 'reuseExistingServer: false,', 'reuseExistingServer: true,'), 'the silent reuse, in the block of Task 1.1'],
  ['plan-fixed-socket', (tree) => put(tree, 'plan.md', GOOD_SOCKET, OLD_SOCKET) || put(tree, 'plan.md', GOOD_SOCKET, OLD_SOCKET), 'the fixed websocket port, in both helpers of the plan'],
  ['plan-fixed-socket-page', (tree) => put(tree, 'plan.md', GOOD_SOCKET, OLD_SOCKET), 'the fixed websocket port, in tests/helpers/page.ts of Task 1.10 alone'],
  ['plan-base-url-port', (tree) => put(tree, 'plan.md', readFileSync(join(ROOT, 'plan.md'), 'utf8').split('\n').find((line) => line.startsWith('Add `baseURL` to `use` in `playwright.config.ts`')), OLD_BASE_URL), 'Task 4.1 gives baseURL the fixed port'],
  ['plan-other-block', (tree) => put(tree, 'plan.md', GOOD_COMMAND, OLD_COMMAND), "the block of Task 1.1 alone, changed and not the file: the command"],
];

const plain = (text) => text.replaceAll(/\x1b\[[0-9;]*[A-Za-z]/g, '').replaceAll('\r\n', '\n');
let wrong = 0;

for (const [name, fault, said] of COPIES) {
  const tree = join(OUT, name);
  for (const file of files) {
    mkdirSync(dirname(join(tree, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(tree, file));
  }
  if (fault) fault(tree);
  const ran = spawnSync(process.execPath, [VITEST, 'run', TEST, '--reporter=verbose'], { cwd: tree, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, maxBuffer: 64 * 1024 * 1024 });
  const out = plain(`${ran.stdout}\n${ran.stderr}`);
  const count = out.split('\n').find((line) => /^\s*Tests\s/.test(line))?.trim() ?? 'No "Tests" line was found.';
  const failing = out
    .split('\n')
    .filter((line) => /^\s*× /.test(line))
    .map((line) => line.trim().replace(/^× tests\/unit\/playwright-config-ports\.test\.ts > /, ''));
  const reported = out.split('\n').filter((line) => /^\s*\+\s+"/.test(line)).map((line) => line.trim().slice(3, 173));
  const held = fault ? ran.status !== 0 && failing.length > 0 : ran.status === 0;
  if (!held) wrong += 1;
  console.log(`${held ? (fault ? 'FAILS AS IT SHOULD' : 'PASSES AS IT SHOULD') : 'NOT AS IT SHOULD'}: ${name}${fault ? `, with ${said}` : `, ${said}`}. vitest exit ${ran.status}. ${count}`);
  for (const line of failing.slice(0, 4)) console.log(`  failed: ${line}`);
  if (!fault || reported.length === 0) for (const line of out.split('\n').filter((line) => /Error:|error/.test(line)).slice(0, 4)) console.log(`  ${line.trim().slice(0, 200)}`);
  for (const line of reported.slice(0, 3)) console.log(`  reported: ${line}`);
}

console.log('');
console.log(`${COPIES.length - 1 - wrong} of ${COPIES.length - 1} copies with a fault fail the test; ${wrong} do not.`);
console.log(`Copies: ${OUT}`);
process.exit(wrong ? 1 : 0);
