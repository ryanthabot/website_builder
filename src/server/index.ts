import { cleanup } from './cleanup';
import { appPage, error, secured } from './security';
import { handle } from './router';

/** `/api` and everything under it goes to the router. */
const isApi = (pathname: string): boolean => pathname === '/api' || pathname.startsWith('/api/');

/** `/d/*` (a private link) and `/admin/*` are the app's own pages. */
const isAppPage = (pathname: string): boolean =>
  pathname === '/d' || pathname.startsWith('/d/') || pathname === '/admin' || pathname.startsWith('/admin/');

/** "1 draft", "2 photo files". */
const count = (howMany: number, noun: string): string => `${howMany} ${noun}${howMany === 1 ? '' : 's'}`;

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    try {
      if (isApi(pathname)) return await handle(request, env, ctx);
      // The app page is never cached and never indexed, so a private link or an admin page stays out of search engines.
      if (isAppPage(pathname)) return await appPage(request, env);
      // Everything else is a file or a page in `public/`, which the asset layer answers, with the not-found page for
      // an address that matches nothing. The security headers are put on here too: Cloudflare applies `_headers` to
      // the files it serves itself, and never to an answer that goes through the Worker.
      return secured(await env.ASSETS.fetch(request));
    } catch (failure) {
      console.error(`${request.method} ${pathname}: the server failed.`, failure);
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
