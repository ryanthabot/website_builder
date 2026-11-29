import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_WEBP } from '../fixtures/input';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { eraseDesign, photoKey } from '../../src/server/erase';
import { runCleanup, storesOf } from '../../src/server/cleanup';
import { SECURITY_HEADERS } from '../../src/server/security';
import { api, closeTheNetwork, loadModule, loadSpec, localEnv, mutated, runSpec, type Answer, type RequestOfPlaywright, type Routes, type SpecTest } from './server-local';
import { blocks, edited, prose, readPlan, section, testsOf, type Plan } from './plan-read';

/**
 * Task 4.13. Deleting a design and exporting what is stored about it, proven without Playwright, as Tasks 4.3 to 4.5
 * prove their routes (`tests/unit/server-photos.test.ts` says how): the plan's spec against the real Worker, with the
 * photo store and the database in memory and `fetch` replaced by a guard that throws. CI runs the spec against the real
 * dev server. What that spec cannot read is read here from the stores themselves: that no row and no file is left, what
 * each crossing leaves, and that the nightly cleanup erases through the same function.
 */

// The one reading that proves the cleanup goes through `eraseDesign` wraps that function in a spy that lets every call through. Nothing else is doubled.
vi.mock('../../src/server/erase', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/server/erase')>();
  return { ...real, eraseDesign: vi.fn(real.eraseDesign) };
});

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.13: /;
const API_SPEC = 'tests/e2e/api/erase.spec.ts';
const PAGE_SPEC = 'tests/e2e/erase.spec.ts';
/** The files Task 4.13 gives as blocks of the plan. */
const HELD = [API_SPEC, PAGE_SPEC];
const HELPERS = 'tests/helpers/server.ts';
/** The tests that read this task, which its Files line has to name. */
const OWN_TESTS = ['tests/unit/server-erase.test.ts', 'tests/unit/delete-dialog.test.tsx', 'tests/unit/admin-design.test.tsx'];
const HOLDER_FILE = 'src/server/routes/erase.ts';
const ADMIN_FILE = 'src/server/routes/admin-data.ts';
const ROUTER_FILE = 'src/server/router.ts';

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). The helper of Vite needs no library as a value. */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !/from '(?:\.\.\/)+helpers\/vite';$/.test(line));

/** How Step 3 of Task 4.13 says what passes: a number for each spec. */
const NUMBERS = /^Expected: PASS, (\d+) tests? in `tests\/e2e\/api\/erase\.spec\.ts`, and (\d+) tests? in `tests\/e2e\/erase\.spec\.ts` in each of the two projects of the browser\.$/;
/** The import lines the plan first wrote at the top of its two specs, which Playwright cannot read (K.3). */
const OLD_IMPORTS = {
  api: "import { adminSession, createDesign, submitDesign, testKey, uploadOnePhoto } from '../../helpers/server';",
  page: "import { installApiMock, lastApiState, seedDesign } from '../helpers/api';",
};
/** The first test as the plan first wrote its last reading: a search by the name every design of these specs carries. */
const OLD_SEARCH = "const list = await (await request.get('/api/admin/designs?q=Northside')).json();";
const NEW_SEARCH = 'const list = await (await request.get(`/api/admin/designs?q=${id}`)).json();';

