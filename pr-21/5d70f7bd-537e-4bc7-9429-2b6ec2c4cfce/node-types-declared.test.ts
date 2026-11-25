// A probe for issue #16. It is not part of the branch: the issue allows changes to package.json, package-lock.json
// and tsconfig.json only.
//
// Issue #16: package.json does not list @types/node, although the tests use Node's types. They type-check only
// because Node's types arrive through other packages. If a dependency stops bringing them, the type check breaks.
//
// Run it on its own: npx vitest run tests/unit/node-types-declared.test.ts
import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const NAME = '@types/node';

/** A path as it is written from the root on every system. */
const fromRoot = (path: string): string => relative(ROOT, path).split(sep).join('/');
const slash = (path: string): string => path.split(sep).join('/');
const inNodeModules = (path: string): boolean => slash(path).includes('/node_modules/');
/** Whether a path is the package @types/node or a file in it. */
const isNodeTypes = (path: string): boolean => /(^|\/)@types\/node($|\/)/.test(slash(path));

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { devDependencies?: Record<string, string> };
const declared = Object.hasOwn(pkg.devDependencies ?? {}, NAME);

// What "npm run typecheck" checks: the files and the options of tsconfig.json, without this probe itself.
const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const { fileNames: all, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
const SELF = fromRoot(join(ROOT, 'tests', 'unit', 'node-types-declared.test.ts'));
const fileNames = all.filter((file) => fromRoot(file) !== SELF);

const BARE_BUILTINS = new Set(builtinModules.map((name) => name.replace(/^node:/, '')));

/** The Node built-in modules that a file imports by name, such as `node:fs`. */
function nodeBuiltinsIn(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const names = new Set<string>();
  const visit = (node: ts.Node): void => {
    const specifier =
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0] ?? node)
          ? (node.arguments[0] as ts.StringLiteral)
          : undefined;
    if (specifier) {
      const bare = specifier.text.replace(/^node:/, '');
      if (specifier.text.startsWith('node:') || BARE_BUILTINS.has(bare)) names.add(specifier.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...names].sort();
}

// The project's own files that import a Node built-in module.
const users = fileNames
  .filter((file) => !fromRoot(file).startsWith('..'))
  .map((file) => ({ file: fromRoot(file), modules: nodeBuiltinsIn(file) }))
  .filter((user) => user.modules.length > 0);

// How other packages bring Node's types in: a line `/// <reference types="node" />` in a file under node_modules.
const REFERENCE = /^\/\/\/[ \t]*<reference[ \t]+types=(['"])node\1[ \t]*\/>.*$/gm;
const HAS_REFERENCE = /^\/\/\/[ \t]*<reference[ \t]+types=(['"])node\1[ \t]*\/>/m;

/**
 * One run of the type check, in memory. With `othersStop`, the compiler reads files under node_modules without
 * that line: other packages stop bringing Node's types. Nothing on disk changes.
 */
function typeCheck(othersStop: boolean): { nodeTypes: number; referencing: number; errors: string[] } {
  const host = ts.createCompilerHost(options);
  if (othersStop) {
    const readFile = host.readFile.bind(host);
    host.readFile = (path) => {
      const text = readFile(path);
      return text !== undefined && inNodeModules(path) ? text.replace(REFERENCE, '') : text;
    };
  }
  const program = ts.createProgram({ rootNames: fileNames, options, host });
  const files = program.getSourceFiles();
  const referencing = files.filter((file) => inNodeModules(file.fileName) && HAS_REFERENCE.test(file.text)).length;
  const errors = ts
    .getPreEmitDiagnostics(program)
    .filter((diagnostic) => diagnostic.file && !fromRoot(diagnostic.file.fileName).includes('node_modules/'))
    .map((diagnostic) =>
      ts.formatDiagnostic(diagnostic, { getCanonicalFileName: (file) => file, getCurrentDirectory: () => ROOT, getNewLine: () => '\n' }).trimEnd(),
    )
    .sort();
  return { nodeTypes: files.filter((file) => isNodeTypes(file.fileName)).length, referencing, errors };
}

describe("issue #16: the type check uses Node's types", () => {
  it(`package.json lists ${NAME} in devDependencies`, () => {
    const list = users.map((user) => `  ${user.file}: ${user.modules.join(', ')}`).join('\n');
    expect(
      declared,
      `${users.length} files of the type check import a Node built-in module, and ${NAME} is not in devDependencies:\n${list}`,
    ).toBe(true);
  });

  it("the type check still passes when other packages stop bringing Node's types", () => {
    const today = typeCheck(false);
    const then = typeCheck(true);
    expect(then.referencing, "files of other packages that still bring Node's types in the type check").toBe(0);
    const shown = then.errors.length > 30 ? [...then.errors.slice(0, 30), `... and ${then.errors.length - 30} more`] : then.errors;
    expect(
      then.errors,
      `${today.referencing} files under node_modules bring Node's types into the type check by a reference. Without that line, `
        + `${then.nodeTypes} of ${today.nodeTypes} files of ${NAME} are left, and the type check of the project's own files reports `
        + `${then.errors.length} error(s):\n${shown.join('\n')}`,
    ).toEqual([]);
  });
});
