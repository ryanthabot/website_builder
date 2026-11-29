// The routes of the conversation and of the approve step (Task 4.5, J.1).
//
// The private link is the only key of both: whoever holds it writes as `client`, and approves. No route of the admin
// sets a design to `approved` (J.2 refuses it to `PATCH`), so only the client's own action does.
//
// The order of checks is the one of Part 4, on both routes: the body (the router refuses one that declares more than
// the limit, and `readJson` counts the rest), the site (the router), the rate limit, then the content. Neither route
// carries a bot token, as J.1 says of a route that can only change a design made behind the bot check. A body that is
// not JSON, or not one object, is refused before anything else is read out of it, so no body makes a route answer
// 500. A refusal stores nothing.
//
// Nothing is written to the log here. A private link's path holds its token, and the database holds the hash of it.
import type { Design } from '../../site/spec/design';
import { db, type Row } from '../db';
import type { Params } from '../router';
import { BODY_LIMIT, Refusal, json, readJson, tokenHash } from '../security';
import { MESSAGE_CAP } from './config';
import { limited } from './designs';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const now = (): string => new Date().toISOString();

/** The most characters a message holds (J.1: 1 to 4,000). */
export const MESSAGE_LIMIT = 4000;
/** The most messages one design holds (J.1): `config.ts` keeps the number, beside the other caps, as the routes of a save read it too. */
export { MESSAGE_CAP };

/** The body as both routes read it: one JSON object, or 400 `invalid-json`. */
async function readObject(request: Request): Promise<Record<string, unknown>> {
  const body = await readJson(request, BODY_LIMIT);
  if (!isObject(body)) throw new Refusal(400, 'invalid-json');
  return body;
}

/** The row of the design a private link names. A wrong or unknown link answers 404, as a missing route does. */
async function byToken(env: Env, token: string): Promise<Row> {
  const row = await db(env).one('SELECT id, status, current_version FROM designs WHERE token_hash = ?', tokenHash(token));
  if (!row) throw new Refusal(404, 'not-found');
  return row;
}

/** The text of a message, trimmed: 1 to `MESSAGE_LIMIT` characters. Anything else is not a body the route reads. */
function messageText(value: unknown): string {
  if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');
  const text = value.trim();
  if (!text || text.length > MESSAGE_LIMIT) throw new Refusal(400, 'invalid-json');
  return text;
}

/** A section a message points at: left out and null read as none. Anything but a text is not a body the route reads. */
function sectionOf(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');
  return value;
}

/**
 * Whether the design holds a section with this id: the one its current version was saved with. A message can point at
 * a section of the design only, so a name the design does not hold is not a body the route reads.
 */
async function needsSection(env: Env, designId: unknown, sectionId: string): Promise<void> {
  const current = await db(env).one('SELECT design_json FROM versions WHERE design_id = ? AND number = (SELECT current_version FROM designs WHERE id = ?)', designId, designId);
  const held: string[] = current ? (JSON.parse(current.design_json as string) as Design).sections.map((section) => section.id) : [];
  if (!held.includes(sectionId)) throw new Refusal(400, 'invalid-json');
}

/**
 * `POST /api/designs/:token/messages`: stores a message by the client, for the client to see, tied to the version
 * that is current and, when the body names one, to a section of that version. The message is written in one statement
 * that reads the design's own row, so a design that is gone by then gets no message. The same statement counts the
 * design's messages and writes nothing at the cap (`MESSAGE_CAP`), so two messages that cross cannot both take the
 * last place. When nothing is written, a design that is still there answers 429 `too-many` and a gone one 404.
 */
export async function postMessage(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'message');
  const row = await byToken(env, params.token ?? '');
  const text = messageText(body.body);
  const sectionId = sectionOf(body.sectionId);
  if (sectionId !== null) await needsSection(env, row.id, sectionId);
  const id = crypto.randomUUID();
  const at = now();
  const stored = await env.DB.prepare(
    "INSERT INTO messages (id, design_id, author_role, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'client', 'client', ?, current_version, ?, ? FROM designs WHERE id = ? AND (SELECT COUNT(*) FROM messages WHERE design_id = designs.id) < ?",
  )
    .bind(id, sectionId, text, at, row.id, MESSAGE_CAP)
    .run();
  if (stored.meta.changes === 0) {
    // Nothing was written. A design that is gone, as the cleanup takes a draft a moment after this read it, is nobody's.
    if ((await db(env).one('SELECT 1 FROM designs WHERE id = ?', row.id)) === null) throw new Refusal(404, 'not-found');
    // The design holds its 200 messages already.
    throw new Refusal(429, 'too-many');
  }
  return json({ ok: true, id, createdAt: at }, 201);
}

/** 409 `not-current`: the version the client names is not the design's current one. */
const notCurrent = (): Refusal => new Refusal(409, 'not-current');

/** 409 `not-draft`: the design is in another state than the route needs, here a draft that was never sent. */
const notDraft = (): Refusal => new Refusal(409, 'not-draft');

/** The number of a version as the body names it: a whole number from 1 that a number can hold exactly. Anything else is not a body the route reads. */
function versionOf(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Refusal(400, 'invalid-json');
  return value;
}

/**
 * `POST /api/designs/:token/approve`: the client approves the current version of a design that was sent. Needed: the
 * current version number (409 `not-current`), both confirmations (400 `not-confirmed`), and no draft (409 `not-draft`).
 *
 * The status, the version, the time and the message are written in one transaction, by two statements that each ask
 * whether the version is still the current one and is not approved already. So a version that moved on between the
 * read and the write is not approved, and a version approved a second time writes nothing. An approval is not a
 * change to the design: the time of the last change stays.
 */
export async function approveDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'approve');
  const version = versionOf(body.version);
  if (body.confirmFacts !== true || body.confirmPhotos !== true) throw new Refusal(400, 'not-confirmed');
  const row = await byToken(env, params.token ?? '');
  // Only a design that was sent can be approved: a draft is not before the owner yet.
  if (row.status === 'draft') throw notDraft();
  if (Number(row.current_version) !== version) throw notCurrent();
  const id = row.id;
  const at = now();
  const same = "id = ? AND current_version = ? AND status <> 'approved'";
  const written = await env.DB.batch([
    env.DB.prepare(`INSERT INTO messages (id, design_id, author_role, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'client', 'client', NULL, current_version, ?, ? FROM designs WHERE ${same}`).bind(
      crypto.randomUUID(),
      `The client approved version ${version}.`,
      at,
      id,
      version,
    ),
    env.DB.prepare(`UPDATE designs SET status = 'approved', approved_version = ?, approved_at = ? WHERE ${same}`).bind(version, at, id, version),
  ]);
  if (!(Number(written[1]?.meta.changes) > 0)) {
    // Nothing was written: the design is gone, it moved on to another version, or this version is approved already.
    const again = await db(env).one('SELECT current_version FROM designs WHERE id = ?', id);
    if (!again) throw new Refusal(404, 'not-found');
    if (Number(again.current_version) !== version) throw notCurrent();
  }
  return json({ ok: true, version });
}
