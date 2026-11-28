import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
