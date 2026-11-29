// The routes of the admin panel that read and change the designs (Task 4.7, J.2), from the overview to the record of
// a download. The sign-in and the team are Task 4.6's; the export and the delete are Task 4.13's.
//
// The order of checks is the one of Part 4, on every route: the body (the router refuses one that declares more than
// the limit, and `readJson` counts the rest), the site (the router, for every method under `/api/admin/`, and `guard`
// again here), then the session, then the content. A body that is not JSON, or not one object, is refused with 400
// `invalid-json` and never a 500. A refusal stores nothing.
//
// Who acts is the administrator the session names, read from the cookie and never from the body. What is acted on is
// a design found by its id in the database: nothing of the request names a file or a path. A parameter and a search
// term are bound, never pasted into the SQL.
//
// Nothing is written to the log here. A private link's path holds its token, and the database holds the hash of it,
// and a copy sealed under the session secret that only the panel reads back (auth/sealing.ts).
import type { Design } from '../../site/spec/design';
import { signedIn, sessionSecret, type AdminRow } from '../auth';
import { unseal } from '../auth/sealing';
import { storesOf } from '../cleanup';
import { db, type Row } from '../db';
import { eraseDesign } from '../erase';
import type { Params } from '../router';
import { BODY_LIMIT, Refusal, json, readJson, sameOrigin } from '../security';
import { MAX_DESIGN_BYTES, MAX_VERSIONS } from './config';
import { checkBody } from './designs';
import { MESSAGE_CAP, MESSAGE_LIMIT } from './review';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const now = (): string => new Date().toISOString();
const invalid = (): Refusal => new Refusal(400, 'invalid-json');
/** The bytes of a text as it is stored, in UTF-8. */
const bytesOf = (text: string): number => new TextEncoder().encode(text).byteLength;
const numberOf = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

/** The statuses an inbox filters by (Appendix I). */
const STATUSES = ['new', 'in_review', 'changes_requested', 'approved'] as const;
/** The paid statuses, which a human sets by hand: unpaid, deposit paid, paid. */
const PAID_STATUSES = ['unpaid', 'deposit', 'paid'] as const;
/** How many designs a page of the inbox holds, and how many the overview names as the newest (J.2). */
const PAGE_SIZE = 50;
const RECENT = 10;
/** The most characters a search term and a note have (J.2: a note is 1 to 500). */
const SEARCH_LIMIT = 200;
const NOTE_LIMIT = 500;

// ---------- Reading a request ----------

/** The body as these routes read it: one JSON object, or 400 `invalid-json`. */
async function readObject(request: Request): Promise<Record<string, unknown>> {
  const body = await readJson(request, BODY_LIMIT);
  if (!isObject(body)) throw new Refusal(400, 'invalid-json');
  return body;
}

/**
 * The administrator a request is signed in as, or a refusal. The router already refused another site and a missing
 * secret; a route asked in another way refuses the same, and never goes on: without a session it answers 401.
 */
async function guard(request: Request, env: Env): Promise<AdminRow> {
  if (!sameOrigin(request)) throw new Refusal(403, 'cross-origin');
  const me = await signedIn(request, env);
  if (!me) throw new Refusal(401, 'unauthorized');
  return me;
}

/** The row of the design an id names, found in the database. A wrong or unknown id answers 404, as a missing route does. */
async function byId(env: Env, id: string): Promise<DesignRow> {
  const row = await db(env).one('SELECT * FROM designs WHERE id = ?', id);
  if (!row) throw new Refusal(404, 'not-found');
  return row as DesignRow;
}

/** A number a body names: a whole number from 1 that a number can hold exactly. Anything else is not a body the route reads. */
function versionOf(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw invalid();
  return value;
}

type DesignRow = Row & {
  id: string;
  status: string;
  paid_status: string;
  industry: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  contact_json: string | null;
  current_version: number;
  approved_version: number | null;
  approved_at: string | null;
  download_count: number;
  downloaded_at: string | null;
  downloaded_version: number | null;
  token_sealed: string | null;
};

// ---------- The rows ----------

