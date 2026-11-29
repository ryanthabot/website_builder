import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { SITE } from '../../content/site';
import { appShell } from '../../src/pages/shell';
import worker from '../../src/server/index';
import { db } from '../../src/server/db';
import { handle, route } from '../../src/server/router';
import {
  BODY_LIMIT,
  SECURITY_HEADERS,
  Refusal,
  appPage,
  clientIp,
  drain,
  error,
  json,
  randomToken,
  readJson,
  sameOrigin,
  secured,
  sha256,
  timingSafeEqual,
  tokenHash,
} from '../../src/server/security';
import { block, blocks, edited, prose, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #183, Task 4.1. The server skeleton, read on its own and through the plan's own end-to-end spec.
 *
 * What is run: the code of `tests/e2e/api/server.spec.ts`, as the repository has it, against the Worker in Node. The
 * factory does not run Playwright locally (four agents share one machine), and CI runs that spec against the real dev
 * server. Here the asset layer of Cloudflare is stood in for, as its documentation describes it:
 *   - `/` is the page of `index.html`, and a request for `/index.html` is answered `307 to /` (`html_handling`);
 *   - `/app.html` is the shell of the app's pages (issue #298): a private link and an admin page are answered with it,
 *     as `npm run pages` writes it, and never with the home page;
 *   - a path that matches no file answers 404 with nothing, as it does where `not_found_handling` is not set. The
 *     Worker then answers the not-found page itself;
 *   - the rule for every path of `public/_headers` is put on each file. Cloudflare never applies that file to what the
 *     Worker answers, and the local dev runtime does not apply it at all, so the Worker adds the headers itself.
 * What the real layer sends is proven by the end-to-end run in CI, not here. The one test of the spec that needs a
 * browser cannot run in Node, and is reported as not run.
 *
 * And the files Task 4.1 gives as blocks of the plan are read against the plan: the migration, the assets block, the
 * spec and this file. Each reading is proven to fail on the plan as it was.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
// A local host, on HTTP as the dev runtime is: the Worker sends a request over HTTP from any other host to HTTPS (issue #318).
const ORIGIN = 'http://localhost:8777';
const SPEC = 'tests/e2e/api/server.spec.ts';
const THIS = 'tests/unit/server-skeleton.test.ts';
const MIGRATION = 'migrations/0001_init.sql';
const WRANGLER = 'wrangler.jsonc';
const ENV_TYPES = 'src/server/env.d.ts';
const HEADERS = 'public/_headers';
const TASK_41 = /^### Task 4\.1: /;
const TASK_11 = /^### Task 1\.1: /;

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 90);
const withoutComments = (source: string): string => source.replace(/^\s*\/\/.*$/gm, '');

/** The headers of the rule for every path of a `_headers` file, as `[name, value]` in file order. */
function ruleForEveryPath(source: string): [string, string][] {
  const out: [string, string][] = [];
  let inRule = false;
  for (const line of source.split('\n')) {
    if (/^\s+\S/.test(line)) {
      if (inRule) out.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
    } else inRule = line.trim() === '/*';
  }
  return out;
}

/** Whether a pattern of `run_worker_first` matches a path, by the rule the dev server uses: `*` is any characters. */
function matches(pattern: string, path: string): boolean {
  return new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(path);
}

