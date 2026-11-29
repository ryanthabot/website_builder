import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { APIRequestContext } from '@playwright/test';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { SECURITY_HEADERS, tokenHash } from '../../src/server/security';
import { seal, sealKey, unseal } from '../../src/server/auth/sealing';
import { hmacSha256, readSession } from '../../src/server/auth/sessions';
import { api, closeTheNetwork, loadModule, loadSpec, localEnv, LOCAL_SESSION_SECRET, mutated, ORIGIN, runSpec, type LocalStore, type Routes } from './server-local';
import { blocks, edited, prose, readPlan, section, table, testsOf, type Block, type Plan } from './plan-read';

/**
 * Issue #229, Task 4.7. The admin API, proven without Playwright, as Task 4.6's is (`tests/unit/server-auth.test.ts`
 * says how): the plan's spec against the real Worker, with the database in memory and `fetch` replaced by a guard
 * that throws. CI runs the spec against the real dev server.
 *
 * What is run: the code of `tests/e2e/api/admin-data.spec.ts` and of its helper, as the repository has them, each
 * test on a store of its own. And the files Task 4.7 gives are read against the plan, line for line. Each refusal
 * is proven to fail without the check that makes it. And what the spec cannot is proven: that every route answers
 * 401 without a session and 403 from another site, whatever its method; that no hostile body gets a 500; that the
 * log says the route and never a path, a body or a secret; what the list, the search, a change of status and a
 * download store; that the owner's message route takes the client's cap; that the private link is stored sealed
 * and nowhere in clear, opens for its own design alone and under a key apart from the session's, with a seal made
 * before issue #311 closed; that an administrator's save keeps the cap of 200 messages (issue #311).
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => {
  expect(NETWORK.attempts).toEqual([]);
  vi.restoreAllMocks();
});
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.7: /;
const J2 = /^### J\.2 /;
const DATABASE = /^## Appendix I: /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/api/admin-data.spec.ts';
const OWN = 'tests/unit/server-admin-data.test.ts';
/** The files Task 4.7 gives as blocks of the plan: the spec by the heading above it, this file by the line that names it. */
const HELD = [SPEC, OWN];
const ROUTES_FILE = 'src/server/routes/admin-data.ts';
const DESIGNS_FILE = 'src/server/routes/designs.ts';
const MIGRATION = 'migrations/0001_init.sql';
/** The routes of Task 4.7, by the name of their handler, as J.2 writes them. */
const OWN_ROUTES: Routes = {
  overview: 'GET /api/admin/overview',
  listDesigns: 'GET /api/admin/designs',
  getAdminDesign: 'GET /api/admin/designs/:id',
  patchDesign: 'PATCH /api/admin/designs/:id',
  saveAdminContent: 'PUT /api/admin/designs/:id/content',
  postAdminMessage: 'POST /api/admin/designs/:id/messages',
  recordDownload: 'POST /api/admin/designs/:id/downloads',
};

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../../helpers/vite';"));

/** The block of a section that gives `path`: the spec by the heading above it, this file by the line that names it. */
function blockOf(given: Block[], path: string): Block | undefined {
  return given.find((one) => (path === SPEC ? one.before === '- [ ] **Step 1: Write the failing test**' : one.before === `\`${path}\`:`));
}

/** What is wrong with the files Task 4.7 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const counts: Record<string, number> = {};
  for (const path of HELD) {
    const found = blockOf(given, path);
    if (!found) {
      wrong.push(`Task 4.7 gives no block that names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) counts[path] = testsOf(found).length;
  }
  // The spec takes the helper through `library()` (K.3), and imports nothing else of the project directly.
  const spec = blockOf(given, SPEC);
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    if (!spec.body.some((line) => line.includes('library<') && line.includes(`'/${HELPERS}'`))) wrong.push(`${SPEC} does not take /${HELPERS} through \`library()\`.`);
  }
  // Step 3 says how many tests pass, and the block holds that many.
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.7 does not say how many tests it expects.');
  else {
    const expected = Number(said.text.match(/\d+/)![0]);
    if (expected !== counts[SPEC]) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.7 expects ${expected} tests, and the block of the plan holds ${counts[SPEC] ?? 0}.`);
  }
  // The task says which files it changes, where the search looks, and J.2 and Appendix I say what is stored and answered.
  const words = prose(task).map(({ text: line }) => line).join('\n');
  for (const path of [DESIGNS_FILE, MIGRATION]) if (!words.includes(`\`${path}\``)) wrong.push(`Task 4.7 does not list ${path}.`);
  if (!words.includes('business name and id')) wrong.push('Task 4.7 does not say that the search looks at the id of a design, which its own test searches by.');
  const rows = table(section(plan, J2), /^\| Method and path \| Body \|/);
  // A row is named by its method and its path; the inbox's row names the query it reads too.
  const rowOf = (route: string): string => rows.find((cells) => cells[0]!.replace(/\?[^`]*`$/, '`') === `\`${route}\``)?.join(' ') ?? '';
  for (const pattern of Object.values(OWN_ROUTES)) if (!rowOf(pattern.replace(/\?.*$/, ''))) wrong.push(`J.2 has no row for ${pattern}.`);
  if (!rowOf('PATCH /api/admin/designs/:id').includes('not-by-admin')) wrong.push("J.2's row for PATCH /api/admin/designs/:id does not name not-by-admin.");
  const kept = blocks(section(plan, DATABASE)).find((one) => one.lang === 'sql');
  if (!kept || !kept.body.some((line) => line.includes('token_sealed'))) wrong.push('Appendix I does not give the column token_sealed, which the answer of GET /api/admin/designs/:id reads.');
  return wrong;
}

/** The import line the plan first wrote at the top of its spec, which Playwright cannot read (K.3). */
const PLAN_FIRST_WROTE = "import { adminSession, createDesign, postJson, sentDesign, submitDesign } from '../../helpers/server';";