/** What a summary of a design names, as `GET /api/designs/:token` does (J.1). */
const summaryOf = (row: DesignRow): Record<string, unknown> => ({
  id: row.id,
  status: row.status,
  currentVersion: Number(row.current_version),
  approvedVersion: numberOf(row.approved_version),
  approvedAt: row.approved_at ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  submittedAt: row.submitted_at ?? null,
  industry: row.industry ?? null,
});

type VersionRow = Row & { number: number; design_json: string; content_json: string; author_role: string; note: string | null; created_at: string };

/** One version as the pages name it. */
const versionOfRow = (row: VersionRow): Record<string, unknown> => ({
  number: Number(row.number),
  design: JSON.parse(row.design_json),
  content: JSON.parse(row.content_json),
  authorRole: row.author_role,
  note: row.note,
  createdAt: row.created_at,
});

type MessageRow = Row & { id: string; author_role: string; visibility: string; section_id: string | null; version_number: number | null; body: string; created_at: string };

/** One message with who may see it: the panel shows the team's notes, the client's page does not. */
const messageOf = (row: MessageRow): Record<string, unknown> => ({
  id: row.id,
  authorRole: row.author_role,
  visibility: row.visibility,
  sectionId: row.section_id ?? null,
  versionNumber: numberOf(row.version_number),
  body: row.body,
  createdAt: row.created_at,
});

/**
 * A row of the inbox and of the overview's newest (J.2). The contact details are read out of the JSON they are stored
 * in, by the database; the theme and the count of sections out of the version that is current. Only a design that was
 * sent is listed: a draft is not before the owner yet, and has no contact details.
 */
const LISTED = 'FROM designs d JOIN versions v ON v.design_id = d.id AND v.number = d.current_version WHERE d.submitted_at IS NOT NULL';
const COLUMNS = `SELECT d.id, d.status, d.paid_status, d.industry, d.created_at, d.submitted_at, d.current_version, d.approved_version, d.download_count,
  COALESCE(json_extract(d.contact_json, '$.name'), '') AS contact_name,
  COALESCE(json_extract(d.contact_json, '$.email'), '') AS email,
  COALESCE(json_extract(d.contact_json, '$.businessName'), json_extract(v.content_json, '$.site.businessName'), '') AS business_name,
  COALESCE(json_extract(d.contact_json, '$.town'), '') AS town,
  COALESCE(json_extract(v.design_json, '$.theme'), '') AS theme,
  COALESCE(json_array_length(v.design_json, '$.sections'), 0) AS section_count`;

type ListRow = Row & { id: string; status: string; paid_status: string; industry: string | null; created_at: string; submitted_at: string; current_version: number; approved_version: number | null; download_count: number; contact_name: string; email: string; business_name: string; town: string; theme: string; section_count: number };

/** A row as J.2 names it. */
const rowOf = (row: ListRow): Record<string, unknown> => ({
  id: row.id,
  businessName: row.business_name,
  contactName: row.contact_name,
  email: row.email,
  town: row.town,
  industry: row.industry ?? null,
  theme: row.theme,
  status: row.status,
  paidStatus: row.paid_status,
  currentVersion: Number(row.current_version),
  approvedVersion: numberOf(row.approved_version),
  createdAt: row.created_at,
  submittedAt: row.submitted_at,
  downloadCount: Number(row.download_count),
  sectionCount: Number(row.section_count),
});

/**
 * Where a search term is looked for: the id, the contact name, the email and the business name. The term is bound and
 * found as it was typed (`instr`): no character of it is a wildcard, and none is pasted into the SQL.
 */
const SEARCH = "(instr(d.id, ?) > 0 OR instr(lower(COALESCE(json_extract(d.contact_json, '$.name'), '')), lower(?)) > 0 OR instr(lower(COALESCE(json_extract(d.contact_json, '$.email'), '')), lower(?)) > 0 OR instr(lower(COALESCE(json_extract(d.contact_json, '$.businessName'), '')), lower(?)) > 0)";

// ---------- The routes ----------

