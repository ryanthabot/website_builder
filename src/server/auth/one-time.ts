// The one-time links of the admin panel (Task 4.6): an invitation and a reset.
//
// The token is drawn by chance, 32 bytes, and the database holds only its hash, so a copy of the database opens no
// door. A link works once, and expires: an invitation after 24 hours and a reset after 15 minutes. Its redemption is
// one transaction. The statement that writes comes first, and writes only where the link is unused and unexpired; the
// claim comes second, and writes only where the first did. So two redemptions of one link, one after the other or two
// that cross, give one success, and a link is never spent by a redemption that wrote nothing.
//
// Nothing is written to the log: a token is never logged.
import { randomToken, tokenHash } from '../security';

export type LinkKind = 'invite' | 'reset';

/** How long each kind lasts, in milliseconds. */
const LIFETIME: Record<LinkKind, number> = { invite: 24 * 3_600_000, reset: 15 * 60_000 };
/** The page each kind opens (Task 4.8). */
const PAGE: Record<LinkKind, string> = { invite: '/admin/accept', reset: '/admin/reset' };

/** The database, as a link is written through it: a redemption runs its two statements as one transaction. */
export type LinkStore = Pick<D1Database, 'prepare' | 'batch'>;

/** A new password, as a route reads it out of a body: the hash of the key the browser derived, the salt, and the count of iterations. */
export interface NewPassword {
  authHash: string;
  salt: string;
  iterations: number;
}

/** What a link is stored with, and what a route answers about it. */
export interface OneTimeLink {
  token: string;
  expiresAt: string;
}

/** Makes a link, stores its hash, and gives the token and the moment it expires. `adminId` is the administrator a reset is for. */
export async function issueLink(store: LinkStore, kind: LinkKind, email: string, adminId: string | null, now = Date.now()): Promise<OneTimeLink> {
  const token = randomToken();
  const expiresAt = new Date(now + LIFETIME[kind]).toISOString();
  await store.prepare('INSERT INTO one_time_links (id, kind, token_hash, email, admin_id, expires_at) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), kind, tokenHash(token), email, adminId, expiresAt).run();
  return { token, expiresAt };
}

/** The address of a link on the builder's own origin: the token is in its query, and in nothing else. */
export const linkUrl = (origin: string, kind: LinkKind, token: string): string => `${origin}${PAGE[kind]}?token=${encodeURIComponent(token)}`;

/** What says a link may be redeemed: its row is found by the hash, was never used, and has not expired. */
const UNUSED = 'token_hash = ? AND used_at IS NULL AND expires_at > ?';

/**
 * Runs a redemption as one transaction. `make` gives the statement that writes and the one that claims the link, in
 * that order; each has the hash of the token and the moment, and each writes only while the link may be redeemed.
 * Answers whether both wrote one row, which is the only way a redemption succeeded.
 */
async function redeem(store: LinkStore, token: string, at: string, make: (claim: { hash: string; at: string }) => [D1PreparedStatement, D1PreparedStatement]): Promise<boolean> {
  const written = await store.batch(make({ hash: tokenHash(token), at }));
  return Number(written[0]?.meta.changes) === 1 && Number(written[1]?.meta.changes) === 1;
}

/**
 * Redeems an invitation: makes the administrator with the email the link was made for, with the password the browser
 * derived, and claims the link. Gives the administrator's id. `invalid-link` when the link is not one, was used or has
 * expired. `already-admin` when an administrator with that email exists, as one does once the link has done its work.
 */
export async function redeemInvite(store: LinkStore, token: string, at: string, password: NewPassword): Promise<{ id: string } | 'invalid-link' | 'already-admin'> {
  const id = crypto.randomUUID();
  // The statement that writes reads the link itself, and writes nothing where an administrator with that email
  // exists. The claim then writes only where this administrator was made.
  const both = await redeem(store, token, at, ({ hash }) => [
    store
      .prepare(`INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) SELECT ?, email, ?, ?, ?, ?, ? FROM one_time_links WHERE ${UNUSED} AND kind = 'invite' AND NOT EXISTS (SELECT 1 FROM admins WHERE email = one_time_links.email)`)
      .bind(id, password.authHash, password.salt, password.iterations, at, at, hash, at),
    store.prepare(`UPDATE one_time_links SET used_at = ? WHERE ${UNUSED} AND EXISTS (SELECT 1 FROM admins WHERE id = ?)`).bind(at, hash, at, id),
  ]);
  if (both) return { id };
  // Nothing was written. A link that is not one, was used or has expired is refused as the same thing. One that is
  // still open names an address that has an administrator.
  const open = await store.prepare(`SELECT 1 FROM one_time_links WHERE ${UNUSED}`).bind(tokenHash(token), at).first();
  return open === null ? 'invalid-link' : 'already-admin';
}

/**
 * Redeems a reset link: the administrator it was made for gets the password the browser derived, the moment is
 * stamped as the one their way in last changed (so every session issued before it is nobody's), and the link is
 * claimed. Signs nobody in, and gives the administrator's address: the one a key is derived with, and the one the
 * link was sent to. `invalid-link` when the link is not one, was used, has expired, or its administrator is gone.
 */
export async function redeemReset(store: LinkStore, token: string, at: string, password: NewPassword): Promise<{ email: string } | 'invalid-link'> {
  // The claim writes only where the administrator now holds the new hash, which only the statement before it writes.
  const both = await redeem(store, token, at, ({ hash }) => [
    store
      .prepare(`UPDATE admins SET auth_hash = ?, kdf_salt = ?, kdf_iterations = ?, auth_changed_at = ? WHERE id = (SELECT admin_id FROM one_time_links WHERE ${UNUSED} AND kind = 'reset')`)
      .bind(password.authHash, password.salt, password.iterations, at, hash, at),
    store.prepare(`UPDATE one_time_links SET used_at = ? WHERE ${UNUSED} AND kind = 'reset' AND EXISTS (SELECT 1 FROM admins WHERE id = (SELECT admin_id FROM one_time_links WHERE token_hash = ?) AND auth_hash = ?)`).bind(at, hash, at, hash, password.authHash),
  ]);
  if (!both) return 'invalid-link';
  // The address comes with a valid link only: its row names the administrator it was made for.
  const admin = await store.prepare('SELECT admins.email FROM one_time_links JOIN admins ON admins.id = one_time_links.admin_id WHERE one_time_links.token_hash = ?').bind(tokenHash(token)).first<{ email: string }>();
  return admin ? { email: admin.email } : 'invalid-link';
}
