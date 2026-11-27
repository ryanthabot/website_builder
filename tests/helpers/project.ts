import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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

/** Loads the generated Worker in Node, from a private folder that Node treats as ES modules. */
export async function loadWorker(files: ProjectFile[]): Promise<Worker> {
  const dir = mkdtempSync(join(tmpdir(), 'wc-worker-'));
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeProject(dir, files.filter((f) => f.path === 'site.config.js' || f.path.startsWith('src/')));
  // Node loads a module written with import and export through require as well, from Node 22.12. A dynamic import made
  // with `new Function` has no import callback under the test runner, so no Worker test could run.
  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default as Worker;
}

export const bytesOf = (data: string | Uint8Array): number => (typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength);
export const textOf = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data));
