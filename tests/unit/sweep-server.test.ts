import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { InlineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openFixture } from '../helpers/page';
import { library } from '../helpers/vite';

/**
 * Issue #239. A test of the sweep starts a Vite server of its own in each worker of Playwright, without the project's
 * config, to give the test the library through `ssrLoadModule`. Two helpers start one: `tests/helpers/vite.ts` (the
 * library) and `tests/helpers/page.ts` (the builder of the client-site script). Such a server gives no page to a
 * browser, so it has nothing to pre-bundle. Told nothing, Vite looks for dependencies all the same: it crawls every
 * `.html` file under the root, `index.html` among them, and so the builder, the admin panel, the client's review page
 * and the tests' own code, none of which a page of the sweep loads. The JSX runtime of the builder resolves only
 * through the project's config, so the scan failed, and every worker printed "Failed to run dependency scan ...
 * react/jsx-dev-runtime (imported by .../src/builder/....tsx)" at the start of every sweep job since the builder
 * landed (pull request #194): on a fresh install, which every run of CI is.
 *
 * #194 told the server of `vite.ts` to look for no dependency and gave it a cache folder of its own. The server of
 * `page.ts` was left as it was, so the job `sweep (rest)` of #238 printed the warning twice, once per worker.
 *
 * What is held here, on the options each helper gives Vite's `createServer`, read from the helper itself:
 *
 * - **No scan.** `optimizeDeps.noDiscovery` is true, so Vite crawls nothing: not `src/builder/`, `src/admin/`,
 *   `src/review/` or `tests/`. And by a run: a server started with the options of the helper prints no line about a
 *   scan.
 * - **A cache of its own.** `cacheDir` lies outside `node_modules/.vite`, the cache of the dev server that a run of
 *   Playwright starts. The server of `page.ts`, started on `main` at 12976ea with `node_modules/.vite` empty, left
 *   `deps/_metadata.json` there.
 * - **No folder left after a run (issue #312, item 9).** The cache folder goes when the worker that made it ends, whether
 *   the tests passed or failed, and the folder a Worker is loaded from goes when the file that loaded it has run. Each is
 *   read by a whole run in a child process, with a temp folder of its own.
 *
 * Every file under `tests/helpers/` that calls `createServer` is read. Each fault is put back into a copy of the
 * options, and the reading that owns it must report it. A run is a child process of Node, in a scratch folder under
 * `artifacts/`, which git ignores and which is removed after the tests. Its cache folder is new for each run: with the
 * metadata a failed scan leaves in place, Vite skips the next scan of the same config ("Hash is consistent"), which is
 * why the warning is printed on the first start after an install, and not on every start.
 */

const ROOT = process.cwd();
/** The folders no server of the sweep may scan. */
const NEVER_SCANNED = ['src/builder', 'src/admin', 'src/review', 'tests'];
/** What Vite prints about a dependency scan: that it starts one, where it crawls from, and that one failed. */
const SCAN = /Failed to run dependency scan|scanning for dependencies|Crawling dependencies using entries/;
/** A terminal's colours, taken off: each starts with the escape character, followed by `[`, digits and `m`. */
const plain = (text: string): string => text.split(String.fromCharCode(27)).map((part) => part.replace(/^\[\d*m/, '')).join('');
/** The module each helper loads through its server: the builder of the client-site script, which reads each interaction with `?raw`. */
const MODULE = '/src/site/generator/scripts.ts';
/** `listed` as a sentence gives a list: "a, b, c and d". */
const listed = (words: string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]!);

/**
 * Vite's `createServer`, replaced by a double that keeps the options it is given and answers `ssrLoadModule` as the
 * helpers use it. So the options are read from the helper itself, at the place it starts its server.
 */
const { given } = vi.hoisted(() => ({ given: [] as InlineConfig[] }));
vi.mock('vite', () => ({
  createServer: (options: InlineConfig) => {
    given.push(options);
    return Promise.resolve({ ssrLoadModule: async () => ({ buildClientScript: () => '' }) });
  },
}));

