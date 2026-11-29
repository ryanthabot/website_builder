// Removing a design and everything stored with it (Task 4.13).
//
// `eraseDesign` is the one function that does it, and it has one job. The client's delete through the private link
// (J.1), the administrator's delete (J.2) and the nightly cleanup of drafts nobody sent (Task 4.2) all call it, so
// each leaves the same nothing behind: no row of the design in the database, and no file of its photos in the store.
//
// The design is taken first, by one statement that removes its own row, and only then is anything else touched (the
// claim of PR #218). So a send, a save or an upload that read the design a moment before finds no design when it
// writes: a send and a save answer 404 `not-found` and store nothing, and an upload answers 429 `too-many` and takes
// back its row and its file. When there was no row to take, nothing is touched.
//
// The files go before the rows, as the cleanup always did: a store that cannot remove them leaves the rows without
// their design, and the next night finds them by the versions they kept and finishes the work. A photo that is gone
// already is no error: the store is asked for keys it may not hold.
//
// Nothing from a request reaches a file path. A key is built here from a design's id as its row in the database holds
// it, and from the ids of the photos as their rows hold them. Every file of a design lies under `designs/<id>/`, its
// own prefix, so nothing of another design is named: the rows are read by the design's id, and the listing is asked
// for that prefix alone. A photo's id is one segment of letters, digits, a dash or an underscore, as the route of the
// upload checks it (`photos.ts`), so it cannot climb out of the prefix either.

/** Where every file of a design is stored. */
export const photoPrefix = (designId: string): string => `designs/${designId}/`;

/** The key of one photo file in the photo store (R2). */
export const photoKey = (designId: string, photoId: string, kind: string): string => `${photoPrefix(designId)}${photoId}/${kind}`;

/** What erasing a design removes from the photo store. */
export interface EraseStorage {
  removeObjects(keys: string[]): Promise<unknown>;
  /** Every file stored under a prefix, as the store lists them. A store that cannot list gives nothing. */
  listObjects?(prefix: string): Promise<string[]>;
}

/** What erasing a design reads and removes in the database. */
export interface EraseDb {
  /**
   * Takes the design for erasing, by one statement that removes its own row. Answers whether there was a row to
   * take: false when the design is gone already, and then nothing of it is touched here.
   */
  take(designId: string): Promise<boolean>;
  /** The key of every photo file of a design, as its rows name them. */
  photoKeys(designId: string): Promise<string[]>;
  /** Removes every row that belongs to a design: its versions, its messages and its photos. */
  deleteDesign(designId: string): Promise<void>;
}

/**
 * Removes a design, every version, every message and every photo of it, from the database and from the photo store.
 *
 * Taken first, and only then touched. The files go next, those its rows name and any a failed upload left that no row
 * names; the rows go last. Answers how many files were removed, or null when there was no design to take.
 */
export async function eraseDesign(db: EraseDb, storage: EraseStorage, designId: string): Promise<number | null> {
  if (!(await db.take(designId))) return null;
  // Every file of the design: those its rows name, and any a failed upload left that no row names.
  const keys = [...new Set([...(await db.photoKeys(designId)), ...((await storage.listObjects?.(photoPrefix(designId))) ?? [])])];
  if (keys.length > 0) await storage.removeObjects(keys);
  await db.deleteDesign(designId);
  return keys.length;
}
