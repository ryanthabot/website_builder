import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import config, { portOf } from '../../playwright.config';
import weight from '../../playwright.weight.config';
import { blocks, edited, prose, readPlan, section, type Block, type Plan } from './plan-read';

/**
 * Issue #143. The dev server that `playwright.config.ts` starts was on one fixed port, 5199, and a run used whatever
 * ran there. This project's factory runs four agents on one machine, each in its own tree. So a second sweep ran on the
 * first one's server, and its pass or fail was about another tree's code, with nothing to say so.
 *
 * Measured before the change, on `main` at 5b9b27c (Windows, Node 24.21.0, Playwright 1.65.1, Vite 8.3.8), with two
 * copies of the tree under `artifacts/`, one with a fault planted in `src/builder/main.tsx`, and one sweep test that
 * reads the page from the dev server (`artifacts/i143/run.mjs`):
 *
 * - Another tree's server on 5199, and the faulty tree's sweep: `1 passed`, and "the port was already in use, so it
 *   used what runs there".
 * - The clean tree's server up, the faulty tree's sweep: `1 passed`. The faulty tree's server up, the clean tree's
 *   sweep: `1 failed`, `Received: "A planted fault"`.
 * - Both started at the same time, seven rounds. In two both runs read the clean tree's server: the other dev server
 *   logged "Port 30170 is in use, trying another one...", and moved to a port no run reads. In five the faulty tree's
 *   run stopped with `Process from config.webServer was not able to start. Exit code: 1`, and the two rounds whose
 *   output was kept show `listen EADDRINUSE: address already in use 127.0.0.1:9229`.
 * - A sweep whose workers start the helper as the plan gave it: 4 passed and 4 lines `WebSocket server error: Port
 *   24678 is already in use`. The plan's sweep of Task 1.10: 11 passed and 7 lines. Of Task 1.13: 37 passed and 8 lines.
 *
 * So four things are held here, on the files and on the blocks of the plan that give them:
 *
 * - **A port for each tree.** `playwright.config.ts` draws its port from the folder, or takes `DEV_SERVER_PORT`. No
 *   number is fixed, and the command and `port` are the same.
 * - **No silent reuse.** `reuseExistingServer: false`, and `--strictPort`, so a taken port stops the run.
 * - **The hot-reload socket.** The two helpers of the plan start Vite with `ws: false`. A server in middleware mode
 *   would open that socket on 24678, in each worker of Playwright. It is read as text, and it is run: two servers with
 *   the `server` line of a helper, and what Vite prints.
 * - **The inspector of the dev server.** `vite.config.ts` gives it any free port (`inspectorPort: 0`). With the
 *   default, of two dev servers started at once, each on its own port, 12 of 20 rounds had one die on 9229. With `0`,
 *   8 of 8 rounds had both up.
 *
 * And `plan.md` says the same as the files: its blocks of Task 1.1 are the files, line for line; no line names 5199,
 * and Task 4.1 builds `baseURL` on the port the config draws. (Issue #183: the block of Task 1.1 is the file as Task 1.1
 * wrote it, and the file also holds what Tasks 1.13 and 4.1 added since: the project `tools`, and `baseURL` on `port`.
 * Each of the two is read on the file on its own, and neither may name a port.)
 *
 * What follows proves that each reading can fail. Each fault is the file or the plan as issue #143 found it, put back
 * into a copy, and the reading that owns it must report it. A section of the plan is found by its heading and a block by
 * the line above it, never by line number, so that editing the plan does not break this. The probe of the socket runs
 * in a scratch folder under `artifacts/`, which git ignores, and it is removed after the tests.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const CONFIG = 'playwright.config.ts';
/** The configuration of the project `weight` (Task 3.9): one spec, one server, a file of its own. */
const WEIGHT = 'playwright.weight.config.ts';
const VITE = 'vite.config.ts';
/** The workflow of CI, which Task 1.1 gives as a block too (issue #220: the block and the file are held together). */
const WORKFLOW = '.github/workflows/ci.yml';
/** The range `playwright.config.ts` names for its port. */
const FIRST = 10_000;
const LAST = 19_999;
const SOCKET = 'WebSocket server error';
/** The one line K.3 gives the project `tools`, which Task 1.13 adds to `playwright.config.ts` after Task 1.1: the list of the projects gains it and nothing else. */
const TOOLS_PROJECT = "    { name: 'tools', testMatch: /tests\\/tools\\/.*\\.spec\\.ts/, workers: 4 },";
/** What Task 4.1 adds to the line of `use`: the address of every end-to-end test, on the port the config draws. */
const BASE_URL = ', baseURL: `http://localhost:${port}`';
/** The line of comment Task 4.1 puts above it. */
const BASE_URL_COMMENT = "  // Task 4.1: the address of every end-to-end test is the dev server's own, on the port `webServer` starts it on.";
/**
 * What Task 4.7 adds to the three projects of the end-to-end tests (issue #229): the specs of tests/e2e/api share one
 * database, and two files that ran at once in CI wrote over each other. The comment it puts above them, the project
 * `api`, and what the two projects of the browser gain on their own lines. The plan gives the three lines under
 * Task 4.7, with the reason above them; the block of Task 1.1 stays as Task 1.1 wrote it.
 */
const API_COMMENT = [
  "    // The specs of tests/e2e/api talk to one database, the dev server's, so they cannot run at once: in CI one file",
  '    // made the first administrator while another asked whether any existed, and one counted the designs while',
  '    // another sent one (issue #229). So they have a project of their own, in ONE worker, one file after another in',
  '    // the order of their names. `admin-auth.spec.ts` comes first by its name: it is the only file that may find no',
  '    // administrator, and it makes the first one. A spec of that folder must not depend on what an earlier file left,',
  '    // except on the first administrator. The specs of the dashboard (issue #240) join this project. The two projects',
  '    // of the browser leave that folder to it and run after it (`dependencies`), because the admin pages make the',
  '    // first administrator too. A run of one spec of the browser alone may say `--no-deps`.',
].join('\n');
/** The three lines Task 4.7 gives as a block: the project `api`, then the two projects of the browser with what they gained. With Task 3.9 (PR #248) the two projects of the browser already leave the weight spec out, so their `testIgnore` is a list of the two: the folder of the `api` specs and that spec. */
const API_LINES = [
  "    { name: 'api', testMatch: /tests\\/e2e\\/api\\/.*\\.spec\\.ts/, workers: 1, fullyParallel: false, use: { ...devices['Desktop Chrome']! } },",
  "    { name: 'e2e', testMatch: /tests\\/e2e\\/.*\\.spec\\.ts/, testIgnore: [/tests\\/e2e\\/api\\//, /tests\\/e2e\\/public-weight\\.spec\\.ts/], dependencies: ['api'], use: { ...devices['Desktop Chrome']! } },",
  "    { name: 'e2e-phone', testMatch: /tests\\/e2e\\/.*\\.spec\\.ts/, testIgnore: [/tests\\/e2e\\/api\\//, /tests\\/e2e\\/public-weight\\.spec\\.ts/], dependencies: ['api'], use: { ...devices['Pixel 5']! } },",
];
/** The comment and the project `api`, as the file holds them one after the other. */
const API_PROJECT = `${API_COMMENT}\n${API_LINES[0]}\n`;
/** What each project of the browser holds on its own line, between its `testMatch` and its `use`: Task 4.7's `api` folder and `dependencies`, round Task 3.9's exclusion of the weight spec. */
const ON_A_BROWSER_PROJECT = "testIgnore: [/tests\\/e2e\\/api\\//, /tests\\/e2e\\/public-weight\\.spec\\.ts/], dependencies: ['api'], ";
/** What Task 3.9 left on that line, which the block of Task 1.1 holds (PR #248): the weight spec is not read on the dev server. */
const WEIGHT_ON_A_BROWSER_PROJECT = 'testIgnore: /tests\\/e2e\\/public-weight\\.spec\\.ts/, ';
/** What is said when a project of the browser reads the weight spec again. */
const WITH_THE_WEIGHT = `${CONFIG} does not leave tests/e2e/public-weight.spec.ts out of both projects of the browser: it would be read on the dev server too, where the first screen is over the limit.`;
/** The line above the block of Task 4.7 that gives the three lines. */
const API_LINES_ABOVE = "The three lines `playwright.config.ts` holds for the last bullet above the steps, in the order of its list of projects. The block comes last, because the first block of TypeScript in a task is read as the task's spec:";
/** What Task 4.7 says of the reason, in its prose: each is looked for as it is written here. */
const SAID_OF_ISOLATION = ['they cannot run at once', 'must not depend on what an earlier file left, except on the first administrator', 'The specs of the dashboard to come'];

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const headingOfTask = (id: string): RegExp => new RegExp(`^### Task ${id.replaceAll('.', String.raw`\.`)}: `);
const headingOfPart = (name: string): RegExp => new RegExp(`^### ${name.replaceAll('.', String.raw`\.`)} `);
const textOf = (one: { body: string[] }): string => `${one.body.join('\n')}\n`;

