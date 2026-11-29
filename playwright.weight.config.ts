import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { portOf } from './playwright.config';

/**
 * One project, `weight`, and one spec, tests/e2e/public-weight.spec.ts (Task 3.9): the weight of a public page's first
 * screen is read where a visitor gets the page, the production build served by `vite preview`. The dev server is not
 * that: it adds its own client and serves every module on its own, which no visitor downloads (on `/`, about 225 kB
 * more before `load`). The script `test:weight` (package.json) runs it: `npm run test:weight`.
 *
 * It is a configuration of its own, and not a second server in playwright.config.ts. A Playwright run starts every
 * server its configuration names: as a second server there, the preview was started by the sweep's runs and by the
 * end-to-end runs too, which build the site beside the dev server and have nothing to do with it (CI run 46151688918
 * on `4d5b980`: seventeen sweep jobs failed inside a minute). With this file those runs start exactly the server they
 * started before, and this one starts exactly its own.
 *
 * The preview's port stands next to the dev server's, and follows it when `DEV_SERVER_PORT` names one, so the two are
 * never the same and two trees on one machine draw two pairs.
 */
const folder = fileURLToPath(new URL('.', import.meta.url));
const port = portOf(folder);
const previewPort = port < 65_535 ? port + 1 : port - 1;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { trace: 'retain-on-failure', baseURL: `http://localhost:${previewPort}` },
  projects: [{ name: 'weight', testMatch: /tests\/e2e\/public-weight\.spec\.ts/ }],
  // The production build (`npm run pages` first, then `vite build`), served as a visitor gets it.
  // `--strictPort`: a taken port stops Vite. `reuseExistingServer: false`: a taken port stops the run. A run never
  // reads a server it did not start.
  // Both halves go through npm: a Playwright run starts this command in a plain shell, where `vite` is on no path
  // (CI run 46151688918: "/bin/sh: 1: vite: not found"). Only an npm script has node_modules/.bin on its path.
  webServer: {
    command: `npm run build && npm run preview -- --port ${previewPort} --strictPort`,
    port: previewPort,
    reuseExistingServer: false,
    timeout: 120_000,
    // Issue #302: the two example posts of the blog are drafts, and the weight reading reads every post the build wrote
    // (tests/e2e/public-weight.spec.ts). The dev server is given the same (playwright.config.ts).
    env: { BLOG_DRAFTS: '1' },
  },
});