/** What is wrong with the files Task 4.1 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongInFiles(plan: Plan, files: Record<string, string> = {}): string[] {
  const read = (path: string): string => files[path] ?? file(path);
  const wrong: string[] = [];
  const task = section(plan, TASK_41);
  // What the task says, and never the code it gives: this file is one of its blocks.
  const said = prose(task);
  const given = blocks(task).find((one) => one.lang === 'jsonc');
  /** The `assets` of a whole JSON text, as wrangler.jsonc is once its comments are gone. */
  const assetsOf = (source: string): { run_worker_first?: string[] } => (JSON.parse(source) as { assets?: { run_worker_first?: string[] } }).assets ?? {};

  // The migration is Appendix I.
  if (read(MIGRATION) !== text(block(plan, /^## Appendix I: /, /^`migrations\/0001_init\.sql`/).body)) wrong.push(`${MIGRATION} is not the block of the plan that gives it, line for line.`);
  // The spec and this file are the blocks of Task 4.1.
  if (read(SPEC) !== text(block(plan, TASK_41, /Step 1: Write the failing test/).body)) wrong.push(`${SPEC} is not the block of the plan that gives it, line for line.`);
  const own = blocks(task).filter((one) => one.before.startsWith(`\`${THIS}\``));
  if (own.length !== 1) wrong.push(`Task 4.1 gives ${own.length} blocks whose line above names ${THIS}, and this reads one.`);
  else if (read(THIS) !== text(own[0]!.body)) wrong.push(`${THIS} is not the block of the plan that gives it, line for line.`);
  // `Env` is the block of Task 1.1, as Task 4.1 leaves it.
  if (read(ENV_TYPES) !== text(block(plan, TASK_11, /^`Env` is declared in `src\/server\/env\.d\.ts`:/).body)) wrong.push(`${ENV_TYPES} is not the block of the plan that gives it, line for line.`);
  // The assets of wrangler.jsonc are the block of Task 4.1: a fragment of the file, so it is read inside braces.
  if (!given) wrong.push('Task 4.1 gives no jsonc block for the assets of wrangler.jsonc.');
  else {
    const planned = assetsOf(`{${given.body.join('\n')}}`);
    if (JSON.stringify(assetsOf(withoutComments(read(WRANGLER)))) !== JSON.stringify(planned)) wrong.push(`The \`assets\` of ${WRANGLER} are not the block of Task 4.1.`);
    for (const path of ['/api/config', '/d/anything', '/admin', '/admin/designs/abc']) {
      if (!(planned.run_worker_first ?? []).some((one) => matches(one, path))) wrong.push(`run_worker_first lets the Worker see neither ${path}: the asset layer then answers a browser that opens it with the not-found page.`);
    }
  }
  // The not-found page says what Task 4.1 asks of it.
  for (const wanted of ['Page not found', 'Go to the home page']) {
    if (!read('public/404.html').includes(wanted)) wrong.push(`public/404.html does not say "${wanted}".`);
  }
  // Task 4.1 creates the first end-to-end tests, so Task 1.1 no longer says that none exists until Task 4.12.
  const config = blocks(section(plan, TASK_11)).find((one) => one.before === '`playwright.config.ts`:');
  if (config?.body.some((line) => /No end-to-end test exists until Task 4\.12/.test(line)) && said.some((line) => line.text.includes('tests/e2e/'))) {
    wrong.push(`The block of playwright.config.ts in Task 1.1 says that no end-to-end test exists until Task 4.12, and Task 4.1 creates ${SPEC}.`);
  }
  // `playwright.config.ts` never had passWithNoTests: the flag is on the script `test:e2e` of package.json.
  for (const { line: at, text } of said) {
    if (/passWithNoTests/.test(text)) wrong.push(`plan.md line ${at}: Task 4.1 names \`passWithNoTests\`, and \`playwright.config.ts\` has none. The flag is \`--pass-with-no-tests\` on the script \`test:e2e\` of package.json, which Task 4.12 removes: ${quoted(text)}`);
  }
  return wrong;
}

const OLD_FILES_LINE = '- Modify: `src/server/index.ts`, `wrangler.jsonc` (its `assets` block), `playwright.config.ts` (adds `baseURL` and removes `passWithNoTests`)';
const OLD_STEP = 'Add `baseURL` to `use` in `playwright.config.ts`, as `http://localhost:` followed by the `port` the config draws for its tree (Task 1.1), which is the port `webServer` starts the dev server on, and remove `passWithNoTests`.';
const OLD_COMMENT = [
  '    // No end-to-end test exists until Task 4.12. Until then `npm run test:e2e` (package.json)',
  '    // passes with none, because Playwright 1.65.1 has no passWithNoTests for one project.',
].join('\n');
const RUN_FIRST = /^ {2}"run_worker_first": \["\/api\/\*", "\/d\/\*", "\/admin", "\/admin\/\*"\]$/;
const RUN_FIRST_AS_FOUND = '"run_worker_first": ["/api/*", "/d/*", "/admin/*"]';

describe('the files of Task 4.1 are the plan\'s text', () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongInFiles(PLAN)).toEqual([]);
  });

  it('report a migration, a spec, a type file or an assets block that differs from the plan', () => {
    for (const [path, opening] of [[MIGRATION, 'CREATE TABLE admins ('], [SPEC, "import { expect, test"], [ENV_TYPES, 'export {};']] as const) {
      const asFound = file(path).replace(opening, `${opening} `);
      expect(asFound, path).not.toBe(file(path));
      expect(wrongInFiles(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
    // The assets block as Task 4.1 first had it, which let the asset layer answer a missing address by itself.
    const other = file(WRANGLER).replace('"binding": "ASSETS",', '"binding": "ASSETS",\n    "not_found_handling": "404-page",');
    expect(other).not.toBe(file(WRANGLER));
    expect(wrongInFiles(PLAN, { [WRANGLER]: other })).toEqual(['The `assets` of wrangler.jsonc are not the block of Task 4.1.']);
  });

  it('report the plan as it was: no `/admin` for the Worker, a stale comment, and a flag the config never had', () => {
    const asFound = edited(PLAN, [
      { from: RUN_FIRST, to: RUN_FIRST_AS_FOUND },
      { from: /^ {4}\/\/ From Task 4\.1 on, tests\/e2e\/api/, until: '// flag for a project with no test: Task 4.12 took `--pass-with-no-tests` off it once the whole journey was a test.', to: OLD_COMMENT },
      { from: /^- Modify: `src\/server\/index\.ts`, `wrangler\.jsonc`/, to: OLD_FILES_LINE },
      { from: /^Add `baseURL` to `use` in `playwright\.config\.ts`/, to: OLD_STEP },
    ]);
    // The faults are in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    const task = section(asFound, TASK_41);
    const filesLine = task.lines.indexOf(OLD_FILES_LINE);
    const stepLine = task.lines.indexOf(OLD_STEP);
    expect(filesLine).toBeGreaterThan(-1);
    expect(stepLine).toBeGreaterThan(filesLine);
    // The wrangler.jsonc of the file answers with the block as it was, so that only the plan's own fault is read.
    expect(wrongInFiles(asFound, { [WRANGLER]: file(WRANGLER).replace('"/d/*", "/admin", "/admin/*"', '"/d/*", "/admin/*"') })).toEqual([
      'run_worker_first lets the Worker see neither /admin: the asset layer then answers a browser that opens it with the not-found page.',
      'The block of playwright.config.ts in Task 1.1 says that no end-to-end test exists until Task 4.12, and Task 4.1 creates tests/e2e/api/server.spec.ts.',
      expect.stringContaining(`plan.md line ${task.at + filesLine + 1}: Task 4.1 names \`passWithNoTests\``),
      expect.stringContaining(`plan.md line ${task.at + stepLine + 1}: Task 4.1 names \`passWithNoTests\``),
    ]);
  });
});

// ---------- The asset layer, stood in for ----------

/** The headers the rules of `_headers` put on `path`: every rule whose pattern matches, in file order. */
function headersFor(path: string): Headers {
  const out = new Headers();
  let pattern: string | null = null;
  for (const line of file(HEADERS).split('\n')) {
    if (/^\s+\S/.test(line)) {
      if (pattern && matches(pattern, path)) out.append(line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim());
    } else pattern = line.trim() === '' ? pattern : line.trim();
  }
  return out;
}

/** Stands in for Cloudflare's asset layer, as this file's head describes. `asked` is every path it was asked for. */
function assetLayer(): { asked: string[]; fetch: (given: Request | string) => Promise<Response> } {
  const asked: string[] = [];
  return {
    asked,
    fetch: async (given) => {
      const { pathname } = new URL(given instanceof Request ? given.url : given, ORIGIN);
      asked.push(pathname);
      if (pathname === '/index.html') return new Response(null, { status: 307, headers: { location: '/' } });
      // The shell of the app's pages, as the build writes it (issue #298).
      if (pathname === '/app.html') return new Response(appShell(SITE), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', ...Object.fromEntries(headersFor(pathname)) } });
      const onDisk = pathname === '/' ? join(ROOT, 'index.html') : join(ROOT, 'public', pathname);
      // A path that matches no file: 404 and nothing, as the asset layer answers where `not_found_handling` is not set.
      if (!existsSync(onDisk) || !statSync(onDisk).isFile()) return new Response(null, { status: 404 });
      return new Response(readFileSync(onDisk), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', ...Object.fromEntries(headersFor(pathname)) } });
    },
  };
}

/** The settings of `.dev.vars.example` that the spec reads: Cloudflare's published test site key. */
const SETTINGS = { TURNSTILE_SITE_KEY: '1x00000000000000000000AA', ENV: 'development' };
const environment = (over: Record<string, unknown> = {}): Env => ({ ASSETS: assetLayer(), ...SETTINGS, ...over }) as unknown as Env;
const ctx = { waitUntil() {}, passThroughOnException() {} };
/** A request as the Worker's `fetch` takes it. */
type ToWorker = Parameters<NonNullable<typeof worker.fetch>>[0];
const toWorker = (request: Request): ToWorker => request as ToWorker;
const at = (path: string, headers: Record<string, string> = {}, method = 'GET'): ToWorker => toWorker(new Request(`${ORIGIN}${path}`, { method, headers }));

type Answer = { status: () => number; json: () => Promise<unknown>; text: () => Promise<string>; headers: () => Record<string, string> };

/** The `request` of Playwright, as the spec uses it: each call is one request to the Worker, and nothing leaves the process. */
function api(env: unknown): Record<string, unknown> {
  const send = (method: string) => async (path: string, options?: { data?: unknown; headers?: Record<string, string> }): Promise<Answer> => {
    const headers = new Headers(options?.headers);
    let body: BodyInit | undefined;
    if (options?.data !== undefined) {
      body = typeof options.data === 'string' ? options.data : JSON.stringify(options.data);
      headers.set('content-type', 'application/json');
      // A request on the wire says how long its body is. A Request built in code does not, so it is said here.
      headers.set('content-length', String(new TextEncoder().encode(body as string).byteLength));
    }
    const res = await worker.fetch!(toWorker(new Request(`${ORIGIN}${path}`, { method, headers, body })), env as Env, ctx as never);
    return { status: () => res.status, json: async () => res.json(), text: async () => res.text(), headers: () => Object.fromEntries(res.headers) };
  };
  return { get: send('GET'), head: send('HEAD'), post: send('POST'), put: send('PUT'), patch: send('PATCH'), delete: send('DELETE') };
}

type SpecTest = { title: string; fixtures: string[]; run: (fixtures: Record<string, unknown>) => Promise<void> };

/** The tests of a spec file, as a builder would read them. `@playwright/test` is answered from here: `expect` is this runner's, and each `test` is written down. */
function loadSpec(source: string): SpecTest[] {
  const out: SpecTest[] = [];
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', javascript)((name: string) => {
    if (name === 'node:fs') return { readFileSync };
    if (name === 'node:path') return { join };
    if (name !== '@playwright/test') throw new Error(`The spec asks for "${name}", which this does not stand in for.`);
    return {
      expect,
      test: (title: string, body: (fixtures: Record<string, unknown>) => Promise<void>) =>
        out.push({ title, fixtures: /\(\s*\{([^}]*)\}/.exec(body.toString())?.[1]?.split(',').map((one) => one.trim()).filter(Boolean) ?? [], run: body }),
    };
  }, {});
  return out;
}

const spec = loadSpec(file(SPEC));
const inNode = (one: SpecTest): boolean => one.fixtures.every((name) => name === 'request');

describe('the end-to-end spec of Task 4.1, run against the Worker in Node', () => {
  it('holds the eight tests this expects, one of which needs a browser', () => {
    expect(spec.map((one) => one.title)).toEqual([
      'the server answers the public settings',
      'an unknown API path answers 404 as JSON, and a wrong method 405',
      'a state-changing request from another site is refused',
      'a body over the limit is refused',
      'the app page is served for private links and admin pages, and is never indexed or cached',
      'an address that matches nothing answers 404 with the not-found page',
      'every answer the server gives carries the security headers of `_headers`',
      'a browser that opens a private link or an admin page is given the app page, never the not-found page',
    ]);
    expect(spec.filter((one) => !inNode(one)).map((one) => one.fixtures)).toEqual([['page']]);
  });

  for (const one of spec) {
    it.skipIf(!inNode(one))(one.title, async () => {
      await one.run({ request: api(environment()) });
    });
    it.runIf(!inNode(one))(`NOT RUN here: ${one.title}`, () => {
      console.log(`Not run in Node: this test needs ${one.fixtures.filter((name) => name !== 'request').join(', ')}, so a browser and the real dev server. CI runs it there.`);
    });
  }

  it('and an empty Origin, which the local dev runtime drops before the Worker, is refused the same way', async () => {
    const res = await worker.fetch!(toWorker(new Request(`${ORIGIN}/api/designs`, { method: 'POST', body: '{}', headers: { origin: '', 'content-length': '2' } })), environment(), ctx as never);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: 'cross-origin' });
  });
});

