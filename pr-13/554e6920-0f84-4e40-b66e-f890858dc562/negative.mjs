// Probe for Task 1.3. Not committed.
// Shows that the three changes made for the type check and the lint did not switch a check off:
// each one still fails when it is given something genuinely wrong.
// Usage: node negative.mjs <root that holds src and tests> <folder for the copies> <the repository's tsconfig.json>
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const [rootArg, outArg, tsconfigArg] = process.argv.slice(2);
const root = resolve(rootArg).replace(/\\/g, '/');
const out = resolve(outArg).replace(/\\/g, '/');
const tsconfig = resolve(tsconfigArg).replace(/\\/g, '/');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const copy = (name) => {
  const dir = join(out, name);
  // Everything the repository's tsconfig.json names, so the copy is checked by the same program.
  for (const part of ['src', 'tests', 'scripts', 'package.json', 'playwright.config.ts', 'vite.config.ts', 'vitest.config.ts']) {
    cpSync(join(root, part), join(dir, part), { recursive: true });
  }
  // The same include as the repository's, written again here so that it is read from this copy's folder and not the repository's.
  writeFileSync(join(dir, 'tsconfig.json'), `${JSON.stringify({ extends: tsconfig, include: ['src', 'tests', 'scripts', '*.ts'] }, null, 2)}\n`, 'utf8');
  writeFileSync(join(dir, 'eslint.config.js'), readFileSync(join(root, 'eslint.config.js'), 'utf8'), 'utf8');
  return dir;
};
const swap = (dir, file, find, replace) => {
  const path = join(dir, file);
  const text = readFileSync(path, 'utf8');
  if (text.split(find).length !== 2) throw new Error(`${file}: "${find}" is not found exactly once.`);
  writeFileSync(path, text.replace(find, () => replace), 'utf8');
};
const strip = (text) => text.replace(/\u001b\[[0-9;]*m/g, '');
const tsc = (dir) => {
  const r = spawnSync('npx.cmd', ['tsc', '--noEmit', '--pretty', 'false'], { cwd: dir, encoding: 'utf8', shell: true, env: { ...process.env, NO_COLOR: '1' } });
  return { exit: r.status, errors: strip(`${r.stdout ?? ''}${r.stderr ?? ''}`).split('\n').map((l) => l.trim()).filter((l) => /error TS\d+/.test(l)) };
};
const eslint = (dir, file) => {
  const r = spawnSync('npx.cmd', ['eslint', file], { cwd: dir, encoding: 'utf8', shell: true, env: { ...process.env, NO_COLOR: '1' } });
  return { exit: r.status, problems: strip(`${r.stdout ?? ''}${r.stderr ?? ''}`).split('\n').map((l) => l.trim()).filter((l) => /^\d+:\d+\s+error/.test(l)) };
};

const results = [];
{
  const dir = copy('control');
  const types = tsc(dir);
  const lint = eslint(dir, 'src/site/spec tests/unit/content.test.ts');
  if (types.exit !== 0 || lint.exit !== 0) throw new Error(`The unchanged copy does not pass, so nothing below can be judged.\n${types.errors.join('\n')}\n${lint.problems.join('\n')}`);
  results.push(['The committed files, unchanged', 'tsc and eslint', `tsc exit ${types.exit}, 0 errors. eslint exit ${lint.exit}, 0 problems.`, 0]);
}
{
  const dir = copy('a-helper-given-a-number');
  swap(dir, 'tests/unit/content.test.ts', "offers(['One', 'Two'])", "offers(['One', 2])");
  const r = tsc(dir);
  results.push(['The `offers` helper of the test is given a number, on the plan\'s line 818', 'tsc', `exit ${r.exit}. ${r.errors.length} error${r.errors.length === 1 ? '' : 's'}: ${r.errors.map((e) => (e.match(/error (TS\d+)/) ?? ['no code'])[1]).join(', ')} at ${r.errors.map((e) => (e.match(/^(\S+?\(\d+,\d+\))/) ?? ['', 'unknown place'])[1]).join(', ')}.`, r.errors.length]);
}
{
  const dir = copy('b-validate-without-the-mark');
  swap(dir, 'src/site/spec/validate.ts', '(root as Record<string, unknown>)[head!], restPath', '(root as Record<string, unknown>)[head], restPath');
  const r = tsc(dir);
  results.push(['`validate.ts` line 26 (plan line 7166) as the plan writes it, without `!`', 'tsc', `exit ${r.exit}. ${r.errors.length} error${r.errors.length === 1 ? '' : 's'}: ${r.errors.map((e) => (e.match(/error (TS\d+)/) ?? ['no code'])[1]).join(', ')} at ${r.errors.map((e) => (e.match(/^(\S+?\(\d+,\d+\))/) ?? ['', 'unknown place'])[1]).join(', ')}.`, r.errors.length]);
}
{
  const dir = copy('c-schema-with-the-helper');
  swap(dir, 'src/site/spec/schema.ts', 'const second = () =>', "const button = (label: string, required = false) => f('button', 'interface', 'button', 'Button', { example: label, required });\nconst second = () =>");
  const r = eslint(dir, 'src/site/spec/schema.ts');
  results.push(['`schema.ts` with the plan\'s line 6918 put back', 'eslint', `exit ${r.exit}. ${r.problems.length} problem${r.problems.length === 1 ? '' : 's'}: ${r.problems.map((p) => p.replace(/\s+/g, ' ')).join('; ')}.`, r.problems.length]);
}

const md = [
  '# The changes made for the type check and the lint, each given something wrong',
  '',
  'Each copy is the committed files with one change. The first row shows the copies pass before anything is changed.',
  '',
  '| Copy | Check | Result |',
  '|---|---|---|',
  ...results.map(([what, check, result]) => `| ${what} | \`${check}\` | ${result} |`),
  '',
].join('\n');
writeFileSync(join(out, 'negative.md'), md, 'utf8');
console.log(md);
// The unchanged copy must give 0. Each changed copy must give exactly 1, or the run proved nothing.
const counts = results.map((r) => r[3]);
if (counts.some((n, i) => n !== (i === 0 ? 0 : 1))) throw new Error(`Unexpected counts: ${counts.join(', ')}`);