/** The block under `heading` whose line above is exactly `named`, for `what`. There must be one: two are an error. */
function blockNamed(plan: Plan, heading: RegExp, named: string, what: string): Block {
  const found = blocks(section(plan, heading)).filter((one) => one.before === named);
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} blocks under ${heading} whose line above is "${named}", for ${what}. This reads one.`);
  return found[0]!;
}

// ---------- Readings ----------

/**
 * What is wrong with the text of a `playwright.config.ts`, as a report says it. Nothing wrong gives an empty list.
 * `where` says where the text is: the file, or the block of the plan.
 */
function wrongInPlaywrightConfig(source: string, where: string): string[] {
  const wrong: string[] = [];
  for (const [found, said] of [
    [/^\s*port: (\d+),?$/m, 'for `port`'],
    [/--port (\d+)\b/, 'after `--port` in the command of the dev server'],
    [/url: 'http:\/\/localhost:(\d+)'/, 'in the address of `webServer`'],
  ] as const) {
    const fixed = found.exec(source);
    if (fixed) wrong.push(`${where} names one fixed port, ${fixed[1]}, ${said}. Two trees on one machine would then start their dev servers on the same port.`);
  }
  if (!/^\s*reuseExistingServer: false,$/m.test(source)) {
    wrong.push(`${where} does not say \`reuseExistingServer: false\`. A run may then use a server that another tree started, and report on that tree's code.`);
  }
  const port = /^\s*port(?:: ([^,]+))?,\s*$/m.exec(source);
  // `port,` on its own is the shorthand for `port: port`.
  const portExpr = port?.[1] ?? (port ? 'port' : undefined);
  const command = /^\s*command: (.+),$/m.exec(source)?.[1];
  if (!portExpr || !command) wrong.push(`${where} does not give \`port\` and \`command\` each on a line of their own. This cannot read which port the dev server is started on, and which one the run waits for.`);
  else if (!command.includes(`--port \${${portExpr}}`) && !command.includes(`--port ${portExpr}`)) {
    wrong.push(`${where} starts the dev server on another port than the one the run waits for: \`port\` is ${portExpr}, and the command is ${command}.`);
  }
  if (command && !/--strictPort\b/.test(command)) {
    wrong.push(`${where} does not start Vite with \`--strictPort\`. A port that is taken would move the dev server to the next one, which no run reads.`);
  }
  return wrong;
}

/** What is wrong with the text of a `vite.config.ts`, as a report says it. Nothing wrong gives an empty list. */
function wrongInViteConfig(source: string, where: string): string[] {
  const call = /cloudflare\((\{[^}]*\})?\)/.exec(source);
  if (!call) return [];
  const given = /\binspectorPort: ([^,}]+)/.exec(call[1] ?? '')?.[1]?.trim();
  if (given === undefined) return [`${where} calls \`cloudflare()\` with no \`inspectorPort\`. Each dev server then takes 9229 first, and of two started at once on one machine, one dies on it.`];
  if (!/^(0|false)$/.test(given)) return [`${where} names one fixed inspector port for the dev server, ${given}. Of two dev servers started at once on one machine, one dies on it.`];
  return [];
}

/** The two helpers of the plan that start a Vite server: where each block is. */
const HELPERS = [
  { part: 'Task 1.10', path: 'tests/helpers/page.ts', heading: headingOfTask('1.10'), named: '`tests/helpers/page.ts`:' },
  { part: 'K.3', path: 'tests/helpers/vite.ts', heading: headingOfPart('K.3'), named: '`tests/helpers/vite.ts`:' },
] as const;
type Helper = (typeof HELPERS)[number];

/**
 * The `server` option of the `createServer` of a helper: the line of the plan it is on, counted from 1, and its text.
 * Null when the helper gives none.
 */
function serverOf(plan: Plan, helper: Helper): { line: number; text: string } | null {
  const one = blockNamed(plan, helper.heading, helper.named, helper.path);
  const at = one.body.findIndex((line) => line.includes('createServer({'));
  if (at === -1) throw new Error(`The block of ${helper.path} under ${helper.part} no longer calls createServer({ ... }), as this reads it.`);
  const end = one.body.findIndex((line, index) => index > at && line.trimStart().startsWith('})'));
  const found = one.body.slice(at + 1, end === -1 ? undefined : end).findIndex((line) => /^\s*server:/.test(line));
  return found === -1 ? null : { line: one.line + at + 1 + found, text: one.body[at + 1 + found]!.trim() };
}

/** Whether a helper's server keeps a hot-reload socket, as a report says it. Nothing wrong gives an empty list. */
function wrongInHelper(plan: Plan, helper: Helper): string[] {
  const server = serverOf(plan, helper);
  if (!server) return [`${helper.part} starts the Vite server of ${helper.path} with no \`server\` option.`];
  const wrong: string[] = [];
  if (!/\bws: false\b/.test(server.text)) {
    wrong.push(
      `plan.md line ${server.line}: the Vite server of ${helper.path} (${helper.part}) is told nothing about its hot-reload socket. In middleware mode it opens one on the fixed port 24678, and Vite prints "${SOCKET}: Port 24678 is already in use" on a run that passes.`,
    );
  }
  const fixed = /\b(?:ws|hmr): \{[^}]*\bport: (\d+)/.exec(server.text);
  if (fixed) wrong.push(`plan.md line ${server.line}: the hot-reload socket of ${helper.path} (${helper.part}) is given one fixed port, ${fixed[1]}.`);
  return wrong;
}

/** The first 90 characters of a line of the plan, as a report quotes it. */
const quoted = (line: string): string => line.trim().slice(0, 90);
/** The line of the plan that names the fixed port 5199, as a report says it. */
const NAMES_5199 = (plan: Plan, part: string): string => {
  const at = plan.findIndex((line) => line.includes(part));
  if (at === -1) throw new Error(`No line of this copy of the plan includes "${part}", so its line number cannot be read.`);
  return `plan.md line ${at + 1} names the fixed port 5199: ${quoted(plan[at]!)}`;
};

/** The lines of the plan that name the port the issue found, and what Task 4.1 says of `baseURL`. */
function wrongPortsIn(plan: Plan): string[] {
  const wrong: string[] = [];
  plan.forEach((line, at) => {
    if (/\b5199\b/.test(line)) wrong.push(`plan.md line ${at + 1} names the fixed port 5199: ${quoted(line)}`);
  });
  const task = section(plan, headingOfTask('4.1'));
  // The prose of the task, and never the code it gives: one of its blocks is a test that names the flag itself.
  const added = prose(task).find(({ text }) => /^Add .*`baseURL[^`]*`.*`playwright\.config\.ts`/.test(text));
  if (!added) wrong.push('Task 4.1 does not say to add `baseURL` to `use` in `playwright.config.ts`.');
  else {
    const fixed = /localhost:(\d+)/.exec(added.text);
    if (fixed) wrong.push(`plan.md line ${added.line}: Task 4.1 gives \`baseURL\` a fixed port, ${fixed[1]}: ${quoted(added.text)}`);
    if (!added.text.includes('`port`')) wrong.push(`plan.md line ${added.line}: Task 4.1 does not say that \`baseURL\` is built on the \`port\` the config draws: ${quoted(added.text)}`);
  }
  // The flag for a project with no test was never in the config: it is on the script `test:e2e` of package.json.
  for (const { line: at, text } of prose(task)) {
    if (/passWithNoTests/.test(text)) {
      wrong.push(`plan.md line ${at}: Task 4.1 names \`passWithNoTests\`, which \`playwright.config.ts\` never had. The flag is \`--pass-with-no-tests\` on the script \`test:e2e\` of package.json, which Task 4.12 removes: ${quoted(text)}`);
    }
  }
  return wrong;
}