// ---------- Each function, on its own ----------

describe('sameOrigin', () => {
  it('refuses what the sentence of Task 4.1 says it refuses, and allows the rest', () => {
    const own = ORIGIN;
    const cases: [string, Request, boolean][] = [
      ['neither header', at('/api/designs'), true],
      ['Sec-Fetch-Site: same-origin', at('/api/designs', { 'sec-fetch-site': 'same-origin' }), true],
      ['Sec-Fetch-Site: none', at('/api/designs', { 'sec-fetch-site': 'none' }), true],
      ['Sec-Fetch-Site: same-site', at('/api/designs', { 'sec-fetch-site': 'same-site' }), false],
      ['Sec-Fetch-Site: cross-site', at('/api/designs', { 'sec-fetch-site': 'cross-site' }), false],
      ['the same Origin', at('/api/designs', { origin: own }), true],
      ['another host', at('/api/designs', { origin: 'http://evil.test' }), false],
      ['another port', at('/api/designs', { origin: 'http://localhost:8787' }), false],
      ['another scheme', at('/api/designs', { origin: 'https://builder.test' }), false],
      ['Origin: null', at('/api/designs', { origin: 'null' }), false],
      ['Origin: empty', at('/api/designs', { origin: '' }), false],
      ['an Origin that is no web address', at('/api/designs', { origin: 'javascript:alert(1)' }), false],
      ['Sec-Fetch-Site: same-origin and another host', at('/api/designs', { 'sec-fetch-site': 'same-origin', origin: 'http://evil.test' }), false],
      ['Sec-Fetch-Site: cross-site and the same Origin', at('/api/designs', { 'sec-fetch-site': 'cross-site', origin: own }), false],
    ];
    for (const [name, request, allowed] of cases) expect(sameOrigin(request), name).toBe(allowed);
  });
});

