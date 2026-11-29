// The routes that create, read, save and send a design (Task 4.3, J.1).
//
// The server runs the page's own checks on everything it stores: `validateDesign`, the shape, and `validateContent`,
// the same code the builder page runs, so it never trusts a check that only the browser made.
//
// The order of checks is the one of Part 4, on every route: the body (the router refuses one that declares more than
// the limit, and `readJson` counts the rest), the site (the router), the rate limit, the bot check where J.1 says so,
// then the content. A body that is not JSON, or not one object, is refused before anything else is read out of it, so no
// body makes a route answer 500. A refusal stores nothing.
//
// A save reads the status and its caps in its own write (issue #213), so its refusal may come after the content was
// checked: it stores nothing either, and a design that is gone by then, as the cleanup takes a draft a moment after it
// was read, is nobody's. The same holds of a send.
//
// Nothing is written to the log here but the one line of an email that did not go (`tellOfASend`). It names the route
// and never a path: a private link's path holds its token, and the database holds the hash of it.
import type { Content } from '../../site/spec/content';
import { validateDesign, type Design } from '../../site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type FieldType, type ListRule } from '../../site/spec/schema';
import { expand, validateContent, type ContentIssue } from '../../site/spec/validate';
import { catalog } from '../catalog';
import { db, type Row } from '../db';
import { seal } from '../auth/sealing';
import { sessionSecret } from '../auth/sessions';
import type { Params } from '../router';
import { checkRate, rateKey, type Limiter } from '../ratelimit';
import { BODY_LIMIT, Refusal, clientIp, json, randomToken, readJson, tokenHash } from '../security';
import { verifyTurnstile } from '../turnstile';
import { clientReceiptEmail, leadEmail, ownerAddress, sendMail, type Lead } from '../mailer';
import { LIBRARY_VERSION, MAX_DESIGN_BYTES, MAX_VERSIONS, MESSAGE_CAP } from './config';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether a value is there: left out and null both read as nothing. */
const present = (value: unknown): boolean => value !== undefined && value !== null;
const now = (): string => new Date().toISOString();

/** The most characters kept for `industry` and `starterId`, and for a note. A note becomes a message (J.1: 1 to 4,000). */
const TEXT_LIMIT = 120;
const NOTE_LIMIT = 4000;

// ---------- What the page's own checks say about a body ----------

/** The codes that are about something missing. A draft may still miss things, so they stop a design only when it is sent. */
const MISSING: ContentIssue['code'][] = ['REQUIRED', 'TOO_FEW'];

/** Reports a place that is not of the shape the form writes, by its path. */
type Say = (path: string) => void;

/**
 * Every name a rule reads a field through (`address.line1`, `source.url`) must hold an object, wherever the rule
 * reaches: through the items of a list by their number. A name that holds nothing is left alone: the rule reads nothing
 * there. A part followed by `*` names a list, which `readList` reads.
 */
function readNames(root: unknown, parts: string[], from: number, where: string, say: Say): void {
  const part = parts[from];
  // The field itself.
  if (part === undefined || from === parts.length - 1) return;
  if (parts[from + 1] === '*') {
    if (Array.isArray(root)) root.forEach((item, at) => readNames(item, parts, from + 2, `${where}.${at}`, say));
    return;
  }
  const next = isObject(root) ? root[part] : undefined;
  const path = where ? `${where}.${part}` : part;
  if (present(next) && !isObject(next)) say(path);
  else readNames(next, parts, from + 1, path, say);
}

/**
 * Every list a rule names must hold a list, wherever the rule reaches: `items`, and `items.2.tags` inside the third
 * item. And where a rule reads a field inside the items of a list (`items.*.name`, `hours.*.days`), each item must be
 * an object. A list whose rule reads the item itself (`areas.*`, `paragraphs.*`, `plans.*.features.*`) holds texts, or
 * a photo, so its items are left to `validateContent`, as they are on the page.
 */
