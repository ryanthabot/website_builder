// The routes that keep the photos of a design (Task 4.4, J.1).
//
// The server stores what it is given and checks it. It never resizes: the browser does that (Task 3.5). The files go
// to the photo store under the key the nightly cleanup removes (`photoKey` in cleanup.ts), with the type in the row.
//
// A photo is read by its id alone, so an id is one design's alone: the browser makes it by chance, and the server
// refuses one that another design already holds. A private link is asked for whatever changes a photo, and a wrong or
// unknown one answers 404, as a missing route does. Nothing is written to the log here.
import { photoKey } from '../cleanup';
import { db, type Row } from '../db';
import type { Params } from '../router';
import { Refusal, json, secured, tokenHash } from '../security';
import { limited } from './designs';
import { MAX_PHOTOS } from './config';

/** The most bytes of a photo (J.1: over 4 MB is refused). */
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

/** The design a private link names, or 404 `not-found` as a missing route answers. */
async function designOf(env: Env, token: string): Promise<Row> {
  const row = await db(env).one('SELECT id FROM designs WHERE token_hash = ?', tokenHash(token));
  if (!row) throw new Refusal(404, 'not-found');
  return row;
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
 * and that no other design holds the id. The row is written before the file, and taken back if the store cannot take
 * the file, so no file is ever left that no row names. It answers 201 `{ ok, id, kind, width, height, bytes }`.
 */
export async function putPhoto(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  // Counted first, before the private link is looked up and before the body is read: a wrong link is counted too.
  await limited(request, env, 'photo');
  const design = await designOf(env, params.token ?? '');
  const id = params.photoId ?? '';
  const query = new URL(request.url).searchParams;
  const kind = query.get('kind') ?? '';
  if (!isKind(kind)) throw new Refusal(400, 'bad-request', { field: 'kind' });
  if (!isId(id)) throw new Refusal(400, 'bad-request', { field: 'photoId' });
  const width = sizeOf(query.get('width'), 'width');
  const height = sizeOf(query.get('height'), 'height');
  const bytes = await readBytes(request, PHOTO_LIMIT);
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  // The type must be one of the two, and the first bytes must show it: a file is refused, even when it says it is one.
  const shows = Object.hasOwn(FORMATS, type) ? FORMATS[type] : undefined;
  if (!shows || !shows(bytes)) throw new Refusal(415, 'wrong-type');
  const database = db(env);
  const holder = await database.one('SELECT design_id FROM photos WHERE id = ?', id);
  // An id is one design's alone: whoever else sends it, with or without a private link of their own, is refused.
  if (holder && holder.design_id !== design.id) throw new Refusal(409, 'taken');
  // The cap counts a photo once, with its two sizes: only a photo the design does not hold yet takes a place.
  const held = await database.one('SELECT 1 AS kept FROM photos WHERE design_id = ? AND id = ?', design.id, id);
  if (!held) {
    const count = await database.one('SELECT COUNT(DISTINCT id) AS photos FROM photos WHERE design_id = ?', design.id);
    if (Number(count?.photos ?? 0) >= MAX_PHOTOS) throw new Refusal(409, 'too-many');
  }
  const kept = await database.one('SELECT mime, width, height, bytes FROM photos WHERE design_id = ? AND id = ? AND kind = ?', design.id, id, kind);
  // The row first. A row of this design and size is changed in place, and never a row of another design. A new row can
  // still be refused by the index that keeps an id to one design, when another design wrote the same id a moment ago.
  if (kept) {
    await env.DB.prepare('UPDATE photos SET mime = ?, width = ?, height = ?, bytes = ? WHERE design_id = ? AND id = ? AND kind = ?').bind(type, width, height, bytes.byteLength, design.id, id, kind).run();
  } else {
    try {
      // The statement itself keeps an id to one design, in either size: it writes nothing when a row of the id already
      // belongs to another design, as two requests that cross each find none a moment before.
      const written = await env.DB.prepare(
        'INSERT INTO photos (id, design_id, kind, mime, width, height, bytes, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM photos WHERE id = ? AND design_id <> ?)',
      )
        .bind(id, design.id, kind, type, width, height, bytes.byteLength, new Date().toISOString(), id, design.id)
        .run();
      if (written.meta.changes === 0) throw new Refusal(409, 'taken');
    } catch (failure) {
      if (failure instanceof Refusal) throw failure;
      const holderNow = await database.one('SELECT design_id FROM photos WHERE id = ?', id);
      if (holderNow && holderNow.design_id !== design.id) throw new Refusal(409, 'taken');
      throw failure;
    }
  }
  try {
    await env.PHOTOS.put(photoKey(design.id as string, id, kind), bytes, { httpMetadata: { contentType: type } });
  } catch (failure) {
    // The store could not take the file: the row is put back as it was, or taken away, so no row names a file that is not.
    if (kept) {
      await env.DB.prepare('UPDATE photos SET mime = ?, width = ?, height = ?, bytes = ? WHERE design_id = ? AND id = ? AND kind = ?').bind(kept.mime, kept.width, kept.height, kept.bytes, design.id, id, kind).run();
    } else {
      await env.DB.prepare('DELETE FROM photos WHERE design_id = ? AND id = ? AND kind = ?').bind(design.id, id, kind).run();
    }
    throw failure;
  }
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
  const row = await db(env).one('SELECT design_id, mime FROM photos WHERE id = ? AND kind = ?', id, kind);
  if (!row) throw new Refusal(404, 'not-found');
  const file = await env.PHOTOS.get(photoKey(row.design_id as string, id, kind));
  // A row without its file is not a photo a visitor can see.
  if (!file) throw new Refusal(404, 'not-found');
  // Kept for a year where it is read once: the id is never given to another photo, so the file never changes under it.
  return secured(new Response(file.body, { status: 200, headers: { 'Content-Type': String(row.mime), 'Cache-Control': 'public, max-age=31536000, immutable' } }));
}

/** `DELETE /api/designs/:token/photos/:photoId`: removes both sizes of a photo, the files and the rows, behind the rate limit. A photo that is not there is no error. */
export async function deletePhoto(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  // Counted first, before the private link is looked up: a wrong link is counted too.
  await limited(request, env, 'photo');
  const design = await designOf(env, params.token ?? '');
  const id = params.photoId ?? '';
  // Only the private link of the design that holds the photo can name it here, and an id of another shape names nothing.
  if (!isId(id)) return json({ ok: true });
  // The files first, then the rows, as the cleanup does: a store that cannot remove leaves the rows to be tried again.
  await env.PHOTOS.delete([photoKey(design.id as string, id, 'master'), photoKey(design.id as string, id, 'thumb')]);
  await env.DB.prepare('DELETE FROM photos WHERE design_id = ? AND id = ?').bind(design.id, id).run();
  return json({ ok: true });
}
