// The nightly cleanup (Task 4.2): every night at 03:17 UTC the `scheduled` handler of index.ts calls `runCleanup`.
//
// Drafts that are never sent, and their photos, are deleted after 7 days (issue #213; vision.md first said 30). A draft
// is removed with every row that belongs to it and every file of its photos, so that nothing remains in the database or
// in the photo store. A design that was sent is never removed here: how long one is kept is the owner's to say (N.4).
// The photo files go first: when the store cannot remove them, the rows stay, and the draft is tried again the next
// night. Task 4.13 uses the same way of removing a design when the owner or a client asks for it.

/** Where every file of a design is stored. */
export const photoPrefix = (designId: string): string => `designs/${designId}/`;

/** The key of one photo file in the photo store (R2). */
export const photoKey = (designId: string, photoId: string, kind: string): string => `${photoPrefix(designId)}${photoId}/${kind}`;

/** How long a draft that was never sent is kept. */
export const DAYS_KEPT = 7;

/** What the cleanup reads and removes in the database. */
export interface CleanupDb {
  /** The drafts not updated since `cutoff`, as ISO text in UTC. */
  expiredDrafts(cutoff: string): Promise<{ id: string }[]>;
  /** The key of every photo file of a design. */
  photoKeys(designId: string): Promise<string[]>;
  /** Removes a design and every row that belongs to it. */
  deleteDesign(designId: string): Promise<void>;
  /** Removes the one-time links that expired before `now`, and says how many. */
  deleteExpiredLinks(now: string): Promise<number>;
}

/** What the cleanup removes from the photo store. */
export interface CleanupStorage {
  removeObjects(keys: string[]): Promise<unknown>;
  /** Every file stored under a prefix, as the store lists them. A store that cannot list gives nothing. */
  listObjects?(prefix: string): Promise<string[]>;
}

export interface CleanupResult {
  designs: number;
  objects: number;
  links: number;
}

/** The cutoff of a moment: `daysKept` days before it, as ISO text in UTC. */
const cutoffOf = (now: number, daysKept: number): string => new Date(now - daysKept * 86_400_000).toISOString();

/** The day the first migration was written (`migrations/0001_init.sql`, 27 November 2026). No row can be older, so a clock before it is wrong. */
const EARLIEST = Date.UTC(2026, 10, 27);
/** The latest a clock may read and still be believed. */
const LATEST = Date.UTC(2100, 0, 1);

/**
 * Why the cleanup must not run on this clock and this limit, or null when it may. A wrong clock would delete every
 * draft, or none: one far in the future makes every draft old enough, and one before the migration is not a clock
 * that stored these rows.
 */
function refusalOf(now: unknown, daysKept: unknown): string | null {
  if (typeof now !== 'number' || !Number.isFinite(now)) return 'the clock is not a moment';
  if (now < EARLIEST) return 'the clock reads a day before any row existed';
  if (now > LATEST) return 'the clock reads far in the future';
  if (typeof daysKept !== 'number' || !Number.isFinite(daysKept) || daysKept <= 0) return 'the number of days a draft is kept is not a positive number';
  return null;
}

export async function runCleanup(db: CleanupDb, storage: CleanupStorage, now: number, daysKept: number = DAYS_KEPT): Promise<CleanupResult> {
  // Refused before anything is read, so that a wrong clock or a wrong limit touches nothing.
  const refusal = refusalOf(now, daysKept);
  if (refusal) throw new Error(`The cleanup did not run: ${refusal}.`);
  const expired = await db.expiredDrafts(cutoffOf(now, daysKept));
  let objects = 0;
  for (const { id } of expired) {
    // Every file of the design: those its rows name, and any a failed upload left that no row names.
    const keys = [...new Set([...(await db.photoKeys(id)), ...((await storage.listObjects?.(photoPrefix(id))) ?? [])])];
    if (keys.length > 0) await storage.removeObjects(keys);
    await db.deleteDesign(id);
    objects += keys.length;
  }
  const links = await db.deleteExpiredLinks(new Date(now).toISOString());
  return { designs: expired.length, objects, links };
}

/** The cleanup on the server's own stores: the database (D1) and the photo store (R2). */
export function storesOf(env: Env): { db: CleanupDb; storage: CleanupStorage } {
  const database = env.DB;
  return {
    db: {
      async expiredDrafts(cutoff) {
        const { results } = await database.prepare("SELECT id FROM designs WHERE status = 'draft' AND updated_at < ?").bind(cutoff).all<{ id: string }>();
        return results;
      },
      async photoKeys(designId) {
        const { results } = await database.prepare('SELECT id, kind FROM photos WHERE design_id = ?').bind(designId).all<{ id: string; kind: string }>();
        return results.map((row) => photoKey(designId, row.id, row.kind));
      },
      async deleteDesign(designId) {
        // A batch runs as one transaction: either every row of the design goes, or none does.
        await database.batch([
          database.prepare('DELETE FROM versions WHERE design_id = ?').bind(designId),
          database.prepare('DELETE FROM messages WHERE design_id = ?').bind(designId),
          database.prepare('DELETE FROM photos WHERE design_id = ?').bind(designId),
          database.prepare('DELETE FROM designs WHERE id = ?').bind(designId),
        ]);
      },
      async deleteExpiredLinks(now) {
        return (await database.prepare('DELETE FROM one_time_links WHERE expires_at < ?').bind(now).run()).meta.changes;
      },
    },
    storage: {
      // R2 takes a thousand keys at a time. A design holds at most 30 photos in two sizes.
      async removeObjects(keys) {
        for (let at = 0; at < keys.length; at += 1000) await env.PHOTOS.delete(keys.slice(at, at + 1000));
      },
      // The store is asked for every file under the design too, a thousand at a time, as a failed upload may leave one.
      async listObjects(prefix) {
        const keys: string[] = [];
        let cursor: string | undefined;
        for (;;) {
          const page = await env.PHOTOS.list({ prefix, cursor, limit: 1000 });
          keys.push(...page.objects.map((one) => one.key));
          if (!page.truncated || !page.cursor) break;
          cursor = page.cursor;
        }
        return keys;
      },
    },
  };
}

/** The cleanup, now, on the server's own stores. */
export function cleanup(env: Env, now: number = Date.now()): Promise<CleanupResult> {
  const { db, storage } = storesOf(env);
  return runCleanup(db, storage, now);
}