function readList(root: unknown, key: string, fields: FieldRule[], say: Say): void {
  const parts = key.split('.');
  const itemsHoldFields = fields.some((rule) => rule.path.startsWith(`${key}.*.`));
  const visit = (at: unknown, from: number, where: string): void => {
    if (from === parts.length) {
      if (!present(at)) return;
      if (!Array.isArray(at)) say(where);
      else if (itemsHoldFields) at.forEach((item) => void (isObject(item) || say(where)));
      return;
    }
    const part = parts[from]!;
    if (part === '*') {
      if (Array.isArray(at)) at.forEach((item, i) => visit(item, from + 1, `${where}.${i}`));
      return;
    }
    visit(isObject(at) ? at[part] : undefined, from + 1, where ? `${where}.${part}` : part);
  };
  visit(root, 0, '');
}

/**
 * What a wording may hold, from the rules of its section (B.2): for each place, the names that place may have. The
 * places are the wording itself, each name a rule reads a field through (`address`, `pullQuote`), the items of each
 * list whose rule reads a field inside them (`hours.*`, and `places.*.hours.*` inside an item), and the inside of a
 * button, a price and a photo (B.1), which the rules name as one value.
 */
type Shape = { path: string; names: Set<string> };

/** The names inside a value the rules name as one (B.1). */
const INSIDE: Partial<Record<FieldType, readonly string[]>> = {
  button: ['label', 'target'],
  price: ['kind', 'amount', 'low', 'high'],
  photo: ['photoId', 'alt', 'focus'],
};
/** What the `focus` of a photo holds. */
const FOCUS = ['x', 'y'];

const shapesOf = (fields: FieldRule[], lists: Record<string, ListRule>): Shape[] => {
  const roots = new Set<string>();
  const beneath = new Map<string, Set<string>>();
  const under = (name: string, child: string): void => {
    beneath.set(name, new Set([...(beneath.get(name) ?? []), child]));
  };
  /**
   * The first part of a path, and each name the path reads a field through: `address` holds `line1`, the items of
   * `items` hold `name`, and a row of `places.*.hours` holds `days` (issue #217: one name deep became every name).
   */
  const read = (path: string): void => {
    const parts = path.split('.');
    const first = parts[0];
    if (!first) return;
    roots.add(first);
    for (let at = 1; at < parts.length; at++) {
      if (parts[at] === '*') continue;
      // The place a name is read through: the names before it, with a trailing `*` left out, as "items" is the place
      // of the fields of each of its items.
      const place = parts.slice(0, at).join('.').replace(/\.\*$/, '');
      under(place, parts[at]!);
    }
  };
  for (const rule of fields) read(rule.path);
  for (const key of Object.keys(lists)) read(key);
  // A place that is a list holds the names in each of its items: the section's own lists, and a list inside an item.
  const shapes: Shape[] = [{ path: '', names: roots }];
  for (const [name, names] of beneath) shapes.push({ path: name in lists ? `${name}.*` : name, names });
  for (const rule of fields) {
    const inside = INSIDE[rule.type];
    if (!inside) continue;
    shapes.push({ path: rule.path, names: new Set(inside) });
    if (rule.type === 'photo') shapes.push({ path: `${rule.path}.focus`, names: new Set(FOCUS) });
  }
  return shapes;
};
const SHAPES = new Map<string, Shape[]>();
const shapesFor = (sectionId: string, fields: FieldRule[], lists: Record<string, ListRule>): Shape[] => {
  let shapes = SHAPES.get(sectionId);
  if (!shapes) SHAPES.set(sectionId, (shapes = shapesOf(fields, lists)));
  return shapes;
};

/**
 * Every name a wording holds that its format does not (Appendix B decides what a wording holds): one issue for each, at
 * the path of the name. A value that is not an object where one should be is said by `readNames` and `readList`.
 */
function readUnknownNames(sectionId: string, root: unknown, fields: FieldRule[], lists: Record<string, ListRule>, say: Say): void {
  for (const { path, names } of shapesFor(sectionId, fields, lists)) {
    for (const { where, value } of expand(root, path)) {
      if (!isObject(value)) continue;
      for (const name of Object.keys(value)) if (!names.has(name)) say(where ? `${where}.${name}` : name);
    }
  }
}

