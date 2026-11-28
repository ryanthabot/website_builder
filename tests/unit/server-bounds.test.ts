import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_WEBP } from '../fixtures/input';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { DAYS_KEPT } from '../../src/server/cleanup';
import { SECURITY_HEADERS } from '../../src/server/security';
import { DAILY_PHOTO_BYTES, MAX_DESIGN_BYTES, MAX_PHOTOS, MAX_UPLOADS, MAX_VERSIONS, THUMB_LIMIT, UPLOAD_LIMIT } from '../../src/server/routes/config';
import { api, closeTheNetwork, loadModule, localEnv, mutated, type Answer, type RequestOfPlaywright } from './server-local';
import { edited, prose, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #213. The bounds that keep one address from spending the owner's storage, each proven on the real Worker in
 * Node, with the stores in memory and `fetch` replaced by a guard that throws (`tests/unit/server-photos.test.ts` says
 * how). A design's size, a thumb's size, the photo store's day, a save that races a send, a design that is sent again,
 * a photo's address, and how many uploads one address and one design may make. How soon a draft goes is proven in
 * `tests/unit/cleanup.test.ts`, through the cleanup's own stores.
 *
 * The files Task 4.2 to 4.4 give are held to the plan elsewhere. This file is not: it reads the plan for the numbers
 * the code keeps, and proves each reading on a copy of the plan.
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const KB = 1024;
const MB = 1024 * 1024;

type Sent = { design: Record<string, unknown>; content: Record<string, unknown>; [name: string]: unknown };
/** The helpers of the end-to-end specs, loaded as a builder loads them. */
const helpers = (await loadModule(file('tests/helpers/server.ts'), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as {
  sentDesign: () => Sent;
};
/** Cloudflare's published dummy token: in development, with the published test secret, it passes without a call. */
const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
/** The contact details of a send. The addresses are examples: `example.com` is reserved for them. */
const CONTACT = { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside' };
const CONTACT_AGAIN = { ...CONTACT, name: 'Jo Smith again', email: 'jo.again@example.com' };

const WEBP = Buffer.from(TEST_WEBP);
/** A photo file of `bytes` bytes: the test WebP, then nothing. */
const sized = (bytes: number): Buffer => Buffer.concat([WEBP, Buffer.alloc(bytes - WEBP.length)]);
/** A key of its own for a request, so that no test is refused by the minute of another. */
const key = (): Record<string, string> => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });
/** The design and wording of a new design, with another tagline: what a later save says. */
const wording = (tagline: string): Sent => {
  const body = helpers.sentDesign();
  body.content.site = { ...(body.content.site as Record<string, unknown>), tagline };
  return body;
};

type Store = ReturnType<typeof localEnv>['store'];

/** A design of its own in the store, made as the page makes one. */
async function designIn(request: RequestOfPlaywright): Promise<{ id: string; token: string }> {
  const res = await request.post('/api/designs', { data: helpers.sentDesign(), headers: key() });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: string; token: string };
}

/** A save, as the page makes one: the design and the wording, under a key of its own. */
const save = (request: RequestOfPlaywright, token: string, body: Sent = helpers.sentDesign()): Promise<Answer> =>
  request.put(`/api/designs/${token}`, { data: { design: body.design, content: body.content }, headers: key() });

/** A send, as the page makes one: the contact details, the tick and the token of the bot check. */
const send = (request: RequestOfPlaywright, token: string, contact: Record<string, string> = CONTACT): Promise<Answer> =>
  request.post(`/api/designs/${token}/submit`, { data: { contact, agreed: true, turnstileToken: DUMMY }, headers: key() });

type Size = { bytes?: Buffer; type?: string; kind?: string; key?: string };
/** One upload of a photo, as the page makes it. Counted under `key`, or under a key of its own. */
const upload = (request: RequestOfPlaywright, token: string, id: string, size: Size = {}): Promise<Answer> =>
  request.put(`/api/designs/${token}/photos/${id}?kind=${size.kind ?? 'master'}&width=1&height=1`, {
    data: size.bytes ?? WEBP,
    headers: { 'content-type': size.type ?? 'image/webp', 'x-test-rate-key': size.key ?? randomBytes(8).toString('hex') },
  });

/** What the database holds of a statement and of one with its parameters bound. */
type Bound = { bind: (...params: unknown[]) => Bound; run: () => Promise<unknown>; first: () => Promise<unknown>; all: () => Promise<unknown> };

/** The bytes of one version of a design, as the server counts a version. */
const versionBytes = (store: Store, id: string, number: number): number =>
  (
    store.sqlite
      .prepare("SELECT length(CAST(design_json AS BLOB)) + length(CAST(content_json AS BLOB)) + length(CAST(COALESCE(note, '') AS BLOB)) AS bytes FROM versions WHERE design_id = ? AND number = ?")
      .get(id, number) as { bytes: number }
  ).bytes;
/** The bytes of all the versions of a design. */
const storedBytes = (store: Store, id: string): number =>
  (
    store.sqlite
      .prepare("SELECT COALESCE(SUM(length(CAST(design_json AS BLOB)) + length(CAST(content_json AS BLOB)) + length(CAST(COALESCE(note, '') AS BLOB))), 0) AS bytes FROM versions WHERE design_id = ?")
      .get(id) as { bytes: number }
  ).bytes;
/** How many versions a design holds. */
const versionsOf = (store: Store, id: string): number => (store.sqlite.prepare('SELECT COUNT(*) AS n FROM versions WHERE design_id = ?').get(id) as { n: number }).n;
/** The tagline a version holds, as the page sent it. */
const taglineOf = (store: Store, id: string, number: number): unknown =>
  (JSON.parse((store.sqlite.prepare('SELECT content_json FROM versions WHERE design_id = ? AND number = ?').get(id, number) as { content_json: string }).content_json) as { site: { tagline: unknown } })
    .site.tagline;
/** A row of the design, read from the database itself. */
const designRow = (store: Store, id: string): Record<string, unknown> => store.sqlite.prepare('SELECT * FROM designs WHERE id = ?').get(id) as Record<string, unknown>;
/** How many rows a statement gives. */
const count = (store: Store, sql: string): number => (store.sqlite.prepare(sql).get() as { n: number }).n;

/** The day in UTC as the server names it. */
const DAY = (): string => new Date().toISOString().slice(0, 10);
/** What a day has taken of the photo store, or null when the day has no row. */
const dayBytes = (store: Store): number | null => (store.sqlite.prepare('SELECT bytes FROM photo_days WHERE day = ?').get(DAY()) as { bytes: number } | undefined)?.bytes ?? null;

/**
 * The bindings of `env` with a database whose `batch` runs `first` before it writes: a save that has read a design
 * as a draft, and writes after a send was stored. `first` goes through the untouched database.
 */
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

/**
 * The bindings of `env` with a database where the first statement that starts with `sql` runs `first` before it runs:
 * what found room a moment before another request took it. `first` goes through the untouched database.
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

/** A limiter that counts like a binding of `limit` a minute for a key. */
const limiterOf = (limit: number): { limit(input: { key: string }): Promise<{ success: boolean }> } => {
  const counted = new Map<string, number>();
  return {
    limit: async ({ key }) => {
      const hits = (counted.get(key) ?? 0) + 1;
      counted.set(key, hits);
      return { success: hits <= limit };
    },
  };
};

describe('a design\'s stored size is capped', () => {
  it('keeps at most 20 versions of one design: the save that would make the 21st answers 429 too-many and stores nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    expect((await send(request, token)).status()).toBe(200);
    for (let version = 2; version <= MAX_VERSIONS; version++) {
      const res = await save(request, token);
      expect(res.status(), `version ${version}`).toBe(200);
      expect(await res.json()).toEqual({ ok: true, version });
    }
    const over = await save(request, token, wording('The one over the cap'));
    expect(over.status()).toBe(429);
    expect(await over.json()).toEqual({ ok: false, error: 'too-many' });
    // Nothing is stored: the same versions, and the last one as it was.
    expect(versionsOf(store, id)).toBe(MAX_VERSIONS);
    expect(designRow(store, id).current_version).toBe(MAX_VERSIONS);
    expect(taglineOf(store, id, MAX_VERSIONS)).not.toBe('The one over the cap');
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { versions: unknown[]; design: { currentVersion: number } };
    expect(state.versions).toHaveLength(MAX_VERSIONS);
    expect(state.design.currentVersion).toBe(MAX_VERSIONS);
  });

  it('keeps at most 2 MB in all across the versions: a save that would cross it answers 429 too-many, and one that lands on the line is stored', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const tight = await designIn(request);
    const other = await designIn(request);
    expect((await send(request, tight.token)).status()).toBe(200);
    expect((await send(request, other.token)).status()).toBe(200);
    // What one save adds, read from a design that took it.
    expect((await save(request, other.token)).status()).toBe(200);
    const added = storedBytes(store, other.id) - versionBytes(store, other.id, 1);
    expect(added).toBeGreaterThan(0);
    // The other design then holds one byte less than 2 MB short of room for a save.
    const pad = MAX_DESIGN_BYTES - (added - 1) - versionBytes(store, tight.id, 1);
    store.sqlite.prepare("INSERT INTO versions (design_id, number, design_json, content_json, author_role, note, created_at) VALUES (?, 2, ?, '', 'admin', NULL, '2026-11-27T00:00:00.000Z')").run(tight.id, 'x'.repeat(pad));
    store.sqlite.prepare('UPDATE designs SET current_version = 2 WHERE id = ?').run(tight.id);
    expect(storedBytes(store, tight.id)).toBe(MAX_DESIGN_BYTES - added + 1);
    const over = await save(request, tight.token);
    expect(over.status()).toBe(429);
    expect(await over.json()).toEqual({ ok: false, error: 'too-many' });
    expect(versionsOf(store, tight.id)).toBe(2);
    expect(designRow(store, tight.id).current_version).toBe(2);
    // One byte more of room: the versions then come to 2 MB exactly, which is allowed.
    store.sqlite.prepare('UPDATE versions SET design_json = substr(design_json, 2) WHERE design_id = ? AND number = 2').run(tight.id);
    const last = await save(request, tight.token, wording('The last one that fits'));
    expect(last.status()).toBe(200);
    expect(await last.json()).toEqual({ ok: true, version: 3 });
    expect(storedBytes(store, tight.id)).toBe(MAX_DESIGN_BYTES);
    expect(taglineOf(store, tight.id, 3)).toBe('The last one that fits');
  });

  it('never lets a cap refuse the save of a draft, which changes version 1 in place', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    // A draft holding more than the cap: its save still lands, and brings it under the cap.
    store.sqlite.prepare('UPDATE versions SET design_json = ? WHERE design_id = ? AND number = 1').run('x'.repeat(MAX_DESIGN_BYTES + MB), id);
    const res = await save(request, token, wording('A draft may be any size'));
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: 1 });
    expect(versionsOf(store, id)).toBe(1);
    expect(storedBytes(store, id)).toBeLessThan(MAX_DESIGN_BYTES);
    expect(taglineOf(store, id, 1)).toBe('A draft may be any size');
    expect(designRow(store, id).status).toBe('draft');
  });
});