describe('readJson', () => {
  const post = (body: BodyInit | null, headers: Record<string, string> = {}): Request => new Request(ORIGIN, { method: 'POST', body, headers });

  it('reads a body at the limit, and refuses one byte over it, without trusting Content-Length', async () => {
    // {"text":""} is 11 characters around the text.
    const exact = `{"text":"${'x'.repeat(BODY_LIMIT - 11)}"}`;
    expect(exact.length).toBe(BODY_LIMIT);
    expect(await readJson(post(exact, { 'content-length': '1' }), BODY_LIMIT)).toEqual({ text: 'x'.repeat(BODY_LIMIT - 11) });
    await expect(readJson(post(`${exact} `, { 'content-length': '1' }), BODY_LIMIT)).rejects.toMatchObject({ status: 413, code: 'too-large' });
  });

  it('counts the bytes as it reads, and stops a body that will not fit', async () => {
    let pulled = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        pulled++;
        controller.enqueue(new Uint8Array(64 * 1024).fill(32));
      },
      cancel: () => {
        cancelled = true;
      },
    });
    await expect(readJson(new Request(ORIGIN, { method: 'POST', body: endless, duplex: 'half' } as RequestInit), 64 * 1024)).rejects.toMatchObject({ status: 413, code: 'too-large' });
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThan(10);
  });

  it('refuses a body that is not JSON, or is missing, and gives back what JSON allows', async () => {
    for (const body of ['{ "design":', 'hello', '']) await expect(readJson(post(body), 1024), body).rejects.toMatchObject({ status: 400, code: 'invalid-json' });
    await expect(readJson(post(null), 1024)).rejects.toMatchObject({ status: 400, code: 'invalid-json' });
    for (const body of ['[]', 'null', '"text"', '5']) expect(await readJson(post(body), 1024), body).toEqual(JSON.parse(body));
  });
});