/** What is wrong with the `baseURL` of a `playwright.config.ts` as Task 4.1 leaves it, as a report says it. Nothing wrong gives an empty list. */
function wrongBaseURLIn(source: string, where: string): string[] {
  if (source.includes(BASE_URL)) return [];
  const other = /baseURL: ([^,}]+)/.exec(source)?.[1]?.trim();
  return [
    other
      ? `${where} builds \`baseURL\` on ${other}, and not on the \`port\` the config draws. A run would then ask another server than the one \`webServer\` starts.`
      : `${where} gives no \`baseURL\`. Task 4.1 adds it to \`use\`, on the port the config draws: without it no end-to-end test has an address.`,
  ];
}

/**
 * What is wrong with the three projects Task 4.7 gives (issue #229), as a report says it. `source` is the config, or
 * a copy of it; `block` is the block of Task 4.7 that gives the lines, when the plan holds it. Nothing wrong gives an
 * empty list.
 */
function wrongInIsolation(source: string, block: Block | undefined): string[] {
  const wrong: string[] = [];
  if (!source.includes(API_PROJECT)) {
    wrong.push(`${CONFIG} does not hold the comment and the project \`api\` that Task 4.7 gives, as it gives them: the specs of tests/e2e/api would run at once on one database again.`);
  }
  // Exactly the two projects of the browser carry it: the first line of the block has none.
  if (source.split(ON_A_BROWSER_PROJECT).length !== 3) {
    wrong.push(`${CONFIG} does not give both projects of the browser \`testIgnore\` and \`dependencies: ['api']\`: they would run the specs of tests/e2e/api a second time, and at the same time as the project \`api\`.`);
  }
  if (!block) wrong.push(`Task 4.7 gives no block whose line above is "${API_LINES_ABOVE}", and this reads one.`);
  else if (textOf(block) !== `${API_LINES.join('\n')}\n`) wrong.push('The block of the three projects in Task 4.7 is not the three lines the file holds, line for line.');
  return wrong;
}

/** What is wrong with the plan, as Task 4.7 says why the specs of tests/e2e/api run one after another: the block of the three lines, and the reason in its prose. */
function wrongIsolationInPlan(plan: Plan): string[] {
  const wrong: string[] = [];
  const task = section(plan, headingOfTask('4.7'));
  wrong.push(...wrongInIsolation(file(CONFIG), blocks(task).find((one) => one.before === API_LINES_ABOVE)));
  const words = prose(task).map(({ text }) => text).join('\n');
  for (const said of SAID_OF_ISOLATION) {
    if (!words.includes(said)) wrong.push(`Task 4.7 does not say "${said}" of the specs of tests/e2e/api, which ${CONFIG} runs one after another for that reason.`);
  }
  return wrong;
}

/** What is wrong, as Task 3.9 says the weight of a public page is read (PR #248): each project of the browser leaves tests/e2e/public-weight.spec.ts out, since it is read on the production build by a configuration of its own. Nothing wrong gives an empty list. */
function wrongInWeight(source: string): string[] {
  const lines = source.split('\n').filter((line) => /name: 'e2e(-phone)?',/.test(line));
  return lines.length === 2 && lines.every((line) => line.includes('/tests\\/e2e\\/public-weight\\.spec\\.ts/')) ? [] : [WITH_THE_WEIGHT];
}

/** What the plan says that the files do not, as a report says it. Nothing wrong gives an empty list. */
function wrongInPlan(plan: Plan): string[] {
  const wrong: string[] = [];
  for (const [path, read] of [
    [CONFIG, wrongInPlaywrightConfig],
    [VITE, wrongInViteConfig],
  ] as const) {
    const block = textOf(blockNamed(plan, headingOfTask('1.1'), `\`${path}\`:`, path));
    // The file holds the project `tools` once Task 1.13 adds it, and `baseURL` once Task 4.1 adds it; the block of
    // Task 1.1 holds neither. `wrongBaseURLIn` reads what Task 4.1 added to the file itself. It holds the comment and
    // the project `api` once Task 4.7 adds them, and the two projects of the browser carry what they gained: the block
    // of Task 1.1 holds neither. `wrongInIsolation` reads what Task 4.7 added, against the block of Task 4.7.
    const onDisk =
      path === CONFIG
        ? file(path)
            .replace(`${TOOLS_PROJECT}\n`, '')
            .replace(`${BASE_URL_COMMENT}\n`, '')
            .replace(BASE_URL, '')
            .replace(API_PROJECT, '')
            .replaceAll(ON_A_BROWSER_PROJECT, WEIGHT_ON_A_BROWSER_PROJECT)
        : file(path);
    if (block !== onDisk) {
      const lines = [block, onDisk].map((one) => one.split('\n'));
      const at = lines[0]!.findIndex((line, index) => line !== lines[1]![index]);
      wrong.push(
        `The block of ${path} in Task 1.1 is not the file, line for line. They first differ on line ${at + 1} of the file: the file says "${(lines[1]![at] ?? '').trim()}", and the plan says "${(lines[0]![at] ?? '').trim()}".`,
      );
    }
    wrong.push(...read(block, `The block of ${path} in Task 1.1`));
  }
  for (const helper of HELPERS) wrong.push(...wrongInHelper(plan, helper));
  wrong.push(...wrongPortsIn(plan));
  wrong.push(...wrongIsolationInPlan(plan));
  wrong.push(...wrongInWeight(file(CONFIG)));
  return wrong;
}

/**
 * What is wrong when the block of the workflow in Task 1.1 is not the file, line for line, as a report says (issue
 * #220). Nothing wrong gives an empty list. `onDisk` is the text the file is compared with: the file itself, or a copy
 * with a fault in it.
 */
function wrongInWorkflowBlock(plan: Plan, onDisk = file(WORKFLOW)): string[] {
  const found = blocks(section(plan, headingOfTask('1.1'))).filter((one) => one.lang === 'yaml' && one.before.startsWith(`\`${WORKFLOW}\`.`));
  if (found.length !== 1) return [`plan.md gives ${found.length} yaml blocks under Task 1.1 whose line above names \`${WORKFLOW}\`. This reads one.`];
  const block = textOf(found[0]!);
  if (block === onDisk) return [];
  const lines = [block, onDisk].map((one) => one.split('\n'));
  const at = lines[0]!.findIndex((line, index) => line !== lines[1]![index]);
  return [
    `The block of ${WORKFLOW} in Task 1.1 is not the file, line for line. They first differ on line ${at + 1} of the file: the file says "${(lines[1]![at] ?? '').trim()}", and the plan says "${(lines[0]![at] ?? '').trim()}".`,
  ];
}

// ---------- The socket, by a run ----------

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];

/**
 * How many times Vite prints "WebSocket server error" when two servers are started with the `server` option of a
 * helper, one after the other and both up at once, as the workers of a sweep start them. A run of Node in a scratch
 * folder: what Vite prints is read from the stderr of that run, and nothing else prints there.
 */
function socketLines(plan: Plan, helper: Helper): number {
  const server = serverOf(plan, helper);
  if (!server) throw new Error(`The helper of ${helper.part} gives no \`server\` option, so no server can be started with it.`);
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'plan-ports-'));
  FOLDERS.push(folder);
  writeFileSync(
    join(folder, 'probe.mjs'),
    [
      "import { createServer } from 'vite';",
      `const server = ${server.text.replace(/^server: /, '').replace(/,$/, '')};`,
      "const options = { root: '.', configFile: false, logLevel: 'error', appType: 'custom', server };",
      'const first = await createServer(options);',
      'const second = await createServer(options);',
      'await new Promise((resolve) => setTimeout(resolve, 500));',
      'await first.close();',
      'await second.close();',
      '',
    ].join('\n'),
  );
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
  const ran = spawnSync(process.execPath, ['probe.mjs'], { cwd: folder, env: { ...env, NO_COLOR: '1', FORCE_COLOR: '0' }, encoding: 'utf8', timeout: 120_000 });
  if (ran.error) throw ran.error;
  if (ran.status !== 0) throw new Error(`The probe of the server of ${helper.path} exited with ${ran.status}:\n${ran.stdout}\n${ran.stderr}`);
  return ran.stderr.split(/\r?\n/).filter((line) => line.includes(SOCKET)).length;
}

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
});