/** `GET /api/admin/overview`: the counts of the sent designs by status, the approved ones never downloaded, and the ten newest. */
export async function overview(request: Request, env: Env): Promise<Response> {
  await guard(request, env);
  const counted = await db(env).one(
    "SELECT COALESCE(SUM(status = 'new'), 0) AS new_count, COALESCE(SUM(status = 'in_review'), 0) AS in_review_count, COALESCE(SUM(status = 'changes_requested'), 0) AS changes_requested_count, COALESCE(SUM(status = 'approved'), 0) AS approved_count, COALESCE(SUM(status = 'approved' AND download_count = 0), 0) AS not_downloaded_count FROM designs WHERE submitted_at IS NOT NULL",
  );
  const recent = await db(env).all(`${COLUMNS} ${LISTED} ORDER BY d.submitted_at DESC, d.id DESC LIMIT ${RECENT}`);
  return json({
    ok: true,
    counts: { new: Number(counted?.new_count ?? 0), inReview: Number(counted?.in_review_count ?? 0), changesRequested: Number(counted?.changes_requested_count ?? 0), approved: Number(counted?.approved_count ?? 0), notDownloaded: Number(counted?.not_downloaded_count ?? 0) },
    recent: recent.map((one) => rowOf(one as ListRow)),
  });
}

/** `GET /api/admin/designs?status=&q=&page=`: the inbox, 50 to a page, newest first, with a status and a search term as the query names them. */
export async function listDesigns(request: Request, env: Env): Promise<Response> {
  await guard(request, env);
  const query = new URL(request.url).searchParams;
  const status = query.get('status');
  const term = (query.get('q') ?? '').trim().slice(0, SEARCH_LIMIT);
  const page = query.get('page');
  if (status !== null && !(STATUSES as readonly string[]).includes(status)) throw invalid();
  if (page !== null && !/^[1-9]\d{0,6}$/.test(page)) throw invalid();
  const where: string[] = [];
  const values: unknown[] = [];
  if (status !== null) {
    where.push('d.status = ?');
    values.push(status);
  }
  if (term !== '') {
    where.push(SEARCH);
    values.push(term, term, term, term);
  }
  const conditions = where.length ? ` AND ${where.join(' AND ')}` : '';
  const counted = await db(env).one(`SELECT COUNT(*) AS count FROM designs d WHERE d.submitted_at IS NOT NULL${conditions}`, ...values);
  const total = Number(counted?.count ?? 0);
  const number = page === null ? 1 : Number(page);
  const rows = await db(env).all(`${COLUMNS} ${LISTED}${conditions} ORDER BY d.submitted_at DESC, d.id DESC LIMIT ${PAGE_SIZE} OFFSET ${(number - 1) * PAGE_SIZE}`, ...values);
  return json({ ok: true, designs: rows.map((one) => rowOf(one as ListRow)), page: number, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
}

/** `GET /api/admin/designs/:id`, and the same with `?version=N` as `current`: everything the owner needs, the team's notes, and the client's link. */
export async function getAdminDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  await guard(request, env);
  const row = await byId(env, params.id ?? '');
  const asked = new URL(request.url).searchParams.get('version');
  if (asked !== null && !/^[1-9]\d{0,9}$/.test(asked)) throw invalid();
  const database = db(env);
  const versions = (await database.all('SELECT number, design_json, content_json, author_role, note, created_at FROM versions WHERE design_id = ? ORDER BY number', row.id)).map((one) => versionOfRow(one as VersionRow));
  const number = asked === null ? Number(row.current_version) : Number(asked);
  const current = versions.find((one) => one.number === number);
  // A version the design does not hold is not there, as a design that is not is.
  if (!current) throw new Refusal(404, 'not-found');
  const messages = await database.all('SELECT id, author_role, visibility, section_id, version_number, body, created_at FROM messages WHERE design_id = ? ORDER BY created_at, rowid', row.id);
  const photos = await database.all('SELECT id, kind, width, height, bytes, created_at FROM photos WHERE design_id = ? AND removed_at IS NULL ORDER BY created_at, id, kind', row.id);
  // The client's link, opened from the sealed copy, which was made for this design and opens for it alone. With no
  // secret, or a seal that is not one or was made before issue #311, there is none to give.
  const secret = sessionSecret(env);
  return json({
    ok: true,
    design: { ...summaryOf(row), paidStatus: row.paid_status, downloadCount: Number(row.download_count), downloadedVersion: numberOf(row.downloaded_version), downloadedAt: row.downloaded_at ?? null },
    contact: row.contact_json ? JSON.parse(row.contact_json) : null,
    versions,
    current,
    messages: messages.map((one) => messageOf(one as MessageRow)),
    photos: photos.map((one) => ({ id: one.id, kind: one.kind, width: Number(one.width), height: Number(one.height), bytes: Number(one.bytes), createdAt: one.created_at })),
    token: secret && row.token_sealed ? unseal(secret, row.token_sealed, row.id) : null,
  });
}

/** `PATCH /api/admin/designs/:id`: changes the status and the paid status. Only the client's own action approves (400 `not-by-admin`). */
export async function patchDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  await guard(request, env);
  const body = await readObject(request);
  // Only the two names are read, and at least one of them.
  for (const name of Object.keys(body)) if (name !== 'status' && name !== 'paidStatus') throw invalid();
  const status = 'status' in body;
  const paid = 'paidStatus' in body;
  if (!status && !paid) throw invalid();
  if (body.status === 'approved') throw new Refusal(400, 'not-by-admin');
  // `draft` is not a status an administrator sets: only a send takes a design out of it.
  if (status && !(STATUSES as readonly string[]).filter((one) => one !== 'approved').includes(body.status as string)) throw invalid();
  if (paid && !(PAID_STATUSES as readonly string[]).includes(body.paidStatus as string)) throw invalid();
  const sets: string[] = [];
  const values: unknown[] = [];
  if (status) {
    sets.push('status = ?');
    values.push(body.status);
  }
  if (paid) {
    sets.push('paid_status = ?');
    values.push(body.paidStatus);
  }
  const written = await env.DB.prepare(`UPDATE designs SET ${sets.join(', ')} WHERE id = ?`).bind(...values, params.id ?? '').run();
  // No row was matched: there is no design by that id. Nothing was stored.
  if (written.meta.changes === 0) throw new Refusal(404, 'not-found');
  return json({ ok: true });
}

