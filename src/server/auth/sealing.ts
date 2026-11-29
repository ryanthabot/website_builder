// Sealing (Task 4.7): a text the server must read back later and that a copy of the database must not give away.
//
// The private link of a design is stored as its hash, so that a copy of the database opens no door (Appendix I). But
// the owner's panel answers that link to an administrator (J.2), and a hash cannot be read back. So `designs` also
// holds the link sealed, under a key drawn from `SESSION_SECRET` for the seal alone: without the secret, the sealed
// text says nothing, and with another secret it opens to nothing either.
//
// A seal holds to two things besides the secret (issue #311, item 5). It is bound to one design: the design's id is
// written into the tag and into the stream, so a sealed text moved to another design's row opens nothing there. And
// its key is apart from the session's own (`sealKey`): the secret itself signs a session and never opens a seal, and
// the seal's key opens a seal and signs no session.
//
// The cipher is a stream drawn from the key by HMAC-SHA256 over a nonce drawn by chance and a counter, XOR-ed with
// the text; a tag, an HMAC over the nonce, the id and the cipher text, says whether any was changed. The HMAC is the
// one of sessions.ts, which needs no `await`. Nothing here is written to the log.
import { timingSafeEqual } from '../security';
import { hmacSha256 } from './sessions';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
/** The bytes a nonce has. */
const NONCE = 16;
/** What each HMAC is drawn for: the stream of one, and the tag of the other, never one for the other's. */
const STREAM = 0x01;
const TAG = 0x02;

/**
 * The key of every seal, drawn from the secret under a purpose text of its own. A session is signed under the secret
 * itself (`sessions.ts`), so the two keys are apart: neither can stand in for the other.
 */
export const sealKey = (secret: string): Uint8Array => hmacSha256(encoder.encode(secret), encoder.encode('website-creator: private link seal: 1'));

/** Bytes as standard base64, as a sealed text is stored. */
const base64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
/** Standard base64 as bytes, or null when the text is not one. */
function unbase64(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) return null;
  try {
    return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

/** A number as four bytes, big-endian. */
const four = (number: number): Uint8Array => new Uint8Array([(number >>> 24) & 255, (number >>> 16) & 255, (number >>> 8) & 255, number & 255]);
const joined = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((size, one) => size + one.length, 0));
  let at = 0;
  for (const one of parts) {
    out.set(one, at);
    at += one.length;
  }
  return out;
};

/** The bytes of the design's id, which every seal is bound to. */
const boundTo = (designId: string): Uint8Array => joined(four(encoder.encode(designId).length), encoder.encode(designId));

/** The stream that hides the text at its `block`-th 32 bytes. */
const stream = (secret: Uint8Array, nonce: Uint8Array, bound: Uint8Array, block: number): Uint8Array => hmacSha256(secret, joined(Uint8Array.of(STREAM), nonce, bound, four(block)));

/**
 * Seals a text under a secret for one design, as standard base64: the nonce, the text hidden by the stream, and the
 * tag. A seal made twice of one text gives two different texts, and one made for a design opens for that design alone.
 */
export function seal(secret: string, text: string, designId: string, nonce: Uint8Array = crypto.getRandomValues(new Uint8Array(NONCE))): string {
  const key = sealKey(secret);
  const bound = boundTo(designId);
  const plain = encoder.encode(text);
  const cipher = new Uint8Array(plain.length);
  for (let at = 0, block = 0; at < plain.length; at += 32, block++) {
    const drawn = stream(key, nonce, bound, block);
    for (let i = 0; i < 32 && at + i < plain.length; i++) cipher[at + i] = plain[at + i]! ^ drawn[i]!;
  }
  const tag = hmacSha256(key, joined(Uint8Array.of(TAG), nonce, bound, cipher));
  return base64(joined(nonce, cipher, tag));
}

/**
 * The text a sealed text holds for a design, or null: when it is not one, when a byte of it was changed, when it was
 * sealed for another design, and when it was sealed under another secret or none. The tag is compared in time that
 * does not depend on where two differ, and nothing is opened when it fails.
 */
export function unseal(secret: string, sealed: string, designId: string): string | null {
  const bytes = unbase64(sealed);
  // The nonce and the tag, and nothing between them, is the least a sealed text holds.
  if (!bytes || bytes.length < NONCE + 32 || !secret) return null;
  const key = sealKey(secret);
  const bound = boundTo(designId);
  const nonce = bytes.slice(0, NONCE);
  const cipher = bytes.slice(NONCE, -32);
  const tag = bytes.slice(-32);
  // Both are hashed first, so the comparison runs over 32 bytes whatever their lengths.
  if (!timingSafeEqual(base64(hmacSha256(key, joined(Uint8Array.of(TAG), nonce, bound, cipher))), base64(tag))) return null;
  const plain = new Uint8Array(cipher.length);
  for (let at = 0, block = 0; at < cipher.length; at += 32, block++) {
    const drawn = stream(key, nonce, bound, block);
    for (let i = 0; i < 32 && at + i < cipher.length; i++) plain[at + i] = cipher[at + i]! ^ drawn[i]!;
  }
  return decoder.decode(plain);
}
