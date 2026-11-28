import { describe, expect, it, vi } from 'vitest';
import worker from '../../src/server/index';
import { runCleanup } from '../../src/server/cleanup';

/** A moment that can be right: 24 December 2026, after the migration. */
const NOW = Date.UTC(2026, 11, 24, 12);

it('deletes drafts never sent and untouched for 30 days, their photos and expired links, and nothing else', async () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const deleted: string[] = [];
  const removed: string[] = [];
  const db = {
    // Thirty days before: a draft that was never sent goes after a month, as vision.md says. A design that was sent is never taken.
    expiredDrafts: async (cutoff: string) => (expect(cutoff).toBe('2026-11-24T12:00:00.000Z'), [{ id: 'a' }]),
    // Claimed with the same cutoff before anything of it is touched.
    claim: async (_id: string, cutoff: string) => (expect(cutoff).toBe('2026-11-24T12:00:00.000Z'), true),
    photoKeys: async (id: string) => [`designs/${id}/p1/master.webp`, `designs/${id}/p1/thumb.webp`],
    deleteDesign: async (id: string) => { deleted.push(id); },
    deleteExpiredLinks: async () => 2,
  };
  const result = await runCleanup(db, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, now);
  expect(result).toEqual({ designs: 1, objects: 2, links: 2 });
  expect(deleted).toEqual(['a']);
  expect(removed).toHaveLength(2);
});

it('removes the photo files before the rows, so a draft whose files could not be removed is kept for the next night', async () => {
  const order: string[] = [];
  const db = {
    expiredDrafts: async () => [{ id: 'a' }],
    claim: async () => true,
    photoKeys: async () => ['designs/a/p1/master'],
    deleteDesign: async (id: string) => { order.push(`rows ${id}`); },
    deleteExpiredLinks: async () => 0,
  };
  await runCleanup(db, { removeObjects: async (keys: string[]) => { order.push(`files ${keys.length}`); } }, NOW);
  expect(order).toEqual(['files 1', 'rows a']);
  order.length = 0;
  await expect(runCleanup(db, { removeObjects: async () => { throw new Error('the store is down'); } }, NOW)).rejects.toThrow('the store is down');
  expect(order).toEqual([]);
});

it('leaves a draft that has no photo files nothing to remove, and counts nothing when there is nothing', async () => {
  const removed: string[] = [];
  const nothing = { expiredDrafts: async () => [], claim: async () => true, photoKeys: async () => [], deleteDesign: async () => {}, deleteExpiredLinks: async () => 0 };
  expect(await runCleanup(nothing, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, NOW)).toEqual({ designs: 0, objects: 0, links: 0 });
  const bare = { ...nothing, expiredDrafts: async () => [{ id: 'bare' }] };
  expect(await runCleanup(bare, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, NOW)).toEqual({ designs: 1, objects: 0, links: 0 });
  expect(removed).toEqual([]);
});

it('refuses to run on a clock that cannot be right, or a limit that is not a positive number, and touches nothing', async () => {
  const touched: string[] = [];
  const db = {
    expiredDrafts: async () => { touched.push('drafts'); return []; },
    claim: async () => { touched.push('claim'); return true; },
    photoKeys: async () => { touched.push('keys'); return []; },
    deleteDesign: async () => { touched.push('design'); },
    deleteExpiredLinks: async () => { touched.push('links'); return 0; },
  };
  const storage = { removeObjects: async () => { touched.push('objects'); } };
  // The migration is dated 27 November 2026. A clock before it stored no row, and one far in the future would make
  // every draft old enough to delete.
  const cases: [string, unknown, unknown][] = [
    ['a day before the migration', Date.UTC(2026, 10, 26), 30],
    ['far in the future', Date.UTC(2101, 0, 1), 30],
    ['not a moment', Number.NaN, 30],
    ['not a number at all', '2026-12-24', 30],
    ['no limit', Date.UTC(2026, 11, 24), 0],
    ['a negative limit', Date.UTC(2026, 11, 24), -1],
    ['a limit that is not a number', Date.UTC(2026, 11, 24), Number.NaN],
  ];
  for (const [name, now, daysKept] of cases) {
    await expect(runCleanup(db, storage, now as number, daysKept as number), name).rejects.toThrow('The cleanup did not run');
  }
  expect(touched).toEqual([]);
  // The same clock and the same limit, kept, are the cutoff the plan's test reads.
  expect(await runCleanup(db, storage, Date.UTC(2026, 11, 24, 12), 30)).toEqual({ designs: 0, objects: 0, links: 0 });
  expect(touched).toEqual(['drafts', 'links']);
});