describe('a thumb is small', () => {
  it('takes a thumb of 300 KB, refuses one byte more with 413 too-large, and leaves a master its 4 MB', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    const full = await upload(request, token, 'thumb', { kind: 'thumb', bytes: sized(THUMB_LIMIT) });
    expect(full.status()).toBe(201);
    expect(await full.json()).toMatchObject({ ok: true, kind: 'thumb', bytes: THUMB_LIMIT });
    const over = await upload(request, token, 'over', { kind: 'thumb', bytes: sized(THUMB_LIMIT + 1) });
    expect(over.status()).toBe(413);
    expect(await over.json()).toEqual({ ok: false, error: 'too-large' });
    expect([...store.files.keys()]).toEqual([`designs/${id}/thumb/thumb`]);
    expect((await upload(request, token, 'master', { bytes: sized(4 * MB) })).status()).toBe(201);
  });
});

describe('the photo store has a daily budget', () => {
  it('takes 1 GB a day over the whole service: an upload past it answers 429 too-many and stores nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    // The day has a hundred bytes left.
    store.sqlite.prepare('INSERT INTO photo_days (day, bytes) VALUES (?, ?)').run(DAY(), DAILY_PHOTO_BYTES - 100);
    const last = await upload(request, token, 'last', { bytes: sized(100) });
    expect(last.status()).toBe(201);
    expect(dayBytes(store)).toBe(DAILY_PHOTO_BYTES);
    const over = await upload(request, token, 'over');
    expect(over.status()).toBe(429);
    expect(await over.json()).toEqual({ ok: false, error: 'too-many' });
    // Nothing is stored, and the day is counted as it was.
    expect(dayBytes(store)).toBe(DAILY_PHOTO_BYTES);
    expect(store.files.size).toBe(1);
    expect(count(store, 'SELECT COUNT(*) AS n FROM photos')).toBe(1);
  });

  it('counts a day only as an upload is stored: a refused upload and one the store could not take leave the day as it was', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    expect((await upload(request, token, 'not-a-photo', { bytes: Buffer.from('<script>alert(1)</script>') })).status()).toBe(415);
    expect((await upload(request, token, 'too-big', { kind: 'thumb', bytes: sized(THUMB_LIMIT + 1) })).status()).toBe(413);
    const away = { ...env, PHOTOS: { ...(store.PHOTOS as Record<string, unknown>), put: async () => { throw new Error('the store is away'); } } } as unknown as Env;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect((await upload(api(worker.fetch!, away), token, 'lost')).status()).toBe(500);
      expect(dayBytes(store)).toBeNull();
    } finally {
      log.mockRestore();
    }
    expect((await upload(request, token, 'kept')).status()).toBe(201);
    expect(dayBytes(store)).toBe(WEBP.length);
  });

  it('takes back an upload that is stored and then finds the day full, as two uploads that cross both found room', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    store.sqlite.prepare('INSERT INTO photo_days (day, bytes) VALUES (?, ?)').run(DAY(), DAILY_PHOTO_BYTES - 200);
    // The day is read before the body is read, and finds room. Then another upload of the day is stored before this one is counted.
    const crossed = interrupted(env, store, 'SELECT bytes FROM photo_days', async () => {
      expect((await upload(request, token, 'the-other', { bytes: sized(150) })).status()).toBe(201);
    });
    const res = await upload(api(worker.fetch!, crossed), token, 'this-one', { bytes: sized(100) });
    expect(res.status()).toBe(429);
    expect(await res.json()).toEqual({ ok: false, error: 'too-many' });
    // Only the other upload is left: its file, its row and its bytes.
    expect([...store.files.keys()]).toEqual([`designs/${id}/the-other/master`]);
    expect(store.sqlite.prepare('SELECT id FROM photos').all()).toEqual([{ id: 'the-other' }]);
    expect(dayBytes(store)).toBe(DAILY_PHOTO_BYTES - 50);
  });
});