/** A page that is no page: `openFixture` routes on it and goes to it. Only the server is read here. */
const page = { route: async () => {}, goto: async () => {} } as unknown as Page;
/** The helpers that start a Vite server, and what makes each start it. */
const HELPERS = [
  { path: 'tests/helpers/vite.ts', start: (): Promise<unknown> => library(MODULE) },
  { path: 'tests/helpers/page.ts', start: (): Promise<unknown> => openFixture(page, 'nav', []) },
] as const;
type Helper = (typeof HELPERS)[number];
type Options = Record<Helper['path'], InlineConfig>;

// ---------- Readings ----------

/**
 * What is wrong with the options a helper of the sweep gives Vite's `createServer`, as a report says it. Nothing
 * wrong gives an empty list.
 */
function wrongIn(options: InlineConfig, where: string): string[] {
  const wrong: string[] = [];
  if (options.optimizeDeps?.noDiscovery !== true) {
    wrong.push(
      `${where} starts its Vite server with Vite's discovery of dependencies on, so the server scans for what to pre-bundle: from \`optimizeDeps.entries\` where they are given, and otherwise from every \`.html\` file under the root, \`index.html\` among them. ` +
        `From there the scan walks ${listed(NEVER_SCANNED)}, and no page of the sweep loads any of it. The JSX runtime of the builder resolves only through the project's config, which this server does not load, so the scan fails and Vite prints "Failed to run dependency scan" on every fresh install (issue #239).`,
    );
  }
  const cache = options.cacheDir;
  if (cache === undefined || cache.startsWith(join(options.root ?? ROOT, 'node_modules'))) {
    wrong.push(
      `${where} keeps the cache of its Vite server where the dev server of the run keeps its own: \`node_modules/.vite\`. A server in each worker writing there left the page under test unsettled (pull request #194).`,
    );
  }
  return wrong;
}

/**
 * The files under `tests/helpers/` that call Vite's `createServer` and are not among `read`, as a report says them.
 * A helper that starts a server of its own is held here, or nothing holds it.
 */