/**
 * What is wrong with the shape of a wording, which `validateContent` reads and does not check: it throws on a wording
 * with no `sections`, and reports nothing where a list should be. One issue of the code `BAD_FORMAT` for each place
 * that is not of the shape the form writes, for each name the format does not hold, and nothing else is read. The path
 * of an issue is the list or the name, with the item's number when the list is inside an item; the issue is at `site`
 * for the wording as a whole.
 */
export function shapeIssues(content: unknown, design: Design): ContentIssue[] {
  const out: ContentIssue[] = [];
  const said = new Set<string>();
  const say =
    (sectionId: string): Say =>
    (path) => {
      if (said.has(`${sectionId}:${path}`)) return;
      said.add(`${sectionId}:${path}`);
      out.push({ sectionId, path, code: 'BAD_FORMAT', message: `${path || 'The wording'} is not of the shape the form writes.` });
    };
  if (!isObject(content)) {
    say('site')('');
    return out;
  }
  // The wording itself holds a site and sections, and nothing else.
  for (const name of Object.keys(content)) if (name !== 'site' && name !== 'sections') say('site')(name);
  if (!isObject(content.site)) say('site')('');
  const sections = isObject(content.sections) ? content.sections : undefined;
  if (!sections) say('site')('sections');
  const read = (sectionId: string, root: unknown, fields: FieldRule[], lists: Record<string, ListRule>): void => {
    if (!isObject(root)) return;
    for (const rule of fields) readNames(root, rule.path.split('.'), 0, '', say(sectionId));
    for (const key of Object.keys(lists)) readList(root, key, fields, say(sectionId));
    readUnknownNames(sectionId, root, fields, lists, say(sectionId));
  };
  read('site', content.site, SITE_RULES, SITE_LISTS);
  for (const section of design.sections) {
    const rules = SECTION_RULES[section.type];
    const wording = sections?.[section.id];
    // A section's wording that is there must be an object. A section the design does not hold is not read: it is dropped before this.
    if (wording !== undefined && !isObject(wording)) say(section.id)('');
    read(section.id, wording, rules.fields, rules.lists);
  }
  return out;
}

/**
 * The wording with only the sections the design holds. A section kept in the wording whose id the design does not hold
 * is dropped, and not refused (B.3): it is never drawn, so nothing of it is checked or stored.
 */
export function keptSections(content: unknown, design: Design): unknown {
  if (!isObject(content) || !isObject(content.sections)) return content;
  const held = new Set(design.sections.map((section) => section.id));
  return { ...content, sections: Object.fromEntries(Object.entries(content.sections).filter(([id]) => held.has(id))) };
}

/**
 * Checks the design and the wording of a body, as the page checks them, and gives both back when they may be stored.
 * A design that does not validate answers 400 `invalid-design` with its errors; a wording of the wrong shape, or with
 * an issue that is not about something missing, answers 400 `invalid-content` with its issues.
 */
export function checkBody(body: Record<string, unknown>): { design: Design; content: unknown } {
  const checked = validateDesign(body.design, catalog);
  if (!checked.ok) throw new Refusal(400, 'invalid-design', { errors: checked.errors });
  // Only the sections the design holds are checked and stored (B.3).
  const content = keptSections(body.content, checked.design);
  const shape = shapeIssues(content, checked.design);
  if (shape.length) throw new Refusal(400, 'invalid-content', { issues: shape });
  const issues = validateContent(content as Content, checked.design).filter((issue) => !MISSING.includes(issue.code));
  if (issues.length) throw new Refusal(400, 'invalid-content', { issues });
  return { design: checked.design, content };
}

// ---------- Reading a request ----------

/** The body as the three routes read it: one JSON object, or 400 `invalid-json`. */
async function readObject(request: Request): Promise<Record<string, unknown>> {
  const body = await readJson(request, BODY_LIMIT);
  if (!isObject(body)) throw new Refusal(400, 'invalid-json');
  return body;
}

