// What every answer of the server is made of, and the checks a request meets before any work is done (Task 4.1).
//
// The order of checks is the same on every route (Part 4): body size, then same site, then rate limit, then bot check,
// then validation, then work. `handle` in router.ts runs the first two before any handler, and `readJson` counts the
// bytes of a body as a handler reads it, so a body that lies about its size is refused too.

/**
 * The six headers of the rule for every path in `public/_headers`. Cloudflare applies that file to the files it
 * serves, and never to what the Worker answers, so every answer built here carries them (Appendix H, row 7, says the
 * same of a client site's Worker). tests/unit/server-skeleton.test.ts holds this list to that rule.
 *
 * From Task 3.9 the file is written by `npm run pages` (from `src/pages/templates/_headers`), and the policy allows one
 * inline script by its hash: the single line the home page and the shell run to say which page it is, before anything
 * is drawn (`ROUTE_SCRIPT` in `scripts/home-plugin.ts`). That line and no other runs: no `'unsafe-inline'` is given to scripts.
 * When the line changes, run `npm run pages`, and change the hash here with it, as that test then asks.
 *
 * `Referrer-Policy` is `same-origin` since issue #310 (item 7 of #245): the address of a private link, and of the page of
 * a one-time link (`/admin/accept?token=…`), holds a token, and no link on such a page sends a referrer to another site.
 * A request to the builder's own site still carries the address, where the token is sent in the body of its own call.
 *
 * `Strict-Transport-Security` is `max-age=31536000` since issue #318: a browser that has come over HTTPS keeps to it for
 * a year. Without `includeSubDomains`, because the owner's domain may have other hosts, and no preload. A browser reads
 * it from an answer over HTTPS alone (RFC 6797, 8.1.1), so the dev runtime and the browser tests, which stay on local
 * HTTP, are not held to it. The Worker's entry sends a request over HTTP to HTTPS itself (`src/server/index.ts`).
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-HKmiFGGnRqNicei73NwoOrmUzigf6zGmbJzE02X+zqE=' https://challenges.cloudflare.com; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

/** The six, and never cached and never indexed: what an answer of JSON, and the app page, always carry. */
const NEVER: Readonly<Record<string, string>> = { ...SECURITY_HEADERS, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

/** The most bytes the body of a route that reads JSON may have (J.1: under 512 KB). A photo has its own, larger limit. */
export const BODY_LIMIT = 512 * 1024;

/** A JSON answer. It is never cached and never indexed. */
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...NEVER, ...headers } });
}

/** A refusal: what a check answers before any work is done. `handle` turns one that is thrown into its answer. `headers` go on that answer, such as `Retry-After`. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra: Record<string, unknown> = {},
    readonly headers: Record<string, string> = {},
  ) {
    super(code);
    this.name = 'Refusal';
  }
}

/** The answer of a refusal, as `{ ok: false, error: <code>, ...extra }`, with its headers. */
export function error(status: number, code: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Response {
  return json({ ok: false, error: code, ...extra }, status, headers);
}

/**
 * The security headers on an answer that lacks any of them, `X-Robots-Tag: noindex` where it has none, and
 * `Cache-Control: no-store` where the answer says nothing about caching. An answer that carries all of them is given
 * back as it is.
 */
export function secured(response: Response): Response {
  const missing = Object.entries(SECURITY_HEADERS).filter(([name, value]) => response.headers.get(name) !== value);
  const robots = response.headers.has('X-Robots-Tag');
  const cache = response.headers.has('Cache-Control');
  if (missing.length === 0 && robots && cache) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of missing) headers.set(name, value);
  if (!robots) headers.set('X-Robots-Tag', 'noindex');
  if (!cache) headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * Whether a state-changing request comes from the builder's own pages. It refuses a request whose `Sec-Fetch-Site` is
 * set to anything but `same-origin` or `none` (`same-site` is another subdomain, which is another origin), or whose
 * `Origin` is set to another origin, or to something that is not a web address, such as `null` or an empty one. A
 * request that carries neither header did not come from a browser page, so it is allowed: a browser always sends
 * `Sec-Fetch-Site` with a request a page makes, and `Origin` with every request that changes state.
 */
export function sameOrigin(request: Request): boolean {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null && site !== 'same-origin' && site !== 'none') return false;
  const origin = request.headers.get('Origin');
  if (origin === null) return true;
  return webOrigin(origin) === new URL(request.url).origin;
}

