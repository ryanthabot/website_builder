import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { tempFolder } from './scratch';

let started: Promise<ViteDevServer> | undefined;

/**
 * One Vite server for this process, started as `tests/helpers/page.ts` starts its own: the two are the same server,
 * options included (issue #239).
 * It loads modules through `ssrLoadModule` only, so it is told to look for no dependencies to bundle: with nothing
 * telling it where to start, it would crawl `index.html`, and so the whole builder. And it keeps its cache in a folder
 * made for this process under the system's temp folder: `node_modules/.vite` is the test server's, and a server in each
 * worker writing into it left the page under test unsettled (pull request #194). That folder goes when the process ends
 * (`tempFolder`, issue #312, item 9): before, each worker of every run left one.
 */
const server = (): Promise<ViteDevServer> =>
  (started ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    cacheDir: tempFolder('website-creator-library-'),
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  }));

/**
 * A module of the project as Vite loads it: the one way a test in Playwright gets the library. Vite resolves what
 * Node cannot: `import.meta.glob`, `?raw`, a JSON file and the JSX of a TSX file, each as the browser gets it.
 * `path` starts from the root of the project, as `/src/site/contract/catalog.ts`.
 */
export async function library<T>(path: string): Promise<T> {
  return (await (await server()).ssrLoadModule(path)) as T;
}
