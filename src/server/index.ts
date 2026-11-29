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

/** The hosts that stay on HTTP: the dev runtime, the preview of the build and the browser tests. Exactly these, with or without a port. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * A request that came over HTTP, from a host that is not local, is answered here, before any answer is made: 308 to the
 * same address over HTTPS, its path and its query whole, with the method and the body kept (issue #318). Over HTTP a
 * sign-in would send its key in the clear, and the pages that sell the sites would be answered where the address bar
 * says "Not secure". A file is the asset layer's to answer without the Worker: the zone's own "Always Use HTTPS" sends
 * those over too (Part 5). A local request and one over HTTPS give null, and go on as before.
 */
const toHttps = (url: URL): Response | null => {
  if (url.protocol !== 'http:' || LOCAL_HOSTS.has(url.hostname)) return null;
  const target = new URL(url);
  target.protocol = 'https:';
  return new Response(null, { status: 308, headers: { Location: target.href } });
};

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const away = toHttps(url);
    if (away) return away;
    const { pathname } = url;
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
