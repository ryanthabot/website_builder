// A probe of issue #116, not a test of the repository: the loader of typed-text-in-the-head.test.ts exactly as it is
// on main at 2dc62db (transpile, STAND_INS, ON_DISK and run, copied line for line), on a file that imports a module
// which imports a file of its own folder. Nothing in it uses import.meta.glob or ?raw, so what stops the run is the
// third fault alone: a module's imports are looked for next to the file run was given first.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { block, blocks, edited, readPlan, section } from '../../tests/unit/plan-read.ts';
import { WITH_LEGAL_LINKS } from '../../tests/unit/plan-files-under-src-site.ts';
import { RENDER_DOCUMENT } from '../../tests/unit/plan-reference-render-document.ts';

const ROOT = process.cwd();
const PLAN = readPlan();
const FILE = 'src/site/generator/render.tsx';
const REQUIRE = createRequire(join(ROOT, 'package.json'));

// ---------- copied from tests/unit/typed-text-in-the-head.test.ts on main (lines 74 to 134) ----------

const transpile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'preact', esModuleInterop: true },
  }).outputText;

const STAND_INS = {
  '../contract/bands': { resolveBands: (bands) => bands },
  '../contract/catalog': { getLayout: () => ({ default: () => null, meta: { band: 'page' } }) },
  '../parts': { BandContext: REQUIRE('preact').createContext('page') },
};

const ON_DISK = new Map();

function run(source, file, root = ROOT) {
  const module = { exports: {} };
  new Function('exports', 'require', transpile(source))(module.exports, (id) => {
    if (id in STAND_INS) return STAND_INS[id];
    if (!id.startsWith('.')) return REQUIRE(id);
    const base = join(root, dirname(file), id.replace(/\?raw$/, ''));
    console.log(`require(${JSON.stringify(id)}) from ${JSON.stringify(file)} -> base ${JSON.stringify(base)}`);
    const path = [`${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.tsx')].find((one) => existsSync(one));
    if (!path) throw new Error(`${file} asks for ${id}, and it is not under ${root}.`);
    if (id.endsWith('?raw')) return readFileSync(path, 'utf8');
    const loaded = ON_DISK.get(path);
    if (loaded) return loaded;
    const held = { exports: {} };
    ON_DISK.set(path, held);
    Object.assign(held, run(readFileSync(path, 'utf8'), path, root));
    return held;
  });
  return module.exports;
}

// ---------- the file, as main's test builds its reference, with the one import Task 1.15 adds ----------

const f1 = block(PLAN, /^### F\.1 /, /^`src\/site\/generator\/render\.tsx`:/);
const spec = blocks(section(PLAN, /^### F\.4 /)).find((one) => one.lang === 'ts' && one.body[0] === 'export interface PageSpec {');
const REFERENCE = [...f1.body, '', ...spec.body, RENDER_DOCUMENT].join('\n');

const put = (folder, path, text) => {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
  return join(folder, path);
};

mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
const project = mkdtempSync(join(ROOT, 'artifacts', 'issue-116-nested-'));
try {
  put(project, FILE, edited(REFERENCE.split('\n'), WITH_LEGAL_LINKS).join('\n'));
  put(project, 'src/site/generator/legal/pages.ts', "import { formFieldsOf } from './fields';\n\nexport function appendLegalLinks(design, content, href) {\n  return formFieldsOf('').length ? content : content;\n}\n");
  put(project, 'src/site/generator/legal/fields.ts', 'export function formFieldsOf(body) {\n  return [];\n}\n');
  console.log('legal/fields.ts is on disk:', existsSync(join(project, 'src/site/generator/legal/fields.ts')));
  try {
    run(readFileSync(join(project, FILE), 'utf8'), FILE, project);
    console.log('RAN');
  } catch (error) {
    console.log(String(error).replaceAll(project, '<project>'));
  }
} finally {
  rmSync(project, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
