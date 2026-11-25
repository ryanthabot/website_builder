// Evidence for issue #16. In memory only, through the TypeScript API: nothing on disk changes.
//
// Both @cloudflare/workers-types and @types/node declare the global `process`, with different types. This shows which
// of the two a test file sees, and in which order the files enter the type check.
//
// Usage: node process-type.mjs <path of the project> [drop]
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

const ROOT = process.argv[2];
const DROP = process.argv[3] === 'drop';
if (!ROOT) throw new Error('Give the path of the project.');
const require = createRequire(join(ROOT, 'package.json'));
const ts = require('typescript');

const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const { fileNames: allFiles, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
const slash = (path) => path.split(sep).join('/');
const fromRoot = (path) => relative(ROOT, path).split(sep).join('/');
const fileNames = allFiles.filter((file) => slash(file) !== `${slash(ROOT)}/tests/unit/node-types-declared.test.ts`);

const REFERENCE = /^\/\/\/[ \t]*<reference[ \t]+types=(['"])node\1[ \t]*\/>.*$/gm;
const host = ts.createCompilerHost(options);
if (DROP) {
  const readFile = host.readFile.bind(host);
  host.readFile = (path) => {
    const text = readFile(path);
    return text !== undefined && slash(path).includes('/node_modules/') ? text.replace(REFERENCE, () => '') : text;
  };
}
const program = ts.createProgram({ rootNames: fileNames, options, host });
const checker = program.getTypeChecker();
const files = program.getSourceFiles();

console.log(`typescript ${ts.version}; other packages' references to the node types ${DROP ? 'dropped' : 'left in place'}`);
console.log(`types list of tsconfig.json: ${JSON.stringify(options.types)}`);
console.log(`first 14 files of the type check:`);
files.slice(0, 14).forEach((file, index) => console.log(`  ${String(index).padStart(4)}  ${fromRoot(file.fileName)}`));
for (const wanted of ['@cloudflare/workers-types/index.d.ts', '@types/node/globals.d.ts', 'undici/types/formdata.d.ts', 'vite/dist/node/index.d.ts']) {
  const index = files.findIndex((file) => slash(file.fileName).endsWith(`/${wanted}`));
  console.log(`  at ${String(index).padStart(4)}  ${wanted}`);
}

const test = files.find((file) => slash(file.fileName).endsWith('/tests/unit/plan-tasks-1-2-to-1-5.test.ts'));
const visit = (node) => {
  if (ts.isIdentifier(node) && node.text === 'process' && node.parent && ts.isPropertyAccessExpression(node.parent)) {
    const type = checker.getTypeAtLocation(node);
    const symbol = checker.getSymbolAtLocation(node);
    const declaredIn = (symbol?.declarations ?? []).map((d) => `${fromRoot(d.getSourceFile().fileName)}:${d.getSourceFile().getLineAndCharacterOfPosition(d.getStart()).line + 1}`);
    console.log(`\n'process' at ${fromRoot(test.fileName)}:${test.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    console.log(`  type: ${checker.typeToString(type)}`);
    console.log(`  declarations: ${declaredIn.join(' | ')}`);
    const env = checker.getTypeAtLocation(node.parent.name);
    console.log(`  'process.env' type: ${checker.typeToString(env)}`);
    return true;
  }
  return ts.forEachChild(node, visit);
};
visit(test);