/** What is wrong with the files Task 4.13 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const held: Record<string, number> = {};
  for (const path of HELD) {
    const found = given.filter((one) => one.before.startsWith(`\`${path}\``));
    if (found.length !== 1) {
      wrong.push(`Task 4.13 gives ${found.length} blocks whose line above names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    held[path] = testsOf(found[0]!).length;
    for (const line of directImports(found[0]!.body)) wrong.push(`${path} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    for (const taken of path === API_SPEC ? ['/tests/helpers/server.ts'] : ['/tests/helpers/api.ts', '/tests/helpers/server.ts']) {
      if (!found[0]!.body.some((line) => line.includes('library<') && line.includes(`'${taken}'`))) wrong.push(`${path} does not take ${taken} through \`library()\`.`);
    }
  }
  // Step 3 says how many tests pass in each spec, and each block holds that many.
  const said = prose(task).find(({ text: line }) => line.startsWith('Expected: PASS,'));
  const numbers = said ? NUMBERS.exec(said.text) : null;
  if (!said || !numbers) wrong.push(`Step 3 of Task 4.13 does not say how many tests it expects in ${API_SPEC} and in ${PAGE_SPEC}.`);
  else {
    for (const [at, path] of [API_SPEC, PAGE_SPEC].entries()) {
      if (Number(numbers[at + 1]) !== held[path]) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.13 expects ${numbers[at + 1]} tests in ${path}, and its block holds ${held[path]}.`);
    }
  }
  // The Files line names the helper the task changes and the tests that read it.
  for (const path of [HELPERS, ...OWN_TESTS]) {
    if (!task.lines.some((line) => line.startsWith('- ') && line.includes(`\`${path}\``))) wrong.push(`Task 4.13 does not list ${path} among its files.`);
  }
  for (const name of ['adminSession', 'createDesign', 'submitDesign', 'testKey', 'uploadOnePhoto']) {
    if (!new RegExp(`export (?:async )?function ${name}\\(|export const ${name} = `).test(files[HELPERS] ?? file(HELPERS))) wrong.push(`${HELPERS} does not export ${name}, which the spec takes from it.`);
  }
  // Every design these specs send carries the name "Northside", on one database: the first test finds its own by its id.
  const first = given.find((one) => one.before.startsWith(`\`${API_SPEC}\``))?.body.join('\n') ?? '';
  if (!first.includes(NEW_SEARCH) || first.includes('q=Northside')) wrong.push(`${API_SPEC}: its first test does not find its own design in the inbox by its id.`);
  return wrong;
}

describe('the files of Task 4.13 are the plan\'s text', () => {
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

  it('report the plan as it first wrote it: two value imports, a search by a name every design carries, and no number', () => {
    const given = blocks(section(PLAN, TASK));
    const api = given.find((one) => one.before.startsWith(`\`${API_SPEC}\``))!;
    const page = given.find((one) => one.before.startsWith(`\`${PAGE_SPEC}\``))!;
    // The copy is the section alone: its first line of the double is the line four specs of the plan share.
    const asFound = edited(section(PLAN, TASK).lines, [
      { from: api.body.find((line) => line.startsWith('const { adminSession'))!, to: OLD_IMPORTS.api },
      { from: page.body.find((line) => line.startsWith('const double ='))!, to: OLD_IMPORTS.page },
      { from: NEW_SEARCH, to: OLD_SEARCH },
      { from: /^Expected: PASS, \d+ tests? in /, to: 'Expected: PASS.' },
    ]);
    // The fault is in the copy of the section, and nowhere else: the plan itself is as it was.
    expect(asFound).not.toEqual(section(PLAN, TASK).lines);
    // The copy's own blocks stand in as the files, so that only what was planted is reported.
    const planted = blocks(section(asFound, TASK));
    const body = (path: string): string => text(planted.find((one) => one.before.startsWith(`\`${path}\``))!.body);
    expect(wrongIn(asFound, { [API_SPEC]: body(API_SPEC), [PAGE_SPEC]: body(PAGE_SPEC) })).toEqual([
      `${API_SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(OLD_IMPORTS.api)}`,
      `${API_SPEC} does not take /tests/helpers/server.ts through \`library()\`.`,
      `${PAGE_SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(OLD_IMPORTS.page)}`,
      `${PAGE_SPEC} does not take /tests/helpers/api.ts through \`library()\`.`,
      `Step 3 of Task 4.13 does not say how many tests it expects in ${API_SPEC} and in ${PAGE_SPEC}.`,
      `${API_SPEC}: its first test does not find its own design in the inbox by its id.`,
    ]);
  });

  it('report a Step 3 that expects another number', () => {
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => line.startsWith('Expected: PASS,'))!;
    const numbers = NUMBERS.exec(said.text)!;
    const asFound = [...PLAN];
    asFound[said.line - 1] = said.text.replace(`${numbers[2]} tests`, `${Number(numbers[2]) + 1} tests`);
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([`plan.md line ${said.line}: Step 3 of Task 4.13 expects ${Number(numbers[2]) + 1} tests in ${PAGE_SPEC}, and its block holds ${numbers[2]}.`]);
  });
});

// ---------- The spec of the real server, as a builder loads it ----------

/** What the helper gives a page to create: the design, the wording and the rest of the body. */
type Sent = ReturnType<typeof helpers.sentDesign>;
/** What the export answers, as J.2 names it. */
type Dump = { design: unknown; contact: { agreedAt?: string } & Record<string, unknown>; versions: { number: number; authorRole: string }[]; messages: { body: string; visibility: string }[]; photos: { id: string; kind: string; url: string }[] };
/** The helpers of the end-to-end specs, loaded as a builder loads them. */
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as typeof import('../helpers/server');
const spec = await loadSpec(API_SPEC, { '/tests/helpers/server.ts': helpers });

describe('the spec of the real server of Task 4.13, run against the Worker in Node', () => {
  it('holds the tests the plan states, each on `request` alone', () => {
    expect(spec).toHaveLength(9);
    expect(spec.filter((one) => !one.fixtures.every((name) => name === 'request'))).toEqual([]);
  });

  for (const one of spec) {
    it(one.title, async () => {
      await one.run({ request: api(worker.fetch!, localEnv().env) });
    });
  }

  it('and passes twice on one store, as the two projects of CI share one database', async () => {
    const run = await runSpec(worker, [...spec, ...spec], { oneEnv: localEnv().env });
    expect(run.failed).toEqual([]);
  });
});

// ---------- Each refusal is made by its check ----------

/** The routes Task 4.13 adds, by the name of their handler and the file that holds them. */
const ROUTES_OF: Record<string, Routes> = {
  [HOLDER_FILE]: { deleteDesign: 'DELETE /api/designs/:token' },
  [ADMIN_FILE]: { exportDesign: 'GET /api/admin/designs/:id/export', deleteAnyDesign: 'DELETE /api/admin/designs/:id' },
};
/**
 * The copy of a module is sent to its handler as the router dispatches it, past the router's own checks. So the test
 * of a request from another site, which is the router's refusal and is read in a test of its own below, is left out of
 * these runs: nothing a handler does can make it pass or fail.
 */
const behindTheRouter = spec.filter((one) => !one.title.includes('another site'));
const testsAbout = (...words: string[]): string[] => behindTheRouter.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));
const ADMIN = 'request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {';
const withoutGuard = (name: string) => (source: string): string => source.replace(`export async function ${name}(${ADMIN}\n  await guard(request, env);`, `export async function ${name}(${ADMIN}`);