describe('drafts go sooner', () => {
  it('keep a draft that was never sent for 7 days, in the number the cleanup is given', () => {
    // The cleanup itself, on its own stores, is proven in tests/unit/cleanup.test.ts.
    expect(DAYS_KEPT).toBe(7);
  });
});

describe('a save cannot race a send', () => {
  /** A save made through a database that stores a send before it writes. */
  const saveAcrossASend = (env: Env, store: Store, token: string): Promise<Answer> =>
    save(api(worker.fetch!, beforeTheWrite(env, store, async () => void (expect((await send(api(worker.fetch!, env), token)).status()).toBe(200)))), token, wording('Saved as the send landed'));

  it('refuses a save that began before a send and finds the design sent: 409 not-draft, and version 1 of the sent design is as the send checked it', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    const before = taglineOf(store, id, 1);
    const res = await saveAcrossASend(env, store, token);
    expect(res.status()).toBe(409);
    expect(await res.json()).toEqual({ ok: false, error: 'not-draft' });
    // Nothing of the save is stored: not the wording, not a version, not a message.
    expect(designRow(store, id).status).toBe('new');
    expect(designRow(store, id).current_version).toBe(1);
    expect(taglineOf(store, id, 1)).toBe(before);
    expect(versionsOf(store, id)).toBe(1);
    expect(count(store, 'SELECT COUNT(*) AS n FROM messages')).toBe(0);
  });

  it('lands the same save when no send comes between the read and the write', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    const res = await save(request, token, wording('Saved as a draft'));
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: 1 });
    expect(versionsOf(store, id)).toBe(1);
    expect(taglineOf(store, id, 1)).toBe('Saved as a draft');
    expect(designRow(store, id).status).toBe('draft');
  });
});

