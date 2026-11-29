// The routes that sign an administrator in and out, make the first one, and invite another or reset a password
// (Task 4.6, J.2).
//
// The order of checks is the one of Part 4, on every route: the body (the router refuses one that declares more than
// the limit, and `readJson` counts the rest), the site (the router, for a method that changes something), the rate
// limit on the binding of the sign-in, each route counted apart, then the session where one is needed, then the
// content. A route that reads a body answers 400 `invalid-json` to one that is not JSON or not one object, or whose
// names are of another kind than it reads, and never a 500. A refusal stores nothing.
//
// The sign-in answers one thing, 401 `wrong-credentials`, to a wrong password, an unknown address, a disabled
// administrator and a body of the wrong shape, after the same work: one read, and one comparison of a hash. The
// password itself never arrives here. The browser derives a key from it (PBKDF2) and sends that, and the server
// stores the hash of the key (auth/passwords.ts).
//
// Nothing is written to the log here but the one line of an invitation's email that did not go. A key a browser derived,
// a token of a link, a cookie and the key of the setup are never logged.
import { db } from '../db';
import { clearedCookie, createSession, drawnParams, issueLink, iterationsOk, linkUrl, passwordHash, redeemInvite, redeemReset, restamp, sessionCookie, sessionName, sessionSecret, signedIn, stampWayIn, verifyPassword, type NewPassword } from '../auth';
import { checkRate, rateKey } from '../ratelimit';
import type { Params } from '../router';
import { Refusal, clientIp, error, json, readJson, timingSafeEqual, tokenHash } from '../security';
import { verifyTurnstile } from '../turnstile';
import { linkEmail, sendMail } from '../mailer';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const now = (): string => new Date().toISOString();

/** The pattern of the route of an invitation, as the log names a route. */
const INVITES = 'POST /api/admin/team/invites';

/** The most bytes the body of these routes may have: an address, a salt, a key and a token are a few hundred. */
export const AUTH_BODY_LIMIT = 16 * 1024;

/** The body as these routes read it: one JSON object, or 400 `invalid-json`. */
async function readObject(request: Request): Promise<Record<string, unknown>> {
  const body = await readJson(request, AUTH_BODY_LIMIT);
  if (!isObject(body)) throw new Refusal(400, 'invalid-json');
  return body;
}

/** The routes that are counted, each apart from the others. `link` says what a one-time link is for (Task 4.8). `login-params` is counted since issue #309: it reads the table of administrators for any address. */
type Counted = 'login' | 'login-params' | 'setup' | 'accept' | 'reset' | 'invite' | 'reset-link' | 'link';

/** Whether a request may go on: five a minute for an address and a route, on the binding of the sign-in. */
async function limited(request: Request, env: Env, name: Counted): Promise<void> {
  if (!(await checkRate(env, 'LOGIN_LIMITER', rateKey(request, env, name)))) throw new Refusal(429, 'too-many');
}

/** The bot check of the sign-in, which carries a token (J.2): after the rate limit, and before anything else is read out of the body. */
async function human(request: Request, env: Env, token: unknown): Promise<void> {
  const checked = await verifyTurnstile(env, typeof token === 'string' ? token : '', clientIp(request));
  // With no secret the route stays closed and says so (Part 4): a missing setting answers 503 `not-configured`.
  if (!checked.ok) throw checked.reason === 'not-configured' ? new Refusal(503, 'not-configured') : new Refusal(403, 'bot');
}

/** The secret of sessions for a route. The router answers 503 before any handler runs without one; a handler asked without it refuses the same way, and never goes on. */
function secretOf(env: Env): string {
  const secret = sessionSecret(env);
  if (!secret) throw new Refusal(503, 'not-configured');
  return secret;
}

/** A text of the body, or 400: anything of another kind, or longer than the limit, is not a body the route reads. */
function text(value: unknown, limit: number): string {
  if (typeof value !== 'string' || value.length > limit) throw new Refusal(400, 'invalid-json');
  return value;
}

/** An email address in its shortest form: one `@`, a dot after it, no space, and none of the characters no link may hold. */
const ADDRESS_RE = /^[^\s@"<>`\\,;]+@[^\s@"<>`\\,;]+\.[^\s@"<>`\\,;]+$/;

/** An address as it is kept and looked up by: trimmed and in small letters, so that one address is one account. */
function emailOf(value: unknown): string {
  const email = text(value, 254).trim().toLowerCase();
  if (!ADDRESS_RE.test(email)) throw new Refusal(400, 'invalid-json');
  return email;
}

