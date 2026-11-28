// The sign-in of the admin panel, in one place (Task 4.6): the password, the session, the one-time links, and who a
// request is signed in as. Nothing is written to the log here.
export * from './one-time';
export * from './passwords';
export * from './sessions';
import { db, type Row } from '../db';
import { readSession, SESSION_COOKIE, sessionSecret } from './sessions';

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
 * Whether a session issued at `issuedAt` was issued after `changedAt`, the moment the administrator's way in last
 * changed (`auth_changed_at`: a password set or reset, an enable, a sign-out). A session issued before that moment is
 * nobody's. A moment that cannot be read is no moment: the session is refused.
 */
const since = (issuedAt: number, changedAt: unknown): boolean => typeof changedAt === 'string' && issuedAt >= Date.parse(changedAt);

/** Stamps `auth_changed_at` with now: from then on, no session issued before is that administrator's. */
export async function stampWayIn(env: Env, adminId: string): Promise<void> {
  await env.DB.prepare('UPDATE admins SET auth_changed_at = ? WHERE id = ?').bind(new Date().toISOString(), adminId).run();
}

/**
 * The administrator a request is signed in as, or null. The cookie must be signed under the secret and not expired,
 * and the administrator must still exist and not be disabled: a session ends at once when its administrator is
 * disabled. And the session must have been issued since the administrator's way in last changed: a password that was
 * set again or reset, an enable and a sign-out end every session issued before them.
 */
export async function signedIn(request: Request, env: Env): Promise<AdminRow | null> {
  const secret = sessionSecret(env);
  const value = secret ? cookieOf(request, SESSION_COOKIE) : null;
  const session = secret && value ? readSession(value, secret) : null;
  if (!session) return null;
  const admin = await db(env).one('SELECT id, email, created_at, disabled_at, auth_changed_at FROM admins WHERE id = ?', session.adminId);
  return admin && admin.disabled_at === null && since(session.issuedAt, admin.auth_changed_at) ? (admin as AdminRow) : null;
}
