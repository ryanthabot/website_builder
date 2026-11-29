// The sign-in of the admin panel, in one place (Task 4.6): the password, the session, the one-time links, and who a
// request is signed in as. Nothing is written to the log here.
export * from './one-time';
export * from './passwords';
export * from './sessions';
export * from './way-in';
import { db, type Row } from '../db';
import { readSession, sessionName, sessionSecret } from './sessions';
import { restamp, WAY_IN } from './way-in';

/** An administrator as the routes see one: no password and no salt of one in it. */
export interface AdminRow extends Row {
  id: string;
  email: string;
  created_at: string;
  disabled_at: string | null;
}

/** The value of one cookie of a request, or null when it carries none by that name. */
export function cookieOf(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/**
 * Whether a session carries the value of the administrator's way in as the row holds it (`auth_changed_at`, read in
 * milliseconds from the epoch). The value is signed into the session when it is issued, and every change of the way in
 * (a password set or reset, an enable, a sign-out) writes a later one (way-in.ts), so the equality is what says the
 * session was issued since the last change. Two moments of one millisecond could not be told apart (issue #274); two
 * values can, since no two changes and no session ever share one. A value that cannot be read is no value: the session
 * is refused.
 */
const sameWayIn = (wayIn: number, changedAt: unknown): boolean => typeof changedAt === 'string' && wayIn === Date.parse(changedAt);

/** Stamps `auth_changed_at` with a value later than the one the row holds (way-in.ts): from then on, no session issued before is that administrator's. */
export async function stampWayIn(env: Env, adminId: string): Promise<void> {
  // An administrator who is gone is not stamped, and that is no error.
  await restamp(env.DB, adminId, WAY_IN);
}

/**
 * The administrator a request is signed in as, or null. The cookie must be signed under the secret and not expired,
 * and the administrator must still exist and not be disabled: a session ends at once when its administrator is
 * disabled. And the session must carry the value of the administrator's way in that the row holds: a password that was
 * set again or reset, an enable and a sign-out end every session issued before them, in the same millisecond too.
 */
export async function signedIn(request: Request, env: Env): Promise<AdminRow | null> {
  const secret = sessionSecret(env);
  const value = secret ? cookieOf(request, sessionName(request)) : null;
  const session = secret && value ? readSession(value, secret) : null;
  if (!session) return null;
  const admin = await db(env).one('SELECT id, email, created_at, disabled_at, auth_changed_at FROM admins WHERE id = ?', session.adminId);
  return admin && admin.disabled_at === null && sameWayIn(session.wayIn, admin.auth_changed_at) ? (admin as AdminRow) : null;
}
