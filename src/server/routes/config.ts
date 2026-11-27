import { json } from '../security';

/** The library a design is made with. A design keeps its version, so one made before a change can still be drawn the same. */
export const LIBRARY_VERSION = '1';

/** The most photos one design may hold (J.1: the 31st is refused). */
export const MAX_PHOTOS = 30;

/**
 * `GET /api/config`: what the page needs before it can start (J.1). Nothing here is a secret. The site key is public:
 * it is the secret key, which never leaves the Worker, that says whether a token may be trusted.
 */
export function config(_request: Request, env: Pick<Env, 'TURNSTILE_SITE_KEY'>): Response {
  return json({ ok: true, libraryVersion: LIBRARY_VERSION, turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? '', maxPhotos: MAX_PHOTOS });
}
