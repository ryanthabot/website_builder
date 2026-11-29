// The stamp of an administrator's way in, `admins.auth_changed_at` (Task 4.6, issue #274).
//
// A session carries the value of the stamp as the row held it when the session was issued (sessions.ts), and it is
// that administrator's only while the row still holds that value (index.ts, `signedIn`). So every change of the way in
// (a password set or reset, an enable, a sign-out) has to write a value the row never held while a session was issued
// under it: the moment, or one millisecond after the value the row holds when that is not later, as it is when two
// changes fall in one millisecond. A moment in time could not tell a sign-in from a change in one millisecond; a value
// can, as no two changes and no session ever share one.
//
// The value the row holds has to be read before the new one is written. Two changes that cross could then read the
// same value and write the same new one, so each statement writes only where the row still holds the value that was
// read, and a change that finds the row moved reads it again.

/** How many times a change reads the row again: another change of the same administrator crossed it each time. */
export const TRIES = 8;

/**
 * The value a change writes at `now`, to a row that holds `held`: the moment, or one millisecond after `held` when
 * the moment is not later than it. A `held` that cannot be read holds no session either (a sign-in is refused as that
 * administrator), so the moment is a value of its own then.
 */
export const stampAfter = (held: string, now: number): string => {
  const was = Date.parse(held);
  return new Date(Number.isNaN(was) ? now : Math.max(now, was + 1)).toISOString();
};

/** What a change sets in the row of an administrator, besides the stamp: the assignments of the `UPDATE`, with a `?` for the stamp, and their values for one. */
export interface Change {
  set: string;
  values: (stamp: string) => unknown[];
}

/** The change of a sign-out: the stamp, and nothing else. */
export const WAY_IN: Change = { set: 'auth_changed_at = ?', values: (stamp) => [stamp] };

/**
 * Stamps the way in of an administrator with a value later than the one the row holds, in one statement with the rest
 * of `change`. The value is read first, and the statement writes only where the row still holds the value that was
 * read: a change that crossed this one moved the row, and this one reads again. Answers false when there is no
 * administrator by that id. `store` is `env.DB`, as the routes see it.
 */
export async function restamp(store: Pick<D1Database, 'prepare'>, adminId: string, change: Change): Promise<boolean> {
  for (let tries = 0; tries < TRIES; tries++) {
    const held = await store.prepare('SELECT auth_changed_at FROM admins WHERE id = ?').bind(adminId).first<string>('auth_changed_at');
    // No row, or a row that holds no value: nothing is stamped.
    if (held === null) return false;
    const written = await store.prepare(`UPDATE admins SET ${change.set} WHERE id = ? AND auth_changed_at = ?`).bind(...change.values(stampAfter(held, Date.now())), adminId, held).run();
    if (Number(written.meta.changes) === 1) return true;
  }
  throw new Error(`The way in of an administrator changed ${TRIES} times while a change of it was written.`);
}