// ---------- The files, as the repository has them ----------

const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
if (!webServer) throw new Error(`${CONFIG} gives no \`webServer\`.`);

describe('playwright.config.ts and vite.config.ts, as the repository has them', () => {
  it('say nothing wrong, read as text', () => {
    expect(wrongInPlaywrightConfig(file(CONFIG), CONFIG)).toEqual([]);
    expect(wrongBaseURLIn(file(CONFIG), CONFIG)).toEqual([]);
    expect(wrongInViteConfig(file(VITE), VITE)).toEqual([]);
  });

  it('give every end-to-end test the address of the dev server the run starts', () => {
    expect(file(CONFIG)).toContain(`use: { trace: 'retain-on-failure'${BASE_URL} },`);
    expect(config.use?.baseURL).toBe(`http://localhost:${webServer.port}`);
  });

  it('start exactly the one server it started before, and read the weight of a public page in a configuration of its own (Task 3.9)', () => {
    // A Playwright run starts every server its configuration names. As a second server in this configuration, the
    // preview of the production build was started by the sweep's runs and by the end-to-end runs too (CI run
    // 46151688918: seventeen sweep jobs failed inside a minute). So this configuration names one server, the dev server.
    expect(config.webServer && !Array.isArray(config.webServer) ? 'one server' : `several: ${JSON.stringify(config.webServer)}`).toBe('one server');
    expect(config.projects?.map((one) => one.name)).toEqual(['sweep', 'api', 'e2e', 'e2e-phone', 'tools']);
    // The two end-to-end projects read every spec under tests/e2e but the weight's, which is not read on the dev server.
    for (const name of ['e2e', 'e2e-phone']) {
      expect(config.projects?.find((one) => one.name === name)?.testMatch, name).toEqual(/tests\/e2e\/.*\.spec\.ts/);
      expect(String(config.projects?.find((one) => one.name === name)?.testIgnore), name).toContain('public-weight');
    }
    // Since the merge of PR #249 the same `testIgnore` leaves the folder of the `api` specs to the project `api` (Task
    // 4.7), and the three lines of Task 4.7 are the file's lines with both. Known-bad: the weight spec put back into the
    // first project of the browser's line is reported, as a line the file no longer holds.
    const three = blocks(section(PLAN, headingOfTask('4.7'))).find((one) => one.before === API_LINES_ABOVE);
    expect(wrongInIsolation(file(CONFIG), three)).toEqual([]);
    const again = file(CONFIG).replace('[/tests\\/e2e\\/api\\//, /tests\\/e2e\\/public-weight\\.spec\\.ts/]', '[/tests\\/e2e\\/api\\//]');
    expect(again).not.toBe(file(CONFIG));
    expect(wrongInWeight(file(CONFIG))).toEqual([]);
    expect(wrongInWeight(again)).toEqual([WITH_THE_WEIGHT]);
    // That spec has a configuration of its own: one project, one server, a preview of the production build on the port
    // next to the dev server's, started by no run that did not start it. `npm run test:weight` runs that file alone.
    expect(weight.projects?.map((one) => one.name)).toEqual(['weight']);
    expect(weight.projects?.[0]?.testMatch).toEqual(/tests\/e2e\/public-weight\.spec\.ts/);
    expect(weight.webServer && !Array.isArray(weight.webServer) ? 'one server' : `several: ${JSON.stringify(weight.webServer)}`).toBe('one server');
    const preview = weight.webServer as Exclude<typeof weight.webServer, unknown[] | undefined>;
    expect(preview.port).toBe(Number(webServer.port) < 65_535 ? Number(webServer.port) + 1 : Number(webServer.port) - 1);
    expect(preview.reuseExistingServer).toBe(false);
    expect(preview.command).toContain(`npm run build && npm run preview -- --port ${preview.port} --strictPort`);
    expect(weight.use?.baseURL).toBe(`http://localhost:${preview.port}`);
    // The readings of this file on that configuration too: nothing wrong as it is, and a preview a run may reuse is reported.
    expect(wrongInPlaywrightConfig(file(WEIGHT).replace('reuseExistingServer: false,', 'reuseExistingServer: true,'), WEIGHT)).toEqual([REUSE(WEIGHT)]);
    expect(wrongInPlaywrightConfig(file(WEIGHT), WEIGHT)).toEqual([]);
    expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['test:weight']).toBe('playwright test --config playwright.weight.config.ts');
  });

  it('as a run reads the config: it never uses a server it did not start, and it waits for the port it starts the dev server on', () => {
    expect(webServer.reuseExistingServer).toBe(false);
    expect(webServer.command).toContain(`--port ${webServer.port} --strictPort`);
    const setting = process.env.DEV_SERVER_PORT;
    const drawn = portOf(fileURLToPath(new URL('../../', import.meta.url)), '');
    // The config draws its port from the folder its file is in, unless the environment names one.
    expect(webServer.port).toBe(setting ? Number(setting) : drawn);
    console.log(`The port drawn for this tree: ${drawn}. DEV_SERVER_PORT: ${setting ?? 'not set'}. The config starts its dev server with "${webServer.command}".`);
  });

  it('give two trees two ports, each inside the range the config names', () => {
    const ports = Array.from({ length: 300 }, (_, at) => portOf(join(ROOT, 'tree', String(at)), ''));
    for (const port of ports) {
      expect(port).toBeGreaterThanOrEqual(FIRST);
      expect(port).toBeLessThanOrEqual(LAST);
    }
    // Of 300 folders over 10,000 ports a few share one. A hash that gave one port to all of them would fail here.
    expect(new Set(ports).size).toBeGreaterThan(270);
    expect(portOf(join(ROOT, 'tree', 'one'), '')).not.toBe(portOf(join(ROOT, 'tree', 'two'), ''));
    console.log(`${new Set(ports).size} different ports for 300 folders.`);
  });

  it('let DEV_SERVER_PORT name the port, and refuse what is no port', () => {
    expect(portOf('C:\\trees\\one', '23456')).toBe(23456);
    expect(portOf('C:\\trees\\one', '')).toBe(portOf('C:\\trees\\one'));
    for (const setting of ['80', '70000', '5199.5', 'http://localhost:5199', '  ']) {
      expect(() => portOf('C:\\trees\\one', setting), setting).toThrow(`DEV_SERVER_PORT is "${setting}", and it must be a port from 1024 to 65535.`);
    }
  });
});

// ---------- The plan, as it is ----------

describe('plan.md says the same as the files', () => {
  it('its blocks of Task 1.1 are the files, line for line, and they hold the points', () => {
    expect(wrongInPlan(PLAN)).toEqual([]);
  });

  it('its block of the workflow in Task 1.1 is the file, line for line (issue #220)', () => {
    expect(wrongInWorkflowBlock(PLAN)).toEqual([]);
  });

  it.each(HELPERS)('the Vite server of $path ($part) prints no "WebSocket server error", by a run', (helper) => {
    expect(socketLines(PLAN, helper)).toBe(0);
  });
});

// ---------- The same readings, with each fault of issue #143 put back ----------

/** A copy of the plan where `from` gives way to `to` on one line of one block, found by its heading and the line above it. */
function editedIn(plan: Plan, heading: RegExp, named: string, from: string, to: string): Plan {
  const one = blockNamed(plan, heading, named, named);
  const at = one.body.indexOf(from);
  if (at === -1) throw new Error(`"${from}" is on no line of the block whose line above is "${named}", so this fault cannot be planted.`);
  const out = [...plan];
  out[one.line - 1 + at] = to;
  return out;
}

const GOOD_COMMAND = '    command: `node scripts/dev-vars.mjs write && npm run dev -- --port ${port} --strictPort`,';
const OLD_COMMAND = "    command: 'npm run dev -- --port 5199',";
const GOOD_SOCKET = '    server: { middlewareMode: true, ws: false },';
const OLD_SOCKET = '    server: { middlewareMode: true },';
const BLOCK = (path: string): string => `The block of ${path} in Task 1.1`;
const FIXED_PORT = (where: string, said: string): string => `${where} names one fixed port, 5199, ${said}. Two trees on one machine would then start their dev servers on the same port.`;
const REUSE = (where: string): string => `${where} does not say \`reuseExistingServer: false\`. A run may then use a server that another tree started, and report on that tree's code.`;
const SOCKET_KEPT = (helper: Helper, line: number): string =>
  `plan.md line ${line}: the Vite server of ${helper.path} (${helper.part}) is told nothing about its hot-reload socket. In middleware mode it opens one on the fixed port 24678, and Vite prints "${SOCKET}: Port 24678 is already in use" on a run that passes.`;