describe("the files of Task 4.7 are the plan's text", () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongIn(PLAN)).toEqual([]);
  });

  it('report a file that differs from its block', () => {
    for (const path of HELD) {
      const asFound = `${file(path)}\n// one line more\n`;
      expect(asFound, path).not.toBe(file(path));
      expect(wrongIn(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
  });

  it('report the spec as the plan first wrote it, which imported the helper directly', () => {
    const asFound = edited(PLAN, [
      // A pattern, so that it names the line of the spec's block and not the line of this file, which is a block too.
      { from: /^const \{ adminSession, createDesign, sentDesign, submitDesign \} = await library/, to: PLAN_FIRST_WROTE },
    ]);
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE)}`,
      `${SPEC} does not take /${HELPERS} through \`library()\`.`,
    ]);
  });

  it('report a Step 3 that expects another number, a search that no longer looks at the id, and an Appendix I without the sealed link', () => {
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line))!;
    const counted = Number(said.text.match(/\d+/)![0]);
    const other = PLAN.slice();
    other[said.line - 1] = said.text.replace(`${counted} tests`, `${counted + 1} tests`);
    expect(other).not.toEqual(PLAN);
    expect(wrongIn(other)).toEqual([expect.stringContaining(`Step 3 of Task 4.7 expects ${counted + 1} tests`)]);
    // A pattern that names the bullet alone, and not the line of this file, which is a block too.
    const unsearched = edited(PLAN, [{ from: /^- The inbox lists 50 to a page.*a search of name, email, business name and id/, to: (line) => line.replace('business name and id', 'business name') }]);
    expect(unsearched).not.toEqual(PLAN);
    expect(wrongIn(unsearched)).toEqual([expect.stringContaining('does not say that the search looks at the id')]);
    const inClear = edited(PLAN, [{ from: /^ {2}token_sealed\s+TEXT,/, to: '' }]);
    expect(inClear).not.toEqual(PLAN);
    expect(wrongIn(inClear)).toEqual([expect.stringContaining('does not give the column token_sealed')]);
  });
});

// ---------- The spec and its helper, as a builder loads them ----------

const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as typeof import('../helpers/server');
const spec = await loadSpec(SPEC, { '/tests/helpers/server.ts': helpers });
/** The helper takes the `request` of Playwright; the harness gives the methods it uses. */
const forHelper = (request: ReturnType<typeof api>): APIRequestContext => request as unknown as APIRequestContext;

describe('the end-to-end spec of Task 4.7, run against the Worker in Node', () => {
  it('holds the ten tests the plan states, each on `request` alone', () => {
    expect(spec).toHaveLength(10);
    expect(spec.filter((one) => !one.fixtures.every((name) => name === 'request'))).toEqual([]);
  });

  for (const one of spec) {
    it(one.title, async () => {
      await one.run({ request: api(worker.fetch!, localEnv().env) });
    });
  }
});

describe('each refusal fails without the check that makes it (Step 4)', () => {
  const CHECKED = [
    'a change by an admin is checked: a design with no header is refused, and the version is the same after',
    'a change by an admin is checked: a link to a script address is refused, and the version is the same after',
  ];
  const WITHOUT_A_READ = 'a change by an admin is checked: a body that is not JSON, or not an object, is refused, and the version is the same after';
  const WITHOUT_A_NOTE = 'a change by an admin is checked: a note of another kind is refused, and the version is the same after';
  const taken: [string, (source: string) => string, string[]][] = [
    ['`checkBody`', (source) => source.replace('const { design, content } = checkBody(body);', 'const design = body.design as Design; const content = body.content;'), CHECKED],
    ['the reading of the body as one object', (source) => source.replace("if (!isObject(body)) throw new Refusal(400, 'invalid-json');", ''), [WITHOUT_A_READ]],
    ['the reading of the note as a text', (source) => source.replace("if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');", ''), [WITHOUT_A_NOTE]],
  ];
  for (const [check, edit, fails] of taken) {
    it(`with ${check} taken out, exactly its own tests fail`, async () => {
      const instead = await mutated(ROUTES_FILE, edit);
      const run = await runSpec(worker, spec, { instead, routes: OWN_ROUTES });
      expect(run.failed.sort()).toEqual(fails.sort());
      // Every other test still passes, so the check makes those refusals and nothing else.
      expect(run.failed).toHaveLength(fails.length);
    });
  }

  it('and an edit that changes nothing is reported, never passed over', async () => {
    await expect(mutated(ROUTES_FILE, (source) => source.replace('a line no route holds', 'x'))).rejects.toThrow('The edit changed nothing');
  });
});

// ---------- What the routes answer ----------

/** A store with `ADMIN` signed in: the `request` of Playwright as the harness gives it, which keeps the cookie an answer sets. */
async function asAdmin() {
  const { env, store } = localEnv();
  const request = api(worker.fetch!, env);
  await helpers.adminSession(forHelper(request));
  return { env, store, request };
}

/** A sent design made through the public routes, as the spec makes one. */
async function sentDesign(request: ReturnType<typeof api>) {
  const made = await helpers.createDesign(forHelper(request));
  await helpers.submitDesign(forHelper(request), made.token);
  return made;
}