/** The origin an `Origin` header names, or null when it is not a web address. */
function webOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** The visitor's address as Cloudflare sends it, or `unknown`. It is used for a rate limit and for nothing else: it is never stored. */
export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'unknown';
}

/**
 * The body of a request as JSON, counted as it is read: over `maxBytes` it refuses with 413 `too-large`, and a body
 * that is missing or is not JSON with 400 `invalid-json`. It gives back whatever else JSON allows, such as a list or
 * `null`: a route that needs an object checks that itself.
 */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.body) throw new Refusal(400, 'invalid-json');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Refusal(413, 'too-large');
      }
      chunks.push(value);
    }
  } catch (failure) {
    // A body that fails while it is read cannot be read: 400, as one that is not JSON. Nothing is logged: a body is never logged.
    if (failure instanceof Refusal) throw failure;
    throw new Refusal(400, 'invalid-json');
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Refusal(400, 'invalid-json');
  }
}

// ---------- Hashing, in time a handler can wait for ----------
//
// A Worker has no hash that a handler can use without `await`, and Task 4.6 calls `tokenHash` and compares two hashes
// in the same breath. So SHA-256 is written here, after FIPS 180-4. The round constants (section 4.2.2) and the first
// hash values (section 5.3.3) are those of the standard.
// tests/unit/server-skeleton.test.ts holds the result to the vectors of FIPS and to Node's own.

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

const rotate = (word: number, by: number): number => (word >>> by) | (word << (32 - by));