describe('json and error', () => {
  it('answer JSON with the security headers, never cached and never indexed', async () => {
    const res = json({ ok: true }, 201, { 'x-extra': 'yes' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('x-extra')).toBe('yes');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
  });

  it('answer an error as { ok: false, error, ...extra }, with the same headers', async () => {
    const res = error(400, 'invalid-design', { errors: [{ code: 'MISSING_HEADER' }] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('the hash, the comparison and the token', () => {
  it('is the SHA-256 of FIPS 180-4 and of Node, as 64 lower-case hex characters', () => {
    for (const [typed, digest] of [
      ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
      ['a'.repeat(1_000_000), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
    ] as const) {
      expect(sha256(typed), typed.slice(0, 20)).toBe(digest);
    }
    // Every length to 160, of characters that UTF-8 writes as one byte and as two, so each block boundary is crossed.
    for (let size = 0; size <= 160; size++) {
      const typed = randomBytes(size).toString('latin1');
      expect(sha256(typed), `length ${size}`).toBe(createHash('sha256').update(typed, 'utf8').digest('hex'));
    }
    const typed = 'Café & Sons — “quotes” 😀';
    expect(sha256(typed)).toBe(createHash('sha256').update(typed, 'utf8').digest('hex'));
  });

  it('hashes a token, so that the database never holds the private link itself', () => {
    expect(tokenHash('a-link')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('a-link')).not.toContain('a-link');
    expect(tokenHash('a-link')).toBe(createHash('sha256').update('a-link').digest('hex'));
    expect(tokenHash('a-link')).not.toBe(tokenHash('a-link '));
  });

  it('compares two values without leaving early at the first difference', () => {
    const stored = tokenHash('the right one');
    expect(timingSafeEqual(stored, tokenHash('the right one'))).toBe(true);
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    for (const other of ['', 'x', `${stored.slice(0, 63)}0`, stored.toUpperCase(), `${stored} `]) expect(timingSafeEqual(stored, other), other).toBe(false);
  });

  it('draws a private link that cannot be guessed', () => {
    const drawn = new Set(Array.from({ length: 500 }, randomToken));
    expect(drawn.size).toBe(500);
    for (const token of drawn) expect(token).toMatch(/^[\w-]{43}$/);
  });

  it('reads the address Cloudflare sends, or says that it does not know it', () => {
    expect(clientIp(at('/api/config', { 'cf-connecting-ip': '203.0.113.7' }))).toBe('203.0.113.7');
    expect(clientIp(at('/api/config'))).toBe('unknown');
  });
});

describe('the security headers', () => {
  it('are the six of the rule for every path in public/_headers, in its order', () => {
    expect(Object.entries(SECURITY_HEADERS)).toEqual(ruleForEveryPath(file(HEADERS)));
    expect(Object.keys(SECURITY_HEADERS)).toEqual(['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Strict-Transport-Security', 'Content-Security-Policy']);
  });

  it('would be reported, if the two drifted apart', () => {
    const changed = file(HEADERS).replace('X-Frame-Options: DENY', 'X-Frame-Options: SAMEORIGIN');
    expect(changed).not.toBe(file(HEADERS));
    expect(Object.entries(SECURITY_HEADERS)).not.toEqual(ruleForEveryPath(changed));
    const dropped = file(HEADERS).replace(/^ {2}Referrer-Policy:.*\n/m, '');
    expect(dropped).not.toBe(file(HEADERS));
    expect(Object.entries(SECURITY_HEADERS)).not.toEqual(ruleForEveryPath(dropped));
  });

  // Issue #310, item 7 of #245. The address of the page of a one-time link holds its token, and so does a private link's.
  // No page of the builder sends a referrer to another site, so a link on such a page sends the token to nobody. The rule
  // says `same-origin`, and not `no-referrer`: a request to the builder's own site keeps the address, where the token is
  // sent in the body of its own call anyway, and a statistics tool that is switched on can still tell where a visitor
  // came from.
  it('let no page send a referrer to another site: a file the asset layer serves, and every answer for the pages that hold a token', async () => {
    expect(SECURITY_HEADERS['Referrer-Policy']).toBe('same-origin');
    expect(headersFor('/index.html').get('referrer-policy')).toBe('same-origin');
    for (const path of ['/admin/accept?token=s3cret-token-of-a-one-time-link', '/admin/reset?token=s3cret', '/admin/login', '/d/tok_en']) {
      const res = await worker.fetch!(at(path), environment(), ctx as never);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('referrer-policy'), path).toBe('same-origin');
    }
    // The file as it was until then, which sent the builder's origin to another site, is told apart.
    const asFound = file(HEADERS).replace('Referrer-Policy: same-origin', 'Referrer-Policy: strict-origin-when-cross-origin');
    expect(asFound).not.toBe(file(HEADERS));
    expect(Object.fromEntries(ruleForEveryPath(asFound))['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  });

  // Issue #318. A browser that has come over HTTPS is told to keep to it for a year. Without `includeSubDomains`, because
  // the owner's domain may have other hosts, and no preload. A browser reads the header from an answer over HTTPS alone
  // (RFC 6797, 8.1.1), so the dev runtime and the browser tests, which stay on local HTTP, are not held to it.
  it('tell a browser that has come over HTTPS to keep to it, in both lists', () => {
    expect(SECURITY_HEADERS['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(headersFor('/index.html').get('strict-transport-security')).toBe('max-age=31536000');
    // The file as it was until then, which said nothing, is told apart.
    const asFound = file(HEADERS).replace(/^ {2}Strict-Transport-Security:.*\n/m, '');
    expect(asFound).not.toBe(file(HEADERS));
    expect(Object.entries(SECURITY_HEADERS)).not.toEqual(ruleForEveryPath(asFound));
  });

  it('are put on any answer that lacks them, with noindex, and no-store unless the answer says how to cache', () => {
    const bare = secured(new Response('bytes', { headers: { 'content-type': 'image/webp' } }));
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(bare.headers.get(name.toLowerCase()), name).toBe(value);
    expect(bare.headers.get('x-robots-tag')).toBe('noindex');
    expect(bare.headers.get('cache-control')).toBe('no-store');
    expect(bare.headers.get('content-type')).toBe('image/webp');
    const photo = secured(new Response('bytes', { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' } }));
    expect(photo.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    const made = json({ ok: true });
    expect(secured(made)).toBe(made);
    // Every header an answer set more than once is kept, each on its own: a sign-in sets a cookie this way.
    const cookies = new Headers({ 'content-type': 'application/json' });
    cookies.append('Set-Cookie', 'one=1; Path=/');
    cookies.append('Set-Cookie', 'two=2; Path=/');
    expect(secured(new Response('{}', { headers: cookies })).headers.getSetCookie()).toEqual(['one=1; Path=/', 'two=2; Path=/']);
  });

  it('are on the app page, which asks the asset layer for `/app.html`, the shell, and never for `/`, the home page', async () => {
    const layer = assetLayer();
    const res = await appPage(at('/admin/designs/abc'), { ASSETS: layer } as unknown as Env);
    expect(layer.asked).toEqual(['/app.html']);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(appShell(SITE));
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('cache-control')).toBe('no-store');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
  });

  // Issue #298. Until the shell was a file of its own, a private link and an admin page were answered with the home page
  // itself, its own content hidden by a script. With a statistics tool switched on, that page carries the banner and
  // the tool held: both would have reached a private link, and the tool would have counted a visit nobody agreed to.
  it('never send a private link or an admin page the home page: a banner on the home page reaches neither', async () => {
    const withBanner = '<!doctype html>\n<html lang="en">\n<body class="pg">\n<div class="ui-consent" data-consent>banner</div>\n<div id="app"></div>\n</body>\n</html>\n';
    expect(withBanner).toContain('ui-consent');
    const asked: string[] = [];
    const layer = {
      asked,
      fetch: async (given: Request | string): Promise<Response> => {
        const { pathname } = new URL(given instanceof Request ? given.url : given, ORIGIN);
        asked.push(pathname);
        return new Response(pathname === '/app.html' ? appShell(SITE) : withBanner, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      },
    };
    for (const path of ['/d/tok_en', '/admin', '/admin/designs/abc']) {
      const res = await appPage(at(path), { ASSETS: layer } as unknown as Env);
      const served = await res.text();
      expect(served, path).toContain('<div id="app"></div>');
      expect(served, path).not.toContain('ui-consent');
      expect(served, path).not.toContain('data-consent');
    }
    expect(asked).toEqual(['/app.html', '/app.html', '/app.html']);
    // The same through the Worker's own routing.
    asked.length = 0;
    const env = environment({ ASSETS: layer });
    for (const path of ['/d/anything', '/admin']) expect(await (await worker.fetch!(at(path), env, ctx as never)).text(), path).not.toContain('ui-consent');
    expect(asked).toEqual(['/app.html', '/app.html']);
  });
});

describe('the router', () => {
  const env = environment();

  it('matches :name segments and gives them to the handler', async () => {
    const seen: Record<string, string>[] = [];
    route('GET', '/api/things/:id/parts/:part', (_request, _env, _ctx, params) => {
      seen.push(params);
      return json({ ok: true });
    });
    expect((await handle(at('/api/things/a-1/parts/two?x=1#f'), env, ctx as never)).status).toBe(200);
    expect((await handle(at('/api/things/a%2Fb/parts/two'), env, ctx as never)).status).toBe(200);
    expect(seen).toEqual([{ id: 'a-1', part: 'two' }, { id: 'a/b', part: 'two' }]);
    for (const path of ['/api/things/a/parts', '/api/things/a/parts/two/three', '/api/things/a/parts/two/', '/API/config', '/api/things/%zz/parts/two']) {
      const res = await handle(at(path), env, ctx as never);
      expect(res.status, path).toBe(404);
      expect(await res.json(), path).toEqual({ ok: false, error: 'not-found' });
      expect(res.headers.get('cache-control'), path).toBe('no-store');
    }
  });

  it('answers 405 with Allow for a path that exists with another method, and nothing for another origin', async () => {
    const res = await handle(at('/api/designs'), env, ctx as never);
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
    expect(await res.json()).toEqual({ ok: false, error: 'method-not-allowed', allowed: ['POST'] });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect((await handle(at('/api/designs', {}, 'OPTIONS'), env, ctx as never)).status).toBe(405);
  });

  it('answers HEAD as its GET, without a body and with every header', async () => {
    const res = await handle(at('/api/config', {}, 'HEAD'), env, ctx as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
    expect(await res.text()).toBe('');
  });

  it('checks the size of the body, then the site, before any handler runs, and drains the body before it refuses', async () => {
    let ran = 0;
    route('POST', '/api/probe', () => {
      ran++;
      return json({ ok: true });
    }, { maxBytes: 16 });
    // The body arrives in pieces, as a body does on the wire. It is read to its end before the answer leaves.
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({ pull: (controller) => (pulls++ === 3 ? controller.close() : void controller.enqueue(new Uint8Array(6).fill(120))) });
    const tooLarge = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body, duplex: 'half', headers: { 'content-length': '18' } } as RequestInit), env, ctx as never);
    expect(pulls).toBe(4);
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ ok: false, error: 'too-large' });
    const both = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: 'x'.repeat(17), headers: { 'content-length': '17', origin: 'http://evil.test' } }), env, ctx as never);
    expect(both.status, 'the body is refused before the site').toBe(413);
    const otherSite = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: '{}', headers: { 'content-length': '2', 'sec-fetch-site': 'same-site' } }), env, ctx as never);
    expect(otherSite.status).toBe(403);
    expect(await otherSite.json()).toEqual({ ok: false, error: 'cross-origin' });
    expect(ran).toBe(0);
    // No Content-Length at all: the body is read as the handler reads it, and `readJson` counts it.
    expect((await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: 'x'.repeat(16) }), env, ctx as never)).status).toBe(200);
    expect(ran).toBe(1);
    route('DELETE', '/api/probe', () => json({ ok: true }));
    expect((await handle(new Request(`${ORIGIN}/api/probe`, { method: 'DELETE', body: 'x', headers: { 'content-length': '1' } }), env, ctx as never)).status).toBe(413);
    expect((await handle(at('/api/probe', {}, 'DELETE'), env, ctx as never)).status).toBe(200);
  });

  it('turns a refusal a handler throws into its answer, and any other error into a 500 that tells nothing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      route('POST', '/api/refuses', async (request) => {
        await readJson(request, 8);
        throw new Refusal(409, 'not-current');
      }, { maxBytes: 8 });
      route('GET', '/api/throws', () => {
        throw new Error('a secret detail');
      });
      expect(await (await handle(new Request(`${ORIGIN}/api/refuses`, { method: 'POST', body: '123456789' }), env, ctx as never)).json()).toEqual({ ok: false, error: 'too-large' });
      expect(await (await handle(new Request(`${ORIGIN}/api/refuses`, { method: 'POST', body: '{}' }), env, ctx as never)).json()).toEqual({ ok: false, error: 'not-current' });
      const broken = await handle(at('/api/throws'), env, ctx as never);
      expect(broken.status).toBe(500);
      expect(await broken.json()).toEqual({ ok: false, error: 'server-error' });
      // The log has the reason. The answer never does.
      expect(log.mock.calls).toHaveLength(1);
      expect(String(log.mock.calls[0]![0])).toContain('GET /api/throws');
      expect((log.mock.calls[0]![1] as Error).message).toBe('a secret detail');
    } finally {
      log.mockRestore();
    }
  });
});

