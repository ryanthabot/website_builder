import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_WEBP } from '../fixtures/input';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { runCleanup, storesOf } from '../../src/server/cleanup';
import { SECURITY_HEADERS } from '../../src/server/security';
import { api, type Answer, closeTheNetwork, loadModule, loadSpec, localEnv, localLimiter, mutated, ORIGIN, runSpec, ROUTES, type RequestOfPlaywright, type Routes } from './server-local';
import { blocks, edited, prose, readPlan, section, testsOf, type Plan } from './plan-read';

/**
 * Issue #200, Task 4.4. The routes that keep a design's photos, proven without Playwright, as Task 4.3's are
 * (`tests/unit/server-designs.test.ts` says how): the plan's spec against the real Worker, with the photo store and
 * the database in memory and `fetch` replaced by a guard that throws. CI runs the spec against the real dev server.
 *
 * The two end-to-end projects of CI share one database. So a photo id that is fixed in the spec is held by the first
 * project's design when the second project's asks for it, and the server refuses it, as it must: a photo is read by its
 * id alone. The spec makes its ids by chance, as the browser does, and a test here proves that the plan's first spec
 * could not pass on the second project.
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.4: /;
const J1 = /^### J\.1 /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/api/photos.spec.ts';
const OWN = 'tests/unit/server-photos.test.ts';
/** The files Task 4.4 gives as blocks of the plan. */
const HELD = [SPEC, OWN];
const ROUTES_FILE = 'src/server/routes/photos.ts';
/** The routes of Task 4.4, by the name of their handler. */
const OWN_ROUTES: Routes = { putPhoto: ROUTES.putPhoto!, getPhoto: ROUTES.getPhoto!, deletePhoto: ROUTES.deletePhoto! };

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../../helpers/vite';"));

/** What is wrong with the files Task 4.4 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  let held = 0;
  for (const path of HELD) {
    const found = given.filter((one) => one.before.startsWith(`\`${path}\``));
    if (found.length !== 1) {
      wrong.push(`Task 4.4 gives ${found.length} blocks whose line above names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path !== SPEC) continue;
    held = testsOf(found[0]!).length;
    for (const line of directImports(found[0]!.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    for (const taken of ['/tests/fixtures/input.ts', '/tests/helpers/server.ts']) {
      if (!found[0]!.body.some((line) => line.includes('library<') && line.includes(`'${taken}'`))) wrong.push(`${SPEC} does not take ${taken} through \`library()\`.`);
    }
    // A photo id is one design's alone (J.1), and the two projects of CI share one database: the spec must draw its ids.
    if (!found[0]!.body.some((line) => line.startsWith('const photoId = ') && line.includes('randomBytes('))) {
      wrong.push(`${SPEC} does not make the id of a photo by chance, so an id fixed in it is held by the first project's design when the second asks for it.`);
    }
  }
  // The file goes under the key the cleanup of Task 4.2 removes, or it would never be removed.
  if (!prose(task).some(({ text: line }) => line.includes('`designs/<design id>/<photo id>/<kind>`') && line.includes('photoKey'))) {
    wrong.push('Task 4.4 does not say that a photo is stored under `designs/<design id>/<photo id>/<kind>`, the key the cleanup removes (`photoKey`).');
  }
  // J.1 names every answer the route of the upload gives.
  const row = section(plan, J1).lines.find((line) => line.startsWith('| `PUT /api/designs/:token/photos/:photoId'));
  for (const code of ['bad-request', 'taken']) {
    if (!row?.includes(`\`${code}\``)) wrong.push(`The row of the photo's upload in J.1 does not name 400/409 \`${code}\`.`);
  }
  // Step 3 says how many tests pass, and the block holds that many.
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.4 does not say how many tests it expects.');
  else {
    const expected = Number(/\d+/.exec(said.text)![0]);
    if (expected !== held) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.4 expects ${expected} tests, and the spec block of Task 4.4 holds ${held}.`);
  }
  return wrong;
}

/** The row of the photo's upload in J.1 as the plan first wrote it, and the line of the key, with the extension the cleanup does not remove. */
const OLD_ROW_START = /^\| `PUT \/api\/designs\/:token\/photos\/:photoId\?kind=/;
const OLD_KEY = 'Files go to R2 under `designs/<design id>/<photo id>/<kind>.<ext>`.';

describe('the files of Task 4.4 are the plan\'s text', () => {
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

  it('report the plan as it first wrote it: a fixed id, a key with an extension, and a row that names neither answer', () => {
    const asFound = edited(PLAN, [
      { from: /^const photoId = \(name: string\): string => /, to: 'const photoId = (name: string): string => name;' },
      { from: /^- Files go to the photo store under/, to: `- ${OLD_KEY}` },
      {
        from: OLD_ROW_START,
        to: (line) => line.replace(/ 400 `bad-request`[^.]*\. 409 `taken`[^.|]*\./, ''),
      },
    ]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} does not make the id of a photo by chance, so an id fixed in it is held by the first project's design when the second asks for it.`,
      'Task 4.4 does not say that a photo is stored under `designs/<design id>/<photo id>/<kind>`, the key the cleanup removes (`photoKey`).',
      "The row of the photo's upload in J.1 does not name 400/409 `bad-request`.",
      "The row of the photo's upload in J.1 does not name 400/409 `taken`.",
    ]);
  });

  it('report a Step 3 that expects another number', () => {
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line))!;
    const asFound = [...PLAN];
    asFound[said.line - 1] = said.text.replace('5 tests', '4 tests');
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([`plan.md line ${said.line}: Step 3 of Task 4.4 expects 4 tests, and the spec block of Task 4.4 holds 5.`]);
  });
});