/** A design written straight into the store: a sent one unless `sent` is false, with version 1. */
function plant(store: LocalStore, id: string, fields: { status?: string; name?: string; email?: string; business?: string; sent?: boolean; at?: string } = {}): void {
  const at = fields.at ?? '2026-11-01T10:00:00.000Z';
  const { design, content } = seed('default');
  store.sqlite
    .prepare('INSERT INTO designs (id, token_hash, token_sealed, status, paid_status, library_version, industry, created_at, updated_at, submitted_at, contact_json, current_version) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1)')
    .run(id, tokenHash(`link-of-${id}`), fields.status ?? 'new', 'unpaid', '1', 'food', at, at, fields.sent === false ? null : at, fields.sent === false ? null : JSON.stringify({ name: fields.name ?? 'Jo Smith', email: fields.email ?? 'jo@example.com', businessName: fields.business ?? 'Northside Café', town: 'Northside', agreedAt: at }));
  store.sqlite.prepare("INSERT INTO versions (design_id, number, design_json, content_json, author_role, note, created_at) VALUES (?, 1, ?, ?, 'client', NULL, ?)").run(id, JSON.stringify(design), JSON.stringify(content), at);
}

/** One request straight to the Worker, with the headers a test names. */
type Answer = { status: number; headers: Headers; body: Record<string, unknown> };
/** The context a Worker is given in production. Nothing a route of this task reads. */
const CONTEXT = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
async function direct(env: Env, method: string, path: string, init: { data?: unknown; headers?: Record<string, string>; body?: BodyInit } = {}): Promise<Answer> {
  const headers = new Headers(init.headers);
  let body: BodyInit | undefined = init.body;
  if (init.data !== undefined) {
    body = typeof init.data === 'string' ? init.data : JSON.stringify(init.data);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  }
  // A request on the wire says how long its body is. A Request built in code does not, so it is said here when the test gives no stream.
  if (body !== undefined && init.body === undefined) headers.set('content-length', String(new TextEncoder().encode(body as string).byteLength));
  // A stream of a body needs `duplex`, which the type of the platform does not name.
  const res = await worker.fetch!(new Request(`${ORIGIN}${path}`, { method, headers, body, duplex: 'half' } as RequestInit) as Parameters<NonNullable<ExportedHandler<Env>['fetch']>>[0], env, CONTEXT);
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
}

/** The cookie of a session of `ADMIN`, as the sign-in route sets it, for a request sent straight to the Worker. */
async function cookieOf(env: Env): Promise<string> {
  const { salt, iterations } = (await direct(env, 'GET', `/api/admin/login-params?email=${encodeURIComponent(helpers.ADMIN.email)}`)).body as { salt: string; iterations: number };
  const fresh = randomBytes(16).toString('base64');
  const made = await direct(env, 'POST', '/api/admin/setup', { data: { setupKey: 'local-setup-key', email: helpers.ADMIN.email, salt: fresh, iterations: helpers.ITERATIONS, authKey: helpers.authKey(helpers.ADMIN.email, helpers.ADMIN.password, fresh, helpers.ITERATIONS) } });
  const signedIn = made.status === 201 ? made : await direct(env, 'POST', '/api/admin/login', { data: { email: helpers.ADMIN.email, authKey: helpers.authKey(helpers.ADMIN.email, helpers.ADMIN.password, salt, iterations), turnstileToken: helpers.DUMMY } });
  expect(signedIn.status, JSON.stringify(signedIn.body)).toBeLessThan(300);
  return signedIn.headers.get('set-cookie')!.split(';')[0]!;
}

const OTHER_SITE: Record<string, string>[] = [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://elsewhere.example' }, { origin: 'null' }];
const CALLS: [string, string, unknown][] = [
  ['GET', '/api/admin/overview', undefined],
  ['GET', '/api/admin/designs', undefined],
  ['GET', '/api/admin/designs/x', undefined],
  ['PATCH', '/api/admin/designs/x', { status: 'in_review' }],
  ['PUT', '/api/admin/designs/x/content', { design: {}, content: {}, note: 'A note.' }],
  ['POST', '/api/admin/designs/x/messages', { body: 'Hello', visibility: 'client' }],
  ['POST', '/api/admin/designs/x/downloads', { version: 1 }],
];
const secured = (headers: Headers): void => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(headers.get(name), name).toBe(value);
  expect(headers.get('cache-control')).toBe('no-store');
  expect(headers.get('x-robots-tag')).toBe('noindex');
};

describe('every route needs a session and a same-site request, whatever its method', () => {
  it('answers 401 without a session, with the security headers, and stores nothing', async () => {
    const { env, store } = localEnv();
    plant(store, 'x');
    const before = JSON.stringify(store.sqlite.prepare('SELECT * FROM designs').all());
    for (const [method, path, data] of CALLS) {
      const res = await direct(env, method, path, { data });
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(res.body, `${method} ${path}`).toEqual({ ok: false, error: 'unauthorized' });
      secured(res.headers);
    }
    expect(JSON.stringify(store.sqlite.prepare('SELECT * FROM designs').all())).toBe(before);
    // A body that is not one object is not even read for a nobody: the answer is still 401.
    expect((await direct(env, 'PUT', '/api/admin/designs/x/content', { body: '{ "design":' })).status).toBe(401);
  });

  it('answers 403 from another site, with a session and without one, and stores nothing', async () => {
    const { env, store } = localEnv();
    plant(store, 'x');
    const cookie = await cookieOf(env);
    const before = JSON.stringify(store.sqlite.prepare('SELECT * FROM designs').all());
    for (const site of OTHER_SITE) {
      for (const [method, path, data] of CALLS) {
        for (const session of ['', cookie]) {
          const res = await direct(env, method, path, { data, headers: { ...site, ...(session ? { cookie: session } : {}) } });
          expect(res.status, `${JSON.stringify(site)}: ${method} ${path}`).toBe(403);
          expect(res.body, `${JSON.stringify(site)}: ${method} ${path}`).toEqual({ ok: false, error: 'cross-origin' });
          secured(res.headers);
        }
      }
    }
    expect(JSON.stringify(store.sqlite.prepare('SELECT * FROM designs').all())).toBe(before);
  });

  it('with a session and from its own site, each route answers and not 401 or 403', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    const answers = [
      await request.get('/api/admin/overview'),
      await request.get('/api/admin/designs'),
      await request.get(`/api/admin/designs/${id}`),
      await request.patch(`/api/admin/designs/${id}`, { data: { status: 'in_review' } }),
      await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'A note.' } }),
      await request.post(`/api/admin/designs/${id}/messages`, { data: { body: 'Hello', visibility: 'client' } }),
      await request.post(`/api/admin/designs/${id}/downloads`, { data: { version: 1 } }),
    ];
    expect(answers.map((one) => one.status())).toEqual([200, 200, 200, 200, 200, 201, 200]);
    for (const one of answers) secured(new Headers(one.headers()));
  });
});

