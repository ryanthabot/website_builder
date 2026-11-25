import { defineConfig, devices } from '@playwright/test';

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
  ],
  webServer: {
    command: 'npm run dev -- --port 5199',
    port: 5199,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