function unread(files: { path: string; text: string }[], read: string[]): string[] {
  return files
    .filter((one) => /\bcreateServer\s*\(/.test(one.text) && !read.includes(one.path))
    .map((one) => `${one.path} starts a Vite server of its own, and this file does not read its options: add it to HELPERS.`);
}

// ---------- The server, by a run ----------

// The scratch folders, each removed after the tests.
const FOLDERS: string[] = [];

afterAll(() => {
  for (const folder of FOLDERS.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    expect(statSync(folder, { throwIfNoEntry: false }), `${folder} was left behind`).toBeUndefined();
  }
  // The two cache folders the helpers made in this process when `beforeAll` started their servers (issue #312, item 9):
  // Vitest ends a worker with a signal, which runs no handler of `exit`, so they go here.
  for (const { cacheDir } of Object.values(OPTIONS)) if (typeof cacheDir === 'string' && cacheDir.startsWith(tmpdir())) rmSync(cacheDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/**
 * Starts a Vite server with `options` in a child process of Node, loads `MODULE` through it as a helper does, and
 * closes it. Returns what Vite printed on its stderr (`printed`), the lines of it that are about a dependency scan
 * (`lines`), and whether the module was loaded. Vite's own notes on its optimizer are switched on, so that a scan that
 * ends well is seen as well as one that fails. The cache folder is one made for this run: nothing a run writes lands
 * in `node_modules/.vite`.
 */
function scannedBy(options: InlineConfig): { lines: string[]; printed: string; loaded: boolean } {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'sweep-server-'));
  FOLDERS.push(folder);
  writeFileSync(
    join(folder, 'probe.mjs'),
    [
      "import { readFileSync } from 'node:fs';",
      "import { createServer } from 'vite';",
      "const options = JSON.parse(readFileSync('options.json', 'utf8'));",
      'const server = await createServer(options);',
      `const loaded = await server.ssrLoadModule(${JSON.stringify(MODULE)});`,
      'await server.close();',
      "console.log(typeof loaded.buildClientScript === 'function' ? 'loaded' : 'not loaded');",
      '',
    ].join('\n'),
  );
  writeFileSync(join(folder, 'options.json'), JSON.stringify({ ...options, cacheDir: join(folder, 'cache') }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$|^DEBUG$/.test(name)));
  const ran = spawnSync(process.execPath, ['probe.mjs'], { cwd: folder, env: { ...env, DEBUG: 'vite:deps', NO_COLOR: '1', FORCE_COLOR: '0' }, encoding: 'utf8', timeout: 120_000 });
  if (ran.error) throw ran.error;
  const stderr = plain(ran.stderr ?? '');
  if (ran.status !== 0) throw new Error(`A Vite server of the sweep did not start, load ${MODULE} and close. It exited with ${ran.status}:\n${stderr}\n${ran.stdout ?? ''}`);
  return { lines: stderr.split(/\r?\n/).filter((line) => SCAN.test(line)), printed: stderr, loaded: (ran.stdout ?? '').trim() === 'loaded' };
}

// ---------- The options, as each helper gives them ----------

const OPTIONS = {} as Options;

beforeAll(async () => {
  for (const helper of HELPERS) {
    const before = given.length;
    await helper.start();
    const calls = given.slice(before);
    if (calls.length !== 1) throw new Error(`${helper.path} called Vite's createServer ${calls.length} times for one start, and this reads one call.`);
    OPTIONS[helper.path] = calls[0]!;
  }
});

const helpersOnDisk = (): { path: string; text: string }[] =>
  readdirSync(join(ROOT, 'tests/helpers'))
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => ({ path: `tests/helpers/${name}`, text: readFileSync(join(ROOT, 'tests/helpers', name), 'utf8') }));

describe("the servers of the sweep, as each helper starts one", () => {
  it.each(HELPERS)('$path tells Vite to discover no dependency, so it scans no folder a page of the sweep never loads', (helper) => {
    expect(wrongIn(OPTIONS[helper.path], helper.path)).toEqual([]);
  });

  it.each(HELPERS)('$path prints nothing about a dependency scan, by a run', (helper) => {
    const run = scannedBy(OPTIONS[helper.path]);
    expect(run.loaded).toBe(true);
    expect(run.lines).toEqual([]);
  });

  it('reads every file under tests/helpers/ that starts a Vite server', () => {
    expect(unread(helpersOnDisk(), HELPERS.map((one) => one.path))).toEqual([]);
  });
});

// ---------- The same readings, with each fault of issue #239 put back ----------

/** The options of a helper as issue #239 found the server of `page.ts`: Vite told nothing about dependencies. */
const withoutDiscovery = (helper: Helper): InlineConfig => {
  const asFound: InlineConfig = { ...OPTIONS[helper.path] };
  delete asFound.optimizeDeps;
  return asFound;
};
/** The options of a helper as the plan of Task 1.10 first gave the server of `page.ts`: no cache folder of its own. */
const withoutCache = (helper: Helper): InlineConfig => {
  const asFound: InlineConfig = { ...OPTIONS[helper.path] };
  delete asFound.cacheDir;
  return asFound;
};

describe('the same readings, with each fault of issue #239 put back', () => {
  it.each(HELPERS)('$path: report a server that lets Vite discover dependencies, and Vite prints a scan that fails in the builder', (helper) => {
    const asFound = withoutDiscovery(helper);
    expect(wrongIn(asFound, helper.path)).toEqual([
      `${helper.path} starts its Vite server with Vite's discovery of dependencies on, so the server scans for what to pre-bundle: from \`optimizeDeps.entries\` where they are given, and otherwise from every \`.html\` file under the root, \`index.html\` among them. ` +
        `From there the scan walks ${listed(NEVER_SCANNED)}, and no page of the sweep loads any of it. The JSX runtime of the builder resolves only through the project's config, which this server does not load, so the scan fails and Vite prints "Failed to run dependency scan" on every fresh install (issue #239).`,
    ]);
    const run = scannedBy(asFound);
    expect(run.loaded).toBe(true);
    expect(run.lines.join('\n')).toContain('Failed to run dependency scan');
    // The scan walked the builder, and said which file it stopped on.
    expect(run.printed).toMatch(/react\/jsx-dev-runtime \(imported by .*src[\\/]builder[\\/]/);
  });

  it.each(HELPERS)('$path: report a server that keeps its cache with the dev server', (helper) => {
    const asFound = withoutCache(helper);
    expect(wrongIn(asFound, helper.path)).toEqual([
      `${helper.path} keeps the cache of its Vite server where the dev server of the run keeps its own: \`node_modules/.vite\`. A server in each worker writing there left the page under test unsettled (pull request #194).`,
    ]);
  });

  it('report a file under tests/helpers/ that starts a Vite server and is not read', () => {
    const other = { path: 'tests/helpers/other.ts', text: "import { createServer } from 'vite';\nexport const start = (): unknown => createServer({ root: '.' });" };
    const read = HELPERS.map((one) => one.path);
    // The fault is in the copy, and nowhere else: the same list with it read says nothing.
    expect(unread([...helpersOnDisk(), other], read)).toEqual([`${other.path} starts a Vite server of its own, and this file does not read its options: add it to HELPERS.`]);
    expect(unread([...helpersOnDisk(), other], [...read, other.path])).toEqual([]);
  });
});

// ---------- The cache folders of the servers, after a run (issue #312, item 9) ----------

/** The name both helpers make the cache folder of their server with. */
const LIBRARY = 'website-creator-library-';
/** The name a generated Worker is loaded from a folder of (`tests/helpers/project.ts`). */
const WORKER = 'wc-worker-';
const PLAYWRIGHT = join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
/**
 * The limit of each reading below. Each runs a whole run, of Playwright or of Vitest, in a child process, and a browser is
 * started: about 4 s alone, and a ceiling, not a wait.
 */
const RUN_TIMEOUT = 120_000;

/**
 * A run in a child process, with a temp folder of its own (issue #312, item 9). The builder of #239 counted 6,607 folders
 * of `website-creator-library-` and 21,340 of `wc-worker-` under the temp folder of one machine on 2026-11-29: each worker
 * of every run made one and nothing removed it. A worker of Playwright ends by `process.exit`, whose handler of `exit` now
 * removes the folder (`tests/helpers/scratch.ts`); Vitest ends a worker with a signal, so the file that asked for a Worker
 * removes its folders when its tests have run.
 *
 * `temp` is a folder made for the run and given to it by the three names Node and the system read. What lies under it once
 * the run has ended is the run's alone: no folder of another run on the same machine is read, and none is touched. The
 * reading gives back the entries under it whose name begins with one of `names`, and what the run printed. `write` may put
 * files into the run's scratch folder, which is removed after the tests with its `temp`.
 */
function runAlone(command: string, args: string[] | ((folder: string) => string[]), names: string[], write: (folder: string) => void = () => undefined): { status: number | null; left: string[]; out: string } {
  mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
  const folder = mkdtempSync(join(ROOT, 'artifacts', 'sweep-folders-'));
  FOLDERS.push(folder);
  write(folder);
  const argv = typeof args === 'function' ? args(folder) : args;
  const temp = join(folder, 'tmp');
  mkdirSync(temp);
  const kept = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^VITEST_|^FORCE_COLOR$|^DEBUG$/.test(name)));
  const ran = spawnSync(process.execPath, [command, ...argv], { cwd: ROOT, env: { ...kept, TMPDIR: temp, TEMP: temp, TMP: temp, NO_COLOR: '1', FORCE_COLOR: '0' }, encoding: 'utf8', timeout: 110_000 });
  if (ran.error) throw ran.error;
  const left = existsSync(temp) ? readdirSync(temp).filter((name) => names.some((one) => name.startsWith(one))) : [];
  return { status: ran.status, left, out: `${ran.stdout}\n${ran.stderr}` };
}