describe('no hostile body gets a 500, and the log says the route and never a path, a body or a secret', () => {
  it('a body that is not JSON, not one object, too large, or a stream that fails answers 400 or 413', async () => {
    const { env, store } = localEnv();
    const cookie = await cookieOf(env);
    plant(store, 'x');
    const headers = { cookie };
    const failing = (): ReadableStream<Uint8Array> => new ReadableStream({ start(controller) { controller.error(new Error('the line went')); } });
    const sends: [string, () => Promise<Answer>][] = [];
    for (const [method, path] of CALLS.slice(3) as [string, string, unknown][]) {
      for (const body of ['{ "design":', '[]', 'null', '"a text"', '5', '']) {
        sends.push([`${method} ${path} with the body ${JSON.stringify(body)}`, () => direct(env, method, path, { body, headers })]);
      }
      sends.push([`${method} ${path} with a body that declares too much`, () => direct(env, method, path, { body: '{}', headers: { ...headers, 'content-length': String(600 * 1024) } })]);
      sends.push([`${method} ${path} with more bytes than the limit and no length said`, () => direct(env, method, path, { body: '{"note":"' + 'x'.repeat(520 * 1024) + '"}', headers })]);
      sends.push([`${method} ${path} with a stream that fails`, () => direct(env, method, path, { body: failing(), headers })]);
    }
    for (const [name, send] of sends) {
      const res = await send();
      expect([400, 413], name).toContain(res.status);
      expect(['invalid-json', 'too-large'], name).toContain(res.body.error);
    }
    expect(sends.length).toBe(36);
  });

  it('a parameter of another kind answers 400, and never 500', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    for (const path of ['/api/admin/designs?page=abc', '/api/admin/designs?page=0', '/api/admin/designs?page=-1', '/api/admin/designs?page=1.5', '/api/admin/designs?status=nonsense', `/api/admin/designs/${id}?version=abc`, `/api/admin/designs/${id}?version=0`]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(400);
      expect(await res.json(), path).toEqual({ ok: false, error: 'invalid-json' });
    }
    // A version the design does not hold, and an id no design has, answer 404: nothing is told of what exists.
    expect((await request.get(`/api/admin/designs/${id}?version=9`)).status()).toBe(404);
    expect((await request.get('/api/admin/designs/nobody')).status()).toBe(404);
  });

  it('a route that fails logs its pattern and the status, and never the path, the body or a secret', async () => {
    const said: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...parts: unknown[]) => void said.push(parts.map(String).join(' ')));
    vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => void said.push(parts.map(String).join(' ')));
    const { env, store } = localEnv();
    const cookie = await cookieOf(env);
    plant(store, 'a-design-nobody-may-see');
    // The write fails after the body was read, so anything of it that reached the log would be seen here.
    const broken = { ...env.DB, batch: () => { throw new Error('the line went'); } } as unknown as Env['DB'];
    const marker = 'MARKER_a-note-nobody-may-read';
    const res = await direct({ ...env, DB: broken }, 'PUT', '/api/admin/designs/a-design-nobody-may-see/content', { data: { ...helpers.sentDesign(), note: marker }, headers: { cookie } });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: 'server-error' });
    secured(res.headers);
    expect(said.join('\n')).toContain('PUT /api/admin/designs/:id/content: a handler failed, and the visitor got 500.');
    for (const secret of ['a-design-nobody-may-see', marker, LOCAL_SESSION_SECRET, cookie.slice(cookie.indexOf('=') + 1)]) expect(said.join('\n')).not.toContain(secret);
  });
});

