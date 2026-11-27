import { appPage, error, secured } from './security';
import { handle } from './router';

/** `/api` and everything under it goes to the router. */
const isApi = (pathname: string): boolean => pathname === '/api' || pathname.startsWith('/api/');

/** `/d/*` (a private link) and `/admin/*` are the app's own pages. */
const isAppPage = (pathname: string): boolean =>
  pathname === '/d' || pathname.startsWith('/d/') || pathname === '/admin' || pathname.startsWith('/admin/');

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
} satisfies ExportedHandler<Env>;