/** The note of an admin's change: a text of 1 to `NOTE_LIMIT` characters, trimmed. Anything else is not a body the route reads. */
function noteOf(value: unknown): string {
  if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');
  const text = value.trim();
  if (!text || text.length > NOTE_LIMIT) throw invalid();
  return text;
}

/**
 * The room a change must find, read in the write itself, as a client's save finds it (issue #213): fewer than
 * `MAX_VERSIONS` versions, `MAX_DESIGN_BYTES` in all with the new one, and, as every message finds it (J.1), fewer than
 * `MESSAGE_CAP` messages: a change adds one, so a design that holds 200 gets no change (issue #311, item 6). `designs`
 * is the table the statement writes or reads, so the same text serves each.
 *
 * `message` is the id of the message the change makes. It is left out of the count, so nothing the batch writes changes
 * what the condition says: it reads the same before the message's own statement and after it. So either the message,
 * the design's row and the version are all stored, or none is.
 */
function room(size: number, message: string): { text: string; values: unknown[] } {
  return {
    text: "(SELECT COUNT(*) FROM versions WHERE design_id = designs.id) < ? AND (SELECT COALESCE(SUM(length(CAST(design_json AS BLOB)) + length(CAST(content_json AS BLOB)) + length(CAST(COALESCE(note, '') AS BLOB))), 0) FROM versions WHERE design_id = designs.id) + ? <= ? AND (SELECT COUNT(*) FROM messages WHERE design_id = designs.id AND id <> ?) < ?",
    values: [MAX_VERSIONS, size, MAX_DESIGN_BYTES, message, MESSAGE_CAP],
  };
}

/**
 * Stores an administrator's change as the next version, by `admin`, with its note. Unlike a client's save it never
 * changes a version in place: the client's version stays as the client left it. After an approval it sets the status
 * to `changes_requested`, so the design is approved by nobody until the client approves again.
 *
 * The note's message, the design's row and the version are written in one transaction, and each carries the same
 * condition. So either all three are stored, or none is: at the caps, the cap of 200 messages among them, nothing is
 * written and the route answers 429.
 */
