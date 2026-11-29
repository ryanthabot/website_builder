import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * A folder under the machine's temp folder, made for this process alone and removed when the process ends (issue #312,
 * item 9).
 *
 * A worker of Playwright, and the process Vitest runs a file of tests in, each ends when its work is done: the handler
 * of `exit` then removes the folder, with synchronous work alone, as an `exit` handler may. So a run leaves behind no
 * folder of those its servers and its Workers were loaded from, whether its tests passed or failed. Before, each worker
 * of every run left one: 6,607 `website-creator-library-` and 21,340 `wc-worker-` folders were counted under the temp
 * folder of one machine on 2026-11-29.
 *
 * Only the folder made here is ever removed, never the folder it lies under. A process that is killed outright runs no
 * handler, and its folder stays: that is the one case this cannot reach.
 */
export function tempFolder(name: string): string {
  const folder = mkdtempSync(join(tmpdir(), name));
  process.on('exit', () => {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // Nothing more can be done while the process ends, and a fault here would change how it ended.
    }
  });
  return folder;
}
