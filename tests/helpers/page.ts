import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type { Behaviour } from '../../src/site/contract/section';
import { createServer } from 'vite';

/**
 * The plan's own script builder. `scripts.ts` reads each interaction with `?raw`, which only Vite resolves, and the
 * loader of Playwright is not Vite. So the module is loaded through Vite, once for each worker, and never copied.
 */
let loading: Promise<typeof import('../../src/site/generator/scripts')> | undefined;
const builder = (): Promise<typeof import('../../src/site/generator/scripts')> =>
  (loading ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  }).then((vite) => vite.ssrLoadModule('/src/site/generator/scripts.ts') as Promise<typeof import('../../src/site/generator/scripts')>));

/** Opens a fixture page with the given interactions wired in, served from memory. `transform` changes the page before it is served. */
export async function openFixture(page: Page, name: string, behaviours: Behaviour[], respond?: () => Response, transform?: (html: string) => string) {
  const { buildClientScript } = await builder();
  const html = readFileSync(join('tests/fixtures/pages', `${name}.html`), 'utf8').replace(
    '/*__SCRIPT__*/',
    buildClientScript(behaviours),
  );
  await page.route('http://site.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/inquiry') {
      // A fetch `Response` is not what `fulfill` reads: it takes the status, the type and the text apart.
      const answer = await (respond ? respond() : new Response('{"ok":false}', { status: 502 }));
      return route.fulfill({ status: answer.status, contentType: 'application/json', body: await answer.text() });
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: transform ? transform(html) : html });
  });
  await page.goto('http://site.test/');
}
