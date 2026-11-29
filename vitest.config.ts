import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Without this, a stylesheet read with ?raw comes to a test as an empty string.
    css: true,
    // A test that holds markup is written in TSX.
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/generated/**/*.test.ts', 'tests/pages/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