describe('the same readings, with each fault of issue #143 put back', () => {
  it('report a fixed port in the file, and a run that waits for another port than it starts the server on', () => {
    const asFound = file(CONFIG).replace(GOOD_COMMAND, "    command: 'npm run dev -- --port 5199 --strictPort',").replace(/^ {4}port,$/m, '    port: 5199,');
    // The fault is in the copy, and nowhere else.
    expect(asFound).not.toBe(file(CONFIG));
    expect(wrongInPlaywrightConfig(asFound, CONFIG)).toEqual([FIXED_PORT(CONFIG, 'for `port`'), FIXED_PORT(CONFIG, 'after `--port` in the command of the dev server')]);
    const other = file(CONFIG).replace('--port ${port} --strictPort', '--port 5199 --strictPort');
    expect(wrongInPlaywrightConfig(other, CONFIG)).toEqual([
      FIXED_PORT(CONFIG, 'after `--port` in the command of the dev server'),
      `${CONFIG} starts the dev server on another port than the one the run waits for: \`port\` is port, and the command is \`${OWN_STEP}npm run dev -- --port 5199 --strictPort\`.`,
    ]);
  });

  it('report a file that lets a run use a server it did not start', () => {
    expect(wrongInPlaywrightConfig(file(CONFIG).replace('reuseExistingServer: false,', 'reuseExistingServer: true,'), CONFIG)).toEqual([REUSE(CONFIG)]);
  });

  it('report a file whose dev server moves to another port when its own is taken', () => {
    expect(wrongInPlaywrightConfig(file(CONFIG).replace(' --strictPort`', '`'), CONFIG)).toEqual([
      `${CONFIG} does not start Vite with \`--strictPort\`. A port that is taken would move the dev server to the next one, which no run reads.`,
    ]);
  });

  it('report the block of Task 1.1 as the issue found it: one fixed port, and a server another tree started', () => {
    // The reuse rule is planted in the block of playwright.config.ts alone (Task 3.9 gives the project `weight` a
    // configuration of its own, whose block in Task 3.9 says the same rule on its own line).
    const asFound = editedIn(
      edited(PLAN, [
        { from: GOOD_COMMAND, to: OLD_COMMAND },
        { from: /^ {4}port,$/, to: '    port: 5199,' },
      ]),
      headingOfTask('1.1'),
      `\`${CONFIG}\`:`,
      '    reuseExistingServer: false,',
      '    reuseExistingServer: true,',
    );
    // The faults are in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(file(CONFIG)).toContain('reuseExistingServer: false,');
    expect(wrongInPlan(asFound)).toEqual([
      expect.stringMatching(/^The block of playwright\.config\.ts in Task 1\.1 is not the file, line for line\. They first differ on line \d+ of the file: /),
      FIXED_PORT(BLOCK(CONFIG), 'for `port`'),
      FIXED_PORT(BLOCK(CONFIG), 'after `--port` in the command of the dev server'),
      REUSE(BLOCK(CONFIG)),
      `${BLOCK(CONFIG)} does not start Vite with \`--strictPort\`. A port that is taken would move the dev server to the next one, which no run reads.`,
      NAMES_5199(asFound, OLD_COMMAND.trim()),
      NAMES_5199(asFound, 'port: 5199,'),
    ]);
  });

  it('report the fixed port put back in the block alone', () => {
    const asFound = edited(PLAN, [{ from: GOOD_COMMAND, to: OLD_COMMAND }, { from: /^ {4}port,$/, to: '    port: 5199,' }]);
    expect(wrongInPlan(asFound)).toEqual([
      expect.stringMatching(/^The block of playwright\.config\.ts in Task 1\.1 is not the file, line for line\. They first differ on line \d+ of the file: /),
      FIXED_PORT(BLOCK(CONFIG), 'for `port`'),
      FIXED_PORT(BLOCK(CONFIG), 'after `--port` in the command of the dev server'),
      `${BLOCK(CONFIG)} does not start Vite with \`--strictPort\`. A port that is taken would move the dev server to the next one, which no run reads.`,
      NAMES_5199(asFound, OLD_COMMAND.trim()),
      NAMES_5199(asFound, 'port: 5199,'),
    ]);
  });

  it('report the silent reuse put back in the block alone', () => {
    expect(wrongInPlan(editedIn(PLAN, headingOfTask('1.1'), `\`${CONFIG}\`:`, '    reuseExistingServer: false,', '    reuseExistingServer: true,'))).toEqual([
      expect.stringMatching(/^The block of playwright\.config\.ts in Task 1\.1 is not the file, line for line\. They first differ on line \d+ of the file: /),
      REUSE(BLOCK(CONFIG)),
    ]);
  });

  it('report a helper whose server keeps its hot-reload socket, and Vite prints the line on a run', () => {
    for (const helper of HELPERS) {
      const asFound = editedIn(PLAN, helper.heading, helper.named, GOOD_SOCKET, OLD_SOCKET);
      // The fault is in the copy of the plan, and nowhere else.
      expect(asFound).not.toEqual(PLAN);
      expect(wrongInHelper(asFound, helper)).toEqual([SOCKET_KEPT(helper, serverOf(PLAN, helper)!.line)]);
    }
    // The same helper as the issue found it, run: two servers with its `server` line, and the line is printed.
    const asFound = editedIn(PLAN, HELPERS[0].heading, HELPERS[0].named, GOOD_SOCKET, OLD_SOCKET);
    expect(socketLines(asFound, HELPERS[0])).toBeGreaterThan(0);
    // A socket on a port of its own is one fixed port as well.
    const own = editedIn(PLAN, HELPERS[1].heading, HELPERS[1].named, GOOD_SOCKET, '    server: { middlewareMode: true, hmr: { port: 24679 } },');
    expect(wrongInHelper(own, HELPERS[1])).toEqual([
      SOCKET_KEPT(HELPERS[1], serverOf(PLAN, HELPERS[1])!.line),
      `plan.md line ${serverOf(PLAN, HELPERS[1])!.line}: the hot-reload socket of ${HELPERS[1].path} (K.3) is given one fixed port, 24679.`,
    ]);
  });

  it('report a dev server whose inspector port is fixed again', () => {
    // Task 3.9 adds `homePlugin()` to the same line; the fault is planted into the line as the plan now has it.
    const asFound = edited(PLAN, [{ from: '  plugins: [preact(), cloudflare({ inspectorPort: 0 }), homePlugin()],', to: '  plugins: [preact(), cloudflare(), homePlugin()],' }]);
    expect(wrongInPlan(asFound)).toEqual([
      expect.stringMatching(/^The block of vite\.config\.ts in Task 1\.1 is not the file, line for line\. They first differ on line \d+ of the file: /),
      `${BLOCK(VITE)} calls \`cloudflare()\` with no \`inspectorPort\`. Each dev server then takes 9229 first, and of two started at once on one machine, one dies on it.`,
    ]);
    expect(wrongInViteConfig(file(VITE).replace('cloudflare({ inspectorPort: 0 })', 'cloudflare({ inspectorPort: 9229 })'), VITE)).toEqual([
      `${VITE} names one fixed inspector port for the dev server, 9229. Of two dev servers started at once on one machine, one dies on it.`,
    ]);
  });

  it('report a config whose `baseURL` names another port than the dev server, or that has none', () => {
    expect(wrongBaseURLIn(file(CONFIG).replace(BASE_URL, ": baseURL: 'http://localhost:5199'"), CONFIG)).toEqual([
      `${CONFIG} builds \`baseURL\` on 'http://localhost:5199', and not on the \`port\` the config draws. A run would then ask another server than the one \`webServer\` starts.`,
    ]);
    expect(wrongBaseURLIn(file(CONFIG).replace(BASE_URL, ''), CONFIG)).toEqual([
      `${CONFIG} gives no \`baseURL\`. Task 4.1 adds it to \`use\`, on the port the config draws: without it no end-to-end test has an address.`,
    ]);
  });

  it('report a line that names the fixed port, and a Task 4.1 that gives `baseURL` a port', () => {
    const OLD_BASE_URL = "Add `baseURL: 'http://localhost:5199'` to `use` in `playwright.config.ts`, and remove `passWithNoTests`.";
    const NAMED = `: Task 4.1 names \`passWithNoTests\`, which \`playwright.config.ts\` never had. The flag is \`--pass-with-no-tests\` on the script \`test:e2e\` of package.json, which Task 4.12 removes: `;
    const asFound = edited(PLAN, [{ from: /^Add `baseURL` to `use` in `playwright\.config\.ts`/, to: OLD_BASE_URL }]);
    const at = asFound.findIndex((line) => line === OLD_BASE_URL) + 1;
    expect(at).toBeGreaterThan(0);
    expect(wrongPortsIn(asFound)).toEqual([
      `plan.md line ${at} names the fixed port 5199: ${quoted(OLD_BASE_URL)}`,
      `plan.md line ${at}: Task 4.1 gives \`baseURL\` a fixed port, 5199: ${quoted(OLD_BASE_URL)}`,
      `plan.md line ${at}: Task 4.1 does not say that \`baseURL\` is built on the \`port\` the config draws: ${quoted(OLD_BASE_URL)}`,
      `plan.md line ${at}${NAMED}${quoted(OLD_BASE_URL)}`,
    ]);
    expect(wrongPortsIn(edited(PLAN, [{ from: /^Add `baseURL` to `use` in `playwright\.config\.ts`/, to: 'Remove `passWithNoTests` from the script.' }]))).toEqual([
      'Task 4.1 does not say to add `baseURL` to `use` in `playwright.config.ts`.',
      `plan.md line ${at}${NAMED}${quoted('Remove `passWithNoTests` from the script.')}`,
    ]);
  });

  it('report a block of the workflow that is not the file: the plan changed alone, the file changed alone, and two blocks', () => {
    const above = blocks(section(PLAN, headingOfTask('1.1'))).find((one) => one.lang === 'yaml' && one.before.startsWith(`\`${WORKFLOW}\`.`))?.before;
    if (above === undefined) throw new Error(`Task 1.1 gives no yaml block whose line above names ${WORKFLOW}.`);
    const line = file(WORKFLOW).split('\n').indexOf('    timeout-minutes: 17') + 1;
    expect(line).toBeGreaterThan(0);
    // The plan alone: the sweep may run 30 minutes again, as before issue #220.
    const inPlan = editedIn(PLAN, headingOfTask('1.1'), above, '    timeout-minutes: 17', '    timeout-minutes: 30');
    // The fault is in the copy of the plan, and nowhere else.
    expect(inPlan).not.toEqual(PLAN);
    expect(wrongInWorkflowBlock(inPlan)).toEqual([
      `The block of ${WORKFLOW} in Task 1.1 is not the file, line for line. They first differ on line ${line} of the file: the file says "timeout-minutes: 17", and the plan says "timeout-minutes: 30".`,
    ]);
    // The file alone: the workflow without its block of concurrency, as before issue #220.
    const onDisk = file(WORKFLOW).replace(/^concurrency:\n(?:\x20{2}.*\n)+\n/m, '');
    expect(onDisk).not.toBe(file(WORKFLOW));
    expect(wrongInWorkflowBlock(PLAN, onDisk)).toEqual([
      `The block of ${WORKFLOW} in Task 1.1 is not the file, line for line. They first differ on line ${file(WORKFLOW).split('\n').indexOf('concurrency:') + 1} of the file: the file says "jobs:", and the plan says "concurrency:".`,
    ]);
    // Two blocks that name the workflow: this reads one.
    const open = blocks(section(PLAN, headingOfTask('1.1'))).find((one) => one.lang === 'yaml' && one.before.startsWith(`\`${WORKFLOW}\`.`));
    if (!open) throw new Error(`Task 1.1 gives no yaml block whose line above names ${WORKFLOW}.`);
    const twice = [...PLAN.slice(0, open.line + open.body.length + 1), ...[above, '', '```yaml', ...open.body, '```'], ...PLAN.slice(open.line + open.body.length + 1)];
    expect(wrongInWorkflowBlock(twice)).toEqual([`plan.md gives 2 yaml blocks under Task 1.1 whose line above names \`${WORKFLOW}\`. This reads one.`]);
  });
});