const FAULTS: { what: string; path: string; edit: (source: string) => string; fails: string[] }[] = [
  {
    what: 'the rate limit is taken out',
    path: HOLDER_FILE,
    edit: (source) => source.replace("if (!(await checkRate(env, 'SUBMIT_LIMITER', rateKey(request, env, 'delete')))) throw new Refusal(429, 'too-many');", ''),
    fails: testsAbout('counted'),
  },
  {
    what: 'the session is no longer asked of the administrator’s delete',
    path: ADMIN_FILE,
    edit: withoutGuard('deleteAnyDesign'),
    fails: testsAbout('not signed in'),
  },
  {
    what: 'the session is no longer asked of the export',
    path: ADMIN_FILE,
    edit: withoutGuard('exportDesign'),
    fails: testsAbout('not signed in'),
  },
  {
    what: 'a private link is no longer looked up',
    path: HOLDER_FILE,
    edit: (source) => source.replace("const row = await db(env).one('SELECT id FROM designs WHERE token_hash = ?', tokenHash(token));", "const row = await db(env).one('SELECT id FROM designs ORDER BY rowid DESC LIMIT 1');"),
    fails: testsAbout('answer alike'),
  },
];

describe('each refusal of Task 4.13 fails without the check that makes it', () => {
  for (const { what, path, edit, fails } of FAULTS) {
    it(`and only its own tests fail when ${what}`, async () => {
      expect(fails.length, 'the spec holds a test of this refusal').toBeGreaterThan(0);
      const instead = await mutated(path, edit);
      expect((await runSpec(worker, behindTheRouter, { instead, routes: ROUTES_OF[path]! })).failed).toEqual(fails);
    });
  }
});

// ---------- What the stores hold after a delete ----------

const WEBP = Buffer.from(TEST_WEBP);
/** Cloudflare's published dummy token: in development, with the published test secret, it passes without a call. */
const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
/** The contact details of a send. The addresses are examples: `example.com` is reserved for them. */
const CONTACT = { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside' };

type Store = ReturnType<typeof localEnv>['store'];
/** A key of its own for a request, so that no test is refused by the minute of another. */
const key = (): Record<string, string> => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });

/** A design of its own in the store, made as the page makes one. */
async function designIn(request: RequestOfPlaywright): Promise<{ id: string; token: string }> {
  const res = await request.post('/api/designs', { data: helpers.sentDesign(), headers: key() });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: string; token: string };
}
/** The design and wording of a save, with another tagline. */
const wording = (tagline: string): Sent => {
  const body = helpers.sentDesign();
  const site = body.content.site as unknown as Record<string, unknown>;
  body.content.site = { ...site, tagline } as typeof body.content.site;
  return body;
};
/** A save, as the page makes one. Counted under a key of its own, or under `headers`. */
const save = (request: RequestOfPlaywright, token: string, body: Sent = helpers.sentDesign(), headers: Record<string, string> = key()): Promise<Answer> =>
  request.put(`/api/designs/${token}`, { data: { design: body.design, content: body.content }, headers });
/** A send, as the page makes one: the contact details, the tick and the token of the bot check. */
const send = (request: RequestOfPlaywright, token: string): Promise<Answer> =>
  request.post(`/api/designs/${token}/submit`, { data: { contact: CONTACT, agreed: true, turnstileToken: DUMMY }, headers: key() });
type Size = { kind?: string; bytes?: Buffer };
/** One upload of a photo, as the page makes one. */
const upload = (request: RequestOfPlaywright, token: string, id: string, size: Size = {}): Promise<Answer> =>
  request.put(`/api/designs/${token}/photos/${id}?kind=${size.kind ?? 'master'}&width=1&height=1`, {
    data: size.bytes ?? WEBP,
    headers: { 'content-type': 'image/webp', ...key() },
  });
/** The holder's delete, as the review page makes it. */
const erase = (request: RequestOfPlaywright, token: string): Promise<Answer> => request.delete(`/api/designs/${token}`, { headers: key() });
/** Signs in as the first administrator. The helper is written for Playwright's own request, which answers the same calls. */
const signedIn = async (request: RequestOfPlaywright): Promise<void> => {
  await (helpers.adminSession as unknown as (api: RequestOfPlaywright) => Promise<unknown>)(request);
};

/** How many rows a statement gives. */
const count = (store: Store, sql: string, ...params: unknown[]): number => (store.sqlite.prepare(sql).get(...(params as never[])) as { n: number }).n;
/** Every file of a design in the photo store. */
const filesOf = (store: Store, id: string): string[] => [...store.files.keys()].filter((one) => one.startsWith(`designs/${id}/`)).sort();
/** What is left of a design, in the database and in the photo store. */
const leftOf = (store: Store, id: string): Record<string, unknown> => ({
  designs: count(store, 'SELECT COUNT(*) AS n FROM designs WHERE id = ?', id),
  versions: count(store, 'SELECT COUNT(*) AS n FROM versions WHERE design_id = ?', id),
  messages: count(store, 'SELECT COUNT(*) AS n FROM messages WHERE design_id = ?', id),
  photos: count(store, 'SELECT COUNT(*) AS n FROM photos WHERE design_id = ?', id),
  files: filesOf(store, id),
});
const NOTHING = { designs: 0, versions: 0, messages: 0, photos: 0, files: [] };