/** A key a browser derived is the base64 of 32 bytes. */
const KEY_SHAPE = /^[A-Za-z0-9+/]{43}=$/;

/** The three names that carry a new password (J.2), each as a browser sends it. Anything else is not a body the route reads. */
function passwordOf(body: Record<string, unknown>): NewPassword {
  const salt = text(body.salt, 200);
  const authKey = text(body.authKey, 200);
  if (!salt || !iterationsOk(body.iterations) || !KEY_SHAPE.test(authKey)) throw new Refusal(400, 'invalid-json');
  return { authHash: passwordHash(authKey), salt, iterations: body.iterations };
}

/** The token of a link as the body names it: a text of at most 200 characters. */
function tokenOf(body: Record<string, unknown>): string {
  const token = text(body.token, 200);
  if (!token) throw new Refusal(400, 'invalid-json');
  return token;
}

/** The hash a key is compared with when there is no administrator to compare it with, so that the work is the same. It is the hash of a text no browser derives. */
const NOBODY = passwordHash('a text that no browser derives a key from: the comparison of a sign-in that finds no account');

// ---------- Signing in and out ----------

/**
 * `GET /api/admin/login-params`: what a browser derives a key with. An administrator's own salt and the count their
 * password was derived with; for any other address, both drawn from the secret (`drawnParams`), of the same shape and
 * at the same cost, since the drawing is done for every address and used only where there is no row. The count drawn
 * is one of the counts rows hold, by the address, so an address that answers either may be an administrator or nobody:
 * the answer never says whether there is an administrator (issue #309). The call is counted as the sign-in's routes
 * are, five a minute for an address and apart, before the table is read.
 */
export async function loginParams(request: Request, env: Env): Promise<Response> {
  const secret = secretOf(env);
  await limited(request, env, 'login-params');
  const email = (new URL(request.url).searchParams.get('email') ?? '').trim().toLowerCase().slice(0, 254);
  const admin = email ? await db(env).one('SELECT kdf_salt, kdf_iterations FROM admins WHERE email = ?', email) : null;
  const drawn = drawnParams(secret, email);
  const salt = admin ? String(admin.kdf_salt) : drawn.salt;
  return json({ ok: true, salt, iterations: admin ? Number(admin.kdf_iterations) : drawn.iterations });
}

/**
 * `POST /api/admin/login`: checks the key a browser derived and signs the administrator in. One read and one comparison
 * of a hash, whatever the body holds, and one answer for everything that is not a sign-in. The session carries the
 * value of the administrator's way in as the row holds it (auth/way-in.ts); a value that cannot be read is none, and
 * nobody is signed in as that administrator.
 */
export async function login(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'login');
  await human(request, env, body.turnstileToken);
  // Nothing is said of the shape of the address or the key: any other answer than the one below would tell which part
  // was wrong, and whether an account exists.
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
  const key = typeof body.authKey === 'string' ? body.authKey : '';
  const admin = email ? await db(env).one('SELECT id, email, auth_hash, disabled_at, auth_changed_at FROM admins WHERE email = ?', email) : null;
  const ok = verifyPassword(admin?.auth_hash ?? NOBODY, key);
  const wayIn = typeof admin?.auth_changed_at === 'string' ? Date.parse(admin.auth_changed_at) : NaN;
  if (!admin || !ok || admin.disabled_at !== null || !Number.isFinite(wayIn)) return error(401, 'wrong-credentials');
  return json({ ok: true, admin: { id: admin.id, email: admin.email } }, 200, { 'Set-Cookie': sessionCookie(createSession(admin.id as string, secretOf(env), wayIn), sessionName(request)) });
}

/**
 * `POST /api/admin/logout`: clears the cookie, and ends every session of the administrator who asked, by writing a new
 * value of the way in. For nobody signed in it is no error, and a cookie that is gone stays gone.
 */
export async function logout(request: Request, env: Env): Promise<Response> {
  const me = await signedIn(request, env);
  if (me) await stampWayIn(env, me.id);
  return json({ ok: true }, 200, { 'Set-Cookie': clearedCookie(sessionName(request)) });
}

/** `GET /api/admin/session`: who is signed in, or 401 when nobody is. */
export async function session(request: Request, env: Env): Promise<Response> {
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  return json({ ok: true, authenticated: true, admin: { id: me.id, email: me.email } });
}

