/**
 * Issue #143, by runs: the sweep's dev server is on one fixed port and reuses whatever runs there.
 *
 *   node artifacts/i143/run.mjs old   the config as the issue found it (the base commit's playwright.config.ts)
 *   node artifacts/i143/run.mjs new   the config of the worktree
 *   node artifacts/i143/run.mjs ws    where the line "WebSocket server error" comes from, and how many a sweep prints
 *
 * Two copies of the tree go under artifacts/i143/runs/<time>/trees/: "clean", and "faulty", whose src/builder/main.tsx
 * renders "A planted fault" where the repository renders "Website Creator". Each holds one more sweep test,
 * tests/sweep/dev-server.spec.ts, "the dev server of this tree serves this tree's own page". It reads the page from the
 * dev server that playwright.config.ts starts. It is the one test each sweep here runs, and the one that catches the
 * fault. The copies are the tracked files of the worktree; in "old" only playwright.config.ts is the base commit's.
 *
 * In "old" the sweeps run with that config's one port moved to a port no other agent uses, because other agents start
 * and stop servers on 5199 all the time: the mechanism is the same, and the result is about the trees here. Before
 * that, the config as it is is tried once while another worktree's server is on 5199, if one comes.
 *
 * Each sweep prints what Playwright did with its server (DEBUG=pw:webserver): the command it started, or that the port
 * was already in use and it used what runs there. Nothing is deleted: each run leaves its folder where it is.
 *
 * Exit 0 when every check holds, 1 otherwise.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const HERE = dirname(fileURLToPath(import.meta.url));
const RUN = join(HERE, 'runs', new Date().toISOString().replaceAll(/[:.]/g, '-'));
const PLAYWRIGHT = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const CONFIG = 'playwright.config.ts';
const PAGE_SPEC = 'tests/sweep/dev-server.spec.ts';
const PAGE_TEST = "the dev server of this tree serves this tree's own page";
const GOOD = 'Website Creator';
const FAULT = 'A planted fault';
const WS_ERROR = 'WebSocket server error';
const mode = process.argv[2];

const git = (args) => {
  const ran = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (ran.status !== 0) throw new Error(`git ${args.join(' ')} exited with ${ran.status}: ${ran.stderr}`);
  return ran.stdout;
};
const plain = (text) => text.replaceAll(/\x1b\[[0-9;]*[A-Za-z]/g, '').replaceAll('\r\n', '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (line = '') => console.log(line);

/** Whether a port takes a connection, on either 127.0.0.1 or ::1: what Playwright asks before it starts a server. */
const used = (port) =>
  new Promise((resolve) => {
    let pending = 2;
    const done = (taken) => (taken ? resolve(true) : --pending === 0 && resolve(false));
    for (const host of ['127.0.0.1', '::1']) {
      const socket = net.connect(port, host);
      socket.on('error', () => done(false));
      socket.on('connect', () => {
        socket.end();
        done(true);
      });
    }
  });
const waitUsed = async (port, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await used(port)) return true;
    await sleep(100);
  }
  return false;
};
const waitFree = async (port, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (!(await used(port))) return true;
    await sleep(250);
  }
  return false;
};

// The trees.

const SKIPPED = ['Website Redesign Kit/', 'docs/', '.codeden/'];
let made = 0;

/** Two copies of the tree, each with the sweep test that reads its own page. `config` is what playwright.config.ts says in each. */
function trees(config) {
  const files = git(['ls-files', '-z']).split('\0').filter((file) => file && !SKIPPED.some((start) => file.startsWith(start)));
  const out = {};
  for (const name of ['clean', 'faulty']) {
    const tree = join(RUN, 'trees', `${++made}-${name}`);
    for (const file of files) {
      mkdirSync(dirname(join(tree, file)), { recursive: true });
      copyFileSync(join(ROOT, file), join(tree, file));
    }
    writeFileSync(
      join(tree, PAGE_SPEC),
      [
        "import { expect, test } from '@playwright/test';",
        '',
        `test("${PAGE_TEST}", async ({ page }) => {`,
        "  await page.goto('/');",
        "  await expect(page.locator('#app p')).toHaveText('Website Creator');",
        '});',
        '',
      ].join('\n'),
    );
    if (name === 'faulty') {
      const file = join(tree, 'src/builder/main.tsx');
      const before = readFileSync(file, 'utf8');
      if (!before.includes(`<p>${GOOD}</p>`)) throw new Error('src/builder/main.tsx no longer renders a p with "Website Creator".');
      writeFileSync(file, before.replace(`<p>${GOOD}</p>`, `<p>${FAULT}</p>`));
    }
    writeFileSync(join(tree, CONFIG), config);
    out[name] = tree;
  }
  return out;
}