describe('drain', () => {
  type Source = ReadableStreamDefaultController<Uint8Array>;
  const post = (body: BodyInit | null): Request => new Request(ORIGIN, { method: 'POST', body, duplex: 'half' } as RequestInit);

  it('reads a body to its end and throws it away', async () => {
    let pulls = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull: (controller: Source) => (pulls++ === 3 ? controller.close() : void controller.enqueue(new Uint8Array(pulls))),
      cancel: () => void (cancelled = true),
    });
    await drain(post(body), 1024, 10_000);
    expect(pulls).toBe(4);
    expect(cancelled).toBe(false);
  });

  it('stops at its limit and cancels the rest, so that an endless body cannot hold the request', async () => {
    let pulls = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull: (controller: Source) => (pulls++, void controller.enqueue(new Uint8Array(64 * 1024))),
      cancel: () => void (cancelled = true),
    });
    await drain(post(body), 100 * 1024, 10_000);
    expect(cancelled).toBe(true);
    expect(pulls).toBeLessThan(5);
  });

  it('stops after its wait, and cancels a body that never arrives', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ pull: () => new Promise<void>(() => {}), cancel: () => void (cancelled = true) });
    const started = Date.now();
    await drain(post(body), 1024, 40);
    expect(cancelled).toBe(true);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('leaves alone a body a handler is reading, and a request that has no body', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ pull: (controller: Source) => void controller.enqueue(new Uint8Array(1)), cancel: () => void (cancelled = true) });
    const request = post(body);
    void request.body!.getReader();
    await drain(request, 1024, 10);
    expect(cancelled).toBe(false);
    await drain(new Request(ORIGIN), 1024, 10);
  });
});