describe('a delete through the private link', () => {
  it('removes the design, its versions, its messages, its photo rows and its files, and leaves another design whole', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const mine = await designIn(request);
    const other = await designIn(request);
    expect((await send(request, mine.token)).status()).toBe(200);
    for (const kind of ['master', 'thumb']) expect((await upload(request, mine.token, 'one', { kind })).status()).toBe(201);
    expect((await upload(request, mine.token, 'two')).status()).toBe(201);
    expect((await upload(request, other.token, 'theirs')).status()).toBe(201);
    await signedIn(request);
    expect((await request.post(`/api/admin/designs/${mine.id}/messages`, { data: { body: 'Quote the usual price.', visibility: 'internal' }, headers: key() })).status()).toBe(201);
    expect((await request.post(`/api/designs/${mine.token}/messages`, { data: { body: 'Could the hero be on the left?' }, headers: key() })).status()).toBe(201);
    // A file no row names, as a failed upload leaves one.
    await env.PHOTOS.put(photoKey(mine.id, 'ghost', 'master'), WEBP, { httpMetadata: { contentType: 'image/webp' } });
    expect(leftOf(store, mine.id)).toEqual({ designs: 1, versions: 1, messages: 2, photos: 3, files: ['ghost/master', 'one/master', 'one/thumb', 'two/master'].map((one) => `designs/${mine.id}/${one}`) });

    const res = await erase(request, mine.token);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(leftOf(store, mine.id)).toEqual(NOTHING);
    // The store was asked for every file of the design: those its rows named, and the one no row named.
    expect([...store.removed].sort()).toEqual([photoKey(mine.id, 'ghost', 'master'), photoKey(mine.id, 'one', 'master'), photoKey(mine.id, 'one', 'thumb'), photoKey(mine.id, 'two', 'master')].sort());
    // The other design keeps its row, its version and its photo.
    expect(leftOf(store, other.id)).toEqual({ designs: 1, versions: 1, messages: 0, photos: 1, files: [photoKey(other.id, 'theirs', 'master')] });
    expect(count(store, 'SELECT COUNT(*) AS n FROM designs')).toBe(1);
  });

  it('is no error that a photo is gone already: what is left of it goes, and nothing else is touched', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    for (const kind of ['master', 'thumb']) expect((await upload(request, token, 'gone', { kind })).status()).toBe(201);
    expect((await upload(request, token, 'kept')).status()).toBe(201);
    // The photo's own route removed its files and marked its rows (issue #213).
    expect((await request.delete(`/api/designs/${token}/photos/gone`, { headers: key() })).status()).toBe(200);
    expect(filesOf(store, id)).toEqual([photoKey(id, 'kept', 'master')]);
    // A row that names no file at all.
    store.sqlite.prepare('INSERT INTO photos (id, design_id, kind, mime, width, height, bytes, created_at) VALUES (?, ?, ?, ?, 1, 1, 1, ?)').run('a-ghost', id, 'master', 'image/webp', '2026-11-27T00:00:00.000Z');
    store.removed.length = 0;

    expect((await erase(request, token)).status()).toBe(200);
    expect(leftOf(store, id)).toEqual(NOTHING);
    // The store was asked for each key the rows named, the ones already gone and the one that was never there alike, and it was no error.
    expect([...store.removed].sort()).toEqual([photoKey(id, 'a-ghost', 'master'), photoKey(id, 'gone', 'master'), photoKey(id, 'gone', 'thumb'), photoKey(id, 'kept', 'master')].sort());
  });

  it('answers with the five security headers on every answer, never cached and never indexed', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const second = await designIn(request);
    const third = await designIn(request);
    await signedIn(request);
    const answers: [string, Answer][] = [
      ['the holder’s delete', await erase(request, token)],
      ['a wrong link', await request.delete('/api/designs/not-a-real-link', { headers: key() })],
      ['another site', await request.delete(`/api/designs/${second.token}`, { headers: { origin: 'http://evil.test', ...key() } })],
      ['the administrator’s delete', await request.delete(`/api/admin/designs/${third.id}`)],
      ['an unknown id', await request.delete('/api/admin/designs/no-such-design')],
      ['another site, as an administrator', await request.delete(`/api/admin/designs/${second.id}`, { headers: { origin: 'http://evil.test' } })],
    ];
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({ 'the holder’s delete': 200, 'a wrong link': 404, 'another site': 403, 'the administrator’s delete': 200, 'an unknown id': 404, 'another site, as an administrator': 403 });
    // The two refusals from another site removed nothing: the design they asked for is the one left.
    expect(store.sqlite.prepare('SELECT id FROM designs').all()).toEqual([{ id: second.id }]);
  });

  it('answers 403 from another site by the router’s own check: with its line taken out, the delete goes through', async () => {
    const { env, store } = localEnv();
    const { token } = await designIn(api(worker.fetch!, env));
    const { handle } = await import('../../src/server/router');
    const real = await handle(new Request(`http://builder.test/api/designs/${token}`, { method: 'DELETE', headers: { origin: 'http://evil.test' } }), env, undefined);
    expect(real.status).toBe(403);
    expect(await real.json()).toEqual({ ok: false, error: 'cross-origin' });
    expect(count(store, 'SELECT COUNT(*) AS n FROM designs')).toBe(1);
    const blind = (await mutated(ROUTER_FILE, (source) => source.replace("if (!sameOrigin(request)) return refuse(request, error(403, 'cross-origin'));", ''))) as { handle: typeof import('../../src/server/router').handle };
    const gone = await blind.handle(new Request(`http://builder.test/api/designs/${token}`, { method: 'DELETE', headers: { origin: 'http://evil.test' } }), env, undefined);
    expect(gone.status).toBe(200);
    expect(count(store, 'SELECT COUNT(*) AS n FROM designs')).toBe(0);
  });

  it('is counted under a name of its own: a save of the same address in the same minute is not counted with it', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const same = { 'x-test-rate-key': 'one-address' };
    // Four deletes take four of the five places of the delete.
    for (let at = 0; at < 4; at++) expect((await request.delete('/api/designs/not-a-real-link', { headers: same })).status()).toBe(404);
    // A save is counted under its own name, so it goes through; then the fifth delete goes through and the sixth does not.
    expect((await save(request, token, wording('Saved beside the deletes'), same)).status()).toBe(200);
    expect((await request.delete('/api/designs/not-a-real-link', { headers: same })).status()).toBe(404);
    const sixth = await request.delete(`/api/designs/${token}`, { headers: same });
    expect(sixth.status()).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
    // The design is whole, with the save stored.
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { versions: { content: { site: { tagline: string } } }[] };
    expect(state.versions).toHaveLength(1);
    expect(state.versions[0]!.content.site.tagline).toBe('Saved beside the deletes');
  });
});

