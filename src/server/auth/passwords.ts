// What the server keeps of an administrator's password (Task 4.6).
//
// The slow part runs in the administrator's browser: it derives a key from the password with PBKDF2, mixed with a
// stain made of the email, the salt and the count of iterations, and sends that key as `authKey`. The password itself
// never leaves the browser, and never arrives here. The server stores the hash of that key, SHA-256 in hex, and its own
// work is one hash. Nothing is written to the log: a key a browser derived is never logged, as a password is not.
import { sha256, timingSafeEqual } from '../security';

/** The count of iterations the browser's PBKDF2 runs, and the least the server stores: a smaller count would keep a weaker hash. Task 4.8 gives the page the same number. */
export const KDF_ITERATIONS = 310_000;
/** The most the server stores: a count is kept for the life of the account, and a number no page sends is not one. */
export const MAX_ITERATIONS = 2_000_000;

/** Whether a count of iterations is one the server stores. */
export const iterationsOk = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= KDF_ITERATIONS && value <= MAX_ITERATIONS;

/** What is stored for a password: the hash of the key the browser derived, as 64 lower-case hex characters. */
export const passwordHash = (authKey: string): string => sha256(authKey);

/**
 * Whether a key the browser derived is the one stored. The time it takes does not depend on where the two differ: the
 * key is hashed once, and the two hashes are compared without an early exit (`timingSafeEqual`).
 */
export const verifyPassword = (storedHash: unknown, authKey: string): boolean => typeof storedHash === 'string' && timingSafeEqual(storedHash, sha256(authKey));