// ---------- The specs of tests/e2e/api run one after another (issue #229) ----------

describe('the specs of tests/e2e/api run one after another, in a project of their own', () => {
  const blockOfTask = (plan: Plan): Block | undefined => blocks(section(plan, headingOfTask('4.7'))).find((one) => one.before === API_LINES_ABOVE);
  const WITHOUT_API = `${CONFIG} does not hold the comment and the project \`api\` that Task 4.7 gives, as it gives them: the specs of tests/e2e/api would run at once on one database again.`;
  const WITHOUT_ORDER = `${CONFIG} does not give both projects of the browser \`testIgnore\` and \`dependencies: ['api']\`: they would run the specs of tests/e2e/api a second time, and at the same time as the project \`api\`.`;

  it('the file holds what the block of Task 4.7 gives', () => {
    expect(wrongInIsolation(file(CONFIG), blockOfTask(PLAN))).toEqual([]);
    expect(file(CONFIG)).toContain(API_PROJECT);
    expect(file(CONFIG).split(ON_A_BROWSER_PROJECT)).toHaveLength(3);
  });

  it('report a project api that is not alone in its worker, or whose files are not run in order, or that is not there', () => {
    for (const [fault, of] of [
      ['workers: 1, ', 'alone in its worker'],
      ['fullyParallel: false, ', 'in order'],
    ] as const) {
      const asFound = file(CONFIG).replace(fault, '');
      expect(asFound, of).not.toBe(file(CONFIG));
      expect(wrongInIsolation(asFound, blockOfTask(PLAN))).toEqual([WITHOUT_API]);
    }
    const gone = file(CONFIG).replace(API_PROJECT, '');
    expect(gone).not.toBe(file(CONFIG));
    expect(wrongInIsolation(gone, blockOfTask(PLAN))).toEqual([WITHOUT_API]);
  });

  it('report projects of the browser that do not leave the folder to the project api, or do not run after it', () => {
    // The first line that carries it is the one of `e2e`.
    const one = file(CONFIG).replace("dependencies: ['api'], ", '');
    expect(one).not.toBe(file(CONFIG));
    expect(wrongInIsolation(one, blockOfTask(PLAN))).toEqual([WITHOUT_ORDER]);
    const both = file(CONFIG).replaceAll(ON_A_BROWSER_PROJECT, '');
    expect(both.split(ON_A_BROWSER_PROJECT)).toHaveLength(1);
    expect(wrongInIsolation(both, blockOfTask(PLAN))).toEqual([WITHOUT_ORDER]);
  });

  it('report a plan whose block gives other lines, or that loses the reason', () => {
    const other = edited(PLAN, [{ from: /^ {4}\{ name: 'api', testMatch/, to: API_LINES[0]!.replace('workers: 1', 'workers: 2') }]);
    expect(other).not.toEqual(PLAN);
    expect(wrongIsolationInPlan(other)).toEqual(['The block of the three projects in Task 4.7 is not the three lines the file holds, line for line.']);
    for (const said of SAID_OF_ISOLATION) {
      const quiet = edited(PLAN, [{ from: said, to: (line: string) => line.replace(said, '') }]);
      // The fault is in the copy of the plan, and nowhere else.
      expect(quiet).not.toEqual(PLAN);
      expect(wrongIsolationInPlan(quiet)).toEqual([`Task 4.7 does not say "${said}" of the specs of tests/e2e/api, which ${CONFIG} runs one after another for that reason.`]);
    }
  });

  it('and the block of Task 1.1 is the file again once the three lines are taken out', () => {
    // A copy without them is the file as it was before Task 4.7: the two projects of the browser as Task 1.1 wrote them,
    // with what Task 3.9 left on their lines (PR #248), which the block of Task 1.1 holds.
    const before = file(CONFIG).replace(API_PROJECT, '').replaceAll(ON_A_BROWSER_PROJECT, WEIGHT_ON_A_BROWSER_PROJECT);
    expect(before).toContain("    { name: 'e2e', testMatch: /tests\\/e2e\\/.*\\.spec\\.ts/, testIgnore: /tests\\/e2e\\/public-weight\\.spec\\.ts/, use: { ...devices['Desktop Chrome']! } },");
    expect(wrongInIsolation(before, blockOfTask(PLAN))).toEqual([WITHOUT_API, WITHOUT_ORDER]);
    // With them taken out, nothing else is said of the block of Task 1.1.
    expect(wrongInPlan(PLAN)).toEqual([]);
  });
});

// ---------- The dev server of a run reads a file of the run's own (issue #326) ----------

/**
 * Issue #326. The dev server that `webServer` starts read a developer's own settings file from the root of the tree, and
 * on a machine where that file holds a real sending key, `npm run test:e2e` would send real mail from the specs that
 * send a design. The run now starts its server under an environment name of its own, `e2e`, so that the plugin's loader
 * reads `.dev.vars.e2e` and that file alone: with a name it tries `.dev.vars.<name>` first and reads it alone when it
 * exists, and falls back to a developer's file only when it is missing (wrangler 4.168.0, `loadDotDevDotVars`). So the
 * file must be there before the server starts, and it can hold test values only: it is the committed example, copied.
 *
 * Playwright's own order (1.65.1, `lib/runner/index.js`: `createGlobalSetupTasks` and the loop of `TaskRunner`) decides
 * where each is done. The server is started before any `globalSetup` runs. A teardown hook runs before the server is
 * stopped, and a server that is alive when its file goes restarts on a developer's file. And a task's teardown is queued
 * only when its turn comes, so a run whose server fails to start runs no teardown hook at all. So the first step of the
 * `webServer` command writes the file, and `globalTeardown` removes it in a handler of the runner's `exit`, which runs
 * after the server is stopped. A run whose server failed to start leaves the file: test values only, ignored by git, and
 * written again by the next run.
 *
 * `scripts/dev-vars.mjs` is both, the step and the teardown. It is plain JavaScript because the command runs it with
 * Node, not through Vite. It was measured before the change (Windows, Node 24.21.0), with the dev server started as the
 * `webServer` starts it and a made-up key in a developer's file: with no environment name the server said "Using secrets
 * defined in .dev.vars"; with `CLOUDFLARE_ENV=e2e` and the run's file from the example it said "Using secrets defined
 * in .dev.vars.e2e", and answered `GET /api/config` with 200.
 *
 * The name of a developer's file is built here from its parts, so that the reading below does not find it in this file.
 */

const DEVELOPERS_FILE = ['.dev', 'vars'].join('.');
const EXAMPLE = ['.dev', 'vars', 'example'].join('.');
const SCRIPT = 'scripts/dev-vars.mjs';
const OWN_FILE = ['.dev', 'vars', 'e2e'].join('.');
/** The environment of a run, as the `env` of `webServer` gives it. */
const OWN_ENVIRONMENT = "CLOUDFLARE_ENV: 'e2e'";
/** The first step of the command of the dev server. */
const OWN_STEP = 'node scripts/dev-vars.mjs write && ';
/** The teardown of the run, as the config names it. */
const OWN_TEARDOWN = "globalTeardown: 'scripts/dev-vars.mjs',";

/** What is wrong with the text of a `playwright.config.ts` as to the file of the run, as a report says it. Nothing wrong gives an empty list. */
function wrongInOwnDevVars(source: string, where: string): string[] {
  const wrong: string[] = [];
  const command = /^\s*command: (.+),$/m.exec(source)?.[1] ?? '';
  if (!command.includes(`${OWN_STEP}npm run dev --`)) {
    wrong.push(`${where} does not write ${OWN_FILE} from the committed example as the first step of the \`webServer\` command. The server would start before the file is there, and read a developer's ${DEVELOPERS_FILE}.`);
  }
  const env = /^\s*env: \{(.*)\},?$/m.exec(source)?.[1];
  if (!env?.includes(OWN_ENVIRONMENT)) {
    wrong.push(`${where} starts the dev server under no environment of its own (\`${OWN_ENVIRONMENT}\` in the \`env\` of \`webServer\`), so the loader reads a developer's ${DEVELOPERS_FILE}.`);
  }
  if (!source.includes(OWN_TEARDOWN)) {
    wrong.push(`${where} names no teardown that removes ${OWN_FILE} when the run ends: \`globalTeardown\` must be \`${SCRIPT}\`.`);
  }
  return wrong;
}

/** Every file under a folder, at any depth. */
function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)]));
}

