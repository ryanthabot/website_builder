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

const folder = fileURLToPath(new URL('.', import.meta.url));
const port = portOf(folder);

/**
 * The port of the preview server of the production build, which the project `weight` reads. It stands next to the dev
 * server's port, and follows it when `DEV_SERVER_PORT` names one.
 */
const previewPort = port < 65_535 ? port + 1 : port - 1;

/**
 * What holds for both servers a run starts. `--strictPort`: a taken port stops Vite. It never moves to the next one,
 * which no run would read. `reuseExistingServer: false`: a taken port stops the run, with the port in its message. A run
 * never tests a server it did not start.
 */
const own = {
  reuseExistingServer: false,
  timeout: 120_000,
};

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  // Task 4.1: the address of every end-to-end test is the dev server's own, on the port `webServer` starts it on.
  use: { trace: 'retain-on-failure', baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'sweep', testMatch: /tests\/sweep\/.*\.spec\.ts/ },
    // From Task 4.1 on, tests/e2e/api holds the end-to-end tests. The script `test:e2e` (package.json) carries
    // --pass-with-no-tests, which Task 4.12 removes once the whole journey is a test.
    // Task 3.9: tests/e2e/public-weight.spec.ts is read by no end-to-end project. It has the project `weight`.
    { name: 'e2e', testMatch: /tests\/e2e\/.*\.spec\.ts/, testIgnore: /tests\/e2e\/public-weight\.spec\.ts/, use: { ...devices['Desktop Chrome']! } },
    { name: 'e2e-phone', testMatch: /tests\/e2e\/.*\.spec\.ts/, testIgnore: /tests\/e2e\/public-weight\.spec\.ts/, use: { ...devices['Pixel 5']! } },
    { name: 'tools', testMatch: /tests\/tools\/.*\.spec\.ts/, workers: 4 },
    // Task 3.9: the weight of a public page's first screen is measured where a visitor gets the page, the production
    // build served by `vite preview`. The dev server is not that: it adds its own client and serves every module on
    // its own, which no visitor downloads (on `/`, about 225 kB more before `load`). This project reads that spec and
    // nothing else, on the preview server's address.
    { name: 'weight', testMatch: /tests\/e2e\/public-weight\.spec\.ts/, use: { ...devices['Desktop Chrome']!, baseURL: `http://localhost:${previewPort}` } },
  ],
  // Each server a run starts is its own: see `own` above.
  webServer: [
    {
      command: `npm run dev -- --port ${port} --strictPort`,
      port,
      ...own,
      // Task 3.10: the two example posts of the blog are drafts. The tests need them, and nowhere else is a draft built.
      env: { BLOG_DRAFTS: '1' },
    },
    // Task 3.9: the production build (`npm run pages` first, then `vite build`), served as a visitor gets it, for the project `weight`.
    {
      command: `npm run build && vite preview --port ${previewPort} --strictPort`,
      port: previewPort,
      ...own,
    },
  ],
});