/** A spec for a run of Playwright: it uses both servers of the sweep's helpers, the one of `page.ts` and the one of `vite.ts`, and fails on purpose when `fails` is set. */
const spec = (fails: boolean): string =>
  [
    "import { expect, test } from '@playwright/test';",
    "import { openFixture } from '../../tests/helpers/page';",
    "import { library } from '../../tests/helpers/vite';",
    '',
    "test('a fixture page with its script, and the library', async ({ page }) => {",
    "  const { SECTION_TYPES } = await library<typeof import('../../src/site/spec/design')>('/src/site/spec/design.ts');",
    '  expect(SECTION_TYPES.length).toBeGreaterThan(0);',
    "  await openFixture(page, 'nav', ['nav']);",
    "  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();",
    ...(fails ? ['  expect(1).toBe(2);'] : []),
    '});',
    '',
  ].join('\n');

/** A spec whose worker makes a folder with the name of the servers and never removes it: what each worker did before. */
const LEAKING_SPEC = [
  "import { mkdtempSync } from 'node:fs';",
  "import { tmpdir } from 'node:os';",
  "import { join } from 'node:path';",
  "import { test } from '@playwright/test';",
  '',
  "test('a worker that leaves a folder made with the name of the servers', async () => {",
  "  mkdtempSync(join(tmpdir(), 'website-creator-library-'));",
  '});',
  '',
].join('\n');

