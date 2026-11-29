import { json } from '../security';

/** The library a design is made with. A design keeps its version, so one made before a change can still be drawn the same. */
export const LIBRARY_VERSION = '1';

/** The most photos one design may hold (J.1: the 31st is refused). */
export const MAX_PHOTOS = 30;

/** The most saved versions one design may hold (J.1: a save that would make another answers 429 `too-many`). */
export const MAX_VERSIONS = 20;
/** The most all the versions of one design may hold, in bytes: 2 MB. */
export const MAX_DESIGN_BYTES = 2 * 1024 * 1024;
/** The most messages one design holds (J.1: the 201st is refused with 429 `too-many`). The admin's route of J.2 takes the same cap, as does the message a save adds, by an administrator or by a client with a note. */
export const MESSAGE_CAP = 200;

/** The most bytes a thumb may have: 300 KB. A thumb is shown small, so it is kept small; a master keeps 4 MB (`PHOTO_LIMIT`). */
export const THUMB_LIMIT = 300 * 1024;
/** The most the photo store takes in one day over the whole service, in bytes: 1 GB. */
export const DAILY_PHOTO_BYTES = 1024 * 1024 * 1024;
/** The most uploads one design takes in its life. A delete gives a place back among the thirty, never an upload. */
export const MAX_UPLOADS = 60;
/** The most uploads one address makes in a minute, as `wrangler.jsonc` gives the binding `UPLOAD_LIMITER`, and as the database counts when it is missing. */
export const UPLOAD_LIMIT = 60;

/**
 * `GET /api/config`: what the page needs before it can start (J.1). Nothing here is a secret. The site key is public:
 * it is the secret key, which never leaves the Worker, that says whether a token may be trusted.
 */
export function config(_request: Request, env: Pick<Env, 'TURNSTILE_SITE_KEY'>): Response {
  return json({ ok: true, libraryVersion: LIBRARY_VERSION, turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? '', maxPhotos: MAX_PHOTOS });
}