describe('the administrator’s delete and the export', () => {
  it('need a session, and fail closed with no session secret', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(401);
    expect((await request.get(`/api/admin/designs/${id}/export`)).status()).toBe(401);
    // With no secret set, every admin route answers 503 and nothing is opened.
    const locked = localEnv({ SESSION_SECRET: undefined });
    const { id: other } = await designIn(api(worker.fetch!, locked.env));
    for (const answer of [await api(worker.fetch!, locked.env).delete(`/api/admin/designs/${other}`), await api(worker.fetch!, locked.env).get(`/api/admin/designs/${other}/export`)]) {
      expect(answer.status()).toBe(503);
      expect(await answer.json()).toEqual({ ok: false, error: 'not-configured' });
    }
    expect(count(locked.store, 'SELECT COUNT(*) AS n FROM designs')).toBe(1);
    // Both designs are whole.
    expect(count(store, 'SELECT COUNT(*) AS n FROM designs')).toBe(1);
    expect((await request.get(`/api/designs/${token}`)).status()).toBe(200);
  });

  it('exports everything stored about a design as one file of JSON, named and typed by the server', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    expect((await send(request, token)).status()).toBe(200);
    for (const kind of ['master', 'thumb']) expect((await upload(request, token, 'one', { kind })).status()).toBe(201);
    expect((await save(request, token, wording('A second version'))).status()).toBe(200);
    await signedIn(request);
    expect((await request.post(`/api/admin/designs/${id}/messages`, { data: { body: 'Quote the usual price.', visibility: 'internal' }, headers: key() })).status()).toBe(201);
    expect((await request.post(`/api/designs/${token}/messages`, { data: { body: 'Could the hero be on the left?' }, headers: key() })).status()).toBe(201);
    const kept = store.sqlite.prepare('SELECT token_hash, token_sealed, contact_json FROM designs WHERE id = ?').get(id) as { token_hash: string; token_sealed: string | null; contact_json: string };

    const file = await request.get(`/api/admin/designs/${id}/export`);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-type']).toBe('application/json');
    expect(file.headers()['content-disposition']).toBe(`attachment; filename="design-${id}.json"`);
    expect(file.headers()['cache-control']).toBe('no-store');
    const dump = (await file.json()) as Dump;
    expect(Object.keys(dump).sort()).toEqual(['contact', 'design', 'messages', 'photos', 'versions']);
    // "The design" is what the page of one design is given, so the two cannot drift apart.
    expect(dump.design).toEqual(((await (await request.get(`/api/admin/designs/${id}`)).json()) as { design: unknown }).design);
    // The contact details exactly as they are stored, with the time the client agreed.
    expect(dump.contact).toEqual(JSON.parse(kept.contact_json));
    expect(dump.contact.agreedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // Every version, and every message, the team's notes included.
    expect(dump.versions.map((one) => [one.number, one.authorRole])).toEqual([[1, 'client'], [2, 'client']]);
    expect(dump.messages.map((one) => [one.body, one.visibility])).toEqual([
      ['Quote the usual price.', 'internal'],
      ['Could the hero be on the left?', 'client'],
    ]);
    // Each photo, in each size, with its address on this server.
    expect(dump.photos).toEqual([
      expect.objectContaining({ id: 'one', kind: 'master', width: 1, height: 1, url: '/api/photos/one/master' }),
      expect.objectContaining({ id: 'one', kind: 'thumb', width: 1, height: 1, url: '/api/photos/one/thumb' }),
    ]);
    // A key is never handed over in a file: neither the private link nor anything it is stored under.
    const written = JSON.stringify(dump);
    for (const secret of [token, kept.token_hash, 'token_hash', 'token_sealed', ...(kept.token_sealed ? [kept.token_sealed] : [])]) expect(written.includes(secret), String(secret).slice(0, 12)).toBe(false);
  });

  it('exports a draft with no contact details, and nothing stored is left out or made up', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { id } = await designIn(request);
    await signedIn(request);
    const dump = (await (await request.get(`/api/admin/designs/${id}/export`)).json()) as Dump;
    expect(dump.contact).toBeNull();
    expect(dump.versions).toHaveLength(1);
    expect(dump.messages).toEqual([]);
    expect(dump.photos).toEqual([]);
  });

  it('names nothing by an id that is not a design’s, and no key ever leaves the prefix of the design that holds the photo', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const mine = await designIn(request);
    const other = await designIn(request);
    // A photo's id is one design's alone (J.1), so each design holds a file of its own under its own prefix.
    expect((await upload(request, mine.token, 'mine')).status()).toBe(201);
    expect((await upload(request, other.token, 'theirs')).status()).toBe(201);
    await signedIn(request);
    for (const asked of ['no-such-design', '..%2F..%2Fetc', `${other.id}%2F..`, 'x'.repeat(300), other.id.toUpperCase()]) {
      expect((await request.delete(`/api/admin/designs/${asked}`)).status(), asked).toBe(404);
      const exported = await request.get(`/api/admin/designs/${asked}/export`);
      expect(exported.status(), asked).toBe(404);
      // Nothing of what was asked comes back in a header.
      expect(exported.headers()['content-disposition'], asked).toBeUndefined();
    }
    // Both designs are whole, and every file lies under the prefix of its own design.
    expect([...store.files.keys()].sort()).toEqual([photoKey(mine.id, 'mine', 'master'), photoKey(other.id, 'theirs', 'master')].sort());
    // The delete of one names its own file alone.
    expect((await request.delete(`/api/admin/designs/${mine.id}`)).status()).toBe(200);
    expect(leftOf(store, mine.id)).toEqual(NOTHING);
    expect(leftOf(store, other.id)).toEqual({ designs: 1, versions: 1, messages: 0, photos: 1, files: [photoKey(other.id, 'theirs', 'master')] });
    expect(store.removed).toEqual([photoKey(mine.id, 'mine', 'master')]);
  });

  it('answers 404 for an unknown id by looking the id up: with the lookup taken out, it names the newest design', async () => {
    const reading: SpecTest = {
      title: 'an unknown id names nothing',
      fixtures: ['request'],
      run: async ({ request }) => {
        await designIn(request as RequestOfPlaywright);
        await designIn(request as RequestOfPlaywright);
        await signedIn(request as RequestOfPlaywright);
        expect((await (request as RequestOfPlaywright).delete('/api/admin/designs/no-such-design')).status()).toBe(404);
        expect((await (request as RequestOfPlaywright).get('/api/admin/designs/no-such-design/export')).status()).toBe(404);
      },
    };
    expect((await runSpec(worker, [reading])).failed).toEqual([]);
    const instead = await mutated(ADMIN_FILE, (source) => source.replace("const row = await db(env).one('SELECT * FROM designs WHERE id = ?', id);", "const row = await db(env).one('SELECT * FROM designs ORDER BY rowid DESC LIMIT 1');"));
    expect((await runSpec(worker, [reading], { instead, routes: ROUTES_OF[ADMIN_FILE]! })).failed).toEqual([reading.title]);
  });

  it('gives the export the same checks as the other admin routes: the session first, then the design', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { id } = await designIn(request);
    // Not signed in, an unknown id is still nobody's business: 401 comes before 404.
    expect((await request.get('/api/admin/designs/no-such-design/export')).status()).toBe(401);
    expect((await request.delete('/api/admin/designs/no-such-design')).status()).toBe(401);
    await signedIn(request);
    expect((await request.get(`/api/admin/designs/${id}/export`)).status()).toBe(200);
    expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(200);
    expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(404);
  });
});

