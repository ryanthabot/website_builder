// Evidence for issue #16. In memory only, through the TypeScript API: nothing on disk changes.
//
// A counterfactual: "other packages stop bringing Node's types". Every `/// <reference types="node" />` inside
// node_modules is dropped, so the type check stands on what the project declares itself, or it falls.
//
// Usage: node no-foreign-node-types.mjs <path of the project>
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

const ROOT = process.argv[2];
if (!ROOT) throw new Error('Give the path of the project.');
const require = createRequire(join(ROOT, 'package.json'));
const ts = require('typescript');

const pkg = require('./package.json');
const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const { fileNames: allFiles, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);

const declared = Object.hasOwn(pkg.devDependencies ?? {}, '@types/node') ? pkg.devDependencies['@types/node'] : 'no';
const inTypes = options.types?.includes('node') ? 'yes' : 'no';

const REFERENCE = /^\/\/\/[ \t]*<reference[ \t]+types=(['"])node\1[ \t]*\/>.*$/gm;
const slash = (path) => path.split(sep).join('/');
// The type check without the one-off probe of the issue, if it is in the tree, so that only the repository counts.
const PROBE = `${slash(ROOT)}/tests/unit/node-types-declared.test.ts`;
const fileNames = allFiles.filter((file) => slash(file) !== PROBE);
const inNodeModules = (path) => slash(path).includes('/node_modules/');
const isNodeTypes = (path) => /(^|\/)@types\/node($|\/)/.test(slash(path));
const fromRoot = (path) => relative(ROOT, path).split(sep).join('/');

/** The type check of tsconfig.json. With `drop`, other packages no longer reference the `node` types. */
function typeCheck(drop) {
  const host = ts.createCompilerHost(options);
  const touched = new Set();
  if (drop) {
    const readFile = host.readFile.bind(host);
    host.readFile = (path) => {
      const text = readFile(path);
      if (text === undefined || !inNodeModules(path)) return text;
      const stripped = text.replace(REFERENCE, () => {
        touched.add(fromRoot(path));
        return '';
      });
      return stripped;
    };
  }
  const program = ts.createProgram({ rootNames: fileNames, options, host });
  const files = program.getSourceFiles();
  const diagnostics = ts.getPreEmitDiagnostics(program).filter((d) => d.file && !fromRoot(d.file.fileName).includes('node_modules/'));
  const lines = diagnostics.map((d) =>
    ts.formatDiagnostic(d, { getCanonicalFileName: (f) => f, getCurrentDirectory: () => ROOT, getNewLine: () => '\n' }).trimEnd(),
  );
  return {
    files: files.length,
    names: files.map((f) => fromRoot(f.fileName)),
    nodeTypes: files.filter((f) => isNodeTypes(f.fileName)).length,
    touched,
    lines,
  };
}

const count = (lines, key) => {
  const out = {};
  for (const line of lines) out[key(line)] = (out[key(line)] ?? 0) + 1;
  return Object.entries(out)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, n]) => `${name}: ${n}`)
    .join(', ');
};

console.log(`@types/node in package.json devDependencies: ${declared}`);
console.log(`'node' in the types list of tsconfig.json: ${inTypes}`);
console.log(`typescript ${ts.version}, node ${process.version}`);

const asInstalled = typeCheck(false);
console.log(`\n[as installed] ${asInstalled.files} files in the type check, ${asInstalled.nodeTypes} of them from @types/node; errors in the project's own files: ${asInstalled.lines.length}`);
for (const line of asInstalled.lines) console.log(`  ${line}`);

const dropped = typeCheck(true);
console.log(`\n[other packages stop referencing the node types: ${dropped.touched.size} files under node_modules lose their reference, ${dropped.nodeTypes} files from @types/node left] errors in the project's own files: ${dropped.lines.length}`);
if (process.argv.includes('--list')) {
  for (const file of [...dropped.touched].sort()) console.log(`  reference dropped in: ${file}`);
}
if (dropped.lines.length) {
  console.log(`  by file: ${count(dropped.lines, (l) => l.replace(/\(\d+,\d+\).*/, ''))}`);
  console.log(`  by code: ${count(dropped.lines, (l) => /error (TS\d+)/.exec(l)?.[1] ?? '?')}`);
  for (const line of dropped.lines.filter((l) => /TS2591|TS2307/.test(l)).slice(0, 12)) console.log(`  ${line.replace(/ Do you need to install.*$/, '')}`);
  for (const line of dropped.lines.filter((l) => !/TS2591|TS2307/.test(l) && /^\S+\(\d+,\d+\)/.test(l))) console.log(`  FULL ${line}`);
}

const onlyInDropped = dropped.names.filter((n) => !asInstalled.names.includes(n));
const onlyInInstalled = asInstalled.names.filter((n) => !dropped.names.includes(n));
console.log(`\nsame files in the type check in both runs: ${onlyInDropped.length === 0 && onlyInInstalled.length === 0}; in the same order: ${dropped.names.join('\n') === asInstalled.names.join('\n')}`);
for (const name of onlyInDropped) console.log(`  only in the counterfactual: ${name}`);
for (const name of onlyInInstalled) console.log(`  only as installed: ${name}`);

process.exitCode = dropped.lines.length ? 1 : 0;