// ---------- The spec, as a builder loads it ----------

type Sent = { design: Record<string, unknown>; content: unknown; [name: string]: unknown };
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as {
  sentDesign: () => Sent;
};
const spec = await loadSpec(SPEC, { '/tests/fixtures/input.ts': { TEST_WEBP }, '/tests/helpers/server.ts': helpers }, { 'node:crypto': await import('node:crypto') });

describe('the end-to-end spec of Task 4.4, run against the Worker in Node', () => {
  it('holds the five tests the plan states, each on `request` alone', () => {
    expect(spec).toHaveLength(5);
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

type Fault = { what: string; edit: (source: string) => string; fails: string[] };
const testsAbout = (...words: string[]): string[] => spec.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));

const FAULTS: Fault[] = [
  {
    what: 'the check of the first bytes is taken out',
    edit: (source) => source.replace("if (!shows || !shows(bytes)) throw new Refusal(415, 'wrong-type');", ''),
    fails: testsAbout('even when it says it is'),
  },
  {
    what: 'the reading of the size is taken out',
    edit: (source) => source.replace("const width = sizeOf(query.get('width'), 'width');", 'const width = 1;'),
    fails: testsAbout('a silly size'),
  },
  {
    what: 'the cap of thirty photos is taken out',
    edit: (source) => source.replace("if (Number(count?.photos ?? 0) >= MAX_PHOTOS) throw new Refusal(409, 'too-many');", ''),
    fails: testsAbout('at most 30 photos'),
  },
  {
    what: 'the private link is no longer looked up',
    edit: (source) => source.replace("if (!row) throw new Refusal(404, 'not-found');", ''),
    fails: testsAbout('a wrong private link'),
  },
];

describe('each refusal of Task 4.4 fails without the check that makes it', () => {
  for (const { what, edit, fails } of FAULTS) {
    it(`and only its own tests fail when ${what}`, async () => {
      expect(fails.length, 'the spec holds a test of this refusal').toBeGreaterThan(0);
      const instead = await mutated(ROUTES_FILE, edit);
      expect((await runSpec(worker, spec, { instead, routes: OWN_ROUTES })).failed).toEqual(fails);
    });
  }
});

// ---------- What the routes store, and what they never answer ----------

const WEBP = Buffer.from(TEST_WEBP);
/** A file that starts as a JPEG does, with its marker and its end. */
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
type Size = { bytes?: Buffer; type?: string; kind?: string; width?: number | string; height?: number | string; key?: string; headers?: Record<string, string> };

/** A design of its own in the store, made as the page makes one. */
async function designIn(request: RequestOfPlaywright): Promise<{ id: string; token: string }> {
  return (await (await request.post('/api/designs', { data: helpers.sentDesign() })).json()) as { id: string; token: string };
}

/** One upload of a photo, as the page makes it: the bytes, and what the query and the type say of them. Counted under `key`, or under a key of its own. */
const upload = (request: RequestOfPlaywright, token: string, id: string, size: Size = {}): Promise<Answer> =>
  request.put(`/api/designs/${token}/photos/${id}?kind=${size.kind ?? 'master'}&width=${size.width ?? 1}&height=${size.height ?? 1}`, {
    data: size.bytes ?? WEBP,
    headers: { 'content-type': size.type ?? 'image/webp', 'x-test-rate-key': size.key ?? randomBytes(8).toString('hex'), ...size.headers },
  });

const read = (request: RequestOfPlaywright, id: string, kind = 'master', headers: Record<string, string> = {}): Promise<Answer> =>
  request.get(`/api/photos/${id}/${kind}`, { headers });

describe('the routes of Task 4.4', () => {
  it('answer with the five security headers on every answer, a HEAD answer and each refusal included', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id: design, token } = await designIn(request);
    const other = await designIn(request);
    await upload(request, other.token, 'held');
    const saved = await upload(request, token, 'one');
    const answers: [string, Answer][] = [
      ['stored', saved],
      ['read', await read(request, 'one')],
      ['read, as HEAD', await request.head('/api/photos/one/master')],
      ['removed', await request.delete(`/api/designs/${token}/photos/one`)],
      ['another kind', await upload(request, token, 'one', { kind: 'large' })],
      ['a size out of range', await upload(request, token, 'one', { width: 8001 })],
      // An id and size that were stored stay taken for their design's life, so this one is not read at all: a fresh id shows the type is checked.
      ['a file that is no photo', await upload(request, token, 'not-a-photo', { bytes: Buffer.from('<script>alert(1)</script>') })],
      ['an id another design holds', await upload(request, token, 'held')],
      ['a wrong private link', await upload(request, 'not-a-real-link', 'one')],
      ['a photo that is not there', await read(request, 'one')],
      ['another method', await request.post('/api/photos/held/master', { data: {} })],
    ];
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({
      stored: 201,
      read: 200,
      'read, as HEAD': 200,
      removed: 200,
      'another kind': 400,
      'a size out of range': 400,
      'a file that is no photo': 415,
      'an id another design holds': 409,
      'a wrong private link': 404,
      'a photo that is not there': 404,
      'another method': 405,
    });
    // The file is public and kept for a year, its HEAD answer too; every other answer is never cached and never indexed.
    const file = answers.find(([kind]) => kind === 'read')![1];
    expect(file.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(file.headers()['content-type']).toBe('image/webp');
    expect(file.headers()['x-robots-tag']).toBe('noindex');
    for (const [kind, res] of answers.filter(([kind]) => !kind.startsWith('read'))) {
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
    }
    const head = answers.find(([kind]) => kind === 'read, as HEAD')![1];
    expect(await head.text()).toBe('');
    expect(store.files.size).toBe(1);
    expect(store.removed).toEqual([`designs/${design}/one/master`, `designs/${design}/one/thumb`]);
  });

  it('store a file under the key the cleanup removes, and remove exactly those on a delete', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    for (const kind of ['master', 'thumb']) expect((await upload(request, token, 'one', { kind })).status()).toBe(201);
    expect((await upload(request, token, 'two')).status()).toBe(201);
    const keys = [`designs/${id}/one/master`, `designs/${id}/one/thumb`, `designs/${id}/two/master`];
    expect([...store.files.keys()].sort()).toEqual(keys);
    expect(await (await storesOf(env)).db.photoKeys(id)).toEqual(keys);
    expect(store.files.get(`designs/${id}/one/thumb`)).toMatchObject({ type: 'image/webp' });
    expect((await request.delete(`/api/designs/${token}/photos/one`)).status()).toBe(200);
    expect(store.removed).toEqual([`designs/${id}/one/master`, `designs/${id}/one/thumb`]);
    expect([...store.files.keys()]).toEqual([`designs/${id}/two/master`]);
    // The rows stay, marked as removed: the id and each size stay taken for the design's life.
    expect(store.sqlite.prepare('SELECT id, kind, removed_at FROM photos WHERE design_id = ?').all(id)).toMatchObject([
      { id: 'one', kind: 'master', removed_at: expect.any(String) },
      { id: 'one', kind: 'thumb', removed_at: expect.any(String) },
      { id: 'two', kind: 'master', removed_at: null },
    ]);
    expect((store.sqlite.prepare('SELECT id, kind FROM photos WHERE removed_at IS NULL').all() as { id: string; kind: string }[]).map((one) => `${one.id}/${one.kind}`)).toEqual(['two/master']);
    // A photo that is not there is no error.
    expect((await request.delete(`/api/designs/${token}/photos/one`)).status()).toBe(200);
  });

  it('refuse an id another design holds, and leave that design\'s photo as it was', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const first = await designIn(request);
    const second = await designIn(request);
    const ofTheFirst = Buffer.concat([WEBP, Buffer.from('first')]);
    expect((await upload(request, first.token, 'shared', { bytes: ofTheFirst })).status()).toBe(201);
    const refused = await upload(request, second.token, 'shared');
    expect(refused.status()).toBe(409);
    expect(await refused.json()).toEqual({ ok: false, error: 'taken' });
    expect(Buffer.from(await (await read(request, 'shared')).body())).toEqual(ofTheFirst);
    // Nor can the other design's link remove it: the link of the design that holds a photo is the only one that can.
    expect((await request.delete(`/api/designs/${second.token}/photos/shared`)).status()).toBe(200);
    expect((await request.delete('/api/designs/not-a-real-link/photos/shared')).status()).toBe(404);
    expect([...store.files.keys()]).toEqual([`designs/${first.id}/shared/master`]);
    expect((await read(request, 'shared')).status()).toBe(200);
  });

  it('count a photo once, with its two sizes, towards the thirty', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    for (let at = 0; at < 30; at++) expect((await upload(request, token, `p${at}`)).status(), `p${at}`).toBe(201);
    expect((await upload(request, token, 'p0', { kind: 'thumb' })).status()).toBe(201);
    const thirtyFirst = await upload(request, token, 'p30');
    expect(thirtyFirst.status()).toBe(409);
    expect(await thirtyFirst.json()).toEqual({ ok: false, error: 'too-many' });
    await request.delete(`/api/designs/${token}/photos/p3`);
    expect((await upload(request, token, 'p30')).status()).toBe(201);
  });

  it('read the first bytes, and refuse a file that only says it is a photo', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    expect((await upload(request, token, 'says-jpeg', { type: 'image/jpeg' })).status()).toBe(415);
    expect((await upload(request, token, 'says-webp', { bytes: JPEG })).status()).toBe(415);
    expect((await upload(request, token, 'cut', { bytes: WEBP.subarray(0, 11) })).status()).toBe(415);
    expect((await upload(request, token, 'jpeg', { bytes: JPEG, type: 'image/jpeg' })).status()).toBe(201);
    expect((await upload(request, token, 'with-a-charset', { type: 'image/webp; charset=binary' })).status()).toBe(201);
    const jpeg = await read(request, 'jpeg');
    expect(jpeg.headers()['content-type']).toBe('image/jpeg');
    expect(Buffer.from(await jpeg.body())).toEqual(JPEG);
  });

  it('refuse a body that is missing, and one over 4 MB that does not say so', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    // Exactly 4 MB is kept: the photo, then nothing.
    const full = Buffer.concat([WEBP, Buffer.alloc(4 * 1024 * 1024 - WEBP.length)]);
    expect((await upload(request, token, 'full', { bytes: full })).status()).toBe(201);
    expect(store.files.get(`designs/${id}/full/master`)!.bytes.byteLength).toBe(4 * 1024 * 1024);
    // One byte more, with no declared size: counted as it is read, and refused.
    const too = Buffer.concat([full, Buffer.from('x')]);
    const sent = await worker.fetch!(
      new Request(`http://builder.test/api/designs/${token}/photos/too?kind=master&width=1&height=1`, {
        method: 'PUT',
        body: new Blob([too]).stream(),
        duplex: 'half',
        headers: { 'content-type': 'image/webp' },
      } as RequestInit) as Parameters<NonNullable<typeof worker.fetch>>[0],
      env,
      { waitUntil() {} } as never,
    );
    expect(sent.status).toBe(413);
    expect(await sent.json()).toEqual({ ok: false, error: 'too-large' });
    // A body of nothing is not a photo.
    expect((await upload(request, token, 'nothing', { bytes: Buffer.alloc(0) })).status()).toBe(400);
    expect([...store.files.keys()]).toEqual([`designs/${id}/full/master`]);
  });

  it('refuse a kind, an id or a size that is not one of theirs, and answer 404 where nothing is named', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    for (const size of [{ kind: 'Master' }, { kind: '' }, { width: 'abc' }, { width: 0 }, { width: 1.5 }, { height: '' }, { height: 8001 }]) {
      const res = await upload(request, token, 'one', size);
      expect(res.status(), JSON.stringify(size)).toBe(400);
      expect(await res.json(), JSON.stringify(size)).toMatchObject({ ok: false, error: 'bad-request' });
    }
    expect((await upload(request, token, 'edge', { width: 8000, height: 1 })).status()).toBe(201);
    // An id with a slash or a dot is no id: the router refuses it, or the path itself resolves it to nothing.
    for (const id of ['a/b', '..', 'a b', 'x'.repeat(65), '']) {
      const res = await request.put(`/api/designs/${token}/photos/${encodeURIComponent(id)}?kind=master&width=1&height=1`, { data: WEBP, headers: { 'content-type': 'image/webp' } });
      expect([400, 404], JSON.stringify(id)).toContain(res.status());
    }
    expect((await read(request, 'a%2Fb')).status()).toBe(404);
    expect((await read(request, 'edge', 'large')).status()).toBe(404);
    expect((await read(request, 'not-there')).status()).toBe(404);
    expect([...store.files.keys()]).toEqual([`designs/${(store.sqlite.prepare('SELECT id FROM designs').get() as { id: string }).id}/edge/master`]);
  });

  it('answer 404 for a row whose file is not in the store, and never a broken photo', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    store.sqlite.prepare('INSERT INTO photos (id, design_id, kind, mime, width, height, bytes, created_at) VALUES (?, ?, ?, ?, 1, 1, 1, ?)').run('a-ghost', id, 'master', 'image/webp', '2026-11-27T00:00:00.000Z');
    expect((await read(request, 'a-ghost')).status()).toBe(404);
    // The design's own link can still remove what is left of it.
    expect((await request.delete(`/api/designs/${token}/photos/a-ghost`)).status()).toBe(200);
    expect((store.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE removed_at IS NULL').get() as { n: number }).n).toBe(0);
  });

  it('could not pass as the plan first wrote it: one id for every run, on two projects and one database', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const first = await designIn(request);
    const second = await designIn(request);
    // The plan's first test asks 201 for the id "hero" on every run. The second project's run asks for the same id.
    expect((await upload(request, first.token, 'hero')).status()).toBe(201);
    const again = await upload(request, second.token, 'hero');
    expect(again.status()).toBe(409);
    expect(await again.json()).toEqual({ ok: false, error: 'taken' });
  });
});

