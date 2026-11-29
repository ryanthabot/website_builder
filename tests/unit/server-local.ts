import { readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, vi } from 'vitest';

/**
 * The server's own stores, in memory, and the pieces a test needs to run an end-to-end spec of the API in Node
 * (Tasks 4.3 and 4.4).
 *
 * - `localEnv()` applies the real migration (`migrations/0001_init.sql`) to a SQLite database in memory and stands in
 *   for the two bindings the routes use: the database (D1) behind `prepare`, `bind`, `first`, `all`, `run` and
 *   `batch`, and the photo store (R2). So the SQL a route writes is run by a real engine, and nothing is stored
 *   outside this process. `node:sqlite` needs Node 22.13 or later; CI runs Node 24.
 * - It also gives the settings the dev server reads from `.dev.vars.example` in CI: development, Cloudflare's published
 *   test secret for the bot check, a session secret made up for the tests, the key the first administrator is set up
 *   with (Task 4.6), and a limiter that counts like the binding does, five a minute for each key. Nothing here is a
 *   real key or a real address.
 * - `loadSpec()` runs the code of a spec as the repository has it, with `@playwright/test` answered from here: `expect`
 *   is Vitest's, each `test` is written down, and `library(path)` gives the modules of the tests. So a spec that
 *   Playwright cannot run here (the factory must not run Playwright while four agents share one machine) is run
 *   against the real Worker, and nothing leaves the process.
 * - `mutated()` builds a copy of a module of the server with one check taken out of its text, with the same imports as
 *   the real module. `runSpec(..., { instead })` sends the routes of that module to the copy, so a test can prove that
 *   a refusal is made by the check the plan says it is (Task 4.3, Step 4).
 */

/** Where the tests come from: a local host, on HTTP as the dev runtime is. The Worker sends a request over HTTP from any other host to HTTPS (issue #318). */
export const ORIGIN = 'http://localhost:8777';
/** Cloudflare's published test secret. With it, in development only, the published dummy token passes without a call. */
export const TEST_SECRET = '1x0000000000000000000000000000000AA';
/** A key made up for these tests, as `.dev.vars.example` gives one: it names the rows of the database's rate limit. */
export const LOCAL_SESSION_SECRET = 'a-session-secret-made-up-for-the-local-tests';

/** Whether a value is an object and not a list, as a route reads a body. */
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

// ---------- The database, in memory ----------

type Params = unknown[];
/** What the engine takes as a bound parameter: text, a number or nothing, which is what the routes bind. */
type Bound = Parameters<StatementSync['get']>;
type Meta = { changes: number; last_row_id: number; duration: number; rows_read: number; rows_written: number };
type Result = { success: boolean; results: unknown[]; meta: Meta };

/** One statement with its parameters bound, as D1 gives it: a bound statement is a new one, and the first is left alone. */
class LocalStatement {
  constructor(
    private readonly sqlite: DatabaseSync,
    private readonly sql: string,
    private readonly params: Params = [],
  ) {}

  bind(...params: Params): LocalStatement {
    return new LocalStatement(this.sqlite, this.sql, params);
  }

  /** D1 reports a statement that is wrong when it runs, never when it is made: the engine is asked inside each call. */
  private statement() {
    return this.sqlite.prepare(this.sql);
  }

  private meta(changes: number, lastRowId: bigint | number): Meta {
    return { changes, last_row_id: Number(lastRowId), duration: 0, rows_read: 0, rows_written: 0 };
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.statement().get(...(this.params as Bound)) as Record<string, unknown> | undefined;
    if (row === undefined) return null;
    return (column === undefined ? row : row[column] ?? null) as T | null;
  }

  async all<T>(): Promise<Result & { results: T[] }> {
    const results = this.statement().all(...(this.params as Bound)) as T[];
    return { success: true, results, meta: this.meta(0, 0) };
  }

  /** The statement run now, without a pause: what `run` answers, and what a batch calls for each of its statements. */
  runNow(): Result {
    const info = this.statement().run(...(this.params as Bound));
    return { success: true, results: [], meta: this.meta(Number(info.changes), info.lastInsertRowid) };
  }

  async run(): Promise<Result> {
    return this.runNow();
  }
}