describe('what the owner reads', () => {
  it('the inbox lists 50 to a page, newest first, with the status asked for and a search bound as a parameter', async () => {
    const { request, store } = await asAdmin();
    for (let at = 0; at < 55; at++) plant(store, `design-${String(at).padStart(2, '0')}`, { at: `2026-11-${String((at % 28) + 1).padStart(2, '0')}T10:00:00.000Z`, status: at % 5 === 0 ? 'approved' : 'new' });
    plant(store, 'a-draft', { sent: false });
    plant(store, "o-brien", { name: "Jo O'Brien", email: 'obrien@example.com', business: "O'Brien's", at: '2026-12-01T10:00:00.000Z' });
    const first = (await (await request.get('/api/admin/designs')).json()) as { designs: Record<string, unknown>[]; page: number; pages: number };
    expect(first).toMatchObject({ ok: true, page: 1, pages: 2 });
    expect(first.designs).toHaveLength(50);
    // The newest first: the one of December, then the 28ths, and never a draft.
    expect(first.designs[0]!.id).toBe('o-brien');
    expect(first.designs.slice(1, 3).map((one) => one.id)).toEqual(['design-27', 'design-54']);
    expect(first.designs.map((one) => one.id)).not.toContain('a-draft');
    expect(first.designs[1]).toMatchObject({ businessName: 'Northside Café', contactName: 'Jo Smith', email: 'jo@example.com', town: 'Northside', industry: 'food', status: 'new', paidStatus: 'unpaid', currentVersion: 1, approvedVersion: null, downloadCount: 0, sectionCount: 5 });
    expect(Object.keys(first.designs[1]!).sort()).toEqual(['approvedVersion', 'businessName', 'contactName', 'createdAt', 'currentVersion', 'downloadCount', 'email', 'id', 'industry', 'paidStatus', 'sectionCount', 'status', 'submittedAt', 'theme', 'town'].sort());
    const second = (await (await request.get('/api/admin/designs?page=2')).json()) as { designs: { id: string }[]; page: number };
    expect(second.page).toBe(2);
    expect(second.designs).toHaveLength(6);
    expect(second.designs.at(-1)!.id).toBe('design-00');
    const approved = (await (await request.get('/api/admin/designs?status=approved')).json()) as { designs: { id: string }[] };
    expect(approved.designs.map((one) => one.id).sort()).toEqual(Array.from({ length: 11 }, (_, at) => `design-${String(at * 5).padStart(2, '0')}`));
    // A search term is text: it is looked for as it is typed, and pastes nothing into the SQL.
    const find = async (q: string): Promise<string[]> => ((await (await request.get(`/api/admin/designs?q=${encodeURIComponent(q)}`)).json()) as { ok: boolean; designs: { id: string }[] }).designs.map((one) => one.id);
    expect(await find("' OR 1=1 --")).toEqual([]);
    expect(await find('%')).toEqual([]);
    expect(await find('_')).toEqual([]);
    expect(await find('design-0')).toHaveLength(10);
    expect(await find('NORTHSIDE')).toHaveLength(50);
    expect(await find("o'brien")).toEqual(['o-brien']);
    expect(await find('obrien@example.com')).toEqual(['o-brien']);
    expect(((await (await request.get('/api/admin/designs?q=%27%20OR%201%3D1%20--')).json()) as { ok: boolean }).ok).toBe(true);
  });

  it('the overview counts the sent designs by status, the approved ones never downloaded, and the ten newest', async () => {
    const { request, store } = await asAdmin();
    plant(store, 'one', { status: 'approved' });
    plant(store, 'two', { status: 'approved', at: '2026-11-02T10:00:00.000Z' });
    plant(store, 'three', { status: 'in_review', at: '2026-11-03T10:00:00.000Z' });
    plant(store, 'four', { status: 'changes_requested', at: '2026-11-04T10:00:00.000Z' });
    plant(store, 'five', { sent: false, at: '2026-11-05T10:00:00.000Z' });
    store.sqlite.prepare('UPDATE designs SET download_count = 1 WHERE id = ?').run('one');
    const overview = (await (await request.get('/api/admin/overview')).json()) as { counts: Record<string, number>; recent: { id: string }[] };
    expect(overview).toMatchObject({ ok: true, counts: { new: 0, inReview: 1, changesRequested: 1, approved: 2, notDownloaded: 1 } });
    expect(overview.recent.map((one) => one.id)).toEqual(['four', 'three', 'two', 'one']);
  });

  it('the page for one design has everything, with the team’s notes, and the version asked for', async () => {
    const { request } = await asAdmin();
    const { id, token } = await sentDesign(request);
    await request.post(`/api/admin/designs/${id}/messages`, { data: { body: 'For the team only.', visibility: 'internal', sectionId: 'hero' } });
    await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'Moved the photo.' } });
    const design = (await (await request.get(`/api/admin/designs/${id}`)).json()) as Record<string, unknown>;
    expect(design).toMatchObject({ ok: true, token, contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside', marketingOptIn: false } });
    expect(design.design).toMatchObject({ id, status: 'new', paidStatus: 'unpaid', currentVersion: 2, approvedVersion: null, industry: 'food', downloadCount: 0 });
    expect((design.versions as { number: number; authorRole: string; note: string | null }[])).toMatchObject([{ number: 1, authorRole: 'client', note: null }, { number: 2, authorRole: 'admin', note: 'Moved the photo.' }]);
    expect((design.current as { number: number }).number).toBe(2);
    expect(design.messages).toMatchObject([{ authorRole: 'admin', visibility: 'internal', sectionId: 'hero', versionNumber: 1, body: 'For the team only.' }, { authorRole: 'admin', visibility: 'client', versionNumber: 2, body: 'We suggested a change: Moved the photo.' }]);
    expect(design.photos).toEqual([]);
    const first = (await (await request.get(`/api/admin/designs/${id}?version=1`)).json()) as { current: { number: number }; versions: unknown[] };
    expect(first.current.number).toBe(1);
    expect(first.versions).toHaveLength(2);
  });

  it('status is changed, never to approved, and a refusal stores nothing', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    const status = async (): Promise<string> => String(((await (await request.get(`/api/admin/designs/${id}`)).json()) as { design: { status: string } }).design.status);
    for (const [data, statusWanted, error] of [
      [{ status: 'approved' }, 400, 'not-by-admin'],
      [{ status: 'nonsense' }, 400, 'invalid-json'],
      [{ paidStatus: 'nonsense' }, 400, 'invalid-json'],
      [{ status: 'in_review', other: 1 }, 400, 'invalid-json'],
      [{}, 400, 'invalid-json'],
    ] as const) {
      const res = await request.patch(`/api/admin/designs/${id}`, { data });
      expect(res.status()).toBe(statusWanted);
      expect(await res.json()).toEqual({ ok: false, error });
    }
    expect(await status()).toBe('new');
    expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'in_review', paidStatus: 'deposit' } })).status()).toBe(200);
    expect(await status()).toBe('in_review');
    expect((await request.patch('/api/admin/designs/nobody', { data: { status: 'new' } })).status()).toBe(404);
  });

  it('a download is recorded against a version the design holds', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    for (const data of [{}, { version: 'abc' }, { version: 0 }, { version: 1.5 }, { version: 9 }]) {
      expect((await request.post(`/api/admin/designs/${id}/downloads`, { data })).status(), JSON.stringify(data)).toBe(400);
    }
    expect((await request.post(`/api/admin/designs/${id}/downloads`, { data: { version: 1 } })).status()).toBe(200);
    expect((await request.post(`/api/admin/designs/${id}/downloads`, { data: { version: 1 } })).status()).toBe(200);
    const design = (await (await request.get(`/api/admin/designs/${id}`)).json()) as { design: Record<string, unknown> };
    expect(design.design).toMatchObject({ downloadCount: 2, downloadedVersion: 1, downloadedAt: expect.any(String) });
    expect((await request.post('/api/admin/designs/nobody/downloads', { data: { version: 1 } })).status()).toBe(404);
  });
});