/** A name of the body that is a text, or is left out, or is null: the text, trimmed, or null. Anything else is not a body these routes read. */
function optionalText(value: unknown, limit: number): string | null {
  if (!present(value)) return null;
  if (typeof value !== 'string') throw new Refusal(400, 'invalid-json');
  const text = value.trim();
  if (text.length > limit) throw new Refusal(400, 'invalid-json');
  return text;
}

/** The names a request is counted under, and the binding each is counted on. The upload of a photo has a binding of its own, sixty a minute; the rest are five. A message and an approval are each counted apart (Task 4.5). */
type Kind = 'create' | 'save' | 'submit' | 'message' | 'approve' | 'photo' | 'upload';
const BINDING: Record<Kind, Limiter> = { create: 'SUBMIT_LIMITER', save: 'SUBMIT_LIMITER', submit: 'SUBMIT_LIMITER', message: 'SUBMIT_LIMITER', approve: 'SUBMIT_LIMITER', photo: 'SUBMIT_LIMITER', upload: 'UPLOAD_LIMITER' };

/** Whether a request may go on: five a minute for a visitor and a kind, on the binding of the submit limit. The routes of a photo, of a message and of an approval are counted too: the delete under `photo`, the upload under `upload`, sixty a minute. */
export async function limited(request: Request, env: Env, kind: Kind): Promise<void> {
  if (!(await checkRate(env, BINDING[kind], rateKey(request, env, kind)))) throw new Refusal(429, 'too-many');
}

/** The bot check (J.1): after the rate limit, and before anything else is read out of the body. */
async function human(request: Request, env: Env, token: unknown): Promise<void> {
  const checked = await verifyTurnstile(env, typeof token === 'string' ? token : '', clientIp(request));
  // With no secret the route stays closed and says so (Part 4): a missing setting answers 503 `not-configured`.
  if (!checked.ok) throw checked.reason === 'not-configured' ? new Refusal(503, 'not-configured') : new Refusal(403, 'bot');
}

/** The row of the design a private link names. A wrong or unknown link answers 404, as a missing route does. */
async function byToken(env: Env, token: string): Promise<Row> {
  const row = await db(env).one('SELECT id, status, current_version FROM designs WHERE token_hash = ?', tokenHash(token));
  if (!row) throw new Refusal(404, 'not-found');
  return row;
}

/** The fields of `contact` (J.1) and the most characters kept for each. `name` and `email` are needed; the rest may be left out. */
const CONTACT_FIELDS: Record<string, number> = { name: 120, email: 254, phone: 40, businessName: 120, town: 120, about: 2000 };
/** An email address in its shortest form: one `@`, a dot after it, no space, and none of the characters no link may hold. */
const ADDRESS_RE = /^[^\s@"<>`\\,;]+@[^\s@"<>`\\,;]+\.[^\s@"<>`\\,;]+$/;

/**
 * What a visitor leaves as contact details, as `submit` stores it (J.1). Each field is a text within its limit: one of
 * another kind is a body the route does not read, and a blank one is left out. `marketingOptIn` is false unless the body
 * says `true`: the panel shows the second, so nobody is written news by mistake.
 */
function readContact(value: Record<string, unknown>): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [field, limit] of Object.entries(CONTACT_FIELDS)) {
    const given = value[field];
    if (given === undefined) continue;
    if (typeof given !== 'string') throw new Refusal(400, 'invalid-json');
    const text = given.trim();
    if (!text) continue;
    if (text.length > limit) throw new Refusal(400, 'invalid-json');
    out[field] = text;
  }
  if (typeof out.name !== 'string' || typeof out.email !== 'string' || !ADDRESS_RE.test(out.email)) throw new Refusal(400, 'invalid-json');
  if (value.marketingOptIn !== undefined && typeof value.marketingOptIn !== 'boolean') throw new Refusal(400, 'invalid-json');
  return { ...out, marketingOptIn: value.marketingOptIn === true };
}

// ---------- The rows ----------

type VersionRow = Row & { number: number; design_json: string; content_json: string; author_role: string; note: string | null; created_at: string };