/** What the local store holds, so that a test can read what a route stored, and count what it removed. */
export interface LocalStore {
  /** The binding `DB`, as the routes see it. */
  readonly DB: unknown;
  /** The binding `PHOTOS`, as the routes see it. */
  readonly PHOTOS: unknown;
  /** The engine itself, for a test that reads a row no route reads. */
  readonly sqlite: DatabaseSync;
  /** Every file of the photo store, by its key. */
  readonly files: Map<string, { bytes: Uint8Array; type: string | undefined }>;
  /** Every key the photo store was asked to remove, in order. */
  readonly removed: string[];
}

/** The statements of a migration as wrangler applies them: the whole file, from its first statement to its last, or it throws. */
export function applied(sql: string): DatabaseSync {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(sql);
  return sqlite;
}

/** The local store, on the real migration (`migrations/0001_init.sql`) applied to a database in memory. */
export function localStore(): LocalStore {
  const sqlite = applied(readFileSync(join(process.cwd(), 'migrations', '0001_init.sql'), 'utf8'));
  const DB = {
    prepare: (sql: string) => new LocalStatement(sqlite, sql),
    // A batch runs as one transaction, as it does on D1: either every statement goes through, or none does. The
    // statements are run one after the other without a pause between them, as there too, so a second request can never
    // come between two statements of a batch and meet an open transaction (Task 4.6 redeems a link that way).
    async batch(statements: LocalStatement[]): Promise<Result[]> {
      sqlite.exec('BEGIN');
      try {
        const out = statements.map((statement) => statement.runNow());
        sqlite.exec('COMMIT');
        return out;
      } catch (failure) {
        sqlite.exec('ROLLBACK');
        throw failure;
      }
    },
  };
  const files = new Map<string, { bytes: Uint8Array; type: string | undefined }>();
  const removed: string[] = [];
  const bytesOf = async (value: ArrayBuffer | ArrayBufferView | string | ReadableStream): Promise<Uint8Array> => {
    if (typeof value === 'string') return new TextEncoder().encode(value);
    if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return new Uint8Array(await new Response(value).arrayBuffer());
  };
  const PHOTOS = {
    async put(key: string, value: ArrayBuffer | ArrayBufferView | string | ReadableStream, options?: { httpMetadata?: { contentType?: string } }) {
      files.set(key, { bytes: await bytesOf(value), type: options?.httpMetadata?.contentType });
      return { key, size: files.get(key)!.bytes.byteLength };
    },
    async get(key: string) {
      const file = files.get(key);
      if (!file) return null;
      return {
        key,
        size: file.bytes.byteLength,
        etag: 'a-local-etag',
        uploaded: new Date(),
        httpMetadata: { contentType: file.type },
        // A stream of its own each time, as the store gives one.
        body: new Blob([file.bytes.slice()]).stream(),
        writeHttpMetadata(headers: Headers) {
          if (file.type) headers.set('content-type', file.type);
        },
      };
    },
    async delete(keys: string | string[]) {
      for (const key of typeof keys === 'string' ? [keys] : keys) {
        removed.push(key);
        files.delete(key);
      }
    },
    // Every file under a prefix, as the store lists them.
    async list(options: { prefix?: string } = {}) {
      const keys = [...files.keys()].filter((key) => !options.prefix || key.startsWith(options.prefix));
      return { objects: keys.map((key) => ({ key, size: files.get(key)!.bytes.byteLength })), truncated: false };
    },
  };
  return { DB, PHOTOS, sqlite, files, removed };
}

/** A limiter that counts like the binding of `wrangler.jsonc`: `limit({ key })` is true five times a minute for a key. */
export function localLimiter(): { limit(input: { key: string }): Promise<{ success: boolean }> } {
  const PERIOD = 60_000;
  const counted = new Map<string, { minute: number; hits: number }>();
  return {
    async limit({ key }) {
      const minute = Math.floor(Date.now() / PERIOD);
      const count = counted.get(key);
      if (!count || count.minute !== minute) {
        counted.set(key, { minute, hits: 1 });
        return { success: true };
      }
      count.hits++;
      return { success: count.hits <= 5 };
    },
  };
}

