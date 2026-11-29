import { createHash, randomBytes } from 'node:crypto';
import type { Page, Route } from '@playwright/test';
import type { Content } from '../../src/site/spec/content';
import { validateDesign, type Design } from '../../src/site/spec/design';
import { validateContent } from '../../src/site/spec/validate';
import { seed } from '../fixtures/seed';
import { library } from './vite';

/**
 * The server's double (J.4). It answers the routes of J.1 and J.2 from memory, in the process that runs the tests, so
 * the builder can be tested before the server exists and without a network. The checks are the page's own, the same
 * code the real server runs (Task 4.3): `validateDesign` and `validateContent`.
 *
 * The double holds one state for the test that installed it. `installApiMock` starts it empty, so a test that ran
 * before in the same worker leaves nothing behind: seed a design, arm a refusal and read the state after installing.
 *
 * What is the real server's and is not doubled: the rate limit (Task 4.2), which would refuse the sixth call of every
 * test in a worker together, and the KDF work of a sign-in (Task 4.6). A sign-in is compared with the key the admin
 * gave at set-up, and a wrong one is refused as J.2 says.
 */

export interface ApiConfig {
  libraryVersion: string;
  turnstileSiteKey: string;
  maxPhotos: number;
}

export interface MockDesign {
  id: string;
  token: string;
  status: string;
  currentVersion: number;
  approvedVersion: number | null;
  saves: { design: unknown; content: unknown; note?: string }[];
  submitted: { name: string; email: string; [key: string]: unknown } | null;
  turnstileToken: string | null;
  messages: { authorRole: 'client' | 'admin'; body: string }[];
}

export interface MockState {
  designs: MockDesign[];
}

// ---------- what the double keeps ----------

type Role = 'client' | 'admin';
type Library = typeof import('../../src/site/contract/catalog');

interface StoredMessage {
  id: string;
  authorRole: Role;
  visibility: 'client' | 'internal';
  sectionId: string | null;
  versionNumber: number | null;
  body: string;
  createdAt: string;
}

interface StoredPhoto {
  id: string;
  kind: 'master' | 'thumb';
  mime: string;
  width: number;
  height: number;
  bytes: number;
  data: Buffer;
  createdAt: string;
}

/** A design as the double keeps it: J.4's `MockDesign`, and what a route of J.1 reads that J.4 does not name. */
interface Stored extends MockDesign {
  messages: StoredMessage[];
  photos: StoredPhoto[];
  industry: string | null;
  /** Who made each version of `saves`, and when. */
  authors: Role[];
  times: string[];
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  paidStatus: 'unpaid' | 'deposit paid' | 'paid';
  downloads: { version: number; at: string }[];
}

interface StoredAdmin {
  id: string;
  email: string;
  authKey: string;
  salt: string;
  iterations: number;
  createdAt: string;
  disabledAt: string | null;
}

interface OneTime {
  kind: 'invite' | 'reset';
  token: string;
  email: string;
  adminId: string | null;
  expiresAt: string;
  usedAt: string | null;
}

interface Kept {
  /** What `lastApiState()` answers, with what the routes read that J.4's `MockDesign` does not name. */
  state: { designs: Stored[] };
  admins: StoredAdmin[];
  oneTime: OneTime[];
  /** A session's id, and the admin it is for. */
  sessions: Map<string, string>;
  /** The key `POST /api/admin/setup` takes. A test types it. */
  setupKey: string;
}

function empty(): Kept {
  return { state: { designs: [] }, admins: [], oneTime: [], sessions: new Map(), setupKey: 'test-setup-key' };
}

/** The state of the test that installed the double last. There is one per worker. */
let kept: Kept = empty();
let armedRefusal: Refusal | undefined;
let catalogLoading: Promise<Library> | undefined;

// ---------- small things ----------

const now = (): string => new Date().toISOString();
const newId = (): string => randomBytes(12).toString('hex');
/** A private link: 40 characters that cannot be guessed. */
const newToken = (): string => randomBytes(30).toString('base64url');
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A text, or left out, or null: what J.1 asks of `starterId`, `industry` and `note`. */
const textOrNull = (value: unknown): boolean => value === undefined || value === null || typeof value === 'string';
const inMinutes = (minutes: number): string => new Date(Date.now() + minutes * 60_000).toISOString();

const reply = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });

const refuse = (route: Route, status: number, error: string, extra: Record<string, unknown> = {}): Promise<void> =>
  reply(route, status, { ok: false, error, ...extra });