/** One version as `GET /api/designs/:token` names it. */
const versionOf = (row: VersionRow): Record<string, unknown> => ({
  number: Number(row.number),
  design: JSON.parse(row.design_json),
  content: JSON.parse(row.content_json),
  authorRole: row.author_role,
  note: row.note,
  createdAt: row.created_at,
});

/** A note becomes a message, by the client and for the client to see, tied to the version it came with. */
const MESSAGE_OF_A_NOTE =
  "INSERT INTO messages (id, design_id, author_role, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'client', 'client', NULL, current_version, ?, ? FROM designs WHERE id = ? AND ";

/**
 * A change saved after an approval becomes a message too (Task 4.5), by the client and for the client to see: the
 * design changed since the version the client approved. It is tied to the version the save makes, and it is written
 * only while the status still says `approved`, so it is made once, by the first change after the approval.
 */
const MESSAGE_OF_A_CHANGE =
  "INSERT INTO messages (id, design_id, author_role, visibility, section_id, version_number, body, created_at) SELECT ?, id, 'client', 'client', NULL, current_version + 1, 'The design changed after version ' || approved_version || ' was approved.', ? FROM designs WHERE id = ? AND status = 'approved' AND approved_version IS NOT NULL AND ";

/** The bytes of a text as it is stored, in UTF-8. */
const bytesOf = (text: string): number => new TextEncoder().encode(text).byteLength;

/** A condition that every statement of a save's batch carries, and the values it binds after the statement's own. */
type Condition = { text: string; values: unknown[] };

/**
 * The room a save with a note must find for the messages it makes (J.1, issue #322), as an administrator's change does:
 * with them, the design holds no more than `MESSAGE_CAP` messages. `messages` are the ids of the two a save can make,
 * drawn before the batch and left out of the count, and `makes` says how many this one makes. So nothing the batch
 * writes changes what the condition says: it reads the same before the note's own statement and after it. `designs` is
 * the table the statement writes or reads.
 */
function messageRoom(messages: string[], makes: number): Condition {
  return {
    text: ' AND (SELECT COUNT(*) FROM messages WHERE design_id = designs.id AND id NOT IN (?, ?)) + ? <= ?',
    values: [...messages, makes, MESSAGE_CAP],
  };
}
/** A save with no note makes no message this cap counts, and carries none of it. */
const NO_MESSAGE: Condition = { text: '', values: [] };

/**
 * The room a save that adds a version must find, read in the write itself (issue #213): the design was sent, it holds
 * fewer than `MAX_VERSIONS` versions, and they hold `MAX_DESIGN_BYTES` in all with the new one. `designs` is the table
 * the statement writes or reads, so the same text serves an `UPDATE` of it and a `SELECT` from it. Nothing a save's own
 * batch writes changes what it says: a design that was sent stays sent, and its versions are counted before the new one.
 */
function room(size: number, messages: Condition): Condition {
  return {
    text: "status <> 'draft' AND (SELECT COUNT(*) FROM versions WHERE design_id = designs.id) < ? AND (SELECT COALESCE(SUM(length(CAST(design_json AS BLOB)) + length(CAST(content_json AS BLOB)) + length(CAST(COALESCE(note, '') AS BLOB))), 0) FROM versions WHERE design_id = designs.id) + ? <= ?" + messages.text,
    values: [MAX_VERSIONS, size, MAX_DESIGN_BYTES, ...messages.values],
  };
}
/** What a draft's save must find in the write: the design is still a draft. A send that was stored first makes it false. */
const stillADraft = (messages: Condition): Condition => ({ text: "status = 'draft'" + messages.text, values: messages.values });

/**
 * Stores a save. On a draft it changes version 1 in place, and never meets a cap of versions or of bytes. On a sent
 * design it makes the next version, by `client`, and after an approval it sets the status to `changes_requested`; that
 * save is refused with 429 `too-many` when the design holds 20 versions or its versions hold 2 MB in all with the new
 * one. A save with a note is refused the same way, on a draft as on a sent design, when the design holds 200 messages
 * with those the save makes (issue #322). A save with no note meets no cap of messages.
 *
 * The status and the caps are read in the write itself: every statement of the batch carries the same condition, which
 * the batch's own writes do not change, and the batch is one transaction. So either the version, the design's count and
 * the message of a note are all stored, or none is. A draft's save that finds the design sent, because a send was stored
 * between its read and its write, writes nothing and answers 409 `not-draft`: it never overwrites version 1 of a sent design.
 */
