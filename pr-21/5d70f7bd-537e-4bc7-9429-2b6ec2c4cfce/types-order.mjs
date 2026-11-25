// Evidence for issue #16. In memory only, through the TypeScript API: nothing on disk changes.
//
// 1. Which files bring @types/node into the type check today, and how early each of them enters.
// 2. Whether the `types` list of tsconfig.json changes the type check as installed: three lists, one program each.
//
// Usage: node types-order.mjs <path of the project>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.argv[2];
if (!ROOT) throw new Error('Give the path of the project.');
const require = createRequire(join(ROOT, 'package.json'));
const ts = require('typescript');

const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
const slash = (path) => path.split(sep).join('/');
const fromRoot = (path) => relative(ROOT, path).split(sep).join('/');
const isNodeTypes = (path) => /(^|\/)@types\/node($|\/)/.test(slash(path));
const fileNames = parsed.fileNames.filter((file) => slash(file) !== `${slash(ROOT)}/tests/unit/node-types-declared.test.ts`);
const REFERENCE = /^\/\/\/[ \t]*<reference[ \t]+types=(['"])node\1[ \t]*\/>/m;

function build(types) {
  const options = { ...parsed.options, types };
  const program = ts.createProgram({ rootNames: fileNames, options });
  const files = program.getSourceFiles();
  const diagnostics = ts.getPreEmitDiagnostics(program).filter((d) => d.file && !fromRoot(d.file.fileName).includes('node_modules/'));
  return { files, names: files.map((f) => fromRoot(f.fileName)), errors: diagnostics.length };
}

const asInTsconfig = build(parsed.options.types);
console.log(`tsconfig.json as it is: types = ${JSON.stringify(parsed.options.types)}; ${asInTsconfig.files.length} files; errors in the project's own files: ${asInTsconfig.errors}`);

console.log('\nFiles of the type check that say <reference types="node" />, with the place at which each enters:');
for (const [index, file] of asInTsconfig.files.entries()) {
  if (slash(file.fileName).includes('/node_modules/') && REFERENCE.test(file.text)) console.log(`  ${String(index).padStart(5)}  ${fromRoot(file.fileName)}`);
}
const first = asInTsconfig.files.findIndex((f) => isNodeTypes(f.fileName));
console.log(`\nFirst file from @types/node in the type check: ${first}  ${asInTsconfig.names[first]}`);

const around = asInTsconfig.files
  .slice(0, first)
  .map((file, index) => ({ index, file }))
  .filter(({ file }) => REFERENCE.test(file.text));
console.log(`\nFiles that enter before it and reference the node types: ${around.length ? '' : 'none'}`);
for (const { index, file } of around) console.log(`  ${String(index).padStart(5)}  ${fromRoot(file.fileName)}`);

console.log('\nThe type check as installed, under three `types` lists:');
const lists = {
  'without node (as on main)': ['@cloudflare/workers-types', 'vite/client'],
  'node last': ['@cloudflare/workers-types', 'vite/client', 'node'],
  'node first': ['node', '@cloudflare/workers-types', 'vite/client'],
};
const runs = Object.fromEntries(Object.entries(lists).map(([name, types]) => [name, build(types)]));
const base = runs['node first'];
for (const [name, run] of Object.entries(runs)) {
  const sameOrder = run.names.join('\n') === base.names.join('\n');
  const sameSet = [...run.names].sort().join('\n') === [...base.names].sort().join('\n');
  console.log(`  ${name.padEnd(28)} ${run.files.length} files, same set: ${sameSet}, same order: ${sameOrder}, errors: ${run.errors}`);
}
