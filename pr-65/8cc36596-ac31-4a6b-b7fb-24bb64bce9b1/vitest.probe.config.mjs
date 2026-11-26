// Used only by artifacts/issue-60/probe.mjs: the settings of vitest.config.ts, for the copies the probe makes.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: process.cwd(),
  test: {
    include: ['artifacts/issue-60/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