// ---------- A delete that crosses a send, a save or an upload ----------

type Bound = { bind: (...params: unknown[]) => Bound; run: () => Promise<unknown>; first: () => Promise<unknown>; all: () => Promise<unknown> };

/**
 * The bindings of `env` with a database where the first statement that starts with `sql` runs `first` before it runs:
 * what found the design a moment before another request took it. `first` goes through the untouched database.
 */
function interrupted(env: Env, store: Store, sql: string, first: () => Promise<unknown>): Env {
  let ran = false;
  const DB = {
    prepare: (text: string) => {
      const statement = (store.DB as { prepare: (sql: string) => Bound }).prepare(text);
      if (ran || !text.startsWith(sql)) return statement;
      ran = true;
      const before =
        <T>(read: () => Promise<T>) =>
        () =>
          first().then(read);
      return {
        bind: (...params: unknown[]) => {
          const bound = statement.bind(...params);
          return { bind: bound.bind, run: before(() => bound.run()), first: before(() => bound.first()), all: before(() => bound.all()) };
        },
      };
    },
  };
  return { ...env, DB } as Env;
}

/** The bindings of `env` with a database whose `batch` runs `first` before it writes, as a save writes. */
function beforeTheWrite(env: Env, store: Store, first: () => Promise<unknown>): Env {
  const real = store.DB as { prepare: (sql: string) => unknown; batch: (statements: unknown[]) => Promise<unknown> };
  const DB = {
    prepare: (sql: string) => real.prepare(sql),
    batch: async (statements: unknown[]) => {
      await first();
      return real.batch(statements);
    },
  };
  return { ...env, DB } as Env;
}

/** The design as it stands in the database, or undefined when its row is gone. */
const standing = (store: Store, id: string): Record<string, unknown> | undefined => store.sqlite.prepare('SELECT * FROM designs WHERE id = ?').get(id) as Record<string, unknown> | undefined;