// ---------- After the security review of #210 ----------

/** A request whose body arrives as a stream, so that no size is declared, straight to the Worker. */
const streamed = (env: Env, path: string, body: ReadableStream<Uint8Array>, headers: Record<string, string>): Promise<Response> =>
  worker.fetch!(new Request(`${ORIGIN}${path}`, { method: 'PUT', body, duplex: 'half', headers } as RequestInit) as Parameters<NonNullable<typeof worker.fetch>>[0], env, {
    waitUntil() {},
  } as never);

/** A body that gives some bytes and then fails, as a line that goes down does. */
const failing = (): ReadableStream<Uint8Array> => {
  let pulls = 0;
  return new ReadableStream<Uint8Array>({
    pull: (controller) => {
      if (pulls++ === 0) controller.enqueue(WEBP);
      else setTimeout(() => controller.error(new Error('the line went down')), 5);
    },
  });
};

describe('after the security review of #210', () => {
  /** A database where the two first inserts of a photo wait for each other, so both uploads pass every check before either row is written. */
  const racing = (env: Env, store: ReturnType<typeof localEnv>['store']): RequestOfPlaywright => {
    let arrived = 0;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    type Statement = { bind: (...params: unknown[]) => { run: () => Promise<unknown> } };
    const DB = {
      prepare: (sql: string) => {
        const statement = (store.DB as { prepare: (sql: string) => Statement }).prepare(sql);
        if (!sql.startsWith('INSERT INTO photos')) return statement;
        return {
          bind: (...params: unknown[]) => {
            arrived++;
            if (arrived === 2) release();
            return { run: () => gate.then(() => statement.bind(...params).run()) };
          },
        };
      },
    };
    return api(worker.fetch!, { ...env, DB } as Env);
  };

  it('counts a wrong private link too: five deletes through a link that is nobody\'s answer 404 and the sixth 429; sixty uploads and a sixty-first likewise', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const key = { 'x-test-rate-key': 'wrong-links' };
    const codes: number[] = [];
    // Five deletes through a link that is nobody's. The delete is counted at five a minute (issue #213).
    for (let at = 0; at < 5; at++) codes.push((await request.delete(`/api/designs/not-a-real-link/photos/p${at}`, { headers: key })).status());
    // Five are taken, each answered 404 as a missing route is; the sixth is over the limit.
    expect(codes).toEqual([404, 404, 404, 404, 404]);
    const sixth = await request.delete('/api/designs/not-a-real-link/photos/p9', { headers: key });
    expect(sixth.status()).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
    // An upload is counted under a name of its own, sixty a minute: sixty are taken, and the sixty-first is over.
    const uploads: number[] = [];
    for (let at = 0; at < 60; at++) uploads.push((await request.put(`/api/designs/not-a-real-link/photos/u${at}?kind=master&width=1&height=1`, { data: WEBP, headers: { 'content-type': 'image/webp', ...key } })).status());
    expect(uploads).toEqual(Array.from({ length: 60 }, () => 404));
    const sixtyFirst = await request.put('/api/designs/not-a-real-link/photos/u9?kind=master&width=1&height=1', { data: WEBP, headers: { 'content-type': 'image/webp', ...key } });
    expect(sixtyFirst.status()).toBe(429);
    expect(await sixtyFirst.json()).toEqual({ ok: false, error: 'too-many' });
  });

  it('refuses what is over the limit of its own name, on the binding, and before the body is read', async () => {
    // The binding of the upload counts five here, as the stand-in of the others does: that the number is sixty is proven in
    // tests/unit/server-bounds.test.ts, on the binding and on the database. What is proven here is the order.
    const { env, store } = localEnv({ UPLOAD_LIMITER: localLimiter() });
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const key = 'photo-changes';
    for (let at = 0; at < 5; at++) expect((await upload(request, token, `p${at}`, { key })).status()).toBe(201);
    // An upload and a delete are counted under names of their own (issue #213): two deletes took two of the delete's minute.
    for (let at = 0; at < 2; at++) expect((await request.delete(`/api/designs/${token}/photos/p${at}`, { headers: { 'x-test-rate-key': key } })).status()).toBe(200);
    // The sixth upload under the key: one with no declared size and more bytes than the limit. The limit answers before a byte is read.
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => void controller.enqueue(new Uint8Array(64 * 1024)),
    });
    const sixth = await streamed(env, `/api/designs/${token}/photos/p5?kind=master&width=1&height=1`, endless, { 'content-type': 'image/webp', 'x-test-rate-key': key });
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
    // The delete's count is its own, five a minute: three more are taken, to five, and the sixth is refused.
    for (const id of ['p2', 'p3', 'p0']) expect((await request.delete(`/api/designs/${token}/photos/${id}`, { headers: { 'x-test-rate-key': key } })).status()).toBe(200);
    expect((await request.delete(`/api/designs/${token}/photos/p3`, { headers: { 'x-test-rate-key': key } })).status()).toBe(429);
    // Five uploads were stored, and four of the photos removed: one file is left.
    expect(store.files.size).toBe(1);
  });

  it('and on the database when the binding is missing, sixty a minute, and never by an address', async () => {
    const { env, store } = localEnv({ SUBMIT_LIMITER: undefined });
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    // Counted under the address, since no test key is sent. Thirty photos in two sizes: sixty uploads.
    const address = { 'cf-connecting-ip': '203.0.113.9', 'x-test-rate-key': '' };
    const codes: number[] = [];
    for (let at = 0; at < 60; at++) codes.push((await upload(request, token, `p${Math.floor(at / 2)}`, { kind: at % 2 ? 'thumb' : 'master', headers: address })).status());
    expect(codes).toEqual(Array.from({ length: 60 }, () => 201));
    const sixtyFirst = await upload(request, token, 'p60', { headers: address });
    expect(sixtyFirst.status()).toBe(429);
    // Two rows: the design was made under its own key (no address was sent for it), and the sixty-one uploads under the address's.
    const rows = store.sqlite.prepare('SELECT * FROM rate_counts').all() as Record<string, unknown>[];
    expect(rows.map((row) => row.hits).sort((a, b) => Number(a) - Number(b))).toEqual([1, 61]);
    for (const row of rows) expect(row.signature).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain('203.0.113.9');
  });

  it('leave no file that no row names when the row cannot be written, and no row that names no file when the store cannot take it', async () => {
    const made = localEnv();
    const request = api(worker.fetch!, made.env);
    const { token } = await designIn(request);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // The row cannot be written: the file is not stored either.
      type Statement = { bind: (...params: unknown[]) => { run: () => Promise<unknown> } };
      /** The store's database, where every statement that starts with `sql` fails when it runs. */
      const failingAt =
        (sql: string): unknown =>
        ({
          prepare: (statement: string) => {
            const prepared = (made.store.DB as { prepare: (text: string) => Statement }).prepare(statement);
            return statement.startsWith(sql) ? { bind: () => ({ run: async () => Promise.reject(new Error('the database is away')) }) } : prepared;
          },
        });
      const refused = await api(worker.fetch!, { ...made.env, DB: failingAt('INSERT INTO photos') } as Env).put(`/api/designs/${token}/photos/one?kind=master&width=1&height=1`, {
        data: WEBP,
        headers: { 'content-type': 'image/webp' },
      });
      expect(refused.status()).toBe(500);
      expect(made.store.files.size).toBe(0);
      expect(made.store.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get()!.n).toBe(0);
      // The store cannot take the file: the row written first is taken back.
      const noFile = { ...made.env, PHOTOS: { ...(made.store.PHOTOS as Record<string, unknown>), put: async () => { throw new Error('the store is away'); } } } as unknown as Env;
      const res = await upload(api(worker.fetch!, noFile), token, 'two');
      expect(res.status()).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      expect(made.store.files.size).toBe(0);
      expect(made.store.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get()!.n).toBe(0);
      // Each failure is logged with the route's name, and never with the path, which holds the private link.
      const said = log.mock.calls.flat().map(String).join(' ');
      expect(log.mock.calls).toHaveLength(2);
      expect(said).toContain('PUT /api/designs/:token/photos/:photoId');
      expect(said).not.toContain(token);
    } finally {
      log.mockRestore();
    }
  });

  it('let one design alone hold an id that two designs upload at the same time, and leave one file', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const first = await designIn(request);
    const second = await designIn(request);
    // Both uploads write their row only once both have asked who holds the id, as two requests that cross do.
    const race = racing(env, store);
    const ofTheFirst = Buffer.concat([WEBP, Buffer.from('first')]);
    const ofTheSecond = Buffer.concat([WEBP, Buffer.from('second')]);
    const [a, b] = await Promise.all([upload(race, first.token, 'shared', { bytes: ofTheFirst }), upload(race, second.token, 'shared', { bytes: ofTheSecond })]);
    // Which of the two writes its row first is not promised, as two requests that cross are timed by the machine: that one
    // is stored, and the other is refused.
    const [stored, refused] = a.status() === 201 ? [a, b] : [b, a];
    const winner = a.status() === 201 ? first : second;
    expect([stored.status(), refused.status()]).toEqual([201, 409]);
    expect(await refused.json()).toEqual({ ok: false, error: 'taken' });
    // The row is the winner's, with the winner's size, and it is the only file.
    expect(store.sqlite.prepare('SELECT design_id, bytes FROM photos').all()).toEqual([{ design_id: winner.id, bytes: (winner === first ? ofTheFirst : ofTheSecond).length }]);
    expect([...store.files.keys()]).toEqual([`designs/${winner.id}/shared/master`]);
  });

  it('and one design alone hold an id uploaded as a master by one design and as a thumb by another at the same time', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const first = await designIn(request);
    const second = await designIn(request);
    // The index of the table keeps a master to one design only; the statement that writes a row keeps both sizes to it.
    const race = racing(env, store);
    const [a, b] = await Promise.all([
      upload(race, first.token, 'shared'),
      upload(race, second.token, 'shared', { kind: 'thumb' }),
    ]);
    // Which of the two writes its row first is not promised, as two requests that cross are timed by the machine: that one
    // is stored, and the other is refused.
    const aWins = a.status() === 201;
    const [stored, refused] = aWins ? [a, b] : [b, a];
    const winner = aWins ? first : second;
    expect([stored.status(), refused.status()]).toEqual([201, 409]);
    expect(await refused.json()).toEqual({ ok: false, error: 'taken' });
    expect(store.sqlite.prepare('SELECT design_id, kind FROM photos').all()).toEqual([{ design_id: winner.id, kind: aWins ? 'master' : 'thumb' }]);
    expect([...store.files.keys()]).toEqual([`designs/${winner.id}/shared/${aWins ? 'master' : 'thumb'}`]);
    // The other size of the id is the winner's to add, and nobody else's.
    expect((await upload(request, (aWins ? second : first).token, 'shared', { kind: aWins ? 'thumb' : 'master' })).status()).toBe(409);
    expect((await upload(request, winner.token, 'shared', { kind: aWins ? 'thumb' : 'master' })).status()).toBe(201);
  });

  it('are removed by the cleanup under the design, a file that no row names included, and nothing of another design', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const mine = await designIn(request);
    const other = await designIn(request);
    await upload(request, mine.token, 'kept');
    await upload(request, other.token, 'theirs');
    await env.PHOTOS.put(`designs/${mine.id}/ghost/master`, WEBP, { httpMetadata: { contentType: 'image/webp' } });
    await env.PHOTOS.put(`designs/${other.id}/ghost/master`, WEBP, { httpMetadata: { contentType: 'image/webp' } });
    const stores = await storesOf(env);
    // The cleanup claims a draft only if it is still a draft older than the cutoff, so this one is made old first.
    store.sqlite.prepare('UPDATE designs SET updated_at = ? WHERE id = ?').run('2026-10-01T00:00:00.000Z', mine.id);
    const removed = await runCleanup({ ...stores.db, expiredDrafts: async () => [{ id: mine.id }], deleteExpiredLinks: async () => 0 }, stores.storage, Date.now());
    expect(removed).toMatchObject({ designs: 1, objects: 2 });
    expect([...store.files.keys()].sort()).toEqual([`designs/${other.id}/ghost/master`, `designs/${other.id}/theirs/master`].sort());
  });

  it('answer 400 to a stream that fails while its body is read, and log nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await streamed(env, `/api/designs/${token}/photos/one?kind=master&width=1&height=1`, failing(), { 'content-type': 'image/webp' });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'bad-request' });
      expect(log.mock.calls).toEqual([]);
      expect(store.files.size).toBe(0);
    } finally {
      log.mockRestore();
    }
  });
});
