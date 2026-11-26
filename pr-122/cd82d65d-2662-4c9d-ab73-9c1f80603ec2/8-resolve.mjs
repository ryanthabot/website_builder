// Evidence for issue #120: Vite's own resolver, on the two imports the issue names, with the files Task 1.11 has
// made under one plan. Usage, from the repository root:
//   node artifacts/issue-120/resolve.mjs <plan.md> <name of the run>
// The tree holds the test file and the generator as the plan gives them to Task 1.11, and, of the two files the
// imports name, each that a task up to Task 1.11 creates under that plan.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createServer } from 'vite';

const [planPath, name = 'run'] = process.argv.slice(2);
const plan = readFileSync(planPath, 'utf8').split(/\r?\n/);
const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;
const quoted = (line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

function section(heading) {
  const at = plan.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`no heading ${heading}`);
  const end = plan.findIndex((line, i) => i > at && levelOf(line) >= levelOf(plan[at]));
  return { at, lines: plan.slice(at, end === -1 ? undefined : end) };
}

function blocks(part) {
  const out = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(part.lines[at]);
    if (!open) continue;
    const body = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close].startsWith(open[1]); close++) body.push(part.lines[close]);
    let above = at - 1;
    while (above >= 0 && part.lines[above].trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, before: above === -1 ? '' : part.lines[above] });
    at = close;
  }
  return out;
}

/** The task each line of Part 1 is under, or null before the first and after Part 1. */
const taskOfLine = (() => {
  const out = [];
  let task = null;
  for (const line of plan) {
    const heading = /^### (Task 1\.\d+): /.exec(line);
    if (heading) task = heading[1];
    else if (/^## Part [2-5]: /.test(line)) task = null;
    out.push(task);
  }
  return out;
})();
/** The tasks whose "Create" lines name `path`, in the order of the plan. */
const creatorsOf = (path) => plan.flatMap((line, at) => (/^- Create: /.test(line) && quoted(line.split(' (')[0]).includes(path) ? [taskOfLine[at]] : []));

const CHECK_SITE = 'src/site/generator/check-site.mjs';
const STRUCTURE = 'src/site/check/structure.ts';
const isUpTo111 = (id) => Number(id.slice('Task 1.'.length)) <= 11;
const checkSiteBy = creatorsOf(CHECK_SITE);
const structureBy = creatorsOf(STRUCTURE);

// Absolute, because Vite's resolver answers nothing for any import from an importer it is given by a relative path.
const tree = resolve('artifacts', 'issue-120', `tree-${name}`);
rmSync(tree, { recursive: true, force: true });
const put = (path, text) => {
  mkdirSync(dirname(join(tree, path)), { recursive: true });
  writeFileSync(join(tree, path), `${text.join('\n')}\n`);
};
put('package.json', ['{ "type": "module" }']);
put('tests/generated/project.test.ts', blocks(section(/^### Task 1\.11: /)).find((one) => one.before.includes('`tests/generated/project.test.ts`')).body);
put('src/site/generator/project.ts', blocks(section(/^### G\.2 /)).find((one) => one.lang === 'ts' && one.body.some((line) => line.startsWith('export async function generateProject('))).body);
if (checkSiteBy.some(isUpTo111)) put(CHECK_SITE, blocks(section(/^### K\.2 /)).find((one) => one.before.includes(`\`${CHECK_SITE}\``)).body);
if (structureBy.some(isUpTo111)) put(STRUCTURE, ['export {};']);

console.log(`${name}: ${planPath}`);
console.log(`  the "Create" lines that name ${CHECK_SITE} are under: ${checkSiteBy.join(', ') || 'no task'}`);
console.log(`  the "Create" lines that name ${STRUCTURE} are under: ${structureBy.join(', ') || 'no task'}`);

const server = await createServer({ root: tree, configFile: false, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  for (const [file, spec] of [
    ['tests/generated/project.test.ts', '../../src/site/check/structure'],
    ['src/site/generator/project.ts', './check-site.mjs?raw'],
  ]) {
    const importer = join(tree, file);
    const lines = readFileSync(importer, 'utf8').split('\n').filter((line) => line.includes(`from '${spec}'`)).length;
    if (lines === 0) {
      console.log(`  ${file} does not import ${spec}.`);
      continue;
    }
    const resolved = await server.pluginContainer.resolveId(spec, importer);
    console.log(`  ${file} imports ${spec} on ${lines} line(s): ${resolved ? `Vite resolves it, to ${resolved.id.replaceAll('\\', '/').replaceAll(tree.replaceAll('\\', '/'), '').replace(/^\//, '')}` : 'Vite resolves it to NOTHING'}`);
  }
} finally {
  await server.close();
}
console.log(`  the tree holds: ${readdirSync(tree, { recursive: true }).map(String).filter((p) => !p.includes('node_modules')).sort().join(', ')}`);
rmSync(tree, { recursive: true, force: true });