describe('a delete that crosses a send, a save or an upload', () => {
  it('lets the send that read the design first answer 404 not-found and store nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    // The delete takes the design between the send's read of it and its write.
    const racing = interrupted(env, store, "UPDATE designs SET status = 'new'", async () => {
      expect((await erase(request, token)).status()).toBe(200);
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await send(api(worker.fetch!, racing), token);
      expect(res.status()).toBe(404);
      expect(await res.json()).toEqual({ ok: false, error: 'not-found' });
      expect(log.mock.calls).toEqual([]);
    } finally {
      log.mockRestore();
    }
    expect(standing(store, id)).toBeUndefined();
    expect(count(store, 'SELECT COUNT(*) AS n FROM designs')).toBe(0);
    expect(count(store, 'SELECT COUNT(*) AS n FROM versions')).toBe(0);
  });

  for (const sent of [false, true]) {
    it(`lets the save (${sent ? 'of a sent design' : 'of a draft'}) that read the design first answer 404 not-found and store nothing`, async () => {
      const { env, store } = localEnv();
      const request = api(worker.fetch!, env);
      const { id, token } = await designIn(request);
      if (sent) expect((await send(request, token)).status()).toBe(200);
      const racing = beforeTheWrite(env, store, async () => {
        expect((await erase(request, token)).status()).toBe(200);
      });
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const res = await save(api(worker.fetch!, racing), token, wording('Written after the delete'));
        expect(res.status()).toBe(404);
        expect(await res.json()).toEqual({ ok: false, error: 'not-found' });
        expect(log.mock.calls).toEqual([]);
      } finally {
        log.mockRestore();
      }
      expect(standing(store, id)).toBeUndefined();
      expect(count(store, 'SELECT COUNT(*) AS n FROM versions')).toBe(0);
      expect(count(store, 'SELECT COUNT(*) AS n FROM messages')).toBe(0);
      expect(count(store, 'SELECT COUNT(*) AS n FROM versions WHERE content_json LIKE ?')).toBe(0);
      expect(store.files.size).toBe(0);
    });
  }

  it('lets the upload that read the design first answer 429 too-many, and take its row and its file back', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    // The delete takes the design between the upload's read of it and the write of its row.
    const racing = interrupted(env, store, 'INSERT INTO photos', async () => {
      expect((await erase(request, token)).status()).toBe(200);
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await upload(api(worker.fetch!, racing), token, 'late');
      expect(res.status()).toBe(429);
      expect(await res.json()).toEqual({ ok: false, error: 'too-many' });
      expect(log.mock.calls).toEqual([]);
    } finally {
      log.mockRestore();
    }
    expect(standing(store, id)).toBeUndefined();
    expect(leftOf(store, id)).toEqual(NOTHING);
    // The day of the photo store was given back what the upload took.
    expect(count(store, 'SELECT COALESCE(SUM(bytes), 0) AS n FROM photo_days')).toBe(0);
  });

  it('lets one of two deletes that cross answer 200 and the other 404, and leaves nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    expect((await upload(request, token, 'one')).status()).toBe(201);
    await signedIn(request);
    const [holder, admin] = await Promise.all([erase(request, token), request.delete(`/api/admin/designs/${id}`)]);
    expect([holder.status(), admin.status()]).toEqual([200, 404]);
    expect(await admin.json()).toEqual({ ok: false, error: 'not-found' });
    expect(leftOf(store, id)).toEqual(NOTHING);
  });

  it('leaves what a store could not remove for the nightly cleanup, which finishes it, and logs the route’s pattern alone', async () => {
    const made = localEnv();
    const request = api(worker.fetch!, made.env);
    const { token } = await designIn(request);
    expect((await upload(request, token, 'one')).status()).toBe(201);
    const down = { ...made.env, PHOTOS: { ...(made.store.PHOTOS as Record<string, unknown>), delete: async () => { throw new Error('the store is down'); } } } as unknown as Env;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await erase(api(worker.fetch!, down), token);
      expect(res.status()).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      // What is said in the log names the route, never the path, which holds the private link.
      expect(log.mock.calls).toHaveLength(1);
      const said = log.mock.calls.flat().map(String).join(' ');
      expect(said).toContain('DELETE /api/designs/:token');
      expect(said).not.toContain(token);
    } finally {
      log.mockRestore();
    }
    // The design's row went first. Its version, its photo row and its file are still there, to be tried again the next night.
    expect(count(made.store, 'SELECT COUNT(*) AS n FROM designs')).toBe(0);
    expect(count(made.store, 'SELECT COUNT(*) AS n FROM versions')).toBe(1);
    expect(count(made.store, 'SELECT COUNT(*) AS n FROM photos')).toBe(1);
    expect(made.store.files.size).toBe(1);
    const stores = await storesOf(made.env);
    expect(await runCleanup(stores.db, stores.storage, Date.now())).toMatchObject({ designs: 1, objects: 1 });
    expect(count(made.store, 'SELECT COUNT(*) AS n FROM versions')).toBe(0);
    expect(count(made.store, 'SELECT COUNT(*) AS n FROM photos')).toBe(0);
    expect(made.store.files.size).toBe(0);
  });
});

// ---------- The nightly cleanup erases through the same function ----------

/** A moment that can be right: 24 December 2026, after the migration. Its cutoff, thirty days before. */
const NOW = Date.UTC(2026, 11, 24, 12);
const CUTOFF = '2026-11-24T12:00:00.000Z';
type CleanupDb = Parameters<typeof runCleanup>[0];
type CleanupStorage = Parameters<typeof runCleanup>[1];

describe('eraseDesign on its own', () => {
  it('takes the design first, then removes its files, then its rows, and says how many files went', async () => {
    const order: string[] = [];
    const db = { take: async (id: string) => (order.push(`take ${id}`), true), photoKeys: async (id: string) => [`designs/${id}/p1/master`], deleteDesign: async (id: string) => void order.push(`rows ${id}`) };
    const storage = { removeObjects: async (keys: string[]) => void order.push(`files ${keys.join(',')}`), listObjects: async (prefix: string) => (order.push(`list ${prefix}`), [`designs/x/ghost/master`]) };
    expect(await eraseDesign(db, storage, 'x')).toBe(2);
    expect(order).toEqual(['take x', 'list designs/x/', 'files designs/x/p1/master,designs/x/ghost/master', 'rows x']);
  });

  it('touches nothing when there was no design to take, and asks the store to remove nothing when there is no file', async () => {
    const touched: string[] = [];
    const none = { take: async () => false, photoKeys: async () => (touched.push('keys'), []), deleteDesign: async () => void touched.push('rows') };
    const storage: CleanupStorage = { removeObjects: async (keys) => void touched.push(...keys), listObjects: async (prefix) => (touched.push(`list ${prefix}`), []) };
    expect(await eraseDesign(none, storage, 'x')).toBeNull();
    expect(touched).toEqual([]);
    // A design that holds no photo is looked for in the store, and the store is asked to remove nothing: its rows still go.
    touched.length = 0;
    expect(await eraseDesign({ ...none, take: async () => true }, storage, 'x')).toBe(0);
    expect(touched).toEqual(['keys', 'list designs/x/', 'rows']);
    // A store that cannot list still has the files its rows name removed.
    touched.length = 0;
    expect(await eraseDesign({ ...none, take: async () => true, photoKeys: async () => ['designs/x/p1/master'] }, { removeObjects: async (keys) => void touched.push(...keys) }, 'x')).toBe(1);
    expect(touched).toEqual(['designs/x/p1/master', 'rows']);
  });
});

