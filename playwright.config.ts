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
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'sweep', testMatch: /tests\/sweep\/.*\.spec\.ts/ },
    // No end-to-end test exists until Task 4.12. Until then `npm run test:e2e` (package.json)
    // passes with none, because Playwright 1.65.1 has no passWithNoTests for one project.
    // Task 4.12 removes that flag from the script.
    { name: 'e2e', testMatch: /tests\/e2e\/.*\.spec\.ts/, use: { ...devices['Desktop Chrome']! } },
    { name: 'e2e-phone', testMatch: /tests\/e2e\/.*\.spec\.ts/, use: { ...devices['Pixel 5']! } },
    { name: 'tools', testMatch: /tests\/tools\/.*\.spec\.ts/, workers: 4 },
  ],
  // `--strictPort`: a taken port stops Vite. It never moves to the next one, which no run would read.
  // `reuseExistingServer: false`: a taken port stops the run, with the port in its message. A run never tests a server
  // it did not start.
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
