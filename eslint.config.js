import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // `dist-pages/` is what `vite build --config vite.pages.config.ts` writes: the script of `npm run pages`.
  // `public/consent.js` is written by `npm run pages` only when a tool is on: it runs in a browser page, and is not source.
  { ignores: ['dist/**', 'dist-pages/**', 'public/consent.js', '.wrangler/**', 'Website Redesign Kit/**', 'artifacts/**', 'gallery-out/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // `eslint .` reads every plain script as code, and a flat config assumes no globals. So each script is given the
  // globals of its runtime that it uses, and only those: no-undef stays on, and a mistyped name is still reported.
  // These run with Node.
  {
    files: ['scripts/**/*.mjs', 'src/site/generator/check-site.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  // This one also draws in a browser page, where it uses two more.
  {
    files: ['scripts/make-placeholders.mjs'],
    languageOptions: { globals: { document: 'readonly', Image: 'readonly' } },
  },
  // Lighthouse's check reads the site's sitemap with fetch, and takes the path of each address with URL (scripts/lighthouse.mjs).
  {
    files: ['scripts/lighthouse.mjs'],
    languageOptions: { globals: { fetch: 'readonly', URL: 'readonly' } },
  },
  // The guard of the repository calls the API of GitHub with fetch, and bounds each call with AbortSignal (scripts/gh-guard.mjs).
  {
    files: ['scripts/gh-guard.mjs'],
    languageOptions: { globals: { fetch: 'readonly', AbortSignal: 'readonly' } },
  },
  // The port of the kit's form endpoint runs on a Worker, and puts a line on its console when the sending service
  // refuses a send (Appendix H, row 5).
  {
    files: ['src/site/generator/worker/inquiry.js'],
    languageOptions: { globals: { console: 'readonly', fetch: 'readonly', Response: 'readonly', TextDecoder: 'readonly', URL: 'readonly', URLSearchParams: 'readonly' } },
  },
  // The interactions of a client site run in a browser page.
  {
    files: ['src/site/behaviours/*.js'],
    languageOptions: { globals: { document: 'readonly', window: 'readonly', location: 'readonly', fetch: 'readonly', getComputedStyle: 'readonly', IntersectionObserver: 'readonly' } },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