/**
 * The files under tests/ that read a developer's settings file by name, as a report says them. Nothing wrong gives an
 * empty list. Two ways are read: a call on the file system whose arguments name the file, and a constant that holds its
 * name. A sentence that only mentions the file is not a read.
 */
function developersFileIn(files: { path: string; text: string }[]): string[] {
  const name = DEVELOPERS_FILE.replaceAll('.', String.raw`\.`);
  const quoted = `(['"\`])${name}\\1`;
  const onTheFileSystem = new RegExp(`\\b(?:readFileSync|readFile|existsSync|statSync|copyFileSync|copyFile|writeFileSync|appendFileSync|createReadStream|rmSync|readdirSync)\\([^);]*?${quoted}`);
  const held = new RegExp(`(?:=|:)\\s*${quoted}`);
  return files
    .filter((one) => onTheFileSystem.test(one.text) || held.test(one.text))
    .map((one) => `${one.path} names a developer's ${DEVELOPERS_FILE} by name. A test reads the settings it needs from elsewhere, never from that file.`);
}

/** A scratch folder that holds a copy of an example of settings, as the root of a tree does, where the step of the run can write. */
function treeWith(example: string): string {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'dev-vars-'));
  FOLDERS.push(folder);
  writeFileSync(join(folder, '.dev.vars.example'), example);
  return folder;
}

/** The first step of the command, run in `folder` by Node as the command runs it. */
const step = (folder: string) => spawnSync(process.execPath, [join(ROOT, SCRIPT), 'write'], { cwd: folder, encoding: 'utf8', timeout: 60_000 });

type Step = { OWN_ENVIRONMENT: string; OWN_FILE: string; removeAtExit: (folder: string) => () => void; default: (config: { configFile?: string; rootDir?: string }) => void };

/** The step and the teardown as a module, loaded as Playwright loads the teardown. */
const script = async (): Promise<Step> => (await import(pathToFileURL(join(ROOT, SCRIPT)).href)) as Step;

/** What Section 0.7 says of the end-to-end run and a developer's file, as a report says it. Nothing wrong gives an empty list. */
function wrongInCommands(plan: Plan): string[] {
  const row = section(plan, headingOfPart('0.7')).lines.find((line) => line.startsWith('| `npm run test:e2e` |'));
  if (!row) return ['plan.md: Section 0.7 has no row for `npm run test:e2e`.'];
  // The two sentences of PR #327 on a second run stay in the row.
  const said = ['on a settings file of its own', `\`${OWN_FILE}\``, 'never a developer'];
  return said.filter((words) => !row.includes(words)).map((words) => `plan.md: the row of \`npm run test:e2e\` in Section 0.7 does not say "${words}". It must say that the run starts its server on a settings file of its own and so never reads a developer's ${DEVELOPERS_FILE}.`);
}