describe('the Worker', () => {
  // Issue #318. Over HTTP a sign-in would send its key in the clear, and the pages that sell the sites would be answered
  // where the address bar says "Not secure". So a request that came over HTTP, from a host that is not local, is sent to
  // the same address over HTTPS before any answer is made: 308 keeps the method and the body. No handler runs over HTTP,
  // so no mail's link (the one-time links of `linkUrl`, the client's link in the receipt) is built from an `http` origin.
  it('sends a request that came over HTTP to the same address over HTTPS, 308, and never from a local host', async () => {
    for (const [address, location] of [
      ['http://example.com/x?y=1', 'https://example.com/x?y=1'],
      ['http://example.com/a%2Fb?x=%20y&z=1', 'https://example.com/a%2Fb?x=%20y&z=1'],
      ['http://example.com:80/x?y=1', 'https://example.com/x?y=1'],
      ['http://localhost.example.com/x', 'https://localhost.example.com/x'],
    ] as const) {
      const res = await worker.fetch!(toWorker(new Request(address)), environment(), ctx as never);
      expect(res.status, address).toBe(308);
      expect(res.headers.get('location'), address).toBe(location);
    }
    // A local host stays on HTTP, as the dev runtime, the preview of the build and the browser tests need: answered as before.
    for (const origin of ['http://localhost:8777', 'http://127.0.0.1:8777', 'http://[::1]:8777', 'http://localhost', 'http://127.0.0.1', 'http://[::1]']) {
      const res = await worker.fetch!(toWorker(new Request(`${origin}/x?y=1`)), environment(), ctx as never);
      expect(res.status, origin).toBe(404);
      expect(await res.text(), origin).toContain('Page not found');
      expect(res.headers.get('location'), origin).toBeNull();
      expect((await worker.fetch!(toWorker(new Request(`${origin}/api/config`)), environment(), ctx as never)).status, origin).toBe(200);
    }
    // Over HTTPS nothing moves.
    const secure = await worker.fetch!(toWorker(new Request('https://example.com/x?y=1')), environment(), ctx as never);
    expect(secure.status).toBe(404);
    expect(secure.headers.get('location')).toBeNull();
    // No handler runs over HTTP: a route is asked for with a body, and it is never called. Over HTTPS it is.
    let ran = 0;
    route('POST', '/api/https-probe', () => {
      ran++;
      return json({ ok: true });
    });
    const sent = await worker.fetch!(toWorker(new Request('http://example.com/api/https-probe?y=1', { method: 'POST', body: '{}' })), environment(), ctx as never);
    expect(sent.status).toBe(308);
    expect(sent.headers.get('location')).toBe('https://example.com/api/https-probe?y=1');
    expect(ran).toBe(0);
    expect((await worker.fetch!(toWorker(new Request('https://example.com/api/https-probe', { method: 'POST' })), environment(), ctx as never)).status).toBe(200);
    expect(ran).toBe(1);
  });

  it('sends /api/* to the router, /d/* and /admin/* to the app page, and everything else to the files', async () => {
    const layer = assetLayer();
    const env = environment({ ASSETS: layer });
    const appPages = ['/d/anything', '/d/tok_en', '/admin', '/admin/designs/abc'];
    for (const path of appPages) {
      const res = await worker.fetch!(at(path), env, ctx as never);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
    }
    expect(layer.asked).toEqual(appPages.map(() => '/app.html'));
    layer.asked.length = 0;
    const found = await worker.fetch!(at('/fonts/inter/LICENSE'), env, ctx as never);
    expect(found.status).toBe(200);
    expect(layer.asked).toEqual(['/fonts/inter/LICENSE']);
    expect(found.headers.get('cache-control')).toContain('immutable');
    expect((await worker.fetch!(at('/api/nope'), env, ctx as never)).status).toBe(404);
    expect(layer.asked).toEqual(['/fonts/inter/LICENSE']);
  });

  it('answers the not-found page itself, with every header, when no file matches', async () => {
    const layer = assetLayer();
    const res = await worker.fetch!(at('/no-such-page'), environment({ ASSETS: layer }), ctx as never);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('Page not found');
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
    // It asked the asset layer for the page where the dev runtime serves it, and for nothing else.
    expect(layer.asked).toEqual(['/no-such-page', '/404.html']);
  });

  it('follows one redirect of the asset layer, and only to its own origin', async () => {
    const page = (location: string) => async (given: Request | string) => {
      const { pathname } = new URL(given instanceof Request ? given.url : given);
      if (pathname === '/no-such-page') return new Response(null, { status: 404 });
      if (pathname === '/404.html') return new Response(null, { status: 307, headers: { location } });
      return new Response('<h1>Page not found</h1>', { headers: { 'content-type': 'text/html' } });
    };
    const asked: string[] = [];
    const layer = { asked, fetch: async (given: Request | string) => (asked.push(new URL(given instanceof Request ? given.url : given).pathname), page('/404')(given)) };
    const home = await worker.fetch!(at('/no-such-page'), { ASSETS: layer } as unknown as Env, ctx as never);
    expect(await home.text()).toContain('<h1>Page not found</h1>');
    expect(home.headers.get('x-content-type-options')).toBe('nosniff');
    expect(asked).toEqual(['/no-such-page', '/404.html', '/404']);
    const away = await worker.fetch!(at('/no-such-page'), { ASSETS: { fetch: page('https://elsewhere.test/404.html') } } as unknown as Env, ctx as never);
    const elsewhere = await away.text();
    expect(elsewhere).toContain('Page not found');
    expect(elsewhere).not.toContain('elsewhere');
  });

  it('still answers a page and the headers when the asset layer has no not-found page', async () => {
    const bare = { fetch: async () => new Response(null, { status: 404 }) };
    const res = await worker.fetch!(at('/no-such-page'), { ASSETS: bare } as unknown as Env, ctx as never);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('Go to the home page');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
  });

  it('logs a failure without the path, which may hold the token of a private link', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await worker.fetch!(at('/d/s3cret-token-of-a-private-link'), {} as Env, ctx as never);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      const said = log.mock.calls.flat().map(String).join(' ');
      expect(said).toContain('an app page');
      expect(said).not.toContain('s3cret-token');
    } finally {
      log.mockRestore();
    }
  });

  it('answers 500, as JSON and with the headers, when the asset layer itself is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await worker.fetch!(at('/d/anything'), {} as Env, ctx as never);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    } finally {
      log.mockRestore();
    }
  });
});

