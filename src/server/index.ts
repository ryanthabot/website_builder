import { cleanup } from './cleanup';
import { appPage, error, notFoundPage, secured } from './security';
import { handle } from './router';

/** `/api` and everything under it goes to the router. */
const isApi = (pathname: string): boolean => pathname === '/api' || pathname.startsWith('/api/');

/** `/d/*` (a private link) and `/admin/*` are the app's own pages. */
const isAppPage = (pathname: string): boolean =>
  pathname === '/d' || pathname.startsWith('/d/') || pathname === '/admin' || pathname.startsWith('/admin/');

/** What a path is, for the log. Never the path itself: a private link's path holds its token. */
const kindOf = (pathname: string): string => (isApi(pathname) ? 'the API' : isAppPage(pathname) ? 'an app page' : 'a file or a page');

/** "1 draft", "2 photo files". */
const count = (howMany: number, noun: string): string => `${howMany} ${noun}${howMany === 1 ? '' : 's'}`;

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    try {
      if (isApi(pathname)) return await handle(request, env, ctx);
      // The app page is never cached and never indexed, so a private link or an admin page stays out of search engines.
      if (isAppPage(pathname)) return await appPage(request, env);
      if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, 'method-not-allowed', { allowed: ['GET', 'HEAD'] });
      // Everything else is a file or a page in `public/`. A file is the asset layer's to answer, and it puts `_headers`
      // on it. An address that matches nothing is the Worker's own answer, the not-found page with the headers: left
      // to the asset layer it would come without them. The runtime calls the Worker here because `not_found_handling`
      // is not set (wrangler.jsonc).
      const file = await env.ASSETS.fetch(request);
      return file.status === 404 ? await notFoundPage(request, env) : secured(file);
    } catch (failure) {
      console.error(`The server failed on a request for ${kindOf(pathname)} and answered 500.`, failure);
      return error(500, 'server-error');
    }
  },

  // Every night at 03:17 UTC (`triggers.crons` of wrangler.jsonc): drafts that were never sent, their photos, and
  // expired one-time links are removed. What was removed is written in the log, with numbers and no names.
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      cleanup(env).then(
        ({ designs, objects, links }) => console.log(`The nightly cleanup removed ${count(designs, 'draft')}, ${count(objects, 'photo file')} and ${count(links, 'expired link')}.`),
        (failure: unknown) => console.error('The nightly cleanup failed. It stops there, and runs again tomorrow.', failure),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