async function store(env: Env, id: string, status: unknown, design: Design, content: unknown, note: string | null): Promise<number> {
  const at = now();
  const designJson = JSON.stringify(design);
  const contentJson = JSON.stringify(content);
  const draft = status === 'draft';
  // The ids of the messages a save makes are drawn here, before the batch (issue #322): the note's, and after an approval
  // the change's (Task 4.5), which the batch writes before the note's own. A save with a note finds room for both.
  const changeId = crypto.randomUUID();
  const noteId = crypto.randomUUID();
  const messages = note ? messageRoom([changeId, noteId], !draft && status === 'approved' ? 2 : 1) : NO_MESSAGE;
  const guard = draft ? stillADraft(messages) : room(bytesOf(designJson) + bytesOf(contentJson) + bytesOf(note ?? ''), messages);
  const tail = ` WHERE id = ? AND ${guard.text}`;
  const statements: D1PreparedStatement[] = [];
  /** Where the statement that changes the design's own row is among them: its count says whether anything was written. */
  let changed: number;
  if (draft) {
    statements.push(
      env.DB.prepare(`UPDATE versions SET design_json = ?, content_json = ?, note = ? WHERE design_id = ? AND number = 1 AND EXISTS (SELECT 1 FROM designs WHERE id = ? AND ${guard.text})`).bind(designJson, contentJson, note, id, id, ...guard.values),
    );
    changed = statements.length;
    statements.push(env.DB.prepare(`UPDATE designs SET updated_at = ?${tail}`).bind(at, id, ...guard.values));
  } else {
    // The message of a change after an approval comes first, while the status still says `approved` (Task 4.5).
    statements.push(env.DB.prepare(`${MESSAGE_OF_A_CHANGE}${guard.text}`).bind(changeId, at, id, ...guard.values));
    changed = statements.length;
    statements.push(
      env.DB.prepare(`UPDATE designs SET current_version = current_version + 1, updated_at = ?, status = CASE WHEN status = 'approved' THEN 'changes_requested' ELSE status END${tail}`).bind(at, id, ...guard.values),
    );
  }
  // The note's message is tied to the current version, which the statement that changes the design above has just
  // made. It comes before the version is written, so that it finds the same room the version will.
  if (note) statements.push(env.DB.prepare(`${MESSAGE_OF_A_NOTE}${guard.text}`).bind(noteId, note, at, id, ...guard.values));
  if (!draft) {
    statements.push(
      env.DB.prepare(`INSERT INTO versions (design_id, number, design_json, content_json, author_role, note, created_at) SELECT id, current_version, ?, ?, 'client', ?, ? FROM designs${tail}`).bind(designJson, contentJson, note, at, id, ...guard.values),
    );
  }
  const written = await env.DB.batch(statements);
  if (!(Number(written[changed]?.meta.changes) > 0)) {
    // Nothing was written. A design that is gone, as the cleanup takes a draft a moment after it was read, is nobody's.
    const again = await db(env).one('SELECT status FROM designs WHERE id = ?', id);
    if (!again) throw new Refusal(404, 'not-found');
    // A draft's save that finds the design sent answers 409 `not-draft`; a save that finds no room answers 429.
    if (draft && again.status !== 'draft') throw new Refusal(409, 'not-draft');
    throw new Refusal(429, 'too-many');
  }
  const row = await db(env).one('SELECT current_version FROM designs WHERE id = ?', id);
  return Number(row?.current_version);
}

// ---------- The routes ----------