/** Bytes of a text, and bytes as the URL-safe base64 a session's signature is written in (`sessions.ts`). */
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const base64Url = (of: Uint8Array): string => btoa(String.fromCharCode(...of)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * A seal as it was made before issue #311, written here as that code wrote it: a stream and a tag by HMAC under the
 * session's own key (the secret itself), over a nonce drawn by chance, and bound to no design. A design made before
 * that change holds one.
 */
function sealOfBefore(secret: string, text: string): string {
  const key = bytes(secret);
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const plain = bytes(text);
  const cipher = new Uint8Array(plain.length);
  const joined = (...parts: Uint8Array[]): Uint8Array => Uint8Array.from(parts.flatMap((one) => Array.from(one)));
  const four = (number: number): Uint8Array => new Uint8Array([(number >>> 24) & 255, (number >>> 16) & 255, (number >>> 8) & 255, number & 255]);
  for (let at = 0, block = 0; at < plain.length; at += 32, block++) {
    const drawn = hmacSha256(key, joined(Uint8Array.of(0x01), nonce, four(block)));
    for (let i = 0; i < 32 && at + i < plain.length; i++) cipher[at + i] = plain[at + i]! ^ drawn[i]!;
  }
  return btoa(String.fromCharCode(...joined(nonce, cipher, hmacSha256(key, joined(Uint8Array.of(0x02), nonce, cipher)))));
}

/** A session cookie as `createSession` writes it, with its signature drawn under a key of the test's choosing. */
const cookieSigned = (adminId: string, expiry: number, wayIn: number, key: Uint8Array): string => `${adminId}.${expiry}.${wayIn}.${base64Url(hmacSha256(key, bytes(`${adminId}.${expiry}.${wayIn}`)))}`;

describe('the private link is stored sealed, and answered to the administrator alone', () => {
  it('the row holds its hash and a sealed copy, and neither is the link; the sealed copy opens under its secret only', async () => {
    const { store, request } = await asAdmin();
    const { id, token } = await helpers.createDesign(forHelper(request));
    const row = store.sqlite.prepare('SELECT token_hash, token_sealed FROM designs WHERE id = ?').get(id) as { token_hash: string; token_sealed: string };
    expect(row.token_hash).toBe(tokenHash(token));
    expect(row.token_sealed).not.toContain(token);
    expect(row.token_sealed).not.toContain(token.slice(0, 12));
    expect(unseal(LOCAL_SESSION_SECRET, row.token_sealed, id)).toBe(token);
    expect(unseal('another-secret-another-secret-another', row.token_sealed, id)).toBeNull();
    expect(unseal('', row.token_sealed, id)).toBeNull();
    const changed = row.token_sealed.slice(0, -6) + (row.token_sealed.at(-6) === 'A' ? 'B' : 'A') + row.token_sealed.slice(-5);
    expect(changed).not.toBe(row.token_sealed);
    expect(unseal(LOCAL_SESSION_SECRET, changed, id)).toBeNull();
    expect(unseal(LOCAL_SESSION_SECRET, 'not a sealed text at all!', id)).toBeNull();
    expect(seal(LOCAL_SESSION_SECRET, token, id)).not.toBe(row.token_sealed);
    const read = (await (await request.get(`/api/admin/designs/${id}`)).json()) as { token: string };
    expect(read.token).toBe(token);
  });

  it('a design made with no secret set keeps no sealed link, and the answer holds null', async () => {
    const { env, store } = localEnv({ SESSION_SECRET: '' });
    const made = await direct(env, 'POST', '/api/designs', { data: helpers.sentDesign(), headers: { 'x-test-rate-key': 'no-secret' } });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const row = store.sqlite.prepare('SELECT token_sealed FROM designs WHERE id = ?').get(made.body.id as string) as { token_sealed: string | null };
    expect(row.token_sealed).toBeNull();
  });

  // Issue #311, item 5: a seal opens for its own design alone, and under a key apart from the session's.
  it('a seal opens for its own design alone: read for another design, it is null', async () => {
    const { store, request } = await asAdmin();
    const a = await helpers.createDesign(forHelper(request));
    const b = await helpers.createDesign(forHelper(request));
    const sealed = (id: string): string => (store.sqlite.prepare('SELECT token_sealed FROM designs WHERE id = ?').get(id) as { token_sealed: string }).token_sealed;
    expect(sealed(a.id)).not.toBe(sealed(b.id));
    expect(unseal(LOCAL_SESSION_SECRET, sealed(a.id), a.id)).toBe(a.token);
    expect(unseal(LOCAL_SESSION_SECRET, sealed(a.id), b.id)).toBeNull();
  });

  it('a seal moved to another design’s row gives the panel no link there: token is null, and never the other design’s', async () => {
    const { store, request } = await asAdmin();
    const a = await helpers.createDesign(forHelper(request));
    const b = await helpers.createDesign(forHelper(request));
    const sealed = (store.sqlite.prepare('SELECT token_sealed FROM designs WHERE id = ?').get(a.id) as { token_sealed: string }).token_sealed;
    store.sqlite.prepare('UPDATE designs SET token_sealed = ? WHERE id = ?').run(sealed, b.id);
    const read = await request.get(`/api/admin/designs/${b.id}`);
    expect(read.status()).toBe(200);
    const body = await read.json();
    expect(body).toMatchObject({ ok: true, token: null });
    expect(JSON.stringify(body)).not.toContain(a.token);
    // The design the seal was made for keeps its link.
    expect(((await (await request.get(`/api/admin/designs/${a.id}`)).json()) as { token: string }).token).toBe(a.token);
  });

  it('a seal made under the session’s own key, as before issue #311, opens nothing', () => {
    expect(unseal(LOCAL_SESSION_SECRET, sealOfBefore(LOCAL_SESSION_SECRET, 'a-link-of-before'), 'design-a')).toBeNull();
    // The reading can pass: under the same secret, a seal made as this code makes one opens.
    expect(unseal(LOCAL_SESSION_SECRET, seal(LOCAL_SESSION_SECRET, 'a-link', 'design-a'), 'design-a')).toBe('a-link');
  });

  it('the key of a seal signs no session, both ways: under the secret a cookie is a session, and under the seal’s key it is nobody’s', () => {
    const key = sealKey(LOCAL_SESSION_SECRET);
    expect(key).toHaveLength(32);
    const expiry = Date.now() + 3_600_000;
    expect(readSession(cookieSigned('admin-1', expiry, 5, bytes(LOCAL_SESSION_SECRET)), LOCAL_SESSION_SECRET)).toEqual({ adminId: 'admin-1', wayIn: 5 });
    expect(readSession(cookieSigned('admin-1', expiry, 5, key), LOCAL_SESSION_SECRET)).toBeNull();
  });

  it('a seal made before issue #311 is closed on purpose: the panel answers token: null and never 500, and the client’s link still opens', async () => {
    const { store, request } = await asAdmin();
    const { id, token } = await helpers.createDesign(forHelper(request));
    const before = sealOfBefore(LOCAL_SESSION_SECRET, token);
    store.sqlite.prepare('UPDATE designs SET token_sealed = ? WHERE id = ?').run(before, id);
    const read = await request.get(`/api/admin/designs/${id}`);
    expect(read.status()).toBe(200);
    expect(await read.json()).toMatchObject({ ok: true, token: null });
    // A sealed text was never a link, before or after: as one it is unknown, 404. The link itself is matched by its hash, which this change leaves alone.
    expect((await request.get(`/api/designs/${encodeURIComponent(before)}`)).status()).toBe(404);
    expect((await request.get(`/api/designs/${token}`)).status()).toBe(200);
  });
});

describe("the owner's message route takes the cap of the client's", () => {
  it('the 201st message answers 429 and nothing is stored', async () => {
    const { request, store } = await asAdmin();
    const { id } = await sentDesign(request);
    const insert = store.sqlite.prepare("INSERT INTO messages (id, design_id, author_role, visibility, body, created_at) VALUES (?, ?, ?, ?, ?, ?)");
    for (let at = 0; at < 200; at++) insert.run(`m-${at}`, id, at % 2 ? 'client' : 'admin', 'client', `Message ${at}`, '2026-11-01T10:00:00.000Z');
    const res = await request.post(`/api/admin/designs/${id}/messages`, { data: { body: 'The 201st.', visibility: 'client' } });
    expect(res.status()).toBe(429);
    expect(await res.json()).toEqual({ ok: false, error: 'too-many' });
    expect(store.sqlite.prepare('SELECT COUNT(*) AS count FROM messages WHERE design_id = ?').get(id)).toEqual({ count: 200 });
  });

  it('a message needs a text of 1 to 4,000 characters, a visibility, and a section the design holds', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    for (const data of [{ body: 'Hello' }, { body: 'Hello', visibility: 'team' }, { body: 'Hello', visibility: null }, { body: '', visibility: 'client' }, { body: '   ', visibility: 'client' }, { body: 'x'.repeat(4001), visibility: 'client' }, { body: 5, visibility: 'client' }, { body: 'Hello', visibility: 'client', sectionId: 'no-such-section' }, { body: 'Hello', visibility: 'client', sectionId: 5 }]) {
      const res = await request.post(`/api/admin/designs/${id}/messages`, { data });
      expect(res.status(), JSON.stringify(data)).toBe(400);
      expect(await res.json(), JSON.stringify(data)).toEqual({ ok: false, error: 'invalid-json' });
    }
    const made = await request.post(`/api/admin/designs/${id}/messages`, { data: { body: '  About the hero.  ', visibility: 'internal', sectionId: 'hero' } });
    expect(made.status()).toBe(201);
    expect(await made.json()).toMatchObject({ ok: true, id: expect.stringMatching(/^[0-9a-f-]{36}$/), createdAt: expect.any(String) });
    expect((await request.post('/api/admin/designs/nobody/messages', { data: { body: 'Hello', visibility: 'client' } })).status()).toBe(404);
  });
});

