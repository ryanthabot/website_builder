// The routes that keep the photos of a design (Task 4.4, J.1).
//
// The server stores what it is given and checks it. It never resizes: the browser does that (Task 3.5). The files go
// to the photo store under the key the nightly cleanup removes (`photoKey` in cleanup.ts), with the type in the row.
//
// A photo is read by its id alone, so an id is one design's alone: the browser makes it by chance, and the server
// refuses one that another design already holds. A photo is never replaced under its id either, since the file is read
// as if it never changed; and a size that was stored stays taken for its design's life, a delete only giving its place
// back. A private link is asked for whatever changes a photo, and a wrong or unknown one answers 404, as a missing
// route does. Nothing is written to the log here.
//
// The bounds of issue #213 are kept here: a thumb is small, the upload of a photo is counted at sixty a minute under a
// name of its own, a design takes 60 uploads in its life, and the photo store takes 1 GB a day over the whole service.
// The two counts are written only after a file is stored, each by one statement, so a refused upload spends nothing.
import { photoKey } from '../cleanup';
import { db, type Row } from '../db';
import type { Params } from '../router';
import { Refusal, json, secured, tokenHash } from '../security';
import { limited } from './designs';
import { DAILY_PHOTO_BYTES, MAX_PHOTOS, MAX_UPLOADS, THUMB_LIMIT } from './config';

/** The most bytes of a master (J.1: over 4 MB is refused). A thumb has the smaller `THUMB_LIMIT`. */
export const PHOTO_LIMIT = 4 * 1024 * 1024;
/** The two sizes a photo is kept in. */
const KINDS = ['master', 'thumb'] as const;
type Kind = (typeof KINDS)[number];
/** An id the browser made: letters, digits, a dash or an underscore, at most 64 of them. It is written into a key and a path. */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** The widest or tallest a photo may say it is. */
const LARGEST = 8000;

const isKind = (value: string): value is Kind => (KINDS as readonly string[]).includes(value);
const isId = (value: string): boolean => ID_RE.test(value);

const text = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
/** A WebP file starts with `RIFF` and says `WEBP` at its eighth byte; a JPEG one starts with its marker. */
const isWebp = (bytes: Uint8Array): boolean => bytes.length >= 12 && text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP';
const isJpeg = (bytes: Uint8Array): boolean => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
/** What a content type allows: the format its first bytes must show. */
const FORMATS: Record<string, (bytes: Uint8Array) => boolean> = { 'image/webp': isWebp, 'image/jpeg': isJpeg };

/**
 * The bytes of a body, counted as they are read: over `limit` they refuse with 413 `too-large`, and a body that is
 * missing or empty with 400 `bad-request`. A body that fails while it is read is a body that cannot be read: 400 too.
 */
async function readBytes(request: Request, limit: number): Promise<Uint8Array> {
  if (!request.body) throw new Refusal(400, 'bad-request');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Refusal(413, 'too-large');
      }
      chunks.push(value);
    }
  } catch (failure) {
    if (failure instanceof Refusal) throw failure;
    throw new Refusal(400, 'bad-request');
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  if (size === 0) throw new Refusal(400, 'bad-request');
  return bytes;
}

/** The design a private link names, with how many uploads it has taken, or 404 `not-found` as a missing route answers. */
async function designOf(env: Env, token: string): Promise<Row> {
  const row = await db(env).one('SELECT id, photo_uploads FROM designs WHERE token_hash = ?', tokenHash(token));
  if (!row) throw new Refusal(404, 'not-found');
  return row;
}

/** The day in UTC, as the row of a day is named. */
const today = (): string => new Date().toISOString().slice(0, 10);

