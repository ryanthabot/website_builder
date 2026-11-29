import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ProjectFile } from '../../src/site/generator/project';

export type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };

/** Writes a project to a folder, exactly as it would be unzipped. */
export function writeProject(dir: string, files: ProjectFile[]): string {
  for (const file of files) {
    mkdirSync(dirname(join(dir, file.path)), { recursive: true });
    writeFileSync(join(dir, file.path), file.data);
  }
  return dir;
}

/**
 * The folders the Workers of this process were loaded from (issue #312, item 9). Vitest ends the process a file of tests
 * ran in with a signal, which runs no handler of `exit`, so the folders are removed by the file that asked for them, once
 * its tests have run: `removeLoadedWorkers`.
 */
const loaded: string[] = [];

/** Loads the generated Worker in Node, from a private folder that Node treats as ES modules. */
export async function loadWorker(files: ProjectFile[]): Promise<Worker> {
  const dir = mkdtempSync(join(tmpdir(), 'wc-worker-'));
  loaded.push(dir);
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeProject(dir, files.filter((f) => f.path === 'site.config.js' || f.path.startsWith('src/')));
  // Node loads a module written with import and export through require as well, from Node 22.12. A dynamic import made
  // with `new Function` has no import callback under the test runner, so no Worker test could run.
  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default as Worker;
}

/**
 * Removes every folder a Worker of this process was loaded from, and gives back those still there. Called once the tests
 * that use the Workers have run: the modules are in Node by then, and nothing is read from the folder again. Before, each
 * run of the unit suite left one folder per Worker under the machine's temp folder, 21,340 of them on one machine.
 */
export function removeLoadedWorkers(): string[] {
  const left: string[] = [];
  for (const folder of loaded.splice(0)) {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    if (existsSync(folder)) left.push(folder);
  }
  return left;
}

export const bytesOf = (data: string | Uint8Array): number => (typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength);
export const textOf = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data));
