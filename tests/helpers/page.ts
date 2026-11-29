import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type { Behaviour } from '../../src/site/contract/section';
import { createServer } from 'vite';
import { tempFolder } from './scratch';

/**
 * The plan's own script builder. `scripts.ts` reads each interaction with `?raw`, which only Vite resolves, and the
 * loader of Playwright is not Vite. So the module is loaded through Vite, once for each worker, and never copied.
 *
 * The server is the one `tests/helpers/vite.ts` starts, its two options of its own included (issue #239). It gives no
 * page to a browser and loads this module through `ssrLoadModule` alone, so it is told to look for no dependencies to
 * bundle: told nothing, it crawled `index.html`, and so the whole builder, and printed a failed dependency scan at the
 * start of every sweep job. And it keeps its cache in a folder made for this process under the system's temp folder
 * (`tempFolder`, removed when the process ends: issue #312, item 9), and so never writes into `node_modules/.vite`, the
 * cache of the dev server of the run (pull request #194).
 */
let loading: Promise<typeof import('../../src/site/generator/scripts')> | undefined;
const builder = (): Promise<typeof import('../../src/site/generator/scripts')> =>
  (loading ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    cacheDir: tempFolder('website-creator-library-'),
    optimizeDeps: { noDiscovery: true },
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
