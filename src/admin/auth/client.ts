// The browser's half of the sign-in (Task 4.8): the slow work that the server never does.
//
// A password is typed, turned into a key here with PBKDF2, and sent as that key alone. The server stores the hash of
// the key. `deriveAuthKey` computes what `authKey` in tests/helpers/server.ts computes: PBKDF2-SHA256 over the
// password with the salt and the count of iterations, XOR-ed with a stain, the SHA-256 of the address, the salt and
// the count, then hashed once more, as base64. The work runs off the thread of the page, so the page stays usable
// while it does.
//
// Nothing here writes a log, a store of the browser or an address: a key exists for the one request that carries it.

import { ApiError } from '../../shared/api';
import { session } from '../api';

/**
 * The count of iterations the browser's PBKDF2 runs for a new password, and the least the server stores (Task 4.6).
 * It was raised from 310,000 (issue #309): a sign-in derives with the count the server answers, so a password set
 * before still signs in, and nobody sets it again for this.
 */
export const KDF_ITERATIONS = 600_000;

const encoder = new TextEncoder();

/** Bytes as standard base64, as a key a browser derived is sent (the base64 of 32 bytes). */
const base64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

/** Whether the browser can do the work at all: WebCrypto is there on a secure page alone. */
const canDerive = (): SubtleCrypto | undefined => globalThis.crypto?.subtle;

/**
 * The key the server compares for an administrator: derived from the password, the salt and the address, in the
 * shape a salt of 16 bytes gives. It is refused (the promise is rejected) when the browser cannot derive it.
 */
export async function deriveAuthKey(email: string, password: string, salt: string, iterations: number): Promise<string> {
  const subtle = canDerive();
  if (!subtle) throw new Error('This browser cannot turn a password into a key.');
  const material = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(salt), iterations, hash: 'SHA-256' }, material, 256));
  const stain = new Uint8Array(await subtle.digest('SHA-256', encoder.encode(`${email.toLowerCase()}\n${salt}\n${iterations}`)));
  const mixed = derived.map((byte, at) => byte ^ stain[at % stain.length]!);
  return base64(new Uint8Array(await subtle.digest('SHA-256', mixed)));
}

/** The least a new password has, in characters. */
export const LEAST_PASSWORD = 12;

/**
 * Why a new password cannot be used, in one sentence of the page, or nothing when it can: at least
 * `LEAST_PASSWORD` characters, and typed twice the same.
 */
export function passwordProblem(password: string, again: string): string {
  if (password.length < LEAST_PASSWORD) return `Use at least ${LEAST_PASSWORD} characters.`;
  if (password !== again) return 'The two passwords do not match.';
  return '';
}

/** A new password as the routes take it (J.2): a salt of 16 bytes drawn by chance, the page's count of iterations, and the key derived with the address. */
export async function newPassword(email: string, password: string): Promise<{ salt: string; iterations: number; authKey: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = base64(bytes);
  return { salt, iterations: KDF_ITERATIONS, authKey: await deriveAuthKey(email, password, salt, KDF_ITERATIONS) };
}

/** The administrator signed in to this browser, or null: for nobody, and for any answer but a clear one. */
export async function loggedInAdmin(): Promise<{ id: string; email: string } | null> {
  try {
    return (await session()).admin;
  } catch {
    return null;
  }
}

/** What the sign-in says for a wrong password and for an unknown address alike: one sentence, so neither can be told from the other. */
export const WRONG = 'That email and password do not match.';

/**
 * One sentence, which a person understands, for a way the server answered other than the one asked for (J.3). The
 * code decides the words: what a server wrote is never shown, and no token, key or address is in them.
 */
export function failure(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'wrong-credentials':
        return WRONG;
      case 'too-many':
        return 'We received too many attempts from this address in a minute, so please wait a minute and try again.';
      case 'bot':
        return 'The bot check could not be run. Please try again.';
      case 'not-configured':
        return 'Signing in is not set up on the server yet, so nobody can be signed in at the moment.';
      case 'invalid-link':
      case 'invalid-token':
        return 'This link does not work. It may have been used already or have run out, so please ask for a new one.';
      case 'wrong-email':
        return 'This link was made for another address, so it cannot be used here.';
      case 'already-admin':
        return 'An administrator with this address exists already, so sign in instead or ask for a link to reset the password.';
      case 'already-set-up':
        return 'This website is already set up, so the setup is closed.';
      case 'wrong-key':
      case 'wrong-setup-key':
        return 'That setup key is not the right one.';
      case 'cross-origin':
        return 'The request did not come from this website, so it was refused.';
      default:
        break;
    }
  }
  return 'We could not reach the server just now: check your connection and try again.';
}