/** The body of a route that reads JSON, as J.1 reads it: under 512 KB, and one object. */
function jsonBody(route: Route): { ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string } {
  const text = route.request().postData() ?? '';
  if (Buffer.byteLength(text, 'utf8') > 512 * 1024) return { ok: false, status: 413, error: 'too-large' };
  let parsed: unknown;
  try {
    parsed = text === '' ? undefined : JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  return isObject(parsed) ? { ok: true, body: parsed } : { ok: false, status: 400, error: 'invalid-json' };
}

/** Whether the request is from the builder's own pages (J.1). A request that says nothing about it is a test's own. */
async function sameSite(route: Route): Promise<boolean> {
  const site = (await route.request().allHeaders())['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}

/** Whether the bot token was given (J.1). The double keeps what it was given; whether it is real is Cloudflare's. */
const botToken = (body: Record<string, unknown>): string | undefined =>
  typeof body.turnstileToken === 'string' && body.turnstileToken.trim() !== '' ? body.turnstileToken : undefined;

/** The catalog of E.3, as Vite loads it: the loader of Playwright cannot read `import.meta.glob` (tests/helpers/page.ts). */
const catalogOf = (): Promise<Library> => (catalogLoading ??= library<Library>('/src/site/contract/catalog.ts'));

/**
 * What stops a design and its wording from being stored (J.1, as Task 4.3's server does it): a design that does not
 * validate, and an issue of the wording that is not about something missing. A draft may still miss things.
 */
async function contentRefusal(design: unknown, content: unknown): Promise<{ status: number; body: Record<string, unknown> } | null> {
  const { catalog } = await catalogOf();
  const checked = validateDesign(design, catalog);
  if (!checked.ok) return { status: 400, body: { ok: false, error: 'invalid-design', errors: checked.errors } };
  // The page always writes wording of the right shape. The real server names each wrong place (Task 4.3); here a
  // wording the rules cannot read is refused once, as a wrong format.
  const read = (() => {
    try {
      return validateContent(content as Content, checked.design);
    } catch {
      return null;
    }
  })();
  if (read === null) {
    return { status: 400, body: { ok: false, error: 'invalid-content', issues: [{ sectionId: 'site', path: 'content', code: 'BAD_FORMAT', message: 'The wording is not shaped as the page writes it.' }] } };
  }
  const blocking = read.filter((issue) => issue.code !== 'REQUIRED' && issue.code !== 'TOO_FEW');
  return blocking.length ? { status: 400, body: { ok: false, error: 'invalid-content', issues: blocking } } : null;
}

const versionAt = (design: Stored, number: number): Record<string, unknown> => {
  const save = design.saves[number - 1];
  return {
    number,
    design: save?.design,
    content: save?.content,
    note: save?.note ?? null,
    authorRole: design.authors[number - 1] ?? 'client',
    createdAt: design.times[number - 1] ?? design.createdAt,
  };
};

const versionsOf = (design: Stored): Record<string, unknown>[] => design.saves.map((_save, at) => versionAt(design, at + 1));

const summaryOf = (design: Stored): Record<string, unknown> => ({
  id: design.id,
  status: design.status,
  currentVersion: design.currentVersion,
  approvedVersion: design.approvedVersion,
  approvedAt: design.approvedAt,
  createdAt: design.createdAt,
  updatedAt: design.updatedAt,
  submittedAt: design.submittedAt,
  industry: design.industry,
});

const photoOf = (photo: StoredPhoto): Record<string, unknown> => ({ id: photo.id, kind: photo.kind, width: photo.width, height: photo.height, bytes: photo.bytes, createdAt: photo.createdAt });

/** `GET /api/designs/:token`: what the client may see. The contact details are never in this answer. */
function clientView(design: Stored): Record<string, unknown> {
  const messages = design.messages.filter((message) => message.visibility !== 'internal');
  return {
    ok: true,
    design: summaryOf(design),
    versions: versionsOf(design),
    current: versionAt(design, design.currentVersion),
    messages: messages.map(({ id, authorRole, sectionId, versionNumber, body, createdAt }) => ({ id, authorRole, sectionId, versionNumber, body, createdAt })),
    photos: design.photos.map(photoOf),
  };
}

const rowOf = (design: Stored): Record<string, unknown> => {
  const current = design.saves[design.currentVersion - 1];
  const site = (current?.content as { site?: { businessName?: string } } | undefined)?.site;
  const saved = current?.design as { theme?: string; sections?: unknown[] } | undefined;
  const submitted = design.submitted;
  return {
    id: design.id,
    businessName: typeof submitted?.businessName === 'string' ? submitted.businessName : (site?.businessName ?? ''),
    contactName: submitted?.name ?? '',
    email: submitted?.email ?? '',
    town: typeof submitted?.town === 'string' ? submitted.town : '',
    industry: design.industry,
    theme: saved?.theme ?? '',
    status: design.status,
    paidStatus: design.paidStatus,
    currentVersion: design.currentVersion,
    approvedVersion: design.approvedVersion,
    createdAt: design.createdAt,
    submittedAt: design.submittedAt,
    downloadCount: design.downloads.length,
    sectionCount: saved?.sections?.length ?? 0,
  };
};

// ---------- J.1: the public routes ----------

async function createDesign(route: Route, same: boolean): Promise<void> {
  // A refusal a test armed answers the next save, whatever it holds, and stores nothing (J.4: the next POST or PUT).
  const armed = armedRefusal;
  armedRefusal = undefined;
  if (armed) return reply(route, 400, { ok: false, ...armed });
  const read = jsonBody(route);
  if (!read.ok) return refuse(route, read.status, read.error);
  if (!same) return refuse(route, 403, 'cross-origin');
  const { body } = read;
  const token = botToken(body);
  if (token === undefined) return refuse(route, 403, 'bot');
  if (!textOrNull(body.starterId) || !textOrNull(body.industry)) return refuse(route, 400, 'invalid-json');
  const refused = await contentRefusal(body.design, body.content);
  if (refused) return reply(route, refused.status, refused.body);
  const at = now();
  const design: Stored = {
    id: newId(),
    token: newToken(),
    status: 'draft',
    currentVersion: 1,
    approvedVersion: null,
    saves: [{ design: body.design, content: body.content }],
    submitted: null,
    turnstileToken: token,
    messages: [],
    photos: [],
    industry: typeof body.industry === 'string' ? body.industry : null,
    authors: ['client'],
    times: [at],
    createdAt: at,
    updatedAt: at,
    submittedAt: null,
    approvedAt: null,
    paidStatus: 'unpaid',
    downloads: [],
  };
  kept.state.designs.push(design);
  return reply(route, 201, { ok: true, id: design.id, token: design.token });
}

async function saveDesign(route: Route, design: Stored, same: boolean): Promise<void> {
  // A refusal a test armed answers the next save, whatever it holds, and stores nothing.
  const armed = armedRefusal;
  armedRefusal = undefined;
  if (armed) return reply(route, 400, { ok: false, ...armed });
  const read = jsonBody(route);
  if (!read.ok) return refuse(route, read.status, read.error);
  if (!same) return refuse(route, 403, 'cross-origin');
  const { body } = read;
  if (!textOrNull(body.note)) return refuse(route, 400, 'invalid-json');
  const refused = await contentRefusal(body.design, body.content);
  if (refused) return reply(route, refused.status, refused.body);
  const at = now();
  const note = typeof body.note === 'string' && body.note !== '' ? body.note : undefined;
  const save = { design: body.design, content: body.content, ...(note ? { note } : {}) };
  // On a draft it changes version 1 in place. On a sent design it makes the next version, by the client.
  if (design.status === 'draft') {
    design.saves[0] = save;
    design.authors[0] = 'client';
    design.times[0] = at;
  } else {
    design.saves.push(save);
    design.authors.push('client');
    design.times.push(at);
    design.currentVersion = design.saves.length;
  }
  // After an approval it sets the status to `changes_requested`.
  if (design.status === 'approved') design.status = 'changes_requested';
  if (note) design.messages.push({ id: newId(), authorRole: 'client', visibility: 'client', sectionId: null, versionNumber: null, body: note, createdAt: at });
  design.updatedAt = at;
  return reply(route, 200, { ok: true, version: design.currentVersion });
}

async function submitDesign(route: Route, design: Stored, same: boolean): Promise<void> {
  const read = jsonBody(route);
  if (!read.ok) return refuse(route, read.status, read.error);
  if (!same) return refuse(route, 403, 'cross-origin');
  const { body } = read;
  const token = botToken(body);
  if (token === undefined) return refuse(route, 403, 'bot');
  if (!isObject(body.contact)) return refuse(route, 400, 'invalid-json');
  if (body.agreed !== true) return refuse(route, 400, 'not-agreed');
  const current = design.saves[design.currentVersion - 1];
  const issues = current ? validateContent(current.content as Content, current.design as Design) : [];
  if (issues.length) return refuse(route, 400, 'wording-incomplete', { issues });
  const at = now();
  const { name, email, phone, businessName, town, about, marketingOptIn } = body.contact;
  design.status = 'new';
  design.submittedAt = at;
  design.updatedAt = at;
  design.turnstileToken = token;
  design.submitted = {
    name: String(name ?? ''),
    email: String(email ?? ''),
    ...(phone !== undefined ? { phone } : {}),
    ...(businessName !== undefined ? { businessName } : {}),
    ...(town !== undefined ? { town } : {}),
    ...(about !== undefined ? { about } : {}),
    marketingOptIn: marketingOptIn === true,
    // What the visitor agreed to, and when: the stored record is the source of truth (J.1, Task 3.6).
    agreed: true,
    agreedAt: at,
  };
  return reply(route, 200, { ok: true });
}

async function approveDesign(route: Route, design: Stored, same: boolean): Promise<void> {
  const read = jsonBody(route);
  if (!read.ok) return refuse(route, read.status, read.error);
  if (!same) return refuse(route, 403, 'cross-origin');
  const { body } = read;
  if (body.version !== design.currentVersion) return refuse(route, 409, 'not-current');
  if (body.confirmFacts !== true || body.confirmPhotos !== true) return refuse(route, 400, 'not-confirmed');
  const at = now();
  design.status = 'approved';
  design.approvedVersion = design.currentVersion;
  design.approvedAt = at;
  design.updatedAt = at;
  design.messages.push({ id: newId(), authorRole: 'client', visibility: 'client', sectionId: null, versionNumber: design.currentVersion, body: `The client approved version ${design.currentVersion}.`, createdAt: at });
  return reply(route, 200, { ok: true, version: design.currentVersion });
}

async function postClientMessage(route: Route, design: Stored, same: boolean): Promise<void> {
  const read = jsonBody(route);
  if (!read.ok) return refuse(route, read.status, read.error);
  if (!same) return refuse(route, 403, 'cross-origin');
  const { body } = read;
  // 1 to 4,000 characters (J.1).
  if (typeof body.body !== 'string' || body.body.trim().length < 1 || body.body.length > 4000) return refuse(route, 400, 'invalid-json');
  const message: StoredMessage = { id: newId(), authorRole: 'client', visibility: 'client', sectionId: typeof body.sectionId === 'string' ? body.sectionId : null, versionNumber: null, body: body.body, createdAt: now() };
  design.messages.push(message);
  return reply(route, 201, { ok: true, id: message.id, createdAt: message.createdAt });
}

async function putPhoto(route: Route, design: Stored, photoId: string, url: URL): Promise<void> {
  const request = route.request();
  const type = (await request.allHeaders())['content-type'] ?? '';
  const mime = type.split(';')[0]!.trim().toLowerCase();
  // 415 `wrong-type` when the bytes are not a WebP or a JPEG. 413 over 4 MB. 409 `too-many` at the 31st photo.
  if (mime !== 'image/webp' && mime !== 'image/jpeg') return refuse(route, 415, 'wrong-type');
  const data = request.postDataBuffer() ?? Buffer.alloc(0);
  if (data.byteLength > 4 * 1024 * 1024) return refuse(route, 413, 'too-large');
  const count = new Set(design.photos.map((photo) => photo.id)).size;
  if (!design.photos.some((photo) => photo.id === photoId) && count >= 30) return refuse(route, 409, 'too-many');
  const kind = url.searchParams.get('kind');
  const width = Number(url.searchParams.get('width'));
  const height = Number(url.searchParams.get('height'));
  if ((kind !== 'master' && kind !== 'thumb') || !Number.isInteger(width) || !Number.isInteger(height)) return refuse(route, 400, 'invalid-json');
  design.photos = design.photos.filter((photo) => !(photo.id === photoId && photo.kind === kind));
  design.photos.push({ id: photoId, kind, mime, width, height, bytes: data.byteLength, data, createdAt: now() });
  return reply(route, 201, { ok: true, id: photoId, kind, width, height, bytes: data.byteLength });
}

// ---------- J.2: the admin routes ----------

const COOKIE = 'wc_admin_session';

async function sessionId(route: Route): Promise<string | undefined> {
  const cookies = (await route.request().allHeaders()).cookie ?? '';
  return cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
}

async function signedIn(route: Route): Promise<StoredAdmin | undefined> {
  const id = await sessionId(route);
  const adminId = id === undefined ? undefined : kept.sessions.get(id);
  return kept.admins.find((admin) => admin.id === adminId && !admin.disabledAt);
}

const session = (admin: StoredAdmin): string => {
  const id = newToken();
  kept.sessions.set(id, admin.id);
  return `${COOKIE}=${id}; Path=/; HttpOnly; SameSite=strict`;
};

const addAdmin = (email: string, given: Record<string, unknown>): StoredAdmin => {
  const admin: StoredAdmin = { id: newId(), email, authKey: String(given.authKey ?? ''), salt: String(given.salt ?? ''), iterations: Number(given.iterations ?? 310_000), createdAt: now(), disabledAt: null };
  kept.admins.push(admin);
  return admin;
};

const liveOneTime = (kind: 'invite' | 'reset', token: unknown): OneTime | undefined =>
  kept.oneTime.find((link) => link.kind === kind && link.token === token && !link.usedAt && link.expiresAt > now());

async function adminRoute(route: Route, path: string, url: URL, method: string, same: boolean): Promise<void> {
  const readJson = async (): Promise<Record<string, unknown> | undefined> => {
    const read = jsonBody(route);
    if (!read.ok) {
      await refuse(route, read.status, read.error);
      return undefined;
    }
    return read.body;
  };

  if (path === '/api/admin/needs-setup' && method === 'GET') return reply(route, 200, { ok: true, setup: kept.admins.length === 0 });
  if (path === '/api/admin/login-params' && method === 'GET') {
    const email = (url.searchParams.get('email') ?? '').trim().toLowerCase();
    const admin = kept.admins.find((one) => one.email === email);
    // A real salt, or one derived from the secret for an unknown email.
    const salt = admin ? admin.salt : createHash('sha256').update(`double:${email}`).digest('base64');
    return reply(route, 200, { ok: true, salt, iterations: admin?.iterations ?? 310_000 });
  }
  if (path === '/api/admin/login' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    if (botToken(given) === undefined) return refuse(route, 403, 'bot');
    const admin = kept.admins.find((one) => one.email === String(given.email ?? '').trim().toLowerCase());
    if (!admin || admin.disabledAt || given.authKey !== admin.authKey) return refuse(route, 401, 'wrong-credentials');
    return reply(route, 200, { ok: true, admin: { id: admin.id, email: admin.email } }, { 'set-cookie': session(admin) });
  }
  if (path === '/api/admin/logout' && method === 'POST') {
    const id = await sessionId(route);
    if (id !== undefined) kept.sessions.delete(id);
    return reply(route, 200, { ok: true }, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=strict; Max-Age=0` });
  }
  if (path === '/api/admin/session' && method === 'GET') {
    const admin = await signedIn(route);
    return admin ? reply(route, 200, { ok: true, authenticated: true, admin: { id: admin.id, email: admin.email } }) : refuse(route, 401, 'not-signed-in');
  }
  if (path === '/api/admin/setup' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    if (kept.admins.length > 0) return refuse(route, 409, 'already-set-up');
    if (given.setupKey !== kept.setupKey) return refuse(route, 403, 'wrong-setup-key');
    const admin = addAdmin(String(given.email ?? '').trim().toLowerCase(), given);
    return reply(route, 201, { ok: true, admin: { id: admin.id, email: admin.email } }, { 'set-cookie': session(admin) });
  }
  // An invitation and a reset are redeemed by a link, so they need no session.
  if (path === '/api/admin/team/accept' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    const email = String(given.email ?? '').trim().toLowerCase();
    const link = liveOneTime('invite', given.token);
    if (!link || link.email !== email) return refuse(route, 400, 'invalid-token');
    const admin = addAdmin(email, given);
    link.usedAt = now();
    return reply(route, 200, { ok: true, admin: { id: admin.id, email: admin.email } }, { 'set-cookie': session(admin) });
  }
  if (path === '/api/admin/team/reset' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    const link = liveOneTime('reset', given.token);
    const admin = link?.adminId ? kept.admins.find((one) => one.id === link.adminId) : undefined;
    if (!link || !admin) return refuse(route, 400, 'invalid-token');
    admin.authKey = String(given.authKey ?? '');
    admin.salt = String(given.salt ?? '');
    admin.iterations = Number(given.iterations ?? 310_000);
    link.usedAt = now();
    // It signs nobody in.
    for (const [id, who] of [...kept.sessions]) if (who === admin.id) kept.sessions.delete(id);
    // The address a key is derived with: the page asked for it before, of the route that says what a link is for.
    return reply(route, 200, { ok: true, email: link.email });
  }
  // What a one-time link is for (J.2, Task 4.8): the address a key is derived with. The token is in the body, and nothing is spent.
  if (path === '/api/admin/team/link' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    const open = kept.oneTime.find((one) => one.token === given.token && !one.usedAt && one.expiresAt > now());
    if (!open) return refuse(route, 400, 'invalid-link');
    return reply(route, 200, { ok: true, kind: open.kind, email: open.email, expiresAt: open.expiresAt });
  }

  // Every route from here needs a session and a same-site request.
  const admin = await signedIn(route);
  if (!admin) return refuse(route, 401, 'not-signed-in');
  if (!same) return refuse(route, 403, 'cross-origin');

  if (path === '/api/admin/team' && method === 'GET') {
    return reply(route, 200, { ok: true, admins: kept.admins.map(({ id, email, createdAt, disabledAt }) => ({ id, email, createdAt, disabledAt })) });
  }
  if (path === '/api/admin/team/invites' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    if (typeof given.email !== 'string' || !given.email.trim()) return refuse(route, 400, 'invalid-json');
    const token = newToken();
    kept.oneTime.push({ kind: 'invite', token, email: given.email.trim().toLowerCase(), adminId: null, expiresAt: inMinutes(24 * 60), usedAt: null });
    return reply(route, 201, { ok: true, url: `/admin/accept?token=${token}` });
  }
  const team = /^\/api\/admin\/team\/([\w-]+)(\/reset-links)?$/.exec(path);
  if (team) {
    const other = kept.admins.find((one) => one.id === team[1]);
    if (!other) return refuse(route, 404, 'not-found');
    if (team[2] && method === 'POST') {
      const token = newToken();
      kept.oneTime.push({ kind: 'reset', token, email: other.email, adminId: other.id, expiresAt: inMinutes(15), usedAt: null });
      return reply(route, 201, { ok: true, url: `/admin/reset?token=${token}` });
    }
    if (!team[2] && method === 'PATCH') {
      const given = await readJson();
      if (!given) return;
      if (typeof given.disabled !== 'boolean') return refuse(route, 400, 'invalid-json');
      // An admin cannot disable themselves (400).
      if (other.id === admin.id && given.disabled) return refuse(route, 400, 'cannot-disable-self');
      other.disabledAt = given.disabled ? now() : null;
      if (given.disabled) for (const [id, who] of [...kept.sessions]) if (who === other.id) kept.sessions.delete(id);
      return reply(route, 200, { ok: true });
    }
    return refuse(route, 404, 'not-found');
  }
  if (path === '/api/admin/overview' && method === 'GET') {
    const count = (status: string): number => kept.state.designs.filter((design) => design.status === status).length;
    const recent = [...kept.state.designs].sort((one, other) => other.createdAt.localeCompare(one.createdAt)).slice(0, 10);
    return reply(route, 200, {
      ok: true,
      counts: { new: count('new'), inReview: count('in_review'), changesRequested: count('changes_requested'), approved: count('approved'), notDownloaded: kept.state.designs.filter((design) => design.downloads.length === 0).length },
      recent: recent.map(rowOf),
    });
  }
  if (path === '/api/admin/designs' && method === 'GET') {
    const status = url.searchParams.get('status') ?? '';
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const rows = kept.state.designs.filter((design) => (!status || design.status === status) && (!q || JSON.stringify(rowOf(design)).toLowerCase().includes(q))).map(rowOf);
    return reply(route, 200, { ok: true, designs: rows.slice((page - 1) * 50, page * 50), page, pages: Math.max(1, Math.ceil(rows.length / 50)) });
  }
  const one = /^\/api\/admin\/designs\/([\w-]+)(?:\/(content|messages|downloads|export|photos\/[\w-]+\/master))?$/.exec(path);
  const design = one ? kept.state.designs.find((entry) => entry.id === one[1]) : undefined;
  if (!one || !design) return refuse(route, 404, 'not-found');
  const action = one[2];
  if (action === undefined) {
    if (method === 'GET') {
      const asked = Number(url.searchParams.get('version') ?? design.currentVersion);
      if (!Number.isInteger(asked) || asked < 1 || asked > design.saves.length) return refuse(route, 404, 'not-found');
      return reply(route, 200, { ok: true, design: summaryOf(design), contact: design.submitted, versions: versionsOf(design), current: versionAt(design, asked), messages: design.messages, photos: design.photos.map(photoOf), token: design.token });
    }
    if (method === 'PATCH') {
      const given = await readJson();
      if (!given) return;
      if (given.status === 'approved') return refuse(route, 400, 'not-by-admin');
      if (given.status !== undefined && !['draft', 'new', 'in_review', 'changes_requested'].includes(String(given.status))) return refuse(route, 400, 'invalid-json');
      if (given.paidStatus !== undefined && !['unpaid', 'deposit paid', 'paid'].includes(String(given.paidStatus))) return refuse(route, 400, 'invalid-json');
      if (given.status !== undefined) design.status = String(given.status);
      if (given.paidStatus !== undefined) design.paidStatus = given.paidStatus as Stored['paidStatus'];
      design.updatedAt = now();
      return reply(route, 200, { ok: true });
    }
    if (method === 'DELETE') {
      kept.state.designs = kept.state.designs.filter((entry) => entry !== design);
      return reply(route, 200, { ok: true });
    }
    return refuse(route, 404, 'not-found');
  }
  if (action === 'content' && method === 'PUT') {
    const given = await readJson();
    if (!given) return;
    const note = typeof given.note === 'string' ? given.note.trim() : '';
    if (!textOrNull(given.note) || note.length > 500 || (given.note !== undefined && given.note !== null && note === '')) return refuse(route, 400, 'invalid-json');
    const refused = await contentRefusal(given.design, given.content);
    if (refused) return reply(route, refused.status, refused.body);
    const at = now();
    design.saves.push({ design: given.design, content: given.content, ...(note ? { note } : {}) });
    design.authors.push('admin');
    design.times.push(at);
    design.currentVersion = design.saves.length;
    design.updatedAt = at;
    if (note) design.messages.push({ id: newId(), authorRole: 'admin', visibility: 'client', sectionId: null, versionNumber: design.currentVersion, body: `We suggested a change: ${note}`, createdAt: at });
    return reply(route, 200, { ok: true, version: design.currentVersion });
  }
  if (action === 'messages' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    if (typeof given.body !== 'string' || !given.body.trim() || (given.visibility !== undefined && given.visibility !== 'client' && given.visibility !== 'internal')) return refuse(route, 400, 'invalid-json');
    const message: StoredMessage = { id: newId(), authorRole: 'admin', visibility: given.visibility === 'internal' ? 'internal' : 'client', sectionId: typeof given.sectionId === 'string' ? given.sectionId : null, versionNumber: null, body: given.body, createdAt: now() };
    design.messages.push(message);
    return reply(route, 201, { ok: true, id: message.id, createdAt: message.createdAt });
  }
  if (action === 'downloads' && method === 'POST') {
    const given = await readJson();
    if (!given) return;
    design.downloads.push({ version: Number(given.version ?? design.currentVersion), at: now() });
    return reply(route, 200, { ok: true });
  }
  // (Task 4.13) Everything stored about the design, as the route of J.2 makes the file: `design` as the page of one design names it, the contact details, every version, every message, and each stored size of a photo with its address. The private link is a key, and is not in it.
  if (action === 'export' && method === 'GET') {
    const dump = {
      design: { ...summaryOf(design), paidStatus: design.paidStatus, downloadCount: design.downloads.length, downloadedVersion: design.downloads.at(-1)?.version ?? null, downloadedAt: design.downloads.at(-1)?.at ?? null },
      contact: design.submitted,
      versions: versionsOf(design),
      messages: design.messages,
      photos: design.photos.map((photo) => ({ ...photoOf(photo), url: `/api/photos/${photo.id}/${photo.kind}` })),
    };
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-disposition': `attachment; filename="design-${design.id}.json"`, 'cache-control': 'no-store' }, body: JSON.stringify(dump) });
  }
  if (action.startsWith('photos/') && method === 'GET') {
    const photo = design.photos.find((entry) => entry.id === action.split('/')[1] && entry.kind === 'master');
    return photo ? route.fulfill({ status: 200, contentType: photo.mime, body: photo.data }) : refuse(route, 404, 'not-found');
  }
  return refuse(route, 404, 'not-found');
}

// ---------- what the plan's J.4 declares ----------

export async function installApiMock(page: Page, config: Partial<ApiConfig> = {}): Promise<void> {
  kept = empty();
  armedRefusal = undefined;
  // The catalog is loaded before any page can send the double a save (issue #312, item 26). `contentRefusal` needs it, and
  // Vite loads it on demand: every layout, its component and its stylesheet. Left to the first save, that load sat inside
  // the five seconds the page gives the answer of a save or of a send, and with eight workers on one machine it outlasted
  // them: `tests/e2e/journey.spec.ts`, `phone.spec.ts` and three tests of `send.spec.ts` failed where alone they passed.
  // Loaded here, it is done before the test's page opens, and the first answer waits on nothing. It is loaded once in a
  // worker: `catalogOf` keeps its promise.
  await catalogOf();
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const path = url.pathname;
    const same = await sameSite(route);
    if (path === '/api/config' && method === 'GET') {
      return reply(route, 200, { ok: true, libraryVersion: 'test', turnstileSiteKey: 'test-site-key', maxPhotos: 30, ...config });
    }
    if (path === '/api/designs' && method === 'POST') return createDesign(route, same);
    const own = /^\/api\/designs\/([\w-]+)(?:\/(submit|approve|messages|photos)(?:\/([\w-]+))?)?$/.exec(path);
    if (own) {
      const token = own[1];
      const design = kept.state.designs.find((entry) => entry.token === token);
      // A wrong or unknown token answers 404 `not-found`, the same as a missing route, so it cannot be told from a real one.
      if (!design) return refuse(route, 404, 'not-found');
      const action = own[2];
      const photoId = own[3];
      if (action === undefined) {
        if (method === 'GET') return reply(route, 200, clientView(design));
        if (method === 'PUT') return saveDesign(route, design, same);
        if (method === 'DELETE') {
          if (!same) return refuse(route, 403, 'cross-origin');
          // (Task 4.13) Removes the design, every version, every message and every photo. Deleting twice is not an error.
          kept.state.designs = kept.state.designs.filter((entry) => entry !== design);
          return reply(route, 200, { ok: true });
        }
      } else if (action === 'photos' && photoId !== undefined) {
        if (method === 'PUT') return putPhoto(route, design, photoId, url);
        if (method === 'DELETE') {
          design.photos = design.photos.filter((photo) => photo.id !== photoId);
          return reply(route, 200, { ok: true });
        }
      } else if (method === 'POST') {
        if (action === 'submit') return submitDesign(route, design, same);
        if (action === 'approve') return approveDesign(route, design, same);
        if (action === 'messages') return postClientMessage(route, design, same);
      }
      return refuse(route, 404, 'not-found');
    }
    const photo = /^\/api\/photos\/([\w-]+)\/([\w-]+)$/.exec(path);
    if (photo && method === 'GET') {
      const found = kept.state.designs.flatMap((entry) => entry.photos).find((entry) => entry.id === photo[1] && entry.kind === photo[2]);
      // Public by its unguessable id. Cached for a year.
      return found ? route.fulfill({ status: 200, contentType: found.mime, headers: { 'cache-control': 'public, max-age=31536000' }, body: found.data }) : refuse(route, 404, 'not-found');
    }
    if (path.startsWith('/api/admin/')) return adminRoute(route, path, url, method, same);
    return refuse(route, 404, 'not-found');
  });
}

/** Makes the double hold one sent design, and returns its private token. Call it after `installApiMock`. */
export function seedDesign(fields: { version: number; approved?: boolean }): string {
  const { design, content } = seed('default');
  const at = now();
  const count = Math.max(1, Math.trunc(fields.version));
  const stored: Stored = {
    id: newId(),
    token: newToken(),
    status: fields.approved ? 'approved' : 'new',
    currentVersion: count,
    approvedVersion: fields.approved ? count : null,
    saves: Array.from({ length: count }, () => ({ design, content })),
    submitted: { name: 'Jo Smith', email: 'jo@example.com', businessName: content.site.businessName, town: 'Northside', agreedAt: at, marketingOptIn: false },
    turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX',
    messages: [],
    photos: [],
    industry: 'food',
    authors: Array.from({ length: count }, () => 'client' as Role),
    times: Array.from({ length: count }, (_, at_) => new Date(Date.parse(at) - (count - 1 - at_) * 60_000).toISOString()),
    createdAt: new Date(Date.parse(at) - count * 60_000).toISOString(),
    updatedAt: at,
    submittedAt: at,
    approvedAt: fields.approved ? at : null,
    paidStatus: 'unpaid',
    downloads: [],
  };
  kept.state.designs.push(stored);
  return stored.token;
}

/** What the double has been asked so far. */
export function lastApiState(): MockState {
  return kept.state;
}

/** What J.1 answers when a save is refused: the code, and the errors or the issues it names. */
export interface Refusal {
  error: 'invalid-design' | 'invalid-content';
  errors?: { code: string; path: string; message: string }[];
  issues?: { sectionId: string; path: string; code: string; message: string }[];
}

/** Makes the double answer 400, with `{ ok: false, ...answer }`, to the next `POST /api/designs` or `PUT /api/designs/:token`, and store nothing. The save after that is answered as before. */
export function refuseNextSave(answer: Refusal): void {
  armedRefusal = answer;
}