/** The bindings and settings a test starts from, with `over` on top of them. */
export function localEnv(over: Record<string, unknown> = {}): { env: Env; store: LocalStore } {
  const store = localStore();
  const env = {
    DB: store.DB,
    PHOTOS: store.PHOTOS,
    SUBMIT_LIMITER: localLimiter(),
    LOGIN_LIMITER: localLimiter(),
    ENV: 'development',
    TURNSTILE_SECRET_KEY: TEST_SECRET,
    SESSION_SECRET: LOCAL_SESSION_SECRET,
    // The key `.dev.vars.example` gives the setup of the first administrator: made up, as that one is.
    ADMIN_SETUP_KEY: 'local-setup-key',
    ...over,
  } as unknown as Env;
  return { env, store };
}

// ---------- The network, closed ----------

/**
 * Replaces `fetch` for one test file, and keeps what tried to reach the network. Whatever calls `fetch` from then on
 * is written down and thrown at, so a route that forgot its stub fails its test instead of sending something. Call it
 * at the top of the file, after the imports: every route runs after it.
 */
export function closeTheNetwork(): { attempts: string[] } {
  const attempts: string[] = [];
  const guard = (input: string | URL | Request): never => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    attempts.push(address);
    throw new Error(`A test tried to reach the network: ${address}`);
  };
  vi.stubGlobal('fetch', guard);
  return { attempts };
}

// ---------- A spec, run in Node ----------

/** The `fetch` of the Worker, as `src/server/index.ts` exports it. */
export type Worker = { fetch?: NonNullable<ExportedHandler<Env>['fetch']> };
type ToWorker = NonNullable<ExportedHandler<Env>['fetch']>;
export type Answer = { status: () => number; json: () => Promise<unknown>; text: () => Promise<string>; body: () => Promise<Buffer>; headers: () => Record<string, string> };
export type Send = (path: string, options?: { data?: unknown; headers?: Record<string, string> }) => Promise<Answer>;
/** The methods of the `request` of Playwright that the specs of the API use. */
export interface RequestOfPlaywright {
  get: Send;
  head: Send;
  post: Send;
  put: Send;
  patch: Send;
  delete: Send;
}

export interface SpecTest {
  title: string;
  fixtures: string[];
  run: (fixtures: Record<string, unknown>) => Promise<void>;
}

/** The context a Worker is given in production. Nothing a route of these tasks reads. */
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;

/**
 * The `request` of Playwright, as the specs of the API use it: each call is one request to `toWorker`, which is the
 * Worker's `fetch` or a test's own dispatch, and nothing leaves the process.
 */
export function api(toWorker: ToWorker, env: Env): RequestOfPlaywright {
  // The cookies this context holds, by name, as the context of Playwright holds them: a cookie an answer sets is
  // kept and sent back, and one an answer clears, with no time left, is dropped (Task 4.6 signs an administrator in).
  const jar = new Map<string, string>();
  const keep = (line: string): void => {
    const [pair, ...attributes] = line.split(';');
    const at = pair!.indexOf('=');
    if (at < 1) return;
    const name = pair!.slice(0, at).trim();
    const gone = attributes.some((one) => /^\s*max-age=-?/i.test(one) && Number(/^\s*max-age=(-?\d+)/i.exec(one)?.[1]) <= 0);
    if (gone) jar.delete(name);
    else jar.set(name, pair!.slice(at + 1).trim());
  };
  const send =
    (method: string): Send =>
    async (path, options) => {
      const headers = new Headers(options?.headers);
      if (jar.size && !headers.has('cookie')) headers.set('cookie', [...jar].map(([name, value]) => `${name}=${value}`).join('; '));
      let body: BodyInit | undefined;
      if (options?.data !== undefined) {
        const data = options.data;
        if (typeof data === 'string') body = data;
        else if (data instanceof Uint8Array) body = new Uint8Array(data);
        else {
          body = JSON.stringify(data);
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
        }
        // A request on the wire says how long its body is. A Request built in code does not, so it is said here.
        const length = typeof body === 'string' ? new TextEncoder().encode(body).byteLength : (body as Uint8Array).byteLength;
        headers.set('content-length', String(length));
      }
      const res = await toWorker(new Request(`${ORIGIN}${path}`, { method, headers, body }) as Parameters<ToWorker>[0], env, ctx);
      for (const line of res.headers.getSetCookie()) keep(line);
      const bytes = new Uint8Array(await res.arrayBuffer());
      return {
        status: () => res.status,
        headers: () => Object.fromEntries(res.headers),
        body: async () => Buffer.from(bytes),
        text: async () => new TextDecoder().decode(bytes),
        json: async () => JSON.parse(new TextDecoder().decode(bytes)),
      };
    };
  return { get: send('GET'), head: send('HEAD'), post: send('POST'), put: send('PUT'), patch: send('PATCH'), delete: send('DELETE') };
}