// ---------- The first administrator ----------

/**
 * `POST /api/admin/setup`: makes the first administrator and signs them in. It works only while no administrator
 * exists (409 `already-set-up`, whatever key is sent) and only with `ADMIN_SETUP_KEY`, compared in time that does not
 * depend on where two keys differ (403). With no key in the settings it stays closed (503).
 */
export async function setup(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'setup');
  const key = env.ADMIN_SETUP_KEY ?? '';
  // A missing setting never falls back to being open: with no key, no setup.
  if (!key) throw new Refusal(503, 'not-configured');
  const closed = (): Refusal => new Refusal(409, 'already-set-up');
  // An administrator exists: setup is over, whatever the key is, and the key is not compared.
  if ((await db(env).one('SELECT 1 FROM admins LIMIT 1')) !== null) throw closed();
  if (typeof body.setupKey !== 'string' || !timingSafeEqual(key, body.setupKey)) throw new Refusal(403, 'wrong-key');
  const email = emailOf(body.email);
  const password = passwordOf(body);
  const id = crypto.randomUUID();
  // The statement itself writes only while no administrator exists: two setups that cross make one. The moment is
  // stamped as the one the way in was last changed.
  const at = now();
  const written = await env.DB.prepare('INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM admins)')
    .bind(id, email, password.authHash, password.salt, password.iterations, at, at)
    .run();
  // Nothing was written: a setup that crossed this one made the first administrator a moment ago.
  if (written.meta.changes === 0) throw closed();
  // The session carries the value just stamped: no other change of this administrator's way in came before it.
  return json({ ok: true, admin: { id, email } }, 201, { 'Set-Cookie': sessionCookie(createSession(id, secretOf(env), Date.parse(at)), sessionName(request)) });
}

// ---------- The team ----------

/** `GET /api/admin/needs-setup`: true while no administrator exists (Task 4.8). Nothing else is said: not who, nor how many. */
export async function needsSetup(_request: Request, env: Env): Promise<Response> {
  const open = (await db(env).one('SELECT 1 FROM admins LIMIT 1')) === null;
  return json({ ok: true, setup: open });
}

/**
 * `POST /api/admin/team/link`: what a one-time link is for, which the page has to know before it derives a key,
 * since a key is derived with an address (Task 4.8). The token is in the body, never in an address a log keeps. The
 * answer names the address of a link that is still open, and spends nothing: the link is redeemed by its own route.
 * A link that is not one, was used or has expired answers 400 `invalid-link`, the same whatever was sent.
 */
export async function link(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'link');
  const token = tokenOf(body);
  const open = await db(env).one('SELECT kind, email, expires_at FROM one_time_links WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', tokenHash(token), now());
  if (!open || (open.kind !== 'invite' && open.kind !== 'reset')) throw new Refusal(400, 'invalid-link');
  return json({ ok: true, kind: open.kind, email: open.email, expiresAt: open.expires_at });
}

/** `GET /api/admin/team`: every administrator, and nothing about any password. */
export async function team(request: Request, env: Env): Promise<Response> {
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  const rows = await db(env).all('SELECT id, email, created_at, disabled_at FROM admins ORDER BY created_at, id');
  return json({ ok: true, admins: rows.map((one) => ({ id: one.id, email: one.email, createdAt: one.created_at, disabledAt: one.disabled_at ?? null })) });
}

/**
 * `POST /api/admin/team/invites`: a link that lasts 24 hours and makes whoever holds it an administrator with this address. The link is in the answer, to the administrator who asked.
 *
 * With `send: true` the link also goes by email, to the invited address alone (issue #253). `linkEmail` makes it (Task 4.2), never a subject or a body by hand, and it holds that link and no other. The answer says whether it went (`sent`), so the send is awaited: this is an administrator's answer, not a visitor's. A send that fails changes nothing else in the answer, and is one line in the log (`sendMail`). With no `RESEND_API_KEY` nothing is sent, and `sent` says so: the page then offers the owner's own mail program (Task 4.12). An invitation that is refused sends nothing.
 */