describe('the nightly cleanup erases a draft nobody sent through the same function', () => {
  /** The spy around `eraseDesign` (the mock at the top of this file), which lets every call through. */
  const spy = () => vi.mocked(eraseDesign);

  it('hands eraseDesign every draft it selected, with the cleanup’s own claim, and removes nothing by itself', async () => {
    spy().mockClear();
    const asked: string[] = [];
    const db: CleanupDb = {
      expiredDrafts: async (cutoff) => (expect(cutoff).toBe(CUTOFF), [{ id: 'a' }, { id: 'sent-meanwhile' }]),
      claim: async (id) => (asked.push(id), id === 'a'),
      photoKeys: async (id) => [`designs/${id}/p1/master`, `designs/${id}/p1/thumb`],
      deleteDesign: async () => undefined,
      deleteExpiredLinks: async () => 2,
    };
    const removed: string[] = [];
    const storage: CleanupStorage = { removeObjects: async (keys) => void removed.push(...keys) };
    expect(await runCleanup(db, storage, NOW)).toEqual({ designs: 1, objects: 2, links: 2 });
    // Each draft selected was offered to the function, in order, and the function alone did the rest: one was taken, one was not.
    expect(spy()).toHaveBeenCalledTimes(2);
    expect(spy().mock.calls.map((one) => one[2])).toEqual(['a', 'sent-meanwhile']);
    expect(asked).toEqual(['a', 'sent-meanwhile']);
    const [given, store] = spy().mock.calls[0]!;
    expect(store).toBe(storage);
    // The claim it hands over is the cleanup's own: a draft that was sent meanwhile is not taken, and one that is still a draft is.
    expect(await given.take('sent-meanwhile')).toBe(false);
    expect(await given.take('a')).toBe(true);
    expect(await given.photoKeys('a')).toEqual(['designs/a/p1/master', 'designs/a/p1/thumb']);
    expect(removed.sort()).toEqual(['designs/a/p1/master', 'designs/a/p1/thumb']);
  });

  it('counts nothing and touches nothing when the function answers that it took no design', async () => {
    spy().mockClear();
    spy().mockImplementationOnce(async () => null);
    const touched: string[] = [];
    const db: CleanupDb = {
      expiredDrafts: async () => [{ id: 'a' }],
      claim: async () => (touched.push('claim'), true),
      photoKeys: async () => (touched.push('keys'), []),
      deleteDesign: async () => void touched.push('rows'),
      deleteExpiredLinks: async () => 0,
    };
    const storage: CleanupStorage = { removeObjects: async () => void touched.push('files'), listObjects: async () => (touched.push('list'), []) };
    // The function alone decides: it answered null, so the cleanup asked for no key, removed no file and deleted no row.
    expect(await runCleanup(db, storage, NOW)).toEqual({ designs: 0, objects: 0, links: 0 });
    expect(spy()).toHaveBeenCalledTimes(1);
    expect(touched).toEqual([]);
  });

  it('leaves nothing of the draft on the server’s own stores, a file no row names included', async () => {
    spy().mockClear();
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    for (const kind of ['master', 'thumb']) expect((await upload(request, token, 'one', { kind })).status()).toBe(201);
    await env.PHOTOS.put(photoKey(id, 'ghost', 'master'), WEBP, { httpMetadata: { contentType: 'image/webp' } });
    store.sqlite.prepare('UPDATE designs SET updated_at = ? WHERE id = ?').run('2026-10-01T00:00:00.000Z', id);
    const stores = await storesOf(env);
    expect(await runCleanup(stores.db, stores.storage, Date.now())).toMatchObject({ designs: 1, objects: 3 });
    expect(spy()).toHaveBeenCalledTimes(1);
    expect(spy().mock.calls[0]![2]).toBe(id);
    expect(leftOf(store, id)).toEqual(NOTHING);
  });

  it('and the reading reports the cleanup as it was, which removed by itself', async () => {
    spy().mockClear();
    // The body of the cleanup before Task 4.13 (the plan of Task 4.2): it claimed, listed, removed and deleted on its own.
    const asItWas = async (db: CleanupDb, storage: CleanupStorage): Promise<{ designs: number; objects: number }> => {
      let designs = 0;
      let objects = 0;
      for (const { id } of await db.expiredDrafts(CUTOFF)) {
        if (!(await db.claim(id, CUTOFF))) continue;
        const keys = [...new Set([...(await db.photoKeys(id)), ...((await storage.listObjects?.(`designs/${id}/`)) ?? [])])];
        if (keys.length > 0) await storage.removeObjects(keys);
        await db.deleteDesign(id);
        designs++;
        objects += keys.length;
      }
      return { designs, objects };
    };
    const touched: string[] = [];
    const db: CleanupDb = {
      expiredDrafts: async () => [{ id: 'a' }],
      claim: async () => (touched.push('claim'), true),
      photoKeys: async () => (touched.push('keys'), ['designs/a/p1/master']),
      deleteDesign: async () => void touched.push('rows'),
      deleteExpiredLinks: async () => 0,
    };
    const storage: CleanupStorage = { removeObjects: async () => void touched.push('files'), listObjects: async () => (touched.push('list'), []) };
    expect(await asItWas(db, storage)).toEqual({ designs: 1, objects: 1 });
    // The old body never asked the function, and touched the keys, the files and the rows by itself.
    expect(spy()).not.toHaveBeenCalled();
    expect(touched).toEqual(['claim', 'keys', 'list', 'files', 'rows']);
  });
});