/** A module of test code as a builder would load it: transpiled, with each import answered from `standIns`. */
export async function loadModule(source: string, standIns: Record<string, unknown>): Promise<Record<string, unknown>> {
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  // The body of an async function, so that a module may await at its top, as a spec does that asks for `library()`.
  const run = new Function('require', 'exports', `return (async () => {\n${javascript}\n})();`) as (require: (name: string) => unknown, exports: Record<string, unknown>) => Promise<void>;
  const exports: Record<string, unknown> = {};
  const require = (name: string): unknown => {
    if (!(name in standIns)) throw new Error(`The module asks for "${name}", which this does not stand in for.`);
    return standIns[name];
  };
  await run(require, exports);
  return exports;
}

/**
 * The tests of a spec file that takes the library through `library(path)`, as Playwright would list them.
 * `specPath` is the spec, from the root of the project; `modules` holds what `library()` gives, by the path a spec asks
 * for; `more` answers any other import of the spec by a module of Node.
 */
export async function loadSpec(specPath: string, modules: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<SpecTest[]> {
  const tests: SpecTest[] = [];
  const library = async (path: string): Promise<unknown> => {
    if (!(path in modules)) throw new Error(`The spec asks \`library()\` for "${path}", which this does not hold.`);
    return modules[path];
  };
  await loadModule(readFileSync(join(process.cwd(), specPath), 'utf8'), {
    '@playwright/test': {
      expect,
      // What a spec calls on `test` besides making a test is answered and does nothing here: the tests run in the order
      // of the file, on one store, where a project and a worker are one.
      test: Object.assign((title: string, run: SpecTest['run']) => tests.push({ title, fixtures: /\(\s*\{([^}]*)\}/.exec(run.toString())?.[1]?.split(',').map((one) => one.trim()).filter(Boolean) ?? [], run }), {
        skip() {},
        describe: Object.assign(() => {}, { configure() {} }),
      }),
    },
    // The helper of Vite, as the spec's own folder reaches it.
    [relative(dirname(specPath), 'tests/helpers/vite').replaceAll('\\', '/')]: { library },
    ...more,
  });
  return tests;
}

/** What running a spec gave: the tests that failed, by title, and what each said. */
export interface SpecRun {
  failed: string[];
  said: string[];
}

/** The routes a module of the server holds, by the name of their handler: see `ROUTES`. */
export type Routes = Record<string, string>;

/**
 * Runs each test of a spec on a store of its own, as each makes a design of its own. `instead` is a module of the
 * server with one check taken out: the routes it holds are sent to it, and every other request to the real Worker.
 */
export async function runSpec(worker: Worker, tests: SpecTest[], options: { instead?: Record<string, unknown>; routes?: Routes; oneEnv?: Env } = {}): Promise<SpecRun> {
  const failed: string[] = [];
  const said: string[] = [];
  for (const { title, fixtures, run } of tests) {
    const { env } = options.oneEnv ? { env: options.oneEnv } : localEnv();
    const dispatch: ToWorker = async (request, envOfRequest, ctxOfRequest) => {
      const instead = options.instead && options.routes ? await toInstead(options.instead, options.routes, request, envOfRequest) : null;
      return instead ?? worker.fetch!(request, envOfRequest, ctxOfRequest);
    };
    try {
      // Every test of these specs uses `request` alone: a test that needs a browser cannot run here.
      if (!fixtures.every((name) => name === 'request')) throw new Error(`this test needs ${fixtures.join(', ')}`);
      await run({ request: api(dispatch, env) });
    } catch (failure) {
      failed.push(title);
      said.push(`${title}: ${(failure as Error).message.split('\n')[0]}`);
    }
  }
  return { failed, said };
}

// ---------- A module of the server with one check taken out ----------

/** Every module of the server, of the library's spec, and the list of the builder's cookies that the session reads, as a test file that imports this one has them. */
const LOADED = import.meta.glob(['../../src/server/**/*.ts', '../../src/site/spec/*.ts', '../../src/shared/cookies.ts'], { eager: true }) as Record<string, Record<string, unknown>>;
/** Where this file is, which the keys of the glob are relative to. */
const HERE = dirname(fileURLToPath(import.meta.url));

/** The path of each route by the name of its handler, in `src/server/routes`. A module holds the ones it exports. */
export const ROUTES: Routes = {
  createDesign: 'POST /api/designs',
  getDesign: 'GET /api/designs/:token',
  saveDesign: 'PUT /api/designs/:token',
  submitDesign: 'POST /api/designs/:token/submit',
  putPhoto: 'PUT /api/designs/:token/photos/:photoId',
  getPhoto: 'GET /api/photos/:photoId/:kind',
  deletePhoto: 'DELETE /api/designs/:token/photos/:photoId',
};

/** Whether a method and a path match a route's pattern, and the `:name` segments of the path when they do. */
function match(pattern: string, method: string, path: string): Record<string, string> | null {
  const [want, route] = pattern.split(' ') as [string, string];
  const segments = route.split('/').slice(1);
  const parts = path.split('?')[0]!.split('/').slice(1).map(decodeURIComponent);
  if (want !== method || parts.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (const [at, segment] of segments.entries()) {
    if (segment.startsWith(':')) params[segment.slice(1)] = parts[at]!;
    else if (segment !== parts[at]) return null;
  }
  return params;
}

const slashes = (path: string): string => path.replaceAll('\\', '/');

/**
 * A copy of a module of the server with `edit` applied to its text, loaded with the same modules as the real one.
 * It throws when the edit changes nothing, so that a check which moved is reported and never passed over.
 */
export async function mutated(path: string, edit: (source: string) => string): Promise<Record<string, unknown>> {
  const file = normalize(join(process.cwd(), path));
  const source = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  const changed = edit(source);
  if (changed === source) throw new Error(`The edit changed nothing in ${path}: the check it takes out is not where the test looks for it.`);
  const javascript = ts.transpileModule(changed, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const run = new Function('require', 'exports', javascript) as (require: (name: string) => unknown, exports: Record<string, unknown>) => void;
  const exports: Record<string, unknown> = {};
  const require = (name: string): unknown => {
    if (!name.startsWith('.')) throw new Error(`${path} asks for "${name}", which this does not stand in for.`);
    const base = slashes(normalize(join(dirname(file), name)));
    const found = Object.keys(LOADED).find((key) => {
      const full = slashes(normalize(join(HERE, key)));
      return full === `${base}.ts` || full === `${base}/index.ts`;
    });
    if (!found) throw new Error(`${path} asks for "${name}", which is not a module this file can load.`);
    return LOADED[found];
  };
  run(require, exports);
  return exports;
}

/**
 * Sends a request to the handler of `instead` when its route is one the module holds, answered as the router answers
 * a handler: a refusal becomes its answer, anything else is thrown, and every answer carries the security headers.
 */
async function toInstead(instead: Record<string, unknown>, routes: Routes, request: Request, env: Env): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  const method = request.method.toUpperCase();
  for (const [name, pattern] of Object.entries(routes)) {
    if (!(name in instead)) continue;
    const params = match(pattern, method === 'HEAD' ? 'GET' : method, pathname);
    if (!params) continue;
    const { drain, error, Refusal, secured } = LOADED['../../src/server/security.ts']! as typeof import('../../src/server/security');
    try {
      const handler = instead[name] as (request: Request, env: Env, ctx: undefined, params: Record<string, string>) => Promise<Response>;
      const answer = await handler(request, env, undefined, params);
      await drain(request);
      return secured(method === 'HEAD' ? new Response(null, { status: answer.status, statusText: answer.statusText, headers: answer.headers }) : answer);
    } catch (refused) {
      if (refused instanceof Refusal) {
        await drain(request);
        return error(refused.status, refused.code, refused.extra);
      }
      throw refused;
    }
  }
  return null;
}
