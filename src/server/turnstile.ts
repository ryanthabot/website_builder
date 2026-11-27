// The bot check: Cloudflare Turnstile, verified on the server (Task 4.2).
//
// The order of Part 4 puts it after the rate limit and before anything is read out of the body. Nothing is logged
// here: neither the secret nor a token is ever written down.

/** Cloudflare's published test secret, and the token its test widget gives. Both are public, and both always pass. */
const TEST_SECRET = '1x0000000000000000000000000000000AA';
const DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Cloudflare says a token is at most this long. A longer one is refused without a call. */
const LONGEST_TOKEN = 2048;

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: 'not-configured' | 'missing' | 'rejected' | 'wrong-host' | 'unreachable' };

/**
 * Whether a token may be trusted. With no secret it answers `not-configured`, and so it does with Cloudflare's
 * published test secret outside development: the route that needs it then stays closed. In development only, and only
 * with that test secret, the published dummy token is accepted without a call, so that a builder needs no network.
 * Everywhere else the token is sent to Cloudflare, and the hostname is compared when `TURNSTILE_EXPECTED_HOST` is set.
 */
export async function verifyTurnstile(
  env: Pick<Env, 'ENV' | 'TURNSTILE_SECRET_KEY' | 'TURNSTILE_EXPECTED_HOST'>,
  token: string,
  ip: string,
): Promise<TurnstileResult> {
  const secret = env.TURNSTILE_SECRET_KEY;
  // Cloudflare's published test secret makes the published dummy token pass, so outside development it is no secret
  // at all: with it the route stays closed, as with no secret.
  if (!secret || (secret === TEST_SECRET && env.ENV !== 'development')) return { ok: false, reason: 'not-configured' };
  if (!token) return { ok: false, reason: 'missing' };
  if (env.ENV === 'development' && secret === TEST_SECRET && token === DUMMY_TOKEN) return { ok: true };
  if (token.length > LONGEST_TOKEN) return { ok: false, reason: 'rejected' };
  let reply: { success?: unknown; hostname?: unknown };
  try {
    const res = await fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    reply = (await res.json()) as typeof reply;
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  if (reply?.success !== true) return { ok: false, reason: 'rejected' };
  const expected = env.TURNSTILE_EXPECTED_HOST;
  if (expected && String(reply.hostname ?? '').toLowerCase() !== expected.toLowerCase()) return { ok: false, reason: 'wrong-host' };
  return { ok: true };
}
