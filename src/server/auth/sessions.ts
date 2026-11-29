// The session of an administrator (Task 4.6).
//
// The cookie holds `<id>`, `<expiry>` and `<wayIn>`, the value of the administrator's way in as the row held it when
// the session was issued, and an HMAC of the three under `SESSION_SECRET`. Its name follows the deployment
// (`sessionName`): `__Host-wc_session` over HTTPS, where a browser accepts the prefix, and `wc_session` over HTTP, as
// the local dev runtime is (issue #309). The server stores nothing for a
// session: the signature is what says the cookie is the server's own, and the row of the administrator is read by
// every route that needs a session (index.ts), which keeps the session only while the row still holds that value. So
// nothing here reads the database, and nothing is written to the log: a cookie and a secret are never logged.
//
// The HMAC is written here, after RFC 2104, over a SHA-256 of bytes that runs without `await`: the plan gives
// `createSession` and `readSession` as plain functions, and a route reads a cookie in the same breath as it answers.
// tests/unit/server-auth.test.ts holds the result to Node's own.
import { SERVER_COOKIES } from '../../shared/cookies';
import { timingSafeEqual } from '../security';
import { KDF_COUNTS } from './passwords';

// SHA-256, after FIPS 180-4. The round constants (section 4.2.2) and the first hash values (section 5.3.3) are those
// of the standard. It is written over bytes here, as an HMAC needs (a key padded with zeros and XOR-ed), where
// `sha256` in security.ts reads a text.
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

const rotate = (word: number, by: number): number => (word >>> by) | (word << (32 - by));

/** SHA-256 of bytes, as 32 bytes. */
function sha256(bytes: Uint8Array): Uint8Array {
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
  const out = new Uint8Array(32);
  const result = new DataView(out.buffer);
  h.forEach((word, at) => result.setUint32(at * 4, word));
  return out;
}

/** HMAC-SHA256 of a message under a key (RFC 2104), as 32 bytes. */
export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  // A key longer than the block of 64 bytes is hashed first. Either way it is padded with zeros to the block.
  const short = key.length > 64 ? sha256(key) : key;
  const block = new Uint8Array(64);
  block.set(short);
  const inner = new Uint8Array(64 + message.length);
  const outer = new Uint8Array(96);
  for (let at = 0; at < 64; at++) {
    inner[at] = block[at]! ^ 0x36;
    outer[at] = block[at]! ^ 0x5c;
  }
  inner.set(message, 64);
  outer.set(sha256(inner), 64);
  return sha256(outer);
}

const encoder = new TextEncoder();
/** Bytes as base64, as a salt of 16 bytes is written (24 characters). */
const base64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
/** Bytes as URL-safe base64 without padding: 32 bytes give 43 characters. */
const base64Url = (bytes: Uint8Array): string => base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The signature of a session: the HMAC of its id, its expiry and the value of the way in it carries, under the secret. */
const sign = (adminId: string, expiry: number, wayIn: number, secret: string): string => base64Url(hmacSha256(encoder.encode(secret), encoder.encode(`${adminId}.${expiry}.${wayIn}`)));

/** The one cookie of the list that keeps an administrator signed in. */
const SESSION = SERVER_COOKIES.find((cookie) => cookie.name === '__Host-wc_session')!;
/** The name of the session cookie over HTTPS, as the list of the builder's cookies gives it: the `__Host-` prefix, which asks for `Secure`, `Path=/` and no `Domain`, all three of which the cookie has. */
export const SESSION_COOKIE = SESSION.name;
/** The prefix of the name over HTTPS, as RFC 6265bis gives it. */
const HOST_PREFIX = '__Host-';

/**
 * The name of the session cookie for a request: the list's name over HTTPS, which the Worker at its address always
 * is, and the same without the prefix over HTTP, as the local dev runtime is, where a browser may refuse a cookie with
 * the prefix. A cookie is read by the name of the protocol it arrives under, so a session set over one is nobody's
 * over the other (issue #309).
 */
export const sessionName = (request: Request): string => (new URL(request.url).protocol === 'https:' ? SESSION_COOKIE : SESSION_COOKIE.replace(HOST_PREFIX, ''));
/** How long a session lasts, in milliseconds: the hours the same list gives. */
const LIFETIME = SESSION.hours * 3_600_000;
/** The least a secret may be long, as Stage 5 asks the owner for it: 32 characters. */
export const MIN_SECRET = 32;

/** The secret of sessions, when one is set that is long enough to be one. Null otherwise, and nothing of the admin works then. */
export const sessionSecret = (env: Pick<Env, 'SESSION_SECRET'>): string | null => (env.SESSION_SECRET && env.SESSION_SECRET.length >= MIN_SECRET ? env.SESSION_SECRET : null);

/**
 * A session for an administrator: `<id>.<expiry>.<wayIn>.<signature>`. The expiry is in milliseconds from the epoch, and
 * `wayIn` is the value of the administrator's way in (`admins.auth_changed_at`) as the row held it when the session was
 * issued, in milliseconds from the epoch.
 */
export function createSession(adminId: string, secret: string, wayIn: number, now = Date.now()): string {
  const expiry = now + LIFETIME;
  return `${adminId}.${expiry}.${wayIn}.${sign(adminId, expiry, wayIn, secret)}`;
}

/**
 * The administrator a session cookie names, and the value of their way in it was issued under, or null. A cookie that
 * was changed, signed under another secret, too old, or read under no secret at all is nobody's, and so is one of three
 * parts, as cookies were written before issue #274. A route reads the administrator's row and keeps the session only
 * while the row still holds that value (index.ts).
 */
export function readSession(cookie: string, secret: string): { adminId: string; wayIn: number } | null {
  if (secret.length < MIN_SECRET) return null;
  const first = cookie.indexOf('.');
  const last = cookie.lastIndexOf('.');
  if (first <= 0 || last === first) return null;
  const adminId = cookie.slice(0, first);
  // Between the id and the signature: the expiry and the value of the way in, two numbers.
  const times = /^(\d{1,16})\.(\d{1,16})$/.exec(cookie.slice(first + 1, last));
  if (!times) return null;
  const expiry = Number(times[1]);
  const wayIn = Number(times[2]);
  if (!timingSafeEqual(sign(adminId, expiry, wayIn, secret), cookie.slice(last + 1))) return null;
  if (expiry <= Date.now()) return null;
  return { adminId, wayIn };
}

/** The header that sets the session cookie: the plan's attributes, the list's time in seconds, and the name a request of that protocol gives it (`sessionName`), the list's by default. */
export function sessionCookie(cookie: string, name: string = SESSION_COOKIE): string {
  return `${name}=${cookie}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${SESSION.hours * 3600}`;
}

/** The header that clears the session cookie: the same name, path and attributes, and no time left. */
export function clearedCookie(name: string = SESSION_COOKIE): string {
  return `${name}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

/**
 * What is drawn from the secret for an address that has no administrator: a salt of the shape of a real one, and one
 * of the counts rows hold (`KDF_COUNTS`), by the address. Both say nothing of their own. The sign-in's parameters are
 * drawn for every address and used only where there is no row, so the answer is of the same shape and the same cost
 * for any two addresses, and its count alone does not say whether there is an administrator (issue #309).
 */
export function drawnParams(secret: string, email: string): { salt: string; iterations: number } {
  const digest = hmacSha256(encoder.encode(secret), encoder.encode(`login-salt:${email}`));
  return { salt: base64(digest.slice(0, 16)), iterations: KDF_COUNTS[digest[16]! % KDF_COUNTS.length]! };
}
