// The settings file of a run of Playwright (issue #326): the second way for #245, item 10.
//
// The dev server a run starts reads its settings through the loader of `@cloudflare/vite-plugin`. With no environment
// name, that loader reads `.dev.vars` from the root of the tree, where a developer keeps a real sending key. So on such
// a machine `npm run test:e2e` would send real mail from the specs that send a design. With an environment name it reads
// `.dev.vars.<name>` first, and that file alone when it exists (wrangler 4.168.0, `loadDotDevDotVars`). A run gives the
// name `e2e` to the server (playwright.config.ts, `CLOUDFLARE_ENV` in the `env` of `webServer`) and this file writes
// `.dev.vars.e2e` from the committed example: test values only, so no real key can be in it. A developer's own `.dev.vars`
// is never read, moved or written.
//
// This file is both the first step of the command of `webServer` (`node scripts/dev-vars.mjs write`, which runs before
// the server starts) and the `globalTeardown` of the run. The teardown does not remove the file at once: Playwright runs
// it while the server is still up, and a server that is alive when its file goes restarts on a developer's file. It
// removes the file in a handler of the runner's `exit`, which runs after Playwright has stopped the server. A run whose
// server fails to start runs no teardown hook at all, and leaves the file: test values only, ignored by git, and written
// again by the next run.
//
// It is plain JavaScript because the command runs it with Node, not through Vite.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The environment a run starts the dev server under. */
export const OWN_ENVIRONMENT = 'e2e';

/** The file of the run, in the root of the tree. The ignore rule `.dev.vars*` of .gitignore covers it. */
export const OWN_FILE = `.dev.vars.${OWN_ENVIRONMENT}`;

/** The committed example the file is written from. It is held to test values only by tests/unit/plan-task-4-2.test.ts. */
const EXAMPLE = '.dev.vars.example';

/**
 * Writes the file of the run in `folder` from the committed example, and says whether it wrote. A file that already
 * holds the example is left alone: a run that touched it would restart the server of a run still going in the same tree.
 * It refuses an example that holds a sending key, and writes nothing then.
 */
export function writeOwn(folder) {
  const example = readFileSync(join(folder, EXAMPLE), 'utf8');
  if (/^RESEND_API_KEY=.+$/m.test(example)) {
    throw new Error(`${EXAMPLE} holds a sending key (RESEND_API_KEY). The file of a run may hold test values only: empty it in ${EXAMPLE}. A real key belongs in a settings file of your own, which a run never reads.`);
  }
  const target = join(folder, OWN_FILE);
  if (existsSync(target) && readFileSync(target, 'utf8') === example) return false;
  writeFileSync(target, example);
  return true;
}

/** Removes the file of the run in `folder`. When nothing is there, nothing is done. */
export function removeOwn(folder) {
  rmSync(join(folder, OWN_FILE), { force: true });
}

/** What removes the file of the run in `folder` when the process exits. */
export const removeAtExit = (folder) => () => removeOwn(folder);

/** The `globalTeardown` of playwright.config.ts. It is run in the runner's own process, once, after the tests and before
 * the server is stopped, on a run that fails too. It only registers the removal for the exit of that process.
 *
 * The folder is the one of the configuration file: the step wrote the file there, as Playwright runs the command of the
 * server in that folder. `rootDir` is not it: in a hook it is the folder of the tests (`tests/` here), as a whole run
 * showed, where the file stayed. With no configuration file nothing is removed: the folder is not guessed.
 */
export default function teardown(config) {
  if (!config.configFile) return;
  process.on('exit', removeAtExit(dirname(config.configFile)));
}

// Run as a script, which is the first step of the command of the dev server: `node scripts/dev-vars.mjs write`, in the
// folder of the configuration. Loaded as the teardown, none of this runs.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== 'write') {
    console.error('Usage: node scripts/dev-vars.mjs write   (the first step of the command of the dev server, in the folder of playwright.config.ts)');
    process.exit(2);
  }
  writeOwn(process.cwd());
}