/** SHA-256 of a text, read as UTF-8, as 64 lower-case hex characters. */
export function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bits = bytes.length * 8;
  // The message, then one `1` bit, then zeros, then its length in bits as 64 bits: a multiple of 64 bytes.
  const padded = new Uint8Array((bytes.length + 9 + 63) & ~63);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bits / 0x100000000));
  view.setUint32(padded.length - 4, bits >>> 0);
  const h = Uint32Array.from(H);
  const w = new Uint32Array(64);
  for (let at = 0; at < padded.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotate(w[i - 15]!, 7) ^ rotate(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotate(w[i - 2]!, 17) ^ rotate(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h[0]!;
    let b = h[1]!;
    let c = h[2]!;
    let d = h[3]!;
    let e = h[4]!;
    let f = h[5]!;
    let g = h[6]!;
    let hh = h[7]!;
    for (let i = 0; i < 64; i++) {
      const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const choice = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + choice + K[i]! + w[i]!) >>> 0;
      const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + majority) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
  return Array.from(h, (word) => word.toString(16).padStart(8, '0')).join('');
}

/**
 * The hash a private link or a one-time link is stored under. It is SHA-256 in hex, and a token has enough random
 * bytes that the hash cannot be worked back, so a copy of the database holds nothing that opens a door.
 */
export function tokenHash(token: string): string {
  return sha256(token);
}

/**
 * Whether two values are the same, in time that does not depend on where they differ. Both are hashed first, so the
 * comparison always runs over 32 bytes whatever their lengths, and it has no early exit.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(sha256(a));
  const right = new TextEncoder().encode(sha256(b));
  let difference = 0;
  for (let at = 0; at < left.length; at++) difference |= left[at]! ^ right[at]!;
  return difference === 0;
}

/** A token for a private link or a one-time link: 32 bytes drawn by chance, written as URL-safe base64 (43 characters). */
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * A page file read through the binding. Asked for by its name (`/404.html`), the binding of Cloudflare may answer a
 * redirect (`html_handling`), where the local dev runtime serves the file. So one redirect is followed, and only to
 * the same origin. The answer is given back as it is, with its status.
 */
async function pageFile(request: Request, env: Pick<Env, 'ASSETS'>, path: string): Promise<Response> {
  const origin = new URL(request.url).origin;
  let page = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
  const location = page.headers.get('Location');
  if (page.status >= 300 && page.status < 400 && location) {
    const target = new URL(location, request.url);
    if (target.origin === origin) page = await env.ASSETS.fetch(new Request(target));
  }
  return page;
}

/**
 * The shell of the app's pages, for a private link (`/d/*`) or an admin page (`/admin/*`): the designer draws the rest.
 * It is the file `app.html` (src/pages/shell.ts), never the home page (issue #298): so no tool and no banner ever reach
 * a private link, whatever is switched on. It is never cached and never indexed, so a private link stays out of search
 * engines even if its address leaks.
 */
export async function appPage(request: Request, env: Pick<Env, 'ASSETS'>): Promise<Response> {
  const page = await pageFile(request, env, '/app.html');
  if (!page.ok) throw new Error(`The page of the app could not be read: the asset layer answered ${page.status}.`);
  return new Response(page.body, { status: 200, headers: { ...NEVER, 'Content-Type': 'text/html; charset=utf-8' } });
}

/** The not-found page when `public/404.html` cannot be read: a few lines of the same meaning, never nothing. */
const LAST_RESORT =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found</title><meta name="robots" content="noindex"></head><body><main><h1>Page not found</h1><p>The page you asked for is not here.</p><p><a href="/">Go to the home page</a></p></main></body></html>';

/**
 * The not-found page (`public/404.html`), answered with 404 by the Worker itself, so that it carries the headers as
 * every other answer does. With `not_found_handling` set, the asset layer answers an address that matches nothing
 * itself, before the Worker is asked, and without `_headers` in the local dev runtime. So that setting is not set, and
 * the runtime calls the Worker for every such address.
 *
 * The page is read through the binding (`pageFile`). When it cannot be read, a few lines of the same meaning are sent
 * in its place.
 */
export async function notFoundPage(request: Request, env: Pick<Env, 'ASSETS'>): Promise<Response> {
  const page = await pageFile(request, env, '/404.html');
  const html = page.ok ? await page.text() : LAST_RESORT;
  return new Response(request.method === 'HEAD' ? null : html, { status: 404, headers: { ...NEVER, 'Content-Type': 'text/html; charset=utf-8' } });
}

/** The most a body is read and thrown away for before an answer leaves: see `drain`. */
export const DRAIN_LIMIT = 8 * 1024 * 1024;

/**
 * Reads the rest of a body and throws it away, so that no answer leaves while a body is still arriving. The local dev
 * runtime breaks a request whose body the Worker did not read to the end before it answered: the visitor then gets
 * the runtime's own error instead of the answer. A body is drained up to `limit` bytes and for `wait` milliseconds at
 * most. Past either it is cancelled, so nothing can hold a request open. A body that fails while it is drained is not
 * this answer's business. A body a handler has read, or is reading, is left alone.
 */
export async function drain(request: Request, limit: number = DRAIN_LIMIT, wait: number = 2000): Promise<void> {
  const body = request.body;
  if (!body || body.locked) return;
  const reader = body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const enough = new Promise<void>((resolve) => {
    timer = setTimeout(() => void reader.cancel().catch(() => resolve()), wait);
  });
  let size = 0;
  const read = async (): Promise<void> => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      size += value.byteLength;
      if (size > limit) return;
    }
  };
  try {
    await Promise.race([read().catch(() => undefined), enough]);
  } finally {
    clearTimeout(timer);
    await reader.cancel().catch(() => undefined);
  }
}