// The runs.

/**
 * A sweep in one tree, of one file. What it said, and what Playwright told it, as `--reporter=json` gives it.
 * A test's status is Playwright's: "expected" is a pass and "unexpected" a failure.
 */
function sweep(tree, spec = PAGE_SPEC, env = {}, args = []) {
  return new Promise((resolve) => {
    const report = `report-${spec.split('/').at(-1)}.json`;
    const child = spawn(process.execPath, [PLAYWRIGHT, 'test', '--project=sweep', spec, '--reporter=list,json', ...args], {
      cwd: tree,
      env: { ...process.env, NO_COLOR: '1', DEBUG: 'pw:webserver', PLAYWRIGHT_JSON_OUTPUT_NAME: report, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (data) => (out += data));
    child.stderr.on('data', (data) => (out += data));
    child.on('error', (error) => resolve({ code: null, out: String(error), tests: [], errors: [String(error)] }));
    child.on('exit', (code) => {
      const file = join(tree, report);
      const json = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
      const tests = [];
      const walk = (suite) => {
        for (const spec of suite.specs ?? []) {
          const test = spec.tests?.[0];
          const last = test?.results?.at(-1);
          tests.push({ title: spec.title, status: test?.status ?? 'none', why: plain(last?.error?.message ?? last?.errors?.[0]?.message ?? '') });
        }
        for (const inner of suite.suites ?? []) walk(inner);
      };
      for (const suite of json?.suites ?? []) walk(suite);
      resolve({ code, out: plain(out), tests, errors: (json?.errors ?? []).map((one) => plain(one.message ?? '')) });
    });
  });
}
const passed = (ran) => ran.tests.filter((one) => one.status === 'expected');
const failed = (ran) => ran.tests.filter((one) => one.status === 'unexpected');
/** Whether any test ran: a run that stops before its tests lists none as passed or failed. */
const ranAny = (ran) => ran.tests.some((one) => one.status === 'expected' || one.status === 'unexpected');

/** What a sweep said about its tests and its server. It returns the run, with `started`, `reused` and `ws` read from what it said. */
function tell(label, ran) {
  const started = /Starting WebServer process (.+?)\.\.\./.exec(ran.out)?.[1];
  const reused = /WebServer is already available/.test(ran.out);
  const ws = ran.out.split('\n').filter((line) => line.includes(WS_ERROR));
  // Everything the run said, for a report that needs more than the lines below.
  mkdirSync(join(RUN, 'logs'), { recursive: true });
  writeFileSync(join(RUN, 'logs', `${label.replaceAll(/[^\w]+/g, '-').slice(0, 60)}.log`), ran.out);
  say(`${label}: exit ${ran.code}. ${passed(ran).length} passed, ${failed(ran).length} failed, ${ran.tests.length - passed(ran).length - failed(ran).length} other.`);
  say(`  server: ${started ? `started "${started}"` : 'started nothing'}${reused ? '. The port was already in use, so it used what runs there' : ''}`);
  for (const line of ran.out.split('\n').filter((line) => /\[WebServer\]/.test(line) && (ran.code === 0 ? /Local:|Debug:|is in use|not available/ : /./)).slice(0, ran.code === 0 ? 4 : 12)) say(`  ${line.trim()}`);
  for (const one of failed(ran)) for (const line of one.why.split('\n').filter((line) => /Error:|Expected|Received/.test(line)).slice(0, 4)) say(`  ${one.title}: ${line.trim()}`);
  for (const one of ran.errors) say(`  error: ${one.split('\n')[0]}`);
  if (ws.length) say(`  ${ws.length} line(s) of "${WS_ERROR}"`);
  return { ...ran, started, reused, ws: ws.length };
}

/** The dev server of a tree, started with `command`, up when its port takes a connection, and kept up until `stop`. */
async function devServer(tree, port, flags = '') {
  return started(tree, `npm run dev -- --port ${port}${flags}`, port);
}

/** The dev server of a tree, started at once with `command`. `wait` resolves when its port is up, or when it exited. */
function started(tree, command, port) {
  const child = spawn(command, { cwd: tree, shell: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1' } });
  let out = '';
  let exit = null;
  child.stdout.on('data', (data) => (out += data));
  child.stderr.on('data', (data) => (out += data));
  child.on('exit', (code) => (exit = code));
  const wait = async (ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end && exit === null && !(await used(port))) await sleep(100);
    return { up: await used(port), exit };
  };
  return {
    wait,
    out: () => plain(out),
    get exited() {
      return exit;
    },
    stop: () => {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
      else {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
      return waitFree(port, 30_000);
    },
  };
}

const results = [];
const check = (name, holds) => {
  results.push({ name, holds });
  say(`  ${holds ? 'HOLDS' : 'FAILS'}: ${name}`);
  return holds;
};
/** The port a config writes as a number after "port:", or 0 when it writes none there. */
const portOf = (config) => Number(/port: (\d+),/.exec(config)?.[1] ?? 0);

/** A port nothing listens on now, drawn from one stretch that no config of this project names. */
async function privatePort() {
  for (let round = 0; round < 50; round++) {
    const port = 30_100 + Math.floor(Math.random() * 900);
    if (!(await used(port))) return port;
  }
  throw new Error('No free port was found.');
}

/** Both sweeps start at the same time, `rounds` times. */
async function races(clean, faulty, rounds, what) {
  for (const round of Array.from({ length: rounds }, (_, at) => at + 1)) {
    const both = await Promise.all([sweep(clean), sweep(faulty)]);
    const a = tell(`round ${round}, clean tree`, both[0]);
    const b = tell(`round ${round}, faulty tree`, both[1]);
    check(`round ${round}: ${what}`, failed(b).length === 1 && passed(b).length === 0 && passed(a).length === 1 && failed(a).length === 0);
  }
}

// old: the config of the base commit.

async function asOld() {
  const base = git(['merge-base', 'HEAD', 'origin/main']).trim();
  const config = git(['show', `${base}:${CONFIG}`]);
  const fixed = portOf(config);
  say(`playwright.config.ts of ${base.slice(0, 7)}: command "${/command: '([^']+)'/.exec(config)?.[1]}", reuseExistingServer ${/reuseExistingServer: (\w+)/.exec(config)?.[1]}.`);
  if (!fixed || !config.includes(`--port ${fixed}`)) throw new Error('The old config does not name one fixed port in its command and in port.');

  const port = await privatePort();
  const moved = config.replaceAll(String(fixed), String(port));
  say('');
  say(`The old config with its one port moved from ${fixed} to ${port}, which no other agent uses. Nothing else in it changes.`);
  const { clean, faulty } = trees(moved);
  if (mode === 'race-old') {
    await races(clean, faulty, Number(process.argv[3] ?? 5), 'the faulty tree fails the test and the clean tree passes it');
    return;
  }

  say('');
  say(`0. Another agent's server on ${fixed}, watched for up to 2 minutes. When one is there, the faulty tree's sweep runs with the config as it is.`);
  const literal = trees(config);
  for (let waited = 0; waited < 120_000 && !(await used(fixed)); waited += 500) await sleep(500);
  if (await used(fixed)) {
    const ran = tell(`faulty tree, its sweep while another worktree's server is on ${fixed}`, await sweep(literal.faulty));
    say(`  (It is a check of nothing: that server is not ours, and it ends when its sweep ends. It says what happened: ${ran.reused ? 'the sweep used that server' : 'the sweep started its own server'}.)`);
  } else say(`  No server came on ${fixed}. Not seen.`);

  say('');
  say(`1. The clean tree's dev server is up on ${port}, started with the config's own command. The faulty tree's sweep starts.`);
  const cleanServer = await devServer(clean, port);
  const cleanUp = await cleanServer.wait(120_000);
  if (!cleanUp.up) throw new Error(`The clean tree's dev server did not listen on ${port}:\n${cleanServer.out()}`);
  const first = tell('faulty tree, its sweep', await sweep(faulty));
  await cleanServer.stop();
  check('the faulty tree is reported as faulty', failed(first).length === 1 && passed(first).length === 0);

  say('');
  say(`2. The faulty tree's dev server is up on ${port}. The clean tree's sweep starts.`);
  const faultyServer = await devServer(faulty, port);
  const faultyUp = await faultyServer.wait(120_000);
  if (!faultyUp.up) throw new Error(`The faulty tree's dev server did not listen on ${port}:\n${faultyServer.out()}`);
  const second = tell('clean tree, its sweep', await sweep(clean));
  await faultyServer.stop();
  check('the clean tree is reported as clean', passed(second).length === 1 && failed(second).length === 0);

  say('');
  say('3. Both sweeps start at the same time, three times.');
  await races(clean, faulty, 3, 'the faulty tree fails the test and the clean tree passes it');
}

// new: the config of the worktree.

async function asNew() {
  const config = readFileSync(join(ROOT, CONFIG), 'utf8');
  say(`playwright.config.ts of the worktree: reuseExistingServer ${/reuseExistingServer: (\w+)/.exec(config)?.[1]}, a literal in "port: ${/^\s*port: (.+),$/m.exec(config)?.[1] ?? 'none'}", a literal in "command: ${/command: (.+),$/m.exec(config)?.[1] ?? 'none'}".`);
  const envName = /process\.env\.(\w+)/.exec(config)?.[1];
  if (!envName) throw new Error('playwright.config.ts reads no environment variable.');
  const { clean, faulty } = trees(config);
  if (mode === 'race-new') {
    await races(clean, faulty, Number(process.argv[3] ?? 5), 'each starts a server on its own port; the faulty tree fails the test and the clean tree passes it');
    return;
  }
  // The port of a tree, from its config: Node runs the TypeScript file as it is.
  const portIn = (tree, env = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(pathToFileURL(join(tree, CONFIG)).href)}); console.log(m.default.webServer.port);`], {
        cwd: tree,
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (data) => (out += data));
      child.stderr.on('data', (data) => (out += data));
      child.on('exit', (code) => (code === 0 ? resolve(Number(out.trim())) : reject(new Error(`The config of ${tree} did not load:\n${out}`))));
    });
  const cleanPort = await portIn(clean);
  const faultyPort = await portIn(faulty);
  say(`The port each tree's config draws: clean ${cleanPort}, faulty ${faultyPort}.`);
  check('the two trees draw two ports', cleanPort !== faultyPort);

  say('');
  say('1. Both sweeps start at the same time, five times.');
  for (const round of [1, 2, 3, 4, 5]) {
    const both = await Promise.all([sweep(clean), sweep(faulty)]);
    const a = tell(`round ${round}, clean tree`, both[0]);
    const b = tell(`round ${round}, faulty tree`, both[1]);
    check(
      `round ${round}: each starts a server on its own port; the faulty tree fails the test and the clean tree passes it`,
      !a.reused && !b.reused && String(a.started).includes(String(cleanPort)) && String(b.started).includes(String(faultyPort)) && passed(a).length === 1 && failed(a).length === 0 && failed(b).length === 1 && passed(b).length === 0,
    );
  }

  say('');
  say(`2. Something else listens on the clean tree's port, ${cleanPort}. Its sweep starts.`);
  const holder = net.createServer();
  await new Promise((resolve) => holder.listen(cleanPort, resolve));
  const taken = tell('clean tree, its port taken', await sweep(clean));
  await new Promise((resolve) => holder.close(resolve));
  check('it runs no test, and stops with the port in its message', taken.code !== 0 && !ranAny(taken) && taken.errors.concat(taken.out.split('\n')).some((line) => line.includes(`localhost:${cleanPort}`) && /already used/.test(line)));

  say('');
  say(`3. ${envName} names another port for the clean tree.`);
  const other = cleanPort === 25_000 ? 25_001 : 25_000;
  if (await used(other)) say(`Port ${other} is in use. Not run.`);
  else {
    const chosen = tell(`clean tree, ${envName}=${other}`, await sweep(clean, PAGE_SPEC, { [envName]: String(other) }));
    check(`it starts its server on ${other} and passes`, String(chosen.started).includes(String(other)) && !chosen.reused && passed(chosen).length === 1 && failed(chosen).length === 0);
  }
}

// ws: the line "WebSocket server error".

/** The options the helper of Task 1.10 gives `createServer`, as plan.md prints them. */
function helperOptions() {
  const plan = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
  const heading = plan.findIndex((line) => /^### Task 1\.10: /.test(line));
  const named = plan.findIndex((line, at) => at > heading && line === '`tests/helpers/page.ts`:');
  const open = plan.findIndex((line, at) => at > named && line.startsWith('```ts'));
  let close = open + 1;
  while (!plan[close].startsWith('```')) close++;
  const found = /createServer\(\{\n([\s\S]*?)\n {2}\}\)/.exec(plan.slice(open + 1, close).join('\n'));
  if (!found || !found[1].includes('server: { middlewareMode: true')) throw new Error('The helper of Task 1.10 in plan.md no longer calls createServer({ ... server: { middlewareMode: true ... } }) as this reads it.');
  return found[1];
}

/** The same options with the hot-reload socket kept, as the plan had it before issue #143: no `ws: false`. */
function withSocket(options) {
  return options.replace(', ws: false', '');
}
/** The same options with the socket switched off, whatever the plan says. */
function withoutSocket(options) {
  return options.includes('ws: false') ? options : options.replace('server: { middlewareMode: true }', 'server: { middlewareMode: true, ws: false }');
}

/** A sweep whose every worker starts a Vite server with `options`, as the helpers of the plan do. */
async function helperSweep(label, options) {
  const config = readFileSync(join(ROOT, CONFIG), 'utf8');
  const tree = trees(config).clean;
  const spec = 'tests/sweep/helper.spec.ts';
  writeFileSync(
    join(tree, spec),
    [
      "import { expect, test } from '@playwright/test';",
      "import { fileURLToPath } from 'node:url';",
      "import { createServer } from 'vite';",
      '',
      'const vite = await createServer({',
      options,
      '});',
      "const mod = await vite.ssrLoadModule('/src/site/spec/design.ts');",
      '',
      ...[1, 2, 3, 4].map((at) => `test('the helper loads a module, in worker test ${at}', () => {\n  expect(mod).toBeDefined();\n});\n`),
      '',
    ].join('\n'),
  );
  return tell(label, await sweep(tree, spec, {}, ['--workers=4']));
}

async function asWs() {
  const planOptions = helperOptions();
  const asPlan = await helperSweep('a sweep of 4 tests in 4 workers; each worker starts the helper as plan.md gives it', planOptions);
  check('it passes', passed(asPlan).length === 4 && failed(asPlan).length === 0);
  check(`it prints no "${WS_ERROR}" line`, asPlan.ws === 0);

  const kept = await helperSweep('the same, with the hot-reload socket kept (the fault of the issue put back: no ws: false)', withSocket(planOptions));
  check('with the socket kept it still passes', passed(kept).length === 4 && failed(kept).length === 0);
  say(`  (The line is what a worker prints when another holds 24678: with the socket kept, ${kept.ws} line(s).)`);

  const off = await helperSweep('the same, with ws: false in the options of the server', withoutSocket(planOptions));
  check('with ws: false it passes', passed(off).length === 4 && failed(off).length === 0);
  check(`with ws: false it prints no "${WS_ERROR}" line`, off.ws === 0);

  say('');
  say("The guards of the unit suite, which run the plan's sweep in a copy. The stderr of each worker of Playwright is tapped for the line.");
  const tap = join(HERE, 'tap.cjs').replaceAll('\\', '/');
  for (const [file, filter] of [
    ['tests/unit/plan-task-1-10.test.ts', 'passes them all, and skips none'],
    ['tests/unit/plan-task-1-13.test.ts', 'passes the tests of layouts.spec.ts, and skips none'],
  ]) {
    const log = join(RUN, `tap-${file.split('/').at(-1)}.log`);
    const ran = spawnSync(process.execPath, [VITEST, 'run', file, '-t', filter, '--reporter=verbose'], {
      cwd: ROOT,
      env: { ...process.env, NO_COLOR: '1', NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --require "${tap}"`.trim(), TAP_FILE: log },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    const out = plain(`${ran.stdout}\n${ran.stderr}`);
    // A worker of Playwright sends its stderr to its runner, and the runner writes it. So each line is the runner's.
    const records = existsSync(log) ? readFileSync(log, 'utf8').split(/(?=^\[pid )/m).filter((line) => line.includes(WS_ERROR)) : [];
    say(`${file}, "${filter}": vitest exit ${ran.status}. ${/Tests\s+(.+)/.exec(out.split('\n').find((line) => /^\s*Tests\s/.test(line)) ?? '')?.[1]?.trim() ?? 'No "Tests" line was found.'}`);
    for (const line of out.split('\n').filter((line) => /^\s*(Swept|Exit)\b/.test(line)).slice(0, 2)) say(`  ${line.trim()}`);
    say(`  the sweep printed ${records.length} "${WS_ERROR}" line(s)${records.length ? `, from ${new Set(records.map((line) => /^\[pid (\d+)/.exec(line)?.[1])).size} process(es). First: ${records[0].replace(/^\[pid \d+ worker -?\d*\] /, '').trim()}` : '.'}`);
    check(`its passing sweep prints no "${WS_ERROR}" line`, ran.status === 0 && records.length === 0);
  }
}

// inspector: the second fixed port of the dev server, the one of the Cloudflare plugin.

/** Two dev servers on two ports, started at once in two trees. Whether both came up, and what a dead one said. */
async function together(clean, faulty, portA, portB) {
  const a = started(clean, `npm run dev -- --port ${portA} --strictPort`, portA);
  const b = started(faulty, `npm run dev -- --port ${portB} --strictPort`, portB);
  const wa = await a.wait(90_000);
  const wb = await b.wait(90_000);
  const said = [a, b].filter((one, at) => (at === 0 ? wa : wb).exit !== null).map((one) => one.out().split('\n').filter((line) => /EADDRINUSE|not able|Error:/.test(line)).slice(0, 2).join(' | '));
  await a.stop();
  await b.stop();
  return { both: wa.up && wb.up && wa.exit === null && wb.exit === null, said };
}

async function asInspector() {
  const base = git(['merge-base', 'HEAD', 'origin/main']).trim();
  const config = readFileSync(join(ROOT, CONFIG), 'utf8');
  const rounds = Number(process.argv[3] ?? 6);
  for (const [label, vite] of [
    [`vite.config.ts of ${base.slice(0, 7)}`, git(['show', `${base}:vite.config.ts`])],
    ['vite.config.ts of the worktree', readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')],
  ]) {
    const { clean, faulty } = trees(config);
    writeFileSync(join(clean, 'vite.config.ts'), vite);
    writeFileSync(join(faulty, 'vite.config.ts'), vite);
    say(label);
    let dead = 0;
    for (const round of Array.from({ length: rounds }, (_, at) => at + 1)) {
      const portA = await privatePort();
      let portB = await privatePort();
      while (portB === portA) portB = await privatePort();
      const ran = await together(clean, faulty, portA, portB);
      if (!ran.both) dead += 1;
      say(`  round ${round}: ports ${portA} and ${portB}: ${ran.both ? 'both dev servers up' : `one dev server died: ${ran.said}`}`);
    }
    say(`  ${dead} of ${rounds} rounds had a dev server that died.`);
    if (label.includes('worktree')) check(`with vite.config.ts of the worktree, no dev server of ${rounds} rounds dies`, dead === 0);
  }
}

mkdirSync(RUN, { recursive: true });
say(`Issue #143, mode "${mode}". Run ${RUN}.`);
say('');
if (mode === 'old' || mode === 'race-old') await asOld();
else if (mode === 'new' || mode === 'race-new') await asNew();
else if (mode === 'ws') await asWs();
else if (mode === 'inspector') await asInspector();
else throw new Error('Usage: node artifacts/i143/run.mjs old | new | ws | inspector <rounds> | race-old <rounds> | race-new <rounds>');
say('');
const failedChecks = results.filter((one) => !one.holds).length;
say(`${results.length - failedChecks} of ${results.length} checks hold, ${failedChecks} fail.`);
process.exit(failedChecks ? 1 : 0);