describe('sending again', () => {
  /** Sends a design, saves it (version 2), moves it on, and sends it again a minute later through `second`. */
  async function sendAgain(env: Env, store: Store, request: RequestOfPlaywright, second: (request: RequestOfPlaywright, token: string) => Promise<Answer>): Promise<void> {
    const { id, token } = await designIn(request);
    expect((await send(request, token)).status()).toBe(200);
    const first = String(designRow(store, id).submitted_at);
    expect((await save(request, token, wording('Changed since it was sent'))).status()).toBe(200);
    store.sqlite.prepare("UPDATE designs SET status = 'in_review' WHERE id = ?").run(id);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.parse(first) + 60_000);
      expect((await second(request, token)).status()).toBe(200);
    } finally {
      vi.useRealTimers();
    }
    // Sent again: `new`, a later time, and the contact details of this send. The versions stay as they were.
    const after = designRow(store, id);
    expect(after.status).toBe('new');
    expect(Date.parse(String(after.submitted_at))).toBeGreaterThan(Date.parse(first));
    expect(JSON.parse(String(after.contact_json))).toEqual({ ...CONTACT_AGAIN, marketingOptIn: false, agreedAt: after.submitted_at });
    expect(after.current_version).toBe(2);
    expect(versionsOf(store, id)).toBe(2);
    expect(taglineOf(store, id, 1)).not.toBe('Changed since it was sent');
    expect(taglineOf(store, id, 2)).toBe('Changed since it was sent');
  }

  it('sets new and the time, stores the contact details of the new send, and keeps the versions', async () => {
    const { env, store } = localEnv();
    await sendAgain(env, store, api(worker.fetch!, env), (request, token) => send(request, token, CONTACT_AGAIN));
  });

  it('and the same reading reports a second send that keeps the contact details of the first', async () => {
    const { env, store } = localEnv();
    const instead = await mutated('src/server/routes/designs.ts', (source) => source.replace('updated_at = ?, contact_json = ? WHERE id = ?', 'updated_at = ?, contact_json = contact_json WHERE id = ?'));
    type ToWorker = NonNullable<ExportedHandler<Env>['fetch']>;
    /** The Worker, with the second send answered by the copy of the route. */
    const through: ToWorker = async (request, env, ctx) => {
      const { pathname } = new URL(request.url);
      if (request.method === 'POST' && /^\/api\/designs\/[^/]+\/submit$/.test(pathname)) {
        const handler = instead.submitDesign as (request: Request, env: Env, ctx: undefined, params: Record<string, string>) => Promise<Response>;
        return handler(request, env, undefined, { token: decodeURIComponent(pathname.split('/')[3]!) });
      }
      return worker.fetch!(request, env, ctx);
    };
    await expect(sendAgain(env, store, api(through, env), (request, token) => send(request, token, CONTACT_AGAIN))).rejects.toThrow();
  });
});