describe('the nightly cleanup on the server\'s own stores', () => {
  it('removes a draft untouched for 31 days with its versions, messages and photo rows and files, an expired link, and nothing else: a draft of 29 days and a sent design stay', async () => {
    const store = localDatabase();
    const removed: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      // The handler uses the clock, so the stand-in's times are counted from now.
      const env = { DB: store.d1, PHOTOS: { delete: async (keys: string[]) => { removed.push(...keys); }, list: async () => ({ objects: [], truncated: false }) } } as never;
      const waited: Promise<unknown>[] = [];
      worker.scheduled!({ noRetry: () => {} } as never, env, { waitUntil: (work: Promise<unknown>) => { waited.push(work); } } as never);
      expect(waited).toHaveLength(1);
      await waited[0];
      // Thirty-one days is past the limit and twenty-nine is not; a sent design of 31 days is never taken.
      expect(store.tables.designs.map((row) => row.id)).toEqual(['twenty-nine-day-draft', 'recent-draft', 'old-sent']);
      expect(store.tables.versions).toEqual([{ design_id: 'twenty-nine-day-draft', number: 1 }, { design_id: 'old-sent', number: 1 }]);
      expect(store.tables.messages).toEqual([{ design_id: 'recent-draft', body: 'kept' }]);
      expect(store.tables.photos).toEqual([]);
      expect(store.tables.one_time_links).toHaveLength(1);
      expect(removed).toEqual(['designs/old-draft/p1/master', 'designs/old-draft/p1/thumb', 'designs/thirty-one-day-draft/p1/master']);
      expect(String(log.mock.calls[0]![0])).toBe('The nightly cleanup removed 2 drafts, 3 photo files and 1 expired link.');
    } finally {
      log.mockRestore();
    }
  });

  it('says so, and fails the run, when a store is down', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const env = { DB: store.d1, PHOTOS: {} } as never;
      const waited: Promise<unknown>[] = [];
      worker.scheduled!({ noRetry: () => {} } as never, env, { waitUntil: (work: Promise<unknown>) => { waited.push(work); } } as never);
      await waited[0];
      expect(log.mock.calls).toHaveLength(1);
      expect(String(log.mock.calls[0]![0])).toContain('The nightly cleanup failed');
      // The draft was claimed, so its own row went. Its versions, messages and photo rows are all still there, to be tried again the next night.
      expect(store.tables.designs).toHaveLength(4);
      expect(store.tables.versions).toHaveLength(4);
      expect(store.tables.messages).toHaveLength(3);
      expect(store.tables.photos).toHaveLength(3);
    } finally {
      log.mockRestore();
    }
  });
});

/** A stand-in for the local database that knows the statements of the cleanup, with five designs in it, their times counted from now. */
function localDatabase() {
  const daysAgo = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();
  const tables = {
    designs: [
      { id: 'old-draft', status: 'draft', updated_at: daysAgo(31) },
      { id: 'thirty-one-day-draft', status: 'draft', updated_at: daysAgo(31) },
      { id: 'twenty-nine-day-draft', status: 'draft', updated_at: daysAgo(29) },
      { id: 'recent-draft', status: 'draft', updated_at: daysAgo(1) },
      { id: 'old-sent', status: 'new', updated_at: daysAgo(31) },
    ] as Record<string, string>[],
    versions: [{ design_id: 'old-draft', number: 1 }, { design_id: 'thirty-one-day-draft', number: 1 }, { design_id: 'twenty-nine-day-draft', number: 1 }, { design_id: 'old-sent', number: 1 }] as Record<string, unknown>[],
    messages: [{ design_id: 'old-draft', body: 'gone' }, { design_id: 'thirty-one-day-draft', body: 'gone too' }, { design_id: 'recent-draft', body: 'kept' }] as Record<string, unknown>[],
    photos: [
      { design_id: 'old-draft', id: 'p1', kind: 'master' },
      { design_id: 'old-draft', id: 'p1', kind: 'thumb' },
      { design_id: 'thirty-one-day-draft', id: 'p1', kind: 'master' },
    ] as Record<string, unknown>[],
    one_time_links: [{ expires_at: daysAgo(1) }, { expires_at: daysAgo(-1) }] as Record<string, unknown>[],
  };
  const run = async (sql: string, params: unknown[]): Promise<{ results?: unknown[]; meta?: { changes: number } }> => {
    if (sql.startsWith('SELECT id FROM designs')) return { results: tables.designs.filter((row) => row.status === 'draft' && row.updated_at! < String(params[0])).map((row) => ({ id: row.id })) };
    // The claim: a draft's own row goes only if it is still a draft older than the cutoff.
    if (sql.startsWith("DELETE FROM designs WHERE id = ? AND status = 'draft' AND updated_at < ?")) {
      const before = tables.designs.length;
      tables.designs = tables.designs.filter((row) => !(row.id === params[0] && row.status === 'draft' && row.updated_at! < String(params[1])));
      return { meta: { changes: before - tables.designs.length } };
    }
    if (sql.startsWith('SELECT 1 FROM designs WHERE id = ?')) return { results: tables.designs.filter((row) => row.id === params[0]).map(() => ({ gone: 1 })) };
    if (sql.startsWith('SELECT id, kind FROM photos')) return { results: tables.photos.filter((row) => row.design_id === params[0]) };
    for (const table of ['versions', 'messages', 'photos'] as const) {
      if (sql.startsWith(`DELETE FROM ${table} WHERE design_id = ?`)) {
        const before = tables[table].length;
        tables[table] = tables[table].filter((row) => row.design_id !== params[0]);
        return { meta: { changes: before - tables[table].length } };
      }
    }
    if (sql.startsWith('DELETE FROM designs WHERE id = ?')) {
      const before = tables.designs.length;
      tables.designs = tables.designs.filter((row) => row.id !== params[0]);
      return { meta: { changes: before - tables.designs.length } };
    }
    if (sql.startsWith('DELETE FROM one_time_links')) {
      const before = tables.one_time_links.length;
      tables.one_time_links = tables.one_time_links.filter((row) => String(row.expires_at) >= String(params[0]));
      return { meta: { changes: before - tables.one_time_links.length } };
    }
    throw new Error(`The stand-in does not know this statement: ${sql}`);
  };
  const prepare = (sql: string) => {
    // A statement that holds its own parameters, as D1's does.
    const statement = (params: unknown[]) => ({
      bind: (...more: unknown[]) => statement(more),
      all: async () => ({ results: (await run(sql, params)).results ?? [] }),
      first: async () => ((await run(sql, params)).results ?? [])[0] ?? null,
      run: () => run(sql, params),
    });
    return statement([]);
  };
  const d1 = { prepare, batch: async (statements: { run: () => Promise<unknown> }[]) => Promise.all(statements.map((one) => one.run())) };
  return { tables, d1 };
}
