// The route by which whoever holds a private link deletes its design (Task 4.13, J.1).
//
// Deleting is the holder's own act, as approving is: no account, and no bot check, because a delete makes nothing
// public. The order of checks is the one of Part 4: the site (the router refuses another site with 403), the rate limit
// (429 `too-many`, under a name of its own, counted before the link is looked up, so a wrong link is counted too), then
// the private link. A wrong or unknown link answers 404 `not-found`, the same as a missing route, so it cannot be told
// from a real one: that holds for a second delete too.
//
// The removal is `eraseDesign` (erase.ts), on the server's own stores. The design is found by the hash of its link, and
// what reaches the store is the design's id as its row holds it: nothing from the request reaches a file path.
//
// Nothing is written to the log here. A private link's path holds its token, and the database holds the hash of it.
import { eraseDesign } from '../erase';
import { storesOf } from '../cleanup';
import { db, type Row } from '../db';
import type { Params } from '../router';
import { checkRate, rateKey } from '../ratelimit';
import { Refusal, json, tokenHash } from '../security';

/** The row of the design a private link names. A wrong or unknown link answers 404, as a missing route does. */
async function byToken(env: Env, token: string): Promise<Row> {
  const row = await db(env).one('SELECT id FROM designs WHERE token_hash = ?', tokenHash(token));
  if (!row) throw new Refusal(404, 'not-found');
  return row;
}

/**
 * Whether a request may go on: five a minute for a visitor, on the binding of the submit limit, as `limited` in
 * designs.ts counts the others. A delete is counted under a name of its own, so a save of the same address is neither
 * counted with it nor held by it.
 */
async function limited(request: Request, env: Env): Promise<void> {
  if (!(await checkRate(env, 'SUBMIT_LIMITER', rateKey(request, env, 'delete')))) throw new Refusal(429, 'too-many');
}

/**
 * `DELETE /api/designs/:token`: removes the design, every version, every message and every photo, from the database and
 * from the photo store, and answers `{ ok: true }`. When another request took the design between the lookup and the
 * erase, it is nobody's now, and the answer is the one of a link that is not one: 404 `not-found`.
 */
export async function deleteDesign(request: Request, env: Env, _ctx: ExecutionContext | undefined, params: Params): Promise<Response> {
  // Counted first, before the private link is looked up: a wrong link is counted too.
  await limited(request, env);
  const row = await byToken(env, params.token ?? '');
  const { db: erase, storage } = storesOf(env);
  if ((await eraseDesign(erase, storage, row.id as string)) === null) throw new Refusal(404, 'not-found');
  return json({ ok: true });
}