async function storeByAdmin(env: Env, adminId: string, id: string, design: Design, content: unknown, note: string): Promise<number> {
  const at = now();
  const designJson = JSON.stringify(design);
  const contentJson = JSON.stringify(content);
  const message = crypto.randomUUID();
  const space = room(bytesOf(designJson) + bytesOf(contentJson) + bytesOf(note), message);
  const tail = ` WHERE id = ? AND ${space.text}`;
  const written = await env.DB.batch([
    // The message comes first, tied to the version the next statements make.
    env.DB
      .prepare("INSERT INTO messages (id, design_id, author_role, author_admin_id, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'admin', ?, 'client', NULL, current_version + 1, ?, ? FROM designs" + tail)
      .bind(message, adminId, `We suggested a change: ${note}`, at, id, ...space.values),
    env.DB.prepare(`UPDATE designs SET current_version = current_version + 1, updated_at = ?, status = CASE WHEN status = 'approved' THEN 'changes_requested' ELSE status END${tail}`).bind(at, id, ...space.values),
    env.DB.prepare("INSERT INTO versions (design_id, number, design_json, content_json, author_role, author_admin_id, note, created_at) SELECT id, current_version, ?, ?, 'admin', ?, ?, ? FROM designs" + tail).bind(designJson, contentJson, adminId, note, at, id, ...space.values),
  ]);
  if (!(Number(written[1]?.meta.changes) > 0)) {
    // Nothing was written. A design that is gone is nobody's; one that is still there holds its 20 versions, its 2 MB or its 200 messages.
    if ((await db(env).one('SELECT 1 FROM designs WHERE id = ?', id)) === null) throw new Refusal(404, 'not-found');
    throw new Refusal(429, 'too-many');
  }
  const row = await db(env).one('SELECT current_version FROM designs WHERE id = ?', id);
  return Number(row?.current_version);
}

/** `PUT /api/admin/designs/:id/content`: a change by an administrator, checked as a client's save is (`checkBody`), and its note as a message to the client. */
export async function saveAdminContent(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const me = await guard(request, env);
  const body = await readObject(request);
  const note = noteOf(body.note);
  const row = await byId(env, params.id ?? '');
  const { design, content } = checkBody(body);
  const version = await storeByAdmin(env, me.id, row.id, design, content, note);
  return json({ ok: true, version });
}

/** The text of a message, trimmed: 1 to `MESSAGE_LIMIT` characters, as the client's route reads it. */
function messageText(value: unknown): string {
  if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');
  const text = value.trim();
  if (!text || text.length > MESSAGE_LIMIT) throw new Refusal(400, 'invalid-json');
  return text;
}

/** A section a message points at: left out and null read as none. Anything but a text is not a body the route reads. */
function sectionOf(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw invalid();
  return value;
}

/** Whether the design holds a section with this id: the one its current version was saved with, as the client's route reads it. */
async function needsSection(env: Env, designId: string, sectionId: string): Promise<void> {
  const current = await db(env).one('SELECT design_json FROM versions WHERE design_id = ? AND number = (SELECT current_version FROM designs WHERE id = ?)', designId, designId);
  const held: string[] = current ? (JSON.parse(current.design_json as string) as Design).sections.map((section) => section.id) : [];
  if (!held.includes(sectionId)) throw invalid();
}

/**
 * `POST /api/admin/designs/:id/messages`: a message by the administrator, for the client or for the team only
 * (`visibility`, which the body must name: a note that reached the client by mistake cannot be taken back). The
 * message is written in one statement that reads the design's own row and counts the design's messages, so a design
 * that is gone gets none, and the same cap of 200 as the client's route is kept when two cross (J.1).
 */