describe('the database wrapper', () => {
  it('binds the parameters in order, and gives one row or null, and a list', async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    const prepare = (sql: string) => {
      const call = { sql, params: [] as unknown[] };
      calls.push(call);
      const statement = {
        bind: (...params: unknown[]) => {
          call.params = params;
          return statement;
        },
        first: async () => ({ id: 'a' }),
        all: async () => ({ results: [{ id: 'a' }, { id: 'b' }] }),
      };
      return statement;
    };
    expect(await db({ DB: { prepare } } as unknown as Env).one('SELECT * FROM designs WHERE id = ?', 'a')).toEqual({ id: 'a' });
    expect(await db({ DB: { prepare } } as unknown as Env).all('SELECT * FROM designs WHERE status = ?', 'draft', 5)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(calls).toEqual([
      { sql: 'SELECT * FROM designs WHERE id = ?', params: ['a'] },
      { sql: 'SELECT * FROM designs WHERE status = ?', params: ['draft', 5] },
    ]);
    const empty = { prepare: () => ({ bind: () => ({ first: async () => null, all: async () => ({ results: [] }) }) }) };
    expect(await db({ DB: empty } as unknown as Env).one('SELECT 1')).toBeNull();
    expect(await db({ DB: empty } as unknown as Env).all('SELECT 1')).toEqual([]);
  });
});
