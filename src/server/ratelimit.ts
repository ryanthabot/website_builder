import { clientIp } from './security';

/** The limits `wrangler.jsonc` gives the two bindings: five a minute. The database counts the same when a binding is missing. */
const LIMIT = 5;
const MINUTE = 60_000;

export type Limiter = 'SUBMIT_LIMITER' | 'LOGIN_LIMITER';

/** Whether the missing binding was already said in this Worker's log: once, and not on every request. */
let said = false;
/** The creating of the fallback table, once for this Worker. It is tried again when it fails. */
let created: Promise<void> | null = null;
/** The last minute whose old rows were swept, so that the sweep runs once a minute and not on every request. */
let swept = -1;

/**
 * `<name>:<ip>`. While `ENV` is exactly `development`, a request header `x-test-rate-key` replaces the address, which
 * is how the tests use the real limiter without slowing each other down. The header is ignored everywhere else, so a
 * visitor can never pick a fresh limit with every request.
 */
export function rateKey(request: Request, env: Pick<Env, 'ENV'>, name: string): string {
  const test = env.ENV === 'development' ? request.headers.get('x-test-rate-key') : null;
  return `${name}:${test || clientIp(request)}`;
}

/**
 * Whether a request may go on. A limiter that fails refuses: a request is never let through unchecked. When the
 * binding is missing, because the owner's plan does not have it, the request is counted in a small database table and
 * that is said once in the log.
 */
export async function checkRate(env: Env, binding: Limiter, key: string): Promise<boolean> {
  const limiter = env[binding];
  if (typeof limiter?.limit === 'function') {
    try {
      return (await limiter.limit({ key })).success === true;
    } catch {
      return false;
    }
  }
  return countInDatabase(env, binding, key);
}

/**
 * The fallback count. The database holds no address and no tracking data (`vision.md`), so a row is never named by the
 * key, which holds the address: it is named by a signature of the key under `SESSION_SECRET`. Without that secret
 * nothing can be counted, and the request is refused.
 */
async function countInDatabase(env: Env, binding: Limiter, key: string): Promise<boolean> {
  try {
    if (!env.DB || !env.SESSION_SECRET) return false;
    if (!said) {
      console.log(`${binding} is missing, so requests are counted in the database table rate_counts.`);
      said = true;
    }
    created ??= env.DB.exec('CREATE TABLE IF NOT EXISTS rate_counts (signature TEXT NOT NULL, minute INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY (signature, minute))').then(
      () => undefined,
      (failure: unknown) => {
        created = null;
        throw failure;
      },
    );
    await created;
    const encoder = new TextEncoder();
    const material = await crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const signature = new Uint8Array(await crypto.subtle.sign('HMAC', material, encoder.encode(key)));
    const name = Array.from(signature, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const minute = Math.floor(Date.now() / MINUTE);
    const row = await env.DB.prepare('INSERT INTO rate_counts (signature, minute, hits) VALUES (?, ?, 1) ON CONFLICT (signature, minute) DO UPDATE SET hits = hits + 1 RETURNING hits')
      .bind(name, minute)
      .first<{ hits: number }>();
    if (minute !== swept) {
      await env.DB.prepare('DELETE FROM rate_counts WHERE minute < ?').bind(minute - 2).run();
      swept = minute;
    }
    return typeof row?.hits === 'number' && row.hits <= LIMIT;
  } catch (failure) {
    console.error(`A request was refused: ${binding} is missing and the database could not count it.`, failure);
    return false;
  }
}
