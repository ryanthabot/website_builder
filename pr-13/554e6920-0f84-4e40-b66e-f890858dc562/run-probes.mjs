// Probe runner for Task 1.3. Not committed.
// Copies the probes next to one copy of the Task 1.3 files, runs them, then runs tsc on the file
// the consistency probe writes.
// Usage: node run-probes.mjs <root that holds src/site/spec> <folder for this run> [probes, comma separated]
// Probes: consistency, known-bad, fixtures (fixtures needs a copy of Appendix B.5 beside the four files).
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const [rootArg, outArg, probesArg] = process.argv.slice(2);
const root = resolve(rootArg).replace(/\\/g, '/');
const out = resolve(outArg).replace(/\\/g, '/');
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(out, { recursive: true });

const names = (probesArg ?? 'consistency,known-bad').split(',').filter(Boolean);
const withFixtures = names.includes('fixtures');
for (const name of names) cpSync(join(here, 'scripts', `${name}.probe.test.ts`), join(out, `${name}.probe.test.ts`));
writeFileSync(join(out, 'package.json'), '{"type":"module","private":true}\n', 'utf8');
writeFileSync(
  join(out, 'vitest.probe.config.ts'),
  [
    "import { defineConfig } from 'vitest/config';",
    `export default defineConfig({ root: ${JSON.stringify(out)}, resolve: { alias: { '@spec': ${JSON.stringify(`${root}/src/site/spec`)} } }, test: { include: ['*.probe.test.ts'], environment: 'node' } });`,
    '',
  ].join('\n'),
  'utf8',
);
writeFileSync(
  join(out, 'tsconfig.probe.json'),
  `${JSON.stringify({
    extends: `${root}/tsconfig.json`,
    compilerOptions: { paths: { '@spec/*': [`${root}/src/site/spec/*`] } },
    include: ['generated'],
  }, null, 2)}\n`,
  'utf8',
);

const run = (name, args, keep) => {
  const result = spawnSync('npx.cmd', args, { cwd: root, encoding: 'utf8', shell: true, env: { ...process.env, CI: 'true', PROBE_OUT: out, NO_COLOR: '1' } });
  const text = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  console.log(`\n===== ${name} (exit ${result.status}) =====`);
  console.log(keep(lines).join('\n'));
  writeFileSync(join(out, `${name}.log`), text, 'utf8');
  return { status: result.status, text };
};

const vitest = run('vitest', ['vitest', 'run', '--config', join(out, 'vitest.probe.config.ts')], (lines) => {
  const summary = lines.filter((line) => /Test Files|^\s*Tests\s|FAIL|AssertionError|Error:|Cannot find/.test(line));
  return summary.length > 25 ? [...summary.slice(0, 25), `... ${summary.length - 25} more lines in vitest.log`] : summary;
});
const onlyTypes = names.includes('consistency');
const tsc = onlyTypes
  ? run('tsc', ['tsc', '--noEmit', '-p', join(out, 'tsconfig.probe.json')], (lines) => {
      if (lines.length === 0) return ['0 errors'];
      return lines.length > 30 ? [...lines.slice(0, 30), `... ${lines.length - 30} more lines in tsc.log`] : lines;
    })
  : { status: 0 };
console.log(`\nWrote ${names.map((n) => `${n}.md`).join(', ')} and the logs to ${out}`);
if (onlyTypes) {
  const generated = readFileSync(join(out, 'generated', 'rules-check.ts'), 'utf8').split('\n');
  console.log(`rules-check.ts: ${generated.filter((l) => /^const f\d/.test(l)).length} rule paths, ${generated.filter((l) => /^const l_/.test(l)).length} list paths, ${generated.filter((l) => /^const [um]_/.test(l)).length} coverage checks.`);
}
process.exit(vitest.status === 0 && tsc.status === 0 ? 0 : 1);