export async function postAdminMessage(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const me = await guard(request, env);
  const body = await readObject(request);
  const row = await byId(env, params.id ?? '');
  const text = messageText(body.body);
  const sectionId = sectionOf(body.sectionId);
  if (sectionId !== null) await needsSection(env, row.id, sectionId);
  if (body.visibility !== 'client' && body.visibility !== 'internal') throw invalid();
  const id = crypto.randomUUID();
  const at = now();
  const stored = await env.DB.prepare(
    "INSERT INTO messages (id, design_id, author_role, author_admin_id, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'admin', ?, ?, ?, current_version, ?, ? FROM designs WHERE id = ? AND (SELECT COUNT(*) FROM messages WHERE design_id = designs.id) < ?",
  )
    .bind(id, me.id, body.visibility, sectionId, text, at, row.id, MESSAGE_CAP)
    .run();
  if (stored.meta.changes === 0) {
    // Nothing was written. A design that is gone is nobody's; one that is still there holds its 200 messages.
    if ((await db(env).one('SELECT 1 FROM designs WHERE id = ?', row.id)) === null) throw new Refusal(404, 'not-found');
    throw new Refusal(429, 'too-many');
  }
  return json({ ok: true, id, createdAt: at }, 201);
}

/** `POST /api/admin/designs/:id/downloads`: records that the owner took a version, and which. The zip itself is built in the browser. */
export async function recordDownload(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  await guard(request, env);
  const body = await readObject(request);
  const version = versionOf(body.version);
  const row = await byId(env, params.id ?? '');
  // A version the design does not hold was never downloaded.
  if ((await db(env).one('SELECT 1 FROM versions WHERE design_id = ? AND number = ?', row.id, version)) === null) throw invalid();
  const written = await env.DB.prepare('UPDATE designs SET download_count = download_count + 1, downloaded_version = ?, downloaded_at = ? WHERE id = ?').bind(version, now(), row.id).run();
  if (written.meta.changes === 0) throw new Refusal(404, 'not-found');
  return json({ ok: true });
}

/**
 * `GET /api/admin/designs/:id/export` (Task 4.13, J.2): everything stored about a design, as one file of JSON the server
 * makes. "The design" is what `GET /api/admin/designs/:id` names so; the contact details are as the send stored them,
 * with the time the client agreed; then every version; every message, the team's notes included; and every stored size
 * of a photo with its address on this server. The private link is a key, and is never in the file.
 *
 * The name of the file is the server's own: the design's id as its row holds it, never as the request wrote it. The
 * answer is never cached and never indexed, as every answer of JSON is (`json` in security.ts).
 */
export async function exportDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  await guard(request, env);
  const row = await byId(env, params.id ?? '');
  const database = db(env);
  const versions = (await database.all('SELECT number, design_json, content_json, author_role, note, created_at FROM versions WHERE design_id = ? ORDER BY number', row.id)).map((one) => versionOfRow(one as VersionRow));
  const messages = await database.all('SELECT id, author_role, visibility, section_id, version_number, body, created_at FROM messages WHERE design_id = ? ORDER BY created_at, rowid', row.id);
  const photos = await database.all('SELECT id, kind, width, height, bytes, created_at FROM photos WHERE design_id = ? AND removed_at IS NULL ORDER BY created_at, id, kind', row.id);
  return json(
    {
      design: { ...summaryOf(row), paidStatus: row.paid_status, downloadCount: Number(row.download_count), downloadedVersion: numberOf(row.downloaded_version), downloadedAt: row.downloaded_at ?? null },
      contact: row.contact_json ? JSON.parse(row.contact_json) : null,
      versions,
      messages: messages.map((one) => messageOf(one as MessageRow)),
      photos: photos.map((one) => ({ id: one.id, kind: one.kind, width: Number(one.width), height: Number(one.height), bytes: Number(one.bytes), createdAt: one.created_at, url: `/api/photos/${one.id}/${one.kind}` })),
    },
    200,
    { 'Content-Disposition': `attachment; filename="design-${row.id}.json"` },
  );
}

/**
 * `DELETE /api/admin/designs/:id` (Task 4.13, J.2): an administrator deletes any design, sent or not. It is removed by
 * the one function that the client's delete and the nightly cleanup call too (`eraseDesign` in erase.ts), so the same
 * nothing is left. A wrong or unknown id answers 404 `not-found`, as a missing route does.
 */
export async function deleteAnyDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  await guard(request, env);
  const row = await byId(env, params.id ?? '');
  const { db: erase, storage } = storesOf(env);
  if ((await eraseDesign(erase, storage, row.id)) === null) throw new Refusal(404, 'not-found');
  return json({ ok: true });
}
