// The nightly cleanup (Task 4.2): every night at 03:17 UTC the `scheduled` handler of index.ts calls `runCleanup`.
//
// Drafts that are never sent, and their photos, are deleted after 30 days (vision.md). A draft
// is removed with every row that belongs to it and every file of its photos, so that nothing remains in the database or
// in the photo store. A design that was sent is never removed here: how long one is kept is the owner's to say (N.4).
//
// A draft is claimed before anything of it is removed, by one statement that takes its own row only if it is still a
// draft older than the cutoff. So a send that lands while the cleanup is removing it, or any other change, keeps the
// design whole, its files with it: a send that read the row a moment before then writes nothing, and one after finds no
// design. The removal itself is `eraseDesign` (erase.ts), the one function that the client's delete, the administrator's
// delete and this cleanup call (Task 4.13): it removes the files, then the rows, and what a store could not remove is
// found again the next night by the versions it left.

import { eraseDesign, photoKey, type EraseDb, type EraseStorage } from './erase';

/** Where every file of a design is stored, and the key of one photo file: named here as `photos.ts` has always read them. */
export { photoKey, photoPrefix } from './erase';

/** What the cleanup removes from the photo store. */
export type CleanupStorage = EraseStorage;

/** How long a draft that was never sent is kept: thirty days, as vision.md says. */
export const DAYS_KEPT = 30;

/** How long a one-time link that was used is kept before its row goes: seven days (Task 4.6). Its own number, which does not follow the drafts'. */
export const LINK_DAYS_KEPT = 7;

/** What the cleanup reads and removes in the database. */
export interface CleanupDb {
  /** The drafts not updated since `cutoff`, as ISO text in UTC, and what is left of a draft whose row went and whose own rows did not. */
  expiredDrafts(cutoff: string): Promise<{ id: string }[]>;
  /**
   * Claims a draft for removal. Its own row goes, by one statement, only if it is still a draft not updated since
   * `cutoff`. Answers whether the draft is the cleanup's to remove: false when the row is still there, because the design
   * was sent, or changed in any other way, since it was selected.
   */
  claim(designId: string, cutoff: string): Promise<boolean>;
  /** The key of every photo file of a design. */
  photoKeys(designId: string): Promise<string[]>;
  /** Removes every row that belongs to a design, its own row included when it is still there. */
  deleteDesign(designId: string): Promise<void>;
  /** Removes the one-time links that expired before `now` and those used before `usedBefore` (seven days ago), and says how many. */
  deleteExpiredLinks(now: string, usedBefore: string): Promise<number>;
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
  const cutoff = cutoffOf(now, daysKept);
  const expired = await db.expiredDrafts(cutoff);
  let designs = 0;
  let objects = 0;
  for (const { id } of expired) {
    // Erased by the one function (erase.ts). The claim it is handed is the cleanup's own: a draft is taken only if it is
    // still a draft older than the cutoff, so a send that was stored since the draft was selected keeps the design whole.
    const erased = await eraseDesign({ take: (designId) => db.claim(designId, cutoff), photoKeys: (designId) => db.photoKeys(designId), deleteDesign: (designId) => db.deleteDesign(designId) }, storage, id);
    if (erased === null) continue;
    designs++;
    objects += erased;
  }
  // The one-time links are swept here too, under the same guard as the drafts (Task 4.6): one that expired goes the
  // first night, and one that was used goes seven days after it was used, though it had not expired yet.
  const links = await db.deleteExpiredLinks(new Date(now).toISOString(), cutoffOf(now, LINK_DAYS_KEPT));
  return { designs, objects, links };
}

/** The cleanup on the server's own stores: the database (D1) and the photo store (R2). The database also takes a design unconditionally, for the two routes that erase at somebody's ask (Task 4.13). */
export function storesOf(env: Env): { db: CleanupDb & EraseDb; storage: CleanupStorage } {
  const database = env.DB;
  return {
    db: {
      async expiredDrafts(cutoff) {
        // A draft whose row the claim took on an earlier night, and whose files the store could not remove then, is named by
        // the versions it left: every design has one from the moment it is made.
        const { results } = await database
          .prepare("SELECT id FROM designs WHERE status = 'draft' AND updated_at < ? UNION SELECT design_id AS id FROM versions WHERE design_id NOT IN (SELECT id FROM designs)")
          .bind(cutoff)
          .all<{ id: string }>();
        return results;
      },
      async claim(designId, cutoff) {
        const gone = await database.prepare("DELETE FROM designs WHERE id = ? AND status = 'draft' AND updated_at < ?").bind(designId, cutoff).run();
        // No row gone: either the design is still there, sent or changed since it was selected, or its row went on an earlier night.
        if (gone.meta.changes > 0) return true;
        return (await database.prepare('SELECT 1 FROM designs WHERE id = ?').bind(designId).first()) === null;
      },
      async take(designId) {
        // One statement, and the design's own row alone: everything else of it waits until this has gone.
        return (await database.prepare('DELETE FROM designs WHERE id = ?').bind(designId).run()).meta.changes > 0;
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
      async deleteExpiredLinks(now, usedBefore) {
        return (await database.prepare('DELETE FROM one_time_links WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)').bind(now, usedBefore).run()).meta.changes;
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
