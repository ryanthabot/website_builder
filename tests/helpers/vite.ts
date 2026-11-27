import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';

let started: Promise<ViteDevServer> | undefined;

/** One Vite server for this process, started as `tests/helpers/page.ts` starts its own. */
const server = (): Promise<ViteDevServer> =>
  (started ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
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
