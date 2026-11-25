import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', '.wrangler/**', 'Website Redesign Kit/**', 'artifacts/**', 'gallery-out/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // The scripts run in Node, and a flat config assumes no globals. Only the two the scripts
  // use are named here, so no-undef stays on and a mistyped name is still reported.
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