/** `POST /api/designs`: creates a draft and its version 1, behind the bot check, and answers its id and its private link. */
export async function createDesign(request: Request, env: Env): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'create');
  await human(request, env, body.turnstileToken);
  const industry = optionalText(body.industry, TEXT_LIMIT);
  optionalText(body.starterId, TEXT_LIMIT);
  const { design, content } = checkBody(body);
  const id = crypto.randomUUID();
  const token = randomToken();
  const at = now();
  // The private link is stored as its hash, and sealed too when a session secret is set: the owner's panel reads it
  // back (J.2, Task 4.7), and a copy of the database without the secret opens nothing. The seal is made for this
  // design's id, and opens for it alone (issue #311).
  const secret = sessionSecret(env);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO designs (id, token_hash, token_sealed, status, library_version, industry, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, tokenHash(token), secret ? seal(secret, token, id) : null, 'draft', LIBRARY_VERSION, industry, at, at),
    env.DB.prepare("INSERT INTO versions (design_id, number, design_json, content_json, author_role, note, created_at) VALUES (?, 1, ?, ?, 'client', NULL, ?)").bind(id, JSON.stringify(design), JSON.stringify(content), at),
  ]);
  return json({ ok: true, id, token }, 201);
}

/**
 * `GET /api/designs/:token`: the design, its versions, the current one, the messages the client may see and its photos.
 * The private link and the contact details are never in this answer.
 */
export async function getDesign(_request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const row = await db(env).one(
    'SELECT id, status, current_version, approved_version, approved_at, created_at, updated_at, submitted_at, industry FROM designs WHERE token_hash = ?',
    tokenHash(params.token ?? ''),
  );
  if (!row) throw new Refusal(404, 'not-found');
  const database = db(env);
  const versions = (await database.all('SELECT number, design_json, content_json, author_role, note, created_at FROM versions WHERE design_id = ? ORDER BY number', row.id)).map((one) => versionOf(one as VersionRow));
  const messages = await database.all("SELECT id, author_role, section_id, version_number, body, created_at FROM messages WHERE design_id = ? AND visibility = 'client' ORDER BY created_at, rowid", row.id);
  const photos = await database.all('SELECT id, kind, width, height, bytes, created_at FROM photos WHERE design_id = ? AND removed_at IS NULL ORDER BY created_at, id, kind', row.id);
  return json({
    ok: true,
    design: {
      id: row.id,
      status: row.status,
      currentVersion: Number(row.current_version),
      approvedVersion: row.approved_version === null || row.approved_version === undefined ? null : Number(row.approved_version),
      approvedAt: row.approved_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      submittedAt: row.submitted_at ?? null,
      industry: row.industry ?? null,
    },
    versions,
    current: versions.find((one) => one.number === Number(row.current_version)) ?? versions.at(-1) ?? null,
    messages: messages.map((one) => ({
      id: one.id,
      authorRole: one.author_role,
      sectionId: one.section_id ?? null,
      versionNumber: one.version_number === null || one.version_number === undefined ? null : Number(one.version_number),
      body: one.body,
      createdAt: one.created_at,
    })),
    photos: photos.map((one) => ({ id: one.id, kind: one.kind, width: Number(one.width), height: Number(one.height), bytes: Number(one.bytes), createdAt: one.created_at })),
  });
}

/**
 * `PUT /api/designs/:token`: saves a design and its wording after the page's own checks, and makes a note a message.
 * On a draft it changes version 1 in place. On a sent design it makes the next version, within the caps of J.1 (429
 * `too-many`). A note's message meets the cap of 200 messages on a draft as on a sent design (issue #322); a save with
 * no note meets no cap of messages. A save that began before a send and finds the design sent answers 409 `not-draft`,
 * and stores nothing.
 */
export async function saveDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'save');
  const row = await byToken(env, params.token ?? '');
  const note = optionalText(body.note, NOTE_LIMIT);
  const { design, content } = checkBody(body);
  const version = await store(env, row.id as string, row.status, design, content, note);
  return json({ ok: true, version });
}

/**
 * `POST /api/designs/:token/submit`: sends a design. The wording must be complete, and the visitor must have ticked that
 * they read the terms. Stores the contact details, the time of the tick and whether they asked for news, sets `new` and
 * the time. A design that is sent again is set to `new` with the new time and the contact details of that send; its
 * versions stay as they are. Once the send is stored, its two emails go out (`tellOfASend`): a courtesy, while the
 * stored design is the record. A design that is refused, by any check above, sends nothing.
 */