/** A run of Playwright, in a scratch folder with a configuration of its own: no dev server, one worker. */
const runPlaywright = (text: string): { status: number | null; left: string[]; out: string } =>
  runAlone(
    PLAYWRIGHT,
    (folder) => ['test', '--config', join(folder, 'playwright.config.ts')],
    [LIBRARY],
    (folder) => {
      writeFileSync(join(folder, 'playwright.config.ts'), "import { defineConfig } from '@playwright/test';\nexport default defineConfig({ testDir: '.', workers: 1, retries: 0, reporter: 'list', outputDir: './test-results' });\n");
      writeFileSync(join(folder, 'probe.spec.ts'), text);
    },
  );

/** What is wrong with what a run left under its own temp folder, as a report says it. Nothing wrong gives an empty list. */
const leftBehind = (left: string[]): string[] => left.map((name) => `a folder is left under the temp folder after the run: ${name}`);

describe('the cache folders of the servers, after a run (issue #312, item 9)', () => {
  it('a run of Playwright that uses both servers leaves no cache folder behind when its test passes', { timeout: RUN_TIMEOUT }, () => {
    const run = runPlaywright(spec(false));
    expect(run.status, run.out).toBe(0);
    expect(leftBehind(run.left)).toEqual([]);
  });

  it('and none when its test fails', { timeout: RUN_TIMEOUT }, () => {
    const run = runPlaywright(spec(true));
    expect(run.status, run.out).toBe(1);
    // The failure is the one planted, and nothing else.
    expect(run.out).toContain('expect(1).toBe(2)');
    expect(leftBehind(run.left)).toEqual([]);
  });

  it("reports a folder a worker makes with the servers' name and leaves", { timeout: RUN_TIMEOUT }, () => {
    // Known-bad for the two readings above: a worker that does what every worker did before.
    const run = runPlaywright(LEAKING_SPEC);
    expect(run.status, run.out).toBe(0);
    expect(leftBehind(run.left)).toEqual([expect.stringMatching(/^a folder is left under the temp folder after the run: website-creator-library-[A-Za-z0-9]{6}$/)]);
  });

  it('a run of Vitest on the file that loads the Workers leaves none of their folders behind', { timeout: RUN_TIMEOUT }, () => {
    const run = runAlone(VITEST, ['run', 'tests/generated/worker.test.ts', '--maxWorkers=1'], [WORKER]);
    expect(run.status, run.out).toBe(0);
    expect(leftBehind(run.left)).toEqual([]);
  });
});
