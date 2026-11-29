import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

/**
 * The port of the dev server a run of Playwright starts, from 10000 to 19999. It is `DEV_SERVER_PORT` when that is set,
 * and otherwise one drawn from the folder, so that two trees on one machine draw two ports. One fixed port for every
 * tree let a second sweep use the first one's server, and pass or fail on that tree's code. The range is clear of
 * Vite's own ports, of wrangler's 8787 and of the ports a system gives out on its own (32768 and up). When a port of
 * this range cannot be opened on a machine, set `DEV_SERVER_PORT`.
 */
export function portOf(folder: string, setting: string | undefined = process.env.DEV_SERVER_PORT): number {
  if (setting !== undefined && setting !== '') {
    const port = Number(setting);
    if (!Number.isInteger(port) || port < 1024 || port > 65_535) throw new Error(`DEV_SERVER_PORT is "${setting}", and it must be a port from 1024 to 65535.`);
    return port;
  }
  return 10_000 + (createHash('sha256').update(folder).digest().readUInt32BE(0) % 10_000);
}

const port = portOf(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  // Task 4.1: the address of every end-to-end test is the dev server's own, on the port `webServer` starts it on.
  use: { trace: 'retain-on-failure', baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'sweep', testMatch: /tests\/sweep\/.*\.spec\.ts/ },
    // From Task 4.1 on, tests/e2e/api holds the end-to-end tests. The script `test:e2e` (package.json) carries no
    // flag for a project with no test: Task 4.12 took `--pass-with-no-tests` off it once the whole journey was a test.
    // Task 3.9: tests/e2e/public-weight.spec.ts is left out here. It is read on the production build, by the project
    // `weight` of playwright.weight.config.ts. That is a configuration of its own on purpose: a Playwright run starts
    // every server its configuration names, and this one must start exactly the dev server it always started.
    // The specs of tests/e2e/api talk to one database, the dev server's, so they cannot run at once: in CI one file
    // made the first administrator while another asked whether any existed, and one counted the designs while
    // another sent one (issue #229). So they have a project of their own, in ONE worker, one file after another in
    // the order of their names. `admin-auth.spec.ts` comes first by its name: it is the only file that may find no
    // administrator, and it makes the first one. A spec of that folder must not depend on what an earlier file left,
    // except on the first administrator. The specs of the dashboard (issue #240) join this project. The two projects
    // of the browser leave that folder to it and run after it (`dependencies`), because the admin pages make the
    // first administrator too. A run of one spec of the browser alone may say `--no-deps`.
    { name: 'api', testMatch: /tests\/e2e\/api\/.*\.spec\.ts/, workers: 1, fullyParallel: false, use: { ...devices['Desktop Chrome']! } },
    { name: 'e2e', testMatch: /tests\/e2e\/.*\.spec\.ts/, testIgnore: [/tests\/e2e\/api\//, /tests\/e2e\/public-weight\.spec\.ts/], dependencies: ['api'], use: { ...devices['Desktop Chrome']! } },
    { name: 'e2e-phone', testMatch: /tests\/e2e\/.*\.spec\.ts/, testIgnore: [/tests\/e2e\/api\//, /tests\/e2e\/public-weight\.spec\.ts/], dependencies: ['api'], use: { ...devices['Pixel 5']! } },
    { name: 'tools', testMatch: /tests\/tools\/.*\.spec\.ts/, workers: 4 },
  ],
  // Issue #326: the dev server of a run reads `.dev.vars.e2e` and never a developer's `.dev.vars`, where a real sending
  // key may be. `scripts/dev-vars.mjs` is both the first step of the command below, which writes that file from the
  // committed example before the server starts, and this teardown, which removes it when the run is over.
  globalTeardown: 'scripts/dev-vars.mjs',
  // `--strictPort`: a taken port stops Vite. It never moves to the next one, which no run would read.
  // `reuseExistingServer: false`: a taken port stops the run, with the port in its message. A run never tests a server
  // it did not start.
  webServer: {
    // The first step writes the run's own settings file. It runs before the server starts, as `globalSetup` would not:
    // Playwright starts the server first.
    command: `node scripts/dev-vars.mjs write && npm run dev -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
    timeout: 120_000,
    // Task 3.10: the two example posts of the blog are drafts. The tests need them, and nowhere else is a draft built.
    // Issue #326: `CLOUDFLARE_ENV` is the environment the server runs under. With a name, the plugin's loader reads
    // `.dev.vars.<name>` first and that file alone when it exists. It goes in `env`, which is the same on Windows and on
    // Linux; a prefix in the command would not be.
    env: { BLOG_DRAFTS: '1', CLOUDFLARE_ENV: 'e2e' },
  },
});