export async function submitDesign(request: Request, env: Env, ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  const body = await readObject(request);
  await limited(request, env, 'submit');
  await human(request, env, body.turnstileToken);
  const row = await byToken(env, params.token ?? '');
  if (!isObject(body.contact)) throw new Refusal(400, 'invalid-json');
  if (body.agreed !== true) throw new Refusal(400, 'not-agreed');
  const contact = readContact(body.contact);
  const current = await db(env).one('SELECT design_json, content_json FROM versions WHERE design_id = ? AND number = ?', row.id, row.current_version);
  if (!current) throw new Error('The current version of a design could not be read.');
  const design = JSON.parse(current.design_json as string) as Design;
  const issues = validateContent(JSON.parse(current.content_json as string), design);
  if (issues.length) throw new Refusal(400, 'wording-incomplete', { issues });
  const at = now();
  const stored = { ...contact, agreedAt: at };
  const sent = await env.DB.prepare("UPDATE designs SET status = 'new', submitted_at = ?, updated_at = ?, contact_json = ? WHERE id = ?").bind(at, at, JSON.stringify(stored), row.id).run();
  // Nothing was written: the design is gone, as the cleanup takes a draft a moment after this read it. It is nobody's now.
  if (sent.meta.changes === 0) throw new Refusal(404, 'not-found');
  const answer = json({ ok: true });
  await tellOfASend(request, env, ctx, { id: row.id as string, token: params.token ?? '', contact: stored, design });
  return answer;
}

// ---------- The emails of a send ----------

/** The pattern of `submit`, as the log names a route: never a path, which holds the token of a private link. */
const SUBMIT = 'POST /api/designs/:token/submit';

/** What a send stored, of which its two emails are made. */
interface Stored {
  id: string;
  token: string;
  contact: Record<string, string | boolean>;
  design: Design;
}

/**
 * The two emails of a send, a courtesy and never the record (issue #253). Only `submitDesign` calls this, and only
 * once the send is stored and its answer made: a design that is refused sends nothing. The builders of Task 4.2 make
 * both, so every typed value is text. `leadEmail` goes to `ADMIN_NOTIFY_EMAIL` and to no other address; the receipt
 * goes to the address the client typed and to no other. The client's link is the request's own address as the
 * platform gives it, then `/d/` and the token: it is built from no header, and it is the only link in a mail.
 *
 * The sends never hold the client's answer. The Worker's context keeps them alive after the answer (`waitUntil`);
 * where none is given, as when a test calls a handler itself, they are awaited. A send that fails changes nothing in
 * the answer and is one line in the log (`sendMail`): the route, the mail and why, never an address, a body or a key.
 */
async function tellOfASend(request: Request, env: Env, ctx: ExecutionContext | undefined, stored: Stored): Promise<void> {
  const sending = (async (): Promise<unknown> => {
    const origin = new URL(request.url).origin;
    const owner = ownerAddress(env);
    const mails: Promise<boolean>[] = [];
    if (owner) {
      mails.push(sendMail(env, { to: owner, ...leadEmail(stored.contact as Lead, { id: stored.id, theme: stored.design.theme, sections: stored.design.sections.length }, origin) }, SUBMIT, 'the lead email'));
    }
    // `readContact` made sure of the address and the name before the send was stored.
    const { email, name } = stored.contact;
    if (typeof email === 'string' && typeof name === 'string') {
      mails.push(sendMail(env, { to: email, ...clientReceiptEmail(`${origin}/d/${encodeURIComponent(stored.token)}`, name) }, SUBMIT, "the client's receipt"));
    }
    return Promise.all(mails);
  })().catch(() => {
    // Nothing of a courtesy email may fail a request. This is the one line, and it holds no address: an error may.
    console.error(`${SUBMIT}: an email was not sent, because making it failed.`);
  });
  if (ctx) ctx.waitUntil(sending);
  else await sending;
}