describe("an admin's change is checked as a client's save, and meets the client's caps", () => {
  it('a note is a text of 1 to 500 characters, and a design or a wording of another kind is refused', async () => {
    const { request } = await asAdmin();
    const { id } = await sentDesign(request);
    for (const note of ['', '   ', 'x'.repeat(501), null, undefined]) {
      const res = await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note } });
      expect(res.status(), JSON.stringify(note)).toBe(400);
    }
    for (const body of [{ ...helpers.sentDesign(), note: 'A note.', design: 5 }, { ...helpers.sentDesign(), note: 'A note.', content: null }, { note: 'A note.' }]) {
      const res = await request.put(`/api/admin/designs/${id}/content`, { data: body });
      expect([400], JSON.stringify(body)).toContain(res.status());
      expect(((await res.json()) as { ok: boolean }).ok).toBe(false);
    }
    expect((await request.put('/api/admin/designs/nobody/content', { data: { ...helpers.sentDesign(), note: 'A note.' } })).status()).toBe(404);
  });

  it('the 21st version answers 429 and nothing is stored, on a sent design and on a draft', async () => {
    for (const sent of [true, false]) {
      const { store, request } = await asAdmin();
      const { id, token } = await helpers.createDesign(forHelper(request));
      if (sent) await helpers.submitDesign(forHelper(request), token);
      const { design, content } = helpers.sentDesign();
      const add = store.sqlite.prepare("INSERT INTO versions (design_id, number, design_json, content_json, author_role, created_at) VALUES (?, ?, ?, ?, 'client', ?)");
      for (let number = 2; number <= 20; number++) add.run(id, number, JSON.stringify(design), JSON.stringify(content), '2026-11-01T10:00:00.000Z');
      store.sqlite.prepare('UPDATE designs SET current_version = 20 WHERE id = ?').run(id);
      const res = await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'One change too many.' } });
      expect(res.status()).toBe(429);
      expect(await res.json()).toEqual({ ok: false, error: 'too-many' });
      expect(store.sqlite.prepare('SELECT COUNT(*) AS count FROM versions WHERE design_id = ?').get(id)).toEqual({ count: 20 });
      expect(store.sqlite.prepare('SELECT COUNT(*) AS count FROM messages WHERE design_id = ?').get(id)).toEqual({ count: sent ? 0 : 0 });
    }
  });

  it('a change after an approval asks for changes again, and its note is one message, by the admin and for the client', async () => {
    const { request, store } = await asAdmin();
    const { id, token } = await sentDesign(request);
    expect((await request.post(`/api/designs/${token}/approve`, { data: { version: 1, confirmFacts: true, confirmPhotos: true } })).status()).toBe(200);
    const saved = await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'Moved the photo.' } });
    expect(await saved.json()).toEqual({ ok: true, version: 2 });
    const design = (await (await request.get(`/api/admin/designs/${id}`)).json()) as { design: { status: string; approvedVersion: number } };
    expect(design.design).toMatchObject({ status: 'changes_requested', approvedVersion: 1 });
    const rows = store.sqlite.prepare('SELECT author_role, author_admin_id, visibility, version_number, body FROM messages WHERE design_id = ?').all(id) as Record<string, unknown>[];
    // The approval's own message comes first, by the client; the note's is the only one the admin's save makes.
    expect(rows).toMatchObject([
      { author_role: 'client', visibility: 'client', version_number: 1, body: 'The client approved version 1.' },
      { author_role: 'admin', author_admin_id: expect.any(String), visibility: 'client', version_number: 2, body: 'We suggested a change: Moved the photo.' },
    ]);
    const version = store.sqlite.prepare('SELECT author_role, author_admin_id FROM versions WHERE design_id = ? AND number = 2').get(id) as Record<string, unknown>;
    expect(version).toMatchObject({ author_role: 'admin', author_admin_id: expect.any(String) });
  });

  // Issue #311, item 6: the message a save adds takes the cap of 200, as a client's message does.
  it('a save that would add the 201st message answers 429 and nothing is stored; the one that adds the 200th is stored with its version', async () => {
    const { request, store } = await asAdmin();
    const { id } = await sentDesign(request);
    const insert = store.sqlite.prepare("INSERT INTO messages (id, design_id, author_role, visibility, body, created_at) VALUES (?, ?, 'client', 'client', ?, ?)");
    for (let at = 0; at < 199; at++) insert.run(`m-${at}`, id, `Message ${at}`, '2026-11-01T10:00:00.000Z');
    const stored = (): unknown => store.sqlite.prepare('SELECT (SELECT COUNT(*) FROM versions WHERE design_id = ?) AS versions, (SELECT COUNT(*) FROM messages WHERE design_id = ?) AS messages, (SELECT current_version FROM designs WHERE id = ?) AS current, (SELECT status FROM designs WHERE id = ?) AS status').get(id, id, id, id);
    // The 200th message is the save's own. It is stored with its version: the count is read without the message the save makes.
    const twoHundredth = await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'The last place.' } });
    expect(await twoHundredth.json()).toEqual({ ok: true, version: 2 });
    expect(stored()).toEqual({ versions: 2, messages: 200, current: 2, status: 'new' });
    // The 201st: refused, and no version and no message is stored.
    const res = await request.put(`/api/admin/designs/${id}/content`, { data: { ...helpers.sentDesign(), note: 'One change too many.' } });
    expect(res.status()).toBe(429);
    expect(await res.json()).toEqual({ ok: false, error: 'too-many' });
    expect(stored()).toEqual({ versions: 2, messages: 200, current: 2, status: 'new' });
  });
});