/** The day before `day`. */
const dayBefore = (day: string): string => new Date(Date.parse(`${day}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);

/** The last day whose earlier rows were swept, so that the sweep runs once a day and not on every upload. */
let swept = '';

/**
 * What a day has taken of the photo store, or 0 when the day has no row. The rows of the days before yesterday are
 * swept here, once a day: a sweep that fails loses nothing, as they are few.
 */
async function dayBytes(env: Env, day: string): Promise<number> {
  const bytes = Number((await db(env).one('SELECT bytes FROM photo_days WHERE day = ?', day))?.bytes ?? 0);
  if (swept !== day) {
    swept = day;
    await env.DB.prepare('DELETE FROM photo_days WHERE day < ?').bind(dayBefore(day)).run().catch(() => undefined);
  }
  return bytes;
}

/** The refusal of an upload the day has no room for: 429 `too-many`, and how many seconds there are to the next day in UTC. */
function dayFull(): Refusal {
  const now = new Date();
  return new Refusal(429, 'too-many', {}, { 'Retry-After': String(Math.max(0, Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime()) / 1000))) });
}

/**
 * Counts an upload whose file is stored: in the day, and in the design's life. Each count is one statement that writes
 * only when there is room, so two uploads that cross cannot both take the last of it. Where there is no room, or when
 * the database fails, what was stored is taken back, the file and its row, so nothing of the upload is left; and when
 * the day had already taken its bytes and the design's count was not written, for want of room or by a failure, the day
 * gives them back. So the two counts end together or not at all, save when the Worker itself stops between them: the day
 * is then counted and the design is not, by one upload at most, and the stored file stays. A refusal is 429 `too-many`.
 */
async function counted(env: Env, design: Row, id: string, kind: string, day: string, size: number): Promise<void> {
  let taken = false;
  try {
    const took = await env.DB
      .prepare('INSERT INTO photo_days (day, bytes) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET bytes = bytes + excluded.bytes WHERE photo_days.bytes + excluded.bytes <= ? RETURNING bytes')
      .bind(day, size, DAILY_PHOTO_BYTES)
      .first();
    if (!took) throw dayFull();
    taken = true;
    const place = await env.DB.prepare('UPDATE designs SET photo_uploads = photo_uploads + 1 WHERE id = ? AND photo_uploads < ?').bind(design.id, MAX_UPLOADS).run();
    if (place.meta.changes === 0) throw new Refusal(429, 'too-many');
  } catch (failure) {
    if (taken) await env.DB.prepare('UPDATE photo_days SET bytes = bytes - ? WHERE day = ?').bind(size, day).run().catch(() => undefined);
    await env.PHOTOS.delete(photoKey(design.id as string, id, kind));
    await env.DB.prepare('DELETE FROM photos WHERE design_id = ? AND id = ? AND kind = ?').bind(design.id, id, kind).run();
    throw failure;
  }
}

/** A whole number from 1 to `LARGEST`, as the query gives it, or 400 `bad-request`. */
function sizeOf(value: string | null, name: string): number {
  const size = Number(value);
  if (value === null || !Number.isInteger(size) || size < 1 || size > LARGEST) throw new Refusal(400, 'bad-request', { field: name });
  return size;
}

/**
 * `PUT /api/designs/:token/photos/:photoId?kind=master|thumb&width=…&height=…`: stores one size of a photo, after
 * the rate limit, and after checking the id, the size, the type and the first bytes, the cap of photos a design holds,
 * and that the id is nobody's, in this size. The row is written before the file, and taken back if the store cannot take
 * the file, so no file is ever left that no row names. It answers 201 `{ ok, id, kind, width, height, bytes }`.
 *
 * A thumb may have 300 KB and a master 4 MB. An id and kind that is stored is never replaced: the browser is told the
 * file never changes under its address, so it answers 409 `taken`, whoever sends it. The day of the photo store and the
 * uploads of the design are read before the body is read, so that one with no room costs nothing more, and are written
 * only after the file is stored.
 */
export async function putPhoto(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  // Counted first, before the private link is looked up and before the body is read: a wrong link is counted too.
  await limited(request, env, 'upload');
  const design = await designOf(env, params.token ?? '');
  const id = params.photoId ?? '';
  const query = new URL(request.url).searchParams;
  const kind = query.get('kind') ?? '';
  if (!isKind(kind)) throw new Refusal(400, 'bad-request', { field: 'kind' });
  if (!isId(id)) throw new Refusal(400, 'bad-request', { field: 'photoId' });
  const width = sizeOf(query.get('width'), 'width');
  const height = sizeOf(query.get('height'), 'height');
  const database = db(env);
  const holder = await database.one('SELECT design_id FROM photos WHERE id = ?', id);
  // An id is one design's alone: whoever else sends it, with or without a private link of their own, is refused.
  if (holder && holder.design_id !== design.id) throw new Refusal(409, 'taken');
  // A photo is never replaced under its id: a size that is stored is taken, by the design that holds it too. The file
  // is read as if it never changed, so it never does. The other size of the id is still the design's to add.
  const stored = await database.one('SELECT 1 AS kept FROM photos WHERE id = ? AND kind = ?', id, kind);
  if (stored) throw new Refusal(409, 'taken');
  // The day of the photo store and the uploads of the design's life are read before the body is: one with no room left
  // is refused before a byte of it is read, and so is one whose declared length is more than the day has left. They are
  // written only after the file is stored.
  const day = today();
  if (Number(design.photo_uploads ?? 0) >= MAX_UPLOADS) throw new Refusal(429, 'too-many');
  const room = DAILY_PHOTO_BYTES - (await dayBytes(env, day));
  const declared = Number(request.headers.get('Content-Length'));
  if (room <= 0 || declared > room) throw dayFull();
  const bytes = await readBytes(request, kind === 'thumb' ? THUMB_LIMIT : PHOTO_LIMIT);
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  // The type must be one of the two, and the first bytes must show it: a file is refused, even when it says it is one.
  const shows = Object.hasOwn(FORMATS, type) ? FORMATS[type] : undefined;
  if (!shows || !shows(bytes)) throw new Refusal(415, 'wrong-type');
  // The cap counts a photo once, with its two sizes, that is still held: only a photo the design does not hold takes a place.
  const held = await database.one('SELECT 1 AS kept FROM photos WHERE design_id = ? AND id = ? AND removed_at IS NULL', design.id, id);
  if (!held) {
    const count = await database.one('SELECT COUNT(DISTINCT id) AS photos FROM photos WHERE design_id = ? AND removed_at IS NULL', design.id);
    if (Number(count?.photos ?? 0) >= MAX_PHOTOS) throw new Refusal(409, 'too-many');
  }
  // The row first. The statement itself keeps an id to one design, in either size, and a size of an id to one row: it
  // writes nothing when a row of the id already belongs to another design, or a row of this size was ever stored by
  // anyone, as two requests that cross each find none a moment before. Either way the upload is taken, never a 500.
  try {
    const written = await env.DB.prepare(
      'INSERT INTO photos (id, design_id, kind, mime, width, height, bytes, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM photos WHERE id = ? AND design_id <> ?) AND NOT EXISTS (SELECT 1 FROM photos WHERE id = ? AND kind = ?)',
    )
      .bind(id, design.id, kind, type, width, height, bytes.byteLength, new Date().toISOString(), id, design.id, id, kind)
      .run();
    if (written.meta.changes === 0) throw new Refusal(409, 'taken');
  } catch (failure) {
    if (failure instanceof Refusal) throw failure;
    const holderNow = await database.one('SELECT design_id FROM photos WHERE id = ?', id);
    if (holderNow && holderNow.design_id !== design.id) throw new Refusal(409, 'taken');
    throw failure;
  }
  try {
    await env.PHOTOS.put(photoKey(design.id as string, id, kind), bytes, { httpMetadata: { contentType: type } });
  } catch (failure) {
    // The store could not take the file: the row written first is taken away, so no row names a file that is not.
    await env.DB.prepare('DELETE FROM photos WHERE design_id = ? AND id = ? AND kind = ?').bind(design.id, id, kind).run();
    throw failure;
  }
  // Stored. Now, and only now, the upload is counted.
  await counted(env, design, id, kind, day, bytes.byteLength);
  return json({ ok: true, id, kind, width, height, bytes: bytes.byteLength }, 201);
}

/**
 * `GET /api/photos/:photoId/:kind`: the file, public by its unguessable id and cached for a year. An id that is not
 * a photo's, or that no photo has, answers 404 as a missing route does.
 */
export async function getPhoto(_request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const id = params.photoId ?? '';
  const kind = params.kind ?? '';
  if (!isKind(kind) || !isId(id)) throw new Refusal(404, 'not-found');
  const row = await db(env).one('SELECT design_id, mime FROM photos WHERE id = ? AND kind = ? AND removed_at IS NULL', id, kind);
  if (!row) throw new Refusal(404, 'not-found');
  const file = await env.PHOTOS.get(photoKey(row.design_id as string, id, kind));
  // A row without its file is not a photo a visitor can see.
  if (!file) throw new Refusal(404, 'not-found');
  // Kept for a year where it is read once: the id is never given to another photo, a photo is never replaced under its
  // id, and a size that was stored is never stored again under it, so the file never changes there.
  return secured(new Response(file.body, { status: 200, headers: { 'Content-Type': String(row.mime), 'Cache-Control': 'public, max-age=31536000, immutable' } }));
}

/**
 * `DELETE /api/designs/:token/photos/:photoId`: removes both sizes of a photo and its files, behind the rate limit. A
 * photo that is not there is no error. The rows stay, marked as removed: the id and each size stay taken for the design's
 * life, so nothing is ever stored again under an address the browser read as immutable.
 */
export async function deletePhoto(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  // Counted first, before the private link is looked up: a wrong link is counted too.
  await limited(request, env, 'photo');
  const design = await designOf(env, params.token ?? '');
  const id = params.photoId ?? '';
  // Only the private link of the design that holds the photo can name it here, and an id of another shape names nothing.
  if (!isId(id)) return json({ ok: true });
  // The files first, then the rows, as the cleanup does: a store that cannot remove leaves the photo to be tried again.
  await env.PHOTOS.delete([photoKey(design.id as string, id, 'master'), photoKey(design.id as string, id, 'thumb')]);
  await env.DB.prepare('UPDATE photos SET removed_at = ? WHERE design_id = ? AND id = ? AND removed_at IS NULL').bind(new Date().toISOString(), design.id, id).run();
  return json({ ok: true });
}