describe('a photo\'s address is honest', () => {
  it('never replaces a photo under its id: 409 taken. The other size of the id is still taken, and the file is read as immutable', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    const first = Buffer.concat([WEBP, Buffer.from('first')]);
    expect((await upload(request, token, 'one', { bytes: first })).status()).toBe(201);
    const again = await upload(request, token, 'one', { bytes: Buffer.concat([WEBP, Buffer.from('second')]) });
    expect(again.status()).toBe(409);
    expect(await again.json()).toEqual({ ok: false, error: 'taken' });
    expect(Buffer.from(store.files.get(`designs/${id}/one/master`)!.bytes)).toEqual(first);
    // The other size of the same photo is the same design's to add.
    expect((await upload(request, token, 'one', { kind: 'thumb' })).status()).toBe(201);
    // So the address is honest: what is read under it never changes, as the browser is told.
    const read = await request.get('/api/photos/one/master');
    expect(read.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(await read.body()).toEqual(first);
  });
});

describe('how many uploads one address and one design may make', () => {
  it('lets sixty uploads from one address in a minute through, on the binding, and answers 429 to the sixty-first', async () => {
    const { env, store } = localEnv({ UPLOAD_LIMITER: limiterOf(UPLOAD_LIMIT) });
    const request = api(worker.fetch!, env);
    const first = await designIn(request);
    const second = await designIn(request);
    const address = 'one-address';
    // Thirty photos in two sizes: sixty uploads, the most one design takes in its life.
    for (let at = 0; at < MAX_PHOTOS; at++) {
      expect((await upload(request, first.token, `p${at}`, { key: address })).status()).toBe(201);
      expect((await upload(request, first.token, `p${at}`, { kind: 'thumb', key: address })).status()).toBe(201);
    }
    const sixtyFirst = await upload(request, second.token, 'elsewhere', { key: address });
    expect(sixtyFirst.status()).toBe(429);
    expect(await sixtyFirst.json()).toEqual({ ok: false, error: 'too-many' });
    // The minute of that address refused it: another address is still taken, and nothing was stored.
    expect((await upload(request, second.token, 'elsewhere')).status()).toBe(201);
    expect(store.files.size).toBe(MAX_PHOTOS * 2 + 1);
  });

  it('and on the database when the binding is missing, never by an address', async () => {
    const { env, store } = localEnv({ UPLOAD_LIMITER: undefined });
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const other = await designIn(request);
    for (let at = 0; at < UPLOAD_LIMIT; at++) {
      expect((await upload(request, token, `p${Math.floor(at / 2)}`, { kind: at % 2 ? 'thumb' : 'master', key: 'one-address' })).status(), `upload ${at}`).toBe(201);
    }
    const sixtyFirst = await upload(request, other.token, 'elsewhere', { key: 'one-address' });
    expect(sixtyFirst.status()).toBe(429);
    expect(await sixtyFirst.json()).toEqual({ ok: false, error: 'too-many' });
    // The two designs were made on the bindings, which are there. The sixty-one uploads were counted under the
    // address's signature, which is all the database holds of it.
    const rows = store.sqlite.prepare('SELECT signature, hits FROM rate_counts').all() as { signature: string; hits: number }[];
    expect(rows.map((row) => row.hits)).toEqual([UPLOAD_LIMIT + 1]);
    expect(JSON.stringify(rows)).not.toContain('one-address');
    for (const row of rows) expect(row.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it('keeps the delete at five a minute, under a name of its own: an upload of the same key is not counted with it', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    const codes: number[] = [];
    // A photo that is not there is no error, so each delete answers 200 until the minute is spent.
    for (let at = 0; at < 5; at++) codes.push((await request.delete(`/api/designs/${token}/photos/p0`, { headers: { 'x-test-rate-key': 'one-address' } })).status());
    expect(codes).toEqual([200, 200, 200, 200, 200]);
    const sixth = await request.delete(`/api/designs/${token}/photos/p0`, { headers: { 'x-test-rate-key': 'one-address' } });
    expect(sixth.status()).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
    expect((await upload(request, token, 'p1', { key: 'one-address' })).status()).toBe(201);
  });

  it('stops a design at its sixtieth upload, though deletes gave its places back: the sixty-first answers 429 too-many and stores nothing', async () => {
    const { env, store } = localEnv({ UPLOAD_LIMITER: limiterOf(UPLOAD_LIMIT) });
    const request = api(worker.fetch!, env);
    const { id, token } = await designIn(request);
    for (let round = 0; round < 2; round++) {
      for (let at = 0; at < MAX_PHOTOS; at++) expect((await upload(request, token, `p${at}`)).status()).toBe(201);
      // Every place is given back. None of that is an upload.
      for (let at = 0; at < MAX_PHOTOS; at++) expect((await request.delete(`/api/designs/${token}/photos/p${at}`, { headers: key() })).status()).toBe(200);
    }
    expect(designRow(store, id).photo_uploads).toBe(MAX_UPLOADS);
    const sixtyFirst = await upload(request, token, 'once-more');
    expect(sixtyFirst.status()).toBe(429);
    expect(await sixtyFirst.json()).toEqual({ ok: false, error: 'too-many' });
    expect(store.files.size).toBe(0);
    expect(count(store, 'SELECT COUNT(*) AS n FROM photos')).toBe(0);
  });
});

describe('the new answers', () => {
  it('carry the five security headers, and are never cached and never indexed', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await designIn(request);
    expect((await upload(request, token, 'one')).status()).toBe(201);
    // The thumb is refused for its size before the day is full, so that each answer below is made by its own bound.
    const thumb = await upload(request, token, 'two', { kind: 'thumb', bytes: sized(THUMB_LIMIT + 1) });
    store.sqlite.prepare('INSERT INTO photo_days (day, bytes) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET bytes = excluded.bytes').run(DAY(), DAILY_PHOTO_BYTES);
    expect((await send(request, token)).status()).toBe(200);
    for (let version = 2; version <= MAX_VERSIONS; version++) expect((await save(request, token)).status()).toBe(200);
    const answers: [string, Answer][] = [
      ['a save over the versions', await save(request, token)],
      ['a thumb over 300 KB', thumb],
      ['an upload over the day', await upload(request, token, 'three')],
      ['a photo that is stored', await upload(request, token, 'one')],
    ];
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({ 'a save over the versions': 429, 'a thumb over 300 KB': 413, 'an upload over the day': 429, 'a photo that is stored': 409 });
  });
});

// ---------- The plan says the numbers the code keeps ----------

const J1 = /^### J\.1 /;
/** The row of a route in J.1, by how it starts: the upload's carries its query after the route, so a closing backtick is given only where the route ends there. */
const rowOf = (plan: Plan, start: string): string => section(plan, J1).lines.find((line) => line.startsWith(`| \`${start}`)) ?? '';

/** What the plan does not say of the bounds, as a report says it. Nothing missing gives an empty list. */
function unsaid(plan: Plan): string[] {
  const wrong: string[] = [];
  const rows: [string, string, string[]][] = [
    ['PUT /api/designs/:token`', 'a save', [`${MAX_VERSIONS} versions`, `${MAX_DESIGN_BYTES / MB} MB`, '429 `too-many`', '409 `not-draft`', 'never meets a cap', 'sent before']],
    ['POST /api/designs/:token/submit`', 'a send', ['sent again', 'contact details are those of the new send', 'versions stay']],
    [
      'PUT /api/designs/:token/photos/:photoId',
      'an upload',
      [`${THUMB_LIMIT / KB} KB`, '4 MB', `${MAX_UPLOADS} uploads in its life`, `${DAILY_PHOTO_BYTES / (1024 * MB)} GB a day`, 'never replaced', '429 `too-many`', `${UPLOAD_LIMIT} a minute`],
    ],
    ['GET /api/photos/:photoId/:kind`', 'the read of a photo', ['never replaced', 'Cached for a year']],
  ];
  for (const [route, name, words] of rows) {
    const row = rowOf(plan, route);
    for (const word of words) if (!row.includes(word)) wrong.push(`J.1: the row of ${name} (\`${route}\`) does not say "${word}". It says: ${row}`);
  }
  // How long a draft that was never sent is kept, wherever a sentence of the plan says it.
  const kept = /deleted after \d+ days|not updated for \d+ days|untouched for \d+ days/;
  for (const { line, text } of prose({ at: 0, lines: plan }).filter(({ text }) => kept.test(text))) {
    if (!text.includes(`${DAYS_KEPT} days`)) wrong.push(`plan.md line ${line}: a draft that was never sent is not kept for ${DAYS_KEPT} days there: ${text.trim().slice(0, 120)}`);
  }
  return wrong;
}

describe('the plan says the numbers the code keeps', () => {
  it('and nothing is missing', () => {
    expect(unsaid(PLAN)).toEqual([]);
  });

  it('and reports a copy of the plan where one of them is another number', () => {
    const cases: [string, { from: string | RegExp; to: string | ((line: string) => string) }][] = [
      ['the versions of a design', { from: 'holds 20 versions already', to: 'holds 25 versions already' }],
      ['the bytes of a design', { from: '2 MB in all with that one', to: '4 MB in all with that one' }],
      ['the answer to a save that raced a send', { from: '409 `not-draft`', to: '409 `conflict`' }],
      ['the size of a thumb', { from: 'over 300 KB for a thumb', to: 'over 400 KB for a thumb' }],
      ['the uploads of a design', { from: '60 uploads in its life', to: '100 uploads in its life' }],
      ['the day of the photo store', { from: '1 GB a day', to: '2 GB a day' }],
      ['the uploads of a minute', { from: '60 a minute for a visitor', to: '30 a minute for a visitor' }],
      ['a photo that is replaced', { from: /^\| `GET \/api\/photos\/:photoId\/:kind` \|/, to: (line) => line.replace('never replaced under its id', 'changed in place under its id') }],
      ['the days a draft is kept', { from: /^- \*\*Cleanup\.\*\* /, to: (line) => line.replace('for 7 days', 'for 30 days') }],
    ];
    for (const [what, edit] of cases) {
      const copy = edited(PLAN, [edit]);
      // The fault is in the copy, and nowhere else; and this reading speaks of it.
      expect(copy.join('\n'), what).not.toBe(PLAN.join('\n'));
      expect(unsaid(copy).length, what).toBeGreaterThan(0);
    }
  });
});
