// Issue #187. A scratch copy of the tree for each case, with the two tests that pin the catalog run in it:
//   npx vitest run tests/unit/contract.test.ts tests/generated/engine.test.ts
// Run from the worktree root: node artifacts/issue-187/run.mjs [case ...]   (no case: every case)
//
//   base                the tree as it is
//   one-more            a copy of faq-1 under the number 3 (faq-3), so one layout folder more
//   renamed-away        the folder of hero-1 renamed to hero/2, so a reference layout is missing
//   key-without-folder  a layout put into the catalog by hand, with no folder on the disk
//   six-list-back       one-more, and the two tests of main put back, which type the six layouts by hand
//
// Each copy is under artifacts/issue-187/<case>/, with a junction to the worktree's node_modules. The junction is
// taken out by rmdir before a copy is removed, so nothing under the worktree's node_modules is ever touched.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const LOGS = join(HERE, 'logs');
const COPIED = ['src', 'tests', 'public', 'vitest.config.ts', 'tsconfig.json', 'package.json'];
/** The commit of main the two tests are taken from, for `six-list-back`. */
const MAIN = '75699e1';

/** A copy of a layout under another number: its root class and the number its meta gives follow its folder. */
function renumber(folder, type, from, to) {
  const name = (n) => type[0].toUpperCase() + type.slice(1) + n;
  for (const file of ['index.tsx', 'meta.ts', 'style.css']) {
    const path = join(folder, file);
    writeFileSync(
      path,
      readFileSync(path, 'utf8')
        .replaceAll(`s-${type}-${from}`, `s-${type}-${to}`)
        .replace(/^(\s+layout: )\d+,$/m, `$1${to},`)
        .replace(new RegExp(`\\b${name(from)}\\b`, 'g'), name(to)),
    );
  }
}

const CASES = {
  /** Removes every copy, each junction first. It runs nothing. */
  clean: () => {
    for (const name of Object.keys(CASES)) remove(join(HERE, name));
  },
  base: () => {},
  'one-more': (folder) => {
    cpSync(join(folder, 'src/site/sections/faq/1'), join(folder, 'src/site/sections/faq/3'), { recursive: true });
    renumber(join(folder, 'src/site/sections/faq/3'), 'faq', 1, 3);
  },
  'renamed-away': (folder) => {
    renameSync(join(folder, 'src/site/sections/hero/1'), join(folder, 'src/site/sections/hero/2'));
    renumber(join(folder, 'src/site/sections/hero/2'), 'hero', 1, 2);
  },
  'key-without-folder': (folder) => {
    const file = join(folder, 'src/site/contract/catalog.ts');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\n// A layout put into the catalog by hand, with no folder on the disk.\nLAYOUTS.set('hero-2', LAYOUTS.get('hero-1')!);\n`);
  },
  'six-list-back': (folder) => {
    CASES['one-more'](folder);
    for (const file of ['tests/unit/contract.test.ts', 'tests/generated/engine.test.ts']) {
      writeFileSync(join(folder, file), execFileSync('git', ['show', `${MAIN}:${file}`], { cwd: ROOT }));
    }
  },
};

/** Removes a copy: its junction first, by rmdir, and only then the folder. */
function remove(folder) {
  if (!existsSync(folder)) return;
  const link = join(folder, 'node_modules');
  if (existsSync(link)) rmdirSync(link);
  if (existsSync(link)) throw new Error(`The junction ${link} is still there, so ${folder} is not removed.`);
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

function run(name) {
  const folder = join(HERE, name);
  remove(folder);
  mkdirSync(folder, { recursive: true });
  for (const path of COPIED) cpSync(join(ROOT, path), join(folder, path), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'), 'junction');
  CASES[name](folder);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(key)));
  const ran = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/unit/contract.test.ts', 'tests/generated/engine.test.ts', '--reporter=verbose'], {
    cwd: folder,
    env: { ...env, NO_COLOR: '1' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const out = `${ran.stdout}\n${ran.stderr}`.replaceAll('\r\n', '\n');
  mkdirSync(LOGS, { recursive: true });
  const log = join(LOGS, `${name}.log`);
  writeFileSync(log, out);
  const lines = out.split('\n');
  const said = lines.filter((line) => /^\s*(×|✗|FAIL)|^\s*(Test Files|Tests)\s|^AssertionError|^\s+[-+]\s|exit code/i.test(line));
  console.log(`\n=== ${name}: vitest exit ${ran.status}; the whole run is in ${log}`);
  console.log(said.join('\n'));
  return ran.status;
}

mkdirSync(LOGS, { recursive: true });
const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(CASES);
const bad = names.filter((name) => !CASES[name]);
if (bad.length > 0) {
  console.error(`No such case: ${bad.join(', ')}. The cases are: ${Object.keys(CASES).join(', ')}.`);
  process.exit(2);
}
const exits = Object.fromEntries(names.map((name) => [name, run(name)]));
console.log(`\nExit codes: ${JSON.stringify(exits)}`);