describe('the dev server of a run reads a file of its own, never a developer\'s (issue #326)', () => {
  it('the config gives the server an environment of its own, writes the file first, and removes it when the run ends', () => {
    expect(wrongInOwnDevVars(file(CONFIG), CONFIG)).toEqual([]);
    // As a run reads the config: the environment goes to the command in the `env` of `webServer`, the same on Windows and on Linux.
    expect(webServer.command.startsWith(OWN_STEP)).toBe(true);
    expect(webServer.command.endsWith('npm run dev -- --port ' + String(webServer.port) + ' --strictPort')).toBe(true);
    expect(webServer.env?.CLOUDFLARE_ENV).toBe('e2e');
    expect(config.globalTeardown).toBe(SCRIPT);
  });

  it('and the step and the config name the same environment and the same file', async () => {
    const { OWN_ENVIRONMENT, OWN_FILE } = await script();
    expect(OWN_ENVIRONMENT).toBe(webServer.env?.CLOUDFLARE_ENV);
    expect(OWN_FILE).toBe('.dev.vars.e2e');
  });

  it('report a config that starts the server under no environment of its own, or before the file is written, or that never removes it', () => {
    const asMain = file(CONFIG).replace(OWN_STEP, '').replace(`, ${OWN_ENVIRONMENT}`, '');
    // The fault is in the copy, and nowhere else.
    expect(asMain).not.toBe(file(CONFIG));
    expect(wrongInOwnDevVars(asMain, CONFIG)).toEqual([
      `${CONFIG} does not write ${OWN_FILE} from the committed example as the first step of the \`webServer\` command. The server would start before the file is there, and read a developer's ${DEVELOPERS_FILE}.`,
      `${CONFIG} starts the dev server under no environment of its own (\`CLOUDFLARE_ENV: 'e2e'\` in the \`env\` of \`webServer\`), so the loader reads a developer's ${DEVELOPERS_FILE}.`,
    ]);
    const silent = file(CONFIG).replace(`${OWN_TEARDOWN}\n`, '');
    expect(silent).not.toBe(file(CONFIG));
    expect(wrongInOwnDevVars(silent, CONFIG)).toEqual([`${CONFIG} names no teardown that removes ${OWN_FILE} when the run ends: \`globalTeardown\` must be \`${SCRIPT}\`.`]);
    // Only the environment gone: the server would read a developer's file although the step wrote the run's.
    expect(wrongInOwnDevVars(file(CONFIG).replace(`, ${OWN_ENVIRONMENT}`, ''), CONFIG)).toEqual([
      `${CONFIG} starts the dev server under no environment of its own (\`CLOUDFLARE_ENV: 'e2e'\` in the \`env\` of \`webServer\`), so the loader reads a developer's ${DEVELOPERS_FILE}.`,
    ]);
  });

  it('nothing under tests/ reads a developer\'s settings file by name', () => {
    const files = filesUnder(join(ROOT, 'tests')).map((path) => ({ path: relative(ROOT, path).replaceAll('\\', '/'), text: readFileSync(path, 'utf8') }));
    expect(files.length).toBeGreaterThan(50);
    expect(developersFileIn(files)).toEqual([]);
    // Known-bad: a helper that reads the file for the run, and a constant that holds its name. Both are built from the parts of the name, as this file may not hold it.
    const sentence = `It reads \`${DEVELOPERS_FILE}\` itself.`;
    const planted = [
      { path: 'tests/helpers/one.ts', text: `const key = readFileSync('${DEVELOPERS_FILE}', 'utf8');` },
      { path: 'tests/unit/two.test.ts', text: `const developers = '${DEVELOPERS_FILE}';` },
    ];
    // A sentence that only mentions the file is not a read.
    expect(developersFileIn([{ path: 'tests/unit/three.test.ts', text: sentence }])).toEqual([]);
    expect(developersFileIn(planted)).toEqual([
      `tests/helpers/one.ts names a developer's ${DEVELOPERS_FILE} by name. A test reads the settings it needs from elsewhere, never from that file.`,
      `tests/unit/two.test.ts names a developer's ${DEVELOPERS_FILE} by name. A test reads the settings it needs from elsewhere, never from that file.`,
    ]);
  });

  it('the step writes the committed example under the name of the run, and writes it once', () => {
    const example = file(EXAMPLE);
    const folder = treeWith(example);
    // A hand-written key in the run's file cannot survive into a run: the step writes the example over it.
    writeFileSync(join(folder, OWN_FILE), example.replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop'));
    const first = step(folder);
    expect(first.status, first.stderr).toBe(0);
    expect(readFileSync(join(folder, OWN_FILE), 'utf8')).toBe(example);
    // A file that already holds the example is left alone: a second run in the same tree does not make the first run's
    // server restart by touching the file.
    const past = new Date('2020-01-01T00:00:00Z');
    utimesSync(join(folder, OWN_FILE), past, past);
    expect(step(folder).status).toBe(0);
    expect(Math.round(statSync(join(folder, OWN_FILE)).mtimeMs)).toBe(past.getTime());
  });

  it('the step refuses an example that holds a sending key, and writes nothing then', () => {
    const withKey = file(EXAMPLE).replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop');
    expect(withKey).not.toBe(file(EXAMPLE));
    const folder = treeWith(withKey);
    const ran = step(folder);
    expect(ran.status).not.toBe(0);
    expect(ran.stderr).toContain('RESEND_API_KEY');
    expect(existsSync(join(folder, OWN_FILE))).toBe(false);
  });

  it('the teardown removes the file in a handler of the runner\'s exit, which runs after the server is stopped', async () => {
    const folder = treeWith(file(EXAMPLE));
    expect(step(folder).status).toBe(0);
    expect(existsSync(join(folder, OWN_FILE))).toBe(true);
    const on = vi.spyOn(process, 'on').mockImplementation((() => process) as never);
    const handlers = (): (() => void)[] => on.mock.calls.filter(([name]) => name === 'exit').map(([, atExit]) => atExit as () => void);
    try {
      // The folder is the one of the configuration file, where the step wrote the file. `rootDir` is read by no hook
      // that removes anything: in a hook of a real run (Playwright 1.65.1) it was `tests/`, and the file stayed.
      (await script()).default({ rootDir: folder });
      expect(handlers()).toEqual([]);
      on.mockClear();
      (await script()).default({ configFile: join(folder, 'playwright.config.ts') });
    } finally {
      const [atExit, ...more] = handlers();
      on.mockRestore();
      expect(more).toEqual([]);
      expect(atExit).toBeDefined();
      // Nothing is removed before the handler runs: the hook itself leaves the file, as the server is alive then.
      expect(existsSync(join(folder, OWN_FILE))).toBe(true);
      atExit!();
      expect(existsSync(join(folder, OWN_FILE))).toBe(false);
    }
    // The same function removes the file of the tree it is given, and of no other.
    const other = treeWith(file(EXAMPLE));
    expect(step(other).status).toBe(0);
    expect(step(folder).status).toBe(0);
    (await script()).removeAtExit(other)();
    expect(existsSync(join(other, OWN_FILE))).toBe(false);
    expect(existsSync(join(folder, OWN_FILE))).toBe(true);
  });

  it('git ignores the file of the run and keeps the example', () => {
    const ignored = (path: string): boolean => {
      const ran = spawnSync('git', ['check-ignore', '-q', path], { cwd: ROOT, encoding: 'utf8', timeout: 60_000 });
      if (ran.error) throw ran.error;
      return ran.status === 0;
    };
    expect(ignored(OWN_FILE)).toBe(true);
    expect(ignored(EXAMPLE)).toBe(false);
    expect(ignored(DEVELOPERS_FILE)).toBe(true);
  });

  it('and Section 0.7 says that the end-to-end run never reads a developer\'s file', () => {
    expect(wrongInCommands(PLAN)).toEqual([]);
    const row = PLAN.findIndex((line) => line.startsWith('| `npm run test:e2e` |'));
    expect(row).toBeGreaterThan(-1);
    // What PR #327 added stays in the row: the sentence is added after it, as the last of the cell.
    expect(PLAN[row]).toContain('A second run on a tree that was run before needs an empty local database first');
    const asBefore = [...PLAN];
    asBefore[row!] = asBefore[row!]!.replace(/ The run starts its server on a settings file of its own.*?(?= \|$)/, '');
    // The fault is in the copy of the plan, and nowhere else.
    expect(asBefore).not.toEqual(PLAN);
    expect(asBefore[row]).not.toContain('settings file of its own');
    expect(wrongInCommands(asBefore)).toEqual([
      `plan.md: the row of \`npm run test:e2e\` in Section 0.7 does not say "on a settings file of its own". It must say that the run starts its server on a settings file of its own and so never reads a developer's ${DEVELOPERS_FILE}.`,
      `plan.md: the row of \`npm run test:e2e\` in Section 0.7 does not say "\`${OWN_FILE}\`". It must say that the run starts its server on a settings file of its own and so never reads a developer's ${DEVELOPERS_FILE}.`,
      `plan.md: the row of \`npm run test:e2e\` in Section 0.7 does not say "never a developer". It must say that the run starts its server on a settings file of its own and so never reads a developer's ${DEVELOPERS_FILE}.`,
    ]);
  });
});