export async function invite(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'invite');
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  const email = emailOf(body.email);
  // The box of the team page: a boolean, or left out. Anything else is not a body the route reads.
  if (body.send !== undefined && typeof body.send !== 'boolean') throw new Refusal(400, 'invalid-json');
  // An address that has an account is not invited again: the link could never be used.
  if ((await db(env).one('SELECT 1 FROM admins WHERE email = ?', email)) !== null) throw new Refusal(409, 'already-admin');
  const link = await issueLink(env.DB, 'invite', email, null);
  const url = linkUrl(new URL(request.url).origin, 'invite', link.token);
  const sent = body.send === true ? await sendMail(env, { to: email, ...linkEmail(url, 'invite') }, INVITES, 'the invitation') : false;
  return json({ ok: true, url, expiresAt: link.expiresAt, sent }, 201);
}

/** `POST /api/admin/team/accept`: redeems an invitation. The link is the key: no session is needed. The new administrator is made and signed in. */
export async function acceptInvite(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'accept');
  const token = tokenOf(body);
  const password = passwordOf(body);
  const email = emailOf(body.email);
  const at = now();
  const link = await db(env).one("SELECT email FROM one_time_links WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? AND kind = 'invite'", tokenHash(token), at);
  // A link that is not one, was used or has expired is refused as the same thing.
  if (!link) throw new Refusal(400, 'invalid-link');
  // A key is derived with an address, as every key is. It has to be the one the link was made for, or no sign-in
  // could derive the same key again.
  if (email !== link.email) throw new Refusal(400, 'wrong-email');
  const outcome = await redeemInvite(env.DB, token, at, password);
  if (outcome === 'invalid-link') throw new Refusal(400, 'invalid-link');
  if (outcome === 'already-admin') throw new Refusal(409, 'already-admin');
  // The session carries the value the new administrator's row was made with.
  return json({ ok: true, admin: { id: outcome.id, email } }, 200, { 'Set-Cookie': sessionCookie(createSession(outcome.id, secretOf(env), Date.parse(at)), sessionName(request)) });
}

/** `POST /api/admin/team/:adminId/reset-links`: a link that lasts 15 minutes and sets a new password for that administrator. The link is in the answer, to the administrator who asked. */
export async function resetLink(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  await limited(request, env, 'reset-link');
  const other = await db(env).one('SELECT id, email FROM admins WHERE id = ?', params.adminId ?? '');
  if (!other) throw new Refusal(404, 'not-found');
  const link = await issueLink(env.DB, 'reset', String(other.email), String(other.id));
  return json({ ok: true, url: linkUrl(new URL(request.url).origin, 'reset', link.token), expiresAt: link.expiresAt }, 201);
}

/**
 * `POST /api/admin/team/reset`: redeems a reset link. The link is the key: no session is needed, and it signs nobody
 * in. The body names no address: the key belongs to the administrator the link was made for, who received it there.
 * The answer names that address. An invalid link answers the same thing whatever is sent with it.
 */
export async function resetPassword(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'reset');
  const password = passwordOf(body);
  const token = tokenOf(body);
  const outcome = await redeemReset(env.DB, token, now(), password);
  if (outcome === 'invalid-link') throw new Refusal(400, 'invalid-link');
  return json({ ok: true, email: outcome.email });
}

/**
 * `PATCH /api/admin/team/:adminId`: disables an administrator or enables them again. An administrator cannot disable
 * themselves (400 `not-self`). While they are disabled, their sessions are refused as they are. An enable writes a new
 * value of the way in, as a sign-out does (auth/way-in.ts), so every session they were issued before is nobody's for
 * good.
 */
export async function setDisabled(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const body = await readObject(request);
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  if (typeof body.disabled !== 'boolean') throw new Refusal(400, 'invalid-json');
  if (params.adminId === me.id) throw new Refusal(400, 'not-self');
  // A disable leaves the stamp of the way in as it is: it is not a moment the way in changed.
  if (body.disabled) {
    const written = await env.DB.prepare('UPDATE admins SET disabled_at = ? WHERE id = ?').bind(now(), params.adminId).run();
    // No row was matched: there is no administrator by that id.
    if (written.meta.changes === 0) throw new Refusal(404, 'not-found');
    return json({ ok: true });
  }
  // An enable writes a later value, as a sign-out does, in the statement that enables, and only where the row still
  // holds the value that was read (way-in.ts).
  const enabled = await restamp(env.DB, params.adminId ?? '', { set: 'disabled_at = NULL, auth_changed_at = ?', values: (stamp) => [stamp] });
  // No row was matched: there is no administrator by that id.
  if (!enabled) throw new Refusal(404, 'not-found');
  return json({ ok: true });
}
