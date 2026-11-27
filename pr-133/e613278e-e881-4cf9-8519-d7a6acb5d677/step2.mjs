// Issue #68. What "Step 2: Run and see it fail" prints for a task of plan.md, when the task's code does not exist.
//
// A scratch folder is made under artifacts/ (which git ignores), as a builder would have the repository on the day the
// task starts: the plan's tsconfig.json and vitest.config.ts of Task 1.1, the files of the tasks before this one, and the
// task's own test. The task's own code is left out. Vitest runs there, as `npx vitest run <test>` does.
//
// Usage: node artifacts/issue-68/step2.mjs <task id> [path of plan.md]
// Nothing under src/ or tests/ of the repository is read or changed: every file comes from plan.md.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const TASK = process.argv[2];
if (!TASK) throw new Error('Give the id of a task, such as 1.4.');
const PLAN_FILE = process.argv[3] ?? join(ROOT, 'plan.md');
const PLAN = readFileSync(PLAN_FILE, 'utf8').split(/\r?\n/);
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** One section of the plan, from its heading to the next heading of the same or a higher level. */
function section(heading) {
  const at = PLAN.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, i) => i > at && levelOf(line) >= levelOf(PLAN[at]));
  return { at, lines: PLAN.slice(at, end === -1 ? undefined : end) };
}

/** The fenced blocks of a section, in the order of the plan. `line` counts from 1 in plan.md. */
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
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above] });
    at = close;
  }
  return out;
}

const code = (heading) => blocks(section(heading)).filter((block) => block.lang === 'ts');
const quoted = (line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const headingOf = (id) => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);

/** Every file a builder has on the day Task `id` starts, taken from the plan: the tests of the tasks before, then the code. */
function filesBefore(id) {
  const files = new Map();
  const put = (file, body, line) => {
    if (files.has(file)) throw new Error(`Two blocks of plan.md both give ${file}.`);
    files.set(file, { body, line });
  };
  const order = ['1.2', '1.3', '1.4', '1.5'];
  for (const task of order.slice(0, order.indexOf(id))) {
    const part = section(headingOf(task));
    const tests = part.lines.filter((line) => line.startsWith('- Test: ')).flatMap(quoted);
    const given = code(headingOf(task));
    if (given.length !== tests.length) throw new Error(`Task ${task} names ${tests.length} test files and gives ${given.length} TypeScript blocks.`);
    tests.forEach((file, at) => put(file, given[at].body, given[at].line));
  }
  const appendices = [
    ['1.2', /^## Appendix A: /, 'src/site/spec/design.ts'],
    ['1.3', /^### B\.1 /, 'src/site/spec/content.ts'],
    ['1.3', /^### B\.2 /, 'src/site/spec/schema.ts'],
    ['1.3', /^### B\.3 /, 'src/site/spec/validate.ts'],
    ['1.3', /^### B\.4 /, 'src/site/spec/samples.ts'],
    ['1.4', /^### C\.1 /, 'src/site/tokens/colour.ts'],
    ['1.4', /^### C\.2 /, 'src/site/tokens/roles.ts'],
    ['1.5', /^### C\.3 /, 'src/site/tokens/derive.ts'],
  ];
  for (const [madeBy, heading, file] of appendices) {
    if (order.slice(0, order.indexOf(id)).includes(madeBy)) {
      const block = code(heading)[0];
      if (!block) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
      put(file, block.body, block.line);
    }
  }
  if (order.indexOf(id) > order.indexOf('1.5')) {
    for (const block of code(/^### C\.4 /)) {
      let file = '';
      for (const line of block.body) {
        const name = /^\/\/ (\S+\.ts)$/.exec(line)?.[1];
        if (name) file = `src/site/tokens/presets/${name}`;
        else if (file) files.get(file).body.push(line);
        if (name) put(file, [], block.line);
      }
    }
  }
  const skeleton = blocks(section(/^### Task 1\.1: /));
  const settings = skeleton.find((b) => b.lang === 'json' && b.body.some((line) => line.includes('"compilerOptions"')));
  const runner = skeleton.find((b) => b.lang === 'ts' && b.body[0]?.includes("'vitest/config'"));
  if (!settings || !runner) throw new Error('plan.md gives no tsconfig.json or no vitest.config.ts in Task 1.1.');
  put('tsconfig.json', settings.body, settings.line);
  put('vitest.config.ts', runner.body, runner.line);
  return files;
}

const task = section(headingOf(TASK));
const tests = task.lines.filter((line) => line.startsWith('- Test: ')).flatMap(quoted);
const given = code(headingOf(TASK));
const step2 = task.lines.findIndex((line) => /\*\*Step 2: Run and see it fail\*\*/.test(line));
const runLine = task.lines.slice(step2).find((line) => line.startsWith('Run: ')) ?? '';
const saidLine = task.lines.slice(step2).find((line) => line.startsWith('Expected: ')) ?? '';

const DEEP = process.argv[4] === 'deep';
const folder = DEEP ? mkdtempSync(join(ROOT, 'artifacts', 'issue-68', `step2-${TASK}-`)) : mkdtempSync(join(ROOT, 'artifacts', `step2-${TASK}-`));
const files = filesBefore(TASK);
for (const [file, { body }] of files) {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), `${body.join('\n')}\n`);
}
writeFileSync(join(folder, 'package.json'), '{ "name": "scratch", "private": true, "type": "module" }\n');
tests.forEach((file, at) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), `${given[at].body.join('\n')}\n`);
});

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
env.NO_COLOR = '1';
const ran = spawnSync(process.execPath, [VITEST, 'run', ...tests], { cwd: folder, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const lf = (text) => (text ?? '').replaceAll('\r\n', '\n');

console.log(`plan.md: ${PLAN_FILE}`);
console.log(`Task ${TASK}. The files a builder has, from the plan: ${[...files.keys()].join(', ')}`);
console.log(`The task's test, from the plan: ${tests.join(', ')}`);
console.log(`The plan says, at its Step 2:`);
console.log(`  ${runLine}`);
console.log(`  ${saidLine}`);
console.log(`----- vitest ${JSON.parse(readFileSync(join(ROOT, 'node_modules', 'vitest', 'package.json'), 'utf8')).version}, in ${folder.replace(ROOT, '<repo>')} -----`);
console.log(lf(ran.stdout).trimEnd());
if (lf(ran.stderr).trim()) console.log('----- stderr -----\n' + lf(ran.stderr).trimEnd());
console.log(`----- exit ${ran.status} -----`);
rmSync(folder, { recursive: true, force: true });
