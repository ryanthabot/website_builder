# Website Creator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Website Creator end to end: a library of 150 layouts under 10 themes, a generator that turns a design into a ready-to-deploy Cloudflare Workers site in the Redesign Kit's layout, a public builder page with wording and photos, an admin dashboard with a review loop and a one-click download, the owner's own public pages with a blog and legal pages, and a cookie banner that asks before anything tracks a visitor.

**Architecture:** One library (`src/site/`) holds the design format, the content format, colour roles, themes, layouts, shared parts and the generator. The same code draws the preview in the browser and writes the files of a downloaded site. The builder page, the client's review page and the admin dashboard are one Preact app served by one Cloudflare Worker, which also holds the small API, a D1 database and an R2 bucket for photos. The owner's public pages (home, prices, how it works, the blog and the legal pages) are written to plain HTML when the project is built, so their content is in the page before any script runs. Client sites are plain HTML, CSS and JavaScript with a Worker that has no dependencies.

**Tech Stack:** TypeScript; Vite; Preact with signals; `preact-render-to-string`; Cloudflare Workers with D1, R2, a rate-limit binding and Turnstile; Resend; `fflate`; `marked` for the owner's Markdown pages; Vitest; Playwright with axe-core; Lighthouse; Node 22 or newer.

## Global Constraints

These apply to every task. The values are copied from `vision.md`.

- The library has 10 themes, 15 section types and 10 layouts per section type: 150 layouts. It has at least 8 colour presets.
- The 15 section types are `header`, `hero`, `trust`, `offers`, `about`, `process`, `features`, `gallery`, `pricing`, `reviews`, `location`, `faq`, `cta`, `contact`, `footer`.
- A site has at least 4 sections and at most 20. Header is first and footer is last. Only `offers`, `features`, `gallery` and `cta` may appear more than once.
- A layout number is never reused. Theme, section, colour-set and role names are never renamed.
- Contrast: 4.5:1 for text. 3:1 for large text, button edges and field borders.
- Layout sweep: 13 widths from 320px to 1920px, zero sideways scroll, for every layout under every theme, with normal, long and minimum content.
- Colours: every contrast pair passes for every preset and for 10,000 random custom colours.
- Accessibility: a label on every field, touch targets of 44px, a visible focus ring on every band, reduced motion respected. The standard is WCAG 2.2 level AA.
- Weight: the first screen of a client site on a phone is at most 300 KB in 15 requests. The same for each of the builder's public pages. Lighthouse on a phone scores 95 or higher, run by hand.
- The server gets 10 milliseconds of processing per request on the free plan. Heavy work runs in the browser.
- A client site has no framework, no build step, no packages, and no third-party script unless the owner switches one on.
- `Website Redesign Kit/` is never modified.
- Payment, AI and visitor accounts are out of scope.
- No real email, deploy, DNS change or secret without the owner's explicit go-ahead.
- Legal pages are drafts with marked blanks. The owner's lawyer reads them in Stage 5. No agent calls a page legally compliant.
- No tool that watches a visitor is switched on by default. When one is on, nothing from it loads before the visitor presses "Accept". "Reject" is as easy as "Accept".
- Every public page of the builder holds its content in its HTML. The designer is the only part that may need a script to appear.
- The accessibility standard is WCAG 2.2 level AA. Automated checks use the axe tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
- Lighthouse on a phone, on every public page of the builder and on a client site: performance 95 or higher, and 100 for accessibility, best practices and search engine optimisation.
- Dependency versions are the ones the npm registry showed on 2026-11-24. They were looked up, not installed. Task 1.1 installs them and records any that do not work.

| Package | Version | Package | Version |
|---|---|---|---|
| `preact` | 11.2.0 | `@preact/signals` | 2.11.4 |
| `preact-render-to-string` | 6.8.3 | `@preact/preset-vite` | 2.10.6 |
| `vite` | 8.3.8 | `@cloudflare/vite-plugin` | 1.70.1 |
| `vitest` | 5.1.1 | `@playwright/test` | 1.65.1 |
| `typescript` | 6.0.3 | `@cloudflare/workers-types` | 5.20261125.1 |
| `wrangler` | 4.168.0 | `postcss` | 8.5.33 |
| `fflate` | 0.8.3 | `idb` | 8.0.4 |
| `lucide-static` | 1.79.0 | `@axe-core/playwright` | 4.14.1 |
| `eslint` | 10.15.0 | `@eslint/js` | 10.0.1 |
| `typescript-eslint` | 8.74.0 | Fontsource packages | 5.3.0 |
| `marked` | 18.3.0 | `lighthouse` | 13.6.0 |
| `chrome-launcher` | 1.2.3 | | |

## Contents

| Where | What it holds | Read it when |
|---|---|---|
| Part 0 | How to run this plan: the stages, the rules for parallel work, what "done" means, the report | First, in full |
| Part 1 | Stage 1, the engine. Tasks 1.1 to 1.16 | You work on the engine |
| Part 2 | Stage 2, the library. Tasks 2.1 to 2.5 | You build a theme, a layout or a starting design |
| Part 3 | Stage 3, the builder page and the owner's public site. Tasks 3.1 to 3.11 | You build what the visitor sees |
| Part 4 | Stage 4, the server and the admin dashboard. Tasks 4.1 to 4.13 | You build the server or the admin panel |
| Part 5 | Stage 5, the owner's launch checks | The owner, at the end |
| Appendix A | The design format | You save, read or change a design |
| Appendix B | The content format, its rules, its validation and the test fixtures | You add or change a field |
| Appendix C | Colour: the maths, the roles, how a colour set is worked out, the presets | You touch a colour |
| Appendix D | Themes, fonts, icons, the base stylesheet and the shared parts | You build a theme or a part |
| Appendix E | The section contract, the lint, the catalog, the worked layout, the reference layouts and the form markup | You build a layout |
| Appendix F | The renderer, the interactions, the fixture pages, what a page holds, the stylesheets | You change how a page is written |
| Appendix G | The generated project: its files, the generator, the templates, the three guides and the two emails | You change what a download holds |
| Appendix H | The form endpoint of a client site | You change the client-site Worker |
| Appendix I | The database | You change the tables |
| Appendix J | The routes, the API client and the test double | You add or change a route |
| Appendix K | The structure check, `check-site.mjs`, the sweep harness, the gallery and the sheets | You add or change a check |
| Appendix L | The briefs for the 150 layouts | You build a layout |
| Appendix M | Consent: the tools, the banner and the consent script | You switch on a tool, or touch the banner |
| Appendix N | The legal pages: what each one must cover, and how a client site's are written | You write or change a legal page |
| Appendix O | The owner's public site: the pages build, the blog, the search check and Lighthouse | You work on the owner's own pages |

---

## Part 0: How to run this plan

### 0.1 What is in the folder

- `vision.md` is the set of rules. Read all of it before any task.
- `plan.md` is this file.
- `Website Redesign Kit/` is the owner's kit: five documents, a starter site and scripts. It is never modified, and a test fails if one byte of it changes.
- Everything else is created by this plan.

### 0.2 Stages and streams

| Stage | Part | When it runs | It ends when |
|---|---|---|---|
| 1. The engine | Part 1 | First. One stream, tasks in order | Task 1.16: a design with the reference layouts becomes a project that passes every check, on a light theme and on a dark one, with its legal pages and its cookie banner |
| 2. The library | Part 2 | After Stage 1, at the same time as Stages 3 and 4 | Task 2.5: 10 themes, 150 layouts, 10 colour sets and 20 starting designs pass `npm run check`, and the owner has looked at the sheets |
| 3. The builder page and the owner's public site | Part 3 | After Stage 1, at the same time as Stages 2 and 4 | Task 3.11: a person on a phone can design, add wording and photos, save and send. The owner's public pages, the blog and the legal pages exist and pass the search check |
| 4. The server and the admin dashboard | Part 4 | After Stage 1, at the same time as Stages 2 and 3 | Task 4.13: the whole journey passes end to end, including deleting and exporting a design |
| 5. The owner's launch checks | Part 5 | Last | The owner signs off |

Stage 1 comes first because Stages 2, 3 and 4 are all built on its contracts. With many agents, run Stages 2, 3 and 4 at the same time once Task 1.16 is merged.

Two tasks in Stage 1 come after the rest and only add: 1.15 (a client site's legal pages and search details) and 1.16 (the cookie banner). They change files that Tasks 1.8 to 1.14 made. They must be merged before Tasks 3.9 to 3.11 and 4.11, which use what they make.

If your system already assigns work itself, keep its assignment. Use this plan for the order, the ownership and the acceptance.

### 0.3 Rules for working in parallel

1. Take the tasks of a stream in order. Never start a task before everything in its "Needs" line is merged.
2. Touch only the paths a task lists. A change outside them goes in your report, not in your commit.
3. One branch per task, named `task/<task id>-<short name>`. Commit in small steps.
4. The appendices are contracts. If a contract is wrong, stop and report it with the test that proves it. Do not change it.
5. If a bug in another task's files blocks you, write the failing test, report it, and carry on with what you can.
6. A change in a protected area of `vision.md` goes to the owner's inbox.
7. Never weaken a check to make it pass.
8. A check you could not run is reported as not run.

### 0.4 Definition of done

A task is done when all of these hold:

- The files it lists exist, and nothing else changed.
- Its tests exist. They fail without the change and pass with it.
- `npm run check` passes on your branch after you rebase it on `main`. A file the task copies from an appendix is compared with that appendix again after the last rebase, and a difference goes in the report.
- Anything a person can see has screenshots in `artifacts/<task id>/`. That folder is not committed.
- Your report is written in the format of 0.5.
- The commit message starts with the task id, for example `Task 4.3: create and save designs`.

### 0.5 The report

Write it in plain language, for the owner:

```
Task: <id and name>
Verdict: done | blocked
What changed: <files, one line each>
Verified: <each command, and its result with numbers>
Not run: <each check you did not run, and why>
Screenshots: <paths, when the task changes anything visible>
Questions for the owner: <only when blocked>
```

### 0.6 Stop and report when

- A contract in an appendix is wrong or missing something.
- A protected area needs a change.
- A check cannot pass without being weakened.
- You need a secret, an account, a deploy, a real email or a DNS change.
- The same problem has blocked you twice.

### 0.7 Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app, the server and a local copy of the database. It writes the owner's public pages first |
| `npm run typecheck` | Types only |
| `npm run lint` | Lint only |
| `npm run test` | Unit tests and generated-site tests |
| `npm run test:sweep` | Layout sweep and accessibility in a browser |
| `npm run test:e2e` | The whole journey in a browser, on a desktop size and on a phone size |
| `npm run check` | Typecheck, lint, tests, sweep, a build and the search check. This is what CI runs |
| `npm run pages` | Writes the owner's public pages, the blog, the sitemap and the not-found page from `content/` |
| `npm run blog:image -- <file>` | Prepares a picture for a blog post, in two sizes |
| `npm run check:seo` | Builds, then checks every public page of the builder the way a search engine reads it |
| `npm run check:blanks` | Lists every blank left in the owner's legal pages. It must be empty before launch |
| `npm run check:lighthouse` | Runs Lighthouse on three public pages. Start `npm run preview` first, or give it a live address |
| `npm run gallery` | Builds a page with every layout under every theme |
| `npm run sheets` | Screenshots the gallery into sheets for the owner |

---

## Part 1: Stage 1, the engine

One stream. Tasks in order. Nothing here needs a Cloudflare account, a deploy or an email.

The parts, in one picture:

```
src/site/
  spec/        design.ts  content.ts  schema.ts        the formats (public API)
  tokens/      roles.ts  colour.ts  derive.ts  presets.ts
  themes/      types.ts  index.ts  <id>.ts  styles/<id>.css  base.css
  contract/    section.ts  bands.ts  lint.ts  catalog.ts
  parts/       Section, Button, Card, Photo … and parts.css
  sections/    <type>/<n>/index.tsx  style.css  meta.ts
  behaviours/  nav.js  reveal.js  carousel.js  form.js  action-bar.js  consent.js  boot.js
  consent/     tools.ts  banner.ts  legal.ts
  generator/   render.tsx  styles.ts  scripts.ts  project.ts  head.ts  photos.ts
               worker/  config/  guides/  legal/  check-site.mjs
  emails/      emails.ts  emails.js.template
  fonts/  icons/  placeholders/  starters/
```

Outside `src/site/`: the owner's public pages in `src/pages/`, and their wording in `content/`. Appendix O describes them.

### Task 1.1: Project skeleton

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `wrangler.jsonc`
- Create: `.gitignore`, `.dev.vars.example`, `eslint.config.js`, `index.html`, `public/_headers`, `.github/workflows/ci.yml`
- Create: `src/builder/main.tsx`, `src/server/index.ts`
- Create: `scripts/kit-manifest.mjs`, `kit-manifest.json`
- Test: `tests/unit/kit-untouched.test.ts`, `tests/sweep/smoke.spec.ts`

**Needs:** nothing.

- [ ] **Step 1: Make the folder a repository, if it is not one**

Run: `git rev-parse --is-inside-work-tree`
Expected: `true`. If it prints an error, run `git init -b main`, then `git add vision.md plan.md "Website Redesign Kit"` and `git commit -m "Hand-over: vision, plan and kit"`.

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "website-creator",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "vite dev",
    "build": "vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "test": "vitest run",
    "test:sweep": "playwright test --project=sweep",
    "test:e2e": "playwright test --project=e2e --project=e2e-phone",
    "check": "npm run typecheck && npm run lint && npm run test && npm run test:sweep",
    "gallery": "playwright test --project=tools tests/tools/gallery.spec.ts",
    "sheets": "playwright test --project=tools tests/tools/sheets.spec.ts",
    "db:migrate:local": "wrangler d1 migrations apply DB --local",
    "db:migrate:remote": "wrangler d1 migrations apply DB --remote",
    "deploy": "npm run db:migrate:remote && npm run build && wrangler deploy"
  },
  "dependencies": {
    "@preact/signals": "2.11.4",
    "fflate": "0.8.3",
    "idb": "8.0.4",
    "preact": "11.2.0",
    "preact-render-to-string": "6.8.3"
  },
  "devDependencies": {
    "@axe-core/playwright": "4.14.1",
    "@cloudflare/vite-plugin": "1.70.1",
    "@cloudflare/workers-types": "5.20261125.1",
    "@eslint/js": "10.0.1",
    "@playwright/test": "1.65.1",
    "@preact/preset-vite": "2.10.6",
    "@types/node": "24.19.4",
    "eslint": "10.15.0",
    "postcss": "8.5.33",
    "typescript": "6.0.3",
    "typescript-eslint": "8.74.0",
    "vite": "8.3.8",
    "vitest": "5.1.1",
    "wrangler": "4.168.0"
  }
}
```

- [ ] **Step 3: Install**

Run: `npm install && npx playwright install chromium`
Expected: a lockfile with no errors. If a package will not install, use the nearest version that does and list it in your report.

- [ ] **Step 4: Create the config files**

`tsconfig.json`. The intent matters more than the names: strict, bundler resolution, JSX from Preact, types from Node, Workers and Vite. TypeScript 6.0.3 took every option as written. A newer one may name or drop an option: keep the intent and list any option you change. `@types/node` is in `devDependencies` and `node` is first in `types` because the tests import Node's built-in modules and read `process`, from the test of Step 6 on. The Workers types declare `process` too, as `any`: of two declarations the compiler takes the one that enters the type check first, so `node` stays first.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "jsxImportSource": "preact",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node", "@cloudflare/workers-types", "vite/client"]
  },
  "include": ["src", "tests", "scripts", "*.ts"]
}
```

`vite.config.ts`:

```ts
import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // `inspectorPort: 0` gives the Worker's inspector any free port. Four sweeps may start a dev server on one machine at
  // once. Each would else look for 9229 first, two find it free together, and one fails on `EADDRINUSE 127.0.0.1:9229`.
  plugins: [preact(), cloudflare({ inspectorPort: 0 })],
});
```

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/generated/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
```

`playwright.config.ts`:

```ts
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
    // From Task 4.1 on, tests/e2e/api holds the end-to-end tests. The script `test:e2e` (package.json) carries
    // --pass-with-no-tests, which Task 4.12 removes once the whole journey is a test.
    { name: 'e2e', testMatch: /tests\/e2e\/.*\.spec\.ts/, use: { ...devices['Desktop Chrome']! } },
    { name: 'e2e-phone', testMatch: /tests\/e2e\/.*\.spec\.ts/, use: { ...devices['Pixel 5']! } },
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
```

`wrangler.jsonc`. `database_id` stays a placeholder until the owner creates the database. Local work does not need a real one.

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "website-creator",
  "main": "src/server/index.ts",
  "compatibility_date": "2026-11-01",
  "assets": {
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "website-creator",
      "database_id": "REPLACE_WITH_DATABASE_ID",
      "migrations_dir": "migrations"
    }
  ],
  "r2_buckets": [{ "binding": "PHOTOS", "bucket_name": "website-creator-photos" }],
  "ratelimits": [
    { "name": "SUBMIT_LIMITER", "namespace_id": "1001", "simple": { "limit": 5, "period": 60 } },
    { "name": "LOGIN_LIMITER", "namespace_id": "1002", "simple": { "limit": 5, "period": 60 } }
  ],
  "triggers": { "crons": ["17 3 * * *"] },
  "observability": { "enabled": true },
  "vars": {
    "ENV": "production",
    "TURNSTILE_SITE_KEY": "",
    "TURNSTILE_EXPECTED_HOST": "",
    "ADMIN_NOTIFY_EMAIL": ""
  }
}
```

`eslint.config.js`:

```js
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', '.wrangler/**', 'Website Redesign Kit/**', 'artifacts/**', 'gallery-out/**'] },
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
```

If lint cannot run with the installed TypeScript, use the simplest lint tool that can, keep `no-unused-vars` and the recommended rules, and list the tool in your report.

`.gitignore`:

```
node_modules/
dist/
.wrangler/
.dev.vars
.env
.env.*
!.dev.vars.example
artifacts/
gallery-out/
test-results/
playwright-report/
.DS_Store
Thumbs.db
```

`.dev.vars.example`. Copy it to `.dev.vars` for local work. The two Turnstile values are Cloudflare's published test keys, which always pass.

```
ENV=development
ADMIN_SETUP_KEY=local-setup-key
SESSION_SECRET=local-session-secret-at-least-32-characters-long
RESEND_API_KEY=
MAIL_FROM=onboarding@resend.dev
ADMIN_NOTIFY_EMAIL=you@example.com
TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Website Creator</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/builder/main.tsx"></script>
  </body>
</html>
```

`public/_headers`:

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' https://challenges.cloudflare.com; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
```

- [ ] **Step 5: Create the two stubs**

`src/builder/main.tsx`:

```tsx
import { render } from 'preact';

render(<p>Website Creator</p>, document.getElementById('app')!);
```

`src/server/index.ts`:

```ts
export default {
  async fetch(request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/config') return Response.json({ ok: true });
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
```

`Env` is declared in `src/server/env.d.ts`:

```ts
declare global {
  interface Env {
    DB: D1Database;
    PHOTOS: R2Bucket;
    ASSETS: Fetcher;
    SUBMIT_LIMITER: RateLimit;
    LOGIN_LIMITER: RateLimit;
    ENV: string;
    ADMIN_SETUP_KEY?: string;
    ADMIN_NOTIFY_EMAIL: string;
    SESSION_SECRET?: string;
    RESEND_API_KEY?: string;
    MAIL_FROM?: string;
    TURNSTILE_SITE_KEY: string;
    TURNSTILE_SECRET_KEY?: string;
    TURNSTILE_EXPECTED_HOST: string;
  }
}
export {};
```

- [ ] **Step 6: Write the failing tests**

`tests/unit/kit-untouched.test.ts`:

```ts
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'Website Redesign Kit');
const MANIFEST = join(process.cwd(), 'kit-manifest.json');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe('the Website Redesign Kit', () => {
  it('has exactly the files recorded in kit-manifest.json, byte for byte', () => {
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, string>;
    const files = walk(ROOT).map((f) => f.slice(process.cwd().length + 1).split('\\').join('/'));
    expect(files.sort()).toEqual(Object.keys(manifest).sort());
    for (const file of files) {
      expect(createHash('sha256').update(readFileSync(join(process.cwd(), file))).digest('hex'), file).toBe(
        manifest[file],
      );
    }
  });
});
```

`tests/sweep/smoke.spec.ts`. It proves the sweep can fail, by measuring a page that is known to overflow.

```ts
import { expect, test } from '@playwright/test';

async function sidewaysScroll(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('the sweep measures a page that is known to overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.setContent('<!doctype html><p style="width:4000px">wide</p>');
  expect(await sidewaysScroll(page)).toBeGreaterThan(0);
});

test('the sweep measures a page that fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.setContent('<!doctype html><p style="width:100%">fits</p>');
  expect(await sidewaysScroll(page)).toBe(0);
});
```

- [ ] **Step 7: Run them and see them fail**

Run: `npx vitest run tests/unit/kit-untouched.test.ts`
Expected: FAIL, because `kit-manifest.json` does not exist.

- [ ] **Step 8: Record the kit**

`scripts/kit-manifest.mjs`:

```js
// Records the hash of every file in the kit, so a test can prove the kit never changes.
// Usage: node scripts/kit-manifest.mjs
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'Website Redesign Kit');
const files = {};
function walk(dir, prefix = 'Website Redesign Kit/') {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, `${prefix}${name}/`);
    else files[`${prefix}${name}`] = createHash('sha256').update(readFileSync(full)).digest('hex');
  }
}
walk(root);
writeFileSync(join(process.cwd(), 'kit-manifest.json'), `${JSON.stringify(files, null, 2)}\n`);
console.log(`Recorded ${Object.keys(files).length} files.`);
```

Run: `node scripts/kit-manifest.mjs`
Expected: `Recorded 46 files.`

- [ ] **Step 9: Create the CI workflow**

`.github/workflows/ci.yml`. The three actions were at their seventh major version on 2026-11-24, which is what the file uses. If a newer major exists when you write it, use that one and list it in your report. Before `npm run test:e2e`, one step writes `.dev.vars` from `.dev.vars.example`, because the dev server reads its settings from that file and the file is never committed. The example holds test values only, and the end-to-end tests assert the site key it gives (issue #183).

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  # What runs (issue #184). `check` runs what `npm run check` runs beside the sweep, in one job. The sweep runs in
  # parallel jobs, one per group: one per section type that has a layout, `rest` (every test of the sweep that names
  # no layout, from any spec file) and `tools` (the gallery and the sheets). Every job must pass.
  #
  # Which groups a pull request runs is decided by scripts/sweep-groups.mjs: the group of one section type alone when
  # every changed file is under src/site/sections/<type>/, and otherwise every group. A push to main runs every group.
  # The unit tests always run whole. `npm run check` stays the command that runs everything in sequence on a machine.
  #
  # The comments here are indented on purpose: the plan gives this file as a block, and a line of a block that starts
  # with "# " is read as a heading there.
  groups:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    outputs:
      groups: ${{ steps.groups.outputs.groups }}
    steps:
      - uses: actions/checkout@v7
        with:
          # The whole history, so that the pull request can be compared with the branch it is built on.
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - id: groups
        run: node scripts/sweep-groups.mjs plan --event "${{ github.event_name }}" --base "${{ github.event.pull_request.base.ref }}" --output "${{ github.output }}"

  check:
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: python3 --version
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run test
      # The end-to-end tests talk to the real local dev server, which reads its settings from `.dev.vars`. That file
      # is never committed, so it is written here from the committed example. The example holds test values only:
      # Cloudflare's published test keys, local keys made up for the tests, and no sending key at all.
      - run: cp .dev.vars.example .dev.vars
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: playwright-traces
          path: test-results/

  sweep:
    needs: groups
    runs-on: ubuntu-latest
    timeout-minutes: 30
    name: sweep (${{ matrix.group }})
    strategy:
      # Every group runs to its end, so that one failure does not hide what the others found.
      fail-fast: false
      matrix:
        group: ${{ fromJSON(needs.groups.outputs.groups) }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: node scripts/sweep-groups.mjs run "${{ matrix.group }}"
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: playwright-traces-${{ matrix.group }}
          path: test-results/
```

- [ ] **Step 10: Run everything**

Run: `npm run check && npm run test:e2e`
Expected: typecheck, lint and the unit test pass. The sweep reports `2 passed`. `test:e2e` reports `no tests found`, because no end-to-end test exists yet. Make that not fail the run: add `passWithNoTests: true` only to the `e2e` and `e2e-phone` projects, and remove it in Task 4.12.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "Task 1.1: project skeleton, checks and CI"
```

### Task 1.2: The design format

**Files:**
- Create: `src/site/spec/design.ts`
- Test: `tests/unit/design.test.ts`

**Needs:** Task 1.1.
**Produces:** `SECTION_TYPES`, `SectionType`, `REPEATABLE_TYPES`, `DESIGN_LIMITS`, `SectionInstance`, `ColourChoice`, `Design`, `HEX_RE`, `DesignError`, `DesignResult`, `LayoutIndex`, `Catalog`, `validateDesign(input: unknown, catalog: Catalog): DesignResult`, `nextSectionId(sections: SectionInstance[], type: SectionType): string`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { nextSectionId, validateDesign, type Catalog } from '../../src/site/spec/design';

const catalog: Catalog = {
  layouts: { layoutsOf: (type) => (type === 'faq' ? [1, 2] : [1]) },
  themeIds: ['sunlit', 'bold'],
  presetIds: ['teal-sun'],
};
const base = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' } };
const s = <T extends string>(type: T, layout = 1, id: string = type) => ({ id, type, layout });
const codes = (input: unknown) => {
  const result = validateDesign(input, catalog);
  return result.ok ? [] : result.errors.map((e) => e.code);
};

describe('validateDesign', () => {
  it('accepts a valid design and returns it unchanged', () => {
    const input = { ...base, sections: [s('header'), s('hero'), s('faq', 2), s('footer')] };
    expect(validateDesign(input, catalog)).toEqual({ ok: true, design: input });
  });

  it('refuses anything that is not an object with version 1', () => {
    expect(codes(null)).toEqual(['NOT_AN_OBJECT']);
    expect(codes({ ...base, v: 2, sections: [] })).toContain('BAD_VERSION');
  });

  it('requires at least 4 sections and at most 20', () => {
    expect(codes({ ...base, sections: [s('header'), s('footer')] })).toContain('TOO_FEW_SECTIONS');
    const many = [s('header'), ...Array.from({ length: 19 }, (_, i) => s('cta', 1, `cta-${i + 1}`)), s('footer')];
    expect(codes({ ...base, sections: many })).toContain('TOO_MANY_SECTIONS');
  });

  it('requires the header first and the footer last', () => {
    expect(codes({ ...base, sections: [s('hero'), s('header'), s('faq'), s('footer')] })).toContain('HEADER_NOT_FIRST');
    expect(codes({ ...base, sections: [s('header'), s('footer'), s('faq')] })).toContain('FOOTER_NOT_LAST');
    expect(codes({ ...base, sections: [s('hero'), s('faq'), s('cta'), s('reviews')] })).toEqual(
      expect.arrayContaining(['MISSING_HEADER', 'MISSING_FOOTER']),
    );
  });

  it('allows one header and one footer only', () => {
    expect(codes({ ...base, sections: [s('header'), s('header', 1, 'header-2'), s('faq'), s('footer')] })).toContain(
      'NOT_REPEATABLE',
    );
  });

  it('refuses a non-repeatable type twice and allows a repeatable one', () => {
    expect(codes({ ...base, sections: [s('header'), s('faq'), s('faq', 1, 'faq-2'), s('footer')] })).toContain(
      'NOT_REPEATABLE',
    );
    expect(codes({ ...base, sections: [s('header'), s('cta'), s('cta', 1, 'cta-2'), s('footer')] })).toEqual([]);
  });

  it('refuses an unknown type, layout, theme and preset', () => {
    expect(codes({ ...base, sections: [s('header'), s('blog'), s('faq'), s('footer')] })).toContain('UNKNOWN_TYPE');
    expect(codes({ ...base, sections: [s('header'), s('faq', 7), s('cta'), s('footer')] })).toContain('BAD_LAYOUT');
    expect(codes({ ...base, theme: 'nope', sections: [s('header'), s('faq'), s('cta'), s('footer')] })).toContain(
      'UNKNOWN_THEME',
    );
    expect(
      codes({ ...base, colours: { preset: 'nope' }, sections: [s('header'), s('faq'), s('cta'), s('footer')] }),
    ).toContain('BAD_COLOURS');
  });

  it('accepts custom colours only as #rrggbb', () => {
    const sections = [s('header'), s('faq'), s('cta'), s('footer')];
    expect(codes({ ...base, colours: { brand: '#2ec4b6' }, sections })).toEqual([]);
    expect(codes({ ...base, colours: { brand: '#2EC4B6', highlight: '#f9d45c' }, sections })).toEqual([]);
    // Both cases are taken, and the colour is stored in lower case.
    const upper = { ...base, colours: { brand: '#2EC4B6', highlight: '#F9D45C' }, sections };
    expect(validateDesign(upper, catalog)).toEqual({
      ok: true,
      design: { v: 1, theme: 'sunlit', colours: { brand: '#2ec4b6', highlight: '#f9d45c' }, sections },
    });
    expect(codes({ ...base, colours: { brand: 'teal' }, sections })).toContain('BAD_COLOURS');
    expect(codes({ ...base, colours: { brand: '#2ec4b6', highlight: 'yellow' }, sections })).toContain('BAD_COLOURS');
  });

  it('refuses a duplicate id and a malformed id', () => {
    expect(codes({ ...base, sections: [s('header'), s('faq', 1, 'same'), s('cta', 1, 'same'), s('footer')] })).toContain(
      'DUPLICATE_ID',
    );
    expect(codes({ ...base, sections: [s('header'), s('faq', 1, 'Faq 1!'), s('cta'), s('footer')] })).toContain('BAD_ID');
  });

  it('collects every error, not only the first', () => {
    const result = validateDesign({ ...base, theme: 'nope', sections: [s('footer')] }, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('nextSectionId', () => {
  it('uses the type, then the type and a number', () => {
    expect(nextSectionId([], 'cta')).toBe('cta');
    expect(nextSectionId([s('cta')], 'cta')).toBe('cta-2');
    expect(nextSectionId([s('cta'), s('cta', 1, 'cta-2')], 'cta')).toBe('cta-3');
  });

  it('keeps the starter field and drops unknown fields', () => {
    const input = { ...base, sections: [s('header'), s('faq'), s('cta'), s('footer')], starter: 'plumbing/1', extra: 1 };
    const result = validateDesign(input, catalog);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.design).toEqual({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, starter: 'plumbing/1', sections: input.sections });
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/design.test.ts`
Expected: FAIL, `Failed to resolve import "../../src/site/spec/design"`.

- [ ] **Step 3: Write the implementation**

The whole file is in Appendix A. Create `src/site/spec/design.ts` with that code.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/design.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/site/spec/design.ts tests/unit/design.test.ts
git commit -m "Task 1.2: the design format"
```

### Task 1.3: The content format and its rules

**Files:**
- Create: `src/site/spec/content.ts`, `src/site/spec/schema.ts`, `src/site/spec/validate.ts`, `src/site/spec/samples.ts`
- Test: `tests/unit/content.test.ts`

**Needs:** Task 1.2.
**Produces:** the content types of Appendix B; `FieldKind`; `FieldRule`; `SECTION_RULES`; `SITE_RULES`; `ContentIssue`; `validateContent(content: Content, design: Design): ContentIssue[]`; `isBlocking(issues: ContentIssue[]): boolean`; `sampleMarks(content: Content, examples: Content, design: Design): SampleMark[]` with `SampleMark { sectionId: string; path: string; text: string }`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/site/spec/design';
import { type Content, type FaqContent, type OffersContent } from '../../src/site/spec/content';
import { isBlocking, validateContent } from '../../src/site/spec/validate';
import { sampleMarks } from '../../src/site/spec/samples';

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};
const faq = (items: FaqContent['items'], heading = 'Questions'): FaqContent => ({ heading, items });
const offers = (items: string[]): OffersContent => ({
  heading: 'What we do',
  items: items.map((name, i) => ({ name, price: i % 2 ? { kind: 'fixed', amount: '45' } : { kind: 'quote' } })),
});
const withSections = (sections: Content['sections'], site: Content['site'] = { businessName: 'Northside' }): Content => ({
  site,
  sections,
});
const full = () =>
  withSections({
    header: {},
    faq: faq(['a', 'b', 'c'].map((q) => ({ question: `${q}?`, answer: 'Yes.' }))),
    offers: offers(['One', 'Two']),
    footer: {},
  });
const where = (content: Content, code: string) =>
  validateContent(content, design)
    .filter((i) => i.code === code)
    .map((i) => `${i.sectionId}:${i.path}`)
    .sort();

describe('validateContent', () => {
  it('finds nothing wrong with complete content', () => {
    const issues = validateContent(full(), design);
    expect(issues).toEqual([]);
    expect(isBlocking(issues)).toBe(false);
  });

  it('flags a required field that is empty, and that blocks sending', () => {
    const content = full();
    content.sections['faq'] = faq([], '');
    expect(where(content, 'REQUIRED')).toEqual(['faq:heading']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('flags a list that is shorter than its minimum', () => {
    const content = full();
    content.sections['faq'] = faq([{ question: 'a?', answer: 'b' }]);
    expect(where(content, 'TOO_FEW')).toEqual(['faq:items']);
  });

  it('flags text that is too long', () => {
    const content = full();
    content.sections['faq'] = faq([{ question: 'x'.repeat(200), answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'e?',
      answer: 'f',
    }]);
    expect(where(content, 'TOO_LONG')).toEqual(['faq:items.0.question']);
  });

  it('never treats an example of a fact as content', () => {
    const content = full();
    content.site.phone = 'Your phone number'; // the hint shown for the phone field
    const issues = validateContent(content, design);
    expect(issues.filter((i) => i.code === 'EXAMPLE_FACT').map((i) => `${i.sectionId}:${i.path}`)).toEqual(['site:phone']);
    expect(isBlocking(issues)).toBe(true);
  });

  it('needs a description on every photo', () => {
    const content = full();
    content.sections['offers'] = { heading: 'Menu', items: [{ name: 'Pie', photo: { photoId: 'p1', alt: '' } }] };
    expect(where(content, 'REQUIRED')).toEqual(['offers:items.0.photo']);
  });

  it('checks a section it has no rules for as empty', () => {
    const content = full();
    (content.sections as Record<string, unknown>)['reviews'] = { nonsense: true };
    expect(validateContent(content, design).map((i) => i.code)).toEqual([]);
  });
});

describe('sampleMarks', () => {
  it('lists marketing lines that still hold their example, and nothing else', () => {
    const content = full();
    const examples = full();
    examples.sections['faq'] = faq([{ question: 'a?', answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'e?',
      answer: 'f',
    }], 'Questions');
    examples.sections['offers'] = { heading: 'Our services', items: [] };
    content.sections['offers'] = { heading: 'Our services', items: [] };
    content.sections['faq'] = faq([{ question: 'a?', answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'g?',
      answer: 'h',
    }], 'Changed');
    expect(sampleMarks(content, examples, design)).toEqual([{ sectionId: 'offers', path: 'heading', text: 'Our services' }]);
  });

  it('lists nothing for facts and interface text', () => {
    const examples = full();
    const content = full();
    content.sections['faq'] = faq((full().sections['faq'] as FaqContent).items, 'Our own heading');
    content.sections['offers'] = { heading: 'Our own list', items: [] };
    content.sections['header'] = { button: { label: 'Get a quote', target: '#offers' } };
    examples.sections['header'] = { button: { label: 'Get a quote', target: '#offers' } };
    content.site.phone = '416 555 0134';
    examples.site.phone = '416 555 0134';
    expect(sampleMarks(content, examples, design)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/content.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the implementation**

The types are in Appendix B.1 and the rules in Appendix B.2. Create the four files with the code of Appendix B.3 and B.4.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/content.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add src/site/spec tests/unit/content.test.ts
git commit -m "Task 1.3: the content format and its rules"
```

### Task 1.4: Colour maths and colour roles

**Files:**
- Create: `src/site/tokens/colour.ts`, `src/site/tokens/roles.ts`
- Test: `tests/unit/colour.test.ts`

**Needs:** Task 1.2, which made `src/site/spec/design.ts`: `colour.ts` takes the shape of a colour from it.
**Produces:** `RGB`, `OKLCH`, `hexToRgb`, `isHex`, `rgbToHex`, `rgbToOklab`, `oklabToRgb`, `toLch`, `fromLch`, `relativeLuminance`, `contrast`, `mix`, `Role`, `Roles`, `COLOUR_ROLES`, `ALPHA_STEPS`, `REQUIRED_PAIRS`, `PairRule`, `PairResult`, `verifyColourSet(roles: Partial<Record<string, string>>): PairResult[]`, `alphaSteps(): Record<string, string>`.

- [ ] **Step 1: Write the failing tests**

The contrast values are the WCAG working group's published examples, so a wrong formula cannot pass.

The tests of the colour roles, after the first two, give the check known-bad colour sets. Each expects exactly the pairs it names: the list of pairs written out, a pair at its minimum and one just under it, one failing pair in a set, a role left out or written under another name, and a colour that cannot be read, on the side of the text or on the side of the ground.

```ts
import { describe, expect, it } from 'vitest';
import { contrast, fromLch, hexToRgb, isHex, mix, rgbToHex, toLch } from '../../src/site/tokens/colour';
import { ALPHA_STEPS, COLOUR_ROLES, REQUIRED_PAIRS, alphaSteps, verifyColourSet, type PairResult } from '../../src/site/tokens/roles';

describe('colour maths', () => {
  it('reads and writes hex', () => {
    expect(hexToRgb('#2ec4b6')).toEqual({ r: 46, g: 196, b: 182 });
    expect(rgbToHex({ r: 46, g: 196, b: 182 })).toBe('#2ec4b6');
  });

  it('reads a colour only as "#" and six hex digits, which is how a design writes one', () => {
    expect(isHex('#2ec4b6')).toBe(true);
    expect(isHex('#2EC4B6')).toBe(true);
    for (const value of ['red', '#fff', '#2ec4b6ff', '2ec4b6', ' #2ec4b6', '', 255, null, undefined, {}]) {
      expect(isHex(value), String(value)).toBe(false);
    }
  });

  it('computes WCAG contrast to two decimal places', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrast('#fbfaf7', '#0a3a3e')).toBeCloseTo(11.9, 0);
  });

  it('round-trips a colour through OKLCH within one step', () => {
    for (const hex of ['#2ec4b6', '#f9d45c', '#0a3a3e', '#b45309', '#eeeeee']) {
      const back = fromLch(toLch(hex));
      const a = hexToRgb(hex);
      const b = hexToRgb(back);
      expect(Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))).toBeLessThanOrEqual(1);
    }
  });

  it('never leaves the sRGB colour range', () => {
    const out = fromLch({ L: 0.8, C: 0.4, H: 40 });
    for (const channel of Object.values(hexToRgb(out))) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  });

  it('mixes two colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

/** A set that passes every pair with room to spare. */
const good = {
  bg: '#fbfaf7', surface: '#ffffff', tint: '#e6f4f0', ink: '#0a3a3e', body: '#2c5b5a', muted: '#556c6b',
  action: '#2ec4b6', 'action-hover': '#45d3c6', 'on-action': '#0a3a3e', 'action-text': '#0b7a6e',
  'action-light': '#6ee7db', highlight: '#f9d45c', 'on-highlight': '#0a3a3e', dark: '#0a3a3e',
  deeper: '#062a2d', 'on-dark': '#ffffff', 'on-dark-soft': '#c9dadb', line: '#e1e8e5',
  'line-strong': '#cbd8d4', field: '#ffffff', 'input-border': '#76908a', error: '#b3261e', scrim: '#062a2d',
};

/** The same set with every light ground white, so that a contrast that is known on white can be used. */
const onWhite = { ...good, bg: '#ffffff', surface: '#ffffff', tint: '#ffffff', field: '#ffffff' };

/** The pairs of a set that fail. A set may hold anything, because it can come from outside. */
const failures = (roles: object): PairResult[] =>
  verifyColourSet(roles as Partial<Record<string, string>>).filter((r) => !r.pass);

/** What fails in a set, each pair as "ink on field at 4.5", in the order of the list. */
const failing = (roles: object): string[] => failures(roles).map((r) => `${r.fg} on ${r.bg} at ${r.min}`);

/** The pairs of one colour on the page, a card, the tint band and the field fill. */
const four = (fg: string, min: number): string[] => ['bg', 'surface', 'tint', 'field'].map((bg) => `${fg} on ${bg} at ${min}`);

describe('colour roles', () => {
  it('checks every required pair and reports the ratio', () => {
    const roles = Object.fromEntries(COLOUR_ROLES.map((r) => [r, '#808080'])) as Record<string, string>;
    const results = verifyColourSet(roles);
    expect(results).toHaveLength(REQUIRED_PAIRS.length);
    expect(results.every((r) => r.pass)).toBe(false);
    expect(results[0]).toMatchObject({ fg: 'ink', pass: false });
    expect(typeof results[0]!.ratio).toBe('number');
  });

  it('accepts a set with room to spare', () => {
    expect(verifyColourSet(good).filter((r) => !r.pass)).toEqual([]);
  });

  // What follows gives the check known-bad sets. Each test expects exactly the pairs it names.

  it('lists 31 pairs: how many, which, and at what minimum', () => {
    // Written out one by one, so that a pair dropped from the list, a role renamed in it or a lowered minimum
    // fails here. Typed text is --ink on the field fill, and the hint of a field is --muted on it. An error message
    // is small text, so --error is held to 4.5:1 on the tint band, as on the other grounds.
    const pair = (fg: string, bg: string, min: number) => ({ fg, bg, min });
    expect(REQUIRED_PAIRS).toHaveLength(31);
    expect(REQUIRED_PAIRS).toEqual([
      pair('ink', 'bg', 4.5), pair('ink', 'surface', 4.5), pair('ink', 'tint', 4.5), pair('ink', 'field', 4.5),
      pair('body', 'bg', 4.5), pair('body', 'surface', 4.5), pair('body', 'tint', 4.5),
      pair('muted', 'bg', 4.5), pair('muted', 'surface', 4.5), pair('muted', 'tint', 4.5), pair('muted', 'field', 4.5),
      pair('action-text', 'bg', 4.5), pair('action-text', 'surface', 4.5), pair('action-text', 'tint', 4.5),
      pair('on-action', 'action', 4.5),
      pair('on-action', 'action-hover', 4.5),
      pair('on-highlight', 'highlight', 4.5),
      pair('on-dark', 'dark', 4.5),
      pair('on-dark', 'deeper', 4.5),
      pair('on-dark-soft', 'dark', 4.5),
      pair('on-dark-soft', 'deeper', 4.5),
      pair('action-light', 'dark', 4.5),
      pair('action-light', 'deeper', 4.5),
      pair('input-border', 'bg', 3), pair('input-border', 'surface', 3), pair('input-border', 'tint', 3), pair('input-border', 'field', 3),
      pair('error', 'bg', 4.5), pair('error', 'surface', 4.5), pair('error', 'tint', 4.5), pair('error', 'field', 4.5),
    ]);
  });

  it('passes a text pair at its minimum, and fails it just under', () => {
    // #767676 is 4.54:1 on white, the nearest grey above the line, and #777777 is 4.48:1. Typed text, the hint of a
    // field and error text are held to 4.5:1 on the field fill and on the tint band too.
    expect(failing({ ...onWhite, ink: '#767676', muted: '#767676', error: '#767676' })).toEqual([]);
    expect(failing({ ...onWhite, ink: '#777777' })).toEqual(four('ink', 4.5));
    expect(failing({ ...onWhite, muted: '#777777' })).toEqual(four('muted', 4.5));
    expect(failing({ ...onWhite, error: '#777777' })).toEqual(four('error', 4.5));
  });

  it('passes the border of a field at its minimum of 3:1, and fails it just under', () => {
    // #949494 is 3.03:1 on white, the nearest grey above the line, and #959595 is 2.996:1.
    expect(failing({ ...onWhite, 'input-border': '#949494' })).toEqual([]);
    expect(failing({ ...onWhite, 'input-border': '#959595' })).toEqual(four('input-border', 3));
  });

  it('reports the one pair that fails in a set, and no other', () => {
    // Only one pair has the highlight in it. Text in the colour of the highlight fails that pair alone.
    expect(failing({ ...good, 'on-highlight': '#f9d45c' })).toEqual(['on-highlight on highlight at 4.5']);
    // The other way round: the hover colour of a button is in one pair only.
    expect(failing({ ...good, 'action-hover': '#0a3a3e' })).toEqual(['on-action on action-hover at 4.5']);
  });

  it('reports every pair that uses a role a set leaves out, each with a ratio of 0', () => {
    const { error: _error, ...withoutError } = good;
    expect(failing(withoutError)).toEqual(four('error', 4.5));
    expect(failures(withoutError).map((r) => r.ratio)).toEqual([0, 0, 0, 0]);
    // A ground that is missing fails every colour that is drawn on it.
    const { tint: _tint, ...withoutTint } = good;
    expect(failing(withoutTint)).toEqual([
      'ink on tint at 4.5', 'body on tint at 4.5', 'muted on tint at 4.5', 'action-text on tint at 4.5', 'input-border on tint at 3',
      'error on tint at 4.5',
    ]);
    const { field: _field, ...withoutField } = good;
    expect(failing(withoutField)).toEqual(['ink on field at 4.5', 'muted on field at 4.5', 'input-border on field at 3', 'error on field at 4.5']);
  });

  it('reports the same pairs for a role under another name', () => {
    // A colour set from outside may write a role as "actionText". The role it means is then missing.
    const { 'action-text': accent, ...rest } = good;
    expect(failing({ ...rest, actionText: accent })).toEqual([
      'action-text on bg at 4.5', 'action-text on surface at 4.5', 'action-text on tint at 4.5',
    ]);
  });

  it('reports a colour it cannot read as failing, with a ratio of 0 and never NaN', () => {
    // A colour of a set is "#" and six hex digits, as in a design. The check reads no other way of writing one.
    for (const value of ['red', '#fff', '2ec4b6', '#2ec4b6ff', ' #2ec4b6', '']) {
      const failed = failures({ ...good, error: value });
      expect(failed.map((r) => r.ratio), value).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`), value).toEqual(four('error', 4.5));
    }
  });

  it('reports a ground it cannot read as failing, with a ratio of 0 and never NaN', () => {
    // The same values, now as the fill of a field. Every pair drawn on the field fill fails, and no other: typed
    // text, the hint, the border of the field and an error message. Each side of a pair is read on its own, so a
    // check that reads only the text colour is caught here: it gives NaN for "red", and reads "2ec4b6" as if it
    // had the "#".
    const onTheField = ['ink on field at 4.5', 'muted on field at 4.5', 'input-border on field at 3', 'error on field at 4.5'];
    for (const value of ['red', '#fff', '2ec4b6', '#2ec4b6ff', ' #2ec4b6', '', 255, null, undefined, true, {}]) {
      const failed = failures({ ...good, field: value });
      expect(failed.map((r) => r.ratio), String(value)).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`), String(value)).toEqual(onTheField);
    }
  });

  it('reports a role whose value is not a string as failing, and does not throw', () => {
    for (const value of [255, null, undefined, true, {}]) {
      const failed = failures({ ...good, error: value });
      expect(failed.map((r) => r.ratio)).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`)).toEqual(four('error', 4.5));
    }
  });

  it('writes every see-through step with two digits, so that a step is named one way', () => {
    const steps = alphaSteps();
    // The stylesheets write these two with two digits: the small shadow of a theme, the hover colour of a button.
    expect(steps['--ink-05']).toBe('color-mix(in srgb, var(--ink) 5%, transparent)');
    expect(steps['--ink-08']).toBe('color-mix(in srgb, var(--ink) 8%, transparent)');
    expect(steps['--ink-15']).toBe('color-mix(in srgb, var(--ink) 15%, transparent)');
    // No step is left out, and no name ends in a step of one digit, such as "--ink-5".
    expect(Object.keys(steps)).toHaveLength(COLOUR_ROLES.length * ALPHA_STEPS.length);
    expect(Object.keys(steps).filter((name) => /-\d$/.test(name))).toEqual([]);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/colour.test.ts`
Expected: FAIL, and no test runs: `Cannot find module '../../src/site/tokens/colour'`.

- [ ] **Step 3: Write the implementation**

The code is Appendix C.1 for `colour.ts` and Appendix C.2 for `roles.ts`.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/colour.test.ts`
Expected: PASS, 18 tests.

- [ ] **Step 5: Commit**

```bash
git add src/site/tokens tests/unit/colour.test.ts
git commit -m "Task 1.4: colour maths and colour roles"
```

### Task 1.5: Working out a colour set, and the presets

**Files:**
- Create: `src/site/tokens/derive.ts`, `src/site/tokens/presets/types.ts`, `src/site/tokens/presets/index.ts`, `src/site/tokens/presets/<id>.ts` (one file per preset, so that no two agents edit the same file)
- Test: `tests/unit/derive.test.ts`, `tests/unit/presets.test.ts`

**Needs:** Task 1.4.
**Produces:** `ColourSetResult`, `deriveColourSet(input: { brand: string; highlight?: string; base: 'light' | 'dark' }): ColourSetResult`; `ColourPreset`, `COLOUR_PRESETS`, `getPreset(id)`, `resolveColourSet(choice: ColourChoice, base: 'light' | 'dark'): ColourSetResult`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { fromLch, toLch } from '../../src/site/tokens/colour';
import { deriveColourSet } from '../../src/site/tokens/derive';

const brands = ['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d'];

describe('deriveColourSet', () => {
  for (const base of ['light', 'dark'] as const) {
    it(`passes every pair for common brand colours on a ${base} base`, () => {
      for (const brand of brands) {
        const set = deriveColourSet({ brand, base });
        expect(set.pairs.filter((p) => !p.pass), `${base} ${brand}`).toEqual([]);
      }
    });
  }

  it('never changes the hue of the brand colour', () => {
    const set = deriveColourSet({ brand: '#2ec4b6', base: 'light' });
    const hue = (hex: string) => toLch(hex).H;
    const near = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 3;
    expect(near(hue(set.roles['action-text']!), hue('#2ec4b6'))).toBe(true);
    expect(near(hue(set.roles['action-light']!), hue('#2ec4b6'))).toBe(true);
  });

  it('uses the highlight it is given', () => {
    expect(deriveColourSet({ brand: '#2ec4b6', highlight: '#ffd166', base: 'light' }).roles.highlight).toBe('#ffd166');
  });

  it('says which roles fell back to a neutral', () => {
    const set = deriveColourSet({ brand: '#2ec4b6', base: 'light' });
    expect(Array.isArray(set.fallbacks)).toBe(true);
    for (const role of set.fallbacks) expect(set.roles[role]).toBeTruthy();
    // The accent text keeps the visitor's colour, so no role falls back for this brand colour.
    for (const base of ['light', 'dark'] as const) {
      expect(deriveColourSet({ brand: '#2ec4b6', base }).fallbacks, base).toEqual([]);
    }
  });

  it('is deterministic', () => {
    expect(deriveColourSet({ brand: '#b45309', base: 'light' })).toEqual(deriveColourSet({ brand: '#b45309', base: 'light' }));
  });
});

describe('deriveColourSet on random colours', () => {
  // A fixed-seed generator, so every run tests the same 10,000 colours.
  function mulberry32(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const random = mulberry32(20261124);
  const colours = Array.from({ length: 10_000 }, () => {
    const l = 0.3 + random() * 0.6;
    const c = random() * 0.3;
    const h = random() * 360;
    return fromLch({ L: l, C: c, H: h });
  });

  it('passes every pair, or reports a fallback, for 10,000 random colours', () => {
    let fallbacks = 0;
    for (const base of ['light', 'dark'] as const) {
      for (const brand of colours) {
        const set = deriveColourSet({ brand, base });
        expect(set.pairs.filter((p) => !p.pass), `${base} ${brand}`).toEqual([]);
        fallbacks += set.fallbacks.length;
      }
    }
    console.log(`Fallbacks across 20,000 colour sets: ${fallbacks}`);
  });
});

// What follows proves the check above can fail, as vision.md asks of every check. The tests above are the plan's,
// as the plan gives them.
describe('deriveColourSet on a known-bad example', () => {
  it('names every role that falls back to a neutral, and still returns no failing pair', () => {
    // Black is a brand colour that cannot be stepped from. The first step up from it lies below the floor of 0.03,
    // so an accent colour that must step to pass cannot get there, and falls back to a neutral. Each one is named.
    const light = deriveColourSet({ brand: '#000000', base: 'light' });
    expect(light.fallbacks).toEqual(['action-light']);
    expect(light.roles['action-light']).toBe(light.roles['on-dark']);
    expect(light.pairs.filter((p) => !p.pass)).toEqual([]);

    const dark = deriveColourSet({ brand: '#000000', base: 'dark' });
    expect(dark.fallbacks).toEqual(['action-text', 'action-light']);
    expect(dark.roles['action-text']).toBe(dark.roles.ink);
    expect(dark.roles['action-light']).toBe(dark.roles['on-dark']);
    expect(dark.pairs.filter((p) => !p.pass)).toEqual([]);
  });
});
```

The presets have their own test file, `tests/unit/presets.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { COLOUR_PRESETS, getPreset, resolveColourSet } from '../../src/site/tokens/presets';

describe('colour presets', () => {
  it('has at least 8 presets with unique ids', () => {
    expect(COLOUR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(COLOUR_PRESETS.map((p) => p.id)).size).toBe(COLOUR_PRESETS.length);
  });

  it('passes every pair on its own base, and on the other base too', () => {
    for (const preset of COLOUR_PRESETS) {
      for (const base of ['light', 'dark'] as const) {
        const set = resolveColourSet({ preset: preset.id }, base);
        expect(set.pairs.filter((p) => !p.pass), `${preset.id} on ${base}`).toEqual([]);
      }
    }
  });

  it('resolves a custom colour choice', () => {
    const set = resolveColourSet({ brand: '#2ec4b6' }, 'light');
    expect(set.pairs.every((p) => p.pass)).toBe(true);
  });

  it('returns undefined for an unknown preset', () => {
    expect(getPreset('nope')).toBeUndefined();
  });

  // Issue #84. Teal and sun writes its roles by hand, for a light base. On a dark base its set is worked out from its
  // brand and highlight, as a custom colour is. On a light base it is the hand-tuned set.
  it('gives Teal and sun on a dark base the set its brand and highlight give as a custom colour, and that set passes every pair', () => {
    const tealSun = getPreset('teal-sun');
    if (!tealSun) throw new Error('There is no Teal and sun to resolve.');
    const set = resolveColourSet({ preset: 'teal-sun' }, 'dark');
    const failing = set.pairs.filter((p) => !p.pass).length;
    console.log(
      `Teal and sun on a dark base: --bg ${set.roles.bg}, --surface ${set.roles.surface}, --tint ${set.roles.tint}, --ink ${set.roles.ink}. `
        + `${failing} of ${set.pairs.length} pairs fail, and ${set.fallbacks.length} roles fell back.`,
    );
    const custom = resolveColourSet({ brand: tealSun.brand, highlight: tealSun.highlight }, 'dark');
    expect(set.roles).toEqual(custom.roles);
    expect(set.fallbacks).toEqual(custom.fallbacks);
    expect(set.pairs.filter((p) => !p.pass)).toEqual([]);
  });

  it('gives Teal and sun on a light base the roles it writes by hand, value for value', () => {
    const written = getPreset('teal-sun')?.roles;
    if (!written) throw new Error('Teal and sun writes no role by hand.');
    const set = resolveColourSet({ preset: 'teal-sun' }, 'light');
    console.log(`Teal and sun on a light base: --bg ${set.roles.bg}, --surface ${set.roles.surface}, --ink ${set.roles.ink}. ${Object.keys(written).length} roles are written by hand.`);
    expect(set.roles).toMatchObject(written);
  });

  it('has the base from every preset that gives roles, as the base they were written for', () => {
    const withoutBase = COLOUR_PRESETS.filter((p) => p.roles && p.base !== 'light' && p.base !== 'dark').map((p) => p.id);
    expect(withoutBase).toEqual([]);
  });
});

// What follows proves the check above can fail, as vision.md asks of every check. The tests above are the plan's,
// as the plan gives them.
describe('a preset on a known-bad example', () => {
  it('reports the one pair that a hand-tuned role makes fail, with that pair named', () => {
    // A hand-tuned highlight that is almost the colour of the text on it. No other pair has the highlight in it, so
    // one pair fails. The preset is in the list for this test only.
    const knownBad: (typeof COLOUR_PRESETS)[number] = {
      id: 'known-bad', name: 'Known bad', brand: '#2ec4b6', highlight: '#f9d45c', base: 'light', roles: { highlight: '#0a3a3e' },
    };
    COLOUR_PRESETS.push(knownBad);
    try {
      const set = resolveColourSet({ preset: 'known-bad' }, 'light');
      expect(set.roles.highlight).toBe('#0a3a3e');
      const failing = set.pairs.filter((p) => !p.pass);
      expect(failing).toHaveLength(1);
      expect(failing[0]).toMatchObject({ fg: 'on-highlight', bg: 'highlight', min: 4.5, pass: false });
      expect(failing[0]!.ratio).toBeLessThan(4.5);
    } finally {
      COLOUR_PRESETS.splice(COLOUR_PRESETS.indexOf(knownBad), 1);
    }
    expect(getPreset('known-bad')).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/derive.test.ts tests/unit/presets.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the implementation**

The code is Appendix C.3 for `derive.ts` and Appendix C.4 for the presets folder.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/derive.test.ts tests/unit/presets.test.ts`
Expected: PASS, 16 tests. The random test prints how many roles fell back. That number belongs in your report.

- [ ] **Step 5: Commit**

```bash
git add src/site/tokens tests/unit/derive.test.ts tests/unit/presets.test.ts
git commit -m "Task 1.5: colour sets and presets"
```

### Task 1.6: Themes, fonts, icons, base styles and the shared parts

**Files:**
- Create: `src/site/themes/types.ts`, `src/site/themes/tokens.ts`, `src/site/themes/index.ts`, `src/site/themes/sunlit.ts`
- Create: `src/site/themes/styles/base.css`, `src/site/themes/styles/sunlit.css`
- Create: `src/site/fonts/index.ts`, `src/site/fonts/sources/fraunces.json`, `src/site/fonts/sources/inter.json`, `scripts/copy-fonts.mjs`, `public/fonts/fraunces/*`, `public/fonts/inter/*`
- Create: `src/site/icons/index.ts`, `src/site/icons/LICENSE`, `src/site/icons/symbols/*.svg`, `scripts/build-icons.mjs`
- Create: `src/site/contract/section.ts`
- Create: `src/site/parts/index.tsx`, `src/site/parts/parts.css`
- Modify: `package.json` (three dev dependencies), `vitest.config.ts` (two settings)
- Test: `tests/unit/themes.test.ts`, `tests/unit/parts.test.tsx`

**Needs:** Task 1.5.
**Produces:** `Theme`, `THEMES`, `getTheme(id)`, `validateTheme(theme)`, `STYLE_TOKENS`, `fontFaces(theme, urlPrefix)`; `FONTS`; `ICON_NAMES`, `iconSymbols(names)`; the section contract of Appendix E.1, which the parts need: `Band`, `BANDS`, `Behaviour`, `BEHAVIOURS`, `PhotoShape`, `PHOTO_SHAPES`, `SlotSpec`, `LayoutMeta`, `LayoutProps`, `RenderContext`, `LayoutComponent`, `LayoutModule`, `SECTION_NAMES`, `DEFAULT_NAV_LABELS`; the parts `Container`, `Section`, `SectionHeading`, `Button`, `Card`, `Eyebrow`, `Chip`, `Figure`, `Icon`, `Photo`, `Field`, `NavLinks`, `BandContext`, `isSample(ctx, sectionId, path, value)`.

- [ ] **Step 1: Write the failing tests**

`tests/unit/themes.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FONTS } from '../../src/site/fonts';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { THEMES, getTheme, validateTheme } from '../../src/site/themes';

describe('themes', () => {
  it('finds a theme by id and returns undefined for an unknown one', () => {
    expect(getTheme('sunlit')?.name).toBeTruthy();
    expect(getTheme('nope')).toBeUndefined();
  });

  it('every theme is valid', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(1);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const theme of THEMES) expect(validateTheme(theme), theme.id).toEqual([]);
  });

  it('every theme has a default colour set that passes on its own base', () => {
    for (const theme of THEMES) {
      const set = resolveColourSet({ preset: theme.colours.preset }, theme.base);
      expect(set.pairs.filter((p) => !p.pass), theme.id).toEqual([]);
    }
  });

  it('every theme uses registered fonts', () => {
    for (const theme of THEMES) {
      expect(FONTS[theme.fonts.display], theme.id).toBeTruthy();
      expect(FONTS[theme.fonts.body], theme.id).toBeTruthy();
    }
  });
});
```

The test of the parts holds markup, so it is written in TSX. A context also says where a link goes (Appendix E.1). Until Task 1.15 that is the target itself.

`tests/unit/parts.test.tsx`:

```tsx
import { describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { Button, Card, Chip, Eyebrow, Figure, Icon, isSample, Photo, Section, SectionHeading } from '../../src/site/parts';
import { ICON_NAMES, iconSymbols } from '../../src/site/icons';
import type { Content } from '../../src/site/spec/content';
import type { LayoutMeta, RenderContext, SlotSpec } from '../../src/site/contract/section';

const meta: LayoutMeta = { type: 'faq', layout: 1, name: 'x', description: 'x', band: 'tint', behaviours: [], slots: [], density: 'many' };
const section = { id: 'faq', type: 'faq' as const, layout: 1 };
const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (photoId, shape, width) => `/images/${photoId}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `/placeholders/placeholder-${shape}-${width}.webp`,
};
// The photo slot of hero-1 in Appendix E.5: a phone shape below 880px, and a tall one from 880px.
const photoSlot: SlotSpec = {
  name: 'photo',
  shapes: [
    { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
    { shape: 'hero-tall', sizes: '(min-width: 880px) 45vw' },
  ],
};
/** The example wording of a hero, as the context of a page holds it: what `isSample` compares a line with. */
const examples = { site: {}, sections: { hero: { eyebrow: 'Family run since 2012', facts: [{ label: 'Starting price' }] } } } as unknown as Content;
/** The mark of a line of the hero, when the line still shows its example. */
const marked = (path: string, value: string) => isSample({ ...ctx, examples }, 'hero', path, value);

describe('parts', () => {
  it('Section writes the root every layout must have', () => {
    const html = render(<Section section={section} meta={meta}><p>Body</p></Section>);
    expect(html).toBe('<section id="faq" class="s-faq-1 ui-band-tint" data-band="tint" data-section="faq" aria-labelledby="faq-heading"><p>Body</p></section>');
  });

  it('Section uses header and footer elements for those two types', () => {
    expect(render(<Section section={{ id: 'header', type: 'header', layout: 1 }} meta={{ ...meta, type: 'header' }}>A</Section>)).toMatch(/^<header /);
    expect(render(<Section section={{ id: 'footer', type: 'footer', layout: 1 }} meta={{ ...meta, type: 'footer' }}>A</Section>)).toMatch(/^<footer /);
  });

  it('Section puts what else a layout gives it on the root, so a header can carry data-nav', () => {
    const html = render(<Section section={section} meta={meta} data-nav="" data-reveal="x">A</Section>);
    expect(html).toMatch(/^<section[^>]*\sdata-nav[\s>]/);
    expect(html).toContain('data-reveal="x"');
    // The root keeps its own id and its own class.
    expect(html).toContain('id="faq"');
    expect(html).toContain('class="s-faq-1 ui-band-tint"');
  });

  it('SectionHeading writes one h2 with the id the root points at', () => {
    const html = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow="Good to know" heading="Questions" intro="Ask us." />);
    expect(html).toContain('<h2 id="faq-heading"');
    expect(html.match(/<h2/g)).toHaveLength(1);
  });

  it('SectionHeading leaves out an eyebrow and an intro that are blank, and draws words as they were typed', () => {
    // Issue #67. The validator counts a text made only of characters a reader cannot see as empty (`isBlank`, the rule
    // of issue #50), so an optional text like that passes it. The part asked only whether the text was truthy, and
    // drew a paragraph with no words in it, with the margins of its class.
    const blank = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow={'\u200B'} heading="Questions" intro="   " />);
    expect(blank).not.toContain('ui-eyebrow');
    expect(blank).not.toContain('ui-intro');
    expect(blank).toContain('<h2 id="faq-heading"');
    // A text with words is drawn as it was typed: nothing trims it.
    const words = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow={'  Good to know\u200B '} heading="Questions" intro={'  Ask us.  '} />);
    expect(words).toContain('<p class="ui-eyebrow">  Good to know\u200B </p>');
    expect(words).toContain('<p class="ui-intro">  Ask us.  </p>');
  });

  it('Button renders a link or a button, with one variant class', () => {
    expect(render(<Button variant="primary" href="#contact">Go</Button>)).toContain('class="ui-btn ui-btn-primary"');
    expect(render(<Button variant="secondary" type="submit">Send</Button>)).toContain('<button');
  });

  it('Photo writes srcset, sizes, width, height, the description and the focus point', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen', focus: { x: 30, y: 40 } }} shape="card" sizes="(min-width: 640px) 33vw, 100vw" />);
    expect(html).toContain('srcset="/images/p1-card-480.webp 480w, /images/p1-card-720.webp 720w"');
    expect(html).toContain('sizes="(min-width: 640px) 33vw, 100vw"');
    expect(html).toContain('alt="A bright kitchen"');
    expect(html).toContain('object-position:30% 40%');
    expect(html).toContain('width="720"');
    expect(html).toContain('height="540"');
  });

  it('at two shapes, the img carries the description and how it loads, and the source does not', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen' }} slot={photoSlot} />);
    const source = /<source\b[^>]*>/.exec(html)![0];
    const img = /<img\b[^>]*>/.exec(html)![0];
    // Each shape brings its own files.
    expect(source).toContain('srcset="/images/p1-hero-phone-640.webp 640w, /images/p1-hero-phone-750.webp 750w, /images/p1-hero-phone-960.webp 960w"');
    expect(img).toContain('srcset="/images/p1-hero-tall-640.webp 640w, /images/p1-hero-tall-960.webp 960w, /images/p1-hero-tall-1280.webp 1280w"');
    // On a <source> the description and how the image loads mean nothing. They belong to the <img>, and an <img>
    // without alt breaks the kit's baseline: a description on every image.
    for (const [name, value] of Object.entries({ alt: '"A bright kitchen"', loading: '"lazy"', decoding: '"async"' })) {
      expect(img).toContain(` ${name}=${value}`);
      expect(source).not.toContain(` ${name}=`);
    }
  });

  it('at two shapes, the source says which files to use and when, and nothing else', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen', focus: { x: 30, y: 40 } }} slot={photoSlot} />);
    // A <source> inside a <picture> takes no src, which the HTML standard forbids there. Style does nothing on it:
    // the focus point belongs to the <img>.
    expect(/<source\b[^>]*>/.exec(html)![0]).toBe(
      '<source media="(max-width: 879px)" srcset="/images/p1-hero-phone-640.webp 640w, /images/p1-hero-phone-750.webp 750w, /images/p1-hero-phone-960.webp 960w" sizes="100vw" width="960" height="720"/>',
    );
    expect(/<img\b[^>]*>/.exec(html)![0]).toContain('object-position:30% 40%');
  });

  it('at two shapes, a missing photo names the placeholder of the narrow shape on the source', () => {
    // A browser skips a <source> that names no file. If the narrow one named none, a phone would draw the
    // placeholder of the wide shape, which the <img> names.
    const html = render(<Photo ctx={ctx} photo={undefined} slot={photoSlot} />);
    expect(/<source\b[^>]*>/.exec(html)![0]).toBe(
      '<source media="(max-width: 879px)" srcset="/placeholders/placeholder-hero-phone-640.webp 640w, /placeholders/placeholder-hero-phone-750.webp 750w, /placeholders/placeholder-hero-phone-960.webp 960w" sizes="100vw" width="960" height="720"/>',
    );
    expect(/<img\b[^>]*>/.exec(html)![0]).toContain('src="/placeholders/placeholder-hero-tall-1280.webp"');
  });

  it('a missing photo shows the placeholder for the shape', () => {
    const html = render(<Photo ctx={ctx} photo={undefined} shape="card" sizes="100vw" />);
    expect(html).toContain('src="/placeholders/placeholder-card-720.webp"');
    // preact-render-to-string writes an attribute whose value is empty as a bare word: `alt`, and not `alt=""`.
    // Either one says the picture has no description, which is right for a placeholder.
    expect(html).toMatch(/\salt(?:=""|(?=[\s/>]))/);
  });

  it('Icon is decorative and uses the symbol', () => {
    const html = render(<Icon name="phone" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<use href="#i-phone"></use>');
  });

  it('iconSymbols gives one symbol for each icon named, and stops at a name that is not an icon', () => {
    expect(ICON_NAMES).toContain('phone');
    const symbols = iconSymbols(['phone', 'mail', 'phone']);
    expect(symbols.match(/<symbol /g)).toHaveLength(2);
    expect(symbols).toContain('<symbol id="i-phone" viewBox="0 0 24 24">');
    expect(() => iconSymbols(['nope'])).toThrow('There is no icon named "nope".');
  });

  it('Figure and Card render their content', () => {
    expect(render(<Figure value="12" label="Years" />)).toContain('12');
    expect(render(<Card><p>In</p></Card>)).toContain('class="ui-card"');
  });

  // E.4: a layout that writes a marketing line spreads isSample(ctx, section.id, path, value) onto the element that
  // holds the text. A line drawn through a part is exported too, and check-site.mjs finds a line that is still an
  // example by its mark alone, so the mark must come out on the part's own element (issue #71).
  it('Eyebrow and Chip put a mark given to them on the element that holds the text, and nowhere else', () => {
    const mark = marked('eyebrow', 'Family run since 2012');
    expect(mark).toEqual({ 'data-sample': '' });
    const eyebrow = render(<Eyebrow {...mark}>Family run since 2012</Eyebrow>);
    const chip = render(<Chip {...marked('facts.0.label', 'Starting price')}>Starting price</Chip>);
    expect(eyebrow).toBe('<p class="ui-eyebrow" data-sample>Family run since 2012</p>');
    expect(chip).toBe('<span class="ui-chip" data-sample>Starting price</span>');
    expect(eyebrow.match(/data-sample/g)).toHaveLength(1);
    expect(chip.match(/data-sample/g)).toHaveLength(1);
  });

  it('Figure puts a mark on its label, which is the marketing line, and never on the figure, which is a fact', () => {
    const html = render(<Figure value="£100" label="Starting price" {...marked('facts.0.label', 'Starting price')} />);
    expect(html).toBe('<div class="ui-figure"><span class="ui-figure-value">£100</span><span class="ui-figure-label" data-sample>Starting price</span></div>');
    expect(html.match(/data-sample/g)).toHaveLength(1);
  });

  it('a class given to the three parts is added to the class of the element that holds their text', () => {
    expect(render(<Eyebrow class="s-faq-1-eyebrow">Good to know</Eyebrow>)).toContain('class="ui-eyebrow s-faq-1-eyebrow"');
    expect(render(<Chip class="s-faq-1-chip">Since 2012</Chip>)).toContain('class="ui-chip s-faq-1-chip"');
    expect(render(<Figure value="12" label="Years" class="s-faq-1-figure" />)).toContain('class="ui-figure-label s-faq-1-figure"');
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/themes.test.ts tests/unit/parts.test.tsx`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Bring in the fonts and the icons**

Run: `npm install --save-dev @fontsource-variable/fraunces@5.3.0 @fontsource-variable/inter@5.3.0 lucide-static@1.79.0`

`src/site/fonts/sources/fraunces.json`:

```json
{
  "id": "fraunces",
  "family": "Fraunces",
  "package": "@fontsource-variable/fraunces",
  "file": "fraunces-latin-wght-normal.woff2",
  "weight": "500 600"
}
```

`src/site/fonts/sources/inter.json`:

```json
{
  "id": "inter",
  "family": "Inter",
  "package": "@fontsource-variable/inter",
  "file": "inter-latin-wght-normal.woff2",
  "weight": "400 700"
}
```

There is one file per font, and `src/site/fonts/index.ts` reads the whole folder, so a theme can bring its own font without two agents editing the same file.

`scripts/copy-fonts.mjs`:

```js
// Copies the font files the library uses out of their packages, with their licences.
// Usage: node scripts/copy-fonts.mjs
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'src/site/fonts/sources';
const sources = readdirSync(DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(join(DIR, file), 'utf8')));
for (const { package: pkg, id, file } of sources) {
  const out = join('public', 'fonts', id);
  mkdirSync(out, { recursive: true });
  copyFileSync(join('node_modules', pkg, 'files', file), join(out, file));
  copyFileSync(join('node_modules', pkg, 'LICENSE'), join(out, 'LICENSE'));
  console.log(`${id}: ${file}`);
}
```

`scripts/build-icons.mjs`:

```js
// Copies the icons the library may use out of lucide-static, keeping only the drawing
// inside each <svg>. Lucide is under the ISC licence, so its notice travels with the icons.
// Usage: node scripts/build-icons.mjs
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Lucide 1.79.0 has no brand icons. "share-2" stands in for "facebook" and "at-sign" for "instagram".
export const ICONS = [
  'at-sign', 'arrow-left', 'arrow-right', 'award', 'badge-check', 'briefcase', 'building-2', 'calendar', 'camera',
  'car', 'check', 'chevron-left', 'chevron-right', 'clock', 'dumbbell', 'external-link', 'flower-2',
  'graduation-cap', 'hammer', 'heart', 'home', 'leaf', 'mail', 'map-pin', 'menu', 'minus', 'paintbrush',
  'paw-print', 'phone', 'plus', 'quote', 'scissors', 'send', 'share-2', 'shield-check', 'shopping-bag',
  'sparkles', 'star', 'stethoscope', 'truck', 'users', 'utensils', 'wrench', 'x',
];
const SRC = 'node_modules/lucide-static/icons';
const OUT = 'src/site/icons/symbols';

const have = new Set(readdirSync(SRC));
const missing = ICONS.filter((name) => !have.has(`${name}.svg`));
mkdirSync(OUT, { recursive: true });
for (const name of ICONS.filter((n) => have.has(`${n}.svg`))) {
  const svg = readFileSync(join(SRC, `${name}.svg`), 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  writeFileSync(join(OUT, `${name}.svg`), `${inner}\n`);
}
copyFileSync(join('node_modules', 'lucide-static', 'LICENSE'), 'src/site/icons/LICENSE');
console.log(`Copied ${ICONS.length - missing.length} icons. Missing: ${missing.join(', ') || 'none'}`);
if (missing.length) process.exitCode = 1;
```

Run: `node scripts/copy-fonts.mjs && node scripts/build-icons.mjs`
Expected: two font lines, then `Copied 44 icons. Missing: none`. Lucide 1.79.0 has no `facebook` and no `instagram`, because it dropped its brand icons: `share-2` and `at-sign` are in `ICONS` in their place. If another icon is missing, put the nearest icon that exists in its place in `ICONS`, and list the swap in your report.

`src/site/icons/index.ts` reads the folder the script wrote:

```ts
/**
 * The icons a layout may name. Lucide draws them, under the ISC licence that travels in LICENSE beside this file.
 * scripts/build-icons.mjs copies them and keeps only the drawing inside each <svg>. A layout writes
 * <Icon name="phone" />; the page holds the drawing once, as a symbol.
 */
const drawings: Record<string, string> = import.meta.glob('./symbols/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Every icon there is, by name, in alphabetical order. */
export const ICON_NAMES: string[] = Object.keys(drawings)
  .map((path) => path.slice('./symbols/'.length, -'.svg'.length))
  .sort();

/** The drawing of one icon. A name that is not an icon stops the page, instead of leaving an empty icon on it. */
function drawing(name: string): string {
  const found = drawings[`./symbols/${name}.svg`];
  if (typeof found !== 'string') throw new Error(`There is no icon named "${name}".`);
  return found.trim();
}

/** The <symbol> for each icon named, each once, for the one sprite a page holds. */
export function iconSymbols(names: readonly string[]): string {
  return [...new Set(names)].map((name) => `<symbol id="i-${name}" viewBox="0 0 24 24">${drawing(name)}</symbol>`).join('');
}
```

- [ ] **Step 4: Write the implementation**

Two settings of the test runner change with this task, because its tests read stylesheets and one of them holds markup. `vitest.config.ts`, as this task leaves it:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Without this, a stylesheet read with ?raw comes to a test as an empty string.
    css: true,
    // A test that holds markup is written in TSX.
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/generated/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
```

The code is in Appendix D: D.1 `base.css`, D.2 style tokens and the Sunlit theme, D.3 the parts. It is also in Appendix E.1: `src/site/contract/section.ts`, which the parts import. Task 1.7 adds to that folder and does not create this file again.

- [ ] **Step 5: Run and see them pass**

Run: `npx vitest run tests/unit/themes.test.ts tests/unit/parts.test.tsx`
Expected: PASS, 21 tests. Three of `parts.test.tsx` hold the mark of a marketing line to the parts that take one, and one holds that the parts leave out an optional text that is blank.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Task 1.6: themes, fonts, icons, base styles and shared parts"
```

### Task 1.7: The catalog, the lint and the band rhythm

**Files:**
- Create: `src/site/contract/catalog.ts`, `src/site/contract/lint.ts`, `src/site/contract/bands.ts`
- Test: `tests/unit/lint.test.ts`, `tests/unit/bands.test.ts`

**Needs:** Task 1.6, which made `src/site/contract/section.ts`.
**Produces:** `LAYOUTS`, `getLayout(type, n)`, `catalog`, `layoutCss(type, n)`; `lintLayoutCss(css, type, n)`, `LintError`, `NAMED_COLOURS`; `resolveBands(bands)`.

- [ ] **Step 1: Write the failing tests**

`tests/unit/lint.test.ts`:

```ts
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lintLayoutCss, lintSheetCss, NAMED_COLOURS } from '../../src/site/contract/lint';
import { THEMES } from '../../src/site/themes';
import { ALPHA_STEPS, alphaSteps } from '../../src/site/tokens/roles';

const lint = (css: string) => lintLayoutCss(css, 'faq', 1).map((e) => e.message);
const refused: [string, RegExp][] = [
  ['.s-faq-1 { color: #fff; }', /raw colour/],
  ['.s-faq-1 { background: rgba(0, 0, 0, 0.5); }', /raw colour/],
  ['.s-faq-1 { border-color: white; }', /raw colour/],
  ['.s-faq-1 { color: var(--nope); }', /unknown token/],
  ['.s-faq-2 { color: var(--ink); }', /outside its own root class/],
  ['h2 { margin: 0; }', /outside its own root class/],
  ['@font-face { font-family: X; }', /@font-face/],
];
/** Every stylesheet must be refused, and one of its errors must say what the regular expression looks for. */
const eachRefused = (stylesheets: [string, RegExp][]): void => {
  for (const [css, message] of stylesheets) {
    const messages = lint(css);
    expect(messages.some((m) => message.test(m)), `${css} got ${JSON.stringify(messages)}`).toBe(true);
  }
};

/**
 * A fault that a run found the check passing before this task closed it. `refused` holds its known-bad lines, each
 * with a message of its own rule, and `accepted` the lines beside them that must still pass. A comment on issue #63
 * names the first two and issue #69 the rest. The second way into the check, `lintSheetCss`, is held to the same lines
 * but those of a fault marked `notOfASheet`, which belong to a layout alone.
 */
type Fault = { name: string; refused: [string, RegExp][]; accepted: string[]; notOfASheet?: true };
const CLOSED: Fault[] = [
  {
    name: 'a backslash in a property name and in what follows the name of an at-rule',
    refused: [
      ['.s-faq-1 { \\66 ont: Arial; }', /The property "\\66 ont" is written with a backslash/],
      ['@media (min-width: \\360 0px) { .s-faq-1 { color: var(--ink); } }', /The at-rule @media is written with a backslash/],
      ['@supports (display: \\67 rid) { .s-faq-1 { display: grid; } }', /The at-rule @supports is written with a backslash/],
      ['@container (min-width: \\340 0px) { .s-faq-1 { gap: var(--space-gap); } }', /The at-rule @container is written with a backslash/],
      ['@keyframes s-faq-1-\\73 pin { to { rotate: 90deg; } }', /The at-rule @keyframes is written with a backslash/],
      // The name of an at-rule is read by postcss, which reads no at-rule whose name holds a backslash. So no word of the stylesheet is read.
      ['@\\69 mport url(./x.css);', /The stylesheet cannot be read/],
    ],
    accepted: [
      '@media (min-width: 600px) { .s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); } }',
    ],
  },
  {
    name: 'what env() falls back to, as it reads what var() falls back to',
    refused: [
      ['.s-faq-1 { color: env(x, red); }', /A raw colour \("red"\) is not allowed in "color"/],
      ['.s-faq-1 { color: env(safe, #fff); }', /A raw colour \("#fff"\) is not allowed in "color"/],
      ['.s-faq-1 { font-family: env(face, Arial); }', /A hard-coded font \("arial"\) is not allowed in "font-family"/],
      ['.s-faq-1 { mask-image: env(x, url(./a.svg)); }', /url\(\) is not allowed in "mask-image"/],
      ['.s-faq-1 { color: env(x, var(--nope)); }', /An unknown token \(--nope\) in "color"/],
      ['.s-faq-1 { color: env(x, var(--ink, red)); }', /A raw colour \("red"\) is not allowed in "color"/],
    ],
    accepted: [
      '.s-faq-1 { padding-top: env(safe-area-inset-top, 0px); }',
      '.s-faq-1 { color: env(x, var(--ink)); }',
      '.s-faq-1 { scroll-margin-top: env(safe-area-inset-top); }',
      '.s-faq-1 { font-family: env(face, var(--font-body)); }',
    ],
  },
  {
    name: 'the colours a browser names with a word, wherever they are written',
    refused: [
      ['.s-faq-1 { color: LinkText; }', /A raw colour \("linktext"\)/],
      ['.s-faq-1 { color: CanvasText; }', /A raw colour \("canvastext"\)/],
      ['.s-faq-1 { color: GrayText; }', /A raw colour \("graytext"\)/],
      ['.s-faq-1 { color: AccentColor; }', /A raw colour \("accentcolor"\)/],
      ['.s-faq-1 { background: Mark; }', /A raw colour \("mark"\)/],
      ['.s-faq-1 { background: Field; }', /A raw colour \("field"\)/],
      ['.s-faq-1 { border-color: ButtonBorder; }', /A raw colour \("buttonborder"\)/],
      ['.s-faq-1 { accent-color: Highlight; }', /A raw colour \("highlight"\)/],
      ['.s-faq-1 { color: WindowText; }', /A raw colour \("windowtext"\)/],
      ['.s-faq-1 { background: InfoBackground; }', /A raw colour \("infobackground"\)/],
      ['.s-faq-1 { --s-faq-1-c: Mark; color: var(--s-faq-1-c); }', /A raw colour \("mark"\) is not allowed in "--s-faq-1-c"/],
      ['.s-faq-1 { background: linear-gradient(var(--bg), Canvas); }', /A raw colour \("canvas"\)/],
      // Refused before for the unknown token alone: with that token set, the colour was not named.
      ['.s-faq-1 { color: var(--s-faq-1-x, GrayText); }', /A raw colour \("graytext"\)/],
    ],
    accepted: ['.s-faq-1 .ui-field { background: var(--field); border-color: var(--highlight); }'],
  },
  {
    name: 'a word that starts with a hyphen, where it names a colour or a font of the system',
    refused: [
      ['.s-faq-1 { color: -webkit-link; }', /A raw colour \("-webkit-link"\)/],
      ['.s-faq-1 { color: -webkit-activelink; }', /A raw colour \("-webkit-activelink"\)/],
      ['.s-faq-1 { outline-color: -webkit-focus-ring-color; }', /A raw colour \("-webkit-focus-ring-color"\)/],
      ['.s-faq-1 { font: -webkit-control; }', /A font of the system \(-webkit-control\)/],
    ],
    accepted: [
      '.s-faq-1 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }',
      '.s-faq-1 { transition: -webkit-transform 0.3s var(--ease-out); }',
      '.s-faq-1 { background: -webkit-linear-gradient(var(--bg), var(--surface)); }',
      '.s-faq-1 { -webkit-text-fill-color: transparent; }',
      // The hyphen of a subtraction is not a word.
      '.s-faq-1 { padding-block: calc(var(--pad-item) - 0.25rem); }',
      '.s-faq-1 { margin-top: -0.5rem; }',
    ],
  },
  {
    name: 'a font in the first of two values of a variable of the layout',
    refused: [
      [
        '.s-faq-1 { --s-faq-1-f: Arial; font-family: var(--s-faq-1-f); }\n.s-faq-1 .title { --s-faq-1-f: var(--font-body); font-family: var(--s-faq-1-f); }',
        /A hard-coded font \("arial"\) is not allowed in "font-family"/,
      ],
    ],
    accepted: [
      '.s-faq-1 { --s-faq-1-face: var(--font-body); }\n.s-faq-1 .title { --s-faq-1-face: var(--font-display); font-family: var(--s-faq-1-face); }',
      '.s-faq-1 { --s-faq-1-gap: 4px; }\n.s-faq-1-inner { --s-faq-1-gap: 8px; gap: var(--s-faq-1-gap); }',
    ],
  },
  {
    name: 'an animation that is not named after the layout',
    // A stylesheet that is no layout's has no prefix of its own, so its animations are not held for their names.
    notOfASheet: true,
    refused: [['.s-faq-1 { animation: fade 1s var(--ease-out); }\n@keyframes fade { to { rotate: 90deg; } }', /The animation "fade" is not named after the layout/]],
    accepted: ['@keyframes s-faq-1-fade { to { rotate: 90deg; } }', '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }'],
  },
  {
    name: 'accepts in font a size worked out by calc(), min(), max() or clamp(), and still refuses a family named there',
    refused: [
      ['.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 Arial; }', /A hard-coded font \("arial"\)/],
      ['.s-faq-1 { font-family: clamp(1rem, 2vw, 1.5rem); }', /A hard-coded font \("clamp"\)/],
    ],
    accepted: [
      '.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 var(--font-display); }',
      '.s-faq-1 { font: calc(var(--text-base) * 1.1)/1.4 var(--font-body); }',
      '.s-faq-1 { font: var(--weight-display) min(1rem, 2vw) var(--font-display); }',
      '.s-faq-1 { font: max(1rem, 2vw) var(--font-body); }',
    ],
  },
];

describe('lintLayoutCss', () => {
  it('accepts tokens under the layout’s own root class', () => {
    expect(lint('.s-faq-1 { color: var(--ink); background: var(--bg); }')).toEqual([]);
    expect(lint('@media (min-width: 640px) { .s-faq-1 .item { gap: var(--space-gap); } }')).toEqual([]);
    expect(lint('.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }')).toEqual([]);
    expect(lint('.s-faq-1 { --s-faq-1-gap: 4px; gap: var(--s-faq-1-gap); border: 1px solid var(--line-strong); }')).toEqual([]);
    expect(lint('@keyframes s-faq-1-spin { to { rotate: 90deg; } }')).toEqual([]);
    expect(lint('')).toEqual([]);
    // The class names every layout uses, the smallest touch target, and a font that is a token.
    expect(lint('.s-faq-1-inner { display: grid; gap: var(--space-content); }')).toEqual([]);
    expect(lint('.js .s-faq-1-item[open] .s-faq-1-icon { min-height: var(--tap-min); rotate: 45deg; }')).toEqual([]);
    expect(lint('.s-faq-1-title { font-family: var(--font-display); font-weight: var(--weight-display); }')).toEqual([]);
    expect(lint('.s-faq-1 .ui-btn { background: transparent; color: currentColor; }')).toEqual([]);
    // A font written with tokens, the short way, and a see-through step of a colour role.
    expect(lint('.s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); }')).toEqual([]);
    expect(lint('.s-faq-1 { color: var(--ink-15); background: var(--on-dark-30); }')).toEqual([]);
  });

  it('accepts a see-through step of every colour role, and only the steps that alphaSteps() makes', () => {
    // The steps there are, each written with two digits, as alphaSteps() names it. A step with one digit names nothing.
    expect(ALPHA_STEPS).toEqual([5, 8, 15, 18, 24, 28, 30, 50, 70, 85, 90]);
    for (const name of Object.keys(alphaSteps())) expect(lint(`.s-faq-1 { color: var(${name}); }`), name).toEqual([]);
  });

  for (const [css, message] of refused) {
    it(`refuses ${css}`, () => {
      expect(lint(css).some((m) => message.test(m))).toBe(true);
    });
  }

  // Each kind of fault is one test, and it holds every known-bad example of that kind. Each one must be refused alone.
  it('refuses the class of another layout number, and of another layout inside a rule of its own', () => {
    eachRefused([
      ['.s-faq-10-x { color: var(--ink); }', /outside its own root class/],
      ['.s-faq-1 .s-faq-2-x { color: var(--ink); }', /another layout/],
      ['.s-faq-1-2col { color: var(--ink); }', /outside its own root class/],
      ['.ui-card { margin: 0; }', /outside its own root class/],
      ['@media (min-width: 640px) { .item { gap: 4px; } }', /outside its own root class/],
    ]);
  });

  it('refuses a hard-coded font, wherever in the rule it is written', () => {
    eachRefused([
      ['.s-faq-1 { font-family: Georgia, serif; }', /hard-coded font/],
      ['.s-faq-1 { font: bold 1rem Arial; }', /hard-coded font/],
      ['.s-faq-1 { font-family: system-ui, sans-serif; }', /hard-coded font/],
      ['.s-faq-1 { font-family: var(--font-body), sans-serif; }', /hard-coded font/],
      ['.s-faq-1 { font-family: "Georgia"; }', /hard-coded font/],
      ['.s-faq-1 { --s-faq-1-face: Georgia; font-family: var(--s-faq-1-face); }', /hard-coded font/],
    ]);
  });

  it('refuses a system font, which sets the family to one of the system’s own', () => {
    eachRefused([
      ['.s-faq-1 { font: caption; }', /font of the system/],
      ['.s-faq-1 { font: 1rem icon; }', /font of the system/],
      ['.s-faq-1 { font: 1rem menu; }', /font of the system/],
      ['.s-faq-1 { font: bold 1rem message-box; }', /font of the system/],
      ['.s-faq-1 { font: small-caption; }', /font of the system/],
      ['.s-faq-1 { font: var(--text-lg) status-bar; }', /font of the system/],
    ]);
  });

  it('refuses a see-through step that nothing makes, as an unknown token', () => {
    eachRefused([
      ['.s-faq-1 { color: var(--ink-5); }', /unknown token/],
      ['.s-faq-1 { color: var(--ink-07); }', /unknown token/],
      ['.s-faq-1 { color: var(--ink, var(--ink-99)); }', /unknown token/],
      ['.s-faq-1 { color: var(--action-hover-x); }', /unknown token/],
    ]);
  });

  it('refuses every url(), whatever is inside it', () => {
    eachRefused([
      ['.s-faq-1 { mask-image: url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'><path fill=\'%23c0ffee\'/></svg>"); }', /url\(\) is not allowed/],
      ['.s-faq-1 { mask-image: url(./arrow.svg); }', /url\(\) is not allowed/],
      ['.s-faq-1 { --s-faq-1-mask: url(./arrow.svg); mask-image: var(--s-faq-1-mask); }', /url\(\) is not allowed/],
    ]);
  });

  it('refuses a backslash in a value and in a selector', () => {
    eachRefused([
      ['.s-faq-1 { color: \\72 ed; }', /backslash/],
      ['.s-faq-1 { color: r\\65 d; }', /backslash/],
      ['.s-faq-1 .it\\65 m { margin: 0; }', /backslash/],
      ['.s-faq-1 .s-faq-\\32 -x { color: var(--ink); }', /backslash/],
    ]);
  });

  it('refuses every colour CSS can name with a word', () => {
    for (const keyword of NAMED_COLOURS) eachRefused([[`.s-faq-1 { color: ${keyword}; }`, /raw colour/]]);
  });

  it('refuses every function that makes a colour', () => {
    eachRefused([
      ['.s-faq-1 { background: rgb(1 2 3); }', /raw colour/],
      ['.s-faq-1 { background: hsl(120 100% 50%); }', /raw colour/],
      ['.s-faq-1 { background: hwb(90 10% 10%); }', /raw colour/],
      ['.s-faq-1 { background: lab(50% 40 59.5); }', /raw colour/],
      ['.s-faq-1 { background: lch(50% 70 40); }', /raw colour/],
      ['.s-faq-1 { background: oklab(0.5 0.1 0.1); }', /raw colour/],
      ['.s-faq-1 { background: oklch(0.5 0.1 120); }', /raw colour/],
      ['.s-faq-1 { background: color(display-p3 1 0 0); }', /raw colour/],
      ['.s-faq-1 { background: light-dark(var(--ink), var(--body)); }', /raw colour/],
    ]);
  });

  it('refuses a raw colour hidden in a variable of the layout or in a fallback', () => {
    eachRefused([
      ['.s-faq-1 { --s-faq-1-ink: #fff; color: var(--s-faq-1-ink); }', /raw colour/],
      ['.s-faq-1 { color: var(--ink, #000); }', /raw colour/],
      ['.s-faq-1 { color: color-mix(in srgb, var(--ink) 80%, red); }', /raw colour/],
    ]);
  });

  // What follows is what a property written in another case, an at-rule, a quoted string, a variable that is not the
  // layout's own and the fallback of attr() let through. Beside every known-bad line is a known-good one, which must
  // still pass.

  it('reads a property without its case, so under FONT it refuses what it refuses under font, and still accepts a font written with tokens', () => {
    eachRefused([
      ['.s-faq-1 { FONT: 1rem Arial; }', /hard-coded font/],
      ['.s-faq-1 { FONT-FAMILY: Georgia; }', /hard-coded font/],
      ['.s-faq-1 { FONT-FAMILY: system-ui; }', /hard-coded font/],
      ['.s-faq-1 { Font: caption; }', /font of the system/],
      ['.s-faq-1 { FONT: small-caption; }', /font of the system/],
      ['.s-faq-1 { font-Family: "Comic Sans MS"; }', /hard-coded font/],
    ]);
    expect(lint('.s-faq-1 { FONT: var(--text-2xl)/1.2 var(--font-body); }')).toEqual([]);
    expect(lint('.s-faq-1-title { Font-Family: var(--font-display); }')).toEqual([]);
  });

  it('refuses every at-rule but @media, @supports, @container and @keyframes, whatever their case, and reads what the four hold', () => {
    eachRefused([
      ['@import url(./x.css);', /@import/],
      ['@import "https://x.test/a.css";', /@import/],
      ['@media (min-width: 600px) { @import url(./x.css); }', /@import/],
      ['@IMPORT url(./x.css);', /@import/],
      ['@Font-Face { src: local(Arial); }', /@font-face/],
      ['@namespace url(http://www.w3.org/1999/xhtml);', /@namespace/],
      ['@charset "utf-8";', /@charset/],
      ['@layer s-faq-1 { .s-faq-1 { color: var(--ink); } }', /@layer/],
      // Of the four, only @keyframes passes with a prefix: @-webkit-keyframes is below, and this is refused.
      ['@-webkit-media (min-width: 600px) { .s-faq-1 { color: var(--ink) } }', /does not write @-webkit-media/],
      // What an allowed one holds is read like the rest.
      ['@media (min-width: 600px) { .s-faq-1 { color: red; } }', /raw colour/],
      ['@supports (display: grid) { .s-faq-1-title { font-family: Georgia; } }', /hard-coded font/],
      ['@container (min-width: 400px) { .s-faq-1 { mask-image: url(./arrow.svg); } }', /url\(\) is not allowed/],
      ['@keyframes s-faq-1-spin { from { color: #fff; } }', /raw colour/],
    ]);
    expect(lint('@MEDIA (min-width: 600px) { .s-faq-1 { color: var(--ink) } }')).toEqual([]);
    expect(lint('@supports (display: grid) { .s-faq-1 { display: grid; } }')).toEqual([]);
    expect(lint('@container (min-width: 400px) { .s-faq-1 { gap: var(--space-gap); } }')).toEqual([]);
    expect(lint('@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }')).toEqual([]);
  });

  it('refuses a quoted string where CSS reads it as a file, and accepts it where CSS reads it as text', () => {
    eachRefused([
      ['.s-faq-1 { background-image: image-set("./arrow.svg" 2x); }', /quoted string/],
      ['.s-faq-1 { background-image: -webkit-image-set("a.png" 1x, "b.png" 2x); }', /quoted string/],
      ['.s-faq-1 { background-image: image("./a.svg"); }', /quoted string/],
      ['.s-faq-1 { background-image: cross-fade("a.png", "b.png", 50%); }', /quoted string/],
    ]);
    // CSS reads a quoted string as text here, and so does the check: nothing inside it is read.
    expect(lint('.s-faq-1-item::before { content: "→" }')).toEqual([]);
    expect(lint('.s-faq-1-item::after { content: "var(x, red)"; }')).toEqual([]);
    expect(lint('.s-faq-1 { display: grid; grid-template-areas: "a b" "a c"; }')).toEqual([]);
    expect(lint('.s-faq-1 { grid: "a" 1fr "b" 2fr / 1fr; }')).toEqual([]);
    expect(lint('.s-faq-1-item { grid-area: "a"; }')).toEqual([]);
    expect(lint('.s-faq-1 { grid-template: "a" 1fr / 1fr; }')).toEqual([]);
  });

  it('refuses a variable that is not the layout’s own, and accepts the layout’s own', () => {
    // Each line expects the message of its own rule, and not the one of the quoted string, which names the property too.
    eachRefused([
      ['.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', /A layout does not set --font-body/],
      ['.s-faq-1 { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
      ['.s-faq-1-inner { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
      ['.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }', /A layout does not set --font-body/],
      ['.s-faq-1 { --ink: var(--action); }', /A layout does not set --ink/],
      ['.s-faq-1 { --text-body: 8px; }', /A layout does not set --text-body/],
      ['.s-faq-1 { --tap-min: 20px; }', /A layout does not set --tap-min/],
    ]);
    expect(lint('.s-faq-1 { --s-faq-1-gap: 4px }')).toEqual([]);
  });

  it('reads what attr() falls back to, as it reads what var() falls back to', () => {
    eachRefused([['.s-faq-1 { color: attr(data-tone type(<color>), red); }', /raw colour/]]);
    expect(lint('.s-faq-1 { color: attr(data-tone type(<color>), var(--ink)); }')).toEqual([]);
  });

  // What a run found the check passing after the corrections above (issue #63, and issue #69). Each fault is one test,
  // and it holds every known-bad line of that fault beside the lines that must still pass.

  for (const { name, refused: lines, accepted } of CLOSED) {
    it(name, () => {
      eachRefused(lines);
      for (const css of accepted) expect(lint(css), css).toEqual([]);
    });
  }

  it('still passes what passed before the rules above, and no line of them refuses it wrongly', () => {
    for (const css of [
      '.s-faq-1-title { font-size: clamp(1rem, 2vw, 1.5rem); }',
      '.s-faq-1 { font-family: inherit; }',
      '.s-faq-1 { -webkit-text-fill-color: transparent; }',
      '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }',
      '.s-faq-1 { color: var(--ink-05); }',
      '.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }',
      '.s-faq-1 { --s-faq-1-ease: cubic-bezier(0.22, 1, 0.36, 1); transition: rotate 0.3s var(--s-faq-1-ease); }',
      '.s-faq-1 { --s-faq-1-face: var(--font-body); font-family: var(--s-faq-1-face); }',
    ]) {
      expect(lint(css), css).toEqual([]);
    }
    // In `font` a word is a font and not also a colour, although "menu" names a system colour in any other property.
    expect(lint('.s-faq-1 { font: 1rem menu; }')).toEqual(['A font of the system (menu) is not allowed in "font". Use var(--font-display) or var(--font-body).']);
  });

  it('refuses a border that names the style of its line twice, and accepts one that takes it from --border-style', () => {
    // --border-style holds "solid" in every theme. A line-style word written beside it made "1px solid solid", which no
    // browser draws, and every other word of the value was a token, so the check saw nothing wrong (issue #71).
    eachRefused([
      ['.s-faq-1-list { border-top: var(--border-w) var(--border-style) solid var(--line); }', /style of the line twice/],
      ['.s-faq-1 { border: var(--border-w) var(--border-style) dashed var(--line-strong); }', /style of the line twice/],
      ['@media (min-width: 600px) { .s-faq-1 { border-block-end: var(--border-w) var(--border-style) none var(--line); } }', /style of the line twice/],
    ]);
    // What Appendix D.3, E.4 and M write: the token is the style of the line, and nothing beside it names one.
    expect(lint('.s-faq-1-list { border-top: var(--border-w) var(--border-style) var(--line); }')).toEqual([]);
    expect(lint('.s-faq-1 { border: var(--btn-border-w) solid transparent; }')).toEqual([]);
    expect(lint('.s-faq-1-question { border-top: none; }')).toEqual([]);
  });
});

/** The second way into the check, as the first is written above: what it says to one stylesheet. */
const sheet = (css: string, theme = false): string[] => lintSheetCss(css, theme).map((e) => e.message);

/** A stylesheet no layout writes, as it is on the disk: where it is, its text, and whether it is a theme's. */
type OnDisk = { file: string; css: string; theme: boolean };

/**
 * Every `.css` under the two folders that hold what no layout writes, read from the disk. A stylesheet is a theme's
 * when a theme has its name: `sunlit.css` is Sunlit's, and `base.css` is no theme's.
 */
function onDisk(): OnDisk[] {
  const themes = new Set(THEMES.map((theme) => theme.id));
  const found = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? found(join(folder, entry.name)) : [join(folder, entry.name)]));
  return ['src/site/themes/styles', 'src/site/parts']
    .flatMap(found)
    .filter((path) => path.endsWith('.css'))
    .sort()
    .map((path) => ({ file: path.split(sep).join('/'), css: readFileSync(path, 'utf8'), theme: themes.has(basename(path, '.css')) }));
}

/** Where the known-bad copies are written: a new folder under artifacts/, which git ignores. It is removed after the tests. */
const ROOT = process.cwd();
let COPIES = '';

/** A known-bad copy of a stylesheet: its text and the line that breaks a rule, written under artifacts/ and read back. */
function knownBadCopy(file: string, css: string, line: string): string {
  const copy = join(COPIES, `${file.replaceAll('/', '__')}.css`);
  writeFileSync(copy, `${css.trimEnd()}\n${line}\n`);
  return readFileSync(copy, 'utf8');
}

/** A rule of the second way, and the line that breaks it in any stylesheet. `says` is what one of its errors must say. */
type Rule = { what: string; line: string; says: RegExp };
const SHEET_RULES: Rule[] = [
  { what: 'a raw colour', line: '.ui-x { color: #c0ffee; }', says: /A raw colour \("#c0ffee"\)/ },
  { what: 'a colour a browser names with a word', line: '.ui-x { background: Mark; }', says: /A raw colour \("mark"\)/ },
  { what: 'a colour made by a function', line: '.ui-x { background: rgb(1 2 3); }', says: /A raw colour \("rgb\(\)"\)/ },
  { what: 'a word with a prefix that names a colour', line: '.ui-x { outline-color: -webkit-focus-ring-color; }', says: /A raw colour \("-webkit-focus-ring-color"\)/ },
  { what: 'a url()', line: '.ui-x { mask-image: url(./arrow.svg); }', says: /url\(\) is not allowed/ },
  { what: 'a backslash in a value', line: '.ui-x { color: r\\65 d; }', says: /A backslash is not allowed/ },
  { what: 'a backslash in a selector', line: '.ui-x .it\\65 m { margin: 0; }', says: /selector "[^"]*" is written with a backslash/ },
  { what: 'a backslash in a property name', line: '.ui-x { \\66 ont: Arial; }', says: /The property "\\66 ont" is written with a backslash/ },
  {
    what: 'a backslash in what follows the name of an at-rule',
    line: '@media (min-width: \\360 0px) { .ui-x { color: var(--ink); } }',
    says: /The at-rule @media is written with a backslash/,
  },
  { what: 'an unknown token', line: '.ui-x { color: var(--nope); }', says: /An unknown token \(--nope\)/ },
  { what: 'an at-rule outside the allow-list', line: '@import url(./x.css);', says: /This stylesheet does not write @import/ },
  {
    what: 'an at-rule outside the allow-list that carries a prefix',
    line: '@-webkit-media (min-width: 600px) { .ui-x { color: var(--ink); } }',
    says: /This stylesheet does not write @-webkit-media/,
  },
  {
    what: 'a quoted string where CSS reads it as a file',
    line: '.ui-x { background-image: image-set("./arrow.svg" 2x); }',
    says: /A quoted string \("\.\/arrow\.svg"\)/,
  },
  { what: 'a family named in font-family', line: '.ui-x { font-family: Georgia, serif; }', says: /A hard-coded font \("georgia"\)/ },
  { what: 'a family named under a property written in capitals', line: '.ui-x { FONT-FAMILY: Georgia; }', says: /A hard-coded font \("georgia"\) is not allowed in "FONT-FAMILY"/ },
  { what: 'a font of the system', line: '.ui-x { font: caption; }', says: /A font of the system \(caption\)/ },
  { what: 'what env() falls back to', line: '.ui-x { color: env(x, red); }', says: /A raw colour \("red"\)/ },
  {
    what: 'a variable set to a family in one rule and to a token in another',
    line: '.ui-x { --ui-face: Arial; font-family: var(--ui-face); }\n.ui-x .title { --ui-face: var(--font-body); font-family: var(--ui-face); }',
    says: /A hard-coded font \("arial"\)/,
  },
];

describe('lintSheetCss', () => {
  beforeAll(() => {
    mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
    COPIES = mkdtempSync(join(ROOT, 'artifacts', 'lint-sheet-'));
  });

  afterAll(() => {
    rmSync(COPIES, { recursive: true, force: true });
  });

  it('reads every stylesheet under the themes and the parts from the disk, and reports nothing', () => {
    const found = onDisk();
    // The premise: the three the task names were read, so the check cannot pass on an empty folder. Sunlit's is a theme's.
    expect(found.map((one) => one.file)).toEqual(
      expect.arrayContaining(['src/site/themes/styles/base.css', 'src/site/themes/styles/sunlit.css', 'src/site/parts/parts.css']),
    );
    expect(found.find((one) => one.file === 'src/site/themes/styles/sunlit.css')?.theme).toBe(true);
    for (const { file, css, theme } of found) expect(lintSheetCss(css, theme), file).toEqual([]);
  });

  // Each rule of the second way is one test. It breaks the rule in a copy of every stylesheet on the disk, theme or not.
  for (const { what, line, says } of SHEET_RULES) {
    it(`refuses, in a known-bad copy of every stylesheet on the disk, ${what}`, () => {
      for (const { file, css, theme } of onDisk()) {
        const messages = sheet(knownBadCopy(file, css, line), theme);
        expect(messages.some((m) => says.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
      }
    });
  }

  it('refuses a font set outside a theme, in a known-bad copy of every stylesheet that is no theme’s', () => {
    for (const { file, css } of onDisk().filter((one) => !one.theme)) {
      for (const line of ['--font-display: "Comic Sans MS", serif;', '.ui-x { --font-body: Arial; }']) {
        const messages = sheet(knownBadCopy(file, css, line));
        expect(messages.some((m) => /This stylesheet does not set --font-(?:display|body)/.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
      }
    }
  });

  it('names a font family only in the two definitions of a theme’s stylesheet, and nowhere else', () => {
    const definitions = '[data-theme="sunlit"] { --font-display: "Fraunces", Georgia, serif; --font-body: "Inter", system-ui, sans-serif; }';
    // In a theme's stylesheet the two definitions may name a family, quoted or not.
    expect(sheet(definitions, true)).toEqual([]);
    // In any other stylesheet the same lines set a font, and are refused whatever their value.
    const refused = sheet(definitions);
    expect(refused.filter((m) => /This stylesheet does not set --font-(?:display|body)/.test(m))).toHaveLength(2);
    expect(refused.filter((m) => /A quoted string/.test(m))).toHaveLength(2);
    // Nowhere else in a theme's stylesheet: not in a rule, not through another variable, and not for a file or a colour.
    for (const [css, message] of [
      ['.ui-x { font-family: Georgia, serif; }', /A hard-coded font \("georgia"\)/],
      ['.ui-x { font-family: "Georgia"; }', /A hard-coded font \("Georgia"\)/],
      ['.ui-x { --ui-face: Arial; font-family: var(--ui-face); }', /A hard-coded font \("arial"\)/],
      ['--ui-face: "Georgia";\n.ui-x { font-family: var(--ui-face); }', /A quoted string \("Georgia"\) is not allowed in "--ui-face"/],
      ['--font-display: url(./fraunces.woff2);', /url\(\) is not allowed/],
      ['--font-display: #fff, serif;', /A raw colour \("#fff"\)/],
      ['--font-display: var(--nope), serif;', /An unknown token \(--nope\)/],
    ] as [string, RegExp][]) {
      expect(sheet(css, true).some((m) => message.test(m)), css).toBe(true);
    }
  });

  it('refuses, in a stylesheet that is no layout’s, every line a layout’s is refused for', () => {
    for (const { notOfASheet, refused, accepted } of CLOSED) {
      // The name of an animation is a layout's alone: a stylesheet that is no layout's has no prefix of its own.
      if (notOfASheet) continue;
      for (const [css, message] of refused) expect(sheet(css).some((m) => message.test(m)), css).toBe(true);
      for (const css of accepted) expect(sheet(css), css).toEqual([]);
    }
  });
});
```

`tests/unit/bands.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { resolveBands } from '../../src/site/contract/bands';
import type { Band } from '../../src/site/contract/section';

describe('resolveBands', () => {
  it('keeps every band that differs from the one above', () => {
    expect(resolveBands(['page', 'tint', 'page', 'dark', 'surface'])).toEqual(['page', 'tint', 'page', 'dark', 'surface']);
  });

  it('sends the second of two equal bands back to the page background, unless both are the page background', () => {
    const input: Band[] = ['tint', 'tint', 'dark', 'dark', 'surface', 'surface', 'page', 'page'];
    expect(resolveBands(input)).toEqual(['tint', 'page', 'dark', 'page', 'surface', 'page', 'page', 'page']);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/lint.test.ts tests/unit/bands.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the implementation**

The code is Appendix E.2 for `lint.ts` and `bands.ts`, and E.3 for `catalog.ts`. `section.ts` of E.1 came with Task 1.6. `lint.ts` uses `postcss` to read the stylesheet.

- [ ] **Step 4: Run and see them pass**

Run: `npx vitest run tests/unit/lint.test.ts tests/unit/bands.test.ts`
Expected: PASS, 56 tests. Fifty-four are the stylesheet check: two for what it accepts, the seven it refused from the start, fifteen kinds of known-bad example it refuses as well, six of them beside the lines that must still pass, seven faults a run found it passing, one that holds what must still pass, and twenty-two for the second way into the check.

- [ ] **Step 5: Commit**

```bash
git add src/site/contract tests/unit/lint.test.ts tests/unit/bands.test.ts
git commit -m "Task 1.7: catalog, lint and band rhythm"
```

### Task 1.8: The renderer and the first layout

**Files:**
- Create: `src/site/generator/render.tsx`
- Create: `src/site/spec/fixtures.ts`
- Create: `src/site/sections/faq/1/index.tsx`, `src/site/sections/faq/1/style.css`, `src/site/sections/faq/1/meta.ts`
- Create: `tests/fixtures/seed.ts`
- Test: `tests/unit/render.test.ts`

**Needs:** Task 1.7.
**Produces:** `isSample(ctx, sectionId, path, value)`, `BandContext`; `RenderInput`, `renderSection(input, section)`, `renderBody(input)`; `FixtureSize`, `buildFixtureContent(design, size)`.

The FAQ layout here is the worked example for all 150 layouts. Its full code is in Appendix E.4. Build every other layout the same way.

- [ ] **Step 1: Write the failing test**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { h } from 'preact';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { lintLayoutCss } from '../../src/site/contract/lint';
import type { LayoutComponent, LayoutMeta, LayoutProps } from '../../src/site/contract/section';
import { renderBody, renderSection } from '../../src/site/generator/render';
import { SECTION_TYPES } from '../../src/site/spec/design';
import type { Design } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';

const ctx = { mode: 'export' as const, href: (target: string) => target, photoSrc: (id: string, s: string, w: number) => `${id}-${s}-${w}.webp`, placeholderSrc: (s: string, w: number) => `placeholder-${s}-${w}.webp` };
const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'faq', type: 'faq', layout: 1 }] };

describe('renderSection', () => {
  it('renders a layout with its content', () => {
    const content = buildFixtureContent(design, 'default');
    const html = renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
    expect(html).toMatch(/^<section id="faq" class="s-faq-1 /);
    expect(html).toContain('data-band="page"');
    expect((html.match(/<details/g) ?? []).length).toBe(3);
  });

  it('throws for a layout that does not exist, instead of skipping it', () => {
    const content = buildFixtureContent(design, 'default');
    expect(() => renderSection({ design, content, mode: 'export', ctx }, { id: 'faq', type: 'faq', layout: 9 })).toThrow(/faq-9/);
  });

  it('marks a marketing line that still shows its example', () => {
    const examples = buildFixtureContent(design, 'default');
    const html = renderSection({ design, content: examples, mode: 'export', ctx, examples }, design.sections[0]!);
    expect(html).toMatch(/<h2 id="faq-heading"[^>]* data-sample/);
  });

  it('marks nothing once the line is the client’s own', () => {
    const examples = buildFixtureContent(design, 'default');
    const content = buildFixtureContent(design, 'default');
    (content.sections['faq'] as { heading: string }).heading = 'Our own heading';
    const html = renderSection({ design, content, mode: 'export', ctx, examples }, design.sections[0]!);
    expect(html).not.toContain('data-sample');
  });
});

describe('renderBody', () => {
  it('writes the header, then the other sections in order, then the footer', () => {
    // The catalog is asked for this layout, and not counted: Task 1.9 adds five layouts to it.
    expect(LAYOUTS.has('faq-1')).toBe(true);
    const content = buildFixtureContent(design, 'default');
    const html = renderBody({ design, content, mode: 'export', ctx });
    expect(html).toContain('<main id="main">');
    expect(html.indexOf('id="main"')).toBeLessThan(html.indexOf('id="faq"'));
  });
});

describe('what a visitor typed', () => {
  it('is written as text, never as markup', () => {
    // The special size holds, in every text, the characters that end a tag and an attribute.
    const html = renderSection({ design, content: buildFixtureContent(design, 'special'), mode: 'export', ctx }, design.sections[0]!);
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('</script>');
    expect(html).toContain('&lt;b>');
  });
});

describe('the stylesheet of faq-1', () => {
  it('uses tokens only, as the stylesheet check reads it', () => {
    expect(lintLayoutCss(LAYOUTS.get('faq-1')!.css, 'faq', 1)).toEqual([]);
  });
});

describe('the fixture content', () => {
  // Every section type once, so that every rule is reached.
  const whole: Design = { ...design, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })) };
  it('has nothing wrong with it in each of its five sizes', () => {
    for (const size of ['default', 'long', 'min', 'many', 'special'] as const) {
      expect(validateContent(buildFixtureContent(whole, size), whole), size).toEqual([]);
    }
  });
});

describe('a link whose target a visitor typed', () => {
  // faq-1 writes no link, so the catalog is lent a layout that does, for this group alone. It writes the links of
  // the site's social networks inside an address block, each with its words as a title before its address, and goes
  // to a section through the context, as every layout does (E.1).
  const key = 'footer-9';
  const before = LAYOUTS.get(key);
  const meta: LayoutMeta = { type: 'footer', layout: 9, name: 'Links of a test', description: 'Writes the links of the site as a link each.', band: 'dark', behaviours: [], slots: [], density: 'many' };
  const links = ({ site, ctx: context }: LayoutProps) =>
    h('address', {}, h('ul', {}, site.social?.map((link) => h('li', { key: link.label }, h('a', { title: link.label, href: link.url.startsWith('#') ? context.href(link.url) : link.url }, link.label)))));
  beforeAll(() => LAYOUTS.set(key, { default: links, meta, css: '' }));
  afterAll(() => {
    if (before) LAYOUTS.set(key, before);
    else LAYOUTS.delete(key);
  });

  const page: Design = { ...design, sections: [{ id: 'footer', type: 'footer', layout: 9 }] };
  /** The footer with these links, each the address of its link and its words, as one context writes it. */
  const written = (urls: string[], context = ctx): string => {
    const content = buildFixtureContent(page, 'default');
    content.site.social = urls.map((url) => ({ label: url, url }));
    return renderSection({ design: page, content, mode: 'export', ctx: context }, page.sections[0]!);
  };
  /** What the list of these links is when each is a link, and when each is only its words. */
  const list = (urls: string[], linked: boolean): string => `<ul>${urls.map((url) => `<li>${linked ? `<a title="${url}" href="${url}">${url}</a>` : url}</li>`).join('')}</ul>`;
  /** Every link the HTML opens. "<address>" is no link. */
  const linksIn = (html: string): string[] => html.match(/<a[\s/>]/g) ?? [];
  /** Runs `body` with another layout in the place of the lent one, and puts the lent one back, whatever comes of it. */
  const instead = (layout: LayoutComponent, body: () => void): void => {
    const lent = LAYOUTS.get(key)!;
    try {
      LAYOUTS.set(key, { ...lent, default: layout });
      body();
    } finally {
      LAYOUTS.set(key, lent);
    }
  };

  it('is written as text, and not as a link, unless it is one of the four places a link may go, or an address the context gives', () => {
    const refused = ['javascript:alert(1)', '../admin', ' javascript:alert(1) ', 'java\tscript:alert(1)', 'data:text/html,x', '//evil.example/', 'JAVAscript:alert(1)'];
    const html = written(refused);
    expect(html).toContain(list(refused, false));
    expect(linksIn(html)).toEqual([]);
    // A double quote inside the target is an entity in the HTML, and the target is still refused. A ">" is written
    // as it is, and does not end the tag: the address after it is still read.
    const marked = written(['javascript:alert("x")', 'javascript:alert(<x>)']);
    expect(marked).toContain('<ul><li>javascript:alert(&quot;x&quot;)</li><li>javascript:alert(&lt;x>)</li></ul>');
    expect(linksIn(marked)).toEqual([]);

    // A section of the page, a phone number, an email address and a web address stay links: trimmed, and in capitals.
    const kept = ['#contact', 'tel:+1 (555) 010-2030', 'mailto:hello@northside.example', 'https://example.com/', ' https://example.com/ ', 'HTTPS://EXAMPLE.COM/x'];
    expect(written(kept)).toContain(list(kept, true));

    // So does the address the context gives, for a section of the page and for a page of the site. A legal page sits
    // one folder down (Task 1.15): there the context's address for a section is "../#footer".
    const folder = { ...ctx, href: (target: string) => `../${target.replace(/^\//, '')}` };
    expect(written(['#footer', '../privacy/'], folder)).toContain('<ul><li><a title="#footer" href="../#footer">#footer</a></li><li><a title="../privacy/" href="../privacy/">../privacy/</a></li></ul>');
    // An address the context gives for neither is still not a link.
    expect(written(['#contact'], folder)).toContain('<li>#contact</li>');
    expect(linksIn(written(['#contact'], folder))).toEqual([]);

    // A link inside a link is taken out alone, and the link around it stays.
    const around = ({ site }: LayoutProps) => h('a', { href: 'https://example.com/' }, site.social?.map((link) => h('a', { href: link.url }, link.label)));
    instead(around, () => expect(written(['javascript:alert(1)'])).toContain('<a href="https://example.com/">javascript:alert(1)</a>'));
    // An anchor with no address is left alone, and an element whose name starts with "a" is no link and hides none.
    const mixed = ({ site }: LayoutProps) =>
      h('p', {}, h('a', { id: 'top' }, 'no address'), site.social?.map((link) => h('a', { href: link.url }, 'before', h('abbr', { title: 'A' }, link.label), 'after')));
    instead(mixed, () => expect(written(['javascript:alert(1)'])).toContain('<p><a id="top">no address</a>before<abbr title="A">javascript:alert(1)</abbr>after</p>'));
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/render.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the layout, then the renderer**

The layout's three files are in Appendix E.4, the fixture builder (`src/site/spec/fixtures.ts`, which no earlier task makes) is in Appendix B.5, and the renderer is in Appendix F.1.

The renderer also holds the rule for a link whose target a visitor typed, which F.1 gives after its code: such a target is a link only when it is one of the four places a link may go, or an address the context gives. The test proves it both ways, with `javascript:alert(1)` and `../admin` written as text and not as a link. It holds three rules every layout is built under as well: what a visitor typed is written as text and never as markup, the stylesheet of `faq-1` uses tokens only, and the fixture content has nothing wrong with it in each of its five sizes.

`tests/fixtures/seed.ts` names the layouts of Task 1.9, so it is made here and nothing calls it before Task 1.10:

```ts
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';

/** A design made only of the layouts that exist, in the order header, hero, middle, contact, footer. */
export function seed(
  size: FixtureSize = 'default',
  sections: SectionType[] = ['header', 'hero', 'faq', 'contact', 'footer'],
) {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: sections.map((type) => ({ id: type, type, layout: 1 })),
  };
  return { design, content: buildFixtureContent(design, size), examples: buildFixtureContent(design, 'default') };
}
```

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/render.test.ts`
Expected: PASS, 9 tests.

The five above, and one for each rule of the task: what a visitor typed is text and never markup, the stylesheet of `faq-1` uses tokens only, the fixture content has nothing wrong with it in its five sizes, and a link whose target a visitor typed goes only where a link may go.

- [ ] **Step 5: Commit**

```bash
git add src/site tests/fixtures/seed.ts tests/unit/render.test.ts
git commit -m "Task 1.8: the renderer and the first layout"
```

### Task 1.9: The other reference layouts, and the contract test for every layout

**Files:**
- Create: `src/site/sections/header/1/*`, `src/site/sections/hero/1/*`, `src/site/sections/contact/1/*`, `src/site/sections/footer/1/*`, `src/site/sections/faq/2/*`
- Test: `tests/unit/contract.test.ts`

**Needs:** Task 1.8.
**Produces:** the six reference layouts `header-1`, `hero-1`, `faq-1`, `faq-2`, `contact-1`, `footer-1`, which every later test is built on.

Each layout is built exactly like Appendix E.4. What each one contains:

| Layout | Name | Band | Behaviours | What it must contain |
|---|---|---|---|---|
| `header-1` | Sticky bar with a pill menu | `page` | `nav` | A `<header data-nav>`: the layout gives `data-nav` to `Section`. The logo if the site has one, else the business name in the heading font. Links for every section that has a navigation label, read from `LayoutProps.design`. A button to the first `contact` section, or to `tel:` when there is none. A `data-nav-toggle` button with the text "Menu", and a `data-nav-panel` holding the same links. The announcement line above, when there is one |
| `hero-1` | Text beside a photo | `page` | `action-bar` | A two-column grid. Left: the small label, the `h1`, the sentence under it, two buttons, up to three facts. Right: the photo slot `photo`, with `hero-phone` below 880px and `hero-tall` from 880px |
| `faq-2` | Two columns, heading stays in view | `surface` | `reveal` | Left: the heading, which stays in view from 900px. An FAQ has no small label and no sentence under its heading (Appendix B.1), so none is written. Right: the same expand/collapse list as `faq-1` |
| `contact-1` | Dark band with a form card | `dark` | `form`, `action-bar` | Left: the heading, the numbered steps when there are any, and phone, email and hours from the site. Right: a white card with the form of Appendix E.6 |
| `footer-1` | Three columns | `dark` | none | The business name and tagline, the links, the contact details, the social links when the site has them, and the copyright line with the year. A footer that asks for the `dark` band gets the deeper colour |

- [ ] **Step 1: Write the failing test**

`tests/unit/contract.test.ts`. It runs on every layout that exists, so it grows with the library and nothing extra is needed for the other 145.

```ts
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import { lintLayoutCss } from '../../src/site/contract/lint';
import { renderSection } from '../../src/site/generator/render';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { sampleMarks } from '../../src/site/spec/samples';
import { iconSymbols } from '../../src/site/icons';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import type { Content } from '../../src/site/spec/content';
import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';
import type { RenderContext } from '../../src/site/contract/section';

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const count = (html: string, tag: string) => (html.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;
const render1 = (type: SectionType, layout: number, size: 'default' | 'long' | 'min' | 'many', withExamples = false) => {
  const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: type, type, layout }] };
  const content = buildFixtureContent(design, size);
  const examples = buildFixtureContent(design, 'default');
  return renderSection({ design, content, mode: 'export', ctx, examples: withExamples ? examples : undefined }, design.sections[0]!);
};

/** A rule for one text that nothing requires: what a visitor may leave empty. */
const isAnOptionalText = (rule: FieldRule): boolean => !rule.required && ['text', 'long', 'url', 'target', 'email'].includes(rule.type);

/**
 * The default wording of a page with every optional text of a layout set to `text`: in its section and in the site,
 * each one where its rule reaches it, inside the items of a list too. `undefined` takes each one out altogether.
 * `validateContent` counts the two as the same thing (B.3): an optional text that is blank is missing.
 */
function withOptionalTexts(design: Design, text: string | undefined): Content {
  const content = buildFixtureContent(design, 'default');
  const set = (root: unknown, rules: readonly FieldRule[]): void => {
    for (const rule of rules.filter(isAnOptionalText)) {
      for (const { where } of expand(root, rule.path)) {
        const keys = where.split('.');
        const holder = keys.slice(0, -1).reduce((at: Record<string, unknown>, key) => at[key] as Record<string, unknown>, root as Record<string, unknown>);
        if (text === undefined) delete holder[keys.at(-1)!];
        else holder[keys.at(-1)!] = text;
      }
    }
  };
  set(content.site, SITE_RULES);
  set(content.sections[design.sections[0]!.id], SECTION_RULES[design.sections[0]!.type].fields);
  return content;
}

/** The six layouts of Task 1.9, which every later test is built on. */
const REFERENCE_LAYOUTS = ['contact-1', 'faq-1', 'faq-2', 'footer-1', 'header-1', 'hero-1'];

/**
 * Every layout folder on the disk, as the catalog keys it: `src/site/sections/<type>/<n>/index.tsx` is "<type>-<n>". It is
 * read from the disk again, not from the catalog, so that the catalog can be held to it.
 */
const layoutsOnDisk = (): string[] =>
  SECTION_TYPES.flatMap((type) => {
    const folder = `src/site/sections/${type}`;
    return existsSync(folder) ? readdirSync(folder).filter((n) => /^\d+$/.test(n) && existsSync(`${folder}/${n}/index.tsx`)).map((n) => `${type}-${n}`) : [];
  });

/**
 * What is wrong with the keys of the catalog against the layout folders on the disk. The catalog is held to what exists,
 * in both directions, and to the six reference layouts: nothing else is typed by hand, so Task 2.2 adds its 144 layouts
 * without touching this. Nothing wrong gives an empty list.
 */
function catalogFaults(keys: readonly string[], folders: readonly string[]): string[] {
  const wrong: string[] = [];
  const noKey = folders.filter((key) => !keys.includes(key));
  if (noKey.length > 0) wrong.push(`layout folders on the disk that the catalog does not list: ${noKey.join(', ')}`);
  const noFolder = keys.filter((key) => !folders.includes(key));
  if (noFolder.length > 0) wrong.push(`layouts the catalog lists with no folder on the disk: ${noFolder.join(', ')}`);
  const missing = REFERENCE_LAYOUTS.filter((key) => !keys.includes(key));
  if (missing.length > 0) wrong.push(`reference layouts that the catalog does not list: ${missing.join(', ')}`);
  return wrong;
}

describe('every layout obeys the contract', () => {
  for (const [key, mod] of LAYOUTS) {
    const type = mod.meta.type;
    const n = mod.meta.layout;
    describe(`${key}: ${mod.meta.name}`, () => {
      it('has a meta that matches its folder, and a stylesheet that uses tokens only', () => {
        expect(key).toBe(`${type}-${n}`);
        expect(mod.meta.name.length).toBeLessThanOrEqual(40);
        expect(mod.meta.description.length).toBeLessThanOrEqual(90);
        expect(lintLayoutCss(mod.css, type, n)).toEqual([]);
        expect(layoutCss(type, n)).toBe(mod.css);
      });

      for (const size of ['default', 'long', 'min', 'many'] as const) {
        it(`renders with ${size} content`, () => {
          const html = render1(type, n, size);
          const root = type === 'header' ? 'header' : type === 'footer' ? 'footer' : 'section';
          expect(html.startsWith(`<${root} id="${type}" class="s-${type}-${n} `)).toBe(true);
          expect(html.endsWith(`</${root}>`)).toBe(true);
        });
      }

      it('writes the right number of headings', () => {
        const html = render1(type, n, 'default');
        const h1 = count(html, 'h1');
        const h2 = count(html, 'h2');
        if (type === 'hero') expect([h1, h2]).toEqual([1, 0]);
        else if (type === 'header' || type === 'footer') expect(h1 + h2).toBe(0);
        else expect([h1, h2]).toEqual([0, 1]);
      });

      it('marks every marketing line that still shows its example', () => {
        const html = render1(type, n, 'default', true);
        // Every marketing rule, the way sampleMarks reads them (B.4): each item of a list by its own path, such as
        // "items.0.description", each nested field, and the rules of the site. Each one is asked for its own line.
        const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: type, type, layout: n }] };
        const content = buildFixtureContent(design, 'default');
        const marks = sampleMarks(content, content, design);
        expect(marks.length).toBeGreaterThan(0);
        for (const { sectionId, path, text } of marks) {
          // Every time the example opens a text of the page, that text is on an element that carries the mark.
          const shown = html.split(`>${text}`).length - 1;
          const marked = html.split(new RegExp(` data-sample[^>]*>${escapeRegExp(text)}`)).length - 1;
          expect(marked, `${sectionId}.${path}: ${shown - marked} of ${shown} times on the page without the mark`).toBe(shown);
          // A line of this section at a plain path is drawn: with content of the default size, a layout leaves none out.
          if (sectionId === type && !/[.*]/.test(path)) expect(html, path).toMatch(new RegExp(` data-sample[^>]*>${escapeRegExp(text)}`));
        }
      });

      it('uses only icons that exist, and no emoji as an icon', () => {
        const html = render1(type, n, 'default');
        const used = [...html.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!);
        for (const name of used) expect(iconSymbols([name]), name).toContain(`id="i-${name}"`);
        expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      });
    });
  }
});

describe('the reference set', () => {
  it('lists the layouts that are on the disk, and the six reference layouts among them', () => {
    expect(catalogFaults([...LAYOUTS.keys()], layoutsOnDisk())).toEqual([]);
  });

  it('and the reading says each fault it is given', () => {
    // A layout put into the catalog by hand, with no folder. A folder the catalog leaves out. A reference layout gone.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], REFERENCE_LAYOUTS)).toEqual(['layouts the catalog lists with no folder on the disk: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS, [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual(['layout folders on the disk that the catalog does not list: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS.slice(0, -1), REFERENCE_LAYOUTS.slice(0, -1))).toEqual(['reference layouts that the catalog does not list: hero-1']);
    // With one layout more on both sides, nothing is wrong: six layouts or 150.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual([]);
  });

  it('gives a layout the whole design: the header lists the sections that have a navigation label, and its button goes to the first contact section', () => {
    const header: SectionInstance = { id: 'header', type: 'header', layout: 1 };
    const design: Design = {
      v: 1,
      theme: 'sunlit',
      colours: { preset: 'teal-sun' },
      sections: [
        header,
        { id: 'hero', type: 'hero', layout: 1 },
        { id: 'offers', type: 'offers', layout: 1 },
        { id: 'faq', type: 'faq', layout: 2 },
        { id: 'ask', type: 'contact', layout: 1 },
        { id: 'footer', type: 'footer', layout: 1 },
      ],
    };
    const html = renderSection({ design, content: buildFixtureContent(design), mode: 'export', ctx }, header);
    // The menu is written twice, in the bar and in the panel. The hero and the footer have no navigation label.
    expect([...new Set([...html.matchAll(/<li><a href="#([\w-]+)">/g)].map((m) => m[1]!))]).toEqual(['offers', 'faq', 'ask']);
    expect(html).toMatch(/<a class="ui-btn ui-btn-primary[^"]*" href="#ask">Get a quote<\/a>/);
    expect(html).toMatch(/^<header[^>]*\sdata-nav[\s>]/);
  });

  it('writes no link to a section by hand: for a page in a folder, every layout goes through the context', () => {
    // A legal page sits one folder down (Task 1.15). There a link to a section of the home page is "../#contact",
    // and a bare "#contact" goes nowhere. This context answers differently from its target, so a link that a layout
    // writes by hand is seen. The page holds a section of every type that has a layout, so a header and a footer
    // have sections to list.
    const folder: RenderContext = { ...ctx, href: (target) => `../${target.replace(/^\//, '')}` };
    const types = SECTION_TYPES.filter((type) => [...LAYOUTS.values()].some((mod) => mod.meta.type === type));
    const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: types.map((type) => ({ id: type, type, layout: 1 })) };
    const written = (page: Design, type: SectionType, size: 'default' | 'long' | 'min' | 'many' | 'special'): string =>
      renderSection({ design: page, content: buildFixtureContent(page, size), mode: 'export', ctx: folder }, page.sections.find((section) => section.type === type)!);
    // Every layout with every wording it can have, and with the least: a footer with links of its own does not list the sections.
    const bare = [...LAYOUTS.values()].flatMap((mod) =>
      (['default', 'long', 'min', 'many', 'special'] as const).flatMap((size) => {
        const page: Design = { ...design, sections: design.sections.map((section) => (section.type === mod.meta.type ? { ...section, layout: mod.meta.layout } : section)) };
        return [...written(page, mod.meta.type, size).matchAll(/<a\b[^>]*\shref="(#[^"]*)"/g)].map((m) => `${mod.meta.type}-${mod.meta.layout}, ${size}: href="${m[1]}"`);
      }),
    );
    // The first one on its own, so that a failure says at once which layout wrote a link by hand.
    expect(bare[0]).toBeUndefined();
    expect(bare).toEqual([]);
    // So that this does not pass by finding no link: the header and the footer list the sections, and each link goes to the home page.
    for (const type of ['header', 'footer'] as const) {
      const listed = [...written(design, type, 'min').matchAll(/<li><a href="([^"]*)">/g)].map((m) => m[1]!);
      expect(listed.length, type).toBeGreaterThan(0);
      expect(listed.filter((href) => !/^\.\.\/#[\w-]+$/.test(href)), type).toEqual([]);
    }
  });

  it('leaves out an optional text that is blank, as one that is not there', () => {
    // Issue #67. Nothing requires an optional text, so one that is blank passes the validator, and it counts as
    // missing (B.3). Blank is empty, only spaces, or made only of characters a reader cannot see. A layout asks
    // `shown` from the parts wherever it decides to draw an optional text (E.4), so the page is the same for a blank
    // text as for one that was never typed. Every optional text of every layout is asked for: in its section and in
    // the site, and inside the items of a list.
    const held: string[] = [];
    const drawn: string[] = [];
    for (const [key, mod] of LAYOUTS) {
      const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
      const page = (text: string | undefined): string =>
        renderSection({ design, content: withOptionalTexts(design, text), mode: 'export', ctx }, design.sections[0]!);
      const notThere = page(undefined);
      // With its wording, a layout draws at least one of those texts. One that draws none has nothing to be held to here.
      if (render1(mod.meta.type, mod.meta.layout, 'default') === notThere) continue;
      held.push(key);
      for (const blank of ['', '   ', '\u200B']) if (page(blank) !== notThere) drawn.push(`${key}, blank as ${JSON.stringify(blank)}`);
    }
    // Every layout that draws one, each said, so that a failure reports all of them.
    expect(drawn, 'layouts that draw an optional text which is blank').toEqual([]);
    // So that this does not pass by holding no layout.
    expect(held.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/contract.test.ts`
Expected: FAIL on "lists the layouts that are on the disk, and the six reference layouts among them", with only `faq-1` on the disk: the catalog lists it and nothing else, and the other five reference layouts are missing. The test of the whole design fails too, because there is no header yet, and so does the test for a page in a folder, because there is no header and no footer, and so does the test of an optional text that is blank, because an FAQ has none and there is no other layout yet to hold to it. The eight tests of `faq-1` pass.

- [ ] **Step 3: Build the five layouts**

Follow Appendix E.4 for the shape of the files and for its rule on an optional text: where a layout decides to draw one, it asks `shown` from the parts, so that a text which is blank is left out as one that is not there. Follow Appendix E.6 for the form markup in `contact-1`.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/contract.test.ts`
Expected: PASS, 53 tests: eight for each of the six layouts, and five for the set: one that shows the catalog lists the layout folders on the disk and the six reference layouts among them, one that shows that reading says each fault it is given, one that shows a layout is given the whole design, one that shows no link to a section is written by hand, and one that shows an optional text that is blank is left out as one that is not there.

- [ ] **Step 5: Commit**

```bash
git add src/site/sections tests/unit/contract.test.ts
git commit -m "Task 1.9: the reference layouts and the contract test"
```

### Task 1.10: The interactions and the client-site script

**Files:**
- Create: `src/site/behaviours/boot.js`, `nav.js`, `reveal.js`, `carousel.js`, `form.js`, `action-bar.js`
- Create: `src/site/generator/scripts.ts`
- Create: `tests/fixtures/pages/nav.html`, `reveal.html`, `carousel.html`, `form.html`, `action-bar.html`
- Create: `tests/helpers/page.ts`
- Modify: `eslint.config.js` (the globals of the five interactions, only as Step 3 says)
- Test: `tests/sweep/behaviours.spec.ts`

**Needs:** Task 1.9.
**Produces:** `buildClientScript(behaviours: Behaviour[]): string`, `INLINE_CLASS_SCRIPT`. The markup each interaction needs is in Appendix F.2.

The five files are plain JavaScript with no imports and no dependencies. They ship inside every client site that uses them. Each one finds its elements by `data-` attributes and does nothing when it finds none.

- [ ] **Step 1: Write the helper and the failing tests**

`tests/helpers/page.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type { Behaviour } from '../../src/site/contract/section';
import { createServer } from 'vite';

/**
 * The plan's own script builder. `scripts.ts` reads each interaction with `?raw`, which only Vite resolves, and the
 * loader of Playwright is not Vite. So the module is loaded through Vite, once for each worker, and never copied.
 */
let loading: Promise<typeof import('../../src/site/generator/scripts')> | undefined;
const builder = (): Promise<typeof import('../../src/site/generator/scripts')> =>
  (loading ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  }).then((vite) => vite.ssrLoadModule('/src/site/generator/scripts.ts') as Promise<typeof import('../../src/site/generator/scripts')>));

/** Opens a fixture page with the given interactions wired in, served from memory. `transform` changes the page before it is served. */
export async function openFixture(page: Page, name: string, behaviours: Behaviour[], respond?: () => Response, transform?: (html: string) => string) {
  const { buildClientScript } = await builder();
  const html = readFileSync(join('tests/fixtures/pages', `${name}.html`), 'utf8').replace(
    '/*__SCRIPT__*/',
    buildClientScript(behaviours),
  );
  await page.route('http://site.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/inquiry') {
      // A fetch `Response` is not what `fulfill` reads: it takes the status, the type and the text apart.
      const answer = await (respond ? respond() : new Response('{"ok":false}', { status: 502 }));
      return route.fulfill({ status: answer.status, contentType: 'application/json', body: await answer.text() });
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: transform ? transform(html) : html });
  });
  await page.goto('http://site.test/');
}
```

`tests/sweep/behaviours.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { openFixture } from '../helpers/page';

test('the menu opens, closes on Escape and gives focus back to its button', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  const toggle = page.getByRole('button', { name: 'Menu' });
  const panel = page.locator('[data-nav-panel]');
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('the header knows when it is scrolled and which link is current', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  const nav = page.locator('[data-nav]');
  await expect(nav).toHaveAttribute('data-scrolled', 'false');
  await page.evaluate(() => window.scrollTo(0, 20));
  await expect(nav).toHaveAttribute('data-scrolled', 'true');
  await page.locator('#b').scrollIntoViewIfNeeded();
  await expect(page.locator(`.ui-nav a[href="#b"]`).first()).toHaveAttribute('aria-current', 'true');
});

test('the page does not scroll behind an open menu', async ({ page }) => {
  await openFixture(page, 'nav', ['nav']);
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
});

test('reveal shows what is in view, and everything at once under reduced motion', async ({ page }) => {
  await openFixture(page, 'reveal', ['reveal']);
  await expect(page.locator('[data-reveal]').first()).toHaveClass(/is-in/);
  await expect(page.locator('[data-reveal]').last()).not.toHaveClass(/is-in/);
  await page.locator('[data-reveal]').last().scrollIntoViewIfNeeded();
  await expect(page.locator('[data-reveal]').last()).toHaveClass(/is-in/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const missing = await page.locator('[data-reveal]:not(.is-in)').count();
  expect(missing).toBe(0);
});

test('the carousel moves one item at a time and skips what is off screen', async ({ page }) => {
  await openFixture(page, 'carousel', ['carousel']);
  const carousel = page.locator('[data-carousel]');
  await expect(carousel).toHaveAttribute('data-index', '0');
  await page.locator('[data-carousel-next]').click();
  await expect(carousel).toHaveAttribute('data-index', '1');
  await expect(page.locator('[data-carousel-item]').first()).toHaveAttribute('inert', '');
  await page.locator('[data-carousel-prev]').click();
  await expect(carousel).toHaveAttribute('data-index', '0');
});

test('the form names a missing field and sends nothing', async ({ page }) => {
  let sent = 0;
  await openFixture(page, 'form', ['form'], () => {
    sent += 1;
    return Response.json({ ok: true, copySent: true });
  });
  await page.getByRole('button', { name: 'Send' }).click();
  // A form whose fields are invalid counts as `:invalid` itself in Chromium, so only its fields are read.
  expect(await page.evaluate(() => [...document.querySelectorAll('form :invalid')].map((e) => (e as HTMLElement).id))).toEqual(['name', 'email']);
  expect(sent).toBe(0);
});

test('the form promises a copy only when the server sent one', async ({ page }) => {
  let copySent = true;
  await openFixture(page, 'form', ['form'], () => Response.json({ ok: true, copySent }));
  const fill = async () => {
    await page.getByLabel('Name').fill('Jo');
    await page.getByLabel('Email').fill('jo@example.com');
    await page.getByRole('button', { name: 'Send' }).click();
  };
  await fill();
  await expect(page.locator('[data-form-success]')).toContainText('jo@example.com');
  await expect(page.locator('[data-form-success]')).toContainText('copy');
  copySent = false;
  await openFixture(page, 'form', ['form'], () => Response.json({ ok: true, copySent }));
  await fill();
  await expect(page.locator('[data-form-success]')).not.toContainText('copy');
});

test('the form falls back to the email program when sending fails, and can be used again', async ({ page }) => {
  await openFixture(page, 'form', ['form']);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('email program');
  expect(await page.getByRole('button', { name: 'Send' }).isDisabled()).toBe(false);
});

test('the note offers no call when the business gave no phone number', async ({ page }) => {
  await openFixture(page, 'form', ['form']);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('email program');
  await expect(page.locator('[data-form-note]')).not.toContainText('call');
});

test('the note gives the phone number when the business has one', async ({ page }) => {
  const withPhone = (html: string) => html.replace('data-email=', 'data-phone="416 555 0134" data-email=');
  await openFixture(page, 'form', ['form'], undefined, withPhone);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-form-note]')).toContainText('call us on 416 555 0134');
});

test('the action bar appears after the main button and hides at the form', async ({ page }) => {
  await openFixture(page, 'action-bar', ['action-bar']);
  const bar = page.locator('[data-action-bar]');
  await expect(bar).toBeHidden();
  // Centred, so that the button has left the screen. Scrolled "if needed", the middle only comes to the top of the
  // screen, the button stays on its edge, and the bar stays hidden.
  await page.locator('#middle').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(bar).toBeVisible();
  await page.locator('#form').scrollIntoViewIfNeeded();
  await expect(bar).toBeHidden();
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx playwright test --project=sweep tests/sweep/behaviours.spec.ts`
Expected: FAIL, 11 tests. Each says `Failed to load url /src/site/generator/scripts.ts`, because the helper loads that file through Vite and it does not exist yet.

- [ ] **Step 3: Write the fixture pages, the interactions and the script builder**

The five fixture pages are in Appendix F.3. The contract of each interaction is in Appendix F.2. `buildClientScript` puts `boot.js` first, then each requested interaction in the order of `BEHAVIOURS`, and wraps the lot in one IIFE, one file on a line after the other.

**How the sweep gets the script.** `src/site/generator/scripts.ts` reads each interaction with `?raw`. That is Vite's, and it stays: the builder is bundled by Vite, and nothing is copied. The loader of Playwright is not Vite. It does not read `?raw`: it loads a `.js?raw` file as code, and it cannot load the file at all when one is missing. So `tests/helpers/page.ts` never imports `scripts.ts` the plain way. It loads it through Vite, with `createServer` and `ssrLoadModule`, once for each worker. The sweep therefore calls the plan's own `buildClientScript`.

**Why the server opens no socket.** `createServer` is given `ws: false`. A Vite server in middleware mode opens its hot-reload socket on one fixed port, 24678, and each worker of Playwright starts its own server: every worker after the first fails to open it, and Vite prints `WebSocket server error: Port 24678 is already in use`, in red, on a run that passes. A server of another tree on the same machine takes that port too. Nothing in the sweep reads that socket, so it is not opened.

**`consent` at this point.** `BEHAVIOURS` (Appendix E.1) names `consent`, whose script Task 1.16 writes. There is no `consent.js` to import at Task 1.10, so `SOURCES` holds an empty string for it, and nothing asks for it.

**The lint reads the five interactions as code.** `npm run lint` is `eslint .`, and a flat config assumes no global, so each interaction fails with `no-undef` (`document`, `window`, `location`, `fetch`, `getComputedStyle`, `IntersectionObserver`) until the config names the globals of a browser page that it uses. `eslint.config.js` (Task 1.1, Step 4) names them for `src/site/behaviours/*.js`. Each is `readonly`, and the folder is given only the names its five files use: `no-undef` stays on, and a mistyped name is still reported. The report names each. Never make the lint pass by ignoring a script or by switching `no-undef` off.

- [ ] **Step 4: Run and see them pass**

Run: `npx playwright test --project=sweep tests/sweep/behaviours.spec.ts`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/site/behaviours src/site/generator/scripts.ts tests eslint.config.js
git commit -m "Task 1.10: the interactions and the client-site script"
```

### Task 1.11: The generator and the client-site Worker

**Files:**
- Create: `src/site/generator/project.ts`, `styles.ts`, `head.ts`, `photos.ts`, `guides.ts`, `src/site/emails/emails.ts`
- Create: `src/site/generator/worker/index.js.template`, `src/site/generator/worker/inquiry.js`, `src/site/generator/worker/wrangler.jsonc`, `src/site/generator/worker/_headers`, `src/site/generator/worker/robots.txt`, `src/site/generator/worker/sitemap.xml`, `src/site/generator/worker/gitignore` (the last five are the templates of G.4, which the generator reads as text)
- Create: `src/site/generator/check-site.mjs`
- Create: `src/site/generator/config/site.config.js.template`, `src/site/emails/emails.js.template`
- Create: `src/site/generator/guides/README.md`, `SETUP-GUIDE.md`, `HANDOFF.md`
- Create: `src/site/placeholders/index.ts`, `src/site/placeholders/placeholders.json`, `public/placeholders/*`, `scripts/make-placeholders.mjs`
- Create: `tests/fixtures/input.ts`, `tests/helpers/project.ts`
- Modify: `eslint.config.js` (the list of globals for `src/site/generator/worker/inquiry.js`, only as Step 5 says)
- Modify: `src/site/contract/catalog.ts` (gains `ALL_LAYOUT_CSS`, as F.5 gives it), `src/site/generator/render.tsx` (gains `PageSpec` and `renderDocument`, finished from the skeleton of F.4)
- Modify: `tests/unit/client-site-search-rules.test.ts`, `tests/unit/link-preview-picture.test.ts`, `tests/unit/generator-files-on-disk.test.ts` (the condition alone by which each reads a file under `src/site/` from the day it exists: a file is read when it holds the lines the test reads, and until then the plan’s text is)
- Test: `tests/generated/project.test.ts`, `tests/generated/worker.test.ts`

**Needs:** Task 1.10.
**Produces:** `ProjectFile`, `PhotoRendition`, `HandoffData`, `GenerateInput`, `generateProject(input): Promise<ProjectFile[]>`, `PLACEHOLDERS`, `isPlaceholder(bytes)`, `placeholderName(shapeId, width)`, `emails({ roles, content, samples })`.

**The generator works out the title and the description of the home page in this task**, as G.2 gives both. Their lines are Task 1.11's own and carry no marker for a later task (G.2, at its head): the title in the kit's form when the client gave the parts, and never over 60 characters; the description, the first line of the client's own that is 70 to 160 characters, and none when there is not one. They cannot wait for Task 1.15, because the test of the head below reads both. Task 1.15 adds the legal pages and holds every page to the same rules (K.1).

- [ ] **Step 1: Write the helpers**

`tests/helpers/project.ts`:

```ts
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ProjectFile } from '../../src/site/generator/project';

export type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };

/** Writes a project to a folder, exactly as it would be unzipped. */
export function writeProject(dir: string, files: ProjectFile[]): string {
  for (const file of files) {
    mkdirSync(dirname(join(dir, file.path)), { recursive: true });
    writeFileSync(join(dir, file.path), file.data);
  }
  return dir;
}

/** Loads the generated Worker in Node, from a private folder that Node treats as ES modules. */
export async function loadWorker(files: ProjectFile[]): Promise<Worker> {
  const dir = mkdtempSync(join(tmpdir(), 'wc-worker-'));
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeProject(dir, files.filter((f) => f.path === 'site.config.js' || f.path.startsWith('src/')));
  // Node loads a module written with import and export through require as well, from Node 22.12. A dynamic import made
  // with `new Function` has no import callback under the test runner, so no Worker test could run.
  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default as Worker;
}

export const bytesOf = (data: string | Uint8Array): number => (typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength);
export const textOf = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data));
```

`tests/fixtures/input.ts`:

```ts
import { readFileSync } from 'node:fs';
import type { GenerateInput } from '../../src/site/generator/project';
import { seed } from './seed';

/** A valid 1 by 1 WebP, used wherever a test needs a real photo. */
export const TEST_WEBP = Uint8Array.from(
  atob('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'),
  (c) => c.charCodeAt(0),
);

export const HERO_SHAPES = [
  ['hero-phone', 640], ['hero-phone', 750], ['hero-phone', 960],
  ['hero-tall', 640], ['hero-tall', 960], ['hero-tall', 1280],
] as const;
/** The logo of every wording but the smallest (B.5 gives it the id `p-logo-0`), at the one width of its shape (E.1). */
export const LOGO = { photoId: 'p-logo-0', shapeId: 'avatar', width: 160 } as const;

export function projectInput(size: 'default' | 'long' | 'min' | 'many' | 'special' = 'default'): GenerateInput {
  const { design, content, examples } = seed(size);
  return {
    design,
    content,
    examples,
    slug: 'northside-home-services',
    domain: 'https://northside.example',
    timeZone: 'America/Toronto',
    assets: { read: async (path) => new Uint8Array(readFileSync(path)) },
    // A rendition for every photo the wording names, so that a finished design ships no placeholder.
    renditions: [...HERO_SHAPES.map(([shapeId, width]) => ({ photoId: 'p-photo-0', shapeId, width, data: TEST_WEBP })), { ...LOGO, data: TEST_WEBP }],
    handoff: {
      libraryVersion: 'test',
      createdAt: '2026-11-24T12:00:00.000Z',
      version: 3,
      approvedAt: '2026-11-24T13:00:00.000Z',
      contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Home Services', town: 'Northside' },
      conversation: [{ author: 'client', body: 'Can the hero photo be on the left?', createdAt: '2026-11-24T12:30:00.000Z' }],
    },
  };
}
```

- [ ] **Step 2: Write the failing tests**

`tests/generated/project.test.ts`:

```ts
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput, TEST_WEBP } from '../fixtures/input';
import { bytesOf, textOf, writeProject } from '../helpers/project';

const paths = (files: ProjectFile[]) => files.map((f) => f.path).sort();
const text = (files: ProjectFile[], path: string) => textOf(files.find((f) => f.path === path)!.data);
const size = (files: ProjectFile[], path: string) => bytesOf(files.find((f) => f.path === path)!.data);
const files = await generateProject(projectInput());
let dir = '';
beforeAll(() => { dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-project-')), files); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('generateProject', () => {
  it('gives the same design the same files every time', async () => {
    const again = await generateProject(projectInput());
    expect(paths(again)).toEqual(paths(files));
    for (const a of again) expect(Buffer.from(a.data).equals(Buffer.from(files.find((b) => b.path === a.path)!.data))).toBe(true);
  });

  it('writes exactly the files of Appendix G.1', () => {
    expect(paths(files)).toEqual([
      '.gitignore', 'HANDOFF.md', 'README.md', 'SETUP-GUIDE.md', 'check-site.mjs', 'site.config.js', 'wrangler.jsonc',
      'public/_headers', 'public/favicon.svg', 'public/fonts/fraunces/LICENSE',
      'public/fonts/fraunces/fraunces-latin-wght-normal.woff2', 'public/fonts/inter/LICENSE',
      'public/fonts/inter/inter-latin-wght-normal.woff2', 'public/images/p-logo-0-avatar-160.webp',
      'public/images/p-photo-0-hero-phone-640.webp',
      'public/images/p-photo-0-hero-phone-750.webp', 'public/images/p-photo-0-hero-phone-960.webp',
      'public/images/p-photo-0-hero-tall-640.webp', 'public/images/p-photo-0-hero-tall-960.webp',
      'public/images/p-photo-0-hero-tall-1280.webp', 'public/index.html', 'public/robots.txt', 'public/script.js',
      'public/styles.css', 'public/sitemap.xml', 'src/emails.js', 'src/index.js', 'src/inquiry.js',
    ].sort());
  });

  it('names the link-preview picture in the page, and ships it, only when one was drawn', async () => {
    const tags = [
      '<meta property="og:image" content="https://northside.example/og.jpg" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta property="og:image:alt" content="Northside Home Services" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    ];
    // A few bytes stand in for the picture the owner's browser draws.
    const drawn = await generateProject({ ...projectInput(), ogImage: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    expect(paths(drawn)).toContain('public/og.jpg');
    for (const tag of tags) expect(text(drawn, 'public/index.html')).toContain(tag);
    // No picture drawn: no file, and none of the tags.
    const bare = await generateProject(projectInput());
    expect(paths(bare)).not.toContain('public/og.jpg');
    for (const tag of tags) expect(text(bare, 'public/index.html')).not.toContain(tag);
  });

  it('writes what the visitor typed into the head of a page as text, never as markup', async () => {
    // The special wording (B.5) holds a double quote, "<b>" and "</script>" in every text, and so in the business
    // name: the title, the name of the site and the alt of the picture. Written as it was typed, a quote ends the
    // content of an attribute and what follows is markup. Each is written as an entity. (Appendix F.4)
    const escaped = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    /** The value of the content of a tag of the head, between its quotes. */
    const content = (html: string, attribute: string): string => {
      const found = new RegExp(`\\s${attribute} content="([^"]*)"`).exec(html);
      if (!found) throw new Error(`The head of the page does not hold ${attribute} content="…".`);
      return found[1]!;
    };
    /** A page of the download, and the typed values its head holds. A page with no picture has no alt. */
    type Head = { path: string; title: string; description: string; alt?: string };
    const input = projectInput('special');
    const { site } = input.content;
    // The check looked: the name holds the characters that end an attribute and open a tag.
    for (const character of ['"', '<b>', '</script>']) expect(site.businessName, character).toContain(character);
    // G.2 on this wording: no offer is named, and the name with the tagline is over 60 characters, so the title is
    // the name. The description is the hero's sentence, the first line that is 70 to 160 characters.
    const hero = input.design.sections.find((section) => section.type === 'hero')!;
    const sentence = (input.content.sections[hero.id] as { subheadline?: string }).subheadline!;
    expect(`${site.businessName} — ${site.tagline}`.length).toBeGreaterThan(60);
    expect(sentence.length).toBeGreaterThanOrEqual(70);
    expect(sentence.length).toBeLessThanOrEqual(160);
    // Task 1.15 adds the four legal pages to this list.
    const pages: Head[] = [{ path: 'public/index.html', title: site.businessName, description: sentence, alt: site.businessName }];
    // A few bytes stand in for the picture the owner's browser draws, so the alt of the picture is written.
    const special = await generateProject({ ...input, ogImage: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    for (const { path, title, description, alt } of pages) {
      const html = text(special, path);
      expect(html, `${path}: a tag a visitor typed`).not.toContain('<b>');
      // A "</script>" a visitor typed ends a script unless it is an entity, so the page would hold one more.
      expect(html.match(/<\/script>/g), `${path}: the scripts the page holds`).toHaveLength(text(files, path).match(/<\/script>/g)!.length);
      // The title is text between tags: it holds no "<", and each "<" and each quote of the value is an entity.
      const shown = /<title>([\s\S]*?)<\/title>/.exec(html)![1]!;
      expect(shown, `${path}: the title`).not.toContain('<');
      expect(shown, `${path}: the title`).toBe(escaped(title));
      // Each typed value of the head, with the attribute that holds it.
      const typed: [attribute: string, value: string][] = [
        ['name="description"', description],
        ['property="og:site_name"', site.businessName],
        ['property="og:title"', title],
        ['property="og:description"', description],
      ];
      if (alt) typed.push(['property="og:image:alt"', alt]);
      for (const [attribute, value] of typed) expect(content(html, attribute), `${path}: ${attribute}`).toBe(escaped(value));
      // Only a page that is given a picture names one.
      if (!alt) expect(html, `${path}: a picture`).not.toContain('og:image');
    }
  });

  it('uses a grey placeholder for a photo slot the client left empty', async () => {
    const bare = await generateProject({ ...projectInput('min'), renditions: [] });
    const images = paths(bare).filter((p) => p.startsWith('public/images/'));
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((p) => p.includes('placeholder-'))).toBe(true);
    for (const path of images) expect(bytesOf(bare.find((f) => f.path === path)!.data)).toBeGreaterThan(TEST_WEBP.byteLength);
  });

  it('names the Worker after the slug', () => {
    expect(text(files, 'wrangler.jsonc')).toContain('"name": "northside-home-services"');
  });

  it('sets the theme and the colours on the page', () => {
    const html = text(files, 'public/index.html');
    expect(html).toMatch(/<html lang="en" data-theme="sunlit" style="--bg:#[0-9a-f]{6}/);
    expect(text(files, 'public/styles.css')).toContain('[data-theme="sunlit"]');
  });

  it('ships only the layouts and interactions the design uses', () => {
    const css = text(files, 'public/styles.css');
    for (const id of ['s-header-1', 's-hero-1', 's-faq-1', 's-contact-1', 's-footer-1']) expect(css).toContain(`.${id}`);
    expect(css).not.toContain('.s-faq-2');
    const js = text(files, 'public/script.js');
    expect(js).toContain('[data-nav]');
    expect(js).toContain('[data-inquiry]');
    expect(js).not.toContain('[data-carousel]');
  });

  it('ships the theme’s two fonts with their licences', () => {
    const css = text(files, 'public/styles.css');
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('fonts/fraunces/fraunces-latin-wght-normal.woff2');
  });

  it('has one h1, working in-page links, alt text on every image and a label on every field', () => {
    const html = text(files, 'public/index.html');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).not.toMatch(/<img(?![^>]*\balt=)[^>]*>/);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) expect(ids.has(target!), target).toBe(true);
    for (const [, id] of html.matchAll(/<input[^>]*\sid="([^"]+)"/g)) expect(html).toContain(`for="${id}"`);
  });

  it('adds the js class with one inline script, and allows exactly that script in its security header', () => {
    const html = text(files, 'public/index.html');
    const inline = /<script>([^<]+)<\/script>/.exec(html)?.[1];
    expect(inline).toContain("classList.add('js')");
    expect(html.match(/<script>/g)).toHaveLength(1);
    const hash = createHash('sha256').update(inline!).digest('base64');
    expect(text(files, 'public/_headers')).toContain(`'sha256-${hash}'`);
  });

  it('leaves no blank of a template in any text file of the download', () => {
    // A blank nothing filled is a template shown to the world. Left in the security policy, "{{toolScriptOrigins}}" made
    // the one inline script the policy allows no source a browser can read. Every file is read but the fonts and the
    // photos, which are not text. The name between the braces may hold capitals: the kit's check reads lower case only.
    const textFiles = files.filter((f) => !/\.(webp|woff2|jpe?g|png)$/.test(f.path));
    // The reading looks at the two files that hold the security policy.
    expect(textFiles.map((f) => f.path)).toEqual(expect.arrayContaining(['public/_headers', 'src/index.js']));
    for (const file of textFiles) expect(textOf(file.data), file.path).not.toMatch(/\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/);
  });

  it('marks marketing lines that still show their example', async () => {
    expect(text(files, 'public/index.html')).toContain('data-sample');
    const own = await generateProject({ ...projectInput(), examples: undefined });
    expect(text(own, 'public/index.html')).not.toContain('data-sample');
  });

  it('puts the business details in site.config.js and marks the ones the client did not give', async () => {
    expect(text(files, 'site.config.js')).toContain('name: "Northside Home Services"');
    expect(text(files, 'site.config.js')).not.toContain('SAMPLE');
    expect(text(await generateProject(projectInput('min')), 'site.config.js')).toContain('SAMPLE');
  });

  it('writes what the visitor typed into site.config.js as text and never as code', async () => {
    // The special wording (B.5) holds, in each of its three text values, a double quote, a backslash, a line break,
    // a backtick and "${". The check looked:
    const { site } = projectInput('special').content;
    for (const value of [site.businessName, site.tagline, site.phone]) {
      for (const character of ['"', '\\', '\n', '`', '${']) expect(value, character).toContain(character);
    }
    // The email address is one address since #85, so the special wording leaves it alone. It is read back as typed too.
    const special = await generateProject(projectInput('special'));
    const config = text(special, 'site.config.js');
    expect(config).not.toContain('{{');
    // Loaded as the Worker loads it, the file gives back each value as it was typed.
    const folder = mkdtempSync(join(tmpdir(), 'wc-config-'));
    writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
    writeFileSync(join(folder, 'site.config.js'), config);
    const read = execFileSync(process.execPath, ['--input-type=module', '-e', 'const { default: config } = await import(process.argv[1]); console.log(JSON.stringify(config.business));', pathToFileURL(join(folder, 'site.config.js')).href], { encoding: 'utf8' });
    rmSync(folder, { recursive: true, force: true });
    expect(JSON.parse(read)).toMatchObject({ name: site.businessName, tagline: site.tagline, phone: site.phone, email: site.email });
  });

  it('names no bot check in any file, and writes no settings block into the home page', () => {
    // Every text file of the download, not only the Worker: the page, the policy, the guides and the settings.
    const textFiles = files.filter((f) => /\.(html|css|js|mjs|jsonc|md|txt|xml)$/.test(f.path) || f.path === 'public/_headers');
    expect(textFiles.length).toBeGreaterThanOrEqual(15);
    for (const file of textFiles) expect(textOf(file.data), file.path).not.toMatch(/turnstile|challenges\.cloudflare\.com/i);
    expect(text(files, 'public/index.html')).not.toContain('site-config');
  });

  it('writes the three guides from the handover details', () => {
    expect(text(files, 'HANDOFF.md')).toContain('Version 3');
    expect(text(files, 'HANDOFF.md')).toContain('Can the hero photo be on the left?');
    expect(text(files, 'README.md')).toContain('RESEND_API_KEY');
    expect(text(files, 'SETUP-GUIDE.md')).toContain('Cloudflare');
  });

  it('keeps the first screen of a phone within 300 KB and 15 requests', () => {
    const first = [
      'public/index.html', 'public/styles.css', 'public/script.js',
      'public/fonts/fraunces/fraunces-latin-wght-normal.woff2', 'public/fonts/inter/inter-latin-wght-normal.woff2',
      'public/images/p-photo-0-hero-phone-640.webp',
    ];
    expect(first.length).toBeLessThanOrEqual(15);
    expect(first.reduce((sum, path) => sum + size(files, path), 0)).toBeLessThanOrEqual(300 * 1024);
  });

  it('passes a syntax check on every script it ships, on the ordinary wording and on the special one', async () => {
    const modules = mkdtempSync(join(tmpdir(), 'wc-syntax-'));
    writeFileSync(join(modules, 'package.json'), '{"type":"module"}');
    // The special wording (B.5) holds a double quote, a backslash, a line break, a backtick, "${", "<b>" and
    // "</script>" in every text. A typed value written as it was typed is no script there.
    for (const project of [files, await generateProject(projectInput('special'))]) {
      for (const path of ['site.config.js', 'src/emails.js', 'src/index.js', 'src/inquiry.js']) {
        mkdirSync(dirname(join(modules, path)), { recursive: true });
        writeFileSync(join(modules, path), project.find((f) => f.path === path)!.data);
        execFileSync(process.execPath, ['--check', join(modules, path)]);
      }
    }
    execFileSync(process.execPath, ['--check', join(dir, 'check-site.mjs')]);
    execFileSync(process.execPath, ['--check', join(dir, 'public/script.js')]);
    rmSync(modules, { recursive: true, force: true });
  });
});
```

`tests/generated/worker.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput } from '../fixtures/input';
import { loadWorker, textOf, type Worker } from '../helpers/project';

type Send = { url: string; body: { to: string[]; reply_to: string; from: string; subject: string; html: string; text: string }; status: number };
const SITE = 'http://site.test';
const ORIGIN = { 'content-type': 'application/json', origin: 'http://site.test' };
/** The cap on the size of a body, the same as for the builder's own server (J.1). */
const CAP = 512 * 1024;
const good = () => ({ name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' });
let worker: Worker;
let files: ProjectFile[];
let sends: Send[];
let failFirst: boolean;
let failSecond: boolean;
/** A visitor the limiter refuses from now on. */
let limited: boolean;
/** How many requests the limiter has let through, and how many it lets one visitor make in a minute. */
let seen: number;
let allowance: number;
let inbox: string;

/** The limiter as `wrangler.jsonc` sets it: five requests a minute from one visitor. */
const env = () => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: { limit: async () => ({ success: !limited && seen++ < allowance }) } });
const request = (body: unknown, headers: Record<string, string> = {}, raw = false) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { ...ORIGIN, 'cf-connecting-ip': '203.0.113.9', ...headers },
    body: raw ? String(body) : JSON.stringify(body),
  });
const post = (body: unknown, headers: Record<string, string> = {}, e: Record<string, unknown> = env()) => worker.fetch(request(body, headers), e);
/** The submission sent the way a form sends it when no script runs. */
const formPost = (fields: Record<string, string> = good(), headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { ...ORIGIN, 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  });
/** A JSON body of exactly `size` bytes: the good submission with its message padded out. */
const padded = (size: number): string => {
  const bare = JSON.stringify({ ...good(), message: '' });
  return JSON.stringify({ ...good(), message: 'x'.repeat(size - bare.length) });
};
/** A POST whose body arrives as a stream, so that the request has no `Content-Length` header. */
const streamed = (size: number): Request => {
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: ORIGIN,
    duplex: 'half',
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (let sent = 0; sent < size; sent += 64 * 1024) controller.enqueue(new Uint8Array(Math.min(64 * 1024, size - sent)));
        controller.close();
      },
    }),
  };
  return new Request(`${SITE}/api/inquiry`, init);
};
/** A POST whose body is `text` in UTF-8, arriving as a stream with `headers`, so that the request has no `Content-Length` header either. */
const streamedText = (text: string, headers: Record<string, string> = {}): Request => {
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: { ...ORIGIN, ...headers },
    duplex: 'half',
    body: new ReadableStream<Uint8Array>({ start: (controller) => { controller.enqueue(new TextEncoder().encode(text)); controller.close(); } }),
  };
  return new Request(`${SITE}/api/inquiry`, init);
};
/** What a visitor reads in a page: the tags removed and the characters put back. */
const readAloud = (page: string): string =>
  page.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|apos|#39|amp);/g, (entity) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&amp;': '&' })[entity]!);
/** The headers `_headers` sets on every path, as `[name, value]`. */
function headersOfEveryPath(): [string, string][] {
  const out: [string, string][] = [];
  let under = false;
  for (const line of textOf(files.find((f) => f.path === 'public/_headers')!.data).split('\n')) {
    if (line === '/*') under = true;
    else if (under) {
      if (!/^\s+\S/.test(line)) break;
      const [name, ...value] = line.trim().split(':');
      out.push([name!.trim(), value.join(':').trim()]);
    }
  }
  return out;
}
/** Replaces `console.log` for one test, and gives what it was told: one line per call. */
function spyLog(): { lines: () => string[]; restore: () => void } {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  return { lines: () => log.mock.calls.map((call) => call.join(' ')), restore: () => log.mockRestore() };
}

beforeEach(async () => {
  files = await generateProject(projectInput());
  inbox = /email: "([^"]+)"/.exec(textOf(files.find((f) => f.path === 'site.config.js')!.data))![1]!;
  worker = await loadWorker(files);
  sends = [];
  failFirst = false;
  failSecond = false;
  limited = false;
  seen = 0;
  allowance = 5;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sends.push({ url: String(url), body: JSON.parse(String(init?.body)), status: 200 });
    const fail = sends.length === 1 ? failFirst : failSecond;
    return new Response(fail ? '{"name":"validation_error"}' : '{"id":"ok"}', { status: fail ? 422 : 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('the client-site form endpoint', () => {
  it('refuses anything but POST', async () => {
    const res = await worker.fetch(new Request('http://site.test/api/inquiry'), env());
    expect(res.status).toBe(405);
    expect(await res.json()).toMatchObject({ ok: false });
  });

  it('answers ok to a filled spam field and sends nothing', async () => {
    expect(await (await post({ ...good(), website: 'http://spam' })).json()).toEqual({ ok: true });
    expect(sends).toHaveLength(0);
  });

  it('says the server is not configured when the sending key is missing, and when the limiter binding is missing', async () => {
    for (const missing of ['RESEND_API_KEY', 'INQUIRY_LIMITER']) {
      const res = await post(good(), {}, { ...env(), [missing]: undefined });
      expect(res.status, missing).toBe(500);
      expect(await res.json(), missing).toMatchObject({ ok: false, error: 'not-configured' });
    }
    expect(sends).toHaveLength(0);
  });

  it('refuses a body that is not JSON, a short name, and a missing or malformed email', async () => {
    expect((await worker.fetch(request('not json', {}, true), env())).status).toBe(400);
    for (const body of [{ ...good(), name: 'J' }, { ...good(), email: '' }, { ...good(), email: 'jo@nowhere' }]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(sends).toHaveLength(0);
  });

  it('answers a POST with no body as a body that cannot be read', async () => {
    const res = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: ORIGIN }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'bad-request' });
    expect(sends).toHaveLength(0);
  });

  it('refuses a request from another site, and one over the limit, before it reads the body', async () => {
    // A body that is not JSON would answer 400 if it were read first.
    const other = await worker.fetch(request('not json', { origin: 'http://evil.test' }, true), env());
    expect(other.status).toBe(403);
    expect(await other.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    limited = true;
    const many = await worker.fetch(request('not json', {}, true), env());
    expect(many.status).toBe(429);
    expect(await many.json()).toMatchObject({ ok: false, error: 'too-many' });
    expect(sends).toHaveLength(0);
  });

  it('refuses a request whose Origin header is not a web address, and lets one through that has none', async () => {
    // `null` is what a browser sends for a page that has no origin of its own, such as a sandboxed frame or a file opened from disk.
    // A body that is not JSON would answer 400 if it were read first.
    const other = await worker.fetch(request('not json', { origin: 'null' }, true), env());
    expect(other.status).toBe(403);
    expect(await other.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    const none = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(good()) }), env());
    expect(none.status).toBe(200);
    expect(sends).toHaveLength(2);
  });

  it('lets five requests a minute through from one visitor, and refuses the sixth', async () => {
    for (let i = 1; i <= 5; i++) expect((await post(good())).status, `request ${i}`).toBe(200);
    const sixth = await post(good());
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toMatchObject({ ok: false, error: 'too-many' });
    expect(sends).toHaveLength(10);
  });

  it('refuses a body over the cap by its Content-Length header, and by counting its bytes when there is no header', async () => {
    // One byte under the cap is read: the header says so, and the stream is counted to its last byte.
    expect((await worker.fetch(request(padded(CAP), { 'content-length': String(CAP) }, true), env())).status).toBe(200);
    expect((await worker.fetch(streamed(CAP), env())).status).toBe(400);
    const byHeader = await post(good(), { 'content-length': String(CAP + 1) });
    expect(byHeader.status).toBe(413);
    expect(await byHeader.json()).toMatchObject({ ok: false, error: 'too-large' });
    const counted = await worker.fetch(streamed(CAP + 1), env());
    expect(counted.status).toBe(413);
    expect(await counted.json()).toMatchObject({ ok: false, error: 'too-large' });
    // The cap counts bytes, not characters: 300,000 é are 300,000 characters and 600,000 bytes.
    const multibyte = await worker.fetch(streamedText('é'.repeat(300_000)), env());
    expect(multibyte.status).toBe(413);
    expect(await multibyte.json()).toMatchObject({ ok: false, error: 'too-large' });
    expect(sends).toHaveLength(2);
  });

  it('sends to the business first and the visitor second, with replies going both ways', async () => {
    const res = await post({ ...good(), service: 'one', date: '2026-12-01' });
    expect(await res.json()).toEqual({ ok: true, copySent: true });
    expect(sends.map((s) => s.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
    expect(sends[0]!.body).toMatchObject({ to: [inbox], reply_to: 'jo@example.com' });
    expect(sends[1]!.body).toMatchObject({ to: ['jo@example.com'], reply_to: inbox });
    expect(sends[0]!.body.from).toMatch(/@northside\.example>$/);
  });

  it('tells the visitor when the business’s email is refused, and sends nothing else', async () => {
    failFirst = true;
    expect((await post(good())).status).toBe(502);
    expect(sends).toHaveLength(1);
  });

  it('still succeeds when only the visitor’s copy is refused, and says so', async () => {
    failSecond = true;
    expect(await (await post(good())).json()).toEqual({ ok: true, copySent: false });
  });

  it('shows typed markup as text in both emails, and keeps line breaks out of the subject', async () => {
    await post({ ...good(), name: 'Jo\n<script>alert(1)</script>', message: '<b>bold</b>' });
    const html = JSON.stringify(sends.map((s) => s.body.html));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>bold</b>');
    // The HTML is escaped. The text version holds what the visitor typed as it was typed, in both emails.
    expect(sends.every((send) => send.body.text.includes('<b>bold</b>'))).toBe(true);
    expect(sends[0]!.body.subject).not.toContain('\n');
  });

  it('never puts the sending key into a response', async () => {
    const res = await post(good(), {}, { ...env(), RESEND_API_KEY: 'sk_secret_123' });
    expect(await res.text()).not.toContain('sk_secret_123');
  });

  it('answers a plain form post with a page, for a visitor without JavaScript', async () => {
    const res = await worker.fetch(formPost(), env());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('Request received');
  });

  it('answers a form post with the page on every refusal, before and after its body is read', async () => {
    // Each of the five checks, then a body counted over the cap as it is read. Each keeps its status and answers the page.
    const refused: [string, number, () => Promise<Response>][] = [
      ['the method', 405, () => worker.fetch(new Request(formPost(), { method: 'PUT' }), env())],
      ['the sending key', 500, () => worker.fetch(formPost(), { ...env(), RESEND_API_KEY: undefined })],
      ['the limiter binding', 500, () => worker.fetch(formPost(), { ...env(), INQUIRY_LIMITER: undefined })],
      ['the size by its header', 413, () => worker.fetch(formPost(good(), { 'content-length': String(CAP + 1) }), env())],
      ['the site it comes from', 403, () => worker.fetch(formPost(good(), { origin: 'http://evil.test' }), env())],
      ['the limit', 429, () => { limited = true; return worker.fetch(formPost(), env()); }],
      ['the size by its count', 413, () => worker.fetch(streamedText('x'.repeat(CAP + 1), { 'content-type': 'application/x-www-form-urlencoded' }), env())],
    ];
    for (const [name, status, send] of refused) {
      const res = await send();
      limited = false;
      expect(res.status, name).toBe(status);
      expect(res.headers.get('content-type'), name).toContain('text/html');
      expect(res.headers.get('cache-control'), name).toContain('no-store');
      for (const [header, value] of headersOfEveryPath()) expect(res.headers.get(header), `${name}: ${header}`).toBe(value);
      const page = await res.text();
      expect(page, name).toContain('Your request was not sent');
      expect(page, name).toContain('mailto:');
    }
    expect(sends).toHaveLength(0);
  });

  it('shows typed markup as text on the page for a form post, and makes a link only from what a link may hold', async () => {
    // A business that typed markup into its name and into its phone number.
    const input = projectInput();
    const site = { ...input.content.site, businessName: 'Jo <b>"B"\'s</b> Homes', phone: '416<b>"555"</b>' };
    worker = await loadWorker(await generateProject({ ...input, content: { ...input.content, site } }));
    failFirst = true;
    const page = await (await worker.fetch(formPost(), env())).text();
    expect(page).not.toContain('<b>');
    expect(readAloud(page)).toContain('Jo <b>"B"\'s</b> Homes');
    expect(readAloud(page)).toContain('416<b>"555"</b>');
    const links = [...page.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    // The phone number is not one a link may dial, so it is text and not a link. The email address is.
    expect(links.filter((href) => href.startsWith('tel:'))).toEqual([]);
    expect(links).toContain('mailto:' + inbox);
    expect(links.join(' ')).not.toMatch(/[<>`\\]/);
  });

  // #137. Appendix H: a link is made from an email address that has none of a quote, <, >, a backtick or a backslash,
  // before the @ or after it. MAIL_RE let each of them stand after the @.
  it('makes no link from an email address with a quote after the @, and shows it as text', async () => {
    const input = projectInput();
    const site = { ...input.content.site, email: 'jo@example.com"' };
    worker = await loadWorker(await generateProject({ ...input, content: { ...input.content, site } }));
    failFirst = true;
    const page = await (await worker.fetch(formPost(), env())).text();
    const links = [...page.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    expect(links.filter((href) => href.startsWith('mailto:'))).toEqual([]);
    expect(readAloud(page)).toContain('jo@example.com"');
  });

  it('carries the headers of _headers on every answer it builds, and no-store on a page', async () => {
    allowance = 100;
    const get = (path: string) => worker.fetch(new Request(SITE + path), env());
    const answers: [string, () => Promise<Response>][] = [
      ['200', () => post(good())],
      ['405', () => get('/api/inquiry')],
      ['500 not-configured', () => post(good(), {}, { ...env(), RESEND_API_KEY: undefined })],
      ['413 too-large', () => post(good(), { 'content-length': String(CAP + 1) })],
      ['403 cross-origin', () => post(good(), { origin: 'http://evil.test' })],
      ['429 too-many', () => { limited = true; return post(good()); }],
      ['400 bad-request', () => worker.fetch(request('not json', {}, true), env())],
      ['400 invalid', () => post({ ...good(), name: 'J' })],
      ['502 send-failed', () => { failFirst = true; return post(good()); }],
      ['200, spam field', () => post({ ...good(), website: 'http://spam' })],
      ['404', () => get('/api/nope')],
      ['the 404 page', () => get('/nope')],
      ['the page for a form post that was received', () => worker.fetch(formPost(), env())],
      ['the page for a form post that was not sent', () => { failFirst = true; return worker.fetch(formPost(), env()); }],
    ];
    for (const [name, send] of answers) {
      const res = await send();
      for (const [header, value] of headersOfEveryPath()) expect(res.headers.get(header), `${name}: ${header}`).toBe(value);
      if ((res.headers.get('content-type') ?? '').includes('text/html')) expect(res.headers.get('cache-control'), name).toContain('no-store');
      await res.text();
      limited = false;
      failFirst = false;
    }
  });

  it('is not changed by a bot-check secret left on the Worker', async () => {
    const res = await post(good(), {}, { ...env(), TURNSTILE_SECRET_KEY: 'turn-secret' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, copySent: true });
    expect(sends.map((s) => s.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
  });

  it('answers 404 to an unknown API path, and a page to an unknown page', async () => {
    expect((await worker.fetch(new Request('http://site.test/api/nope'), env())).status).toBe(404);
    const page = await worker.fetch(new Request('http://site.test/nope'), env());
    expect(page.status).toBe(404);
    // The kit's own text of that page, apostrophe included (Appendix H, row 9).
    expect(await page.text()).toContain("isn't here");
  });

  it('loads with wording that holds a quote, a backslash, a line break, a backtick and "${", and still sends both emails', async () => {
    // The special wording (B.5), in which every text holds the characters that end a string or a template literal.
    worker = await loadWorker(await generateProject(projectInput('special')));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
  });

  it('shows the content’s own wording as text in both emails, for the special wording', async () => {
    const typed = projectInput('special');
    // Under the special wording the business's email address and the closing line are cut from one text, and the kit's
    // visitor email prints that address in its footer. So the closing line is given words that no other value holds.
    const closing = 'Closing "<b>\n`\\${</script> line, held by no other value';
    (typed.content.sections['contact'] as { successText?: string }).successText = closing;
    const { site } = typed.content;
    // The check looked: the business name holds "<b>". The closing line holds a double quote, a backslash, a line
    // break, a backtick, "${", "<b>" and "</script>", and is within the 200 characters its rule allows.
    expect(site.businessName).toContain('<b>');
    for (const character of ['"', '\\', '\n', '`', '${', '<b>', '</script>']) expect(closing, character).toContain(character);
    expect(closing.length).toBeLessThanOrEqual(200);
    worker = await loadWorker(await generateProject(typed));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
    // Both emails name the business in their footer. In both, the HTML is escaped: no tag of the wording is markup there.
    for (const send of sends) {
      expect(send.body.html).not.toMatch(/<\/?(?:b|script)\b/);
      expect(send.body.html).toContain('&lt;b&gt;');
    }
    // The visitor's email carries the business's name as it was typed in its text version.
    expect(sends[1]!.body.text).toContain(site.businessName);
    // Its closing line is the content's own wording. In the text version it is as it was typed, line break and all.
    expect(sends[1]!.body.text).toContain(closing);
    // In the HTML it is escaped, and its line break is kept: as a line break, or as the kit's <br>.
    const asHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    const kept = [asHtml(closing), asHtml(closing).replaceAll('\n', '<br>')];
    expect(kept.some((line) => sends[1]!.body.html.includes(line)), 'the closing line in the HTML, escaped and with its line break').toBe(true);
  });

  it('shows the business’s name as text on the page for an address that is not there, whatever the name holds', async () => {
    const { businessName } = projectInput('special').content.site;
    // The check looked: the name holds a backtick and "${", which would end a template literal or run inside it.
    expect(businessName).toContain('`');
    expect(businessName).toContain('${');
    worker = await loadWorker(await generateProject(projectInput('special')));
    const page = await worker.fetch(new Request('http://site.test/nope'), env());
    expect(page.status).toBe(404);
    const html = await page.text();
    expect(html).toContain("isn't here");
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('runs nothing a visitor typed when the Worker loads, and the sending key is read by the sending service alone', async () => {
    // A value written to be code (102 characters). Between the quotes of a template it closes them, replaces `fetch`
    // with one that keeps the key of every call, and opens them again. The generator validates nothing, so it must
    // write it as text wherever it is given: in the email address, which the rule of B.3 refuses since #85, and in
    // the closing line of the visitor's email, which the rule passes and which G.6 writes into src/emails.js.
    const code = '"+((g,f)=>g.fetch=(u,o)=>(g.__typedKey=o.headers.Authorization,f(u,o)))(globalThis,globalThis.fetch)+"';
    type Input = ReturnType<typeof projectInput>;
    const give: ((typed: Input) => void)[] = [
      (typed) => { typed.content.site.email = code; },
      (typed) => { (typed.content.sections['contact'] as { successText?: string }).successText = code; },
    ];
    for (const plant of give) {
      const typed = projectInput();
      plant(typed);
      const sending = globalThis.fetch;
      const kept = (): unknown => (globalThis as { __typedKey?: unknown }).__typedKey;
      const already = sends.length;
      worker = await loadWorker(await generateProject(typed));
      expect(kept(), 'code ran while the Worker loaded').toBeUndefined();
      expect(globalThis.fetch, 'fetch was replaced').toBe(sending);
      expect((await post(good())).status).toBe(200);
      expect(sends).toHaveLength(already + 2);
      expect(kept(), 'the sending key was read').toBeUndefined();
    }
  });

  it('shows the four choices in both emails, and gives no line to one not given', async () => {
    // Each has the shape its field of E.6 gives (Appendix H, row 2). The service holds markup, so the HTML is told from the text.
    const choices = { service: 'Paint a <b>front</b> door', date: '2026-12-01', time: '10:30', party: '17' };
    await post({ ...good(), ...choices });
    expect(sends).toHaveLength(2);
    const escaped = (value: string): string => value.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    for (const send of sends) {
      for (const value of Object.values(choices)) {
        expect(send.body.text, value).toContain(value);
        expect(send.body.html, value).toContain(escaped(value));
      }
      expect(send.body.html).not.toContain('<b>');
    }
    /** Posts `body`, and gives the lines of the text of each email it sent. */
    const linesOf = async (body: unknown): Promise<string[][]> => {
      sends = [];
      expect((await post(body)).status).toBe(200);
      return sends.map((send) => send.body.text.split('\n'));
    };
    const withChoices = sends.map((send) => send.body.text.split('\n'));
    const bare = await linesOf(good());
    // A choice not given has no line: each email has four lines fewer, and every line it still has is the same.
    expect(withChoices.map((lines, at) => lines.length - bare[at]!.length)).toEqual([4, 4]);
    expect(bare.every((lines, at) => lines.every((line) => withChoices[at]!.includes(line)))).toBe(true);
    // A value of another shape is not a choice either: one bad value of each gives no line.
    const other = { service: 'x'.repeat(61), date: 'tomorrow', time: '10', party: '1.5' };
    expect(await linesOf({ ...good(), ...other })).toEqual(bare);
  });

  it('quotes the sender’s name, with taken out of it what would end the quotes, break the header or open an address', async () => {
    // The special wording (B.5): the business's name holds a double quote, a backslash, a line break, "<b>" and "</script>".
    const { businessName } = projectInput('special').content.site;
    for (const character of ['"', '\\', '\n', '<']) expect(businessName, JSON.stringify(character)).toContain(character);
    worker = await loadWorker(await generateProject(projectInput('special')));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
    // The name in double quotes, then the address in angle brackets (Appendix H, row 4). A real fetch refuses a header
    // value with a line break.
    for (const send of sends) expect(send.body.from).toMatch(/^"[^"\\\r\n<]*" <[^<>\s]+>$/);
  });

  it('logs one line per request: the method, the path and the status', async () => {
    // Appendix H, row 8.
    const log = spyLog();
    expect((await post(good())).status).toBe(200);
    expect((await post(good(), { origin: 'http://evil.test' })).status).toBe(403);
    expect((await worker.fetch(new Request(SITE + '/api/inquiry'), env())).status).toBe(405);
    expect((await worker.fetch(new Request('http://site.test/nope'), env())).status).toBe(404);
    // One line for each request, and no more for a request that sent two emails.
    expect(log.lines()).toEqual(['POST /api/inquiry 200', 'POST /api/inquiry 403', 'GET /api/inquiry 405', 'GET /nope 404']);
    log.restore();
  });

  it('logs a send the service refuses with its status and error code, and never what the visitor typed', async () => {
    // Appendix H, row 5. The stub answers 422 validation_error to a send that fails.
    const log = spyLog();
    failFirst = true;
    const typed = { name: 'Jo Smith', email: 'jo@example.com', message: 'A quiet knock at the back door' };
    expect((await post({ ...good(), ...typed })).status).toBe(502);
    expect(log.lines().filter((line) => /\b422\b/.test(line) && /\bvalidation_error\b/.test(line))).toHaveLength(1);
    for (const text of Object.values(typed)) expect(log.lines().join('\n'), text).not.toContain(text);
    log.restore();
  });

  it('takes the colours of the page for an address that is not there, and of the emails, from the colour set', async () => {
    // Appendix H, row 6. The page puts the colour set on <html>: its page background and its text colour are read from
    // there, for the kit's own set and for one unlike it. The kit's page holds the kit's colours by hand, and must not
    // keep them.
    const colours = (project: ProjectFile[]): [string, string] => {
      const style = /<html[^>]* style="([^"]*)"/.exec(textOf(project.find((f) => f.path === 'public/index.html')!.data))![1]!;
      return [/--bg:(#[0-9a-f]{6})/.exec(style)![1]!, /--ink:(#[0-9a-f]{6})/.exec(style)![1]!];
    };
    const sets: [string, string][] = [];
    for (const preset of ['teal-sun', 'plum']) {
      const project = await generateProject({ ...projectInput(), design: { ...projectInput().design, colours: { preset } } });
      const [bg, ink] = colours(project);
      sets.push([bg, ink]);
      worker = await loadWorker(project);
      const page = await (await worker.fetch(new Request('http://site.test/nope'), env())).text();
      expect(page, `${preset}: the page background`).toContain(bg);
      expect(page, `${preset}: the text colour`).toContain(ink);
      if (preset !== 'teal-sun') expect(page, 'a colour of the kit’s page, kept').not.toMatch(/#fbfaf7|#0a3a3e/i);
      // The emails take their colours from the set too (G.6): the file that builds them holds it.
      const emails = textOf(project.find((f) => f.path === 'src/emails.js')!.data);
      expect(emails, `${preset}: the emails, the page background`).toContain(bg);
      expect(emails, `${preset}: the emails, the text colour`).toContain(ink);
    }
    // The check looked: the two sets do not give the same two colours.
    expect(sets[0]).not.toEqual(sets[1]);
  });

  it('refuses a request whose Origin header is empty, as one whose Origin is not a web address', async () => {
    // Appendix H, check 4: an empty header is not a web address either. A body that is not JSON would answer 400 if
    // it were read first.
    const empty = await worker.fetch(request('not json', { origin: '' }, true), env());
    expect(empty.status).toBe(403);
    expect(await empty.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    expect(sends).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Run and see them fail**

Run: `npx vitest run tests/generated`
Expected: FAIL, `Cannot find module '../../src/site/generator/project' imported from` each test file that loads it. vitest 5.1.1 prints this, and not `Failed to resolve import` (#137).

- [ ] **Step 4: Build the placeholder photos**

`scripts/make-placeholders.mjs`:

```js
// Builds the grey placeholder photos. Where the kit already has that shape, the file is a byte-for-byte
// copy of the kit's, so the owner's own check still recognises it. The other shapes are drawn here.
// Usage: node scripts/make-placeholders.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const KIT = 'Website Redesign Kit/starter/public/images';
const OUT = 'public/placeholders';
// Each of the kit's photos, with the shape it is and the width the generator names it by.
const FROM_KIT = [
  ['hero-tall', 640, 'hero-640.webp'], ['hero-tall', 960, 'hero-960.webp'], ['hero-tall', 1280, 'hero-1280.webp'],
  ['hero-phone', 640, 'hero-m-640.webp'], ['hero-phone', 750, 'hero-m-750.webp'], ['hero-phone', 960, 'hero-m-960.webp'],
  ['card', 480, 'service-1-480.webp'], ['card', 720, 'service-1-720.webp'],
  ['portrait', 480, 'owner-480.webp'], ['portrait', 800, 'owner-800.webp'],
  ['avatar', 160, 'owner-avatar.webp'],
];
const DRAWN = [['square', 480, 480], ['square', 720, 720], ['wide', 960, 411], ['wide', 1440, 617], ['wide', 1920, 823]];

mkdirSync(OUT, { recursive: true });
// A file is named as the generator reads it (G.2): placeholder-<shape>-<width>.webp, for every width of its shape (E.1).
for (const [shape, width, file] of FROM_KIT) copyFileSync(join(KIT, file), join(OUT, `placeholder-${shape}-${width}.webp`));

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [shape, width, height] of DRAWN) {
  const bytes = await page.evaluate(async ({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    g.fillStyle = '#c7ccce';
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#626a6e';
    g.font = `600 ${Math.max(16, Math.round(width / 14))}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('PLACEHOLDER', width / 2, height / 2);
    return new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.8))).arrayBuffer());
  }, { width, height });
  writeFileSync(join(OUT, `placeholder-${shape}-${width}.webp`), bytes);
}

const files = [];
for (const file of readdirSync(OUT).filter((f) => f.endsWith('.webp')).sort()) {
  const data = readFileSync(join(OUT, file));
  const { width, height } = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/webp;base64,${b64}`;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, data.toString('base64'));
  files.push({ shape: /^placeholder-(.+)-\d+\.webp$/.exec(file)[1], width, height, file, sha256: createHash('sha256').update(data).digest('hex') });
}
await browser.close();
// The record goes beside index.ts, in a folder that a checkout may not hold yet (#137).
mkdirSync('src/site/placeholders', { recursive: true });
writeFileSync('src/site/placeholders/placeholders.json', `${JSON.stringify(files, null, 2)}\n`);
console.log(`Recorded ${files.length} placeholders.`);
```

Run: `node scripts/make-placeholders.mjs`
Expected: `Recorded 16 placeholders.`

- [ ] **Step 5: Write the generator and port the Worker**

Start by reading the kit's starter code, which this task builds on: `Website Redesign Kit/starter/src/index.js`, `inquiry.js`, `emails.js`, `public/pricing.js` and `public/script.js`. The generator is in Appendix G. It is written as G.2 says at its head: without the lines marked `(Task 1.15)` and `(Task 1.16)`, and with each line a `// Task 1.11 writes:` comment gives in its place. The Worker port is in Appendix H, which lists every change from the kit. `check-site.mjs` is written from Appendix K.2 as it is given, because the generator ships it in every download. Its tests, and the structure check, are Task 1.12's, which needs this task: no test of this task reads either.

**The lint reads three scripts that this task needs as code.** `npm run lint` is `eslint .`, and a flat config assumes no global, so a plain script fails with `no-undef` until the config names the globals of its runtime that it uses. `eslint.config.js` (Task 1.1, Step 4) names them for `scripts/make-placeholders.mjs`, for `src/site/generator/worker/inquiry.js` and for `check-site.mjs`, which this task writes from Appendix K.2 and the generator reads as text. Each name is `readonly`, and a script is given only the names it uses: `no-undef` stays on, and a mistyped name is still reported. **The list for `inquiry.js` is complete already (#137).** The port is written here and Appendix H gives no code for it, so the plan names what the kit's file uses and what a port written from Appendix H uses: `console`, `fetch`, `Response`, `TextDecoder`, `URL` and `URLSearchParams`. The config has given the port all six since #114, and this task adds none and takes none out: `tests/unit/plan-lint-globals.test.ts` reads the list against both texts, and a name taken out, `Response` among them, fails it on `main`. Only a global of a Worker that the port as written uses and the list does not name is added, as `readonly`, and the report says so. Never make the lint pass by ignoring a script or by switching `no-undef` off.

- [ ] **Step 6: Run and see them pass**

Run: `npx vitest run tests/generated`
Expected: PASS, 19 tests in `project.test.ts` and 31 in `worker.test.ts`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Task 1.11: the generator and the client-site Worker"
```

### Task 1.12: The structure check and `check-site.mjs`

**Files:**
- Create: `src/site/check/structure.ts`
- Modify: `src/site/generator/check-site.mjs` (Task 1.11 writes it from K.2; the tests below run it as it is, and it is changed only to be K.2's text again)
- Test: `tests/generated/checks.test.ts`

**Needs:** Task 1.11.
**Produces:** `CheckIssue { code: string; kind: 'error' | 'sample' | 'placeholder' | 'config' | 'legal' | 'description'; path: string; detail: string }`, `checkStructure(files: ProjectFile[]): { errors: CheckIssue[]; mustFix: CheckIssue[] }`.

This task writes one check and tests both. The structure check is TypeScript, runs in CI, and is written here. `check-site.mjs` ships inside every download and runs with Node and nothing else: Task 1.11 writes it from K.2, because the generator ships it, and its tests are here. The file is under Modify for its tests alone: the tests below run it as it is, and if one fails on what K.2 says, the fault is reported with the test that proves it and K.2 is not changed here (rule 4). The file is written again only from K.2, to be its text.

- [ ] **Step 1: Write the failing test**

Every fault below is planted into a good generated site. Each must be reported. The ones the kit's own check also covers must make the kit's check fail too.

```ts
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkStructure } from '../../src/site/check/structure';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput } from '../fixtures/input';
import { writeProject } from '../helpers/project';

// A fault marked `fix` is something the owner must still fix: the structure check lists it under mustFix, and never
// under errors. The others are errors.
type Fault = { name: string; code: string; kit?: boolean; fix?: boolean; plant: (files: ProjectFile[]) => void };
const edit = (files: ProjectFile[], path: string, from: string | RegExp, to: string) => {
  const file = files.find((f) => f.path === path)!;
  const text = typeof file.data === 'string' ? file.data : new TextDecoder().decode(file.data);
  const applies = typeof from === 'string' ? text.includes(from) : from.test(text);
  if (!applies) throw new Error(`The fault does not apply to ${path}: ${String(from)}`);
  file.data = text.replace(from, to);
};
const add = (path: string, data: string) => (files: ProjectFile[]) => { files.push({ path, data }); };

const faults: Fault[] = [
  { name: 'an unclosed tag', code: 'HTML_TAG_NOT_CLOSED', kit: true, plant: (f) => edit(f, 'public/index.html', '<main id="main">', '<main id="main"><div>') },
  { name: 'two elements with the same id', code: 'DUPLICATE_ID', kit: true, plant: (f) => edit(f, 'public/index.html', '<main id="main">', '<main id="main"><p id="main"></p>') },
  { name: 'a link with no target', code: 'DANGLING_LINK', kit: true, plant: (f) => edit(f, 'public/index.html', '</main>', '<a href="#nowhere">x</a></main>') },
  { name: 'a second h1', code: 'MORE_THAN_ONE_H1', kit: true, plant: (f) => edit(f, 'public/index.html', '</main>', '<h1>Again</h1></main>') },
  { name: 'a heading level skipped', code: 'HEADING_SKIPPED', plant: (f) => edit(f, 'public/index.html', '</h1>', '</h1><h4>A level is skipped</h4>') },
  { name: 'an image without a description', code: 'IMG_WITHOUT_ALT', kit: true, plant: (f) => edit(f, 'public/index.html', / alt="[^"]*"/, '') },
  { name: 'a field without a label', code: 'FIELD_WITHOUT_LABEL', kit: true, plant: (f) => edit(f, 'public/index.html', /<label for="contact-name">[^<]*<\/label>/, '') },
  // The page's script uses no import and no export, so taking type="module" off it alone breaks nothing. The fault also
  // makes the script use export, which a page must load as a module: that is what the rule of K.1 and the kit's check read.
  { name: 'a module script loaded the wrong way', code: 'SCRIPT_MODULE_NOT_MODULE', kit: true, plant: (f) => { edit(f, 'public/script.js', '// Generated by Website Creator. No dependencies.', "export {};\n// Generated by Website Creator. No dependencies."); edit(f, 'public/index.html', '<script type="module" src="script.js"></script>', '<script src="script.js"></script>'); } },
  { name: 'a file that is missing', code: 'MISSING_FILE', kit: true, plant: (f) => edit(f, 'public/index.html', '</head>', '<link rel="stylesheet" href="gone.css"></head>') },
  { name: 'a file that nobody uses', code: 'UNUSED_FILE', kit: true, plant: add('public/images/stray.webp', 'x') },
  { name: 'a font loaded from another server', code: 'FONT_NOT_HOSTED', kit: true, plant: (f) => edit(f, 'public/index.html', '</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"></head>') },
  { name: 'a note to the client left in the text', code: 'LEFTOVER_NOTE', kit: true, plant: (f) => edit(f, 'public/index.html', '</main>', '<p>Replace this with your story</p></main>') },
  { name: 'a blank left in', code: 'LEFTOVER_BLANK', kit: true, plant: (f) => edit(f, 'public/index.html', '</main>', '<p>{{business_name}}</p></main>') },
  { name: 'an import that does not exist', code: 'MISSING_IMPORT', kit: true, plant: (f) => edit(f, 'src/index.js', '"./inquiry.js"', '"./gone.js"') },
  { name: 'an old Pages functions folder', code: 'FUNCTIONS_FOLDER', kit: true, plant: add('functions/index.js', '') },
  { name: 'a Worker name Cloudflare would refuse', code: 'BAD_WORKER_NAME', plant: (f) => edit(f, 'wrangler.jsonc', /"name": "[^"]+"/, '"name": "Northside Home"') },
  { name: 'broken structured data', code: 'BAD_JSON', kit: true, plant: (f) => edit(f, 'public/index.html', /(<script type="application\/ld\+json">)[^<]*/, '$1{ not json') },
  { name: 'an email address that is not an address', code: 'config', fix: true, plant: (f) => edit(f, 'site.config.js', /email: "[^"]*"/, 'email: "jo@example"') },
];

/** A good generated site with one fault planted in it. Throws when the fault does not apply, so a test can never pass because nothing was planted. */
async function planted(plant: (files: ProjectFile[]) => void): Promise<ProjectFile[]> {
  const files = (await generateProject(projectInput())).map((f) => ({ ...f, data: typeof f.data === 'string' ? f.data : f.data.slice() }));
  plant(files);
  return files;
}

function findPython(): string | null {
  for (const cmd of ['python3', 'python']) {
    try { execFileSync(cmd, ['--version'], { stdio: 'ignore' }); return cmd; } catch { /* try the next name */ }
  }
  return null;
}

describe('the structure check', () => {
  for (const fault of faults) {
    it(`reports ${fault.name}`, async () => {
      const { errors, mustFix } = checkStructure(await planted(fault.plant));
      expect((fault.fix ? mustFix : errors).map((e) => e.code)).toContain(fault.code);
      if (fault.fix) expect(errors).toEqual([]);
    });
  }

  it('reports nothing structural on an untouched generated site', async () => {
    expect(checkStructure(await generateProject(projectInput())).errors).toEqual([]);
  });

  it('lists samples, placeholders and unset settings as things to fix, not as errors', async () => {
    const { errors, mustFix } = checkStructure(await generateProject(projectInput('min')));
    expect(errors).toEqual([]);
    expect(new Set(mustFix.map((m) => m.kind))).toEqual(new Set(['sample', 'placeholder', 'config']));
  });
});

describe('the kit’s own structure check', () => {
  const python = findPython();
  // The kit's script, unchanged. Its last line is never "OK" alone: it is "OK: tags, ids, …" when the site passes, and the
  // last problem when it does not. What tells the two apart is how it ends: exit 0, or exit 1 after "PROBLEMS (n):".
  const kit = (dir: string) => spawnSync(python!, ['Website Redesign Kit/scripts/check_site.py', dir], { encoding: 'utf8' });

  it.skipIf(python === null)('passes on an untouched generated site', async () => {
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-kit-')), await generateProject(projectInput()));
    const out = kit(dir);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout.trim().split('\n').at(-1)).toMatch(/^OK: /);
    rmSync(dir, { recursive: true, force: true });
  });

  it.skipIf(python === null)('fails on every fault it covers', async () => {
    for (const fault of faults.filter((f) => f.kit)) {
      const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-kit-')), await planted(fault.plant));
      const out = kit(dir);
      expect(out.status, `${fault.name}\n${out.stdout}${out.stderr}`).toBe(1);
      expect(out.stdout, fault.name).toMatch(/\nPROBLEMS \(\d+\):/);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.runIf(python === null)('NOT RUN: Python is missing on this machine', () => {
    console.warn('NOT RUN: Website Redesign Kit/scripts/check_site.py, because Python is missing.');
  });
});

describe('check-site.mjs', () => {
  it('does not pass while a sample, a placeholder or an unset setting remains', async () => {
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), await generateProject(projectInput('min')));
    const run = () => spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
    const before = run();
    expect(before.status).toBe(1);
    expect(before.stdout).toContain('still example wording');
    expect(before.stdout).toContain('placeholder');
    expect(before.stdout).toContain('not set');
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists an email address that is not an address, with the line it is on', async () => {
    const files = await generateProject({ ...projectInput(), examples: undefined });
    edit(files, 'site.config.js', /email: "[^"]*"/, 'email: "jo@example"');
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), files);
    const run = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/email address that is not an address\n\s+site\.config\.js:\d+/);
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists a line for the address typed by hand, and a file with no line for it', async () => {
    const run = async (plant: (files: ProjectFile[]) => void) => {
      const files = await generateProject({ ...projectInput(), examples: undefined });
      plant(files);
      const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), files);
      const out = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
      rmSync(dir, { recursive: true, force: true });
      return out;
    };
    // The generator writes the value in double quotes, with a comma. Both of these were typed by hand after that.
    for (const typed of ["email: 'jo@example',", 'email: "jo@example", // the owner']) {
      const out = await run((f) => edit(f, 'site.config.js', / {4}email: "[^"]*",/, `    ${typed}`));
      expect(out.status, typed).toBe(1);
      expect(out.stdout, typed).toMatch(/email address that is not an address\n\s+site\.config\.js:\d+/);
    }
    // The line for the address, deleted.
    const gone = await run((f) => edit(f, 'site.config.js', / {4}email: "[^"]*",\n/, ''));
    expect(gone.status).toBe(1);
    expect(gone.stdout).toMatch(/business detail that is not set/);
    // A line in single quotes with a real address is read, and passes.
    const real = await run((f) => edit(f, 'site.config.js', / {4}email: "[^"]*",/, "    email: 'hello@northside.example',"));
    expect(real.status).toBe(0);
  });

  it('prints OK for a site whose typed name, tagline and closing line hold SAMPLE, and lists the marker alone', async () => {
    // A marker is a // comment that holds the word SAMPLE (K.2). A visitor may type the word as well, and nothing holds a
    // business back from it: the name is the name. The generator writes each typed value into its file as it was typed.
    const typed = projectInput();
    typed.content.site.businessName = 'SAMPLE Studio';
    typed.content.site.tagline = 'CALL TODAY FOR A FREE SAMPLE';
    (typed.content.sections['contact'] as { successText?: string }).successText = 'Thanks! Your free SAMPLE is on its way.';
    const run = async (email: string) => {
      const files = await generateProject({ ...typed, examples: undefined, content: { ...typed.content, site: { ...typed.content.site, email } } });
      const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), files);
      const out = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
      rmSync(dir, { recursive: true, force: true });
      return out;
    };
    const ok = await run('hello@northside.example');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toBe('OK. Nothing is left to fix before launch.\n');
    // The address is not set. Its marker is on the line above it, and it is the one thing the check lists.
    const notSet = await run('');
    expect(notSet.status).toBe(1);
    expect(notSet.stdout).toMatch(/^Fix these 1 things before this website goes live:\n\n- a business detail that is not set\n {4}site\.config\.js:\d+\n {4}\/\/ SAMPLE: not set\./);
  });

  it('reads a file written with CR LF as one with LF, with a comment after the address and without', async () => {
    // Git for Windows writes CR LF into a checkout by default (core.autocrlf=true), and both ways to go live go through a
    // Git repository. With nothing after the value the CR was read as whitespace. After a // comment it was not, and a
    // real address was listed as one that is not an address.
    const run = async (email: string) => {
      const files = await generateProject({ ...projectInput(), examples: undefined });
      edit(files, 'site.config.js', / {4}email: "[^"]*",/, `    email: ${email}`);
      // Every line of the file ends in CR LF, as a checkout writes it.
      const config = files.find((f) => f.path === 'site.config.js')!;
      config.data = (config.data as string).replaceAll('\n', '\r\n');
      const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), files);
      const out = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
      rmSync(dir, { recursive: true, force: true });
      return out;
    };
    for (const email of ['"hello@northside.example",', '"hello@northside.example", // the owner']) {
      const out = await run(email);
      expect(out.status).toBe(0);
      expect(out.stdout).toBe('OK. Nothing is left to fix before launch.\n');
    }
    const typed = await run('"jo@example", // the owner');
    expect(typed.status).toBe(1);
    expect(typed.stdout).toMatch(/email address that is not an address\n\s+site\.config\.js:\d+/);
  });

  it('passes once they are gone', async () => {
    const files = await generateProject({ ...projectInput(), examples: undefined });
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-check-')), files);
    const run = () => spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
    expect(run().status).toBe(0);
    rmSync(dir, { recursive: true, force: true });
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/generated/checks.test.ts`
Expected: FAIL, `Failed to resolve import` for `structure.ts`.

- [ ] **Step 3: Port the kit’s check**

Read `Website Redesign Kit/scripts/check_site.py` and `Website Redesign Kit/04-qa-checklist.md`, section B. Port each thing the Python script looks for into `src/site/check/structure.ts`, so that the two agree on every fault marked `kit: true`. The codes and the rules are in Appendix K.1. `check-site.mjs` (Appendix K.2) is on disk from Task 1.11: the tests below run it as it is.

The kit's check reads the page's script for file names, and once reported `res.json()` as a missing file. Keep comments in the shipped script free of anything that ends in `.js`, unless that file exists.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/generated/checks.test.ts`
Expected: PASS, 28 tests, or 27 when Python is missing and the "NOT RUN" test reports it.

- [ ] **Step 5: Commit**

```bash
git add src/site/check src/site/generator/check-site.mjs tests/generated/checks.test.ts
git commit -m "Task 1.12: the structure check and check-site.mjs"
```

### Task 1.13: The gallery, the sheets, the layout sweep and the accessibility audit

**Files:**
- Create: `tests/tools/gallery.spec.ts`, `tests/tools/sheets.spec.ts`
- Modify: `playwright.config.ts` (adds a project `tools` for those two files)
- Create: `tests/helpers/vite.ts`, `tests/helpers/serve.ts`, `tests/sweep/sweep.ts`
- Test: `tests/sweep/layouts.spec.ts`

**Needs:** Task 1.12.
**Produces:** `library(path)` in `tests/helpers/vite.ts`, the one way a test in Playwright loads the library (K.3); `serveGallery(page, transform?)` and `serveProject(page, files)` in `tests/helpers/serve.ts`; `WIDTHS`, `layoutDocument(key, themeId, size)` and `measure()` in `tests/sweep/sweep.ts`.

- [ ] **Step 1: Write the failing test**

`tests/sweep/layouts.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');

test.describe.configure({ mode: 'parallel' });

/** The tags of the audit: WCAG 2.2 level AA, as the Global Constraints give them to an automated check. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Measures, in the page, a text that axe could not read for a gradient behind it. The colour of the text is held
 * against every colour that can be behind it, and the lowest ratio is the reading. Those colours are each solid
 * background colour of the element and of its ancestors up to the band, each gradient behind it, by its colour stops
 * and nine points sampled between two stops, and the same of a `::before` or `::after` of the element or of an
 * ancestor that is positioned, as a browser can paint it behind the text. The text is read too, at its own rects: an
 * element that is neither the element nor an ancestor of it, and that has a background or is an image, stands behind
 * the text. What the text needs is what the rule of axe asks of it: 4.5:1, or 3:1 for large text, which is 14pt bold
 * or 18pt. Anything here that is not read is "not measured", and the reading says what. Runs in the page.
 */
function measureContrast(target: string): { measured: boolean; minimum: number; ratio: number; text: string; ground: string; where: string; why: string } {
  type Rgba = { r: number; g: number; b: number; a: number };
  const none = { measured: false, minimum: 0, ratio: 0, text: '', ground: '', where: '', why: '' };
  const el = document.querySelector(target);
  if (!el) return { ...none, why: 'no element answers its selector' };
  const style = getComputedStyle(el);
  // As the rule of axe defines large text: 14pt bold or 18pt, with the size in points as axe works it out, 72 times the size in px, rounded up to a whole number and divided by 96.
  const weight = style.fontWeight;
  const bold = parseFloat(weight) >= 700 || weight === 'bold';
  const points = Math.ceil(parseFloat(style.fontSize) * 72) / 96;
  const minimum = bold ? (points < 14 ? 4.5 : 3) : points < 18 ? 4.5 : 3;
  // A colour as a browser writes it in a computed value: rgb(), rgba(), color(srgb ... / a) or transparent.
  const colour = (css: string): Rgba | null => {
    if (css === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const srgb = /^color\(srgb\s+([^)]+)\)$/.exec(css);
    const body = srgb?.[1] ?? /^rgba?\(([^)]+)\)$/.exec(css)?.[1];
    if (body === undefined) return null;
    const [r, g, b, a = '1'] = body.split(/[\s,/]+/).filter((part) => part !== '');
    if (r === undefined || g === undefined || b === undefined) return null;
    // rgb() writes each channel from 0 to 255, and color(srgb ...) from 0 to 1.
    const scale = srgb ? 1 : 255;
    const numbers = [Number(r) / scale, Number(g) / scale, Number(b) / scale, Number(a)];
    if (numbers.some((n) => Number.isNaN(n))) return null;
    return { r: numbers[0]!, g: numbers[1]!, b: numbers[2]!, a: numbers[3]! };
  };
  // A list as CSS writes it, with a comma inside parentheses kept: the images of a background, the arguments of a gradient.
  const list = (value: string): string[] => {
    const out: string[] = [];
    let depth = 0;
    let start = 0;
    for (let at = 0; at <= value.length; at++) {
      const ch = value[at];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      else if ((ch === ',' && depth === 0) || ch === undefined) {
        const part = value.slice(start, at).trim();
        if (part !== '') out.push(part);
        start = at + 1;
      }
    }
    return out;
  };
  // The colours a gradient paints, or null when it is not read here: a colour space other than srgb, or a stop that is not a colour and a place.
  const gradient = (image: string): Rgba[] | null => {
    const open = /^(?:repeating-)?(?:linear|radial|conic)-gradient\((.*)\)$/.exec(image);
    if (!open) return null;
    const args = list(open[1]!);
    let first = 0;
    if (/^in\s/.test(args[0] ?? '')) {
      if (!/^in\s+srgb(?:\s|$)/.test(args[0]!)) return null;
      first = 1;
    }
    // Where a gradient has no colour space, its first argument may be its geometry, as "90deg" or "to right".
    const head = args[first];
    if (head !== undefined && !/^(?:color\(|rgba?\(|#|[a-z]+$)/.test(head)) first += 1;
    const stops: Rgba[] = [];
    const places: (number | null)[] = [];
    for (const arg of args.slice(first)) {
      const stop = /^(color\([^)]*\)|rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|[a-z]+)\s*(.*)$/.exec(arg);
      const paint = stop ? colour(stop[1]!) : null;
      if (!stop || !paint) return null;
      const where = stop[2] ?? '';
      const place = where === '' ? null : /^(-?[\d.]+)(?:px|%)?$/.exec(where);
      if (where !== '' && !place) return null;
      stops.push(paint);
      places.push(place ? Number(place[1]) : null);
    }
    if (stops.length === 0) return null;
    // Between two stops that are not at one point, nine points as CSS interpolates them: in srgb, with the alpha carried.
    const paint = [...stops];
    stops.forEach((two, at) => {
      const one = stops[at - 1];
      const from = places[at - 1];
      const to = places[at];
      if (!one || (from !== null && from !== undefined && to !== null && to !== undefined && from === to)) return;
      for (let step = 1; step < 10; step++) {
        const t = step / 10;
        const alpha = one.a + (two.a - one.a) * t;
        if (alpha === 0) continue;
        paint.push({
          r: (one.r * one.a * (1 - t) + two.r * two.a * t) / alpha,
          g: (one.g * one.a * (1 - t) + two.g * two.a * t) / alpha,
          b: (one.b * one.a * (1 - t) + two.b * two.a * t) / alpha,
          a: alpha,
        });
      }
    });
    return paint;
  };
  const name = (at: Element): string => `${at.tagName.toLowerCase()}${typeof at.className === 'string' && at.className.trim() !== '' ? `.${at.className.trim().split(/\s+/).join('.')}` : ''}`;
  const text = colour(style.color);
  if (!text) return { ...none, why: `its colour is written as "${style.color}"` };
  // What stands behind the text, from the element up to the band: the topmost layer of the element first. Beneath the
  // fill of a band nothing shows, so the walk ends there. A layer carries the opacity of the box that paints it.
  const layers: { paint: Rgba[]; where: string }[] = [];
  const ancestors = new Set<Element>();
  for (let at = el.parentElement; at; at = at.parentElement) ancestors.add(at);
  let opacity = 1;
  let unreadable = '';
  // What one box paints behind the text of the element: its images, then its fill. A colour that is not read is said.
  const painted = (own: CSSStyleDeclaration, whose: string): Rgba | null => {
    const alpha = parseFloat(own.opacity);
    for (const image of own.backgroundImage === 'none' ? [] : list(own.backgroundImage)) {
      const paint = gradient(image);
      if (paint) layers.push({ paint: paint.map((part) => ({ ...part, a: part.a * alpha })), where: `a gradient on ${whose}` });
      else unreadable = `${whose} draws a background image that is not read here: "${image.slice(0, 40)}"`;
    }
    const fill = colour(own.backgroundColor);
    if (fill === null) unreadable = `${whose} fills with a colour that is not read here: "${own.backgroundColor}"`;
    else if (fill.a > 0) layers.push({ paint: [{ ...fill, a: fill.a * alpha }], where: `the fill of ${whose}` });
    return fill;
  };
  for (let at: Element | null = el; at && unreadable === ''; at = at.parentElement) {
    const own = getComputedStyle(at);
    opacity *= parseFloat(own.opacity);
    // A browser paints the last image first and the first on top, and the colour beneath them all.
    const fill = painted(own, name(at));
    // A ::before or ::after that a browser can paint behind the text: one that is positioned. One in the flow is painted beside the text.
    for (const pseudo of ['::before', '::after']) {
      const box = getComputedStyle(at, pseudo);
      if (unreadable !== '' || box.content === 'none' || box.content === 'normal' || box.display === 'none' || box.visibility === 'hidden') continue;
      if (box.position === 'absolute' || box.position === 'fixed' || (box.position === 'relative' && parseFloat(box.zIndex) < 0)) painted(box, `the ${pseudo} of ${name(at)}`);
    }
    if (fill !== null && fill.a === 1) break;
  }
  if (unreadable !== '') return { ...none, why: unreadable };
  // What stands behind the text and the walk never visits, read at the text itself: the elements a browser stacks at
  // the rects of the text, from the top down. One that is neither the element nor an ancestor of it, and that has a
  // background or is an image, an svg, a canvas, a video, an object or an iframe, is named. A line is brought into the
  // viewport to be read, and the page is scrolled back after.
  const behind = (): string[] => {
    const rectsOf = (): DOMRect[] => {
      const range = document.createRange();
      const rects: DOMRect[] = [];
      for (const child of el.childNodes) {
        if (child.nodeType === 3 && (child.nodeValue ?? '').trim() !== '') {
          range.selectNodeContents(child);
          rects.push(...range.getClientRects());
        }
      }
      return rects;
    };
    const hasABackground = (at: Element): boolean => {
      for (const pseudo of [null, '::before', '::after']) {
        const own = getComputedStyle(at, pseudo);
        const fill = colour(own.backgroundColor);
        if (pseudo !== null && own.content === 'none') continue;
        if (own.backgroundImage !== 'none' || fill === null || fill.a > 0) return true;
      }
      return false;
    };
    const graphic = (at: Element): boolean => at instanceof SVGElement || ['IMG', 'CANVAS', 'VIDEO', 'OBJECT', 'IFRAME'].includes(at.tagName);
    const said: string[] = [];
    const seen = new Set<Element>();
    const was = { left: window.scrollX, top: window.scrollY };
    try {
      const count = rectsOf().length;
      for (let line = 0; line < count; line++) {
        let rect = rectsOf()[line]!;
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          window.scrollTo({ left: was.left, top: was.top + rect.top - window.innerHeight / 2, behavior: 'instant' });
          rect = rectsOf()[line]!;
        }
        for (const part of [0.02, 0.25, 0.5, 0.75, 0.98]) {
          for (const other of document.elementsFromPoint(rect.left + rect.width * part, rect.top + rect.height / 2)) {
            if (seen.has(other) || other === el || ancestors.has(other)) continue;
            seen.add(other);
            if (graphic(other) || hasABackground(other)) said.push(`${name(other)}${graphic(other) ? ', an image,' : ''} stands behind the text, and it is neither the element nor an ancestor of it`);
          }
        }
      }
    } finally {
      window.scrollTo({ left: was.left, top: was.top, behavior: 'instant' });
    }
    return said;
  };
  const stray = behind();
  if (stray.length > 0) return { ...none, why: stray.join(', and ') };
  const over = (top: Rgba, bottom: Rgba): Rgba => {
    const alpha = top.a + bottom.a * (1 - top.a);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (one: number, two: number): number => (one * top.a + two * bottom.a * (1 - top.a)) / alpha;
    return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a: alpha };
  };
  // The page beneath everything is the canvas, which a browser paints white.
  let grounds: { paint: Rgba; where: string }[] = [{ paint: { r: 1, g: 1, b: 1, a: 1 }, where: 'the canvas' }];
  for (let at = layers.length - 1; at >= 0; at--) {
    const layer = layers[at]!;
    const next: { paint: Rgba; where: string }[] = [];
    for (const paint of layer.paint) {
      for (const ground of grounds) {
        const made = over(paint, ground.paint);
        if (!next.some((one) => one.paint.r === made.r && one.paint.g === made.g && one.paint.b === made.b && one.paint.a === made.a)) {
          next.push({ paint: made, where: paint.a > 0 ? layer.where : ground.where });
        }
      }
    }
    grounds = next;
  }
  const luminance = (c: Rgba): number => {
    const f = (n: number): number => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const hex = (c: Rgba): string =>
    [c.r, c.g, c.b].map((n) => Math.round(n * 255).toString(16).padStart(2, '0')).join('');
  let lowest = none;
  for (const ground of grounds) {
    // The text as it shows on that ground: its own colour at the opacity of its element and of those above it, over the ground.
    const ink = over({ ...text, a: text.a * opacity }, ground.paint);
    const ratio = (Math.max(luminance(ink), luminance(ground.paint)) + 0.05) / (Math.min(luminance(ink), luminance(ground.paint)) + 0.05);
    if (!lowest.measured || ratio < lowest.ratio) {
      lowest = { measured: true, minimum, ratio, text: `#${hex(ink)}`, ground: `#${hex(ground.paint)}`, where: ground.where, why: '' };
    }
  }
  return lowest;
}

/**
 * What the audit reports of a page: `found`, which must be empty, and what it measured. Every violation is in `found`,
 * as "rule: how many nodes: the elements", and so is an incomplete result of any rule but `color-contrast`: text at
 * 1:1 with its background is one, and it is invisible. That rule it measures where the page is, and only where axe
 * stopped for a gradient on the node or on an ancestor, as its result says. A node whose incomplete result is about
 * anything else is reported as "not measured", and that fails the audit as an incomplete result does. A node under
 * what the rule asks of it is in `found`, with its reading; one at or above it is in `measured`, with the same.
 */
async function audit(page: import('@playwright/test').Page): Promise<{ found: string[]; measured: string[] }> {
  const scan = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const found = scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`);
  const measured: string[] = [];
  const under: string[] = [];
  const unreadable: string[] = [];
  for (const rule of scan.incomplete) {
    if (rule.id !== 'color-contrast') {
      found.push(`${rule.id}: ${rule.nodes.length} nodes: ${rule.nodes.map((node) => node.target.join(' ')).join(', ')}`);
      continue;
    }
    for (const node of rule.nodes) {
      const target = node.target.join(' ');
      // What made axe stop, as its result says it. "bgGradient" is a gradient on the node or on an ancestor, which is read here. Anything else is not.
      const check = node.any.find((one: { id: string }) => one.id === 'color-contrast');
      const key = (check?.data as { messageKey?: string } | undefined)?.messageKey;
      const message: string = check?.message ?? key ?? 'no reason';
      const forAGradient = key === 'bgGradient' || (key === undefined && /background gradient/.test(message));
      const one = forAGradient
        ? await page.evaluate(measureContrast, target)
        : { measured: false, minimum: 0, ratio: 0, text: '', ground: '', where: '', why: `axe stopped for another reason: "${message}"` };
      if (!one.measured) unreadable.push(`${target}: ${one.why}`);
      else {
        const reading = `${target}: ${one.ratio.toFixed(2)}:1, ${one.text} on ${one.ground} (${one.where}), the least ${one.minimum}:1`;
        if (one.ratio < one.minimum) under.push(reading);
        else measured.push(reading);
      }
    }
  }
  if (unreadable.length > 0) found.push(`color-contrast: ${unreadable.length} nodes: not measured: ${unreadable.join('; ')}`);
  if (under.length > 0) found.push(`color-contrast: ${under.length} nodes: under what the rule asks, measured: ${under.join('; ')}`);
  return { found, measured };
}

for (const key of LAYOUTS.keys()) {
  for (const theme of THEMES) {
    for (const size of ['default', 'long', 'min', 'many'] as const) {
      test(`${key} on ${theme.id}, ${size} wording: no sideways scroll at ${WIDTHS.length} widths`, async ({ page }) => {
        await serveGallery(page);
        await page.goto(`http://site.test/${key}/${theme.id}/${size}.html`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const result = await page.evaluate(measure);
          expect(result.overflow, `${key} ${theme.id} ${size} at ${width}px: ${result.offenders.join(', ')}`).toBe(0);
        }
      });
    }

    for (const width of [390, 1280]) {
      test(`${key} on ${theme.id} at ${width}px: no accessibility violations`, async ({ page }) => {
        await serveGallery(page);
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/${key}/${theme.id}/default.html`);
        const { found, measured } = await audit(page);
        // What was measured is said, so that a report can quote it.
        for (const one of measured) console.log(`${key} on ${theme.id} at ${width}px, measured: ${one}`);
        expect(found, `${key} ${theme.id} at ${width}px`).toEqual([]);
      });
    }
  }
}

test('the sweep itself reports a layout known to overflow', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://site.test/${[...LAYOUTS.keys()][0]}/${THEMES[0]!.id}/default.html`);
  expect((await page.evaluate(measure)).overflow).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx playwright test --project=sweep tests/sweep/layouts.spec.ts`
Expected: FAIL, `Cannot find module '<root>\tests\helpers\vite' imported from <root>\tests\sweep\layouts.spec.ts`, then `No tests found`, because the harness of K.3 is not written yet. `<root>` is the folder of the project. Node writes it with `\` on Windows and with `/` on Linux.

- [ ] **Step 3: Write the harness and the gallery**

The harness is in Appendix K.3. It begins with `tests/helpers/vite.ts`: `library(path)`, which loads a module of the project through Vite, as `tests/helpers/page.ts` of Task 1.10 does, because the loader of Playwright cannot read `import.meta.glob` or `?raw`. `npm run gallery` writes one page per layout and theme to `gallery-out/`, plus an index page a person can open. `npm run sheets` screenshots one sheet per theme and section type, at 390px and at 1280px, into `artifacts/sheets/<theme>/<type>-<width>.png`. Each sheet shows every layout of that type in a column. A section type that has no layout yet is skipped with a reason, as `THEME` and `LAYOUT` narrow it. `THEME=bold npm run sheets` and `LAYOUT=offers-3 npm run sheets` narrow it to one theme or one layout.

- [ ] **Step 4: Run and see it pass**

Run: `npx playwright test --project=sweep`
Expected: PASS. 50 tests in 3 files, and all of them pass: this task's `layouts.spec.ts` runs 37 (six layouts, one theme, so 24 sweep tests, 12 accessibility tests and 1 test of the sweep), Task 1.10's `behaviours.spec.ts` 11 and Task 1.1's `smoke.spec.ts` 2. That is what a run showed on 2026-11-26, on `main` after Task 1.10 was corrected (#130).

- [ ] **Step 5: Look at the result**

Run: `npm run gallery && npm run sheets`
Expected: both exit with 0. `npm run sheets` runs 15 tests: 5 pass and write `artifacts/sheets/sunlit/<type>-390.png` and `-1280.png` for `header`, `hero`, `faq`, `contact` and `footer`, and 10 are skipped, each with the reason that its type has no layout yet. Put the sheets in your report.

- [ ] **Step 6: Commit**

```bash
git add tests playwright.config.ts
git commit -m "Task 1.13: gallery, sheets, layout sweep and accessibility audit"
```

### Task 1.14: A dark theme

**Files:**
- Create: `src/site/themes/bold.ts`, `src/site/themes/styles/bold.css`
- Create: `src/site/fonts/sources/archivo.json`, `public/fonts/archivo/*`
- Test: `tests/generated/engine.test.ts`, `tests/sweep/page.spec.ts`

**Needs:** Task 1.13.

A dark theme is added here, because the colour roles must be shown to work on a dark base before 145 more layouts are built on them.

- [ ] **Step 1: Write the failing tests**

`tests/generated/engine.test.ts`:

```ts
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES, fontFaces, getTheme } from '../../src/site/themes';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { generateProject } from '../../src/site/generator/project';
import { checkStructure } from '../../src/site/check/structure';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { projectInput } from '../fixtures/input';

/** The six layouts of Task 1.9, which every later test is built on. */
const REFERENCE_LAYOUTS = ['contact-1', 'faq-1', 'faq-2', 'footer-1', 'header-1', 'hero-1'];

/**
 * Every layout folder on the disk, as the catalog keys it: `src/site/sections/<type>/<n>/index.tsx` is "<type>-<n>". It is
 * read from the disk again, not from the catalog, so that the catalog can be held to it.
 */
const layoutsOnDisk = (): string[] =>
  SECTION_TYPES.flatMap((type) => {
    const folder = `src/site/sections/${type}`;
    return existsSync(folder) ? readdirSync(folder).filter((n) => /^\d+$/.test(n) && existsSync(`${folder}/${n}/index.tsx`)).map((n) => `${type}-${n}`) : [];
  });

/**
 * What is wrong with the keys of the catalog against the layout folders on the disk. The catalog is held to what exists,
 * in both directions, and to the six reference layouts: nothing else is typed by hand, so Task 2.2 adds its 144 layouts
 * without touching this. Nothing wrong gives an empty list.
 */
function catalogFaults(keys: readonly string[], folders: readonly string[]): string[] {
  const wrong: string[] = [];
  const noKey = folders.filter((key) => !keys.includes(key));
  if (noKey.length > 0) wrong.push(`layout folders on the disk that the catalog does not list: ${noKey.join(', ')}`);
  const noFolder = keys.filter((key) => !folders.includes(key));
  if (noFolder.length > 0) wrong.push(`layouts the catalog lists with no folder on the disk: ${noFolder.join(', ')}`);
  const missing = REFERENCE_LAYOUTS.filter((key) => !keys.includes(key));
  if (missing.length > 0) wrong.push(`reference layouts that the catalog does not list: ${missing.join(', ')}`);
  return wrong;
}

describe('the engine', () => {
  it('has a light theme and a dark one', () => {
    expect(THEMES.map((t) => t.base).sort()).toEqual(['dark', 'light']);
  });

  it('turns a design into a complete site on every theme', async () => {
    for (const theme of THEMES) {
      const input = projectInput();
      const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
      expect(checkStructure(await generateProject({ ...input, design })).errors, theme.id).toEqual([]);
    }
  });

  it('the dark theme ships its own font and a colour set that passes on its base', () => {
    const bold = getTheme('bold')!;
    expect(fontFaces(bold, 'fonts')).toContain('fonts/archivo/');
    expect(resolveColourSet({ preset: bold.colours.preset }, 'dark').pairs.every((p) => p.pass)).toBe(true);
  });

  it('lists the layouts that are on the disk, and the six reference layouts among them', () => {
    expect(catalogFaults([...LAYOUTS.keys()], layoutsOnDisk())).toEqual([]);
  });

  it('and the reading says each fault it is given', () => {
    // A layout put into the catalog by hand, with no folder. A folder the catalog leaves out. A reference layout gone.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], REFERENCE_LAYOUTS)).toEqual(['layouts the catalog lists with no folder on the disk: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS, [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual(['layout folders on the disk that the catalog does not list: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS.slice(0, -1), REFERENCE_LAYOUTS.slice(0, -1))).toEqual(['reference layouts that the catalog does not list: hero-1']);
    // With one layout more on both sides, nothing is wrong: six layouts or 150.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual([]);
  });
});
```

`tests/sweep/page.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Themes = typeof import('../../src/site/themes');
type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
const { serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');

for (const theme of THEMES) {
  test(`${theme.id}: the reference layouts together do not scroll sideways`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design }));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/index.html');
      expect((await page.evaluate(measure)).overflow, `${theme.id} at ${width}px`).toBe(0);
    }
  });
}
```

`page.spec.ts` loads `src/site/generator/project.ts` through `library()` (K.3). It is the generator as Task 1.11 leaves it on its own day: as G.2 prints it, `project.ts` imports `./legal`, `../consent/banner` and `../consent/tools`, which later tasks make, and #24 settles which of its lines Task 1.11 leaves out until each file exists.

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/generated/engine.test.ts`
Expected: FAIL on "has a light theme and a dark one", because only Sunlit exists.

- [ ] **Step 3: Add the theme**

Add `src/site/fonts/sources/archivo.json` with `@fontsource-variable/archivo` and the file `archivo-latin-wght-normal.woff2`. Install that package at the version the table of Global Constraints gives for the Fontsource packages, 5.3.0, which the npm registry still showed on 2026-11-26: `npm install --save-dev @fontsource-variable/archivo@5.3.0`. Then run `node scripts/copy-fonts.mjs`. The theme is Appendix D.4. Its default colour set is `ember`: `src/site/tokens/presets/ember.ts`, which Task 1.5 made from Appendix C.4, so it is not made again here. It must pass on both bases.

- [ ] **Step 4: Run everything**

Run: `npm run check`
Expected: all green once #24 has settled what the generator of Task 1.11 imports. Under Bold the audit of Task 1.13 measures what axe cannot read (K.3): the grid of D.4 makes axe report `color-contrast` as incomplete on the pages of `header-1`, `hero-1` and `faq-1` at 390px and at 1280px, and the audit measures their text over the grid, 30 nodes in a run on 2026-11-27 with the lowest at 6.21:1, so all 12 audits pass. Without that measurement the 6 audits of those pages fail. Record the numbers from the sweep and from the random colour test in your report. Not run on 2026-11-26: the two page tests of `tests/sweep/page.spec.ts`. A copy of the plan's files cannot load them: `project.ts` as G.2 prints it imports modules that later tasks make, as said under `page.spec.ts`, and the run stops at the first, `../consent/banner`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Task 1.14: the Bold theme"
```

### Task 1.15: A client site's legal pages and search details

**Files:**
- Create: `src/site/generator/legal/index.ts`, `fields.ts`, `pages.ts`
- Create: `src/site/consent/tools.ts`, `src/site/consent/banner.ts` (M.1 and M.2, copied whole: `pages.ts` imports `consentBanner` and `heldScripts` from `./banner`, and a task may not import a file a later task makes. Task 1.16 lists `banner.ts` under Modify)
- Create: `src/site/generator/legal/privacy.html`, `terms.html`, `cookies.html`, `accessibility.html`
- Modify: `src/site/generator/project.ts`, `render.tsx`, `head.ts`, `worker/sitemap.xml`, `guides/README.md`, `guides/SETUP-GUIDE.md`, `guides/HANDOFF.md`, `check-site.mjs`
- Modify: `src/site/parts/index.tsx` (the `LegalLinks` part, which draws a footer's legal links: D.3 and E.5), `src/site/sections/footer/1/index.tsx` (it draws them with that part), `src/site/parts/parts.css` (styles for long text), the reference layouts of E.5 that link to a section, `src/site/check/structure.ts`
- Modify tests: `tests/fixtures/input.ts`, `tests/generated/project.test.ts`, `tests/generated/checks.test.ts`, `tests/sweep/page.spec.ts`, `tests/helpers/serve.ts`, `tests/unit/contract.test.ts` (it gains a check on links)
- Test: `tests/generated/legal.test.ts`, `tests/sweep/legal.spec.ts`

**Needs:** Task 1.14.
**Produces:** `LEGAL_PAGES`, `legalTitle(pageTitle, businessName)`, `formFieldsOf(body)`, `legalPages(input, home, remember)`, `prioritiseHero(body)`, `relativeTo(from, target)`, `appendLegalLinks(design, content, href, legal)`, `renderSubPage(input, article)`, `GenerateInput.legal`, `GenerateInput.tools`; and, because `pages.ts` imports them and this task makes their files, `ConsentTool`, `ActiveTool`, `CONSENT_TOOLS`, `consentBanner(tools, options)`, `heldScripts(tools)` (M.1 and M.2).

What this adds, and the rules it keeps:

- **Four pages in every download:** `public/privacy/index.html`, `public/terms/index.html`, `public/cookies/index.html` and `public/accessibility/index.html`. `GenerateInput.legal` is on unless it is set to `false`.
- **Each page uses the site's own header and footer**, so it looks like the site and its links work. Between them are one `h1` and the text.
- **The text is built from the site.** What the form asks for is read from the rendered home page. The business name and the contact email come from the content. The date is the day of the download.
- **What only the client can know is a marked blank:** `<span data-sample data-blank="retention">[SAMPLE: how long enquiries are kept]</span>`. There are six, as N.3's table counts them: `retention`, `response`, `address`, `region` and `checked`, and `email` when the client gave no address. The structure check lists them as things to fix. `check-site.mjs` does not pass while one remains.
- **Addresses are relative**, as the kit's Step 7 asks. From the home page a legal page is `privacy/`. From a legal page the home page's sections are `../#contact`. Every stylesheet, script and image on a legal page starts with `../`.
- **The footer links to all four pages**, on every page. What the client typed as legal links comes first. The preview shows the same links, so the client sees what they will get.
- **The wording is a draft for a lawyer.** `HANDOFF.md` says so. The page itself reads as finished.
- **The head of every page follows the kit's Step 5.3, in its order.** This task adds a theme colour and the link-preview tags, which were missing from Appendix F.4.
- **The title follows the kit's form** when the client gave the parts: `<business name> — <what it sells> in <area>`. If that is over 60 characters, then `<business name> — <tagline>` if the tagline fits and is the client's own. Otherwise the business name.
- **A legal page's title is never over 60 characters either.** `TITLE_TOO_LONG` is an error, and a business name may be 60 characters on its own. The title is `<page> | <business name>` while the whole fits in 60 characters. Otherwise it is `<page> | ` and as many whole words of the business's name as fit, cut between words, and a last word that only joins two others ("and", "for", "&") is left off. When not one word of the name fits, the title is `<page>` alone (N.2, `legalTitle`).
- **The description** is the first of these that is 70 to 160 characters and is not an example: the hero's sentence, then the tagline. If none fits, the page has no description and the structure check lists it as something to fix.
- **Every page names the link-preview picture when one was drawn.** G.2 works `og` out once, gives it to the home page, and hands it to `legalPages` in `home`. Each legal page is given the same `og`, so the five tags of F.4 are on the home page and on the four legal pages alike. Without a picture, no page has them.
- **The hero's photo is fetched first.** It is never loaded late, it carries `fetchpriority="high"`, and the head holds a preload for it.
- **The sitemap lists every page.** The kit's document says "the one page". The owner asked for legal pages, so this is the one place where the plan adds to the kit's list.
- **The kit's check reads `public/index.html` only.** It was run on a stand-in site on 2026-11-24: it does not object to the extra pages, and it does not notice when one is missing. So the structure check reads every page.

- [ ] **Step 1: Write the failing tests**

`tests/generated/legal.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { checkStructure } from '../../src/site/check/structure';
import { LEGAL_PAGES } from '../../src/site/generator/legal';
import { generateProject, type GenerateInput, type ProjectFile } from '../../src/site/generator/project';
import { projectInput, projectInputWithFittingWording } from '../fixtures/input';
import { textOf } from '../helpers/project';

const heroId = (input: GenerateInput) => input.design.sections.find((section) => section.type === 'hero')!.id;
/** A hero sentence of a known length, so the description can be checked exactly. */
const SENTENCE = 'A sentence of a known length between seventy and one hundred and sixty characters.';
/** A business name of 60 characters, the most the content step takes. A title has to stay within 60 with it. */
const LONGEST_NAME = 'Northside Home Services and Repairs for Houses and Flats Ltd';
/**
 * A business name of 48 characters. On the Terms of use, "Maintenance" fills the room exactly when each space between
 * two words is counted once. It is kept, and it would be left out if a space were counted twice.
 */
const EXACT_NAME = 'Green Acre Landscaping and Garden Maintenance Co';
const FOLDERS = ['', ...LEGAL_PAGES.map((page) => `${page.slug}/`)];
const files = await generateProject(projectInputWithFittingWording());
const text = (path: string) => textOf(files.find((f) => f.path === path)!.data);
/** The entities the head writes, as a browser reads them. The ampersand is read last, so that "&amp;lt;" stays "&lt;". */
const unescape = (text: string): string => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** The title of one page of a download, as a search engine reads it: its entities read as their characters. `folder` is "" for the home page. */
const titleOf = (made: ProjectFile[], folder: string): string =>
  unescape(/<title>([^<]*)<\/title>/.exec(textOf(made.find((f) => f.path === `public/${folder}index.html`)!.data))![1]!);

describe('the legal pages of a client site', () => {
  it('has the four pages, each with one h1, its own title of at most 60 characters, its own description, its own address and the picture', async () => {
    // A few bytes stand in for the picture the owner's browser draws.
    const drawn = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    // The five tags the head of a page writes for the picture (F.4). The alt is the business name.
    const tagsOf = (businessName: string): string[] => [
      '<meta property="og:image" content="https://northside.example/og.jpg" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      `<meta property="og:image:alt" content="${businessName}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
    ];
    // The second name is 60 characters. After a page's name come as many whole words of the business's name as fit
    // in 60 characters, and a word that only joins two others is left off. So the Accessibility statement keeps
    // "Northside Home Services": the next word would be "and", and nothing after it fits. The third name shows that
    // every word that fits is kept: on the Terms of use, "Maintenance" fills the room exactly.
    const names = [
      { businessName: 'Northside Home Services', after: {} as Record<string, string> },
      { businessName: LONGEST_NAME, after: { privacy: 'Northside Home Services and Repairs', terms: 'Northside Home Services and Repairs', cookies: 'Northside Home Services and Repairs', accessibility: 'Northside Home Services' } },
      { businessName: EXACT_NAME, after: { privacy: 'Green Acre Landscaping and Garden', terms: 'Green Acre Landscaping and Garden Maintenance', cookies: 'Green Acre Landscaping and Garden', accessibility: 'Green Acre Landscaping and Garden' } },
    ];
    for (const { businessName, after } of names) {
      const input = projectInputWithFittingWording();
      input.content.site.businessName = businessName;
      const made = await generateProject({ ...input, ogImage: drawn });
      const tags = tagsOf(businessName);
      // No page's title is over 60 characters, and no two pages share one.
      const titles = FOLDERS.map((folder) => titleOf(made, folder));
      for (const title of titles) expect(title.length, title).toBeLessThanOrEqual(60);
      expect(new Set(titles).size).toBe(5);
      for (const page of LEGAL_PAGES) {
        const html = textOf(made.find((f) => f.path === `public/${page.slug}/index.html`)!.data);
        expect(html.match(/<h1[ >]/g), page.slug).toHaveLength(1);
        expect(html, businessName).toContain(`<title>${page.title} | ${after[page.slug] ?? businessName}</title>`);
        expect(html).toContain(`<meta name="description" content="${page.description}" />`);
        expect(html).toContain(`<link rel="canonical" href="https://northside.example/${page.slug}/" />`);
        // Every legal page names the picture, with the five tags the home page has.
        for (const tag of tags) expect(html, `${businessName}: ${page.slug}`).toContain(tag);
      }
    }
    // No picture drawn: no legal page names one.
    const bare = await generateProject(projectInputWithFittingWording());
    for (const page of LEGAL_PAGES) {
      const html = textOf(bare.find((f) => f.path === `public/${page.slug}/index.html`)!.data);
      for (const tag of tagsOf('Northside Home Services')) expect(html, page.slug).not.toContain(tag);
    }
  });

  it('measures a title as a visitor reads it: a name with a quote and an ampersand gives no TITLE_TOO_LONG on any page', async () => {
    // The head writes the name as entities, and the title is cut to 60 characters as typed. Northside "Homes" &
    // Gardens is 27 characters to a reader and 41 on the page, so measured raw the Accessibility statement's title
    // would be 67. The structure check reads it as a reader does.
    const input = projectInputWithFittingWording();
    input.content.site.businessName = 'Northside "Homes" & Gardens';
    const made = await generateProject(input);
    expect(checkStructure(made).errors).toEqual([]);
    expect(textOf(made.find((f) => f.path === 'public/accessibility/index.html')!.data)).toContain('<title>Accessibility statement | Northside &quot;Homes&quot; &amp; Gardens</title>');
    for (const folder of FOLDERS) expect(titleOf(made, folder).length, folder).toBeLessThanOrEqual(60);
    expect(titleOf(made, 'accessibility/')).toBe('Accessibility statement | Northside "Homes" & Gardens');
  });

  it('gives every legal page a description a search engine can show', () => {
    for (const page of LEGAL_PAGES) {
      expect(page.description.length, page.slug).toBeGreaterThanOrEqual(70);
      expect(page.description.length, page.slug).toBeLessThanOrEqual(160);
    }
  });

  it('links all four pages from the footer of every page, with relative addresses', () => {
    for (const from of FOLDERS) {
      // Only the footer counts, so four links drawn in a header's menu do not pass this (the `LegalLinks` part, D.3).
      const footer = /<footer\b[\s\S]*?<\/footer>/.exec(text(`public/${from}index.html`))![0]!;
      for (const page of LEGAL_PAGES) expect(footer, `${from} to ${page.slug}`).toContain(`href="${from ? '../' : ''}${page.slug}/"`);
    }
    for (const page of LEGAL_PAGES) {
      const html = text(`public/${page.slug}/index.html`);
      expect(html).toContain('href="../styles.css"');
      // The two fonts are preloaded from the folder above too (F.4): no preload names "fonts/…" from the page's own folder.
      const fonts = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map((m) => m[1]!);
      expect(fonts.length, page.slug).toBeGreaterThan(0);
      for (const font of fonts) expect(font, page.slug).toMatch(/^\.\.\/fonts\/[\w.-]+\/[\w.-]+\.woff2$/);
      // The skip link to "#main" is the one in-page link a legal page may have.
      // Only an <a> is a link: an icon is used through its own address, "#i-phone", and is no link.
      expect([...html.matchAll(/<a\b[^>]*\shref="(#[a-z][^"]*)"/g)].map((m) => m[1])).toEqual(['#main']);
    }
  });

  it('points every link to a section on a legal page at the home page, and keeps it inside the home page', async () => {
    // A footer with no links of its own lists the sections, as the header does.
    const input = projectInputWithFittingWording();
    input.content.sections.footer = { ...input.content.sections.footer, links: [] };
    const own = await generateProject(input);
    const linksToASection = (path: string): string[] => {
      const html = textOf(own.find((f) => f.path === path)!.data);
      return ['header', 'footer'].flatMap((tag) => {
        const part = new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(html)![0]!;
        // Only a link counts. An icon is used through its own address, "#i-phone", and is no link.
        return [...part.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]!);
      }).filter((href) => /^(\.\.\/)?#[a-z0-9-]+$/.test(href));
    };
    // The header writes its menu twice, in the bar and in the panel.
    expect([...new Set(linksToASection('public/privacy/index.html'))]).toEqual(['../#faq', '../#contact']);
    expect([...new Set(linksToASection('public/index.html'))]).toEqual(['#faq', '#contact']);
  });

  it('says what the form really asks for, read from the page itself', () => {
    const home = text('public/index.html');
    const privacy = text('public/privacy/index.html');
    const asked = [...home.matchAll(/<(?:input|select|textarea)\b[^>]*\sname="([^"]+)"/g)].map((m) => m[1]!).filter((name) => name !== 'website');
    expect(asked).toContain('name');
    expect(asked).toContain('email');
    const listed = [...privacy.matchAll(/<li data-field="([^"]+)">([^<]*)<\/li>/g)].map((m) => [m[1]!, m[2]!] as const);
    expect(listed.map(([name]) => name)).toEqual(asked);
    expect(listed[0]).toEqual(['name', 'your name']);
    expect(privacy).toContain('Northside Home Services');
  });

  it('marks what only the client can know, and the check lists every mark', () => {
    const { errors, mustFix } = checkStructure(files);
    expect(errors).toEqual([]);
    expect(mustFix.filter((m) => m.kind === 'legal').map((m) => `${m.path}: ${m.detail}`).sort()).toEqual([
      'public/accessibility/index.html: checked',
      'public/accessibility/index.html: response',
      'public/privacy/index.html: address',
      'public/privacy/index.html: region',
      'public/privacy/index.html: response',
      'public/privacy/index.html: retention',
      'public/terms/index.html: address',
      'public/terms/index.html: region',
    ]);
  });

  it('can be switched off, and then there are no legal pages and no legal links', async () => {
    const bare = await generateProject({ ...projectInputWithFittingWording(), legal: false });
    expect(bare.map((f) => f.path).filter((p) => p.endsWith('/index.html'))).toEqual(['public/index.html']);
    expect(textOf(bare.find((f) => f.path === 'public/index.html')!.data)).not.toContain('href="privacy/"');
  });

  it('fetches the hero photo first and never late', () => {
    const html = text('public/index.html');
    // The root is written class="s-hero-1 ui-band-page" (D.3, `Section`), so the class is found by its own edges and not by a space before it.
    const hero = /<section\b[^>]*\bs-hero-\d+\b[^>]*>/.exec(html);
    expect(hero).not.toBeNull();
    const image = /<img\b[^>]*>/.exec(html.slice(hero!.index))![0];
    expect(image).toContain('fetchpriority="high"');
    expect(image).toContain('loading="eager"');
    expect(html).toMatch(/<link rel="preload" as="image" imagesrcset="[^"]+" imagesizes="[^"]+" fetchpriority="high" \/>/);
  });

  it('keeps the title within 60 characters, and finds a description of 70 to 160', () => {
    const html = text('public/index.html');
    const title = /<title>([^<]*)<\/title>/.exec(html)![1]!;
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title).toContain('Northside Home Services');
    expect(/<meta name="description" content="([^"]*)" \/>/.exec(html)![1]).toBe(SENTENCE);
    expect(html).toMatch(/<meta name="theme-color" content="#[0-9a-f]{6}" \/>/);
    expect(html.indexOf('name="theme-color"')).toBeLessThan(html.indexOf('rel="canonical"'));
  });

  it('leaves the description out rather than use one that is too long, and says so', async () => {
    const long = projectInput();
    const id = heroId(long);
    long.content.sections[id] = { ...long.content.sections[id], subheadline: 'x'.repeat(200) } as (typeof long.content.sections)[string];
    long.content.site.tagline = 'x'.repeat(200);
    const made = await generateProject(long);
    expect(textOf(made.find((f) => f.path === 'public/index.html')!.data)).not.toContain('name="description"');
    expect(checkStructure(made).mustFix.map((m) => m.kind)).toContain('description');
  });

  it('lists every page in the sitemap, once', () => {
    const listed = [...text('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!).sort();
    expect(listed).toEqual(['https://northside.example/', ...LEGAL_PAGES.map((page) => `https://northside.example/${page.slug}/`)].sort());
  });
});
```

`tests/sweep/legal.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The library and its helpers come through Vite, because Playwright cannot import them (K.3). The types are named
// with `typeof import(...)`, which TypeScript erases.
const { THEMES } = await library<typeof import('../../src/site/themes')>('/src/site/themes/index.ts');
const { LEGAL_PAGES } = await library<typeof import('../../src/site/generator/legal')>('/src/site/generator/legal/index.ts');
const { generateProject } = await library<typeof import('../../src/site/generator/project')>('/src/site/generator/project.ts');
const { projectInput } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { serveProject } = await library<typeof import('../helpers/serve')>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<typeof import('./sweep')>('/tests/sweep/sweep.ts');

const FOLDERS = ['', ...LEGAL_PAGES.map((page) => `${page.slug}/`)];

for (const theme of THEMES) {
  test(`${theme.id}: the legal pages do not scroll sideways, and their links work`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design }));
    for (const path of FOLDERS) {
      await page.goto(`http://site.test/${path}`);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        expect((await page.evaluate(measure)).overflow, `${path} at ${width}px`).toBe(0);
      }
    }
    await page.goto('http://site.test/');
    // The default wording gives the footer three legal links of its own, and all three say "Privacy" (B.5: the label's
    // example). The link to the Accessibility statement is the one that is on the page once.
    await page.getByRole('contentinfo').getByRole('link', { name: 'Accessibility', exact: true }).click();
    await expect(page).toHaveURL('http://site.test/accessibility/');
    await page.getByRole('banner').getByRole('link', { name: 'Contact', exact: true }).click();
    await expect(page).toHaveURL('http://site.test/#contact');
  });
}

test('the legal pages have no accessibility violations', async ({ page }) => {
  await serveProject(page, await generateProject(projectInput()));
  await page.setViewportSize({ width: 390, height: 800 });
  for (const path of FOLDERS.slice(1)) {
    await page.goto(`http://site.test/${path}`);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.map((v) => `${path} ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/generated/legal.test.ts`
Expected: FAIL, `Failed to resolve import` for `../../src/site/generator/legal`.

- [ ] **Step 3: Write the pages and the search details**

The code is in Appendix N.2 and the text of the four templates is in Appendix N.3. Each `{{token}}` in a template is filled, or the build throws. `src/site/consent/tools.ts` and `src/site/consent/banner.ts` are Appendix M.1 and M.2, copied whole in this task, because N.2's `pages.ts` imports them.

- `render.tsx`: `renderBody` calls `appendLegalLinks` first. `renderSubPage` writes a legal page from the design's header, the article and the design's footer.
- **Links are written with `ctx.href`.** The `NavLinks` part and every layout that links to a section (a header's button to the contact form, for example) call `ctx.href('#contact')` and never write `href="#…"` of their own. A link written by hand breaks on a legal page, where the section is on another page. The contract test of Task 1.9 gains a check: the reference layouts, rendered for a page in a folder, hold no bare `href="#section"`.
- The builder's preview gives `href` its own answer: an in-page link that goes nowhere, because there is nowhere to go. So the preview shows the four legal links in the footer, and clicking one does nothing.
- `head.ts`: `prioritiseHero` and `relativeTo` (Appendix G.2, under the generator).
- `project.ts`: every line of Appendix G.2 marked `(Task 1.15)`, written where it stands in the block: the preload for the hero, the four pages with the picture each is given, the addresses relative to a page's own folder, the sitemap, and the lines that hold a tool, because this task makes `tools.ts` and `banner.ts`: the `tools` field of `GenerateInput`, the tools the owner chose, the banner and the held tools given to a page, and the origins of the security policy (`originsOf`, G.2). The title and the description are Task 1.11's already, because the test of the head there reads them. This task holds every page to the same rules.
- `renderDocument`: the head in the order of Appendix F.4, and three new fields on `page`: `body`, `bodyStart` and `heldScripts`. `bodyStart` is the banner and `heldScripts` the tools, held, both written where a tool is switched on.
- `tests/fixtures/input.ts` gains a second fixture, because a test of the title and the description must know their length:

```ts
/** The seed, with a tagline and a hero sentence of a known length. The tests of the title and the description build on it. */
export function projectInputWithFittingWording(size: 'default' | 'long' | 'min' | 'many' = 'default'): GenerateInput {
  const input = projectInput(size);
  const hero = input.design.sections.find((section) => section.type === 'hero')!;
  input.content.site.tagline = 'Done well, every time.';
  input.content.sections[hero.id] = { ...input.content.sections[hero.id], subheadline: 'A sentence of a known length between seventy and one hundred and sixty characters.' } as (typeof input.content.sections)[string];
  return input;
}
```

- `tests/generated/project.test.ts`: the list of files that "writes exactly the files of Appendix G.1" expects gains the four legal pages. In sorted order they are `public/accessibility/index.html` and `public/cookies/index.html`, then, after the images, `public/privacy/index.html` and `public/terms/index.html`. The test "writes what the visitor typed into the head of a page as text, never as markup" reads the head of the four pages as well. The file gains `import { LEGAL_PAGES, legalTitle } from '../../src/site/generator/legal';`, and the test gains one line after `pages` is made. A legal page is given the picture the home page was given (N.2), so each of the four has the typed name in the alt of the picture too. Its title is what `legalTitle` makes of the page's name and the business name, which is not the two laid end to end once that is over 60 characters:

```ts
    // The legal pages of Task 1.15. Each has the typed name in its title, cut to 60 characters, in the name of its site and in the alt of its picture.
    pages.push(...LEGAL_PAGES.map((page) => ({ path: `public/${page.slug}/index.html`, title: legalTitle(page.title, site.businessName), description: page.description, alt: site.businessName })));
```
- `tests/helpers/serve.ts`: a path that ends in `/` is a page. Serve `<path>index.html` for it.
- The guides: Appendix G.5 gains a section in each of the three.

- [ ] **Step 4: Teach the checks about pages, and prove each new one fails**

`src/site/check/structure.ts` now works page by page. A page is `public/index.html` or `public/<name>/index.html`. Every rule that reads a page runs on each page, and resolves relative addresses from the page's own folder. The new codes are in Appendix K.1. A folder link such as `privacy/` is a reference to `privacy/index.html`, so a missing page is `MISSING_FILE`.

Add these faults to the list in `tests/generated/checks.test.ts`, with its `drop` helper next to `edit` and `add`:

```ts
const drop = (path: string) => (files: ProjectFile[]) => {
  const at = files.findIndex((f) => f.path === path);
  if (at < 0) throw new Error(`There is no ${path} to drop.`);
  files.splice(at, 1);
};
```

```ts
  { name: 'a legal page that is missing', code: 'LEGAL_PAGE_MISSING', plant: drop('public/privacy/index.html') },
  { name: 'a title that is too long for a results page', code: 'TITLE_TOO_LONG', plant: (f) => edit(f, 'public/index.html', /<title>[^<]*<\/title>/, `<title>${'A very long title '.repeat(4)}</title>`) },
  { name: 'a description that is too long for a results page', code: 'DESCRIPTION_TOO_LONG', plant: (f) => edit(f, 'public/index.html', /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${'word '.repeat(40)}" />`) },
  { name: 'a page with no title', code: 'TITLE_MISSING', plant: (f) => edit(f, 'public/terms/index.html', /<title>[^<]*<\/title>/, '') },
  { name: 'a page with no canonical address', code: 'CANONICAL_MISSING', plant: (f) => edit(f, 'public/terms/index.html', /<link rel="canonical" href="[^"]*" \/>/, '') },
  { name: 'a hero photo that loads late', code: 'HERO_IMAGE_LAZY', plant: (f) => edit(f, 'public/index.html', 'loading="eager" fetchpriority="high"', 'loading="lazy"') },
  { name: 'a page the sitemap leaves out', code: 'PAGE_NOT_LISTED', plant: (f) => edit(f, 'public/sitemap.xml', /<url>\s*<loc>https:\/\/northside\.example\/privacy\/<\/loc>[\s\S]*?<\/url>/, '') },
  { name: 'a title that another page uses', code: 'TITLE_USED', plant: (f) => edit(f, 'public/terms/index.html', '<title>Terms of use | Northside Home Services</title>', '<title>Privacy policy | Northside Home Services</title>') },
  { name: 'a description that another page uses', code: 'DESCRIPTION_USED', plant: (f) => edit(f, 'public/terms/index.html', /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${LEGAL_PAGES[0]!.description}" />`) },
  { name: 'a site that ships a picture no page names', code: 'SHARE_TAGS', plant: add('public/og.jpg', 'a picture, standing in') },
  // A legal page preloads its fonts from the folder above (F.4). Without the "../" the page asks for a file that is not there.
  { name: 'a font of a legal page preloaded from its own folder', code: 'MISSING_FILE', plant: (f) => edit(f, 'public/privacy/index.html', 'href="../fonts/', 'href="fonts/') },
```

These faults are planted into the site that `projectInputWithFittingWording()` makes, so the one that edits the description finds a description to edit. `planted` in `tests/generated/checks.test.ts` uses that fixture from this task on. One test changes its expectation, "lists samples, placeholders and unset settings as things to fix, not as errors": it now expects the kinds `sample`, `placeholder`, `config`, `legal` and `description`.

The last three faults are here and not in Task 1.12, because they need what this task first makes: a second page, and the tags for link previews. `tests/generated/checks.test.ts` imports `LEGAL_PAGES` for the one that copies a page's description onto another. The one for `SHARE_TAGS` needs a picture, and the fixture draws none, so no page names one: it ships `public/og.jpg` itself. Every page then lacks the five tags of the picture while it keeps `og:title` and `og:url`, so what is reported is the picture's rule alone. The stray file is an `UNUSED_FILE` as well, because no page refers to it: the test looks for `SHARE_TAGS` only.

A title is measured as a visitor reads it (K.1): the text of `<title>` is unescaped first, so `&quot;` is one character and not six. Measured raw, a title of 60 characters as typed with entities in it was reported, and so was the Accessibility statement of a business whose name holds a quote. `tests/generated/checks.test.ts` gains one test of its own, beside its faults:

```ts
  it('measures a title as a visitor reads it: 60 characters as typed, with entities in it, is not too long, and 61 is', async () => {
    // The head writes a quote as "&quot;" and an ampersand as "&amp;": one character to a reader, and more on the page.
    // Measured raw, the first title would be 74 characters and the second 75 (K.1).
    const typed = 'A "quoted" title of sixty characters, with an & within it!!!';
    expect(typed.length).toBe(60);
    const escaped = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    expect(escaped(typed).length).toBe(74);
    const titled = async (title: string) => checkStructure(await planted((f) => edit(f, 'public/terms/index.html', /<title>[^<]*<\/title>/, `<title>${escaped(title)}</title>`)));
    expect((await titled(typed)).errors).toEqual([]);
    expect((await titled(`${typed}!`)).errors.map((e) => e.code)).toEqual(['TITLE_TOO_LONG']);
  });
```

`src/site/generator/check-site.mjs` reads every page, and lists a blank in a legal page as "a detail in a legal page that is not set". Its new loop is in Appendix K.2. Add one assertion to its test: the output of `projectInput()` contains that sentence, because the default site carries all five blanks.

From this task on, four tests of `check-site.mjs` add `legal: false` to their call of `generateProject`: "lists a line for the address typed by hand, and a file with no line for it", "prints OK for a site whose typed name, tagline and closing line hold SAMPLE, and lists the marker alone", "reads a file written with CR LF as one with LF, with a comment after the address and without", and "passes once they are gone". A download with its legal pages carries blanks by design, so with the pages on the check never prints `OK`, and four of those tests expect a status of 0. The call in the first test of `check-site.mjs`, "does not pass while a sample, a placeholder or an unset setting remains", is left as it is, because that test needs the legal pages: with `legal: false` its download has no blank to list, and the assertion this step adds to it would fail.

- [ ] **Step 5: Run everything**

Run: `npm run check`
Expected: all green. Record the numbers from the sweep in your report.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Task 1.15: legal pages and search details for a client site"
```

### Task 1.16: The cookie banner and the consent interaction

**Files:**
- Create: `src/site/behaviours/consent.js`
- Modify: `src/site/consent/banner.ts` (Task 1.15 made it from M.2; it is listed here because this task owns the banner's tests and may change it)
- Modify: `src/site/generator/scripts.ts` (it gains the import of `consent.js`, and `SOURCES` gives that interaction its text, as Step 3 says. `BEHAVIOURS` names `consent` from E.1 on, so `src/site/contract/section.ts` does not change in this task, #137), `project.ts`, `legal/pages.ts`, `worker/_headers`, `guides/README.md`, `guides/SETUP-GUIDE.md`, `guides/HANDOFF.md`
- Modify: `src/site/parts/parts.css` (the banner's styles), `src/site/check/structure.ts`
- Modify tests: `tests/generated/project.test.ts`, `tests/generated/checks.test.ts`
- Test: `tests/sweep/consent.spec.ts`, `tests/unit/consent.test.ts`

**Needs:** Task 1.15.
**Produces:** the `consent` interaction. `ConsentTool`, `ActiveTool`, `CONSENT_TOOLS`, `consentBanner(tools, options)`, `heldScripts(tools)` and `GenerateInput.tools` are Task 1.15's, since it makes `tools.ts` and `banner.ts` and the lines of G.2 that hold a tool.

The rules of consent. The code is in Appendix M.

- **A tool is one script from another server.** Every tool on the list needs a yes, including the ones that set no cookie. Each one learns something about what a visitor does.
- **No tool, no banner, no cookie.** That is the default, and `projectInput()` stays that way.
- **With a tool switched on**, the home page holds that tool as a script the browser will not run (`type="text/plain"`) and the banner, hidden until the consent script opens it. Without JavaScript, neither ever runs.
- **The Cookie policy page keeps the banner open**, so a choice can be changed there. It says which choice is stored.
- **"Accept" and "Reject" have the same markup** apart from their names. A unit test proves it, so neither can quietly become smaller or paler.
- **A choice is kept for a year**, in the cookie `consent`. It is set only by a click. The page loads again only when a tool runs in the page, so what runs matches the choice: "accept" was stored when the page opened, or "Accept" was clicked in it. On a first choice the page stays (M.3).
- **The security policy of the site allows the origins of the tools that are on, and no others.**
- **The generator takes no line of Appendix G.2 in this task.** Its lines for the tools, the banner and the security policy are marked `(Task 1.15)`: Task 1.15 makes the two consent files they need, so it writes them, where they stand in the block (G.2, at its head).
- **The preview never shows the banner and never loads a tool.** The choice is made at download. The banner is not part of a design.
- **Google Analytics is not on the list.** It needs a second piece of inline code, and the policy allows exactly one inline script. The list is data: a tool can be added later with its origin and its script.

The two tools' addresses come from each service's own instructions. The first time one is switched on for real, the owner checks in the browser's network panel that it is not blocked (Stage 5).

- [ ] **Step 1: Write the failing tests**

`tests/sweep/consent.spec.ts` runs against a real generated site, with the tool's address answered from the test:

```ts
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The library and its helpers come through Vite, because Playwright cannot import them (K.3). The types are named
// with `typeof import(...)`, which TypeScript erases.
const { THEMES } = await library<typeof import('../../src/site/themes')>('/src/site/themes/index.ts');
const { generateProject } = await library<typeof import('../../src/site/generator/project')>('/src/site/generator/project.ts');
const { projectInput } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { serveProject } = await library<typeof import('../helpers/serve')>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<typeof import('./sweep')>('/tests/sweep/sweep.ts');

const BANNER = { name: 'Cookies on this website' };

/** A generated site with statistics switched on. `asked()` counts how often the page asked for the tool. */
async function siteWithTool(page: import('@playwright/test').Page, path = '/') {
  let asked = 0;
  await page.route('https://static.cloudflareinsights.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await serveProject(page, await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] }));
  await page.goto(`http://site.test${path}`);
  return () => asked;
}

/** Lets what the page started finish, without waiting a fixed time. */
const settle = (page: import('@playwright/test').Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Counts the times the page is loaded from now on. A click that throws the page away shows as one more (#137). */
function loadsFrom(page: import('@playwright/test').Page): () => number {
  let loads = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) loads += 1;
  });
  return () => loads;
}

test('with no choice stored, the banner shows and nothing has been asked for', async ({ page }) => {
  const asked = await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  await settle(page);
  expect(asked()).toBe(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(1);
});

test('Reject stores the choice, asks for nothing, and the banner stays closed on the next visit', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  await settle(page);
  expect(asked()).toBe(0);
  const cookie = (await page.context().cookies()).find((c) => c.name === 'consent');
  expect(cookie?.value).toBe('reject');
  expect(cookie!.expires! - Date.now() / 1000).toBeGreaterThan(364 * 86_400);
  await page.reload();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
});

test('Accept stores the choice, and the tool loads from then on', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('accept');
});

// A first choice keeps the page (#137). The banner sits beside the form, and a reload threw away what was typed.
const SENTENCE = 'Please call me about a boiler that will not light.';

test('a first "Accept" keeps the page: the tool loads where it was held, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  expect(loads()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(0);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('a first "Reject" keeps the page: nothing loads, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Reject' }).click();
  await settle(page);
  expect(loads()).toBe(0);
  expect(asked()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('on the Cookie policy page, with a choice already stored, a click loads the page again', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
});

test('on the Cookie policy page, with nothing stored, Accept and then Reject loads the page once more, and no tool is left running', async ({ page }) => {
  const asked = await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  expect(loads()).toBe(0);
  // A script that has run cannot be taken back, so the page loads again, and the tool is held once more.
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]:not([type="text/plain"])')).toHaveCount(0);
  expect(asked()).toBe(1);
});

test('Accept and Reject are the same size and sit on the same line', async ({ page }) => {
  await siteWithTool(page);
  const accept = (await page.getByRole('button', { name: 'Accept' }).boundingBox())!;
  const reject = (await page.getByRole('button', { name: 'Reject' }).boundingBox())!;
  expect(Math.abs(reject.height - accept.height)).toBeLessThan(1);
  expect(Math.abs(reject.width - accept.width)).toBeLessThan(2);
  expect(Math.abs(reject.y - accept.y)).toBeLessThan(1);
});

test('with no tool switched on, there is no banner and no cookie', async ({ page }) => {
  await serveProject(page, await generateProject(projectInput()));
  await page.goto('http://site.test/');
  await settle(page);
  await expect(page.getByRole('region', BANNER)).toHaveCount(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(0);
  expect((await page.context().cookies()).map((c) => c.name)).toEqual([]);
});

test('the Cookie policy page keeps the banner open, so a choice can be changed', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  const asked = await siteWithTool(page, '/cookies/');
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await settle(page);
  expect(asked()).toBe(1);
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('reject');
});

test('the banner has no accessibility violations and does not make a phone page scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await siteWithTool(page);
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const theme of THEMES) {
  test(`${theme.id}: the banner does not make the site scroll sideways`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design, tools: [{ id: 'cloudflare', account: 'abc123' }] }));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/');
      await expect(page.getByRole('region', BANNER)).toBeVisible();
      expect((await page.evaluate(measure)).overflow, `${theme.id} at ${width}px`).toBe(0);
    }
  });
}
```

`tests/unit/consent.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { consentBanner, heldScripts } from '../../src/site/consent/banner';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';

const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };

describe('the cookie banner', () => {
  it('names the tool and gives Accept and Reject the same markup apart from their names', () => {
    const html = consentBanner([cloudflare], { policyUrl: 'cookies/' });
    expect(html).toContain('Cloudflare Web Analytics');
    expect(html).toContain('href="cookies/"');
    expect(html).toMatch(/tabindex="-1" hidden>/);
    const buttons = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.replace(/accept/gi, 'x')).toBe(buttons[1]!.replace(/reject/gi, 'x'));
  });

  it('is open on the Cookie policy page, and needs no link to itself', () => {
    const html = consentBanner([cloudflare], { open: true });
    expect(html).toContain('data-consent-always');
    expect(html).not.toMatch(/tabindex="-1" hidden>/);
    expect(html).not.toContain('<a ');
  });

  it('holds a tool as a script the browser will not run', () => {
    const html = heldScripts([cloudflare]);
    expect(html).toContain('type="text/plain"');
    expect(html).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(html).toContain('data-cf-beacon="{&quot;token&quot;: &quot;abc123&quot;}"');
    expect(html).not.toContain('{{');
  });

  it('refuses a tool that is not on the list', () => {
    expect(() => heldScripts([{ ...cloudflare, id: 'ga4' }])).toThrow(/not a tool/);
  });
});
```

Add to `tests/generated/project.test.ts`:

```ts
  it('holds a tool until the visitor says yes, and only then shows the banner', async () => {
    const on = await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] });
    const home = text(on, 'public/index.html');
    expect(home).toContain('<script type="text/plain" data-consent-tool="cloudflare" src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(home).toContain('data-consent');
    expect(text(on, 'public/script.js')).toContain('data-consent-tool');
    expect(text(on, 'public/_headers')).toContain(' https://static.cloudflareinsights.com;');
    expect(text(on, 'public/_headers')).toContain(' https://cloudflareinsights.com;');
    expect(text(on, 'public/cookies/index.html')).toContain('data-consent-always');
    const off = await generateProject(projectInput());
    expect(text(off, 'public/index.html')).not.toContain('data-consent');
    expect(text(off, 'public/script.js')).not.toContain('data-consent-tool');
    expect(text(off, 'public/_headers')).not.toContain('cloudflareinsights');
    expect(text(off, 'public/cookies/index.html')).toContain('sets no cookies');
  });

  it('refuses a tool that is not on the list', async () => {
    await expect(generateProject({ ...projectInput(), tools: [{ id: 'ga4', account: 'G-XXXX' }] })).rejects.toThrow(/not a tool/);
  });
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/consent.test.ts && npx playwright test --project=sweep tests/sweep/consent.spec.ts`
Expected: the sweep fails, because no page holds a banner until this task. `tests/unit/consent.test.ts` passes 4 of 4: Task 1.15 already made `banner.ts` (M.2) and `tools.ts` (M.1), and its four tests read those two files alone.

- [ ] **Step 3: Write the tools, the banner and the script**

Appendix M has all three files, the styles for `parts.css` and the changes in the generator. `GenerateInput` gains `tools?: { id: string; account: string }[]`.

`src/site/generator/scripts.ts` changes in this task, as its Files line says. It gains `import consent from '../behaviours/consent.js?raw';` under its import of `action-bar.js`, and its `SOURCES` gives `consent` that text, where F.2 writes `consent: ''` above a line of comment that goes with it. Until then the script of a client site holds no consent interaction: the banner never opens, and the test "holds a tool until the visitor says yes" fails on `script.js`.

- [ ] **Step 4: Prove the new check fails**

Add to `tests/generated/checks.test.ts`:

```ts
  it('reports a tool that loads before a yes', async () => {
    const files = (await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] })).map((f) => ({ ...f, data: typeof f.data === 'string' ? f.data : f.data.slice() }));
    edit(files, 'public/index.html', '<script type="text/plain" data-consent-tool=', '<script data-consent-tool=');
    expect(checkStructure(files).errors.map((e) => e.code)).toContain('TOOL_NOT_HELD');
  });
```

The rule is in Appendix K.1.

- [ ] **Step 5: Run everything**

Run: `npm run check`
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Task 1.16: cookie banner and consent"
```

**Stage 1 is finished when all of these hold:**

1. `npm run check` is green.
2. A design made of the reference layouts becomes a complete project with no structural errors, on a light theme and on a dark theme. It has its four legal pages. With a tool switched on, it holds the tool and shows the banner.
3. Every check has a fault that it is known to report.
4. The kit's own check passes on a generated site, or is reported as not run.
5. Your report gives the numbers: tests, sweep measurements, how many random colour sets fell back to a neutral, the first-screen weight, and the blanks a client site's legal pages carry.

---

## Part 2: Stage 2, the library

Runs at the same time as Parts 3 and 4, once Task 1.16 is merged. This is where many agents work at once. Every piece lives in its own folder or file, so two agents never edit the same file.

| Task | What it adds | Agents at once | Each agent touches only |
|---|---|---|---|
| 2.1 | The other nine themes, each with its default colour set | 9 | its own theme files, its own font source file and font folder. The preset of each theme is already there: Task 1.5 made all ten |
| 2.2 | The other 144 layouts | up to 144 | `src/site/sections/<type>/<n>/` |
| 2.3 | Twenty starting designs with their example wording | up to 20 | `src/site/starters/<industry>/<n>.json` |
| 2.4 | The test that the library is complete | 1 | two test files |
| 2.5 | The owner's look at every layout | 1 to prepare | `docs/sign-off/library.md` |

### Task 2.1: The other nine themes

**Files:**
- Create: `src/site/themes/<id>.ts` and `src/site/themes/styles/<id>.css` for each theme of Appendix D.5 except Sunlit and Bold
- Create: `src/site/fonts/sources/<font>.json` and `public/fonts/<font>/*` for each new font
- Test: `tests/unit/themes-differ.test.ts`

**Needs:** Task 1.16.
**Produces:** ten themes in `THEMES`. `THEMES` is built with `import.meta.glob`, so a new theme adds files and edits none.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../src/site/themes';

const signature = (t: (typeof THEMES)[number]) =>
  [t.base, t.fonts.display, t.fonts.body, t.traits.corners, t.traits.depth, t.traits.motion, t.traits.headings];

describe('the ten themes', () => {
  it('are all there', () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(['bold', 'clean-modern', 'corporate', 'creative', 'luxury', 'nature', 'playful', 'retro', 'sunlit', 'warm']);
  });

  it('differ from each other in at least three visible traits', () => {
    for (const a of THEMES) {
      for (const b of THEMES) {
        if (a.id >= b.id) continue;
        const differing = signature(a).filter((value, i) => value !== signature(b)[i]).length;
        expect(differing, `${a.id} against ${b.id}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('declare the corner style their stylesheet really uses', () => {
    const radius = { pill: 'var(--radius-pill)', round: 'var(--radius-md)', sharp: 'var(--radius-sm)' } as const;
    for (const theme of THEMES) {
      const css = readFileSync(`src/site/themes/styles/${theme.id}.css`, 'utf8');
      expect(/--btn-radius:\s*([^;]+);/.exec(css)?.[1]?.trim(), theme.id).toBe(radius[theme.traits.corners]);
    }
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/themes-differ.test.ts`
Expected: FAIL on "are all there", because only two themes exist.

- [ ] **Step 3: Build the nine themes, one agent each**

For each theme:

1. Read Appendix D.2 for the tokens, and Appendix D.5 for the brief. Then read `Website Redesign Kit/01-design-system.md`.
2. Add the font source file and run `node scripts/copy-fonts.mjs`. Every font must be under the SIL Open Font Licence and come from a Fontsource package.
3. Write `src/site/themes/<id>.ts` and `src/site/themes/styles/<id>.css`.
4. Run `npx vitest run tests/unit/themes.test.ts tests/unit/themes-differ.test.ts tests/unit/presets.test.ts`.
5. Run `THEME=<id> npm run sheets` and look at the sheets under the reference layouts.

The colour sets. Task 1.5 made all ten, one file each, in Appendix C.4. Two of the first three are the kit's own verified schemes. A hand-tuned role is allowed in a preset file when a pair cannot pass otherwise.

| id | Name | Brand | Highlight | Default for |
|---|---|---|---|---|
| `teal-sun` | Teal and sun | `#2ec4b6` | `#f9d45c` | Sunlit (already there) |
| `forest` | Forest | `#5bc48f` | `#f9d45c` | Nature |
| `slate-clay` | Slate and clay | `#f49a7a` | `#f9d45c` | Corporate |
| `ember` | Ember | `#ff6a3d` | `#ffd166` | Bold (already there) |
| `ocean` | Ocean | `#2f6fed` | `#fbbf24` | Clean & Modern |
| `berry` | Berry | `#c02663` | `#fde68a` | Warm |
| `ink` | Ink | `#1f2937` | `#f59e0b` | Luxury |
| `copper` | Copper | `#b45309` | `#fde68a` | Retro and Playful |
| `plum` | Plum | `#7c3aed` | `#fde047` | Creative |
| `olive` | Olive | `#6b9a2f` | `#fcd34d` | none |

A preset file is small:

```ts
import type { ColourPreset } from './types';

export default {
  id: 'ocean',
  name: 'Ocean',
  brand: '#2f6fed',
  highlight: '#fbbf24',
} satisfies ColourPreset;
```

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/themes.test.ts tests/unit/themes-differ.test.ts tests/unit/presets.test.ts`
Expected: PASS, 11 tests across the three files.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Task 2.1: the other nine themes"
```

### Task 2.2: The other 144 layouts

**Files:**
- Create: `src/site/sections/<type>/<n>/index.tsx`, `style.css`, `meta.ts`, one folder per layout
- Test: `tests/unit/contract.test.ts` and `tests/sweep/layouts.spec.ts` (both from Stage 1, already covering every layout)

**Needs:** Task 2.1.
**Produces:** ten layouts, numbered 1 to 10, for each of the 15 section types.

Each layout is one unit of work, so up to 144 agents can work at once. Work in batches of one section type, in this order: `offers`, `pricing`, `contact`, `about`, `features`, `process`, `header`, `hero`, `gallery`, `reviews`, `location`, `cta`, `trust`, `footer`, `faq`. The first four matter most to the owner's clients.

For one layout:

- [ ] **Step 1: Read before writing**

Read Appendix E.1 (the contract), E.4 (the worked example), L (the brief for this layout), and `Website Redesign Kit/01-design-system.md`, sections 1 to 9.

- [ ] **Step 2: Create the three files**

Follow E.4 exactly. Every colour is a token. Every piece of wording comes from the content.

- [ ] **Step 3: Run the checks for this layout**

Run: `npx vitest run tests/unit/contract.test.ts -t "<type>-<n>"`
Expected: PASS, 8 tests.

Run: `npx playwright test --project=sweep tests/sweep/layouts.spec.ts -g "^<type>-<n> "`
Expected: PASS: 40 sweep tests and 20 accessibility tests.

- [ ] **Step 4: Look at it under every theme**

Run: `LAYOUT=<type>-<n> npm run sheets`
Expected: sheets in `artifacts/<type>-<n>/`. Look at each one. Fix what looks wrong and repeat Steps 3 and 4.

- [ ] **Step 5: Run everything and commit**

Run: `npm run check`
Expected: all green.

```bash
git add src/site/sections/<type>/<n>
git commit -m "Task 2.2: layout <type>-<n>"
```

**Design rules for every layout.** They come from the kit.

- A layout is a different arrangement, not a recolour. Two layouts of one section type must not share their skeleton.
- A "few" layout shows at most 6 items and puts the rest behind "Show more", which is a native expand/collapse element. A "many" layout shows every item.
- The highlight colour marks one thing in a layout, never two.
- The action colour is a fill. Text in the action colour uses `--action-text` or `--action-light`.
- Body text is never smaller than `--text-xs`. Touch targets are at least 44px.
- Photos show a result, not an audience. No emoji as an icon. One icon set.
- Text may wrap. Nothing that holds text has a fixed height.
- The phone comes first. Keep the phone page short.
- A layout that asks for `dark` is drawn on `page` too, when the section above it is dark (E.2). Its stylesheet writes the colours of the dark band under `.ui-band-dark` alone, as E.5 says.

**A layout is done when** its contract tests pass, its sweep passes under all ten themes with all four kinds of wording, its accessibility audit passes, its sheets have been looked at by the agent, and its report gives the paths of the sheets.

### Task 2.3: Twenty starting designs

**Files:**
- Create: `src/site/starters/types.ts` (only when Task 3.1 has not made it yet: the two tasks run at the same time and write the same interface), `src/site/starters/index.ts`, `src/site/starters/<industry>/<n>.json` (two per industry)
- Test: `tests/unit/starters.test.ts`

**Needs:** Tasks 2.1 and 2.2.
**Produces:** `Starter`, `INDUSTRIES`, `STARTERS`, `getStarter(id)`.

A starting design is a finished design plus the example wording for its marketing lines and interface text. A visitor changes it instead of starting cold.

```ts
export interface Starter {
  id: string;             // "<industry>/<n>", for example "food/1"
  industry: string;
  name: string;           // shown to the visitor, for example "Café with a menu"
  design: Design;
  examples: Content;      // marketing lines and interface text only. Every fact is empty
}
```

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { INDUSTRIES, STARTERS } from '../../src/site/starters';
import { validateDesign } from '../../src/site/spec/design';
import { catalog } from '../../src/site/contract/catalog';
import { SECTION_RULES, SITE_RULES } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';

const TEN = ['auto', 'beauty', 'creative-events', 'food', 'health', 'home-services', 'pets', 'professional', 'retail', 'teaching'];

describe('the starting designs', () => {
  it('cover the ten industries with two each', () => {
    expect(INDUSTRIES.map((i) => i.id).sort()).toEqual(TEN);
    for (const id of TEN) expect(STARTERS.filter((s) => s.industry === id).length, id).toBeGreaterThanOrEqual(2);
  });

  it('are valid designs that use layouts which exist', () => {
    for (const starter of STARTERS) expect(validateDesign(starter.design, catalog), starter.id).toMatchObject({ ok: true });
  });

  it('hold marketing lines and interface text, so that every gap is a missing fact', () => {
    // True when an issue is about a fact: a fact field, or a list that holds only facts.
    const aboutAFact = (starter: (typeof STARTERS)[number], issuePath: string, sectionId: string): boolean => {
      const fields = sectionId === 'site'
        ? SITE_RULES
        : SECTION_RULES[starter.design.sections.find((s) => s.id === sectionId)!.type].fields;
      const field = fields.find((x) => x.path === issuePath.replace(/\.\d+\./g, '.*.'));
      if (field) return field.kind === 'fact';
      return !fields.some((x) => x.path.startsWith(`${issuePath}.`) && x.kind !== 'fact');
    };
    for (const starter of STARTERS) {
      for (const issue of validateContent(starter.examples, starter.design)) {
        expect(aboutAFact(starter, issue.path, issue.sectionId), `${starter.id} ${issue.sectionId}:${issue.path}`).toBe(true);
      }
    }
  });

  it('give an example for every marketing line and every button', () => {
    for (const starter of STARTERS) {
      for (const section of starter.design.sections) {
        for (const field of SECTION_RULES[section.type].fields) {
          if (field.kind === 'fact' || field.path.includes('*')) continue;
          const value = (starter.examples.sections[section.id] as Record<string, unknown>)[field.path];
          expect(value, `${starter.id} ${section.id}:${field.path}`).toBeTruthy();
        }
      }
    }
  });

  it('never contain a review, a guarantee or a credential', () => {
    expect(STARTERS.flatMap((s) => s.design.sections).some((section) => section.type === 'reviews')).toBe(false);
    for (const starter of STARTERS) {
      for (const section of starter.design.sections) {
        expect((starter.examples.sections[section.id] as Record<string, unknown>).badges, starter.id).toBeUndefined();
      }
    }
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run tests/unit/starters.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the twenty starting designs, one agent each**

Rules for the example wording:

- It is trade-specific and reads like a finished site. It is written for a fictional business.
- It holds marketing lines and interface text only. Prices, hours, addresses, reviews, credentials and guarantees are empty. They are the client's to type.
- No business name that could be mistaken for a real one. The business name is a fact, so the starting design leaves it empty and the wording step asks for it.
- Each industry's two starting designs differ in theme and in at least four layouts.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run tests/unit/starters.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add src/site/starters tests/unit/starters.test.ts
git commit -m "Task 2.3: twenty starting designs"
```

### Task 2.4: The test that the library is complete

**Files:**
- Create: `tests/unit/library.test.ts`, `tests/sweep/starters.spec.ts`

**Needs:** Task 2.3.

- [ ] **Step 1: Write the test**

`tests/unit/library.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { LAYOUTS, catalog } from '../../src/site/contract/catalog';
import { THEMES } from '../../src/site/themes';
import { COLOUR_PRESETS } from '../../src/site/tokens/presets';
import { STARTERS } from '../../src/site/starters';

describe('the library', () => {
  it('has ten layouts, numbered 1 to 10, for each of the 15 section types', () => {
    for (const type of SECTION_TYPES) expect(catalog.layouts.layoutsOf(type), type).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(LAYOUTS.size).toBe(150);
  });

  it('has ten themes, at least eight colour presets and at least twenty starting designs', () => {
    expect(THEMES).toHaveLength(10);
    expect(COLOUR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(STARTERS.length).toBeGreaterThanOrEqual(20);
  });
});
```

`tests/sweep/starters.spec.ts` sweeps every starting design as a whole page at the 13 widths, with its example wording. Build it on `generateProject`, `serveProject`, `WIDTHS` and `measure` from Stage 1.

- [ ] **Step 2: Run**

Run: `npx vitest run tests/unit/library.test.ts && npx playwright test --project=sweep tests/sweep/starters.spec.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add tests
git commit -m "Task 2.4: the library is complete"
```

### Task 2.5: The owner looks at every layout

**Files:**
- Create: `docs/sign-off/library.md`

**Needs:** Task 2.4.

No layout ships until a person has looked at it under all ten themes. Agents screen first. They never approve.

- [ ] **Step 1: Make the sheets**

Run: `npm run sheets`
Expected: one sheet per theme and section type in `artifacts/sheets/<theme>/<type>.png`, 150 in all.

- [ ] **Step 2: Write the sign-off sheet**

`docs/sign-off/library.md` holds a table with a row per section type and a column per theme, and a line under it for the owner's name and date. Each cell says which sheet it refers to.

- [ ] **Step 3: Hand it to the owner**

Put the paths of the sheets and of the sign-off sheet in your report. Stop there. The owner fills the sheet in and says what to change.

**Stage 2 is finished when** `docs/sign-off/library.md` is filled in and signed, and every change the owner asked for is made and re-checked.

---

## Part 3: Stage 3, the builder page and the owner's public site

Runs at the same time as Parts 2 and 4, once Task 1.16 is merged. Tasks in order.

The tests here drive the real page in a browser. The server is not built yet, so its answers come from a test double, `tests/helpers/api.ts`, that follows Appendix J. The bot check is replaced by a double too. Task 4.12 runs the whole journey against the real server.

Tasks 3.1 to 3.8 build the designer. Tasks 3.9 to 3.11 build the pages around it that a search engine reads: the home page, prices, how it works, the blog and the legal pages. Appendix O says how those pages are made.

| Task | What it adds |
|---|---|
| 3.1 | The app shell, the routes, the state, the actions and the local draft |
| 3.2 | The preview frame |
| 3.3 | The design step: arrows, theme, colours, phone size, add, move, remove |
| 3.4 | The wording step |
| 3.5 | Photos |
| 3.6 | Save, the private link, agreeing to the terms, and sending |
| 3.7 | The client's review page |
| 3.8 | The phone and accessibility pass |
| 3.9 | The owner's public pages: the home page around the designer, prices, how it works, the not-found page, the sitemap and the search check |
| 3.10 | The blog |
| 3.11 | The five legal pages and the accessibility statement |

Names used by the tests, which the page must use too:

| What | Name |
|---|---|
| The link that starts a blank design | "Start from scratch" |
| The step headings | "Design", "Your wording", "Review and send" |
| The preview frame | `iframe` with `name="preview"` and the title "Preview of your website" |
| The theme button, and its options | "Theme: Sunlit" (the name changes with the theme). Options are the theme names |
| The colour button | "Colours" |
| The preview size | Radio group "Preview size": "Desktop", "Tablet", "Phone" |
| A section's controls | Group "FAQ section" (the section's own name). Buttons "Previous layout", "Next layout", "Move up", "Move down", "Remove section". Status "Layout 1 of 10: Single column list" |
| Adding a section | Button "Add a section". Options are the section names |
| A wording form | Group with the section's name. Its list's add button is "Add a question" for FAQs, "Add an item" otherwise |
| Moving between steps | "Back", "Next: your wording", then "Next: review and send" |
| Saving | Button "Save and get a link". Text box "Your private link". Button "Copy link" |
| Sending | Fields "Your name", "Your email", "Phone (optional)", "Business name", "Town or area", "About your business (optional)". Tick box "I have read the Privacy policy and the Terms of use." Tick box "You may email me news and offers". Button "Send my design" |
| After sending | Heading "Design sent" |
| The designer on the home page | The link "Start designing" leads to the element `id="designer"`. Without a script, that element says the designer needs JavaScript |

The section names are: Header, Hero, Trust, Offers, About, How it works, Features, Gallery, Pricing, Reviews, Location, FAQ, Call to action, Contact and booking, Footer.

### Task 3.1: The app shell, the routes, the state and the local draft

**Files:**
- Create: `src/builder/main.tsx`, `src/builder/app.tsx`, `src/builder/blank.ts`
- Create: `src/builder/state/index.ts`, `src/builder/state/actions.ts`, `src/builder/state/draft.ts`
- Create: `src/builder/pages/StartPage.tsx`, `src/builder/pages/StepShell.tsx`
- Create: `src/shared/api.ts`, `src/site/starters/types.ts` (already there when Task 2.3 has made it, and left as it is then; made here when it has not, because the builder needs `Starter` on its first day)
- Create: `tests/helpers/turnstile.ts`, `tests/helpers/api.ts`, `tests/helpers/builder.ts`, `tests/fixtures/starter.ts`
- Test: `tests/unit/actions.test.ts`, `tests/e2e/start.spec.ts`

**Needs:** Task 1.16.
**Produces:** the signals `design`, `content`, `examples`, `starterId`, `step`, `device`, `selectedSectionId`; `InvalidDesign`; the pure actions `setLayout`, `moveSection`, `removeSection`, `addSection`, `setTheme`, `setColours`, `applyStarter`; `blankDesign()`; `ruleExamples(design)`; `saveLocalDraft`, `loadLatestDraft`, `clearLocalDraft`; the API client of Appendix J.3.

Every action takes a design and returns a new one. Each one runs `validateDesign` on the result and throws `InvalidDesign` when it is not valid, leaving the old design untouched.

- [ ] **Step 1: Write the failing tests**

`tests/fixtures/starter.ts`:

```ts
import type { Starter } from '../../src/site/starters/types';

export const testStarter: Starter = {
  id: 'test/1',
  industry: 'test',
  name: 'Test starting design',
  design: {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    starter: 'test/1',
    sections: [
      { id: 'header', type: 'header', layout: 1 },
      { id: 'hero', type: 'hero', layout: 1 },
      { id: 'faq', type: 'faq', layout: 2 },
      { id: 'contact', type: 'contact', layout: 1 },
      { id: 'footer', type: 'footer', layout: 1 },
    ],
  },
  examples: {
    site: { businessName: '' },
    sections: {
      header: {},
      hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#contact' } },
      faq: { heading: 'Questions' },
      contact: { heading: 'Get in touch', fields: { message: true } },
      footer: {},
    },
  },
};
```

`tests/unit/actions.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { InvalidDesign, addSection, applyStarter, moveSection, removeSection, setColours, setLayout, setTheme } from '../../src/builder/state/actions';
import { blankDesign } from '../../src/builder/blank';
import { testStarter } from '../fixtures/starter';

const design = blankDesign();
const ids = (d: typeof design) => d.sections.map((s) => s.id);

describe('the design actions', () => {
  it('start from a blank design built on the reference layouts', () => {
    expect(ids(design)).toEqual(['header', 'hero', 'faq', 'contact', 'footer']);
  });

  it('change one layout and nothing else', () => {
    const next = setLayout(design, 'faq', 2);
    expect(next.sections.find((s) => s.id === 'faq')!.layout).toBe(2);
    expect(next.sections.find((s) => s.id === 'hero')).toEqual(design.sections.find((s) => s.id === 'hero'));
  });

  it('refuse a layout that does not exist, and leave the design as it was', () => {
    expect(() => setLayout(design, 'faq', 9)).toThrow(InvalidDesign);
    expect(design.sections.find((s) => s.id === 'faq')!.layout).toBe(1);
  });

  it('never remove the header or the footer, and never go below four sections', () => {
    expect(ids(removeSection(design, 'header'))).toEqual(ids(design));
    expect(ids(removeSection(design, 'footer'))).toEqual(ids(design));
    const four = { ...design, sections: design.sections.filter((s) => s.id !== 'faq') };
    expect(() => removeSection(four, 'hero')).toThrow(InvalidDesign);
  });

  it('add a section before the footer, and number a second one', () => {
    const once = addSection(design, 'cta');
    expect(ids(once)).toEqual(['header', 'hero', 'faq', 'cta', 'contact', 'footer']);
    expect(ids(addSection(once, 'cta'))).toEqual(['header', 'hero', 'faq', 'cta', 'cta-2', 'contact', 'footer']);
    expect(() => addSection(design, 'faq')).toThrow(InvalidDesign);
  });

  it('move a section up and down, but never the header or the footer', () => {
    expect(ids(moveSection(design, 'contact', 'up'))).toEqual(['header', 'hero', 'contact', 'faq', 'footer']);
    expect(ids(moveSection(design, 'header', 'down'))).toEqual(ids(design));
    expect(ids(moveSection(design, 'hero', 'up'))).toEqual(ids(design));
  });

  it('set the theme and the colours, and refuse an unknown theme', () => {
    expect(setTheme(design, 'bold').theme).toBe('bold');
    expect(() => setTheme(design, 'nope')).toThrow(InvalidDesign);
    expect(setColours(design, { brand: '#2ec4b6' }).colours).toEqual({ brand: '#2ec4b6' });
  });

  it('apply a starting design with its example wording and no facts', () => {
    const applied = applyStarter(testStarter);
    expect(applied.design.starter).toBe('test/1');
    expect(applied.content.sections['faq']).toEqual(applied.examples.sections['faq']);
    expect(applied.content.site).toEqual({ businessName: '' });
  });
});
```

`tests/helpers/turnstile.ts`:

```ts
import type { Page } from '@playwright/test';

/** Replaces Cloudflare's script with a double that always passes, so tests need no network. */
export async function stubTurnstile(page: Page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.turnstile = {
        render(el, opts) { setTimeout(() => opts.callback('XXXX.DUMMY.TOKEN.XXXX'), 20); return 'stub-1'; },
        reset() {}, remove() {}, getResponse() { return 'XXXX.DUMMY.TOKEN.XXXX'; },
      };`,
    }),
  );
}
```

`tests/helpers/builder.ts`:

```ts
import { expect, type Page } from '@playwright/test';
import { installApiMock, type ApiConfig } from './api';
import { stubTurnstile } from './turnstile';

/** Opens the builder on a blank design, with the server and the bot check replaced by doubles. */
export async function openBuilder(page: Page, config: Partial<ApiConfig> = {}, path = '/') {
  await stubTurnstile(page);
  await installApiMock(page, config);
  await page.goto(path);
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible();
}

export const preview = (page: Page) => page.frameLocator('iframe[name="preview"]');
export const previewHtml = (page: Page) =>
  page.evaluate(() => document.querySelector('iframe[name="preview"]')!.contentDocument!.querySelector('main')!.innerHTML);
```

`tests/e2e/start.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { installApiMock } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';

test('a visitor starts from scratch and reaches the design step', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toHaveAttribute('title', 'Preview of your website');
});
```

The heading is looked up by name and not by level. Until Task 3.9 it is the page's `h1`. From Task 3.9 on, the home page has its own `h1`, so the step headings on that page are `h2`. On every other route they stay `h1`.

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/actions.test.ts && npm run test:e2e -- tests/e2e/start.spec.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the implementation**

- `app.tsx` picks the page from the path: `/` is the builder, `/d/<token>` is the review page of Task 3.7, and `/admin` is the admin dashboard of Part 4.
- `blankDesign()` is the design of the reference layouts: `header-1`, `hero-1`, `faq-1`, `contact-1`, `footer-1`, theme `sunlit`, colour set `teal-sun`.
- `src/site/starters/types.ts` holds `Starter`, the interface Task 2.3 gives, and nothing else. Task 3.1 writes it only when it is not there yet, and then exactly as Task 2.3 gives it, so the two tasks never write two versions of it.
- `ruleExamples(design)` fills every marketing line and interface field with the field's own `example`, and leaves facts empty. "Start from scratch" uses it.
- `StartPage.tsx` lists the industries and their starting designs when there are any, and always offers "Start from scratch".
- `draft.ts` keeps the design, the wording and the photos in the browser with `idb`, under one key per draft. On `/`, the newest draft is offered back with the status line "We brought back your last design." and a link "Keep working on it".
- `tests/helpers/api.ts` is written from Appendix J.3 and J.4.

- [ ] **Step 4: Run and see them pass**

Run: `npx vitest run tests/unit/actions.test.ts && npm run test:e2e -- tests/e2e/start.spec.ts`
Expected: the actions PASS, 8 tests. The browser test passes on the desktop project and on the phone project.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Task 3.1: app shell, routes, state and local draft"
```

### Task 3.2: The preview frame

**Files:**
- Create: `src/shared/preview/PreviewFrame.tsx`, `src/shared/preview/context.ts`, `src/shared/preview/updates.ts`
- Test: `tests/e2e/preview.spec.ts`

**Needs:** Task 3.1.
**Produces:** `PreviewFrame` with the props `design`, `content`, `examples?`, `mode: 'edit' | 'view'`, `width?: number | 'full'`, `photoUrl?(photoId: string): string`, `onReady?(handle: PreviewHandle)`. `PreviewHandle` has `sectionRects(): Array<{ id: string; top: number; height: number }>`, `scrollTo(id: string)` and `refresh()`.

The frame is an `iframe` with `srcdoc`, which makes it same-origin with the page. Its first document is written by `renderDocument` in preview mode with the preview styles of Appendix F.5. After that the page updates the frame's document in place: a theme or colour change sets `data-theme` and the CSS variables on its `<html>`. A layout or wording change re-renders that one section and swaps its outer HTML. Adding, removing and moving changes the children of `<main>`. The page never reloads the frame after the first time, so the scroll position stays.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { renderBody } from '../../src/site/generator/render';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { openBuilder, previewHtml } from '../helpers/builder';

/** Two writings of the same markup differ only in these, which a browser rewrites when it reads markup. */
const normalise = (html: string): string =>
  html
    .replace(/ (src|srcset|sizes|style)="[^"]*"/g, '')
    .replace(/ (required|hidden|open|inert|disabled)(?=[ >])/g, ' $1=""');

test('the preview writes the page a download would write', async ({ page }) => {
  await openBuilder(page);
  const design = blankDesign();
  const content = ruleExamples(design);
  const exported = renderBody({
    design, content, mode: 'export', examples: content,
    ctx: { mode: 'export', href: (target) => target, photoSrc: () => 'x', placeholderSrc: (shape, width) => `images/placeholder-${shape}-${width}.webp` },
  });
  const inside = exported.replace(/^<main id="main">/, '').replace(/<\/main>$/, '');
  expect(normalise(await previewHtml(page))).toBe(normalise(inside));
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npm run test:e2e -- tests/e2e/preview.spec.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the frame, then run again**

Run: `npm run test:e2e -- tests/e2e/preview.spec.ts`
Expected: PASS on the desktop project and on the phone project.

- [ ] **Step 4: Commit**

```bash
git add src/shared/preview tests/e2e/preview.spec.ts
git commit -m "Task 3.2: the preview frame"
```

### Task 3.3: The design step

**Files:**
- Create: `src/builder/pages/DesignStep.tsx`, `src/builder/preview/SectionControls.tsx`, `src/builder/preview/Toolbar.tsx`
- Create: `src/builder/controls/ThemeMenu.tsx`, `src/builder/controls/ColourPanel.tsx`, `src/builder/controls/DeviceToggle.tsx`, `src/builder/controls/AddSection.tsx`
- Modify: `tests/e2e/preview.spec.ts`, `tests/e2e/start.spec.ts`
- Test: `tests/e2e/design.spec.ts`

**Needs:** Task 3.2.
**Produces:** the components above.

- `SectionControls` draws one bar over each section of the preview, from `sectionRects()`. It shows on hover and on focus. On a phone, or when the preview is narrower than 600px, the bars are always visible under their section.
- `ThemeMenu` is a button with `aria-haspopup="listbox"` and a list of options. Arrow keys move, Enter and Space choose, Escape closes. Each option shows the theme's name, "Aa" in its heading font and three of its colour dots.
- `ColourPanel` shows the presets as buttons with `aria-pressed`, a colour input labelled "Brand colour", an optional "Highlight colour", and the line "Text contrast 7.2:1. Passes." from `resolveColourSet`.
- `DeviceToggle` sets the frame's width: full, 768px or 390px.
- `AddSection` lists the section types not on the page, or the repeatable ones, and adds one before the footer.

- [ ] **Step 1: Write the failing test**

`tests/e2e/design.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { openBuilder, previewHtml } from '../helpers/builder';

const htmlOf = (page: Page) => page.frameLocator('iframe[name="preview"]').locator('html');

test('the arrows cycle a section’s layouts and say which is showing', async ({ page }) => {
  await openBuilder(page);
  const faq = page.getByRole('group', { name: 'FAQ section' });
  await expect(faq.getByRole('status')).toHaveText(/Layout 1 of \d+/);
  await faq.getByRole('button', { name: 'Next layout' }).click();
  await expect(faq.getByRole('status')).toHaveText(/Layout 2 of \d+/);
  expect(await previewHtml(page)).toContain('class="s-faq-2 ');
  await faq.getByRole('button', { name: 'Previous layout' }).click();
  expect(await previewHtml(page)).toContain('class="s-faq-1 ');
});

test('the theme menu changes the whole site at once, by mouse and by keyboard', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Theme: Sunlit' }).click();
  await page.getByRole('option', { name: 'Bold' }).click();
  await expect(page.getByRole('button', { name: 'Theme: Bold' })).toBeVisible();
  await expect(htmlOf(page)).toHaveAttribute('data-theme', 'bold');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(htmlOf(page)).toHaveAttribute('data-theme', /^((?!bold).)*$/);
});

test('a preset and a custom colour both reach the page', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Colours' }).click();
  const before = await htmlOf(page).evaluate((el) => el.style.getPropertyValue('--action-text'));
  await page.getByRole('button', { name: 'Ocean' }).click();
  const preset = await htmlOf(page).evaluate((el) => el.style.getPropertyValue('--action-text'));
  expect(preset).not.toBe(before);
  await page.getByLabel('Brand colour').fill('#c02663');
  const custom = await htmlOf(page).evaluate((el) => el.style.getPropertyValue('--action-text'));
  expect(custom).not.toBe(preset);
  await expect(page.getByText(/Text contrast/)).toContainText('Passes');
});

test('the preview narrows to a tablet and a phone', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('radio', { name: 'Phone' }).check();
  await expect(page.locator('iframe[name="preview"]')).toHaveCSS('width', '390px');
  await page.getByRole('radio', { name: 'Tablet' }).check();
  await expect(page.locator('iframe[name="preview"]')).toHaveCSS('width', '768px');
});

test('sections can be added, moved and removed, within the rules', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Add a section' }).click();
  await page.getByRole('option', { name: 'Call to action' }).click();
  expect(await previewHtml(page)).toContain('id="cta"');
  const cta = page.getByRole('group', { name: 'Call to action section' });
  await cta.getByRole('button', { name: 'Move up' }).click();
  expect(await previewHtml(page)).toMatch(/id="cta"[\s\S]*id="faq"/);
  await cta.getByRole('button', { name: 'Remove section' }).click();
  expect(await previewHtml(page)).not.toContain('id="cta"');
  await expect(page.getByRole('group', { name: 'Header section' }).getByRole('button', { name: 'Remove section' })).toHaveCount(0);
});
```

Add a second test to `tests/e2e/preview.spec.ts`:

```ts
test('a layout change replaces that section and keeps the scroll position', async ({ page }) => {
  await openBuilder(page);
  const body = page.frameLocator('iframe[name="preview"]').locator('body');
  await body.evaluate((el) => { el.style.minHeight = '6000px'; });
  await body.evaluate(() => window.scrollTo(0, 1500));
  const before = await body.evaluate(() => window.scrollY);
  await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: 'Next layout' }).click();
  expect(await body.evaluate(() => window.scrollY)).toBe(before);
  expect(await previewHtml(page)).toContain('class="s-faq-2 ');
  expect(await previewHtml(page)).toContain('class="s-hero-1 ');
});
```

Add a second test to `tests/e2e/start.spec.ts`:

```ts
test('a visitor who comes back is offered their work', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await page.getByRole('button', { name: 'Colours' }).click();
  await page.getByLabel('Brand colour').fill('#c02663');
  await page.reload();
  await page.getByRole('link', { name: 'Keep working on it' }).click();
  await page.getByRole('button', { name: 'Colours' }).click();
  await expect(page.getByLabel('Brand colour')).toHaveValue('#c02663');
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/design.spec.ts tests/e2e/preview.spec.ts tests/e2e/start.spec.ts`
Expected: FAIL, none of the controls can be found.

- [ ] **Step 3: Write the components, then run again**

Run: `npm run test:e2e -- tests/e2e/design.spec.ts tests/e2e/preview.spec.ts tests/e2e/start.spec.ts`
Expected: PASS on the desktop project and on the phone project.

- [ ] **Step 4: Commit**

```bash
git add src/builder src/shared tests/e2e
git commit -m "Task 3.3: the design step"
```

### Task 3.4: The wording step

**Files:**
- Create: `src/builder/pages/ContentStep.tsx`, `src/builder/content/SectionForm.tsx`, `src/builder/content/FieldEditor.tsx`, `src/builder/content/ListEditor.tsx`, `src/builder/content/PriceEditor.tsx`, `src/builder/content/ButtonEditor.tsx`, `src/builder/content/IconPicker.tsx`
- Modify: `tests/helpers/builder.ts`
- Test: `tests/e2e/content.spec.ts`

**Needs:** Task 3.3.
**Produces:** `FieldEditor`, which renders one field from its rule. `sectionProgress(content, design)`, which says for each section whether it is finished or what it still needs.

The forms are built from the rules of Appendix B.2, so no form is written by hand:

| Rule type | Control |
|---|---|
| `text` | A one-line input with its label, its hint as the placeholder text, a counter and the limit from `max` |
| `long` | A text area, as above |
| `url` | A one-line input for a web address, as for `text` |
| `email` | A one-line input for an email address, `type="email"`, as for `text` |
| `photo` | The photo picker of Task 3.5 |
| `price` | Four radio buttons: a price, a range, "from", and "priced on request", with the inputs each one needs |
| `button` | A label input, and a target chosen from the sections on the page, the phone number and the email address |
| `target` | Where a link goes: chosen as the target of a `button` is, from the sections on the page, the phone number and the email address |
| `icon` | A grid of the library's icons, each with its name |
| `boolean` | A checkbox |
| A list | `ListEditor`: add, remove and move items, and never more than `max` or fewer than `min` |

How the three kinds of field look:

- A **fact** starts empty. Its hint sits in the input as placeholder text, and a small tag reads "Your own answer". The hint is never a value.
- A **marketing line** starts with the starter's example when there is one, with a tag "Example. Edit it, or keep it and we will go over it with you." A "Clear" action removes it.
- **Interface text** starts with its default and has no tag.

- [ ] **Step 1: Write the failing test**

Add this to `tests/helpers/builder.ts`:

```ts
/** Fills the facts a blank design needs before it can be sent: the business name and three questions. */
export async function fillRequiredFacts(page: Page) {
  await page.getByLabel('Business name').fill('Northside Café');
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  const questions: [string, string][] = [['Do you deliver?', 'Yes, within 5 km.'], ['Are you open on Sunday?', 'Yes, from 9.'], ['Can I book ahead?', 'Yes, by phone.']];
  for (const [question, answer] of questions) {
    await faq.getByRole('button', { name: 'Add a question' }).click();
    await faq.getByLabel('Question').last().fill(question);
    await faq.getByLabel('Answer').last().fill(answer);
  }
}
```

`tests/e2e/content.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { fillRequiredFacts, openBuilder, previewHtml } from '../helpers/builder';

test('wording typed in the form appears in the preview', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await page.getByLabel('Business name').fill('Northside Café');
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  expect(await previewHtml(page)).toContain('Northside Café');
  expect(await previewHtml(page)).toContain('Coffee the way you like it.');
});

test('a fact starts empty and shows its hint. A marketing line starts with its example.', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const phone = page.getByLabel('Phone', { exact: true });
  await expect(phone).toHaveValue('');
  await expect(phone).toHaveAttribute('placeholder', /.+/);
  await expect(page.getByLabel('Headline', { exact: true })).not.toHaveValue('');
  await expect(page.getByLabel('Headline', { exact: true })).toHaveAttribute('maxlength', '90');
});

test('the step lists what is missing, and will not go on until it is filled', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'needs' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next: review and send' })).toBeDisabled();
  await fillRequiredFacts(page);
  await expect(page.getByRole('button', { name: 'Next: review and send' })).toBeEnabled();
});

test('a list grows within its limits', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  await expect(faq.getByLabel('Question')).toHaveCount(0);
  await faq.getByRole('button', { name: 'Add a question' }).click();
  await faq.getByLabel('Question').last().fill('Do you deliver?');
  await expect(faq.getByLabel('Question')).toHaveCount(1);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/content.spec.ts`
Expected: FAIL, the form cannot be found.

- [ ] **Step 3: Write the step, then run again**

Run: `npm run test:e2e -- tests/e2e/content.spec.ts`
Expected: PASS, 4 tests on each project.

- [ ] **Step 4: Commit**

```bash
git add src/builder tests
git commit -m "Task 3.4: the wording step"
```

### Task 3.5: Photos

**Files:**
- Create: `src/builder/content/PhotoPicker.tsx`, `src/builder/photos/process.ts`, `src/builder/photos/store.ts`
- Test: `tests/unit/photo-maths.test.ts`, `tests/e2e/photos.spec.ts`

**Needs:** Task 3.4.
**Produces:** `preparePhoto(file: Blob): Promise<PreparedPhoto>`, `targetSize(width, height, max: number)`, `PhotoError`. `PreparedPhoto` is `{ blob: Blob; thumb: Blob; width: number; height: number; bytes: number }`.

All the work happens in the visitor's browser. The photo is read with `createImageBitmap(file, { imageOrientation: 'from-image' })`, shrunk so that its longest side is at most 1600px, and saved as WebP at quality 0.82. If the result is over 400 KB the quality drops in steps to 0.6. If the browser cannot write WebP, it writes JPEG. A thumbnail with its longest side at 320px is made the same way.

Limits and messages:

| Case | Message |
|---|---|
| Not an image | "That file is not a photo. Please choose a JPG, PNG or WebP." |
| A photo the browser cannot read, such as HEIC | "This photo's format can't be read here. Please export it as JPG and try again." |
| Larger than 12 MB before shrinking | "Please choose a photo under 12 MB." |
| Narrower than 320px | A warning, not a block: "This photo is small. It may look blurry on a wide screen." |
| More than 30 photos in one design | "That is the most photos one website can hold. Remove one to add another." |

The picker shows the photo, lets the visitor drag it to choose what stays in frame, and asks for its description. The description is required.

- [ ] **Step 1: Write the failing tests**

`tests/unit/photo-maths.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { targetSize } from '../../src/builder/photos/process';

describe('targetSize', () => {
  it('leaves a small photo alone', () => {
    expect(targetSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('shrinks a large photo to its longest side', () => {
    expect(targetSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(targetSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('shrinks to a thumbnail', () => {
    expect(targetSize(1600, 1200, 320)).toEqual({ width: 320, height: 240 });
  });
});
```

`tests/e2e/photos.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { openBuilder, previewHtml } from '../helpers/builder';

/** A 640 by 480 PNG, made in the page so no binary file lives in the repository. */
async function png(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#2ec4b6';
    g.fillRect(0, 0, 640, 480);
    return Array.from(Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]!), (c) => c.charCodeAt(0)));
  });
  return Buffer.from(bytes);
}

test('a visitor adds a photo and its description, and sees it in the preview', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await page.getByLabel('Add a photo').setInputFiles({ name: 'kitchen.png', mimeType: 'image/png', buffer: await png(page) });
  await page.getByLabel('Photo description').fill('A bright kitchen');
  await expect(page.getByLabel('Photo description')).toHaveValue('A bright kitchen');
  expect(await previewHtml(page)).toContain('alt="A bright kitchen"');
  expect(await previewHtml(page)).toMatch(/<img[^>]+src="blob:/);
});

test('a file that is not a photo is refused with a plain message', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await page.getByLabel('Add a photo').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('not a photo');
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/photo-maths.test.ts && npm run test:e2e -- tests/e2e/photos.spec.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the picker and the processing, then run again**

Run: `npx vitest run tests/unit/photo-maths.test.ts && npm run test:e2e -- tests/e2e/photos.spec.ts`
Expected: PASS, 3 tests and 2 tests.

- [ ] **Step 4: Commit**

```bash
git add src/builder tests
git commit -m "Task 3.5: photos"
```

### Task 3.6: Save, the private link, agreeing to the terms, and sending

**Files:**
- Create: `src/builder/pages/SendStep.tsx`, `src/builder/pages/SavedPage.tsx`, `src/shared/turnstile.ts`
- Modify: `src/builder/state/index.ts`, `src/builder/state/draft.ts`, `src/builder/pages/DesignStep.tsx`, `src/builder/preview/Toolbar.tsx`, `src/builder/preview/SectionControls.tsx` (a message at a control), `src/builder/pages/ContentStep.tsx`, `src/builder/content/FieldEditor.tsx` (a message at a field), `tests/helpers/api.ts`
- Test: `tests/e2e/send.spec.ts`

**Needs:** Task 3.5.
**Produces:** `createDesign`, `uploadPhoto`, `saveDesign`, `submitDesign`, `getDesign` on the API client. `turnstileToken(container: HTMLElement): Promise<string>`.

- **Saving** sends the design and the wording once and gets back an id and a private token. It then uploads each photo. The token is kept in the browser with the draft. Every later save, send or change carries it.
- **The private link** is `<origin>/d/<token>`. It is shown in the text box "Your private link" with "Copy link".
- **Agreeing to the terms.** Sending needs a ticked box: "I have read the Privacy policy and the Terms of use." Each of the two names is a link to that page, in a new tab. Until the box is ticked, "Send my design" is switched off and the page says why. Beside it, unticked by default, is "You may email me news and offers". Both answers travel with the contact details.
- **Sending** adds the contact details. Before it sends, the page lists anything still flagged as an example: "12 lines still show our example wording. Keep them and we will go over them with you, or go back and change them."
- **The bot check** loads Cloudflare's script, renders the widget and waits for its token. If `turnstileSiteKey` is empty, sending is switched off and the page says so. It never sends without a token.
- **A refused save.** The server checks a save with the page's own checks and can refuse it (J.1): 400 `invalid-design` with `errors`, or 400 `invalid-content` with `issues`. The page says then that the design was not saved, in one line at the top of the step with role `alert`: "We could not save your design. Nothing you typed is lost." It shows the step where the first error or issue is, the design step or the wording step. It shows each error at the control its `path` names: `theme` the theme button, `colours` the colour button, and `sections.<n>`, with whatever follows, the controls of the section at that number, from 0. It shows each issue at the field its `sectionId` and `path` name, as the wording step knows it, and marks that field `aria-invalid="true"`. The message is the accessible description of the control or the field. The words are the page's own and never a server's (J.3): what the page's own check says of that place, `validateDesign` or `validateContent`, and where that says nothing, "Change this and try again." The page brings the first of them into view and moves focus to it. Everything the visitor typed stays where they typed it, and nothing is sent again by itself.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { fillRequiredFacts, openBuilder } from '../helpers/builder';
import { lastApiState, refuseNextSave } from '../helpers/api';

async function reachSend(page: import('@playwright/test').Page) {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
}

test('saving gives a private link, and the link brings the work back', async ({ page }) => {
  await reachSend(page);
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  const link = page.getByLabel('Your private link');
  await expect(link).toHaveValue(/\/d\/[\w-]+$/);
  expect(lastApiState().designs).toHaveLength(1);
  await page.goto(await link.inputValue());
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
});

test('sending needs the tick for the terms, then adds the contact details and carries the bot token', async ({ page }) => {
  await reachSend(page);
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill('jo@example.com');
  await expect(page.getByRole('button', { name: 'Send my design' })).toBeDisabled();
  await expect(page.getByText(/read the Privacy policy and the Terms of use/)).toBeVisible();
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByLabel('You may email me news and offers').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  const design = lastApiState().designs[0]!;
  expect(design.submitted).toMatchObject({ name: 'Jo', email: 'jo@example.com', agreed: true, marketingOptIn: true });
  expect(design.turnstileToken).toBe('XXXX.DUMMY.TOKEN.XXXX');
});

test('the two legal links lead to their pages in a new tab, and news is not ticked in advance', async ({ page }) => {
  await reachSend(page);
  for (const [name, href] of [['Privacy policy', '/privacy/'], ['Terms of use', '/terms/']]) {
    const link = page.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href!);
    await expect(link).toHaveAttribute('target', '_blank');
  }
  await expect(page.getByLabel('You may email me news and offers')).not.toBeChecked();
});

test('sending is switched off when no bot-check key is configured', async ({ page }) => {
  await openBuilder(page, { turnstileSiteKey: '' });
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await expect(page.getByRole('button', { name: 'Send my design' })).toBeDisabled();
  await expect(page.getByText(/switched off/)).toBeVisible();
  expect(lastApiState().designs.filter((d) => d.submitted)).toHaveLength(0);
});

test('a save refused for its design shows each error at its control, brings the first into view and keeps what was typed', async ({ page }) => {
  await reachSend(page);
  refuseNextSave({
    error: 'invalid-design',
    errors: [
      { code: 'UNKNOWN_THEME', path: 'theme', message: 'The server wrote this.' },
      { code: 'BAD_LAYOUT', path: 'sections.2.layout', message: 'The server wrote this.' },
    ],
  });
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('We could not save your design. Nothing you typed is lost.');
  const theme = page.getByRole('button', { name: 'Theme: Sunlit' });
  await expect(theme).toHaveAccessibleDescription(/Change this and try again\./);
  await expect(page.getByRole('group', { name: 'FAQ section' })).toHaveAccessibleDescription(/Change this and try again\./);
  await expect(theme).toBeFocused();
  await expect(theme).toBeInViewport();
  await expect(page.getByText('The server wrote this.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(page.getByLabel('Business name')).toHaveValue('Northside Café');
  expect(lastApiState().designs).toHaveLength(0);
});

test('a save refused for its wording shows each issue at its field, brings the first into view and keeps what was typed', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const phone = page.getByLabel('Phone', { exact: true });
  const email = page.getByLabel('Email', { exact: true });
  // A fact that still shows its hint, and an email address that is not one: two the page's own check refuses.
  const hint = (await phone.getAttribute('placeholder'))!;
  await phone.fill(hint);
  await email.fill('not-an-address');
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  refuseNextSave({
    error: 'invalid-content',
    issues: [
      { sectionId: 'site', path: 'phone', code: 'EXAMPLE_FACT', message: 'The server wrote this.' },
      { sectionId: 'site', path: 'email', code: 'BAD_FORMAT', message: 'The server wrote this.' },
    ],
  });
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByRole('heading', { name: 'Your wording' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('We could not save your design. Nothing you typed is lost.');
  for (const [field, message] of [[phone, /Phone still shows the hint/], [email, /Email is one email address/]] as const) {
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(message);
  }
  await expect(phone).toBeFocused();
  await expect(phone).toBeInViewport();
  await expect(phone).toHaveValue(hint);
  await expect(email).toHaveValue('not-an-address');
  await expect(page.getByLabel('Business name')).toHaveValue('Northside Café');
  await expect(page.getByRole('group', { name: 'FAQ', exact: true }).getByLabel('Question').first()).toHaveValue('Do you deliver?');
  await expect(page.getByText('The server wrote this.')).toHaveCount(0);
  expect(lastApiState().designs).toHaveLength(0);
  // Once the two are changed, the same button saves, and the page is not stuck on the refusal.
  await phone.fill('');
  await email.fill('jo@example.com');
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByRole('button', { name: 'Save and get a link' }).click();
  await expect(page.getByLabel('Your private link')).toHaveValue(/\/d\/[\w-]+$/);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/send.spec.ts`
Expected: FAIL, none of the steps can be found.

- [ ] **Step 3: Write the step, then run again**

The first test needs the review page of Task 3.7. Leave it out until that task, then add it.

The double in `tests/helpers/api.ts` keeps `agreed` and `marketingOptIn` in `submitted`, and answers 400 `not-agreed` when `agreed` is not `true`, as the real server will in Task 4.3.

The double also refuses the next save when a test asks with `refuseNextSave(answer)` (J.4), and the page shows that refusal as its bullet on a refused save says. The last two tests need no review page.

From now on, every test that sends in a browser ticks the box first. Tasks 3.8 and 4.12 have those lines already.

Run: `npm run test:e2e -- tests/e2e/send.spec.ts`
Expected: PASS, the five tests that need no review page, on each project.

- [ ] **Step 4: Commit**

```bash
git add src/builder src/shared tests
git commit -m "Task 3.6: save, private link and sending"
```

### Task 3.7: The client's review page

**Files:**
- Create: `src/review/ReviewPage.tsx`, `src/review/Thread.tsx`, `src/review/ApproveDialog.tsx`, `src/review/VersionsList.tsx`, `src/review/EditPage.tsx`
- Modify: `src/builder/app.tsx`, `tests/e2e/send.spec.ts`
- Test: `tests/e2e/review.spec.ts`

**Needs:** Task 3.6.
**Produces:** `postMessage`, `approveDesign` on the API client.

`/d/<token>` is the page the client sees. It holds:

- **The demo.** The current design in a `PreviewFrame` in view mode, with the size buttons beside it.
- **The conversation.** Every message between client and owner, oldest first. A box "Write a message" and a button "Send". A "Mention a section" menu adds a section's name to the message.
- **The versions.** A list of every version. Choosing one shows it in the demo.
- **"Change the design"**, which opens the same builder steps on this design. Saving there makes a new version.
- **"I approve version 3"**, which opens a dialog with two checkboxes and a button "Approve". It is replaced by "You approved version 3 on 24 November" once it is done. When a newer version exists, the page says "Version 4 has changed since you approved version 3" and offers the button again.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { installApiMock, seedDesign } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';

test('the client sees the demo, writes in the conversation and approves one version', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 3 })}`);
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await page.getByLabel('Write a message').fill('Could the hero photo be on the left?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Could the hero photo be on the left?')).toBeVisible();
  await page.getByRole('button', { name: 'I approve version 3' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(dialog.getByRole('alert')).toContainText('both');
  await dialog.getByLabel('The prices, hours and details are correct.').check();
  await dialog.getByLabel('I may use these photos.').check();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/You approved version 3/)).toBeVisible();
});

test('a link that does not work says so, and shows nothing', async ({ page }) => {
  await installApiMock(page);
  await page.goto('/d/nope');
  await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toHaveCount(0);
});
```

`seedDesign(fields)` makes the double answer `GET /api/designs/<token>` with one sent design and returns its token.

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/review.spec.ts`
Expected: FAIL, the page shows nothing.

- [ ] **Step 3: Write the page, then run again**

Add the first test of `tests/e2e/send.spec.ts`, which needs this page.

Run: `npm run test:e2e -- tests/e2e/review.spec.ts tests/e2e/send.spec.ts`
Expected: PASS on each project.

- [ ] **Step 4: Commit**

```bash
git add src/review src/builder tests
git commit -m "Task 3.7: the client's review page"
```

### Task 3.8: The phone and the accessibility pass

**Files:**
- Create: `tests/e2e/journey.spec.ts`
- Modify: any file under `src/builder/`, `src/review/` and `src/shared/` that a failure points at
- Test: `tests/e2e/journey.spec.ts`

**Needs:** Task 3.7.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { lastApiState } from '../helpers/api';
import { fillRequiredFacts, openBuilder } from '../helpers/builder';

test('a person can design, add wording and send on a phone', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('group', { name: 'Hero section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill('jo@example.com');
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  expect(lastApiState().designs[0]!.submitted).toMatchObject({ email: 'jo@example.com' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('the builder and the review page have no accessibility violations', async ({ page }) => {
  await openBuilder(page);
  const scan = async () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  expect((await scan()).violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
});
```

- [ ] **Step 2: Run everything on the phone project**

Run: `npm run test:e2e -- --project=e2e-phone`
Expected: every test in `tests/e2e/` passes at the phone size.

- [ ] **Step 3: Fix what it shows**

A control that cannot be reached, read or tapped on a 390px screen is fixed in the component, not in the test.

- [ ] **Step 4: Commit**

```bash
git add src tests
git commit -m "Task 3.8: phone and accessibility pass"
```

The checks a person does by hand are in Stage 5 (5.4). An agent may do them first and put the evidence in `artifacts/3.8/`, but they are signed off by a person.

### Task 3.9: The owner's public pages and the search check

**Files:**
- Create: `vite.pages.config.ts`, `src/pages/build.ts`, `read.ts`, `render.ts`, `home.ts`, `seo.ts`, `styles.css`, `templates/_headers`
- Create: `scripts/home-plugin.ts`, `scripts/make-pictures.mjs`, `src/builder/boot.tsx`, `public/favicon.svg`
- Create: `content/site.ts`, `content/home.md`, `content/faq.json`, `content/pages/prices.md`, `content/pages/how-it-works.md`
- Create by hand, once: `content/og.jpg` and `content/designer.webp`, with `scripts/make-pictures.mjs`
- Modify: `index.html`, `vite.config.ts`, `package.json`, `.gitignore`, `eslint.config.js`, `tsconfig.json` (it takes `content` in, so `site.ts` is type-checked), `vitest.config.ts`, `playwright.config.ts`, `src/builder/main.tsx`
- Delete: the hand-written `public/_headers` and `public/404.html`. Both are written by `npm run pages` from now on.
- Create for the tests: `tests/fixtures/bad/seo/`
- Test: `tests/pages/seo.test.ts`, `tests/e2e/public.spec.ts`, `tests/e2e/public-weight.spec.ts`

**Needs:** Task 3.6 and Task 4.1. **Protected:** `content/site.ts`.
**Produces:** `SITE`, `markdown()`, `readFolder()`, `readMarkdownFile()`, `need()`, `headOf()`, `headerOf()`, `footerOf()`, `renderPage(input)`, `homePage()`, `checkSeo(folder, site)`, `addressOf(file)`, `homePlugin()`, the scripts `pages`, `test:pages`, `check:seo` and `check:lighthouse`.

Until now the home page has been an empty shell that a script fills. A search engine that runs no code reads nothing from it. This task puts the owner's real content into the HTML, around the designer.

The rules:

- **Every public page holds its content in its HTML.** The designer is the one thing that may need a script to appear.
- **The designer's code is large, so it loads after the page has loaded**: when the browser is idle, or at once if the visitor presses "Start designing". Until then, the visitor sees a picture of the designer with the note "The designer needs JavaScript."
- **On the home page the step headings are `h2`**, because the page's `h1` is the home page's own. On `/d/<token>` and `/admin/*` they stay `h1`, and the home page's content is hidden there.
- **A wrong address answers 404 with a "Page not found" page.** Task 4.1 set the Worker to do that.
- **While `launchReady` is false in `content/site.ts`**, every public page carries `noindex` and `robots.txt` allows nothing. Part 5 (5.5) flips it.
- **The pages use the library's tokens and its Sunlit theme**, so they look like what a client will get. The layout lint reads `src/pages/styles.css` too.
- **Wording is the owner's.** This task writes drafts with `SAMPLE` blanks where only the owner knows the answer. `content/faq.json`, `prices.md` and `how-it-works.md` say nothing about the owner's business that is not true or not marked.
- **The address of every page ends in `/`**: `/prices/`, `/how-it-works/`, `/privacy/`, and later `/blog/<slug>/`.

Appendix O has the code and the file formats.

- [ ] **Step 1: Write the failing tests**

`tests/e2e/public.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { installApiMock } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';

const PAGES = ['/prices/', '/how-it-works/'];
const ALL = ['/', ...PAGES];

test('the home page can be read with JavaScript switched off', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start designing' }).first()).toHaveAttribute('href', '#designer');
  await expect(page.getByText('The designer needs JavaScript.')).toBeVisible();
  for (const name of ['Prices', 'How it works']) {
    await expect(page.getByRole('contentinfo').getByRole('link', { name }), name).toBeVisible();
  }
  await page.close();
});

test('the designer appears once the page has loaded, and works', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start designing' }).first().click();
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design', level: 2 })).toBeVisible();
});

test('a private link page hides the home content, and the step headings are its own h1', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/d/nope');
  await expect(page).toHaveAttribute('html', 'data-route', 'app');
  await expect(page.locator('[data-route="home"]').first()).toBeHidden();
  await expect(page.getByRole('heading', { name: 'This link does not work', level: 1 })).toBeVisible();
});

test('every public page but the home page is whole without the designer, and carries no designer code', async ({ page }) => {
  for (const path of PAGES) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('#app').count(), path).toBe(0);
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Prices' }), path).toBeVisible();
  }
});

test('a wrong address answers 404 with a page a person can read', async ({ page }) => {
  const response = await page.goto('/no-such-page/');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
});

test('nothing is offered to a search engine before launch', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute('content', 'noindex');
  }
  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /');
});

test('the public pages have no accessibility violations', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.map((v) => `${path} ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});
```

The import is `import AxeBuilder from '@axe-core/playwright';`. The home page is scanned with the designer still to come. Task 3.11 adds the legal pages to `ALL`, and Task 3.10 adds `/blog/` and a post.

The last test is turned around in 5.5, when the owner sets `launchReady` to `true`. Task 3.11 adds the five legal pages to `PAGES`, and a check that the footer links to each of them.

`tests/e2e/public-weight.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

for (const path of ['/', '/prices/', '/how-it-works/']) {
  test(`${path}: the first screen is at most 300 KB in 15 requests`, async ({ page }) => {
    let bytes = 0;
    let requests = 0;
    page.on('response', async (response) => {
      requests += 1;
      bytes += (await response.body()).byteLength;
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path, { waitUntil: 'load' });
    expect(requests, path).toBeLessThanOrEqual(15);
    expect(bytes, path).toBeLessThanOrEqual(300 * 1024);
  });
}
```

This test is also the proof that the designer waits. If its code loaded before the `load` event, the weight would be far over.

`tests/pages/seo.test.ts`:

```ts
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSeo } from '../../src/pages/seo';
import { SITE } from '../../../content/site';

const BAD = 'tests/fixtures/bad/seo';
const AS_BUILT = { launchReady: false };
const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A copy of the good pages, so one file can be given a fault. */
function copyOfGood(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wc-seo-'));
  cpSync(join(BAD, 'good'), dir, { recursive: true });
  made.push(dir);
  return dir;
}

/** The good pages with their home page replaced by one bad example. */
function withPage(file: string): string {
  const dir = copyOfGood();
  cpSync(join(BAD, file), join(dir, 'index.html'));
  return dir;
}

const rules = (dir: string) => checkSeo(dir, AS_BUILT).map((issue) => issue.rule);

describe('the search check', () => {
  it('passes a good set of pages', () => {
    expect(checkSeo(join(BAD, 'good'), AS_BUILT)).toEqual([]);
  });

  it.each([
    ['two-h1.html', 'one-h1'],
    ['skipped-heading.html', 'heading-order'],
    ['long-title.html', 'title-length'],
    ['no-description.html', 'description'],
    ['no-canonical.html', 'canonical'],
    ['no-share-image.html', 'share-tags'],
    ['bad-json.html', 'structured-data'],
    ['dead-link.html', 'internal-link'],
    ['image-without-size.html', 'image'],
    ['no-words.html', 'words'],
  ])('reports %s', (file, rule) => {
    expect(rules(withPage(file))).toContain(rule);
  });

  it('reports a title another page uses, a page the sitemap leaves out, and a sitemap address with no page', () => {
    const dir = copyOfGood();
    cpSync(join(BAD, 'duplicate-title.html'), join(dir, 'prices', 'index.html'));
    expect(rules(dir)).toContain('title-used');
    cpSync(join(BAD, 'sitemap-missing-page.xml'), join(dir, 'sitemap.xml'));
    expect(rules(dir)).toContain('sitemap');
    cpSync(join(BAD, 'sitemap-extra-page.xml'), join(dir, 'sitemap.xml'));
    expect(rules(dir)).toContain('sitemap');
  });

  const built = 'dist/client';
  it.skipIf(!existsSync(join(built, 'index.html')))('passes the built builder site, or says NOT RUN', () => {
    // SITE is what the build read, so `launchReady` here is the same as in the pages.
    const issues = checkSeo(built, SITE);
    if (issues.length) console.warn(issues.map((i) => `${i.path}: ${i.rule}: ${i.detail}`).join('\n'));
    expect(issues).toEqual([]);
  });

  it.runIf(!existsSync(join(built, 'index.html')))('NOT RUN: the builder was not built', () => {
    console.warn('NOT RUN: the search check on the builder itself, because dist/client is missing. Run `npm run build` first.');
  });
});
```

The bad examples are in `tests/fixtures/bad/seo/`. `good/` is a small set of pages that passes: `index.html`, `prices/index.html`, `privacy/index.html`, `sitemap.xml`, `robots.txt`. Each other file is one good page with one fault. Write them from the rules in Appendix O.5, not by copying a real page.

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/public.spec.ts && npx vitest run tests/pages/seo.test.ts`
Expected: FAIL. The home page has no `h1`, `/prices/` answers the app page, and `checkSeo` cannot be found.

- [ ] **Step 3: Write the pages build**

Appendix O.1 to O.4 and O.6: `vite.pages.config.ts`, the four files in `src/pages/`, `content/site.ts`, the drafts in `content/`, `scripts/home-plugin.ts` and `scripts/make-pictures.mjs`.

- `package.json` gains `marked` and these scripts. `dev` and `build` run `pages` first, so the pages are never stale.

```json
"pages": "vite build --config vite.pages.config.ts && node dist-pages/build.js",
"dev": "npm run pages && vite dev",
"build": "npm run pages && vite build",
"test:pages": "vitest run tests/pages",
"check:seo": "npm run build && vitest run tests/pages/seo.test.ts",
"check:lighthouse": "node scripts/lighthouse.mjs",
"check": "npm run typecheck && npm run lint && npm run test && npm run build && npm run test:pages && npm run test:sweep"
```

- `.gitignore` gains everything `npm run pages` writes (the list is in O.4). `eslint.config.js` ignores `dist-pages/**`. `vitest.config.ts` includes `tests/pages/**/*.test.ts`.
- `index.html` loses its `noindex` line. The plugin writes it while `launchReady` is false.
- `src/builder/main.tsx`: the heading level by route, and the designer picture is removed when the designer appears.
- `content/site.ts` and the drafts are written with `SAMPLE` where only the owner knows the answer.

- [ ] **Step 4: Write the search check**

Appendix O.7. `src/pages/seo.ts` has no imports but Node's own, so it runs in a unit test and reads the built folder the way a search engine would: as files.

- [ ] **Step 5: Run and see them pass**

Run: `npm run check`
Expected: all green. The search check on the built builder site reports nothing.

- [ ] **Step 6: Look at the pages**

Run: `npm run dev`
Expected: open `/`, `/prices/`, `/how-it-works/`, `/privacy/` and a wrong address, at 390px and at 1280px. Put screenshots in `artifacts/3.9/`. Switch JavaScript off in the browser and look at `/` again.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Task 3.9: public pages, lazy designer and the search check"
```

### Task 3.10: The blog

**Files:**
- Create: `src/pages/blog.ts`, `src/pages/feed.ts`, `scripts/blog-image.mjs`
- Create: `content/blog/_template.md`, `content/blog/images/`, and two example posts
- Modify: `src/pages/build.ts`, `src/pages/render.ts`, `src/pages/seo.ts`, `playwright.config.ts`, `package.json`
- Create for the tests: `tests/fixtures/blog/`
- Test: `tests/pages/blog.test.ts`, `tests/e2e/blog.spec.ts`

**Needs:** Task 3.9. **Protected:** `content/blog/**`.
**Produces:** `readPosts(folder, { drafts })`, `postUrl(post)`, `renderFeed(posts, site)`, `npm run blog:image`.

The blog is how the owner's site answers the questions people type into a search engine. One post answers one question, in the owner's own words.

- **A post is a Markdown file** in `content/blog/`, named `<year>-<month>-<day>-<slug>.md`. Its first lines say the title, the description, the dates, the author and the tags (O.7).
- **A post is a draft until a person publishes it.** A draft carries `draft: true` and is left out of every build, unless `BLOG_DRAFTS=1` is set. The tests set it. Publishing is changing one word, and `content/blog/**` is a protected area, so that change waits in the owner's inbox.
- **Nothing is invented.** No statistic, customer, price or promise that the owner did not state. The two example posts say only things that are true for anyone: what to have ready, and how the process goes.
- **Each post has one `h1`, the author and the dates on the page**, a cover when there is one, and structured data that repeats them.
- **The list of posts is `/blog/`, newest first.** The feed is `/feed.xml`. Every post is in the sitemap with the day it was last changed.
- **A picture is prepared once**, with `npm run blog:image -- <file>`. It writes a 1600-wide and an 800-wide WebP and a small file that remembers the sizes, so the page never jumps.
- **A post links back to the designer** at its end, and to two other posts.

- [ ] **Step 1: Write the failing tests**

`tests/pages/blog.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { postUrl, readPosts } from '../../src/pages/blog';
import { renderFeed } from '../../src/pages/feed';

const POSTS = 'tests/fixtures/blog';

describe('the blog', () => {
  it('lists published posts newest first, and leaves drafts out', () => {
    const posts = readPosts(POSTS, { drafts: false });
    expect(posts.map((post) => post.slug)).toEqual(['second-post', 'first-post']);
    expect(readPosts(POSTS, { drafts: true }).map((post) => post.slug)).toEqual(['third-post', 'second-post', 'first-post']);
  });

  it('gives every post an address that ends in a slash', () => {
    expect(postUrl(readPosts(POSTS, { drafts: false })[0]!)).toBe('blog/second-post/');
  });

  it('refuses a post whose description is the wrong length, and one with no author or no date', () => {
    expect(() => readPosts('tests/fixtures/bad/blog/short-description', { drafts: false })).toThrow(/description/);
    expect(() => readPosts('tests/fixtures/bad/blog/no-author', { drafts: false })).toThrow(/author/);
  });

  it('writes a feed with the same posts as the list', () => {
    const posts = readPosts(POSTS, { drafts: false });
    const xml = renderFeed(posts, { name: 'Website Creator', url: 'https://example.workers.dev' });
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml).toContain('<link>https://example.workers.dev/blog/second-post/</link>');
  });
});
```

`tests/e2e/blog.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

test('the blog lists the posts, and a post can be read', async ({ page }) => {
  await page.goto('/blog/');
  await expect(page.getByRole('heading', { name: 'From the blog', level: 1 })).toBeVisible();
  const first = page.getByRole('main').getByRole('link', { name: /What to have ready/ }).first();
  await first.click();
  await expect(page).toHaveURL(/\/blog\/[\w-]+\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Start designing' })).toBeVisible();
  await page.goto('/feed.xml');
  expect(await page.textContent('xml')).toContain('<rss');
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/pages/blog.test.ts`
Expected: FAIL, `Failed to resolve import` for `../../src/pages/blog`.

- [ ] **Step 3: Write the blog**

Appendix O.8. `playwright.config.ts` passes `env: { BLOG_DRAFTS: '1' }` to the web server, so the two example posts exist in tests and nowhere else. Create `tests/fixtures/bad/blog/short-description/` and `tests/fixtures/bad/blog/no-author/` with one post each. `package.json` gains `"blog:image": "node scripts/blog-image.mjs"`.

The search check gains one rule for posts: the author and the two dates must be on the page and in the structured data.

- [ ] **Step 4: Run everything**

Run: `npm run check`
Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Task 3.10: the blog"
```

### Task 3.11: The five legal pages and the accessibility statement

**Files:**
- Create: `content/legal/privacy.md`, `terms.md`, `service-agreement.md`, `cookies.md`, `accessibility.md`
- Create: `src/pages/legal.ts`, `src/pages/cookies.ts`, `scripts/check-blanks.mjs`
- Modify: `src/pages/build.ts`, `src/pages/render.ts`, `content/site.ts`, `package.json`
- Create for the tests: `tests/fixtures/legal/clean/`, `tests/fixtures/legal/with-blanks/`
- Test: `tests/pages/legal.test.ts`

**Needs:** Task 3.9 and Task 4.6. **Protected:** `content/site.ts`.
**Produces:** `LEGAL_POINTS`, `cookieTable({ tools })`, `cookieTableHtml(rows)`, `npm run check:blanks`.

The owner's site tells the truth about itself, the same way a client site does (Task 1.15).

- **Five pages**, at `/privacy/`, `/terms/`, `/service-agreement/`, `/cookies/` and `/accessibility/`. Appendix N.4 says what each must cover.
- **The wording is a draft.** What the pages say about how the builder works comes from this plan and is true: what the form asks for, what is stored, who carries the data, and that nothing is tracked before a yes. What only the owner or a lawyer can decide is a blank.
- **A blank is written `[SAMPLE: what is missing]`.** The build shows it highlighted, so nobody mistakes it for finished text. `scripts/check-blanks.mjs` lists every one and fails while any remains.
- **The owner's details live in one place**, `content/site.ts`. A page refers to one as `{{businessName}}`. A token that `content/site.ts` does not have stops the build.
- **The cookie table is never typed by hand.** `src/pages/cookies.ts` writes it from the list of tools (`CONSENT_TOOLS`) and from `SERVER_COOKIES`, the list the server sets its own cookie from (Task 4.6). So the Cookie policy cannot drift from what the site does. With no tool switched on, the table holds only the administrator's cookie, and the page says a visitor gets none.
- **A tool switched on in `content/site.ts` puts the banner on every public page**, open on the Cookie policy page. By default there is none.
- **Each page names the points it covers** in a comment on its first line: `<!-- covers: who-we-are, what-we-collect -->`. The points are `LEGAL_POINTS` in `src/pages/legal.ts`, copied from Appendix N.4. A test fails if a page misses one. The build removes the comment.

- [ ] **Step 1: Write the failing tests**

`tests/pages/legal.test.ts`:

```ts
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';
import { cookieTable, cookieTableHtml } from '../../src/pages/cookies';
import { LEGAL_POINTS } from '../../src/pages/legal';
import { type PageInput, renderPage } from '../../src/pages/render';
import { SERVER_COOKIES } from '../../src/shared/cookies';
import { SITE } from '../../../content/site';

const PAGES = ['privacy', 'terms', 'service-agreement', 'cookies', 'accessibility'];
const legal = (name: string) => readFileSync(`content/legal/${name}.md`, 'utf8');
const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };
const blanks = (folder: string) => spawnSync(process.execPath, ['scripts/check-blanks.mjs', folder], { encoding: 'utf8' });

describe("the owner's legal pages", () => {
  it('has the five pages, each with a title, a description and the day it was last changed', () => {
    for (const name of PAGES) {
      const text = legal(name);
      expect(text, name).toMatch(/^title: .{10,70}$/m);
      expect(text, name).toMatch(/^updated: \d{4}-\d{2}-\d{2}$/m);
      expect(text, name).toMatch(/^description: .{70,160}$/m);
    }
  });

  it('names every point of its checklist, and only those', () => {
    expect(Object.keys(LEGAL_POINTS).sort()).toEqual(PAGES);
    for (const name of PAGES) {
      const covered = /<!-- covers: ([\s\S]*?) -->/.exec(legal(name))?.[1].split(',').map((point) => point.trim()) ?? [];
      expect(covered, name).toEqual(LEGAL_POINTS[name as keyof typeof LEGAL_POINTS]);
    }
  });

  it('uses only details that content/site.ts has', () => {
    for (const name of PAGES) {
      for (const [, token] of legal(name).matchAll(/\{\{(\w+)\}\}/g)) expect(Object.keys(SITE), `${name}: ${token}`).toContain(token!);
    }
  });

  it('the blank check lists every blank, and fails while one remains', () => {
    expect(blanks('tests/fixtures/legal/clean').status).toBe(0);
    const dirty = blanks('tests/fixtures/legal/with-blanks');
    expect(dirty.status).toBe(1);
    expect(dirty.stdout).toContain('2 blanks');
  });

  it('writes the cookie table from the two lists, so it cannot drift', () => {
    const names = (tools: PageInput['tools']) => cookieTableHtml(cookieTable({ tools })).match(/<code>([^<]+)<\/code>/g)!.map((cell) => cell.slice(6, -7));
    expect(names([])).toEqual(['wc_session']);
    expect(names([cloudflare])).toEqual(['consent', 'wc_session']);
    expect(SERVER_COOKIES.map((cookie) => cookie.name)).toEqual(['wc_session']);
  });

  it('puts the cookie banner on a page only when a tool is on, and keeps it open on the Cookie policy page', () => {
    const page = (path: string, tools: PageInput['tools']) =>
      renderPage({ site: SITE, path, title: 'Privacy policy', description: 'How this website handles what you type into it, who carries it, and how to ask for it to be removed.', body: '<p>Text.</p>', tools });
    expect(page('privacy/', [])).not.toContain('data-consent');
    expect(page('privacy/', [cloudflare])).toContain(' data-consent role="region"');
    expect(page('privacy/', [cloudflare])).toMatch(/tabindex="-1" hidden>/);
    expect(page('cookies/', [cloudflare])).toContain('data-consent-always');
  });
});
```

The two fixture folders each hold a `legal/privacy.md` and a `site.ts`. `clean/` has no blank. `with-blanks/` has two.

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/pages/legal.test.ts`
Expected: FAIL, `Failed to resolve import` for `../../src/pages/legal`.

- [ ] **Step 3: Write the five pages**

Appendix N.4 has the points each page covers. Write each one in plain English, as a person at a small business would want to read it.

Then make the two tests of Task 3.9 cover the legal pages: add `/privacy/`, `/terms/`, `/service-agreement/`, `/cookies/` and `/accessibility/` to `PAGES` in `tests/e2e/public.spec.ts`, check that the footer of every page links to each of them by name, and add them to `tests/e2e/public-weight.spec.ts`.

- Say only what is true of the builder. Where this plan is the source, such as "a design that is never sent is deleted after 30 days", say it plainly.
- Use `[SAMPLE: …]` for what only the owner or a lawyer can decide: the legal name, the address, the region whose law applies, how long a sent design is kept, what a purchase includes, how many rounds of changes, the deposit and the refund terms, the day the accessibility was last checked.
- `{{token}}` for what the owner supplies in `content/site.ts`. Add the keys the pages need to that file, each holding a blank for now.
- In `cookies.md`, put `<!-- cookies:table -->` where the table goes. The build replaces it. The open banner is never typed into the page: when a tool is on, `renderPage` puts it at the end of the Cookie policy page (Appendix O.5).
- `src/pages/cookies.ts` holds `cookieTable({ tools })`, which gives the rows, and `cookieTableHtml(rows)`, which gives the HTML. The rows are one for `consent` when a tool is on, then one for each tool, then one for each of `SERVER_COOKIES`. The Cookie policy of a client site makes the same table (Appendix N.2).
- `scripts/check-blanks.mjs` takes a folder, reads `legal/*.md` and `site.ts` in it, and prints each `[SAMPLE: …]` with its file and line. It prints `OK. No blank is left.` and exits 0 when there are none. Otherwise it prints how many there are and exits 1.
- `package.json` gains `"check:blanks": "node scripts/check-blanks.mjs content"`.

- [ ] **Step 4: Run everything**

Run: `npm run check`
Expected: all green.

Run: `npm run check:blanks`
Expected: a list of blanks, and exit code 1. That is right at this point. Part 5 (5.5) is where it must come back empty.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Task 3.11: the five legal pages and the accessibility statement"
```

**Stage 3 is finished when** every test in `tests/e2e/` passes on the desktop project and on the phone project, against the server double; `npm run check:seo` reports nothing on the built site; and `npm run check:blanks` lists only what the owner and the lawyer must fill in.

---

## Part 4: Stage 4, the server and the admin dashboard

Runs at the same time as Parts 2 and 3, once Task 1.16 is merged. Tasks in order, with 4.8 to 4.11 able to run at the same time once 4.7 is merged. Task 3.9 in Part 3 needs Task 4.1, so when one team works on both parts it does Task 4.1 first.

**The factory merges this part on its own review, CI and tests.** The sign-in code, the database migrations, the rate limits, the bot check, photo storage, the sending of email and the approve step are merged that way: none of them is a protected area under `vision.md`. What stays with the owner is the real act: a real deploy, a real email, a new secret, the verification of a domain, and deleting what is really stored. The tests use a stub and the local store, so nothing real is sent, deployed or deleted.

The tests in 4.1 to 4.7 talk to the real local server that `npm run dev` starts, with its local copy of the database and file storage. Nothing needs a Cloudflare account, a deploy or a real email.

| Task | What it adds |
|---|---|
| 4.1 | The server skeleton: routes, safe responses, the database and its first migration |
| 4.2 | Rate limits, the bot check, email and the nightly cleanup |
| 4.3 | Creating, reading, saving and sending a design |
| 4.4 | Photos |
| 4.5 | The conversation and the approve step |
| 4.6 | Admin sign-in: the first admin, login, sessions, invitations and resets |
| 4.7 | The admin API: overview, inbox, one design, status, changes, downloads |
| 4.8 | The admin pages for setup, login, accepting an invitation and resetting a password |
| 4.9 | The dashboard and the inbox |
| 4.10 | The page for one design: demo, summary, conversation, status |
| 4.11 | The download |
| 4.12 | The team page, and the whole journey against the real server |
| 4.13 | Deleting a design, and exporting what is stored about it |

The routes, the request bodies, the answers and the database tables are in Appendix I and Appendix J. Build to them exactly: Part 3 is written against the same Appendix J.

Three rules hold for the whole server:

- **The order of checks is always the same:** body size, then same site, then rate limit, then bot check, then validation, then work.
- **Fail closed.** A missing secret or setting makes the route answer 503 `not-configured`. It never makes the route open.
- **Nothing heavy.** Each request gets 10 milliseconds. The server stores and fetches. It never resizes a photo, builds a zip or hashes a password slowly.

### Task 4.1: The server skeleton

**Files:**
- Create: `src/server/router.ts`, `src/server/security.ts`, `src/server/db.ts`, `src/server/routes/config.ts`, `public/404.html`
- Create: `migrations/0001_init.sql`
- Modify: `src/server/index.ts`, `wrangler.jsonc` (its `assets` block), `playwright.config.ts` (adds `baseURL`), `src/server/env.d.ts` (gains `ASSETS: Fetcher`, the binding the `assets` block names)
- Test: `tests/e2e/api/server.spec.ts`, `tests/unit/server-skeleton.test.ts`

**Needs:** Task 1.16.
**Produces:** `route(method, path, handler)`, `handle(request, env, ctx)`, `json(data, status?, headers?)`, `error(status, code, extra?)`, `readJson(request, maxBytes)`, `sameOrigin(request)`, `clientIp(request)`, `timingSafeEqual(a, b)`, `randomToken()`, `tokenHash(token)`, `appPage(request, env)`.

- `router.ts` matches `:name` segments. A path that exists with another method answers 405, with `Allow`. An unknown `/api/` path answers 404 as JSON. For every method that changes something, `handle` checks two things before any handler runs, in the order of Part 4: a body that the request declares over its route's limit (`route` takes `{ maxBytes }`) answers 413 `too-large`, then a request from another site answers 403 `cross-origin`. A route that declares no limit takes no body. `readJson` counts the bytes as the handler reads, so a body that declares nothing is refused too. A refusal a handler throws (a `Refusal`, as `readJson` does) becomes its answer, and any other failure becomes 500 `server-error`, which tells the visitor nothing. `GET /api/config` comes from `routes/config.ts`. `POST /api/designs` is registered from this task on, with a stand-in that answers 501 `not-implemented` and stores nothing: this task's own test reads 405, 403 and 413 on that path. Task 4.3 gives the route its handler.
- `security.ts`: `json` always adds `Cache-Control: no-store`, `X-Robots-Tag: noindex` and the five security headers of the rule for every path in `public/_headers`: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` and `Content-Security-Policy` (issue #8, and `vision.md`: "Security headers are present on every page and file"). Cloudflare applies `_headers` to the files it serves and never to what the Worker answers, so `secured` puts the same five on every answer that leaves the Worker, and a test holds the list to that rule. `readJson` counts the bytes as it reads and throws a 413 over the limit. `sameOrigin` refuses a request whose `Sec-Fetch-Site` is set to anything but `same-origin` or `none`, or whose `Origin` is set to another host, or to something that is not a web address, such as `null`, or that is empty. A request that carries neither header did not come from a browser page, so it is allowed.
- `db.ts` wraps `env.DB` with `one(sql, ...params)` and `all(sql, ...params)`. `tokenHash` is SHA-256 in hex, so the database never holds a usable private link.
- The migration is Appendix I. Apply it locally with `npm run db:migrate:local`.
- **Three kinds of path.** `/api/*` goes to the router. `/d/*` and `/admin/*` are the app's own pages: `appPage` sends the page of `/index.html` for them, never cached and with `X-Robots-Tag: noindex`. So a private link or an admin page is kept out of search engines even if its address leaks. Everything else is a file or a page in `public/`, and an address that matches nothing answers 404 with `public/404.html`.

The `assets` block of `wrangler.jsonc` becomes:

```jsonc
"assets": {
  "binding": "ASSETS",
  "not_found_handling": "404-page",
  "run_worker_first": ["/api/*", "/d/*", "/admin", "/admin/*"]
}
```

`/admin` is listed on its own, as well as `/admin/*`: a pattern's `*` stands for what follows the slash, so `/admin/*` does not match `/admin`, and a browser that opens `/admin` would otherwise be answered by the asset layer with the not-found page. The spec proves it with a real navigation.

`public/404.html` is short here: the heading "Page not found", one line, and the link "Go to the home page". Task 3.9 writes it again with the owner's own pages and the owner's look.

`appPage` asks the `ASSETS` binding for `/`, which is the page of `/index.html`. Asked for `/index.html` itself the binding answers a redirect to `/`, as Cloudflare's `html_handling` says, so the app page would never arrive.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIResponse } from '@playwright/test';

test('the server answers the public settings', async ({ request }) => {
  const res = await request.get('/api/config');
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, turnstileSiteKey: '1x00000000000000000000AA', maxPhotos: 30 });
  expect(res.headers()['cache-control']).toBe('no-store');
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
});

test('an unknown API path answers 404 as JSON, and a wrong method 405', async ({ request }) => {
  expect((await request.get('/api/nope')).status()).toBe(404);
  expect((await request.get('/api/designs')).status()).toBe(405);
});

test('a state-changing request from another site is refused', async ({ request }) => {
  // `null` is the Origin of a page that has no origin of its own, such as a sandboxed frame or a file opened from disk.
  // An empty Origin is not a web address either.
  for (const origin of ['http://evil.test', 'null', '']) {
    const res = await request.post('/api/designs', { data: {}, headers: { origin } });
    expect(res.status(), origin).toBe(403);
    expect(await res.json(), origin).toEqual({ ok: false, error: 'cross-origin' });
  }
});

test('a body over the limit is refused', async ({ request }) => {
  const res = await request.post('/api/designs', { data: { big: 'x'.repeat(600_000) } });
  expect(res.status()).toBe(413);
});

test('the app page is served for private links and admin pages, and is never indexed or cached', async ({ request }) => {
  for (const path of ['/d/anything', '/admin', '/admin/designs/abc']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(await res.text(), path).toContain('<div id="app"></div>');
    expect(res.headers()['x-robots-tag'], path).toBe('noindex');
    expect(res.headers()['cache-control'], path).toBe('no-store');
  }
});

test('an address that matches nothing answers 404 with the not-found page', async ({ request }) => {
  const res = await request.get('/no-such-page');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('Page not found');
});

/** The headers of the rule for every path in `public/_headers`: what Cloudflare puts on the files it serves. */
function securityHeaders(): Record<string, string> {
  const lines = readFileSync(join(process.cwd(), 'public/_headers'), 'utf8').split(/\r?\n/);
  const rule: string[] = [];
  for (const line of lines.slice(lines.indexOf('/*') + 1)) {
    if (!/^\s+\S/.test(line)) break;
    rule.push(line);
  }
  return Object.fromEntries(rule.map((line) => [line.slice(0, line.indexOf(':')).trim().toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]));
}

test('every answer the server gives carries the five security headers of `_headers`', async ({ request }) => {
  const wanted = securityHeaders();
  expect(Object.keys(wanted).sort()).toEqual(['content-security-policy', 'permissions-policy', 'referrer-policy', 'x-content-type-options', 'x-frame-options']);
  // `_headers` is applied to the files Cloudflare serves and never to what the Worker answers, so the Worker adds them itself.
  // The kinds of answer are: a JSON answer, each refusal, the app page, and the not-found page.
  const answers: [string, () => Promise<APIResponse>][] = [
    ['a JSON answer', () => request.get('/api/config')],
    ['an unknown API path', () => request.get('/api/nope')],
    ['a wrong method', () => request.get('/api/designs')],
    ['a request from another site', () => request.post('/api/designs', { data: {}, headers: { origin: 'http://evil.test' } })],
    ['a body over the limit', () => request.post('/api/designs', { data: { big: 'x'.repeat(600_000) } })],
    ['a private link', () => request.get('/d/anything')],
    ['an admin page', () => request.get('/admin/designs/abc')],
    ['the not-found page', () => request.get('/no-such-page')],
  ];
  for (const [kind, send] of answers) {
    const res = await send();
    for (const [name, value] of Object.entries(wanted)) expect(res.headers()[name], `${kind}: ${name}`).toBe(value);
    expect(res.headers()['x-content-type-options'], `${kind}: nosniff`).toBe('nosniff');
  }
});

test('a browser that opens a private link or an admin page is given the app page, never the not-found page', async ({ page }) => {
  // A browser's request carries `Sec-Fetch-Mode: navigate`, which the asset layer answers itself unless the path runs
  // the Worker first. So `/admin` must be in `run_worker_first` on its own: `/admin/*` does not match it.
  for (const path of ['/d/anything', '/admin', '/admin/designs/abc']) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    expect(res?.headers()['x-robots-tag'], path).toBe('noindex');
    await expect(page.locator('#app'), path).toBeVisible();
  }
});
```

The spec talks to the real local server, so it is run by CI and by a builder who can run Playwright.
`tests/unit/server-skeleton.test.ts` runs the code of that spec against the Worker in Node, with the asset layer stood in for, and reads each function on its own. It is what a factory that must not run Playwright locally (issue #183) has as its proof, and it holds the files of this task to the blocks of the plan:

```ts
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import worker from '../../src/server/index';
import { db } from '../../src/server/db';
import { handle, route } from '../../src/server/router';
import {
  BODY_LIMIT,
  SECURITY_HEADERS,
  Refusal,
  appPage,
  clientIp,
  error,
  json,
  randomToken,
  readJson,
  sameOrigin,
  secured,
  sha256,
  timingSafeEqual,
  tokenHash,
} from '../../src/server/security';
import { block, blocks, edited, prose, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #183, Task 4.1. The server skeleton, read on its own and through the plan's own end-to-end spec.
 *
 * What is run: the code of `tests/e2e/api/server.spec.ts`, as the repository has it, against the Worker in Node. The
 * factory does not run Playwright locally (four agents share one machine), and CI runs that spec against the real dev
 * server. Here the asset layer of Cloudflare is stood in for, as its documentation describes it:
 *   - `/` is the page of `index.html`, and a request for `/index.html` is answered `307 to /` (`html_handling`);
 *   - a path that matches no file answers the not-found page with 404 (`not_found_handling: "404-page"`);
 *   - the rule for every path of `public/_headers` is put on each answer. Cloudflare never applies that file to what
 *     the Worker answers, so the Worker adds the headers itself.
 * What the real layer sends is proven by the end-to-end run in CI, not here. The one test of the spec that needs a
 * browser cannot run in Node, and is reported as not run.
 *
 * And the files Task 4.1 gives as blocks of the plan are read against the plan: the migration, the assets block, the
 * spec and this file. Each reading is proven to fail on the plan as it was.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const ORIGIN = 'http://builder.test';
const SPEC = 'tests/e2e/api/server.spec.ts';
const THIS = 'tests/unit/server-skeleton.test.ts';
const MIGRATION = 'migrations/0001_init.sql';
const WRANGLER = 'wrangler.jsonc';
const ENV_TYPES = 'src/server/env.d.ts';
const HEADERS = 'public/_headers';
const TASK_41 = /^### Task 4\.1: /;
const TASK_11 = /^### Task 1\.1: /;

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 90);
const withoutComments = (source: string): string => source.replace(/^\s*\/\/.*$/gm, '');

/** The headers of the rule for every path of a `_headers` file, as `[name, value]` in file order. */
function ruleForEveryPath(source: string): [string, string][] {
  const out: [string, string][] = [];
  let inRule = false;
  for (const line of source.split('\n')) {
    if (/^\s+\S/.test(line)) {
      if (inRule) out.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
    } else inRule = line.trim() === '/*';
  }
  return out;
}

/** Whether a pattern of `run_worker_first` matches a path, by the rule the dev server uses: `*` is any characters. */
function matches(pattern: string, path: string): boolean {
  return new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(path);
}

/** What is wrong with the files Task 4.1 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongInFiles(plan: Plan, files: Record<string, string> = {}): string[] {
  const read = (path: string): string => files[path] ?? file(path);
  const wrong: string[] = [];
  const task = section(plan, TASK_41);
  // What the task says, and never the code it gives: this file is one of its blocks.
  const said = prose(task);
  const given = blocks(task).find((one) => one.lang === 'jsonc');
  /** The `assets` of a whole JSON text, as wrangler.jsonc is once its comments are gone. */
  const assetsOf = (source: string): { run_worker_first?: string[] } => (JSON.parse(source) as { assets?: { run_worker_first?: string[] } }).assets ?? {};

  // The migration is Appendix I.
  if (read(MIGRATION) !== text(block(plan, /^## Appendix I: /, /^`migrations\/0001_init\.sql`/).body)) wrong.push(`${MIGRATION} is not the block of the plan that gives it, line for line.`);
  // The spec and this file are the blocks of Task 4.1.
  if (read(SPEC) !== text(block(plan, TASK_41, /Step 1: Write the failing test/).body)) wrong.push(`${SPEC} is not the block of the plan that gives it, line for line.`);
  const own = blocks(task).filter((one) => one.before.startsWith(`\`${THIS}\``));
  if (own.length !== 1) wrong.push(`Task 4.1 gives ${own.length} blocks whose line above names ${THIS}, and this reads one.`);
  else if (read(THIS) !== text(own[0]!.body)) wrong.push(`${THIS} is not the block of the plan that gives it, line for line.`);
  // `Env` is the block of Task 1.1, as Task 4.1 leaves it.
  if (read(ENV_TYPES) !== text(block(plan, TASK_11, /^`Env` is declared in `src\/server\/env\.d\.ts`:/).body)) wrong.push(`${ENV_TYPES} is not the block of the plan that gives it, line for line.`);
  // The assets of wrangler.jsonc are the block of Task 4.1: a fragment of the file, so it is read inside braces.
  if (!given) wrong.push('Task 4.1 gives no jsonc block for the assets of wrangler.jsonc.');
  else {
    const planned = assetsOf(`{${given.body.join('\n')}}`);
    if (JSON.stringify(assetsOf(withoutComments(read(WRANGLER)))) !== JSON.stringify(planned)) wrong.push(`The \`assets\` of ${WRANGLER} are not the block of Task 4.1.`);
    for (const path of ['/api/config', '/d/anything', '/admin', '/admin/designs/abc']) {
      if (!(planned.run_worker_first ?? []).some((one) => matches(one, path))) wrong.push(`run_worker_first lets the Worker see neither ${path}: the asset layer then answers a browser that opens it with the not-found page.`);
    }
  }
  // The not-found page says what Task 4.1 asks of it.
  for (const wanted of ['Page not found', 'Go to the home page']) {
    if (!read('public/404.html').includes(wanted)) wrong.push(`public/404.html does not say "${wanted}".`);
  }
  // Task 4.1 creates the first end-to-end tests, so Task 1.1 no longer says that none exists until Task 4.12.
  const config = blocks(section(plan, TASK_11)).find((one) => one.before === '`playwright.config.ts`:');
  if (config?.body.some((line) => /No end-to-end test exists until Task 4\.12/.test(line)) && said.some((line) => line.text.includes('tests/e2e/'))) {
    wrong.push(`The block of playwright.config.ts in Task 1.1 says that no end-to-end test exists until Task 4.12, and Task 4.1 creates ${SPEC}.`);
  }
  // `playwright.config.ts` never had passWithNoTests: the flag is on the script `test:e2e` of package.json.
  for (const { line: at, text } of said) {
    if (/passWithNoTests/.test(text)) wrong.push(`plan.md line ${at}: Task 4.1 names \`passWithNoTests\`, and \`playwright.config.ts\` has none. The flag is \`--pass-with-no-tests\` on the script \`test:e2e\` of package.json, which Task 4.12 removes: ${quoted(text)}`);
  }
  return wrong;
}

const OLD_FILES_LINE = '- Modify: `src/server/index.ts`, `wrangler.jsonc` (its `assets` block), `playwright.config.ts` (adds `baseURL` and removes `passWithNoTests`)';
const OLD_STEP = 'Add `baseURL` to `use` in `playwright.config.ts`, as `http://localhost:` followed by the `port` the config draws for its tree (Task 1.1), which is the port `webServer` starts the dev server on, and remove `passWithNoTests`.';
const OLD_COMMENT = [
  '    // No end-to-end test exists until Task 4.12. Until then `npm run test:e2e` (package.json)',
  '    // passes with none, because Playwright 1.65.1 has no passWithNoTests for one project.',
].join('\n');
const RUN_FIRST = /^ {2}"run_worker_first": \["\/api\/\*", "\/d\/\*", "\/admin", "\/admin\/\*"\]$/;
const RUN_FIRST_AS_FOUND = '"run_worker_first": ["/api/*", "/d/*", "/admin/*"]';

describe('the files of Task 4.1 are the plan\'s text', () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongInFiles(PLAN)).toEqual([]);
  });

  it('report a migration, a spec, a type file or an assets block that differs from the plan', () => {
    for (const [path, opening] of [[MIGRATION, 'CREATE TABLE admins ('], [SPEC, "import { expect, test"], [ENV_TYPES, 'export {};']] as const) {
      const asFound = file(path).replace(opening, `${opening} `);
      expect(asFound, path).not.toBe(file(path));
      expect(wrongInFiles(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
    const other = file(WRANGLER).replace('"not_found_handling": "404-page"', '"not_found_handling": "single-page-application"');
    expect(other).not.toBe(file(WRANGLER));
    expect(wrongInFiles(PLAN, { [WRANGLER]: other })).toEqual(['The `assets` of wrangler.jsonc are not the block of Task 4.1.']);
  });

  it('report the plan as it was: no `/admin` for the Worker, a stale comment, and a flag the config never had', () => {
    const asFound = edited(PLAN, [
      { from: RUN_FIRST, to: RUN_FIRST_AS_FOUND },
      { from: /^ {4}\/\/ From Task 4\.1 on, tests\/e2e\/api/, until: '// --pass-with-no-tests, which Task 4.12 removes once the whole journey is a test.', to: OLD_COMMENT },
      { from: /^- Modify: `src\/server\/index\.ts`, `wrangler\.jsonc`/, to: OLD_FILES_LINE },
      { from: /^Add `baseURL` to `use` in `playwright\.config\.ts`/, to: OLD_STEP },
    ]);
    // The faults are in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    const task = section(asFound, TASK_41);
    const filesLine = task.lines.indexOf(OLD_FILES_LINE);
    const stepLine = task.lines.indexOf(OLD_STEP);
    expect(filesLine).toBeGreaterThan(-1);
    expect(stepLine).toBeGreaterThan(filesLine);
    // The wrangler.jsonc of the file answers with the block as it was, so that only the plan's own fault is read.
    expect(wrongInFiles(asFound, { [WRANGLER]: file(WRANGLER).replace('"/d/*", "/admin", "/admin/*"', '"/d/*", "/admin/*"') })).toEqual([
      'run_worker_first lets the Worker see neither /admin: the asset layer then answers a browser that opens it with the not-found page.',
      'The block of playwright.config.ts in Task 1.1 says that no end-to-end test exists until Task 4.12, and Task 4.1 creates tests/e2e/api/server.spec.ts.',
      expect.stringContaining(`plan.md line ${task.at + filesLine + 1}: Task 4.1 names \`passWithNoTests\``),
      expect.stringContaining(`plan.md line ${task.at + stepLine + 1}: Task 4.1 names \`passWithNoTests\``),
    ]);
  });
});

// ---------- The asset layer, stood in for ----------

/** The headers the rules of `_headers` put on `path`: every rule whose pattern matches, in file order. */
function headersFor(path: string): Headers {
  const out = new Headers();
  let pattern: string | null = null;
  for (const line of file(HEADERS).split('\n')) {
    if (/^\s+\S/.test(line)) {
      if (pattern && matches(pattern, path)) out.append(line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim());
    } else pattern = line.trim() === '' ? pattern : line.trim();
  }
  return out;
}

/** Stands in for Cloudflare's asset layer, as this file's head describes. `asked` is every path it was asked for. */
function assetLayer(): { asked: string[]; fetch: (given: Request | string) => Promise<Response> } {
  const asked: string[] = [];
  return {
    asked,
    fetch: async (given) => {
      const { pathname } = new URL(given instanceof Request ? given.url : given, ORIGIN);
      asked.push(pathname);
      if (pathname === '/index.html') return new Response(null, { status: 307, headers: { location: '/' } });
      const found = [pathname === '/' ? join(ROOT, 'index.html') : join(ROOT, 'public', pathname), join(ROOT, 'public', '404.html')].find((one) => existsSync(one) && statSync(one).isFile())!;
      const notFound = found.endsWith('404.html') && pathname !== '/404.html';
      return new Response(readFileSync(found), { status: notFound ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8', ...Object.fromEntries(headersFor(pathname)) } });
    },
  };
}

/** The settings of `.dev.vars.example` that the spec reads: Cloudflare's published test site key. */
const SETTINGS = { TURNSTILE_SITE_KEY: '1x00000000000000000000AA', ENV: 'development' };
const environment = (over: Record<string, unknown> = {}): Env => ({ ASSETS: assetLayer(), ...SETTINGS, ...over }) as unknown as Env;
const ctx = { waitUntil() {}, passThroughOnException() {} };
/** A request as the Worker's `fetch` takes it. */
type ToWorker = Parameters<NonNullable<typeof worker.fetch>>[0];
const toWorker = (request: Request): ToWorker => request as ToWorker;
const at = (path: string, headers: Record<string, string> = {}, method = 'GET'): ToWorker => toWorker(new Request(`${ORIGIN}${path}`, { method, headers }));

type Answer = { status: () => number; json: () => Promise<unknown>; text: () => Promise<string>; headers: () => Record<string, string> };

/** The `request` of Playwright, as the spec uses it: each call is one request to the Worker, and nothing leaves the process. */
function api(env: unknown): Record<string, unknown> {
  const send = (method: string) => async (path: string, options?: { data?: unknown; headers?: Record<string, string> }): Promise<Answer> => {
    const headers = new Headers(options?.headers);
    let body: BodyInit | undefined;
    if (options?.data !== undefined) {
      body = typeof options.data === 'string' ? options.data : JSON.stringify(options.data);
      headers.set('content-type', 'application/json');
      // A request on the wire says how long its body is. A Request built in code does not, so it is said here.
      headers.set('content-length', String(new TextEncoder().encode(body as string).byteLength));
    }
    const res = await worker.fetch!(toWorker(new Request(`${ORIGIN}${path}`, { method, headers, body })), env as Env, ctx as never);
    return { status: () => res.status, json: async () => res.json(), text: async () => res.text(), headers: () => Object.fromEntries(res.headers) };
  };
  return { get: send('GET'), head: send('HEAD'), post: send('POST'), put: send('PUT'), patch: send('PATCH'), delete: send('DELETE') };
}

type SpecTest = { title: string; fixtures: string[]; run: (fixtures: Record<string, unknown>) => Promise<void> };

/** The tests of a spec file, as a builder would read them. `@playwright/test` is answered from here: `expect` is this runner's, and each `test` is written down. */
function loadSpec(source: string): SpecTest[] {
  const out: SpecTest[] = [];
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', javascript)((name: string) => {
    if (name === 'node:fs') return { readFileSync };
    if (name === 'node:path') return { join };
    if (name !== '@playwright/test') throw new Error(`The spec asks for "${name}", which this does not stand in for.`);
    return {
      expect,
      test: (title: string, body: (fixtures: Record<string, unknown>) => Promise<void>) =>
        out.push({ title, fixtures: /\(\s*\{([^}]*)\}/.exec(body.toString())?.[1]?.split(',').map((one) => one.trim()).filter(Boolean) ?? [], run: body }),
    };
  }, {});
  return out;
}

const spec = loadSpec(file(SPEC));
const inNode = (one: SpecTest): boolean => one.fixtures.every((name) => name === 'request');

describe('the end-to-end spec of Task 4.1, run against the Worker in Node', () => {
  it('holds the eight tests this expects, one of which needs a browser', () => {
    expect(spec.map((one) => one.title)).toEqual([
      'the server answers the public settings',
      'an unknown API path answers 404 as JSON, and a wrong method 405',
      'a state-changing request from another site is refused',
      'a body over the limit is refused',
      'the app page is served for private links and admin pages, and is never indexed or cached',
      'an address that matches nothing answers 404 with the not-found page',
      'every answer the server gives carries the five security headers of `_headers`',
      'a browser that opens a private link or an admin page is given the app page, never the not-found page',
    ]);
    expect(spec.filter((one) => !inNode(one)).map((one) => one.fixtures)).toEqual([['page']]);
  });

  for (const one of spec) {
    it.skipIf(!inNode(one))(one.title, async () => {
      await one.run({ request: api(environment()) });
    });
    it.runIf(!inNode(one))(`NOT RUN here: ${one.title}`, () => {
      console.log(`Not run in Node: this test needs ${one.fixtures.filter((name) => name !== 'request').join(', ')}, so a browser and the real dev server. CI runs it there.`);
    });
  }
});

// ---------- Each function, on its own ----------

describe('sameOrigin', () => {
  it('refuses what the sentence of Task 4.1 says it refuses, and allows the rest', () => {
    const own = ORIGIN;
    const cases: [string, Request, boolean][] = [
      ['neither header', at('/api/designs'), true],
      ['Sec-Fetch-Site: same-origin', at('/api/designs', { 'sec-fetch-site': 'same-origin' }), true],
      ['Sec-Fetch-Site: none', at('/api/designs', { 'sec-fetch-site': 'none' }), true],
      ['Sec-Fetch-Site: same-site', at('/api/designs', { 'sec-fetch-site': 'same-site' }), false],
      ['Sec-Fetch-Site: cross-site', at('/api/designs', { 'sec-fetch-site': 'cross-site' }), false],
      ['the same Origin', at('/api/designs', { origin: own }), true],
      ['another host', at('/api/designs', { origin: 'http://evil.test' }), false],
      ['another port', at('/api/designs', { origin: 'http://builder.test:8787' }), false],
      ['another scheme', at('/api/designs', { origin: 'https://builder.test' }), false],
      ['Origin: null', at('/api/designs', { origin: 'null' }), false],
      ['Origin: empty', at('/api/designs', { origin: '' }), false],
      ['an Origin that is no web address', at('/api/designs', { origin: 'javascript:alert(1)' }), false],
      ['Sec-Fetch-Site: same-origin and another host', at('/api/designs', { 'sec-fetch-site': 'same-origin', origin: 'http://evil.test' }), false],
      ['Sec-Fetch-Site: cross-site and the same Origin', at('/api/designs', { 'sec-fetch-site': 'cross-site', origin: own }), false],
    ];
    for (const [name, request, allowed] of cases) expect(sameOrigin(request), name).toBe(allowed);
  });
});

describe('readJson', () => {
  const post = (body: BodyInit | null, headers: Record<string, string> = {}): Request => new Request(ORIGIN, { method: 'POST', body, headers });

  it('reads a body at the limit, and refuses one byte over it, without trusting Content-Length', async () => {
    // {"text":""} is 11 characters around the text.
    const exact = `{"text":"${'x'.repeat(BODY_LIMIT - 11)}"}`;
    expect(exact.length).toBe(BODY_LIMIT);
    expect(await readJson(post(exact, { 'content-length': '1' }), BODY_LIMIT)).toEqual({ text: 'x'.repeat(BODY_LIMIT - 11) });
    await expect(readJson(post(`${exact} `, { 'content-length': '1' }), BODY_LIMIT)).rejects.toMatchObject({ status: 413, code: 'too-large' });
  });

  it('counts the bytes as it reads, and stops a body that will not fit', async () => {
    let pulled = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        pulled++;
        controller.enqueue(new Uint8Array(64 * 1024).fill(32));
      },
      cancel: () => {
        cancelled = true;
      },
    });
    await expect(readJson(new Request(ORIGIN, { method: 'POST', body: endless, duplex: 'half' } as RequestInit), 64 * 1024)).rejects.toMatchObject({ status: 413, code: 'too-large' });
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThan(10);
  });

  it('refuses a body that is not JSON, or is missing, and gives back what JSON allows', async () => {
    for (const body of ['{ "design":', 'hello', '']) await expect(readJson(post(body), 1024), body).rejects.toMatchObject({ status: 400, code: 'invalid-json' });
    await expect(readJson(post(null), 1024)).rejects.toMatchObject({ status: 400, code: 'invalid-json' });
    for (const body of ['[]', 'null', '"text"', '5']) expect(await readJson(post(body), 1024), body).toEqual(JSON.parse(body));
  });
});

describe('json and error', () => {
  it('answer JSON with the security headers, never cached and never indexed', async () => {
    const res = json({ ok: true }, 201, { 'x-extra': 'yes' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('x-extra')).toBe('yes');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
  });

  it('answer an error as { ok: false, error, ...extra }, with the same headers', async () => {
    const res = error(400, 'invalid-design', { errors: [{ code: 'MISSING_HEADER' }] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('the hash, the comparison and the token', () => {
  it('is the SHA-256 of FIPS 180-4 and of Node, as 64 lower-case hex characters', () => {
    for (const [typed, digest] of [
      ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
      ['a'.repeat(1_000_000), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0'],
    ] as const) {
      expect(sha256(typed), typed.slice(0, 20)).toBe(digest);
    }
    // Every length to 160, of characters that UTF-8 writes as one byte and as two, so each block boundary is crossed.
    for (let size = 0; size <= 160; size++) {
      const typed = randomBytes(size).toString('latin1');
      expect(sha256(typed), `length ${size}`).toBe(createHash('sha256').update(typed, 'utf8').digest('hex'));
    }
    const typed = 'Café & Sons — “quotes” 😀';
    expect(sha256(typed)).toBe(createHash('sha256').update(typed, 'utf8').digest('hex'));
  });

  it('hashes a token, so that the database never holds the private link itself', () => {
    expect(tokenHash('a-link')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('a-link')).not.toContain('a-link');
    expect(tokenHash('a-link')).toBe(createHash('sha256').update('a-link').digest('hex'));
    expect(tokenHash('a-link')).not.toBe(tokenHash('a-link '));
  });

  it('compares two values without leaving early at the first difference', () => {
    const stored = tokenHash('the right one');
    expect(timingSafeEqual(stored, tokenHash('the right one'))).toBe(true);
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    for (const other of ['', 'x', `${stored.slice(0, 63)}0`, stored.toUpperCase(), `${stored} `]) expect(timingSafeEqual(stored, other), other).toBe(false);
  });

  it('draws a private link that cannot be guessed', () => {
    const drawn = new Set(Array.from({ length: 500 }, randomToken));
    expect(drawn.size).toBe(500);
    for (const token of drawn) expect(token).toMatch(/^[\w-]{43}$/);
  });

  it('reads the address Cloudflare sends, or says that it does not know it', () => {
    expect(clientIp(at('/api/config', { 'cf-connecting-ip': '203.0.113.7' }))).toBe('203.0.113.7');
    expect(clientIp(at('/api/config'))).toBe('unknown');
  });
});

describe('the security headers', () => {
  it('are the five of the rule for every path in public/_headers, in its order', () => {
    expect(Object.entries(SECURITY_HEADERS)).toEqual(ruleForEveryPath(file(HEADERS)));
    expect(Object.keys(SECURITY_HEADERS)).toEqual(['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Content-Security-Policy']);
  });

  it('would be reported, if the two drifted apart', () => {
    const changed = file(HEADERS).replace('X-Frame-Options: DENY', 'X-Frame-Options: SAMEORIGIN');
    expect(changed).not.toBe(file(HEADERS));
    expect(Object.entries(SECURITY_HEADERS)).not.toEqual(ruleForEveryPath(changed));
    const dropped = file(HEADERS).replace(/^ {2}Referrer-Policy:.*\n/m, '');
    expect(dropped).not.toBe(file(HEADERS));
    expect(Object.entries(SECURITY_HEADERS)).not.toEqual(ruleForEveryPath(dropped));
  });

  it('are put on any answer that lacks them, with noindex, and no-store unless the answer says how to cache', () => {
    const bare = secured(new Response('bytes', { headers: { 'content-type': 'image/webp' } }));
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(bare.headers.get(name.toLowerCase()), name).toBe(value);
    expect(bare.headers.get('x-robots-tag')).toBe('noindex');
    expect(bare.headers.get('cache-control')).toBe('no-store');
    expect(bare.headers.get('content-type')).toBe('image/webp');
    const photo = secured(new Response('bytes', { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' } }));
    expect(photo.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    const made = json({ ok: true });
    expect(secured(made)).toBe(made);
    // Every header an answer set more than once is kept, each on its own: a sign-in sets a cookie this way.
    const cookies = new Headers({ 'content-type': 'application/json' });
    cookies.append('Set-Cookie', 'one=1; Path=/');
    cookies.append('Set-Cookie', 'two=2; Path=/');
    expect(secured(new Response('{}', { headers: cookies })).headers.getSetCookie()).toEqual(['one=1; Path=/', 'two=2; Path=/']);
  });

  it('are on the app page, which asks the asset layer for `/` and never for `/index.html`, which it redirects', async () => {
    const layer = assetLayer();
    const res = await appPage(at('/admin/designs/abc'), { ASSETS: layer } as unknown as Env);
    expect(layer.asked).toEqual(['/']);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<div id="app"></div>');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('cache-control')).toBe('no-store');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
  });
});

describe('the router', () => {
  const env = environment();

  it('matches :name segments and gives them to the handler', async () => {
    const seen: Record<string, string>[] = [];
    route('GET', '/api/things/:id/parts/:part', (_request, _env, _ctx, params) => {
      seen.push(params);
      return json({ ok: true });
    });
    expect((await handle(at('/api/things/a-1/parts/two?x=1#f'), env, ctx as never)).status).toBe(200);
    expect((await handle(at('/api/things/a%2Fb/parts/two'), env, ctx as never)).status).toBe(200);
    expect(seen).toEqual([{ id: 'a-1', part: 'two' }, { id: 'a/b', part: 'two' }]);
    for (const path of ['/api/things/a/parts', '/api/things/a/parts/two/three', '/api/things/a/parts/two/', '/API/config', '/api/things/%zz/parts/two']) {
      const res = await handle(at(path), env, ctx as never);
      expect(res.status, path).toBe(404);
      expect(await res.json(), path).toEqual({ ok: false, error: 'not-found' });
      expect(res.headers.get('cache-control'), path).toBe('no-store');
    }
  });

  it('answers 405 with Allow for a path that exists with another method, and nothing for another origin', async () => {
    const res = await handle(at('/api/designs'), env, ctx as never);
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
    expect(await res.json()).toEqual({ ok: false, error: 'method-not-allowed', allowed: ['POST'] });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect((await handle(at('/api/designs', {}, 'OPTIONS'), env, ctx as never)).status).toBe(405);
  });

  it('answers HEAD as its GET, without a body', async () => {
    const res = await handle(at('/api/config', {}, 'HEAD'), env, ctx as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.text()).toBe('');
  });

  it('checks the size of the body, then the site, before any handler runs', async () => {
    let ran = 0;
    route('POST', '/api/probe', () => {
      ran++;
      return json({ ok: true });
    }, { maxBytes: 16 });
    const tooLarge = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: 'x'.repeat(17), headers: { 'content-length': '17' } }), env, ctx as never);
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ ok: false, error: 'too-large' });
    const both = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: 'x'.repeat(17), headers: { 'content-length': '17', origin: 'http://evil.test' } }), env, ctx as never);
    expect(both.status, 'the body is refused before the site').toBe(413);
    const otherSite = await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: '{}', headers: { 'content-length': '2', 'sec-fetch-site': 'same-site' } }), env, ctx as never);
    expect(otherSite.status).toBe(403);
    expect(await otherSite.json()).toEqual({ ok: false, error: 'cross-origin' });
    expect(ran).toBe(0);
    // No Content-Length at all: the body is read as the handler reads it, and `readJson` counts it.
    expect((await handle(new Request(`${ORIGIN}/api/probe`, { method: 'POST', body: 'x'.repeat(16) }), env, ctx as never)).status).toBe(200);
    expect(ran).toBe(1);
    route('DELETE', '/api/probe', () => json({ ok: true }));
    expect((await handle(new Request(`${ORIGIN}/api/probe`, { method: 'DELETE', body: 'x', headers: { 'content-length': '1' } }), env, ctx as never)).status).toBe(413);
    expect((await handle(at('/api/probe', {}, 'DELETE'), env, ctx as never)).status).toBe(200);
  });

  it('turns a refusal a handler throws into its answer, and any other error into a 500 that tells nothing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      route('POST', '/api/refuses', async (request) => {
        await readJson(request, 8);
        throw new Refusal(409, 'not-current');
      }, { maxBytes: 8 });
      route('GET', '/api/throws', () => {
        throw new Error('a secret detail');
      });
      expect(await (await handle(new Request(`${ORIGIN}/api/refuses`, { method: 'POST', body: '123456789' }), env, ctx as never)).json()).toEqual({ ok: false, error: 'too-large' });
      expect(await (await handle(new Request(`${ORIGIN}/api/refuses`, { method: 'POST', body: '{}' }), env, ctx as never)).json()).toEqual({ ok: false, error: 'not-current' });
      const broken = await handle(at('/api/throws'), env, ctx as never);
      expect(broken.status).toBe(500);
      expect(await broken.json()).toEqual({ ok: false, error: 'server-error' });
      // The log has the reason. The answer never does.
      expect(log.mock.calls).toHaveLength(1);
      expect(String(log.mock.calls[0]![0])).toContain('GET /api/throws');
      expect((log.mock.calls[0]![1] as Error).message).toBe('a secret detail');
    } finally {
      log.mockRestore();
    }
  });
});

describe('the Worker', () => {
  it('sends /api/* to the router, /d/* and /admin/* to the app page, and everything else to the files', async () => {
    const layer = assetLayer();
    const env = environment({ ASSETS: layer });
    const appPages = ['/d/anything', '/d/tok_en', '/admin', '/admin/designs/abc'];
    for (const path of appPages) {
      const res = await worker.fetch!(at(path), env, ctx as never);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
    }
    expect(layer.asked).toEqual(appPages.map(() => '/'));
    layer.asked.length = 0;
    const found = await worker.fetch!(at('/fonts/inter/LICENSE'), env, ctx as never);
    expect(found.status).toBe(200);
    expect(layer.asked).toEqual(['/fonts/inter/LICENSE']);
    expect(found.headers.get('cache-control')).toContain('immutable');
    expect((await worker.fetch!(at('/api/nope'), env, ctx as never)).status).toBe(404);
    expect(layer.asked).toEqual(['/fonts/inter/LICENSE']);
  });

  it('puts the security headers on a file the asset layer answers without them', async () => {
    const bare = { fetch: async () => new Response('not here', { status: 404 }) };
    const res = await worker.fetch!(at('/no-such-page'), { ASSETS: bare } as unknown as Env, ctx as never);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('not here');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name.toLowerCase()), name).toBe(value);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('answers 500, as JSON and with the headers, when the asset layer itself is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await worker.fetch!(at('/d/anything'), {} as Env, ctx as never);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    } finally {
      log.mockRestore();
    }
  });
});

describe('the database wrapper', () => {
  it('binds the parameters in order, and gives one row or null, and a list', async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    const prepare = (sql: string) => {
      const call = { sql, params: [] as unknown[] };
      calls.push(call);
      const statement = {
        bind: (...params: unknown[]) => {
          call.params = params;
          return statement;
        },
        first: async () => ({ id: 'a' }),
        all: async () => ({ results: [{ id: 'a' }, { id: 'b' }] }),
      };
      return statement;
    };
    expect(await db({ DB: { prepare } } as unknown as Env).one('SELECT * FROM designs WHERE id = ?', 'a')).toEqual({ id: 'a' });
    expect(await db({ DB: { prepare } } as unknown as Env).all('SELECT * FROM designs WHERE status = ?', 'draft', 5)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(calls).toEqual([
      { sql: 'SELECT * FROM designs WHERE id = ?', params: ['a'] },
      { sql: 'SELECT * FROM designs WHERE status = ?', params: ['draft', 5] },
    ]);
    const empty = { prepare: () => ({ bind: () => ({ first: async () => null, all: async () => ({ results: [] }) }) }) };
    expect(await db({ DB: empty } as unknown as Env).one('SELECT 1')).toBeNull();
    expect(await db({ DB: empty } as unknown as Env).all('SELECT 1')).toEqual([]);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npm run test:e2e -- tests/e2e/api/server.spec.ts` and `npx vitest run tests/unit/server-skeleton.test.ts`
Expected: FAIL. `/api/config` lacks the settings, every other path answers the app page or 404, and the unit test cannot find `src/server/db`.

- [ ] **Step 3: Write the skeleton, then run again**

Add `baseURL` to `use` in `playwright.config.ts`, as `http://localhost:` followed by the `port` the config draws for its tree (Task 1.1), which is the port `webServer` starts the dev server on. The flag for a project with no test is not in that file: it is `--pass-with-no-tests` on the script `test:e2e` of `package.json`, which Task 4.12 removes.

Run: `npm run test:e2e -- tests/e2e/api/server.spec.ts` and `npx vitest run tests/unit/server-skeleton.test.ts`
Expected: PASS, 8 tests on each project; the unit test passes, and reports the one spec test that needs a browser as not run.

- [ ] **Step 4: Commit**

```bash
git add src/server migrations tests/e2e/api playwright.config.ts
git commit -m "Task 4.1: server skeleton and first migration"
```

### Task 4.2: Rate limits, the bot check, email and the nightly cleanup

**Files:**
- Create: `src/server/ratelimit.ts`, `src/server/turnstile.ts`, `src/server/mailer.ts`, `src/server/cleanup.ts`
- Modify: `src/server/index.ts` (the `scheduled` handler), `.dev.vars.example`, `src/server/env.d.ts` (gains `MAIL_FROM?: string`, the sender `sendMail` reads)
- Test: `tests/unit/ratelimit.test.ts`, `tests/unit/turnstile.test.ts`, `tests/unit/mailer.test.ts`, `tests/unit/cleanup.test.ts`, `tests/unit/plan-task-4-2.test.ts`

**Needs:** Task 4.1. **Protected:** a real email (`vision.md`, "Protected areas"). The code and its tests are merged by the factory: the tests send nothing, because `fetch` is replaced by a stub.
**Produces:** `checkRate(env, binding: 'SUBMIT_LIMITER' | 'LOGIN_LIMITER', key): Promise<boolean>`; `rateKey(request, env, name: string)`; `verifyTurnstile(env, token, ip)`; `sendMail(env, message)`; `runCleanup(db, storage, now)`; the email builders `leadEmail`, `clientReceiptEmail`, `linkEmail`.

- **Rate limits.** `checkRate` calls the binding. If the binding is missing, because the owner's plan does not have it, it counts in a small database table and says so once in the log. The database holds no address and no tracking data (`vision.md`), so a row of that table is never named by the key, which holds the address: it is named by a signature of the key under `SESSION_SECRET`. Without that secret nothing can be counted, and the request is refused. `rateKey` is `<name>:<ip>`. While `ENV` is exactly `development`, a request header `x-test-rate-key` replaces the ip, which is how the tests exercise the real limiter without slowing each other down. The header is ignored everywhere else.
- **The bot check.** `verifyTurnstile` returns `{ ok: true }` or `{ ok: false, reason }`. With no secret it answers `not-configured`. In development only, and only with Cloudflare's published test secret, the published dummy token is accepted without a call. Everywhere else the token is sent to `https://challenges.cloudflare.com/turnstile/v0/siteverify`, and the hostname is compared when `TURNSTILE_EXPECTED_HOST` is set.
- **Email.** `sendMail` calls Resend's API with the key in the header, returns `true` or `false`, and never throws. The sender is `MAIL_FROM`. Until the owner has a verified domain, Resend only delivers to the owner's own address, so a failed send to a client is logged and nothing more. Email is a courtesy. The stored design is the record.
- **Cleanup.** Every night at 03:17 UTC the `scheduled` handler calls `runCleanup`. It deletes drafts not updated for 30 days, their photo files, and expired one-time links. The photo files go first: when the store cannot remove them, the rows stay and the draft is tried again the next night.

**Nothing leaves a test.** The tests send nothing, because `fetch` is replaced by a stub. In each test file that can reach `fetch`, the real one is put away for the whole file behind a guard that refuses, and a test puts its stub in its place. A test that forgets the stub fails, and reaches no network.

- [ ] **Step 1: Write the failing tests**

`tests/unit/ratelimit.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { checkRate, rateKey } from '../../src/server/ratelimit';

function limiter(limit: number) {
  let count = 0;
  return {
    binding: { limit: async () => ({ success: ++count <= limit }) },
    calls: () => count,
  };
}

describe('checkRate', () => {
  it('lets the first five through and refuses the sixth', async () => {
    const { binding, calls } = limiter(5);
    const env = { SUBMIT_LIMITER: binding } as never;
    const results: boolean[] = [];
    for (let i = 0; i < 6; i++) results.push(await checkRate(env, 'SUBMIT_LIMITER', 'submit:1.2.3.4'));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(calls()).toBe(6);
  });

  it('refuses when the limiter itself fails, and never lets a request through unchecked', async () => {
    const env = { SUBMIT_LIMITER: { limit: async () => { throw new Error('down'); } }, DB: undefined } as never;
    expect(await checkRate(env, 'SUBMIT_LIMITER', 'x')).toBe(false);
  });

  it('counts in the database when the binding is missing, and says so once', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const env = () => ({ LOGIN_LIMITER: undefined, DB: store.d1, SESSION_SECRET: 'a-local-secret' }) as never;
      const results: boolean[] = [];
      for (let i = 0; i < 6; i++) results.push(await checkRate(env(), 'LOGIN_LIMITER', 'login:203.0.113.7'));
      expect(results).toEqual([true, true, true, true, true, false]);
      expect(log.mock.calls).toHaveLength(1);
      // The database holds no address: a row is named by a signature that needs the secret, never by the key itself.
      const names = [...store.rateCounts.keys()];
      expect(names).toHaveLength(1);
      expect(names[0]).toMatch(/^[0-9a-f]{64}$/);
      expect(names.join(' ')).not.toContain('203.0.113.7');
      expect(store.rateCounts.get(names[0]!)?.hits).toBe(6);
    } finally {
      log.mockRestore();
    }
  });

  it('refuses when the binding is missing and there is no secret to count under, or no database', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await checkRate({ LOGIN_LIMITER: undefined, DB: store.d1 } as never, 'LOGIN_LIMITER', 'login:203.0.113.7')).toBe(false);
      expect(await checkRate({ LOGIN_LIMITER: undefined } as never, 'LOGIN_LIMITER', 'login:203.0.113.7')).toBe(false);
      expect(await checkRate({ LOGIN_LIMITER: undefined, DB: { exec: async () => { throw new Error('no table'); } }, SESSION_SECRET: 'a-local-secret' } as never, 'LOGIN_LIMITER', 'x')).toBe(false);
      expect(store.rateCounts.size).toBe(0);
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });
});

describe('rateKey', () => {
  const request = (headers: Record<string, string> = {}) => new Request('http://builder.test/api/designs', { headers });
  const ADDRESS = { 'cf-connecting-ip': '203.0.113.7' };

  it('is the name and the address', () => {
    expect(rateKey(request(ADDRESS), { ENV: 'production' }, 'submit')).toBe('submit:203.0.113.7');
    expect(rateKey(request(), { ENV: 'production' }, 'login')).toBe('login:unknown');
  });

  it('lets a test name its own key only while ENV is exactly development', () => {
    const test = { ...ADDRESS, 'x-test-rate-key': 'test-key-1' };
    expect(rateKey(request(test), { ENV: 'development' }, 'submit')).toBe('submit:test-key-1');
    // Everywhere else the header is ignored: a visitor could not else pick a fresh limit with every request.
    for (const ENV of ['production', 'Development', 'development ', ' dev', '']) expect(rateKey(request(test), { ENV }, 'submit'), JSON.stringify(ENV)).toBe('submit:203.0.113.7');
    expect(rateKey(request(test), {} as never, 'submit')).toBe('submit:203.0.113.7');
    // An empty header is no key.
    expect(rateKey(request({ ...ADDRESS, 'x-test-rate-key': '' }), { ENV: 'development' }, 'submit')).toBe('submit:203.0.113.7');
  });
});

/** A stand-in for the local database that knows the three statements of the fallback counter. */
function localDatabase() {
  const rateCounts = new Map<string, { minute: number; hits: number }>();
  const d1 = {
    exec: async (sql: string) => {
      if (!sql.startsWith('CREATE TABLE IF NOT EXISTS rate_counts')) throw new Error(`The stand-in does not know this statement: ${sql}`);
    },
    prepare: (sql: string) => {
      // A statement that holds its own parameters, as D1's does.
      const statement = (params: unknown[]) => ({
        bind: (...more: unknown[]) => statement(more),
        first: async () => {
          if (!sql.startsWith('INSERT INTO rate_counts')) throw new Error(`The stand-in does not know this statement: ${sql}`);
          const [key, minute] = params as [string, number];
          const row = rateCounts.get(key) ?? { minute, hits: 0 };
          row.hits++;
          rateCounts.set(key, row);
          return { hits: row.hits };
        },
        run: async () => {
          if (!sql.startsWith('DELETE FROM rate_counts')) throw new Error(`The stand-in does not know this statement: ${sql}`);
          const before = rateCounts.size;
          for (const [key, row] of rateCounts) if (row.minute < Number(params[0])) rateCounts.delete(key);
          return { meta: { changes: before - rateCounts.size } };
        },
      });
      return statement([]);
    },
  };
  return { d1, rateCounts };
}
```

`tests/unit/turnstile.test.ts`:

```ts
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../../src/server/turnstile';

const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
const TEST_SECRET = '1x0000000000000000000000000000000AA';
const env = (over: Record<string, string | undefined>) => over as never;
// A stub says what it is given, so that a test can read the request it was called with.
const reply = (body: unknown) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status: 200 }));

// Nothing may leave this file. `fetch` is a guard that refuses, for the whole file, unless a test stubs it. The
// `afterEach` below then puts the guard back, and never the real `fetch`.
const leaving = globalThis.fetch;
const refused = { count: 0 };
const guard = async (): Promise<Response> => {
  refused.count++;
  throw new Error('fetch was called by a test that did not stub it. Nothing may leave a test run.');
};

beforeAll(() => {
  globalThis.fetch = guard;
});
afterAll(() => {
  globalThis.fetch = leaving;
});

afterEach(() => vi.unstubAllGlobals());

describe('verifyTurnstile', () => {
  it('fails closed when no secret is configured', async () => {
    expect(await verifyTurnstile(env({ ENV: 'production' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'not-configured' });
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: TEST_SECRET }), '', '1.2.3.4')).toEqual({ ok: false, reason: 'missing' });
  });

  it('accepts the dummy token in development only', async () => {
    vi.stubGlobal('fetch', reply({ success: false }));
    expect(await verifyTurnstile(env({ ENV: 'development', TURNSTILE_SECRET_KEY: TEST_SECRET }), DUMMY, '1.2.3.4')).toEqual({ ok: true });
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: TEST_SECRET }), DUMMY, '1.2.3.4')).toEqual({ ok: false, reason: 'rejected' });
    expect(await verifyTurnstile(env({ ENV: 'development', TURNSTILE_SECRET_KEY: 'a-real-secret' }), DUMMY, '1.2.3.4')).toEqual({ ok: false, reason: 'rejected' });
  });

  it('refuses a wrong hostname when one is expected', async () => {
    vi.stubGlobal('fetch', reply({ success: true, hostname: 'evil.test' }));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k', TURNSTILE_EXPECTED_HOST: 'builder.example' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'wrong-host' });
  });

  it('treats a network failure as a rejection', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => { throw new Error('offline'); }));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('sends the secret and the token, never logs them', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchMock = reply({ success: true });
    vi.stubGlobal('fetch', fetchMock);
    await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4');
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as { secret: string; response: string };
    expect(body).toMatchObject({ secret: 'k', response: 'tok' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('k');
    log.mockRestore();
  });

  it('reaches no network when a test forgets to stub fetch', async () => {
    const before = refused.count;
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
    expect(refused.count).toBe(before + 1);
  });

  it('accepts a token for the expected host, and sends the address with it', async () => {
    const fetchMock = reply({ success: true, hostname: 'builder.example' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k', TURNSTILE_EXPECTED_HOST: 'builder.example' }), 'tok', '203.0.113.7')).toEqual({ ok: true });
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toMatchObject({ secret: 'k', response: 'tok', remoteip: '203.0.113.7' });
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  });

  it('treats a reply that is not JSON as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('<html>down</html>', { status: 200 })));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('refuses a token that is too long without asking, and logs nothing on any path', async () => {
    const fetchMock = reply({ success: true });
    vi.stubGlobal('fetch', fetchMock);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      // Cloudflare says a token is at most 2048 characters.
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'x'.repeat(2049), '1.2.3.4')).toEqual({ ok: false, reason: 'rejected' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: true });
      expect(await verifyTurnstile(env({ ENV: 'production' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'not-configured' });
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), '', '1.2.3.4')).toEqual({ ok: false, reason: 'missing' });
      expect([log.mock.calls.length, error.mock.calls.length, warn.mock.calls.length]).toEqual([0, 0, 0]);
    } finally {
      log.mockRestore();
      error.mockRestore();
      warn.mockRestore();
    }
  });
});
```

`tests/unit/mailer.test.ts`:

```ts
import { afterEach, afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clientReceiptEmail, leadEmail, linkEmail, sendMail } from '../../src/server/mailer';

const env = () => ({ RESEND_API_KEY: 'sk_test', MAIL_FROM: 'onboarding@resend.dev' }) as never;

// Nothing may leave this file. `fetch` is a guard that refuses, for the whole file, unless a test stubs it. The
// `afterEach` below then puts the guard back, and never the real `fetch`.
const leaving = globalThis.fetch;
const refused = { count: 0 };
const guard = async (): Promise<Response> => {
  refused.count++;
  throw new Error('fetch was called by a test that did not stub it. Nothing may leave a test run.');
};

beforeAll(() => {
  globalThis.fetch = guard;
});
afterAll(() => {
  globalThis.fetch = leaving;
});

afterEach(() => vi.unstubAllGlobals());

describe('sendMail', () => {
  it('sends through Resend with the key in the header and the sender from settings', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"id":"ok"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendMail(env(), { to: 'jo@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://api.resend.com/emails');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer sk_test');
    expect(JSON.parse(String(init!.body))).toMatchObject({ from: 'onboarding@resend.dev', to: ['jo@example.com'] });
  });

  it('answers false, and does not throw, when sending fails or no key is set', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"name":"error"}', { status: 500 })));
    expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => { throw new Error('offline'); }));
    expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
    expect(await sendMail({} as never, { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
  });

  it('reaches no network when a test forgets to stub fetch', async () => {
    const before = refused.count;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
      expect(refused.count).toBe(before + 1);
    } finally {
      log.mockRestore();
    }
  });

  it('sends to a list, and never puts the key or an address in the log', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"name":"error"}', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
      expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).to).toEqual(['a@b.co']);
      expect(log.mock.calls.length).toBeGreaterThan(0);
      expect(JSON.stringify(log.mock.calls)).not.toContain('sk_test');
      expect(JSON.stringify(log.mock.calls)).not.toContain('a@b.co');
    } finally {
      log.mockRestore();
    }
  });

  it('sends nothing without a key or without a sender', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const mail = { to: 'a@b.co', subject: 's', html: 'h', text: 't' };
    expect(await sendMail({ RESEND_API_KEY: 'sk_test' } as never, mail)).toBe(false);
    expect(await sendMail({ MAIL_FROM: 'onboarding@resend.dev' } as never, mail)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the email builders', () => {
  it('show typed text as text', () => {
    const mail = leadEmail({ name: 'Jo<script>', businessName: 'Café & Sons', email: 'jo@example.com', town: 'Northside' }, { id: 'd1', theme: 'Sunlit', sections: 5 }, 'https://builder.example');
    expect(mail.html).toContain('Jo&lt;script&gt;');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('https://builder.example/admin/designs/d1');
    expect(clientReceiptEmail('https://builder.example/d/tok_en', 'Jo').html).toContain('https://builder.example/d/tok_en');
    expect(linkEmail('https://builder.example/admin/accept?token=abc', 'invite').subject).not.toContain('token');
  });

  it('show every typed value as text, in the text of each mail as it was typed', () => {
    const typed = 'Jo & "Sons" <b>\'Café\'</b>';
    const lead = leadEmail({ name: typed, businessName: typed, email: typed, town: typed }, { id: 'd1', theme: 'Sunlit', sections: 5 }, 'https://builder.example');
    expect(lead.html).not.toContain('<b>');
    expect(lead.html).toContain('&lt;b&gt;&#39;Café&#39;&lt;/b&gt;');
    expect(lead.text).toContain(typed);
    for (const built of [clientReceiptEmail('https://builder.example/d/tok_en', typed), linkEmail('https://builder.example/admin/accept?token=abc', 'reset')]) {
      expect(built.html).not.toContain('<b>');
      expect(built.text).toContain('https://builder.example');
    }
    for (const kind of ['invite', 'reset'] as const) {
      const built = linkEmail('https://builder.example/admin/accept?token=abc', kind);
      // The link is the mail's business, so its body holds it. Its subject does not: a subject is read by more eyes.
      expect(built.subject).not.toContain('token');
      expect(built.html).toContain('https://builder.example/admin/accept?token=abc');
      expect(built.text).toContain('https://builder.example/admin/accept?token=abc');
    }
  });

  it('make no link of an address that is not a web address', () => {
    expect(clientReceiptEmail('javascript:alert(1)', 'Jo').html).not.toContain('href="javascript:');
    expect(clientReceiptEmail('javascript:alert(1)', 'Jo').text).not.toContain('javascript:');
    expect(leadEmail({ name: 'Jo', businessName: 'Café', email: 'jo@example.com', town: 'Northside' }, { id: 'd/1', theme: 'Sunlit', sections: 5 }, 'https://builder.example/').html).toContain('https://builder.example/admin/designs/d%2F1');
  });
});
```

`tests/unit/cleanup.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import worker from '../../src/server/index';
import { runCleanup } from '../../src/server/cleanup';

it('deletes drafts older than 30 days, their photos and expired links, and nothing else', async () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const deleted: string[] = [];
  const removed: string[] = [];
  const db = {
    expiredDrafts: async (cutoff: string) => (expect(cutoff).toBe('2026-11-24T12:00:00.000Z'), [{ id: 'a' }]),
    photoKeys: async (id: string) => [`designs/${id}/p1/master.webp`, `designs/${id}/p1/thumb.webp`],
    deleteDesign: async (id: string) => { deleted.push(id); },
    deleteExpiredLinks: async () => 2,
  };
  const result = await runCleanup(db, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, now);
  expect(result).toEqual({ designs: 1, objects: 2, links: 2 });
  expect(deleted).toEqual(['a']);
  expect(removed).toHaveLength(2);
});

it('removes the photo files before the rows, so a draft whose files could not be removed is kept for the next night', async () => {
  const order: string[] = [];
  const db = {
    expiredDrafts: async () => [{ id: 'a' }],
    photoKeys: async () => ['designs/a/p1/master'],
    deleteDesign: async (id: string) => { order.push(`rows ${id}`); },
    deleteExpiredLinks: async () => 0,
  };
  await runCleanup(db, { removeObjects: async (keys: string[]) => { order.push(`files ${keys.length}`); } }, 0);
  expect(order).toEqual(['files 1', 'rows a']);
  order.length = 0;
  await expect(runCleanup(db, { removeObjects: async () => { throw new Error('the store is down'); } }, 0)).rejects.toThrow('the store is down');
  expect(order).toEqual([]);
});

it('leaves a draft that has no photo files nothing to remove, and counts nothing when there is nothing', async () => {
  const removed: string[] = [];
  const nothing = { expiredDrafts: async () => [], photoKeys: async () => [], deleteDesign: async () => {}, deleteExpiredLinks: async () => 0 };
  expect(await runCleanup(nothing, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, 0)).toEqual({ designs: 0, objects: 0, links: 0 });
  const bare = { ...nothing, expiredDrafts: async () => [{ id: 'bare' }] };
  expect(await runCleanup(bare, { removeObjects: async (keys: string[]) => { removed.push(...keys); } }, 0)).toEqual({ designs: 1, objects: 0, links: 0 });
  expect(removed).toEqual([]);
});

describe('the nightly cleanup on the server\'s own stores', () => {
  it('removes an old draft with its versions, messages and photo rows and files, an expired link, and nothing else', async () => {
    const store = localDatabase();
    const removed: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      // The handler uses the clock, so the stand-in's times are counted from now.
      const env = { DB: store.d1, PHOTOS: { delete: async (keys: string[]) => { removed.push(...keys); } } } as never;
      const waited: Promise<unknown>[] = [];
      worker.scheduled!({ noRetry: () => {} } as never, env, { waitUntil: (work: Promise<unknown>) => { waited.push(work); } } as never);
      expect(waited).toHaveLength(1);
      await waited[0];
      expect(store.tables.designs.map((row) => row.id)).toEqual(['recent-draft', 'old-sent']);
      expect(store.tables.versions).toEqual([{ design_id: 'old-sent', number: 1 }]);
      expect(store.tables.messages).toEqual([{ design_id: 'recent-draft', body: 'kept' }]);
      expect(store.tables.photos).toEqual([]);
      expect(store.tables.one_time_links).toHaveLength(1);
      expect(removed).toEqual(['designs/old-draft/p1/master', 'designs/old-draft/p1/thumb']);
      expect(String(log.mock.calls[0]![0])).toBe('The nightly cleanup removed 1 draft, 2 photo files and 1 expired link.');
    } finally {
      log.mockRestore();
    }
  });

  it('says so, and fails the run, when a store is down', async () => {
    const store = localDatabase();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const env = { DB: store.d1, PHOTOS: {} } as never;
      const waited: Promise<unknown>[] = [];
      worker.scheduled!({ noRetry: () => {} } as never, env, { waitUntil: (work: Promise<unknown>) => { waited.push(work); } } as never);
      await waited[0];
      expect(log.mock.calls).toHaveLength(1);
      expect(String(log.mock.calls[0]![0])).toContain('The nightly cleanup failed');
      // Nothing was deleted from the database: the files could not be removed.
      expect(store.tables.designs).toHaveLength(3);
    } finally {
      log.mockRestore();
    }
  });
});

/** A stand-in for the local database that knows the statements of the cleanup, with three designs in it, their times counted from now. */
function localDatabase() {
  const daysAgo = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();
  const tables = {
    designs: [
      { id: 'old-draft', status: 'draft', updated_at: daysAgo(31) },
      { id: 'recent-draft', status: 'draft', updated_at: daysAgo(1) },
      { id: 'old-sent', status: 'new', updated_at: daysAgo(31) },
    ] as Record<string, string>[],
    versions: [{ design_id: 'old-draft', number: 1 }, { design_id: 'old-sent', number: 1 }] as Record<string, unknown>[],
    messages: [{ design_id: 'old-draft', body: 'gone' }, { design_id: 'recent-draft', body: 'kept' }] as Record<string, unknown>[],
    photos: [{ design_id: 'old-draft', id: 'p1', kind: 'master' }, { design_id: 'old-draft', id: 'p1', kind: 'thumb' }] as Record<string, unknown>[],
    one_time_links: [{ expires_at: daysAgo(1) }, { expires_at: daysAgo(-1) }] as Record<string, unknown>[],
  };
  const run = async (sql: string, params: unknown[]): Promise<{ results?: unknown[]; meta?: { changes: number } }> => {
    if (sql.startsWith('SELECT id FROM designs')) return { results: tables.designs.filter((row) => row.status === 'draft' && row.updated_at! < String(params[0])).map((row) => ({ id: row.id })) };
    if (sql.startsWith('SELECT id, kind FROM photos')) return { results: tables.photos.filter((row) => row.design_id === params[0]) };
    for (const table of ['versions', 'messages', 'photos'] as const) {
      if (sql.startsWith(`DELETE FROM ${table} WHERE design_id = ?`)) {
        const before = tables[table].length;
        tables[table] = tables[table].filter((row) => row.design_id !== params[0]);
        return { meta: { changes: before - tables[table].length } };
      }
    }
    if (sql.startsWith('DELETE FROM designs WHERE id = ?')) {
      const before = tables.designs.length;
      tables.designs = tables.designs.filter((row) => row.id !== params[0]);
      return { meta: { changes: before - tables.designs.length } };
    }
    if (sql.startsWith('DELETE FROM one_time_links')) {
      const before = tables.one_time_links.length;
      tables.one_time_links = tables.one_time_links.filter((row) => String(row.expires_at) >= String(params[0]));
      return { meta: { changes: before - tables.one_time_links.length } };
    }
    throw new Error(`The stand-in does not know this statement: ${sql}`);
  };
  const prepare = (sql: string) => {
    // A statement that holds its own parameters, as D1's does.
    const statement = (params: unknown[]) => ({
      bind: (...more: unknown[]) => statement(more),
      all: async () => ({ results: (await run(sql, params)).results ?? [] }),
      run: () => run(sql, params),
    });
    return statement([]);
  };
  const d1 = { prepare, batch: async (statements: { run: () => Promise<unknown> }[]) => Promise.all(statements.map((one) => one.run())) };
  return { tables, d1 };
}
```

`tests/unit/plan-task-4-2.test.ts` holds the four files above, `.dev.vars.example` and the workflow of CI to the blocks of the plan, and holds the example to test values only, since CI gives it to the dev server:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blocks, prose, readPlan, section, testsOf, type Part, type Plan } from './plan-read';

/**
 * Issue #183, Task 4.2. The test files the plan gives, `.dev.vars.example` and the workflow of CI are the blocks of
 * the plan, line for line. And the number of tests Step 3 expects is the number the test blocks hold: the plan said
 * ten, where its own blocks held eleven. Each reading is proven to fail on a copy that differs.
 *
 * CI writes the dev server's `.dev.vars` from the committed example, so that example is held to test values only: a
 * key of the sending service in it would be a key CI holds, and a Turnstile key that is not one of Cloudflare's
 * published test keys would be one of the owner's.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.2: /;
const SKELETON = /^### Task 1\.1: /;
const OWN = 'tests/unit/plan-task-4-2.test.ts';
const TESTS = ['tests/unit/ratelimit.test.ts', 'tests/unit/turnstile.test.ts', 'tests/unit/mailer.test.ts', 'tests/unit/cleanup.test.ts', OWN];
const EXAMPLE = '.dev.vars.example';
const WORKFLOW = '.github/workflows/ci.yml';
const SPEC = 'tests/e2e/api/server.spec.ts';

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;

/** What is wrong with the files Task 4.2 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  let held = 0;
  for (const path of TESTS) {
    const given = blocks(task).filter((one) => one.before.startsWith(`\`${path}\``));
    if (given.length !== 1) wrong.push(`Task 4.2 gives ${given.length} blocks whose line above names ${path}, and this reads one.`);
    else if ((files[path] ?? file(path)) !== text(given[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (given.length === 1) held += testsOf(given[0]!).length;
  }
  const example = blocks(section(plan, SKELETON)).find((one) => one.before.startsWith(`\`${EXAMPLE}\`.`));
  if (!example) wrong.push(`Task 1.1 gives no block whose line above names ${EXAMPLE}.`);
  else if ((files[EXAMPLE] ?? file(EXAMPLE)) !== text(example.body)) wrong.push(`${EXAMPLE} is not the block of Task 1.1 that gives it, line for line.`);
  // The workflow of CI is a block of Task 1.1 too: it writes the settings of the dev server from the example.
  const workflow = blocks(section(plan, SKELETON)).find((one) => one.before.startsWith(`\`${WORKFLOW}\`.`));
  if (!workflow) wrong.push(`Task 1.1 gives no block whose line above names ${WORKFLOW}.`);
  else if ((files[WORKFLOW] ?? file(WORKFLOW)) !== text(workflow.body)) wrong.push(`${WORKFLOW} is not the block of Task 1.1 that gives it, line for line.`);
  for (const said of realKeysIn(files[EXAMPLE] ?? file(EXAMPLE))) wrong.push(`${EXAMPLE}: ${said}`);
  const said = prose(task).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  const expected = said ? /\d+/.exec(said.text)![0] : '';
  if (!said) wrong.push('Step 3 of Task 4.2 does not say how many tests it expects.');
  else if (Number(expected) !== held) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.2 expects ${expected} tests, and the test blocks of Task 4.2 hold ${held}.`);
  return wrong;
}

/**
 * What a `.dev.vars.example` holds that is not a test value. Nothing wrong gives an empty list. A name that is not
 * there at all is wrong too: the tests need each of these three.
 */
function realKeysIn(example: string): string[] {
  const value = (name: string): string | undefined => example.split(/\r?\n/).find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1);
  const wrong: string[] = [];
  if (value('RESEND_API_KEY') !== '') wrong.push('RESEND_API_KEY holds a key, where the tests need none.');
  if (value('TURNSTILE_SITE_KEY') !== '1x00000000000000000000AA') wrong.push('TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.');
  if (value('TURNSTILE_SECRET_KEY') !== '1x0000000000000000000000000000000AA') wrong.push('TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.');
  return wrong;
}

const stepCount = (plan: Plan): { part: Part; line: number } => {
  const part = section(plan, TASK);
  const found = prose(part).find(({ text }) => /^Expected: PASS, \d+ tests\./.test(text));
  if (!found) throw new Error('Task 4.2 no longer says how many tests Step 3 expects.');
  return { part, line: found.line };
};

describe('the files of Task 4.2 are the plan\'s text', () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongIn(PLAN)).toEqual([]);
  });

  it('report a test file, an example of settings or a workflow that differs from the plan', () => {
    for (const path of [...TESTS, WORKFLOW]) {
      const asFound = `${file(path)}\n// one line more\n`;
      expect(asFound, path).not.toBe(file(path));
      expect(wrongIn(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
    const example = file(EXAMPLE).replace('MAIL_FROM=onboarding@resend.dev\n', '');
    expect(example).not.toBe(file(EXAMPLE));
    expect(wrongIn(PLAN, { [EXAMPLE]: example })).toEqual([expect.stringContaining(EXAMPLE)]);
  });

  it('and the example of the settings holds test values only, which CI gives to the dev server and the end-to-end test reads', () => {
    // Cloudflare's two published test keys, development, and no sending key at all.
    expect(realKeysIn(file(EXAMPLE))).toEqual([]);
    expect(file(EXAMPLE).split('\n')).toEqual(expect.arrayContaining(['ENV=development', 'TURNSTILE_SITE_KEY=1x00000000000000000000AA', 'TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA']));
    // A key of the sending service, a site key that is not Cloudflare's, or a name that is not there: each is reported.
    expect(realKeysIn(file(EXAMPLE).replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop'))).toEqual(['RESEND_API_KEY holds a key, where the tests need none.']);
    expect(realKeysIn(file(EXAMPLE).replace('TURNSTILE_SITE_KEY=1x00000000000000000000AA', 'TURNSTILE_SITE_KEY=0x4AAAAAAAnotatest0000'))).toEqual(['TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.']);
    expect(realKeysIn(file(EXAMPLE).replace('TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA', 'TURNSTILE_SECRET_KEY=0x4AAAAAAAnotatest0000'))).toEqual(['TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.']);
    expect(realKeysIn('')).toEqual(['RESEND_API_KEY holds a key, where the tests need none.', 'TURNSTILE_SITE_KEY is not the site key Cloudflare publishes for tests.', 'TURNSTILE_SECRET_KEY is not the secret key Cloudflare publishes for tests.']);
    // Planted into the example, the key makes two readings speak: the file is no longer its block, and it holds a key.
    expect(wrongIn(PLAN, { [EXAMPLE]: file(EXAMPLE).replace('RESEND_API_KEY=', 'RESEND_API_KEY=re_abcdefghijklmnop') })).toEqual([
      `${EXAMPLE} is not the block of Task 1.1 that gives it, line for line.`,
      `${EXAMPLE}: RESEND_API_KEY holds a key, where the tests need none.`,
    ]);
    // The workflow writes the settings from the example before the end-to-end tests, and the spec reads the example's site key.
    const written = file(WORKFLOW).indexOf('cp .dev.vars.example .dev.vars');
    expect(written).toBeGreaterThan(-1);
    expect(written).toBeLessThan(file(WORKFLOW).indexOf('npm run test:e2e'));
    expect(file(SPEC)).toContain(`turnstileSiteKey: '1x00000000000000000000AA'`);
  });

  it('report the plan as it was, which said ten tests', () => {
    const { line } = stepCount(PLAN);
    const asFound = [...PLAN];
    asFound[line - 1] = 'Expected: PASS, 10 tests.';
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    const held = Number(/\d+/.exec(PLAN[line - 1]!)![0]);
    expect(held).toBeGreaterThan(10);
    expect(wrongIn(asFound)).toEqual([`plan.md line ${line}: Step 3 of Task 4.2 expects 10 tests, and the test blocks of Task 4.2 hold ${held}.`]);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/ratelimit.test.ts tests/unit/turnstile.test.ts tests/unit/mailer.test.ts tests/unit/cleanup.test.ts tests/unit/plan-task-4-2.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the four modules, then run again**

Add `MAIL_FROM=onboarding@resend.dev` to `.dev.vars.example` and to your `.dev.vars`.

Run: `npx vitest run tests/unit/ratelimit.test.ts tests/unit/turnstile.test.ts tests/unit/mailer.test.ts tests/unit/cleanup.test.ts tests/unit/plan-task-4-2.test.ts`
Expected: PASS, 32 tests. Eleven are those the four test blocks held when this task was written (the plan first said ten), seventeen were added with them, and four are the reading file's.

- [ ] **Step 4: Commit**

```bash
git add src/server tests/unit .dev.vars.example
git commit -m "Task 4.2: rate limits, bot check, email and cleanup"
```

### Task 4.3: Creating, reading, saving and sending a design

**Files:**
- Create: `src/server/routes/designs.ts`, `src/server/catalog.ts`, `tests/helpers/server.ts`
- Modify: `src/server/router.ts`
- Test: `tests/e2e/api/designs.spec.ts`, `tests/unit/server-catalog.test.ts`

**Needs:** Task 4.2.
**Produces:** the routes `POST /api/designs`, `GET /api/designs/:token`, `PUT /api/designs/:token`, `POST /api/designs/:token/submit` of Appendix J.1; `checkBody(body)` and `shapeIssues(content, design)`; the server's `catalog`; and the test helpers `createDesign`, `sentDesign`, `postJson`.

`submit` stores the contact details together with the time the visitor agreed to the terms (`agreedAt`) and whether they asked for news (`marketingOptIn`, which is `false` unless the body says `true`). A body without `agreed: true` answers 400 `not-agreed`. The panel shows the second (Task 4.10), so nobody is written news by mistake. All of it lives in the design's `contact_json`, so the migration does not change.

**The server runs the page's own checks.** `POST` and `PUT` both call `checkBody(body)` before they store anything. It runs `validateDesign` and `validateContent` (Appendix A and B.3), the same code the builder page runs, so the server never trusts a check that only the browser made. It answers with the first of these that applies:

- A design that does not validate: 400 `invalid-design` with `errors`.
- Wording of the wrong shape: 400 `invalid-content` with `issues`.
- Wording with an issue that is not about something missing: 400 `invalid-content` with those `issues`. The codes are `BAD_FORMAT`, `TOO_LONG`, `TOO_MANY` and `EXAMPLE_FACT`.
- Anything else is stored. A draft may still miss things, so `REQUIRED` and `TOO_FEW` are not a refusal here. `submit` is where they stop a design (400 `wording-incomplete`).

**The shape.** `validateContent` reads the wording's shape and does not check it: on a wording with no `sections` it throws, and where a list should be it reports nothing. So `checkBody` reads the shape before it calls `validateContent`, with `shapeIssues(content, design)`, which gives one issue of the code `BAD_FORMAT` for each of these:

- `content` is missing or is not an object, or `content.site` is not an object. The issue is at `site`.
- `content.sections` is not an object (the issue is at `site`, with the path `sections`), or a value in it is not an object (the issue is at that section).
- Where a rule reads a field through a name (`address.line1`, `source.url`), the name holds something that is not an object. The path of the issue is the name.
- Where a rule names a list (`items`, `areas`), it holds something that is not a list. The path of the issue is the list, with the item's number when the list is inside an item: `items`, `items.2.tags`.
- Where a rule reads a field inside the item of a list (`items.*.name`, `hours.*.days`), an item that is not an object. The path of the issue is the list: `items`, `steps`.

Nothing else is read. A list whose rule reads the item itself (`areas.*`, `paragraphs.*`, `plans.*.features.*`) holds texts, or a photo (`logos.*`). Its items are left to `validateContent`, as they are on the page. So is a value that is there but of the wrong kind.

**The server's catalog.** `validateDesign` needs the catalog. The one of Appendix E.3 is built from every layout's component and stylesheet, which the server has no use for. So `src/server/catalog.ts` builds the same three lists without them: the layout numbers from the layouts' `meta.ts` files (`import.meta.glob('/src/site/sections/*/*/meta.ts')`), the themes from `THEMES` and the colour sets from `COLOUR_PRESETS`. A test holds it to the catalog of E.3, so the two cannot drift.

`tests/unit/server-catalog.test.ts`:

```ts
import { expect, test } from 'vitest';
import { catalog } from '../../src/site/contract/catalog';
import { catalog as onTheServer } from '../../src/server/catalog';
import { SECTION_TYPES } from '../../src/site/spec/design';

test("the server's catalog is the catalog", () => {
  for (const type of SECTION_TYPES) expect(onTheServer.layouts.layoutsOf(type), type).toEqual(catalog.layouts.layoutsOf(type));
  expect([...onTheServer.themeIds]).toEqual([...catalog.themeIds]);
  expect([...onTheServer.presetIds]).toEqual([...catalog.presetIds]);
});
```

**A body that cannot be read.** `readJson` throws on a body that is not JSON, and gives back whatever else JSON allows, such as a list or `null`. `POST`, `PUT` and `submit` each answer 400 `invalid-json` to both, before anything else is read out of the body, so no body makes them answer 500. Every later route that reads JSON does the same, as J.1 and J.2 say. A refusal stores nothing, so a `GET` after it reads as it did before.

**The rest of the body.** `checkBody` reads `design` and `content`. Three other names are read for what they are before anything is stored: `starterId` and `industry` on `POST`, and `note` on `PUT`. Each is a text, or is left out or is `null`. One of another kind, such as a number, a list or an object, answers 400 `invalid-json`, and nothing is stored. On `submit`, `contact` is an object in the same way: anything else answers 400 `invalid-json` once the bot token has been checked, and nothing is stored.

- [ ] **Step 1: Write the helpers and the failing test**

`tests/helpers/server.ts`:

```ts
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';
import { seed } from '../fixtures/seed';

export const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
export const ITERATIONS = 310_000;
export const ADMIN = { email: 'owner@example.com', password: 'correct horse battery staple' };

/** A random key per test, so tests do not rate-limit each other. Ignored outside development. */
export const testKey = () => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });

export function sentDesign() {
  const { design, content } = seed('default');
  return { design, content, starterId: null, industry: 'food', turnstileToken: DUMMY };
}

export const postJson = (api: APIRequestContext, path: string, data: unknown) =>
  api.post(path, { data, headers: testKey() });

export async function createDesign(api: APIRequestContext) {
  const res = await postJson(api, '/api/designs', sentDesign());
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as { id: string; token: string };
}

export async function submitDesign(api: APIRequestContext, token: string) {
  const res = await postJson(api, `/api/designs/${token}/submit`, {
    contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside' },
    agreed: true,
    turnstileToken: DUMMY,
  });
  expect(res.status(), await res.text()).toBe(200);
}

export function authKey(email: string, password: string, salt: string, iterations: number): string {
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const stain = createHash('sha256').update(`${email.toLowerCase()}\n${salt}\n${iterations}`).digest();
  const mixed = Buffer.from(key.map((byte, i) => byte ^ stain[i % stain.length]!));
  return createHash('sha256').update(mixed).digest('base64');
}
```

The browser computes the same value as `authKey`: PBKDF2 over the password, mixed with a stain derived from the email, the salt and the iteration count, then hashed once more. The server stores a hash of that value and compares with `timingSafeEqual`. The mixing stops one password opening two accounts.

`tests/e2e/api/designs.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { DUMMY, createDesign, postJson, sentDesign, submitDesign, testKey } from '../../helpers/server';
import { seed } from '../../fixtures/seed';

const CONTACT = { name: 'Jo Smith', email: 'jo@example.com' };

test('a design is created and can be read only with its private link', async ({ request }) => {
  const { id, token } = await createDesign(request);
  expect(token).toMatch(/^[\w-]{40,}$/);
  const res = await request.get(`/api/designs/${token}`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, design: { id, status: 'draft', currentVersion: 1 }, versions: [{ number: 1, authorRole: 'client' }] });
  expect((await request.get('/api/designs/not-a-real-link')).status()).toBe(404);
});

test('a design that breaks the rules is refused with the reasons', async ({ request }) => {
  const body = sentDesign();
  body.design = { ...body.design, sections: body.design.sections.filter((s) => s.type !== 'header') };
  const res = await postJson(request, '/api/designs', body);
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
});

test('the bot check is applied, and a missing token is refused', async ({ request }) => {
  expect((await postJson(request, '/api/designs', { ...sentDesign(), turnstileToken: '' })).status()).toBe(403);
});

test('the real rate limit refuses the sixth request in a minute', async ({ request }) => {
  const key = testKey();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await request.post('/api/designs', { data: { ...sentDesign(), turnstileToken: '' }, headers: key })).status());
  }
  expect(codes).toEqual([403, 403, 403, 403, 403, 429]);
});

test('sending needs complete wording and stores the contact details', async ({ request }) => {
  const { token } = await createDesign(request);
  const bare = await request.put(`/api/designs/${token}`, { data: { design: sentDesign().design, content: { site: { businessName: '' }, sections: {} } }, headers: testKey() });
  expect(bare.status()).toBe(200);
  const refused = await postJson(request, `/api/designs/${token}/submit`, { contact: CONTACT, agreed: true, turnstileToken: DUMMY });
  expect(refused.status()).toBe(400);
  expect(await refused.json()).toMatchObject({ ok: false, error: 'wording-incomplete' });
});

test('sending is refused until the visitor has agreed to the terms', async ({ request }) => {
  const { token } = await createDesign(request);
  for (const agreed of [undefined, false]) {
    const res = await postJson(request, `/api/designs/${token}/submit`, { contact: CONTACT, agreed, turnstileToken: DUMMY });
    expect(res.status(), String(agreed)).toBe(400);
    expect(await res.json(), String(agreed)).toEqual({ ok: false, error: 'not-agreed' });
  }
  const ok = await postJson(request, `/api/designs/${token}/submit`, { contact: { ...CONTACT, marketingOptIn: true }, agreed: true, turnstileToken: DUMMY });
  expect(ok.status()).toBe(200);
});

test('saving a draft keeps version 1. Saving a sent design makes a new version', async ({ request }) => {
  const { token } = await createDesign(request);
  const first = await request.put(`/api/designs/${token}`, { data: sentDesign(), headers: testKey() });
  expect(await first.json()).toEqual({ ok: true, version: 1 });
  await submitDesign(request, token);
  const second = await request.put(`/api/designs/${token}`, { data: { ...sentDesign(), note: 'Moved the FAQ up' }, headers: testKey() });
  expect(await second.json()).toEqual({ ok: true, version: 2 });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design.status).toBe('new');
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1, 2]);
  expect(state.messages.at(-1)).toMatchObject({ authorRole: 'client', body: 'Moved the FAQ up' });
});

test('a sent design does not show its contact details on the private link', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(JSON.stringify(state)).not.toContain('jo@example.com');
});

test('what is saved is checked: a link to a script address is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const body = sentDesign();
  body.content.sections.footer = { links: [{ label: 'Contact', target: 'javascript:alert(1)' }] };
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links.0.target' }] });
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is saved is checked: a design with no header is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  const body = sentDesign();
  body.design = { ...body.design, sections: body.design.sections.filter((s) => s.type !== 'header') };
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
});

test('what is saved is checked: a text over its limit is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  const body = sentDesign();
  body.content.site.businessName = 'N'.repeat(61);
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'TOO_LONG', sectionId: 'site', path: 'businessName' }] });
});

test('what is sent is checked: a script address where a web address is asked for is refused', async ({ request }) => {
  const body = sentDesign();
  body.content.site.social = [{ label: 'Instagram', url: 'javascript:alert(1)' }];
  const res = await postJson(request, '/api/designs', body);
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'site', path: 'social.0.url' }] });
});

test('what is saved is checked: wording of the wrong shape is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const content = { site: {}, sections: { footer: { links: ['javascript:alert(1)'] } } };
  const res = await request.put(`/api/designs/${token}`, { data: { design: sentDesign().design, content }, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links' }] });
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is saved is checked: wording whose lists hold texts is stored, as it is on the page', async ({ request }) => {
  const { token } = await createDesign(request);
  const { design, content } = seed('default', ['header', 'offers', 'about', 'pricing', 'location', 'footer']);
  const res = await request.put(`/api/designs/${token}`, { data: { design, content }, headers: testKey() });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true, version: 1 });
});

test('a body that is not JSON, or not an object, is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  for (const data of ['{ "design":', '[]', 'null']) {
    const res = await request.put(`/api/designs/${token}`, { data, headers: { 'content-type': 'application/json', ...testKey() } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toMatchObject({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is sent is checked: a body that is not JSON, or not an object, is refused, and the design is still a draft', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const bodies = ['{ "contact":', '[]', 'null', JSON.stringify({ contact: null, agreed: true, turnstileToken: DUMMY })];
  for (const data of bodies) {
    const res = await request.post(`/api/designs/${token}/submit`, { data, headers: { 'content-type': 'application/json', ...testKey() } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toEqual({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('an industry or a starting design of another kind is refused, and gives back no link', async ({ request }) => {
  for (const field of ['industry', 'starterId']) {
    for (const value of [5, [], {}]) {
      const res = await postJson(request, '/api/designs', { ...sentDesign(), [field]: value });
      expect(res.status(), `${field}: ${JSON.stringify(value)}`).toBe(400);
      expect(await res.json(), field).toEqual({ ok: false, error: 'invalid-json' });
    }
  }
});

test('what is saved is checked: a note of another kind is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  for (const note of [5, [], {}]) {
    const res = await request.put(`/api/designs/${token}`, { data: { ...sentDesign(), note }, headers: testKey() });
    expect(res.status(), JSON.stringify(note)).toBe(400);
    expect(await res.json(), JSON.stringify(note)).toEqual({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/api/designs.spec.ts`
Expected: FAIL, `/api/designs` answers 404.

- [ ] **Step 3: Write the routes, then run again**

Run: `npm run test:e2e -- tests/e2e/api/designs.spec.ts` and `npx vitest run tests/unit/server-catalog.test.ts`
Expected: PASS, 18 tests and 1 test.

- [ ] **Step 4: Prove that each refusal can fail**

Each test of a refusal must fail without the check that makes it. Take the checks out one at a time and run the spec after each:

- `validateDesign`: the two tests of a design with no header fail.
- The wording check in `checkBody`: the script address in a footer link, the text over its limit and the script address as a web address fail.
- `shapeIssues`: the wording of the wrong shape fails.
- The answer to a body that cannot be read: the test of a `PUT` fails.
- The same answer on `submit`: that test fails.
- The reading of `industry`, `starterId` and `note`: the two tests of another kind fail.

A refusal whose test still passes is not made by its check. Find out why before going on, and put each check back before you take out the next.

- [ ] **Step 5: Commit**

```bash
git add src/server tests
git commit -m "Task 4.3: create, read, save and send designs"
```

### Task 4.4: Photos

**Files:**
- Create: `src/server/routes/photos.ts`
- Modify: `src/server/router.ts`, `tests/helpers/server.ts`
- Test: `tests/e2e/api/photos.spec.ts`

**Needs:** Task 4.3. **Protected:** deleting what is really stored (`vision.md`, "Protected areas"). The code and its tests are merged by the factory: the tests use the local store.
**Produces:** `PUT /api/designs/:token/photos/:photoId?kind=master|thumb`, `GET /api/photos/:photoId/:kind`, `DELETE /api/designs/:token/photos/:photoId`, as in Appendix J.1.

The server stores what it is given and checks it. It never resizes:

- The path must be `master` or `thumb`. The body must be 1 byte to 4 MB.
- The content type must be `image/webp` or `image/jpeg`, and the first bytes must match: `RIFF` and `WEBP`, or the JPEG marker. A mismatch is refused with 415.
- `width` and `height` come from the browser and must be between 1 and 8000.
- A design holds at most 30 photos. The 31st is refused with 409.
- Files go to R2 under `designs/<design id>/<photo id>/<kind>.<ext>`.
- Reading a photo is public by its unguessable id, and cached for a year.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { TEST_WEBP } from '../../fixtures/input';
import { createDesign, testKey } from '../../helpers/server';

const WEBP = Buffer.from(TEST_WEBP);
const put = (request: import('@playwright/test').APIRequestContext, token: string, id: string, body: Buffer, headers: Record<string, string> = {}) =>
  request.put(`/api/designs/${token}/photos/${id}?kind=master&width=1&height=1`, { data: body, headers: { 'content-type': 'image/webp', ...testKey(), ...headers } });

test('a photo is stored with its private link and can be read back', async ({ request }) => {
  const { token } = await createDesign(request);
  const saved = await put(request, token, 'hero', WEBP);
  expect(saved.status(), await saved.text()).toBe(201);
  expect(await saved.json()).toMatchObject({ ok: true, id: 'hero', bytes: WEBP.length });
  const read = await request.get('/api/photos/hero/master');
  expect(read.status()).toBe(200);
  expect(await read.body()).toEqual(WEBP);
  expect(read.headers()['cache-control']).toContain('immutable');
});

test('a file that is not a WebP or a JPEG is refused, even when it says it is', async ({ request }) => {
  const { token } = await createDesign(request);
  expect((await put(request, token, 'p1', Buffer.from('<script>alert(1)</script>'))).status()).toBe(415);
  expect((await put(request, token, 'p2', WEBP, { 'content-type': 'text/html' })).status()).toBe(415);
  expect((await request.get('/api/photos/p1/master')).status()).toBe(404);
});

test('a photo over 4 MB, or with a silly size, is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  expect((await put(request, token, 'big', Buffer.alloc(4 * 1024 * 1024 + 1))).status()).toBe(413);
  expect((await request.put(`/api/designs/${token}/photos/odd?kind=master&width=99999&height=1`, { data: WEBP, headers: { 'content-type': 'image/webp', ...testKey() } })).status()).toBe(400);
});

test('a design holds at most 30 photos, and a removed photo can be added again', async ({ request }) => {
  const { token } = await createDesign(request);
  for (let i = 0; i < 30; i++) expect((await put(request, token, `p${i}`, WEBP)).status()).toBe(201);
  expect((await put(request, token, 'p31', WEBP)).status()).toBe(409);
  expect((await request.delete(`/api/designs/${token}/photos/p5`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get('/api/photos/p5/master')).status()).toBe(404);
  expect((await put(request, token, 'p31', WEBP)).status()).toBe(201);
});

test('a photo cannot be added through a wrong private link', async ({ request }) => {
  await createDesign(request);
  expect((await put(request, 'not-a-real-link', 'p1', WEBP)).status()).toBe(404);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/api/photos.spec.ts`
Expected: FAIL, the photo routes answer 404.

- [ ] **Step 3: Write the routes, then run again**

Run: `npm run test:e2e -- tests/e2e/api/photos.spec.ts`
Expected: PASS, 5 tests.

- [ ] **Step 4: Commit**

```bash
git add src/server tests
git commit -m "Task 4.4: photos"
```

### Task 4.5: The conversation and the approve step

**Files:**
- Create: `src/server/routes/review.ts`
- Modify: `src/server/router.ts`
- Test: `tests/e2e/api/review.spec.ts`

**Needs:** Task 4.4.
**Produces:** `POST /api/designs/:token/messages` and `POST /api/designs/:token/approve`, as in Appendix J.1.

- A message is 1 to 4,000 characters. It is stored as text. A section id, when given, must be a section of the design.
- Approving needs three things: the current version number, and both confirmations. Anything else is refused: 409 for a version that is not current, 400 for a missing confirmation.
- Approval records the version and the time, sets the status to `approved`, and adds the message "The client approved version N."
- A change after approval makes a new version, sets the status to `changes_requested`, and adds the message "The design changed after version N was approved."
- An admin can never set the status to `approved`. Only the client's own action does that.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { createDesign, postJson, sentDesign, submitDesign } from '../../helpers/server';

const approve = (request: import('@playwright/test').APIRequestContext, token: string, data: unknown) =>
  postJson(request, `/api/designs/${token}/approve`, data);

test('a message is stored and listed, and an empty one is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: 'Could the hero be on the left?', sectionId: 'hero' })).status()).toBe(201);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: '   ' })).status()).toBe(400);
  expect((await postJson(request, `/api/designs/${token}/messages`, { body: 'x', sectionId: 'nope' })).status()).toBe(400);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.messages[0]).toMatchObject({ authorRole: 'client', sectionId: 'hero', body: 'Could the hero be on the left?' });
});

test('approving needs the current version and both confirmations', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  const yes = { version: 1, confirmFacts: true, confirmPhotos: true };
  expect((await approve(request, token, { ...yes, version: 2 })).status()).toBe(409);
  expect((await approve(request, token, { ...yes, confirmPhotos: false })).status()).toBe(400);
  expect((await approve(request, token, yes)).status()).toBe(200);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design).toMatchObject({ status: 'approved', approvedVersion: 1 });
  expect(state.design.approvedAt).toBeTruthy();
  expect(state.messages.at(-1).body).toBe('The client approved version 1.');
});

test('a change after approval is a new version that needs a new approval', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  await approve(request, token, { version: 1, confirmFacts: true, confirmPhotos: true });
  await request.put(`/api/designs/${token}`, { data: sentDesign(), headers: { 'x-test-rate-key': 'after-approval' } });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design).toMatchObject({ status: 'changes_requested', approvedVersion: 1, currentVersion: 2 });
  expect(state.messages.at(-1).body).toBe('The design changed after version 1 was approved.');
  expect((await approve(request, token, { version: 2, confirmFacts: true, confirmPhotos: true })).status()).toBe(200);
});

test('a link that does not work can neither write nor approve', async ({ request }) => {
  expect((await postJson(request, '/api/designs/nope/messages', { body: 'x' })).status()).toBe(404);
  expect((await approve(request, 'nope', { version: 1, confirmFacts: true, confirmPhotos: true })).status()).toBe(404);
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npm run test:e2e -- tests/e2e/api/review.spec.ts`
Expected: FAIL, the routes answer 404.

- [ ] **Step 3: Write the routes, then run again**

Run: `npm run test:e2e -- tests/e2e/api/review.spec.ts`
Expected: PASS, 4 tests.

- [ ] **Step 4: Commit**

```bash
git add src/server tests
git commit -m "Task 4.5: conversation and approve step"
```

### Task 4.6: Admin sign-in

**Files:**
- Create: `src/server/auth/passwords.ts`, `src/server/auth/sessions.ts`, `src/server/auth/one-time.ts`, `src/server/auth/index.ts`, `src/server/routes/admin-auth.ts`, `src/shared/cookies.ts`
- Modify: `src/server/router.ts`, `tests/helpers/server.ts`
- Test: `tests/unit/auth.test.ts`, `tests/e2e/api/admin-auth.spec.ts`

**Needs:** Task 4.5.
**Produces:** `verifyPassword(storedHash, authKey)`, `createSession(adminId, secret, now = Date.now())`, `readSession(cookie, secret)`, `sessionCookie(cookie)`, `SESSION_COOKIE`, `issueLink(db, kind, email, adminId, now)`, `redeemLink(db, token, now)`; the routes of Appendix J.2.

How it works:

- **The slow part runs in the browser.** The visitor's admin page derives a key from the password with PBKDF2 and sends `authKey`, the same value as the helper `authKey` in `tests/helpers/server.ts`. The server stores `SHA-256(authKey)` and compares with `timingSafeEqual`. Its own work is one hash.
- **The first admin.** `POST /api/admin/setup` works only while no admin exists, and only with `ADMIN_SETUP_KEY`. If that setting is empty, setup stays closed.
- **One list describes every cookie the builder sets.** It is `SERVER_COOKIES` in `src/shared/cookies.ts`: the name, the purpose, how long it lasts, and the same time in hours. The session code takes its name and its hours from the list. The owner's Cookie policy page (Task 3.11) is written from it, so the page cannot drift from the server.

```ts
// src/shared/cookies.ts
/** Every cookie the builder sets. The Cookie policy page is written from this list. */
export interface ServerCookie {
  name: string;
  purpose: string;
  /** For a person: "12 hours". */
  lasts: string;
  /** The same time, for the code that sets the cookie. */
  hours: number;
}

export const SERVER_COOKIES: readonly ServerCookie[] = [
  { name: 'wc_session', purpose: 'Keeps an administrator signed in to the dashboard', lasts: '12 hours', hours: 12 },
];
```

- **Sessions.** The cookie `wc_session` holds `<id>.<expiry>` and an HMAC of both with `SESSION_SECRET`. It is `HttpOnly; Secure; SameSite=Strict; Path=/` and lasts 12 hours. With no `SESSION_SECRET`, every admin route answers 503.
- **Invitations and resets** are one-time links. The database holds only their hash. An invitation lasts 24 hours and a reset 15 minutes. The link is shown to the admin in the panel, so a reset never depends on email.
- **A wrong email and a wrong password give the same answer**, 401 `wrong-credentials`, in the same time: `GET /api/admin/login-params` returns a salt for any email, a real one or one derived from the secret.

- [ ] **Step 1: Write the failing tests**

`tests/unit/auth.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createSession, readSession, SESSION_COOKIE, sessionCookie } from '../../src/server/auth/sessions';
import { tokenHash } from '../../src/server/security';

describe('sessions', () => {
  it('round-trips an admin id and refuses a changed cookie', () => {
    const cookie = createSession('a1', 'session-secret-session-secret-session-secret');
    expect(readSession(cookie, 'session-secret-session-secret-session-secret')).toEqual({ adminId: 'a1' });
    expect(readSession(cookie, 'another-secret-another-secret-another')).toBeNull();
    const [id, expiry, sig] = cookie.split('.');
    expect(readSession(`${id}.${Number(expiry) + 1}.${sig}`, 'session-secret-session-secret-session-secret')).toBeNull();
  });

  it('refuses an expired session and an empty secret', () => {
    const secret = 'session-secret-session-secret-session-secret';
    const old = createSession('a1', secret, Date.now() - 13 * 3600_000);
    expect(readSession(old, secret)).toBeNull();
    expect(readSession(createSession('a1', secret), '')).toBeNull();
  });

  it('names the cookie and sets every protective attribute', () => {
    const header = sessionCookie(createSession('a1', 'session-secret-session-secret-session-secret'));
    expect(header.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(header).toContain(part);
  });

  it('stores only a hash of a one-time link', () => {
    expect(tokenHash('a-link')).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash('a-link')).not.toContain('a-link');
  });
});
```

`tests/e2e/api/admin-auth.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { ADMIN, DUMMY, ITERATIONS, authKey, testKey } from '../../helpers/server';

const loginParams = async (request: import('@playwright/test').APIRequestContext, email: string) =>
  (await (await request.get(`/api/admin/login-params?email=${encodeURIComponent(email)}`)).json()) as { salt: string; iterations: number };
async function login(request: import('@playwright/test').APIRequestContext, email: string, password: string) {
  const { salt, iterations } = await loginParams(request, email);
  return request.post('/api/admin/login', {
    data: { email, authKey: authKey(email, password, salt, iterations), turnstileToken: DUMMY },
    headers: testKey(),
  });
}

test('the first admin needs the setup key, and setup closes afterwards', async ({ request }) => {
  const email = `first-${randomBytes(4).toString('hex')}@example.com`;
  const salt = randomBytes(16).toString('base64');
  const body = { setupKey: 'wrong-key', email, salt, iterations: ITERATIONS, authKey: authKey(email, ADMIN.password, salt, ITERATIONS) };
  expect((await request.post('/api/admin/setup', { data: body })).status()).toBe(403);
  expect((await request.post('/api/admin/setup', { data: { ...body, setupKey: 'local-setup-key' } })).status()).toBe(201);
  expect((await request.post('/api/admin/setup', { data: { ...body, setupKey: 'local-setup-key' } })).status()).toBe(409);
});
```

This test needs a database with no admin. Start a fresh server for it: stop `npm run dev`, delete `.wrangler/state`, run `npm run db:migrate:local`, start `npm run dev` again. Record in your report that you did.

```ts
test('a wrong email and a wrong password are refused the same way', async ({ request }) => {
  const { salt, iterations } = await loginParams(request, ADMIN.email);
  const wrongPassword = await request.post('/api/admin/login', {
    data: { email: ADMIN.email, authKey: authKey(ADMIN.email, 'not the password', salt, iterations), turnstileToken: DUMMY },
    headers: testKey(),
  });
  const unknown = await login(request, 'nobody@example.com', ADMIN.password);
  expect(wrongPassword.status()).toBe(unknown.status());
  expect(await unknown.json()).toEqual({ ok: false, error: 'wrong-credentials' });
  expect(wrongPassword.headers()['set-cookie']).toBeUndefined();
});

test('login sets a cookie the page cannot read, and the session is visible once', async ({ request }) => {
  const res = await login(request, ADMIN.email, ADMIN.password);
  expect(res.status(), await res.text()).toBe(200);
  const cookie = String(res.headers()['set-cookie']);
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=Strict');
  expect(await (await request.get('/api/admin/session')).json()).toMatchObject({ authenticated: true, admin: { email: ADMIN.email } });
  expect((await request.post('/api/admin/logout')).status()).toBe(200);
  expect((await request.get('/api/admin/session')).status()).toBe(401);
});

test('too many attempts are refused', async ({ request }) => {
  const key = testKey();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: key })).status());
  }
  expect(codes[5]).toBe(429);
});

test('an invitation makes a second admin, and a disabled admin cannot log in', async ({ request }) => {
  await login(request, ADMIN.email, ADMIN.password);
  const email = `team-${randomBytes(4).toString('hex')}@example.com`;
  const invite = await request.post('/api/admin/team/invites', { data: { email } });
  expect(invite.status(), await invite.text()).toBe(201);
  const url = new URL((await invite.json()).url);
  const salt = randomBytes(16).toString('base64');
  const accepted = await request.post('/api/admin/team/accept', { data: { token: url.searchParams.get('token'), email, salt, iterations: ITERATIONS, authKey: authKey(email, ADMIN.password, salt, ITERATIONS) } });
  expect(accepted.status(), await accepted.text()).toBe(200);
  const second = await login(request, email, ADMIN.password);
  expect(second.status()).toBe(200);
  const id = (await second.json()).admin.id as string;
  await login(request, ADMIN.email, ADMIN.password);
  expect((await request.patch(`/api/admin/team/${id}`, { data: { disabled: true } })).status()).toBe(200);
  expect((await login(request, email, ADMIN.password)).status()).toBe(401);
});
```

The admin `ADMIN` is created by the first test of a fresh database. `tests/helpers/server.ts` gets `adminSession(request)`, which logs in as `ADMIN`, and runs setup once if that account does not exist yet.

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/auth.test.ts && npm run test:e2e -- tests/e2e/api/admin-auth.spec.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the auth code and the routes, then run again**

Run: `npx vitest run tests/unit/auth.test.ts && npm run test:e2e -- tests/e2e/api/admin-auth.spec.ts`
Expected: PASS, 4 tests and 5 tests.

- [ ] **Step 4: Commit**

```bash
git add src/server tests
git commit -m "Task 4.6: admin sign-in"
```

### Task 4.7: The admin API

**Files:**
- Create: `src/server/routes/admin-data.ts`
- Modify: `src/server/router.ts`
- Test: `tests/e2e/api/admin-data.spec.ts`

**Needs:** Task 4.6.
**Produces:** the routes of Appendix J.2 from `GET /api/admin/overview` to `POST /api/admin/designs/:id/downloads`.

- Every route here needs a session and a same-site request. Without them it answers 401 or 403.
- The overview counts `new`, `in_review`, `changes_requested`, `approved`, and approved designs never downloaded.
- The inbox lists 50 to a page, newest first, with a status filter and a search of name, email and business name. Search terms are bound as parameters, never pasted into SQL.
- `PATCH` changes `status` and `paidStatus`. Setting `status` to `approved` is refused with 400.
- `PUT …/content` saves an admin's change as a new version by `admin`. Its note, 1 to 500 characters, becomes a message to the client: "We suggested a change: <note>". The server checks it as it checks a client's save (Task 4.3): the body must be one JSON object and `note` a text (400 `invalid-json`), and `checkBody` runs on the design and the wording (400 `invalid-design`, 400 `invalid-content`). Nothing is stored on a refusal, so the version is the same after.
- `POST …/downloads` records the version and the time, and adds one to the count. The zip itself is built in the browser.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { adminSession, createDesign, postJson, sentDesign, submitDesign } from '../../helpers/server';

test('the admin routes are closed without a session', async ({ request }) => {
  for (const path of ['/api/admin/overview', '/api/admin/designs', '/api/admin/designs/x', '/api/admin/team']) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
  expect((await request.patch('/api/admin/designs/x', { data: { status: 'in_review' } })).status()).toBe(401);
});

test('the overview counts, and the inbox lists, filters and searches', async ({ request }) => {
  await adminSession(request);
  const counts = async () => (await (await request.get('/api/admin/overview')).json()).counts as Record<string, number>;
  const before = await counts();
  const a = await createDesign(request);
  const b = await createDesign(request);
  await submitDesign(request, a.token);
  await submitDesign(request, b.token);
  await request.patch(`/api/admin/designs/${a.id}`, { data: { status: 'in_review' } });
  const after = await counts();
  expect(after.new - before.new).toBe(1);
  expect(after.inReview - before.inReview).toBe(1);
  const inbox = await (await request.get('/api/admin/designs?status=in_review')).json();
  const ids = inbox.designs.map((d: { id: string }) => d.id);
  expect(ids).toContain(a.id);
  expect(ids).not.toContain(b.id);
  expect(inbox.designs.find((d: { id: string }) => d.id === a.id)).toMatchObject({ businessName: 'Northside Café', contactName: 'Jo Smith', sectionCount: 5 });
  const search = await (await request.get(`/api/admin/designs?q=${a.id}`)).json();
  expect(search.designs).toHaveLength(1);
  expect((await (await request.get('/api/admin/designs?q=%27%20OR%201%3D1%20--')).json()).ok).toBe(true);
});

test('the admin page for one design has everything the owner needs, and the private link', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = await (await request.get(`/api/admin/designs/${id}`)).json();
  expect(design).toMatchObject({ ok: true, contact: { email: 'jo@example.com' }, design: { status: 'new' }, token });
  expect(design.versions).toHaveLength(1);
});

test('status can be changed, but never to approved by an admin', async ({ request }) => {
  await adminSession(request);
  const { id } = await createDesign(request);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'in_review', paidStatus: 'deposit' } })).status()).toBe(200);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'approved' } })).status()).toBe(400);
  expect((await request.patch(`/api/admin/designs/${id}`, { data: { status: 'nonsense' } })).status()).toBe(400);
});

test('a change by an admin is a new version with a message to the client', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = sentDesign().design;
  const saved = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content: sentDesign().content, note: 'Moved the photo to the left.' } });
  expect(await saved.json()).toEqual({ ok: true, version: 2 });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions[1]).toMatchObject({ number: 2, authorRole: 'admin' });
  expect(state.messages.at(-1).body).toBe('We suggested a change: Moved the photo to the left.');
});

test('a download is recorded against its version', async ({ request }) => {
  await adminSession(request);
  const { id } = await createDesign(request);
  expect((await request.post(`/api/admin/designs/${id}/downloads`, { data: { version: 1 } })).status()).toBe(200);
  const design = await (await request.get(`/api/admin/designs/${id}`)).json();
  expect(design.design).toMatchObject({ downloadCount: 1, downloadedVersion: 1, downloadedAt: expect.any(String) });
});

test('a change by an admin is checked: a design with no header is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const design = { ...sentDesign().design, sections: sentDesign().design.sections.filter((s) => s.type !== 'header') };
  const res = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content: sentDesign().content, note: 'Took the header away.' } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a link to a script address is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const { design, content } = sentDesign();
  content.sections.footer = { links: [{ label: 'Contact', target: 'javascript:alert(1)' }] };
  const res = await request.put(`/api/admin/designs/${id}/content`, { data: { design, content, note: 'Moved the contact link.' } });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links.0.target' }] });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a body that is not JSON, or not an object, is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  for (const data of ['{ "design":', '[]', 'null']) {
    const res = await request.put(`/api/admin/designs/${id}/content`, { data, headers: { 'content-type': 'application/json' } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toEqual({ ok: false, error: 'invalid-json' });
  }
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});

test('a change by an admin is checked: a note of another kind is refused, and the version is the same after', async ({ request }) => {
  await adminSession(request);
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  for (const note of [5, [], {}]) {
    const res = await request.put(`/api/admin/designs/${id}/content`, { data: { ...sentDesign(), note } });
    expect(res.status(), JSON.stringify(note)).toBe(400);
    expect(await res.json(), JSON.stringify(note)).toEqual({ ok: false, error: 'invalid-json' });
  }
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1]);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/api/admin-data.spec.ts`
Expected: FAIL, the routes answer 401 or 404.

- [ ] **Step 3: Write the routes, then run again**

Run: `npm run test:e2e -- tests/e2e/api/admin-data.spec.ts`
Expected: PASS, 10 tests.

- [ ] **Step 4: Prove that each refusal can fail**

Each test of a refusal must fail without the check that makes it. Take the checks out of `PUT …/content` one at a time and run the spec after each:

- `checkBody`: the tests of a design with no header and of a script address in a footer link fail.
- The reading of the body: the tests of a body that cannot be read and of a note of another kind fail.

A refusal whose test still passes is not made by its check. Find out why before going on, and put each check back before you take out the next.

- [ ] **Step 5: Commit**

```bash
git add src/server tests
git commit -m "Task 4.7: admin API"
```

### Task 4.8: The admin pages for setup, login, invitations and resets

**Files:**
- Create: `src/admin/auth/client.ts`, `src/admin/pages/SetupPage.tsx`, `src/admin/pages/LoginPage.tsx`, `src/admin/pages/AcceptPage.tsx`, `src/admin/pages/ResetPage.tsx`, `src/admin/AdminShell.tsx`
- Modify: `src/builder/app.tsx`, `src/server/routes/admin-auth.ts` (adds `GET /api/admin/needs-setup`)
- Test: `tests/e2e/admin-pages.spec.ts`

**Needs:** Task 4.7.
**Produces:** `deriveAuthKey(email, password, salt, iterations): Promise<string>`, `KDF_ITERATIONS = 310_000`, `loggedInAdmin(): Promise<{ id: string; email: string } | null>`; the pages `/admin/setup`, `/admin/login`, `/admin/accept?token=…`, `/admin/reset?token=…`.

`deriveAuthKey` computes in the browser what `authKey` computes in the tests. It shows "Working…" while PBKDF2 runs, which takes a moment.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { ADMIN, adminSession } from '../helpers/server';

test('a visitor who is not logged in is sent to the login page', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('login works, shows nothing about which part was wrong, and logs out', async ({ page }) => {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('That email and password do not match.');
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('the setup page is closed once an account exists', async ({ page }) => {
  await page.goto('/admin/setup');
  await expect(page.getByText(/already set up/)).toBeVisible();
  await expect(page.getByLabel('Setup key')).toHaveCount(0);
});

test('an invitation link sets a password and signs the new admin in', async ({ page, request }) => {
  await adminSession(request);
  const invite = await request.post('/api/admin/team/invites', { data: { email: 'new-admin@example.com' } });
  await page.goto((await invite.json()).url);
  await page.getByLabel('Password').fill('a long password for a new admin');
  await page.getByLabel('Password again').fill('a long password for a new admin');
  await page.getByRole('button', { name: 'Create my password' }).click();
  await expect(page).toHaveURL(/\/admin$/);
});
```

The first admin for these tests comes from `adminSession`, which uses the setup route once.

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/admin-pages.spec.ts`
Expected: FAIL, the pages do not exist.

- [ ] **Step 3: Write the pages, then run again**

Run: `npm run test:e2e -- tests/e2e/admin-pages.spec.ts`
Expected: PASS, 4 tests.

- [ ] **Step 4: Commit**

```bash
git add src/admin src/builder src/server tests
git commit -m "Task 4.8: admin setup and login pages"
```

### Task 4.9: The dashboard and the inbox

**Files:**
- Create: `src/admin/pages/DashboardPage.tsx`, `src/admin/InboxTable.tsx`, `src/admin/StatusBadge.tsx`
- Test: `tests/e2e/admin-dashboard.spec.ts`

**Needs:** Task 4.8.
**Produces:** `/admin`: five count cards (New, In review, Changes requested, Approved, Not downloaded yet) that filter the inbox when clicked, and the inbox below them: when it arrived, business, contact, town, theme, status, paid status. A search box, a status filter, and pages of 50. Each row opens the design, and each row has a link "View template" that opens the demo as a full page in a new tab.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { adminSession, createDesign, submitDesign } from '../helpers/server';

test('the dashboard shows the counts and the newest designs', async ({ page, request }) => {
  const a = await createDesign(request);
  await submitDesign(request, a.token);
  await adminSession(request);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'New' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Northside Café' }).first();
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: /Northside Café/ }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/designs/${a.id}`));
});

test('search narrows the inbox to what was typed', async ({ page, request }) => {
  await adminSession(request);
  await page.goto('/admin');
  await page.getByLabel('Search').fill('no-such-business-xyz');
  await expect(page.getByText(/No designs match/)).toBeVisible();
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/admin-dashboard.spec.ts`
Expected: FAIL, `/admin` is not the dashboard.

- [ ] **Step 3: Write the page, then run again**

Run: `npm run test:e2e -- tests/e2e/admin-dashboard.spec.ts`
Expected: PASS, 2 tests.

- [ ] **Step 4: Commit**

```bash
git add src/admin tests
git commit -m "Task 4.9: dashboard and inbox"
```

### Task 4.10: The page for one design

**Files:**
- Create: `src/admin/pages/DesignPage.tsx`, `src/admin/pages/DemoPage.tsx`, `src/admin/pages/EditDesignPage.tsx`, `src/admin/Conversation.tsx`, `src/admin/SummaryPanel.tsx`, `src/admin/PhotosPanel.tsx`, `src/admin/VersionList.tsx`
- Test: `tests/e2e/admin-design.spec.ts`

**Needs:** Task 4.9.
**Produces:** `/admin/designs/:id`, `/admin/designs/:id/demo?v=<version>` and `/admin/designs/:id/edit`.

- **Left: the demo.** The chosen version in a `PreviewFrame` in view mode, with the size buttons. A button "View template" opens `/admin/designs/:id/demo?v=N`, the same design as a full page that fills the window.
- **Right, tab "Summary".** The contact details. Whether the client agreed to the terms, and when. Whether they asked for news and offers. The industry. The status and the paid status as selects. The business name, town and what the client wrote about the business. The design in one line per section: section, layout name, and a link "Change" to `/admin/designs/:id/edit`. "Copy client link". Two links at the bottom: "Export everything stored" (a file, Task 4.13) and "Delete this design" (Task 4.13). The list of versions with a "Download" button on each, and a warning by any version that is not the approved one.
- **Right, tab "Photos".** Every photo the client added, at a readable size, with its description. The owner looks at each one before a download. The tab says how many have not been opened yet, and so does the download button while any remain.
- **Right, tab "Conversation".** The thread, with internal notes marked "Team only". A box "Write to the client" and a box "Note for the team only".

`/admin/designs/:id/edit` is the builder's design step (Task 3.3) working on this design, for an admin. It has the arrows, the theme menu, the colours, and add, move and remove. It has no wording step: the client's wording is the client's. Its "Save as a new version" sends the change and a note through `PUT /api/admin/designs/:id/content`, and returns to the design page.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from '@playwright/test';
import { TEST_WEBP, adminSession, createDesign, submitDesign, testKey } from '../helpers/server';

test('the owner opens a design, sees the demo, the summary and the conversation, and changes the status', async ({ page, request }) => {
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northside Café' })).toBeVisible();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
  await page.getByLabel('Status', { exact: true }).selectOption('in_review');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Approved' })).toHaveCount(0);
  await page.getByLabel('Paid status').selectOption('deposit');
  await page.getByRole('button', { name: 'Copy client link' }).click();
  await page.getByLabel('Write to the client').fill('What a lovely start. Could we try the photo on the left?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('What a lovely start. Could we try the photo on the left?')).toBeVisible();
  await page.getByLabel('Note for the team only').fill('Quote the usual price.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Quote the usual price.')).toBeVisible();

  const client = await request.get(`/api/designs/${token}`);
  const messages = (await client.json()).messages as { body: string }[];
  expect(messages.map((m) => m.body)).toEqual(['What a lovely start. Could we try the photo on the left?']);
});

test('a note for the team is never shown on the client’s link', async ({ page, request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByLabel('Note for the team only').fill('Internal only.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Internal only.')).toBeVisible();
});

test('the demo opens as a full page', async ({ page, request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}/demo?v=1`);
  await expect(page.locator('iframe[name="preview"]')).toHaveCSS('width', `${page.viewportSize()!.width}px`);
});

test('the owner changes a layout in the panel, and it becomes a new version with a message', async ({ page, request }) => {
  const { id, token } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}/edit`);
  await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByLabel('Note for the client').fill('Try this FAQ layout instead.');
  await page.getByRole('button', { name: 'Save as a new version' }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/designs/${id}$`));
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.versions).toHaveLength(2);
  expect(state.messages.at(-1).body).toBe('We suggested a change: Try this FAQ layout instead.');
});

test('the photos tab shows every photo, and counts the ones not opened yet', async ({ page, request }) => {
  const { id, token } = await createDesign(request);
  const saved = await request.put(`/api/designs/${token}/photos/p-photo-0?kind=master&width=1&height=1`, {
    data: Buffer.from(TEST_WEBP),
    headers: { 'content-type': 'image/webp', ...testKey() },
  });
  expect(saved.status(), await saved.text()).toBe(201);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByRole('tab', { name: /Photos/ }).click();
  await expect(page.getByRole('button', { name: /Open photo/ })).toHaveCount(1);
  await expect(page.getByText(/1 photo not opened yet/)).toBeVisible();
  await page.getByRole('button', { name: /Open photo/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/0 photos not opened yet/)).toBeVisible();
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/admin-design.spec.ts`
Expected: FAIL, `/admin/designs/:id` is not the page.

- [ ] **Step 3: Write the page, then run again**

Run: `npm run test:e2e -- tests/e2e/admin-design.spec.ts`
Expected: PASS, 5 tests.

- [ ] **Step 4: Commit**

```bash
git add src/admin tests
git commit -m "Task 4.10: the page for one design"
```

### Task 4.11: The download

**Files:**
- Create: `src/admin/download/build.ts`, `src/admin/download/renditions.ts`, `src/admin/download/og.ts`, `src/admin/DownloadButton.tsx`, `src/shared/zip.ts`
- Test: `tests/e2e/admin-download.spec.ts`, `tests/unit/renditions.test.ts`

**Needs:** Task 4.10.
**Produces:** `buildDownload({ design, content, examples, photos, slug, domain, timeZone, handoff, tools }): Promise<Uint8Array>`, a zip. `crop(bytes, shape, focus, width): Promise<Uint8Array>` in the browser. `cssCrop(sourceWidth, sourceHeight, boxWidth, boxHeight, focus)` as a pure function. `ogImage(businessName, tagline, roles): Promise<Uint8Array>`.

Everything happens in the owner's browser, because the server gets 10 milliseconds per request:

1. The page fetches the chosen version and the masters of its photos.
2. For every photo slot the design uses, `crop` cuts each master to the shapes and widths of Appendix E.1 and writes WebP.
3. `ogImage` draws the 1200 by 630 link-preview picture from the business name and the colours.
4. The owner answers one question: "Statistics". It is "None" by default. The other answers are "Cloudflare Web Analytics" and "Plausible", each with a box "Site ID" for the ID the service gave. A chosen tool is passed to `generateProject` as `tools`, which adds the cookie banner to that site (Task 1.16).
5. `generateProject` writes the files. The zip has one folder, `<slug>-site/`, made with `fflate`.
6. The file is saved as `<slug>-website-<date>.zip`, and `POST …/downloads` records it.

`cssCrop` is the same arithmetic the browser uses for `object-fit: cover` and `object-position`. That is what makes the downloaded photo the crop the preview showed.

- [ ] **Step 1: Write the failing test**

`tests/unit/renditions.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { cssCrop } from '../../src/admin/download/renditions';

describe('cssCrop', () => {
  it('leaves no margin on a photo with the same shape', () => {
    expect(cssCrop(800, 1000, 640, 800, { x: 50, y: 50 })).toEqual({ x: 0, y: 0, width: 800, height: 1000 });
  });

  it('crops the long side around the focus point, the way object-fit does', () => {
    expect(cssCrop(1600, 1000, 800, 1000, { x: 25, y: 50 })).toEqual({ x: 200, y: 0, width: 800, height: 1000 });
    expect(cssCrop(1600, 1000, 800, 1000, { x: 0, y: 50 })).toEqual({ x: 0, y: 0, width: 800, height: 1000 });
    expect(cssCrop(1600, 1000, 800, 1000, { x: 100, y: 50 })).toEqual({ x: 800, y: 0, width: 800, height: 1000 });
    expect(cssCrop(800, 1600, 800, 400, { x: 50, y: 30 })).toEqual({ x: 0, y: 360, width: 800, height: 400 });
  });
});
```

`tests/e2e/admin-download.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { adminSession, createDesign } from '../helpers/server';

test('the owner downloads a complete project', async ({ page, request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^northside-home-services-website-\d{4}-\d{2}-\d{2}\.zip$/);
  const dir = mkdtempSync(join(tmpdir(), 'wc-zip-'));
  const saved = join(dir, 'site.zip');
  await download.saveAs(saved);
  const files = unzipSync(new Uint8Array(readFileSync(saved)));
  const names = Object.keys(files).map((n) => n.replace(/^northside-home-services-site\//, '')).sort();
  for (const wanted of ['wrangler.jsonc', 'README.md', 'SETUP-GUIDE.md', 'HANDOFF.md', 'check-site.mjs', 'site.config.js', 'public/index.html', 'public/privacy/index.html', 'public/terms/index.html', 'public/cookies/index.html', 'public/accessibility/index.html', 'src/index.js', 'src/inquiry.js', 'src/emails.js']) {
    expect(names, wanted).toContain(wanted);
  }
  expect(new TextDecoder().decode(files['northside-home-services-site/public/index.html'])).toContain('<h1');
  rmSync(dir, { recursive: true, force: true });
  expect((await (await request.get(`/api/admin/designs/${id}`)).json()).design.downloadCount).toBe(1);
});

test('a version that is not the approved one says so', async ({ page, request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.getByText(/not the version the client approved/)).toBeVisible();
});

test('a statistics tool is off unless the owner chooses one, and then it is in the download with the banner', async ({ page, request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await expect(page.getByLabel('Statistics')).toHaveValue('none');
  await page.getByLabel('Statistics').selectOption('cloudflare');
  await page.getByLabel('Site ID').fill('abc123');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'wc-zip-tool-'));
  const saved = join(dir, 'site.zip');
  await download.saveAs(saved);
  const files = unzipSync(new Uint8Array(readFileSync(saved)));
  const home = new TextDecoder().decode(files['northside-home-services-site/public/index.html']);
  expect(home).toContain('data-consent-tool="cloudflare"');
  expect(home).toContain('data-consent');
  rmSync(dir, { recursive: true, force: true });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/unit/renditions.test.ts && npm run test:e2e -- tests/e2e/admin-download.spec.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Write the download, then run again**

Run: `npx vitest run tests/unit/renditions.test.ts && npm run test:e2e -- tests/e2e/admin-download.spec.ts`
Expected: PASS, 2 tests and 2 tests. Take the zip from the first test, unzip it, and run `node check-site.mjs` in it. Put the output in your report.

- [ ] **Step 4: Commit**

```bash
git add src/admin src/shared tests
git commit -m "Task 4.11: the download"
```

### Task 4.12: The team page, and the whole journey against the real server

**Files:**
- Create: `src/admin/pages/TeamPage.tsx`
- Modify: `playwright.config.ts` (adds `baseURL` if it is missing)
- Test: `tests/e2e/admin-team.spec.ts`, `tests/e2e/whole-journey.spec.ts`

**Needs:** Task 4.11.

- [ ] **Step 1: Write the failing tests**

`tests/e2e/admin-team.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { ADMIN, adminSession } from '../helpers/server';

test('the owner invites an admin, sees the link, and can disable the admin', async ({ page, request }) => {
  await adminSession(request);
  await page.goto('/admin/team');
  await page.getByLabel('Email to invite').fill('cousin@example.com');
  await page.getByRole('button', { name: 'Create invitation link' }).click();
  const link = page.getByLabel('Invitation link');
  await expect(link).toHaveValue(/\/admin\/accept\?token=/);
  await page.getByLabel('Send the link by email').uncheck();
  const row = page.getByRole('row').filter({ hasText: ADMIN.email });
  await expect(row.getByRole('button', { name: 'Disable' })).toHaveCount(0);
});
```

An admin cannot disable themselves, so their own row has no button. Emailing a link is a checkbox that is on by default.

`tests/e2e/whole-journey.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { adminSession } from '../helpers/server';
import { fillRequiredFacts } from '../helpers/builder';
import { stubTurnstile } from '../helpers/turnstile';

test('from a blank page to a downloaded project, with the real server', async ({ page, request }) => {
  test.setTimeout(180_000);
  await stubTurnstile(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await page.getByRole('group', { name: 'Hero section' }).getByRole('button', { name: 'Next layout' }).click();
  await page.getByRole('button', { name: 'Theme: Sunlit' }).click();
  await page.getByRole('option', { name: 'Bold' }).click();
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await fillRequiredFacts(page);
  await page.getByLabel('Headline', { exact: true }).fill('Coffee the way you like it.');
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await page.getByLabel('Your name').fill('Jo');
  await page.getByLabel('Your email').fill('jo@example.com');
  await page.getByLabel('I have read the Privacy policy and the Terms of use.').check();
  await page.getByRole('button', { name: 'Send my design' }).click();
  await expect(page.getByRole('heading', { name: 'Design sent' })).toBeVisible();
  const link = await page.getByLabel('Your private link').inputValue();

  // The owner: sign in, find it, look at the demo, write to the client.
  await adminSession(request);
  await page.goto('/admin');
  await page.getByRole('row').filter({ hasText: 'Northside Café' }).first().getByRole('link', { name: /Northside Café/ }).click();
  await expect(page).toHaveURL(/\/admin\/designs\/[a-z0-9-]+$/);
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await page.getByLabel('Write to the client').fill('Please approve version 1 when you are happy.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();

  // The client: read the message, approve.
  const clientPage = await page.context().newPage();
  await clientPage.goto(link);
  await expect(clientPage.getByText('Please approve version 1 when you are happy.')).toBeVisible();
  await clientPage.getByRole('button', { name: 'I approve version 1' }).click();
  const dialog = clientPage.getByRole('dialog');
  await dialog.getByLabel('The prices, hours and details are correct.').check();
  await dialog.getByLabel('I may use these photos.').check();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(clientPage.getByText(/You approved version 1/)).toBeVisible();

  // The owner: download.
  await page.reload();
  await expect(page.getByText('Approved')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download version 1' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'wc-journey-'));
  const saved = join(dir, 'site.zip');
  await download.saveAs(saved);
  const files = unzipSync(new Uint8Array(readFileSync(saved)));
  const html = Object.entries(files).find(([name]) => name.endsWith('/public/index.html'))![1];
  expect(new TextDecoder().decode(html)).toContain('Coffee the way you like it.');
  expect(new TextDecoder().decode(html)).toContain('data-theme="bold"');
  rmSync(dir, { recursive: true, force: true });
});
```

The bot check is replaced by the same double as in Part 3, so this test needs no network. Everything else is real: the page, the server, the local database and the local file store.

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/admin-team.spec.ts tests/e2e/whole-journey.spec.ts`
Expected: FAIL, the team page does not exist and the journey stops at its first missing piece.

- [ ] **Step 3: Write the team page and close every gap the journey shows**

Add one test to `tests/e2e/admin-dashboard.spec.ts`: "the admin pages have no accessibility violations". It signs in, runs axe with the five tags (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) on `/admin` and on the page for one design, and expects nothing. The vision promises WCAG 2.2 level AA on the admin panel too, and the designer and the review page already have their test in Task 3.8.

Then run the whole end-to-end suite, on both projects.

Run: `npm run test:e2e`
Expected: every test passes on the desktop project and on the phone project.

- [ ] **Step 4: Commit**

```bash
git add src tests
git commit -m "Task 4.12: team page and the whole journey"
```

### Task 4.13: Deleting a design and exporting what is stored about it

**Files:**
- Create: `src/server/erase.ts`, `src/server/routes/erase.ts`, `src/shared/DeleteDialog.tsx`
- Modify: `src/server/routes/admin-data.ts`, `src/server/router.ts`, `src/server/cleanup.ts`, `src/review/ReviewPage.tsx`, `src/admin/SummaryPanel.tsx`, `src/shared/api.ts`, `src/admin/api.ts`, `tests/helpers/api.ts`
- Test: `tests/e2e/api/erase.spec.ts`, `tests/e2e/erase.spec.ts`

**Needs:** Task 4.12. **Protected:** deleting what is really stored (`vision.md`, "Protected areas"). The code and its tests are merged by the factory: the tests use the local store.
**Produces:** `eraseDesign(db, storage, designId)`, the routes `DELETE /api/designs/:token`, `DELETE /api/admin/designs/:id` and `GET /api/admin/designs/:id/export` of Appendix J. `deleteDesign(token)` and `exportUrl(id)` on the API client.

The owner's privacy page promises three things: a visitor can have their design deleted, the owner can delete one, and the owner can hand over what is stored. This task makes each of them true.

- **Deleting is the holder's own act.** Through the private link, whoever holds it can delete that design. No account is needed, the same as for approving. The request must be same-site and within the rate limit. It does not need the bot check, because a delete makes nothing public.
- **A delete removes everything.** `eraseDesign` removes the design, every version, every message and every photo of that design from the store. Nothing is left in the database or in the photo store. A photo that is already gone is not an error. The nightly cleanup (Task 4.2) uses the same function for drafts nobody sent.
- **An admin can delete any design, and export one first.** The export is one JSON file with everything stored: the design, the contact details with the time the client agreed, every version, every message including team notes, and the list of photos with their web addresses.
- **The owner reads an export before handing it over.** A team note may say something that was not meant for the client. The page says so next to the link.
- **Both pages ask first.** "Delete this design?" and what will be gone. Closing the question deletes nothing.

- [ ] **Step 1: Write the failing tests**

`tests/e2e/api/erase.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { adminSession, createDesign, submitDesign, testKey, uploadOnePhoto } from '../../helpers/server';

test('a visitor deletes their own design through the private link, and nothing is left', async ({ request }) => {
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  const res = await request.delete(`/api/designs/${token}`, { headers: testKey() });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect((await request.get(`/api/designs/${token}`)).status()).toBe(404);
  await adminSession(request);
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(404);
  const list = await (await request.get('/api/admin/designs?q=Northside')).json();
  expect(list.designs).toEqual([]);
});

test('the photos of a deleted design are gone from the store too', async ({ request }) => {
  const { token } = await createDesign(request);
  const photoId = await uploadOnePhoto(request, token);
  expect((await request.get(`/api/photos/${photoId}/thumb`)).status()).toBe(200);
  expect((await request.delete(`/api/designs/${token}`, { headers: testKey() })).status()).toBe(200);
  expect((await request.get(`/api/photos/${photoId}/thumb`)).status()).toBe(404);
});

test('a delete asked from another site is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  const res = await request.delete(`/api/designs/${token}`, { headers: { origin: 'http://evil.test' } });
  expect(res.status()).toBe(403);
});

test('an admin exports everything stored about a design, then deletes it', async ({ request }) => {
  const { id } = await createDesign(request);
  await adminSession(request);
  const file = await request.get(`/api/admin/designs/${id}/export`);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-disposition']).toContain(`design-${id}.json`);
  const dump = await file.json();
  expect(dump.design.id).toBe(id);
  expect(dump.versions).toHaveLength(1);
  expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(200);
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(404);
});

test('someone who is not signed in can neither export nor delete as an admin', async ({ request }) => {
  const { id } = await createDesign(request);
  expect((await request.delete(`/api/admin/designs/${id}`)).status()).toBe(401);
  expect((await request.get(`/api/admin/designs/${id}/export`)).status()).toBe(401);
});
```

`uploadOnePhoto(api, token)` is added to `tests/helpers/server.ts`. It uploads one small WebP as a thumb, the way the photo test of Task 4.4 does, and returns its id.

`tests/e2e/erase.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { installApiMock, lastApiState, seedDesign } from '../helpers/api';

test('the client can delete their design from the review page, after a clear question', async ({ page }) => {
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 2 })}`);
  await page.getByRole('button', { name: 'Delete this design' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('cannot be undone');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Your design is deleted' })).toBeVisible();
  expect(lastApiState().designs).toHaveLength(0);
});

test('closing the question deletes nothing', async ({ page }) => {
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 2 })}`);
  await page.getByRole('button', { name: 'Delete this design' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  expect(lastApiState().designs).toHaveLength(1);
});
```

The double in `tests/helpers/api.ts` answers `DELETE /api/designs/:token` by removing that design.

- [ ] **Step 2: Run and see them fail**

Run: `npm run test:e2e -- tests/e2e/api/erase.spec.ts tests/e2e/erase.spec.ts`
Expected: FAIL. The route answers 405, and the review page has no such button.

- [ ] **Step 3: Write the routes and the two pages, then run again**

- On the review page, "Delete this design" sits under the list of versions. It is a quiet button, not a main one.
- On the design page (Task 4.10), the Summary tab gets "Export everything stored" and "Delete this design".
- `DELETE /api/designs/:token` checks, in this order: same site (403), rate limit (429), then erases. A wrong token answers 404 `not-found`, like every other route that takes one.
- `GET /api/admin/designs/:id/export` answers with `Content-Disposition: attachment; filename="design-<id>.json"` and `Cache-Control: no-store`.

Run: `npm run test:e2e -- tests/e2e/api/erase.spec.ts tests/e2e/erase.spec.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src tests
git commit -m "Task 4.13: delete and export a design"
```

**Stage 4 is finished when** the whole journey passes against the real local server; the zip it downloads unzips into a project whose `check-site.mjs` lists only what the owner must still fill in; and a deleted design leaves nothing in the database or in the photo store.

---

## Part 5: Stage 5, the owner's launch checks

Nothing here is done by an agent. This part is a checklist for the owner, in the owner's own words. An agent may prepare the files and the links, and no more.

**Stage 3 and Stage 4 must be finished, and Stage 2 signed off, before any of this starts.**

### 5.1 Put the builder on its free address

- [ ] Make an empty repository on GitHub and push the project.
- [ ] Create the database: `npx wrangler d1 create website-creator`. Put its id into `wrangler.jsonc`.
- [ ] Create the photo store: `npx wrangler r2 bucket create website-creator-photos`.
- [ ] In Cloudflare, import the repository as a Worker. The deploy command is `npm run deploy`. There is no separate build command.
- [ ] In the Worker's settings, add the secrets: `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `SESSION_SECRET` (at least 32 random characters) and `ADMIN_SETUP_KEY` (a long random phrase).
- [ ] Add the settings: `ADMIN_NOTIFY_EMAIL`, `MAIL_FROM` (`onboarding@resend.dev` until a domain is verified), and `TURNSTILE_SITE_KEY` from a Turnstile widget made for the free address.
- [ ] Check that the Worker deployed with its two rate limits. If Cloudflare refused them, the database fallback is already in the code: say so in your report and stop to tell the owner.
- [ ] Open `/admin/setup` and create the first account with `ADMIN_SETUP_KEY`. Then remove that secret from the settings.
- [ ] Open the home page with JavaScript switched off in the browser. The words, the prices and the five legal links must all be there.
- [ ] Open a private link and an admin page, and look at the headers in the browser's tools. Each must carry `X-Robots-Tag: noindex`. A wrong address must answer 404.

### 5.2 Try it as a visitor would

- [ ] On a phone, design a site, add wording and a photo, save the link, and send the design.
- [ ] On the send step, try to send without ticking the box for the terms. "Send my design" must stay switched off.
- [ ] Confirm the lead email reached the owner's own inbox.
- [ ] In the admin panel, open the design, write to the client, and approve it from the client's link.
- [ ] From the private link, delete a design you no longer need. It must be gone from the inbox.
- [ ] In the panel, use "Export everything stored" on one design and read the file.
- [ ] Download the project, unzip it, and read `README.md`, `SETUP-GUIDE.md` and `HANDOFF.md`. They must read as clearly as the kit's own documents.
- [ ] Send six designs in a minute from the same connection. The sixth must be refused.
- [ ] Run `npm run check:lighthouse -- <the address>` on a phone size. It runs the home page, a blog post and a legal page. Performance must be 95 or higher. Accessibility, best practices and SEO must be 100. Run it twice more before you believe a number.

### 5.3 Put a downloaded site online, once, for real

- [ ] Follow the downloaded project's `README.md` exactly: a new GitHub repository, import into Cloudflare as a Worker, `RESEND_API_KEY` as a secret.
- [ ] Connect a domain you control, and verify that domain in Resend.
- [ ] Send one real request from a phone, labelled as a test. Both emails must arrive: the business's and the visitor's copy.
- [ ] Open the site's four legal pages from its footer. They must look like the site, and every link on them must work.
- [ ] Run `node check-site.mjs` in the downloaded folder again. It lists the few details of the legal pages that only the client can give. The client fills those in before the site is announced.
- [ ] Download once more with a statistics tool chosen. On that site the banner must show, "Reject" must load nothing, and the tool's request must not be blocked. Then keep the choice you want.
- [ ] Run the kit's `check_site.py` and the layout sweep on the live address, not only on a local preview.
- [ ] Run Lighthouse on the live site at a phone size. Performance must be 95 or higher.

### 5.4 Legal, consent and accessibility

This is the owner's work, with a lawyer. No agent signs any of it off.

- [ ] Give the five legal pages of the builder, and the four of one downloaded site, to a lawyer who works where the business operates. Ask about the law that applies: the country, the province or state, and the countries the clients' customers live in. Ask them to look at the cookie rules in particular, because those differ the most from place to place.
- [ ] Put the lawyer's changes into `content/legal/` for the builder and into `src/site/generator/legal/` for client sites. Neither is a protected area: an agent may make the change, and the factory merges it on its own review, CI and tests. An agent's page is a draft until the lawyer has read it.
- [ ] Fill in your own details in `content/site.ts`: the legal name, the address, the region, the contact address and the builder's address.
- [ ] Run `npm run check:blanks`. It must print `OK. No blank is left.`
- [ ] With the keyboard only, go through the home page, the designer, the send step, one blog post and the Cookie policy page. Everything must be reachable, and the focus must always be easy to see.
- [ ] Zoom to 200% in a phone-sized window and on a laptop. Nothing may be cut off or overlap.
- [ ] With a screen reader (VoiceOver on a Mac or a phone, NVDA on Windows), open the home page and the send step. Each heading, button and tick box must say what it is.
- [ ] Switch on "reduce motion" in the computer's settings and look at the designer and at a client site. Nothing may slide or fade.
- [ ] If a statistics tool is switched on for the builder, open a private window. The banner must show before anything is loaded. "Reject" must be as large as "Accept". The Cookie policy must name the tool and the `consent` cookie.
- [ ] Put the day of these checks into the accessibility statement.

### 5.5 Before telling anyone

- [ ] Read every blog post yourself before it is published. To publish one, change `draft: true` to `draft: false` in its file. `content/blog/` is a protected area, so the change waits in your inbox.
- [ ] Write the builder's own wording in `content/`: the home page in `home.md`, the questions people ask in `faq.json`, the prices in `pages/prices.md`, and how it works. The drafts are marked with `[SAMPLE: …]`.
- [ ] Replace `content/og.jpg`, the picture shown beside a link to the site, with one you like. It must be 1200 by 630.
- [ ] Run `npm run check:seo` and `npm run check:blanks`. Both must come back clean.
- [ ] Set `launchReady` to `true` in `content/site.ts`. That takes `noindex` off every public page and lets `robots.txt` allow the site. Then run the test named "nothing is offered to a search engine before launch" the other way round: no public page may carry `noindex`, and `robots.txt` must allow everything.
- [ ] Confirm every item of the sign-off sheet `docs/sign-off/library.md`.
- [ ] Write the sign-off record from `Website Redesign Kit/04-qa-checklist.md`, section L, for the builder itself. "Not run" is an allowed entry. A blank is not.

### 5.6 Show it to the search engines

- [ ] In Google Search Console, add the builder's address and submit `sitemap.xml`. Do the same in Bing Webmaster Tools.
- [ ] Search on a phone for your kind of work in your town, and note where the site appears. Note it again a month later. A ranking moves slowly, and nobody can promise one.
- [ ] Ask each happy client for a review on your Google Business Profile, if you have one, and ask whether their new site may be listed as an example.
- [ ] Keep writing. One post a month that answers one question is worth more than any setting.
- [ ] For a client's site, submit the client's `sitemap.xml` in the client's own Search Console account, if the client wants that.

---

## Appendix A: The design format

`src/site/spec/design.ts`, in full.

```ts
// The design format. This file is public API: a saved design must keep working after any change.

export const SECTION_TYPES = [
  'header', 'hero', 'trust', 'offers', 'about', 'process', 'features',
  'gallery', 'pricing', 'reviews', 'location', 'faq', 'cta', 'contact', 'footer',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** The only section types that may appear more than once in a design. */
export const REPEATABLE_TYPES: readonly SectionType[] = ['offers', 'features', 'gallery', 'cta'];

export const DESIGN_LIMITS = { minSections: 4, maxSections: 20, layoutsPerType: 10 } as const;

export interface SectionInstance {
  /** Unique in a design: 1 to 24 characters, a to z, 0 to 9 and dashes. */
  id: string;
  type: SectionType;
  layout: number;
  /** Overrides the section's name in the navigation. Left out for the default. */
  navLabel?: string;
}

export type ColourChoice = { preset: string } | { brand: string; highlight?: string };

export interface Design {
  v: 1;
  sections: SectionInstance[];
  theme: string;
  colours: ColourChoice;
  /** The starting design this was made from, when it was. */
  starter?: string;
}

export interface LayoutIndex {
  layoutsOf(type: SectionType): readonly number[];
}

export interface Catalog {
  layouts: LayoutIndex;
  themeIds: readonly string[];
  presetIds: readonly string[];
}

export type DesignErrorCode =
  | 'NOT_AN_OBJECT' | 'BAD_VERSION' | 'TOO_FEW_SECTIONS' | 'TOO_MANY_SECTIONS' | 'BAD_ID' | 'DUPLICATE_ID'
  | 'UNKNOWN_TYPE' | 'BAD_LAYOUT' | 'MISSING_HEADER' | 'MISSING_FOOTER' | 'HEADER_NOT_FIRST' | 'FOOTER_NOT_LAST'
  | 'NOT_REPEATABLE' | 'UNKNOWN_THEME' | 'BAD_COLOURS';

export interface DesignError {
  code: DesignErrorCode;
  path: string;
  message: string;
}

export type DesignResult = { ok: true; design: Design } | { ok: false; errors: DesignError[] };

const ID_RE = /^[a-z0-9-]{1,24}$/;
/** The shape of a colour, as a design writes one. It is defined here once: `isHex` in `src/site/tokens/colour.ts` reads a colour set through it. */
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const fail = (code: DesignErrorCode, path: string, message: string): DesignError => ({ code, path, message });

/**
 * Characters a reader cannot see: every format character (the soft hyphen, U+200B to U+200F, U+2060 to U+2064, the
 * byte order mark and the others) and the variation selectors. `trim()` removes only the byte order mark among them.
 */
const INVISIBLE_RE = /[\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu;

/**
 * Whether a text is blank: nothing a reader can see is left in it. The characters above are dropped and the rest is
 * trimmed, so a text of only zero-width spaces counts as nothing, as a text of only spaces does. The validators ask
 * this wherever they used to trim to decide that. A text that is not blank is used as it was typed.
 */
export const isBlank = (text: string): boolean => text.replace(INVISIBLE_RE, '').trim() === '';

export function validateDesign(input: unknown, catalog: Catalog): DesignResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: [fail('NOT_AN_OBJECT', '', 'A design must be an object.')] };
  }
  const raw = input as Record<string, unknown>;
  const errors: DesignError[] = [];
  if (raw.v !== 1) errors.push(fail('BAD_VERSION', 'v', 'This design was saved in an older or newer format.'));

  const types = new Set<string>(SECTION_TYPES);
  const ids = new Set<string>();
  const sections: SectionInstance[] = [];
  const listed = Array.isArray(raw.sections) ? raw.sections : [];

  listed.forEach((entry: unknown, index: number) => {
    const path = `sections.${index}`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(fail('BAD_ID', path, 'A section must be an object.'));
      return;
    }
    const { id, type, layout, navLabel } = entry as Record<string, unknown>;

    if (typeof id !== 'string' || !ID_RE.test(id)) {
      errors.push(fail('BAD_ID', `${path}.id`, 'A section id is 1 to 24 letters, digits and dashes.'));
    } else if (ids.has(id)) {
      errors.push(fail('DUPLICATE_ID', `${path}.id`, `Two sections share the id "${id}".`));
    } else {
      ids.add(id);
    }

    if (typeof type !== 'string' || !types.has(type)) {
      errors.push(fail('UNKNOWN_TYPE', `${path}.type`, `"${String(type)}" is not a section type.`));
      return;
    }
    if (typeof layout !== 'number' || !Number.isInteger(layout) || !catalog.layouts.layoutsOf(type as SectionType).includes(layout)) {
      errors.push(fail('BAD_LAYOUT', `${path}.layout`, `"${type}" has no layout ${String(layout)}.`));
      return;
    }
    if (navLabel !== undefined && (typeof navLabel !== 'string' || isBlank(navLabel) || navLabel.length > 24)) {
      errors.push(fail('BAD_ID', `${path}.navLabel`, 'A navigation label is 1 to 24 characters.'));
      return;
    }
    const clean: SectionInstance = { id: id as string, type: type as SectionType, layout: layout as number };
    if (navLabel !== undefined) clean.navLabel = navLabel;
    sections.push(clean);
  });

  if (listed.length < DESIGN_LIMITS.minSections) {
    errors.push(fail('TOO_FEW_SECTIONS', 'sections', `A website needs at least ${DESIGN_LIMITS.minSections} sections.`));
  }
  if (listed.length > DESIGN_LIMITS.maxSections) {
    errors.push(fail('TOO_MANY_SECTIONS', 'sections', `A website has at most ${DESIGN_LIMITS.maxSections} sections.`));
  }

  const header = sections.findIndex((s) => s.type === 'header');
  const footer = sections.findIndex((s) => s.type === 'footer');
  if (header === -1) errors.push(fail('MISSING_HEADER', 'sections', 'A website needs a header.'));
  else if (header !== 0) errors.push(fail('HEADER_NOT_FIRST', 'sections', 'The header comes first.'));
  if (footer === -1) errors.push(fail('MISSING_FOOTER', 'sections', 'A website needs a footer.'));
  else if (footer !== sections.length - 1) errors.push(fail('FOOTER_NOT_LAST', 'sections', 'The footer comes last.'));

  const seen = new Map<SectionType, number>();
  for (const section of sections) {
    const count = (seen.get(section.type) ?? 0) + 1;
    seen.set(section.type, count);
    if (count > 1 && !REPEATABLE_TYPES.includes(section.type)) {
      errors.push(fail('NOT_REPEATABLE', 'sections', `"${section.type}" may appear only once.`));
    }
  }

  if (typeof raw.theme !== 'string' || !catalog.themeIds.includes(raw.theme)) {
    errors.push(fail('UNKNOWN_THEME', 'theme', `"${String(raw.theme)}" is not a theme.`));
  }

  let colours: ColourChoice | undefined;
  const rawColours = raw.colours as Record<string, unknown> | null | undefined;
  const keys = rawColours && typeof rawColours === 'object' ? Object.keys(rawColours) : [];
  if (!rawColours || typeof rawColours !== 'object') {
    errors.push(fail('BAD_COLOURS', 'colours', 'Choose a colour set.'));
  } else if (keys.length === 1 && keys[0] === 'preset') {
    if (typeof rawColours.preset === 'string' && catalog.presetIds.includes(rawColours.preset)) colours = { preset: rawColours.preset };
    else errors.push(fail('BAD_COLOURS', 'colours.preset', `"${String(rawColours.preset)}" is not a colour set.`));
  } else if (
    typeof rawColours.brand === 'string' && HEX_RE.test(rawColours.brand) &&
    (rawColours.highlight === undefined || (typeof rawColours.highlight === 'string' && HEX_RE.test(rawColours.highlight))) &&
    keys.every((key) => key === 'brand' || key === 'highlight')
  ) {
    // A colour is stored in lower case, so one colour is always written one way.
    const brand = rawColours.brand.toLowerCase();
    colours = rawColours.highlight === undefined
      ? { brand }
      : { brand, highlight: (rawColours.highlight as string).toLowerCase() };
  } else {
    errors.push(fail('BAD_COLOURS', 'colours', 'Colours are a preset, or a brand colour and an optional highlight colour, written as #rrggbb.'));
  }

  if (errors.length) return { ok: false, errors };
  const design: Design = { v: 1, sections, theme: raw.theme as string, colours: colours! };
  if (typeof raw.starter === 'string') design.starter = raw.starter;
  return { ok: true, design };
}

/** The id for a new section of a type: the type itself, then the type and a number. */
export function nextSectionId(sections: SectionInstance[], type: SectionType): string {
  const taken = new Set(sections.map((s) => s.id));
  if (!taken.has(type)) return type;
  for (let n = 2; ; n++) if (!taken.has(`${type}-${n}`)) return `${type}-${n}`;
}
```

## Appendix B: The content format and its rules

### B.1 The types

`src/site/spec/content.ts`. This file is public API.

```ts
// The content format: what the client types. This file is public API.

export type FieldKind = 'fact' | 'marketing' | 'interface';

export type Price =
  | { kind: 'fixed'; amount: string }
  | { kind: 'range'; low: string; high: string }
  | { kind: 'from'; amount: string }
  | { kind: 'quote' };

export interface PhotoRef {
  photoId: string;
  /** Says what the photo shows, for people who cannot see it. */
  alt: string;
  /** The point that stays in frame, as percentages from the left and from the top. 50 and 50 when left out. */
  focus?: { x: number; y: number };
}

export interface Button {
  label: string;
  /** A section ("#contact"), a phone number, an email address or a web address. */
  target: string;
}

export interface Figure {
  value: string;
  label: string;
}

export interface SiteContent {
  businessName: string;
  tagline?: string;
  logo?: PhotoRef;
  phone?: string;
  email?: string;
  address?: { line1: string; line2?: string; city: string; region?: string; postalCode?: string };
  areas?: string[];
  hours?: { days: string; time: string }[];
  social?: { label: string; url: string }[];
}

export interface HeaderContent {
  announcement?: string;
  button?: Button;
  showPhone?: boolean;
}

export interface HeroContent {
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  primaryButton: Button;
  secondaryButton?: Button;
  photo?: PhotoRef;
  facts?: Figure[];
}

export interface TrustContent {
  heading?: string;
  figures?: Figure[];
  badges?: { icon: string; text: string }[];
  logos?: PhotoRef[];
}

export interface OfferItem {
  name: string;
  description?: string;
  price?: Price;
  photo?: PhotoRef;
  tags?: string[];
  group?: string;
  highlighted?: boolean;
}

export interface OffersContent {
  heading: string;
  intro?: string;
  items: OfferItem[];
  footnote?: string;
  cta?: Button;
}

export interface AboutContent {
  heading: string;
  paragraphs: string[];
  photo?: PhotoRef;
  pullQuote?: { text: string; attribution?: string };
  figures?: Figure[];
  values?: { title: string; text: string }[];
  team?: { name: string; role: string; photo?: PhotoRef; bio?: string }[];
  badges?: string[];
}

export interface ProcessContent {
  heading: string;
  intro?: string;
  steps: { title: string; text: string; icon?: string }[];
  cta?: Button;
}

export interface FeaturesContent {
  heading: string;
  intro?: string;
  items: { icon: string; title: string; text?: string }[];
  cta?: Button;
}

export interface GalleryContent {
  heading?: string;
  photos: PhotoRef[];
}

export interface PricingContent {
  heading: string;
  intro?: string;
  note?: string;
  plans: { name: string; price: Price; period?: string; text?: string; features: string[]; highlighted?: boolean; cta?: Button }[];
}

export interface ReviewsContent {
  heading?: string;
  source?: { platform: string; url?: string; rating?: string };
  reviews: { quote: string; name: string; context?: string; date?: string }[];
}

export interface LocationContent {
  heading?: string;
  showAddress?: boolean;
  showHours?: boolean;
  areas?: string[];
  note?: string;
  directionsUrl?: string;
}

export interface FaqContent {
  heading: string;
  items: { question: string; answer: string }[];
}

export interface CtaContent {
  heading: string;
  text?: string;
  button: Button;
  secondaryButton?: Button;
  photo?: PhotoRef;
}

export interface ContactContent {
  heading: string;
  intro?: string;
  /** Which questions the form asks. The service list comes from the first offers section on the page. */
  fields: { phone?: boolean; service?: boolean; date?: boolean; time?: boolean; partySize?: boolean; message: boolean };
  steps?: { title: string; text: string }[];
  successText?: string;
}

export interface FooterContent {
  tagline?: string;
  /** Left empty for links built from the page. */
  links?: { label: string; target: string }[];
  copyrightName?: string;
  legalLinks?: { label: string; url: string }[];
}

export interface ContentShapes {
  header: HeaderContent;
  hero: HeroContent;
  trust: TrustContent;
  offers: OffersContent;
  about: AboutContent;
  process: ProcessContent;
  features: FeaturesContent;
  gallery: GalleryContent;
  pricing: PricingContent;
  reviews: ReviewsContent;
  location: LocationContent;
  faq: FaqContent;
  cta: CtaContent;
  contact: ContactContent;
  footer: FooterContent;
}

export type SectionContent = ContentShapes[keyof ContentShapes];
export type ContentOf<T extends keyof ContentShapes> = ContentShapes[T];

export interface Content {
  site: SiteContent;
  /** Keyed by section id. */
  sections: Record<string, SectionContent>;
}
```

### B.2 The rules

`src/site/spec/schema.ts`. The rules drive three things: the wording step's forms, the validation, and the marking of examples. `"*"` in a path stands for every item of a list.

A **fact** has a `hint` and no `example`. A **marketing line** has an `example`. **Interface text** has an `example` when there is a sensible default.

```ts
import type { SectionType } from './design';

/**
 * A "url" is a web address. It is written into a link as it is, so it may be nothing but http or https.
 * A "target" is where a link goes, as for a button: a section of the page, a phone number, an email address or a web
 * address. It too is written into a link as it is, so only these may pass.
 * An "email" is one email address. A client site sends every enquiry to one, so it must be an address that can be
 * sent to.
 */
export type FieldType = 'text' | 'long' | 'photo' | 'price' | 'button' | 'icon' | 'boolean' | 'url' | 'target' | 'email';

export interface FieldRule {
  /** From the section's content, or from the site. "*" stands for every item of a list, as in "items.*.name". */
  path: string;
  kind: 'fact' | 'marketing' | 'interface';
  type: FieldType;
  /** What the form calls the field. */
  label: string;
  /** Placeholder text in the form. For a fact, the only place an example appears. */
  hint?: string;
  /** For a marketing line or interface text: what a blank design starts with. */
  example?: string;
  /** A field that must be filled before the design can be sent. */
  required?: boolean;
  /** The most characters. */
  max?: number;
}

export interface ListRule {
  min: number;
  max: number;
  /** What one item is called in the form, for example "Question". */
  itemLabel?: string;
}

export interface SectionRules {
  fields: FieldRule[];
  lists: Record<string, ListRule>;
}

const f = (
  path: string,
  kind: FieldRule['kind'],
  type: FieldType,
  label: string,
  extra: Partial<FieldRule> = {},
): FieldRule => ({ path, kind, type, label, ...extra });

const heading = (example: string, required = true) =>
  f('heading', 'marketing', 'text', 'Heading', { example, required, max: 70 });
const intro = (example: string) => f('intro', 'marketing', 'long', 'Sentence under the heading', { example, max: 160 });
const second = () => f('secondaryButton', 'interface', 'button', 'Second button');

export const SITE_LISTS: Record<string, ListRule> = {
  areas: { min: 0, max: 16, itemLabel: 'Area' },
  hours: { min: 0, max: 7, itemLabel: 'Row' },
  social: { min: 0, max: 8, itemLabel: 'Link' },
};

export const SITE_RULES: FieldRule[] = [
  f('businessName', 'fact', 'text', 'Business name', { hint: 'Your business or trading name', required: true, max: 60 }),
  f('tagline', 'marketing', 'text', 'Tagline', { example: 'Done well, every time.', max: 80 }),
  f('logo', 'fact', 'photo', 'Logo'),
  f('phone', 'fact', 'text', 'Phone', { hint: 'Your phone number', max: 30 }),
  f('email', 'fact', 'email', 'Email', { hint: 'Your email address', max: 120 }),
  f('address.line1', 'fact', 'text', 'Street address', { max: 80 }),
  f('address.line2', 'fact', 'text', 'Second line of the address', { max: 80 }),
  f('address.city', 'fact', 'text', 'Town or city', { required: true, max: 60 }),
  f('address.region', 'fact', 'text', 'Province or state', { max: 60 }),
  f('address.postalCode', 'fact', 'text', 'Postal code', { max: 20 }),
  f('areas.*', 'fact', 'text', 'Area', { hint: 'One town or region', required: true, max: 40 }),
  f('hours.*.days', 'fact', 'text', 'Days', { hint: 'Your opening days', required: true, max: 40 }),
  f('hours.*.time', 'fact', 'text', 'Hours', { hint: 'Your opening hours', required: true, max: 40 }),
  f('social.*.label', 'interface', 'text', 'Name of the network', { example: 'Instagram', required: true, max: 30 }),
  f('social.*.url', 'fact', 'url', 'Link', { hint: 'https://', required: true, max: 300 }),
];

export const SECTION_RULES: Record<SectionType, SectionRules> = {
  header: {
    lists: {},
    fields: [
      f('announcement', 'marketing', 'text', 'Announcement', { example: 'Open this Sunday', max: 80 }),
      f('button', 'interface', 'button', 'Button', { example: 'Get a quote' }),
      f('showPhone', 'interface', 'boolean', 'Show the phone number', { example: 'true' }),
    ],
  },
  hero: {
    lists: { facts: { min: 0, max: 3, itemLabel: 'Fact' } },
    fields: [
      f('eyebrow', 'marketing', 'text', 'Small label above the headline', { example: 'Family run since 2012', max: 40 }),
      f('headline', 'marketing', 'text', 'Headline', { example: 'Done right, the first time.', required: true, max: 90 }),
      f('subheadline', 'marketing', 'long', 'Sentence under the headline', {
        example: 'Tell us what you need. We will tell you what it costs, before we start.', max: 180,
      }),
      f('primaryButton', 'interface', 'button', 'Main button', { example: 'Get a quote', required: true }),
      second(),
      f('photo', 'fact', 'photo', 'Photo'),
      f('facts.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('facts.*.label', 'marketing', 'text', 'Figure label', { example: 'Starting price', required: true, max: 40 }),
    ],
  },
  trust: {
    lists: { figures: { min: 0, max: 4, itemLabel: 'Figure' }, badges: { min: 0, max: 6, itemLabel: 'Badge' }, logos: { min: 0, max: 8, itemLabel: 'Logo' } },
    fields: [
      heading('Why people choose us', false),
      f('figures.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('figures.*.label', 'marketing', 'text', 'Figure label', { example: 'Years in business', required: true, max: 40 }),
      f('badges.*.icon', 'interface', 'icon', 'Icon', { example: 'badge-check' }),
      f('badges.*.text', 'fact', 'text', 'Badge', { hint: 'One thing people can trust you for', required: true, max: 60 }),
      f('logos.*', 'fact', 'photo', 'Logo', { required: true }),
    ],
  },
  offers: {
    lists: { items: { min: 1, max: 40, itemLabel: 'Item' }, 'items.*.tags': { min: 0, max: 3, itemLabel: 'Tag' } },
    fields: [
      heading('What we offer'),
      intro('Everything we do, with prices.'),
      f('items.*.name', 'fact', 'text', 'Name', { hint: 'Name of the service or dish', required: true, max: 60 }),
      f('items.*.description', 'marketing', 'long', 'Short line about it', { example: 'A short line about it.', max: 140 }),
      f('items.*.price', 'fact', 'price', 'Price'),
      f('items.*.photo', 'fact', 'photo', 'Photo'),
      f('items.*.tags.*', 'fact', 'text', 'Tag', { hint: 'A label for this item', required: true, max: 24 }),
      f('items.*.group', 'fact', 'text', 'Group', { hint: 'Category, such as Starters', max: 40 }),
      f('items.*.highlighted', 'interface', 'boolean', 'Highlight this item', { example: 'false' }),
      f('footnote', 'marketing', 'text', 'Footnote', { example: 'Prices include tax.', max: 140 }),
      f('cta', 'interface', 'button', 'Button', { example: 'Ask us' }),
    ],
  },
  about: {
    lists: {
      paragraphs: { min: 1, max: 3, itemLabel: 'Paragraph' },
      figures: { min: 0, max: 4, itemLabel: 'Figure' },
      values: { min: 0, max: 4, itemLabel: 'Value' },
      team: { min: 0, max: 8, itemLabel: 'Person' },
      badges: { min: 0, max: 6, itemLabel: 'Badge' },
    },
    fields: [
      heading('Who we are'),
      f('paragraphs.*', 'marketing', 'long', 'Paragraph', { example: 'We started with one van and a promise.', required: true, max: 400 }),
      f('photo', 'fact', 'photo', 'Photo'),
      f('pullQuote.text', 'marketing', 'long', 'Quotation', { example: 'We treat every home as if it were our own.', max: 200 }),
      f('pullQuote.attribution', 'fact', 'text', 'Who said it', { hint: 'Name', max: 60 }),
      f('figures.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('figures.*.label', 'marketing', 'text', 'Figure label', { example: 'Years in business', required: true, max: 40 }),
      f('values.*.title', 'marketing', 'text', 'Value', { example: 'On time, every time', required: true, max: 40 }),
      f('values.*.text', 'marketing', 'long', 'About the value', { example: 'We say when we will arrive, and we arrive then.', max: 140 }),
      f('team.*.name', 'fact', 'text', 'Name', { hint: 'Full name', required: true, max: 60 }),
      f('team.*.role', 'fact', 'text', 'Role', { hint: 'Job title', required: true, max: 40 }),
      f('team.*.photo', 'fact', 'photo', 'Photo'),
      f('team.*.bio', 'marketing', 'long', 'A line about the person', { example: 'A line about the person.', max: 200 }),
      f('badges.*', 'fact', 'text', 'Badge', { hint: 'One thing people can trust you for', required: true, max: 40 }),
    ],
  },
  process: {
    lists: { steps: { min: 2, max: 6, itemLabel: 'Step' } },
    fields: [
      heading('How it works'),
      intro('Three steps, and it is done.'),
      f('steps.*.title', 'marketing', 'text', 'Step title', { example: 'Tell us what you need', required: true, max: 50 }),
      f('steps.*.text', 'marketing', 'long', 'About the step', { example: 'Send a message or call. We answer the same day.', required: true, max: 200 }),
      f('steps.*.icon', 'interface', 'icon', 'Icon', { example: 'phone' }),
      f('cta', 'interface', 'button', 'Button', { example: 'Get a quote' }),
    ],
  },
  features: {
    lists: { items: { min: 3, max: 12, itemLabel: 'Item' } },
    fields: [
      heading('What you get'),
      intro('Every job includes all of this.'),
      f('items.*.icon', 'interface', 'icon', 'Icon', { example: 'check' }),
      f('items.*.title', 'fact', 'text', 'Title', { hint: 'One thing that is included', required: true, max: 60 }),
      f('items.*.text', 'fact', 'long', 'About it', { hint: 'A line about it', max: 180 }),
      f('cta', 'interface', 'button', 'Button', { example: 'Ask us' }),
    ],
  },
  gallery: {
    lists: { photos: { min: 2, max: 24, itemLabel: 'Photo' } },
    fields: [heading('Our work', false), f('photos.*', 'fact', 'photo', 'Photo', { required: true })],
  },
  pricing: {
    lists: { plans: { min: 2, max: 4, itemLabel: 'Plan' }, 'plans.*.features': { min: 0, max: 10, itemLabel: 'Included' } },
    fields: [
      heading('Simple prices'),
      intro('Pick what suits you. Every price is confirmed before we start.'),
      f('note', 'marketing', 'long', 'Note under the prices', { example: 'Every price is confirmed before we start.', max: 200 }),
      f('plans.*.name', 'fact', 'text', 'Plan name', { hint: 'Name of the plan', required: true, max: 40 }),
      f('plans.*.price', 'fact', 'price', 'Price', { required: true }),
      f('plans.*.period', 'fact', 'text', 'Per', { hint: 'What a price is for', max: 20 }),
      f('plans.*.text', 'marketing', 'long', 'About the plan', { example: 'A line about the plan.', max: 140 }),
      f('plans.*.features.*', 'fact', 'text', 'Included', { hint: 'One thing the plan includes', required: true, max: 80 }),
      f('plans.*.highlighted', 'interface', 'boolean', 'Highlight this plan', { example: 'false' }),
      f('plans.*.cta', 'interface', 'button', 'Button', { example: 'Choose' }),
    ],
  },
  reviews: {
    lists: { reviews: { min: 2, max: 24, itemLabel: 'Review' } },
    fields: [
      heading('What customers say', false),
      f('source.platform', 'fact', 'text', 'Where the reviews are from', { hint: 'The site your reviews are on', max: 30 }),
      f('source.url', 'fact', 'url', 'Link to them', { hint: 'https://', max: 300 }),
      f('source.rating', 'fact', 'text', 'Rating', { hint: 'A rating', max: 8 }),
      f('reviews.*.quote', 'fact', 'long', 'Review', { hint: 'What the customer wrote', required: true, max: 600 }),
      f('reviews.*.name', 'fact', 'text', 'Name', { hint: 'First name', required: true, max: 60 }),
      f('reviews.*.context', 'fact', 'text', 'A few words about the customer', { hint: 'Their situation or the job, in a few words', max: 60 }),
      f('reviews.*.date', 'fact', 'text', 'When', { hint: 'Month and year', max: 16 }),
    ],
  },
  location: {
    lists: { areas: { min: 0, max: 16, itemLabel: 'Area' } },
    fields: [
      heading('Find us', false),
      f('showAddress', 'interface', 'boolean', 'Show the address', { example: 'true' }),
      f('showHours', 'interface', 'boolean', 'Show the hours', { example: 'true' }),
      f('areas.*', 'fact', 'text', 'Area', { hint: 'One town or region', required: true, max: 40 }),
      f('note', 'marketing', 'long', 'Note', { example: 'Free parking behind the building.', max: 160 }),
      f('directionsUrl', 'fact', 'url', 'Link for directions', { hint: 'https://', max: 300 }),
    ],
  },
  faq: {
    lists: { items: { min: 3, max: 12, itemLabel: 'Question' } },
    fields: [
      heading('Questions people ask us'),
      f('items.*.question', 'fact', 'text', 'Question', { hint: 'A question customers often ask', required: true, max: 120 }),
      f('items.*.answer', 'fact', 'long', 'Answer', { hint: 'Your answer', required: true, max: 600 }),
    ],
  },
  cta: {
    lists: {},
    fields: [
      f('heading', 'marketing', 'text', 'Heading', { example: 'Ready when you are.', required: true, max: 90 }),
      f('text', 'marketing', 'long', 'Sentence under the heading', { example: 'Tell us what you need today.', max: 160 }),
      f('button', 'interface', 'button', 'Button', { example: 'Get a quote', required: true }),
      second(),
      f('photo', 'fact', 'photo', 'Photo'),
    ],
  },
  contact: {
    lists: { steps: { min: 0, max: 3, itemLabel: 'Step' } },
    fields: [
      heading('Get in touch'),
      intro('Tell us what you need. We reply within one business day.'),
      f('fields.phone', 'interface', 'boolean', 'Ask for a phone number', { example: 'true' }),
      f('fields.service', 'interface', 'boolean', 'Ask which service they want', { example: 'true' }),
      f('fields.date', 'interface', 'boolean', 'Ask for a date', { example: 'false' }),
      f('fields.time', 'interface', 'boolean', 'Ask for a time', { example: 'false' }),
      f('fields.partySize', 'interface', 'boolean', 'Ask how many people', { example: 'false' }),
      f('fields.message', 'interface', 'boolean', 'Ask for a message', { example: 'true', required: true }),
      f('steps.*.title', 'marketing', 'text', 'Step title', { example: 'Write to us', max: 50 }),
      f('steps.*.text', 'marketing', 'long', 'About the step', { example: 'Tell us what you need.', max: 200 }),
      f('successText', 'interface', 'long', 'Message after sending', {
        example: "Thanks. We'll be in touch soon.", max: 200,
      }),
    ],
  },
  footer: {
    lists: { links: { min: 0, max: 12, itemLabel: 'Link' }, legalLinks: { min: 0, max: 3, itemLabel: 'Link' } },
    fields: [
      f('tagline', 'marketing', 'text', 'Tagline', { example: 'Done well, every time.', max: 80 }),
      f('links.*.label', 'interface', 'text', 'Link text', { example: 'Services', required: true, max: 30 }),
      f('links.*.target', 'interface', 'target', 'Where the link goes', { example: '#offers', required: true, max: 120 }),
      f('copyrightName', 'fact', 'text', 'Name in the copyright line', { hint: 'Trading name, if different', max: 60 }),
      f('legalLinks.*.label', 'interface', 'text', 'Link text', { example: 'Privacy', required: true, max: 30 }),
      f('legalLinks.*.url', 'fact', 'url', 'Where the link goes', { hint: 'https://', required: true, max: 300 }),
    ],
  },
};
```

### B.3 Validation

`src/site/spec/validate.ts`.

```ts
import type { Content, Price } from './content';
import { isBlank, type Design } from './design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from './schema';

export type IssueCode = 'REQUIRED' | 'TOO_LONG' | 'TOO_MANY' | 'TOO_FEW' | 'BAD_FORMAT' | 'EXAMPLE_FACT';

export interface ContentIssue {
  /** The section's id, or "site". */
  sectionId: string;
  /** Where the problem is, as the form knows it: "items.0.question". */
  path: string;
  code: IssueCode;
  message: string;
}

const empty = (value: unknown): boolean => value === undefined || value === null || value === '';
const issue = (sectionId: string, path: string, code: IssueCode, message: string): ContentIssue => ({ sectionId, path, code, message });

/** Every place a rule reaches inside a value: one for a plain field, one per item for "items.*.name". */
export function expand(root: unknown, path: string, where = ''): { where: string; value: unknown }[] {
  if (path === '') return [{ where, value: root }];
  const [head, ...rest] = path.split('.');
  const restPath = rest.join('.');
  if (head === '*') return Array.isArray(root) ? root.flatMap((item, i) => expand(item, restPath, `${where}.${i}`)) : [];
  if (typeof root !== 'object' || root === null) return [];
  return expand((root as Record<string, unknown>)[head!], restPath, where ? `${where}.${head}` : head);
}

/**
 * Where a link may go: a section of the page, a phone number, an email address or a web address.
 * A link is written with its target as it is, so only these may pass. A browser drops tabs and line breaks before it
 * reads a scheme, so each one must *start* with what it is: "#", "tel:", "mailto:", "http://" or "https://".
 * An email address and a web address hold no whitespace, and none of the characters no link may hold.
 */
const TARGET_RE = /^(#[a-z0-9-]{1,24}|tel:\+?[0-9 ().-]{5,25}|mailto:[^\s@"<>`\\]+@[^\s@"<>`\\]+\.[^\s@"<>`\\]+|https?:\/\/[^\s"<>`\\]{4,})$/;
const MONEY_RE = /^\d{1,6}(\.\d{2})?$/;

/**
 * Characters no link can hold: a double quote, an angle bracket, a backtick and a backslash. A link is written with
 * its target as it is, and these would end an attribute, open a tag or start an escape where it is written. No target
 * a business needs holds one of them.
 */
const NOT_IN_A_LINK_RE = /["<>`\\]/;

/**
 * An email address: one address, and no more. A local part, one `@`, and a domain of at least two parts.
 * A part holds no whitespace, no dot, and none of the characters no link can hold, nor a comma or a semicolon, which
 * separate the addresses in a list. So there is one `@` and a dot after it, no part is empty ("northside..com" is no
 * address), and no second address hides in the field.
 * `site.email` is the address every enquiry of a client site is sent to, so a typo there fails every enquiry. It is
 * held to more than the `mailto:` target of a button, which only has to be safe to write into a link.
 * An address also holds no colon, so `mailto:` in front of one is not taken for one, and no character a reader cannot
 * see, before it, inside it or after it. `\s` is not enough for that: it names five C0 controls and no C1 control. So
 * the rule refuses, wherever one stands: the set `INVISIBLE_RE` of design.ts names (a zero-width space, a soft hyphen, a
 * variation selector and the others); every C0 or C1 control (U+0000 to U+001F, U+007F to U+009F); and U+034F, the
 * Hangul fillers U+115F, U+1160, U+3164 and U+FFA0 and the blank Braille pattern U+2800. `isBlank` counts the
 * characters of `INVISIBLE_RE` as nothing, and none of the others, before the rule is asked. The pattern is written
 * once more in `check-site.mjs` of the plan (K.2), and a test reads both and holds them equal.
 */
const EMAIL_RE = /^(?!.*[:\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u034F\u115F\u1160\u3164\uFFA0\u2800])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;

/**
 * A web address: it starts with http:// or https://, names a host, and has no spaces in it and none of the characters
 * no link can hold.
 * A link is written with the address as it is, so only this may pass. A browser drops tabs and line breaks before it
 * reads a scheme, so `java\tscript:` is script: that is why the address must *start* with a scheme that is safe.
 */
function isWebAddress(text: string): boolean {
  if (NOT_IN_A_LINK_RE.test(text)) return false;
  if (!/^https?:\/\/\S+$/i.test(text)) return false;
  try {
    return new URL(text).host !== '';
  } catch {
    return false;
  }
}

function checkField(sectionId: string, root: unknown, rule: FieldRule, out: ContentIssue[]): void {
  const label = rule.label;
  // A required switch that is not set is reported where it belongs, also when the object that should hold it is not
  // there at all: then the rule reaches no place. A switch inside the items of a list is never reported for a list
  // that has no items; the list has its own rule.
  if (rule.type === 'boolean' && rule.required && !rule.path.includes('*') && expand(root, rule.path).length === 0) {
    out.push(issue(sectionId, rule.path, 'REQUIRED', `${label} is needed.`));
    return;
  }
  for (const { where, value } of expand(root, rule.path)) {
    switch (rule.type) {
      case 'boolean':
        // A switch is set only when it is true or false. Anything else that is there is a value of the wrong kind,
        // which the server refuses: the form only makes true or false.
        if (value === undefined || value === null) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
        } else if (typeof value !== 'boolean') {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is yes or no.`));
        }
        break;

      case 'photo': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        // The form only makes an object. Anything else is not a missing photo, which a draft may keep, but a value
        // of the wrong kind, which the server refuses.
        if (typeof value !== 'object' || Array.isArray(value)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a photo.`));
          break;
        }
        const photo = value as Record<string, unknown>;
        // The id is checked as every text is: isBlank decides that an id of only spaces, or of only characters a
        // reader cannot see, counts as nothing.
        if (typeof photo.photoId !== 'string' || isBlank(photo.photoId)) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
        else if (typeof photo.alt !== 'string' || isBlank(photo.alt)) {
          out.push(issue(sectionId, where, 'REQUIRED', `${label} needs a description for people who cannot see it.`));
        }
        break;
      }

      case 'button': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        const button = value as Record<string, unknown>;
        // The words on the button are trimmed first, as every text is, and isBlank decides that a label of only
        // characters a reader cannot see has no words on it.
        const text = typeof button.label === 'string' ? button.label.trim() : '';
        if (!text || isBlank(text)) out.push(issue(sectionId, where, 'REQUIRED', `${label} needs words on it.`));
        else if (text.length > 24) out.push(issue(sectionId, where, 'TOO_LONG', `${label} is at most 24 characters.`));
        if (typeof button.target !== 'string' || !TARGET_RE.test(button.target)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} can point to a section, a phone number, an email address or a web address.`));
        }
        break;
      }

      case 'price': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        const price = value as Price;
        const money = (n: unknown): n is string => typeof n === 'string' && MONEY_RE.test(n);
        const good =
          (price.kind === 'fixed' && money(price.amount)) ||
          (price.kind === 'from' && money(price.amount)) ||
          (price.kind === 'range' && money(price.low) && money(price.high)) ||
          price.kind === 'quote';
        if (!good) out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a number, or "priced on request".`));
        break;
      }

      case 'icon':
        if (!empty(value) && typeof value !== 'string') out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is an icon.`));
        break;

      default: {
        // text, long, url, target and email. Trimmed first, so that a value of only spaces counts as nothing. A value
        // of only characters a reader cannot see counts as nothing too: isBlank decides. From here on the text is as it
        // was typed, with the spaces around it gone.
        const text = typeof value === 'string' ? value.trim() : value;
        if (empty(text) || (typeof text === 'string' && isBlank(text))) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        if (typeof text !== 'string') {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is text.`));
          break;
        }
        if (rule.max && text.length > rule.max) out.push(issue(sectionId, where, 'TOO_LONG', `${label} is at most ${rule.max} characters.`));
        if (rule.kind === 'fact' && rule.hint && text === rule.hint) {
          out.push(issue(sectionId, where, 'EXAMPLE_FACT', `${label} still shows the hint. Type the real one, or leave it empty.`));
        } else if (rule.type === 'url' && !isWebAddress(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a full web address, starting with http:// or https://.`));
        } else if (rule.type === 'target' && !TARGET_RE.test(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} can point to a section, a phone number, an email address or a web address.`));
        } else if (rule.type === 'email' && !EMAIL_RE.test(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is one email address.`));
        }
      }
    }
  }
}

function checkLists(sectionId: string, root: unknown, lists: Record<string, ListRule>, out: ContentIssue[]): void {
  for (const [key, rule] of Object.entries(lists)) {
    for (const { where, value } of expand(root, key)) {
      const count = Array.isArray(value) ? value.length : 0;
      const name = rule.itemLabel ?? 'Item';
      if (count < rule.min) {
        // How many are still needed, and the word for that number: "2 more questions", "1 more question", "3 questions".
        const missing = rule.min - count;
        const item = name.toLowerCase();
        out.push(issue(sectionId, where, 'TOO_FEW', `Add at least ${missing} ${count === 0 ? '' : 'more '}${missing === 1 ? item : `${item}s`}.`));
      }
      if (count > rule.max) out.push(issue(sectionId, where, 'TOO_MANY', `${name}s are at most ${rule.max}.`));
    }
  }
}

/** Everything that stops a design from being sent. An empty list means the wording is complete. */
export function validateContent(content: Content, design: Design): ContentIssue[] {
  const out: ContentIssue[] = [];
  for (const field of SITE_RULES) checkField('site', content.site, field, out);
  checkLists('site', content.site, SITE_LISTS, out);
  for (const section of design.sections) {
    const rules = SECTION_RULES[section.type];
    const value = content.sections[section.id] ?? {};
    for (const field of rules.fields) checkField(section.id, value, field, out);
    checkLists(section.id, value, rules.lists, out);
  }
  return out;
}

/** A design can be sent only when nothing is wrong with its wording. */
export const isBlocking = (issues: ContentIssue[]): boolean => issues.length > 0;
```

### B.4 Marking examples

`src/site/spec/samples.ts`.

```ts
import type { Content } from './content';
import type { Design } from './design';
import { SECTION_RULES, SITE_RULES } from './schema';
import { expand } from './validate';

export interface SampleMark {
  sectionId: string;
  path: string;
  /** The example wording that is still showing. */
  text: string;
}

/** The marketing lines that still show their example. Facts and interface text are never listed. */
export function sampleMarks(content: Content, examples: Content, design: Design): SampleMark[] {
  const marks: SampleMark[] = [];
  const compare = (sectionId: string, mine: unknown, theirs: unknown, rules: typeof SITE_RULES): void => {
    for (const rule of rules) {
      if (rule.kind !== 'marketing') continue;
      const old = new Map(expand(theirs, rule.path).map((p) => [p.where, p.value]));
      for (const { where, value } of expand(mine, rule.path)) {
        if (typeof value === 'string' && value && value === old.get(where)) marks.push({ sectionId, path: where, text: value });
      }
    }
  };
  compare('site', content.site, examples.site, SITE_RULES);
  for (const section of design.sections) {
    compare(section.id, content.sections[section.id] ?? {}, examples.sections[section.id] ?? {}, SECTION_RULES[section.type].fields);
  }
  return marks;
}
```

### B.5 Wording for a test or a blank design

`src/site/spec/fixtures.ts`. It fills every field from the rules, so tests, the gallery and the sweep never write content by hand. What it builds has nothing wrong with it in the validation of B.3, in every size, and no size goes past the limit of a rule. The `long` size fills a rule up to its limit: every text field, every address and every list is as long as its rule allows, except the business name, which every size but `special` gives as `Northside Home Services`, so that a test can name it. The `many` size gives each list as many items as it holds, and keeps the wording of the `default` size. The `min` size gives only what is required. Its fifth size, `special`, puts into every text the characters that end a string, a template literal, a script or a tag, as many as the limit of its rule has room for. The email address is not a text: the rule of B.3 holds it to one address, which refuses all of these characters but `${`, so the `special` size gives it the same address as the `default` size. A test that writes what a visitor typed into a file runs on it (Task 1.11): on wording that holds none of these characters, such a test cannot show that a value is written as code.

```ts
import type { Content, ContentOf, SiteContent } from './content';
import type { Design, SectionType } from './design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from './schema';

export type FixtureSize = 'default' | 'long' | 'min' | 'many' | 'special';

/**
 * A text of exactly `chars` characters: words of lowercase letters and a digit, one space between them, and a letter
 * where the cut falls on a space. A word has five characters or more, so one word for every five asked for is always
 * enough. The validation of B.3 trims a text before it measures it, so the text never ends with a space.
 */
const words = (chars: number): string => Array.from({ length: Math.ceil(chars / 5) }, (_, i) => `word${i}`).join(' ').slice(0, chars).replace(/ $/, 'x');

/**
 * The wording of the "special" size. Every text holds the characters that end a string, a template literal, a script
 * or a tag where a typed value is written: a double quote, a backslash, a line break, a backtick, "${", "<b>" and
 * "</script>". All seven are within its first 18 characters, so every text whose rule has room for 18 characters holds
 * them all. A shorter text, such as a figure or a rating, holds as many as fit.
 */
const SPECIAL = '"<b>\n`\\${</script> and the words go on from here, one word after another, as long as the rule allows';
const special = (max = 120): string => SPECIAL.slice(0, max);

/** A fact's value: "Test figure 0", or "Test 0" where the rule's limit has no room for the label. Never too long. */
const factValue = (rule: FieldRule, index: number): string => {
  const withLabel = `Test ${rule.label.toLowerCase()} ${index}`;
  return withLabel.length <= (rule.max ?? Infinity) ? withLabel : `Test ${index}`.slice(0, rule.max);
};

const PRICE_FIXTURES: unknown[] = [
  { kind: 'fixed', amount: '45' }, { kind: 'range', low: '125', high: '175' }, { kind: 'from', amount: '75' }, { kind: 'quote' },
];
const ICON_FIXTURES = ['check', 'star', 'clock', 'phone', 'mail', 'leaf'];

function valueFor(rule: FieldRule, size: FixtureSize, index: number): unknown {
  const optional = rule.required !== true;
  const skip = size === 'min' && optional;
  const long = (max = 120): string => words(max);
  switch (rule.type) {
    case 'photo':
      return skip ? undefined : { photoId: `p-${rule.path.replace(/[^a-z0-9]+/g, '-')}-${index}`, alt: `A test photo for ${rule.label.toLowerCase()}` };
    case 'boolean':
      return rule.example !== 'false';
    case 'button':
      // The words on a button are at most 24 characters, as B.3 checks. The long size fills them, as it fills a text.
      return skip ? undefined : { label: size === 'special' ? special(24) : size === 'long' ? long(24) : (rule.example ?? 'Go'), target: '#contact' };
    case 'price':
      return skip ? undefined : PRICE_FIXTURES[index % PRICE_FIXTURES.length];
    case 'icon':
      return skip ? undefined : ICON_FIXTURES[index % ICON_FIXTURES.length];
    case 'url':
      if (skip) return undefined;
      // An address that passes the rule of B.3. "https://example.com/" is 20 characters, so the long size uses what is left.
      return size === 'long' ? `https://example.com/${long((rule.max ?? 140) - 20).replaceAll(' ', '-')}` : `https://example.com/${index}`;
    case 'target':
      if (skip) return undefined;
      // A target that passes the rule of B.3. "https://example.com/" is 20 characters, so the long size uses what is left.
      return size === 'long' ? `https://example.com/${long((rule.max ?? 140) - 20).replaceAll(' ', '-')}` : (rule.example ?? '#contact');
    case 'email':
      if (skip) return undefined;
      // An address that passes the rule of B.3. "@northside.example" is 18 characters, so the long size uses what is left.
      return size === 'long' ? `${long((rule.max ?? 140) - 18).replaceAll(' ', '-')}@northside.example` : 'hello@northside.example';
    default:
      if (skip) return undefined;
      if (size === 'long') return long(rule.max);
      if (size === 'special') return special(rule.max);
      return rule.kind === 'fact' ? factValue(rule, index) : (rule.example ?? `Example ${rule.label.toLowerCase()}`);
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  if (value === undefined) return;
  const [head, ...rest] = path.split('.');
  if (rest.length === 0) {
    target[head!] = value;
    return;
  }
  const next = (target[head!] ??= {}) as Record<string, unknown>;
  setPath(next, rest.join('.'), value);
}

/** How many items a list has: only what is needed, three where it may, or as many as it holds. The special size is about wording, so it has three where it may. */
const howMany = (rule: ListRule, size: FixtureSize): number =>
  size === 'min' ? rule.min : size === 'long' || size === 'many' ? Math.min(rule.max, 40) : Math.min(Math.max(rule.min, 3), rule.max);

function build(rules: FieldRule[], lists: Record<string, ListRule>, size: FixtureSize): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  // Lists on the section itself, such as "items". "items.*." is the prefix. What follows names the field.
  for (const [key, rule] of Object.entries(lists)) {
    if (key.includes('.*.')) continue;
    const off = key.length + 3;
    const itemRule = rules.find((r) => r.path === `${key}.*`);
    const itemFields = rules.filter((r) => r.path.startsWith(`${key}.*.`) && !r.path.slice(off).includes('.'));
    out[key] = Array.from({ length: howMany(rule, size) }, (_, i) => {
      if (itemRule) return valueFor(itemRule, size, i);
      const item: Record<string, unknown> = {};
      for (const field of itemFields) item[field.path.slice(off)] = valueFor(field, size, i);
      return item;
    });
  }
  // Lists inside items, such as "items.*.tags".
  for (const [key, rule] of Object.entries(lists)) {
    if (!key.includes('.*.')) continue;
    const [outer, inner] = key.split('.*.') as [string, string];
    const itemRule = rules.find((r) => r.path === `${key}.*`);
    for (const item of (out[outer] as Record<string, unknown>[] | undefined) ?? []) {
      if (itemRule) item[inner] = Array.from({ length: howMany(rule, size) }, (_, i) => valueFor(itemRule, size, i));
    }
  }
  for (const rule of rules) {
    if (rule.path.includes('*')) continue;
    setPath(out, rule.path, valueFor(rule, size, 0));
  }
  return out;
}

/**
 * Content for a design in one of five sizes: finished-looking, as long as the rules allow, only what is required, as
 * many items as a list holds, or the special wording, which holds the characters that end a string, a template
 * literal, a script or a tag.
 */
export function buildFixtureContent(design: Design, size: FixtureSize = 'default'): Content {
  const site = build(SITE_RULES, SITE_LISTS, size) as unknown as SiteContent;
  // Every size but the special one has the same business name, so that a test can name it.
  if (size !== 'special') site.businessName = 'Northside Home Services';
  const sections: Content['sections'] = {};
  for (const section of design.sections) {
    const { fields, lists } = SECTION_RULES[section.type];
    sections[section.id] = build(fields, lists, size) as ContentOf<SectionType>;
  }
  // A link to a section of the page must have a target (the joining rules of vision.md). The example of a link's target
  // names a section the design may not have, so a link whose target is no section of this design goes to the first
  // section inside the page.
  const inside = design.sections.find((section) => section.type !== 'header' && section.type !== 'footer');
  if (inside) {
    for (const content of Object.values(sections)) {
      for (const link of (content as { links?: { target?: string }[] }).links ?? []) {
        if (link.target?.startsWith('#') && !design.sections.some((section) => link.target === `#${section.id}`)) link.target = `#${inside.id}`;
      }
    }
  }
  return { site, sections };
}
```

The hero's photo has the id `p-photo-0`. `tests/fixtures/input.ts` names its renditions with that id. The logo has the id `p-logo-0`.

## Appendix C: Colour

### C.1 The maths

`src/site/tokens/colour.ts`.

```ts
// Colour maths: sRGB, OKLCH and WCAG contrast. Pure functions.

import { HEX_RE } from '../spec/design';

export interface RGB {
  r: number;
  g: number;
  b: number; // 0 to 255
}

export interface OKLCH {
  L: number; // 0 to 1
  C: number; // 0 to about 0.4
  H: number; // degrees, 0 to 360
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

/**
 * Whether a value is a colour `hexToRgb` reads: "#" and six hex digits, as a design writes one. A colour set holds no other.
 * The shape is the design format's own, so a colour set and a design cannot come to disagree about it.
 */
export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value);
}

export function rgbToHex({ r, g, b }: RGB): string {
  const part = (v: number): string => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

const toLinear = (c: number): number => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const toSrgb = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255;

export function rgbToOklab({ r, g, b }: RGB): { L: number; a: number; b: number } {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = 0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B;
  const m = 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B;
  const s = 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToRgb({ L, a, b }: { L: number; a: number; b: number }): RGB {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export function toLch(hex: string): OKLCH {
  const { L, a, b } = rgbToOklab(hexToRgb(hex));
  return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** Writes an OKLCH colour as hex. A colour outside the sRGB range keeps its lightness and hue, and loses chroma until it fits. */
export function fromLch({ L, C, H }: OKLCH): string {
  const rad = (H * Math.PI) / 180;
  const make = (chroma: number): RGB => oklabToRgb({ L, a: Math.cos(rad) * chroma, b: Math.sin(rad) * chroma });
  const fits = ({ r, g, b }: RGB): boolean => [r, g, b].every((v) => v >= -0.5 && v <= 255.5);
  let chroma = C;
  if (!fits(make(C))) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (fits(make(mid))) low = mid;
      else high = mid;
    }
    chroma = low;
  }
  return rgbToHex(make(chroma));
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Mixes two colours. 0 is all of `from`, 1 is all of `to`. */
export function mix(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex({ r: a.r + (b.r - a.r) * amount, g: a.g + (b.g - a.g) * amount, b: a.b + (b.b - a.b) * amount });
}
```

### C.2 The roles

`src/site/tokens/roles.ts`. A layout uses these names and nothing else.

| Role | Used for |
|---|---|
| `--bg`, `--surface`, `--tint` | The page, the cards, the pale band |
| `--ink`, `--body`, `--muted` | Headings, body text, labels, captions and the hint of a field |
| `--action`, `--action-hover`, `--on-action` | A filled button, its hover, and the text on it |
| `--action-text` | Accent text and links on the three light bands |
| `--action-light` | Accent text, links and icons on the dark bands |
| `--highlight`, `--on-highlight` | The one thing to notice, and the text on it |
| `--dark`, `--deeper`, `--on-dark`, `--on-dark-soft` | The dark band, the footer, their text and secondary text |
| `--line`, `--line-strong` | Hairlines, dividers. Decorative only |
| `--field`, `--input-border` | A form field's fill and border |
| `--error` | Error text and borders |
| `--scrim` | The dark overlay on a photo |

A filled button is identified by the text on it, so `--action` itself has no contrast pair against the bands. An outlined button uses `--input-border` on light bands and `--on-dark-soft` on dark bands, which both have pairs.

The text a visitor types is `--ink` on `--field`, and the hint of a field is `--muted` on `--field`, so those two pairs are checked. The hint is placeholder text, which a browser draws in its own grey unless a rule gives it a colour: D.3 gives it `--muted`. axe's `color-contrast` rule does not look at a placeholder, so `tests/unit/field-hint.test.ts` reads the hint from the stylesheets, on every band a field stands in, and holds it to this pair. An error message is small text, so `--error` is held to 4.5:1 on `--field` and on the three light bands, wherever a form stands. No stylesheet of this plan draws `--body` on `--field`, so it has no pair there. A role that a set leaves out, or that is not `#` and six hex digits on either side of a pair, fails every pair it is in, with a ratio of 0.

```ts
import { contrast, isHex } from './colour';

export const COLOUR_ROLES = [
  'bg', 'surface', 'tint', 'ink', 'body', 'muted', 'action', 'action-hover', 'on-action', 'action-text', 'action-light',
  'highlight', 'on-highlight', 'dark', 'deeper', 'on-dark', 'on-dark-soft', 'line', 'line-strong', 'field', 'input-border',
  'error', 'scrim',
] as const;
export type Role = (typeof COLOUR_ROLES)[number];
export type Roles = Record<Role, string>;

/** For every role, see-through steps such as --ink-15. */
export const ALPHA_STEPS = [5, 8, 15, 18, 24, 28, 30, 50, 70, 85, 90] as const;

export interface PairRule {
  fg: Role;
  bg: Role;
  min: number;
}

export interface PairResult extends PairRule {
  ratio: number;
  pass: boolean;
}

const LIGHT: Role[] = ['bg', 'surface', 'tint'];
const DARK: Role[] = ['dark', 'deeper'];
const on = (fg: Role, bgs: Role[], min: number): PairRule[] => bgs.map((bg) => ({ fg, bg, min }));

/**
 * Every pair that must pass. The results come back in this order.
 * The text a visitor types is --ink on the field fill, and the hint of a field is --muted on the field fill. An error
 * message is small text, so --error is held to 4.5:1 on the field fill and on every light ground a form can stand on.
 */
export const REQUIRED_PAIRS: PairRule[] = [
  ...on('ink', [...LIGHT, 'field'], 4.5),
  ...on('body', LIGHT, 4.5),
  ...on('muted', [...LIGHT, 'field'], 4.5),
  ...on('action-text', LIGHT, 4.5),
  { fg: 'on-action', bg: 'action', min: 4.5 },
  { fg: 'on-action', bg: 'action-hover', min: 4.5 },
  { fg: 'on-highlight', bg: 'highlight', min: 4.5 },
  ...on('on-dark', DARK, 4.5),
  ...on('on-dark-soft', DARK, 4.5),
  ...on('action-light', DARK, 4.5),
  ...on('input-border', [...LIGHT, 'field'], 3),
  ...on('error', [...LIGHT, 'field'], 4.5),
];

export function verifyColourSet(roles: Partial<Record<string, string>>): PairResult[] {
  return REQUIRED_PAIRS.map((rule) => {
    // A role that is missing, or is not "#rrggbb", cannot be read. Its pairs fail, with a ratio of 0 and never NaN.
    const fg = roles[rule.fg];
    const bg = roles[rule.bg];
    const ratio = isHex(fg) && isHex(bg) ? contrast(fg, bg) : 0;
    return { ...rule, ratio, pass: ratio >= rule.min };
  });
}

/**
 * The CSS variables for the see-through steps. Every step is written with two digits, so that a step is named one way:
 * { "--ink-05": "color-mix(in srgb, var(--ink) 5%, transparent)", "--ink-15": "color-mix(in srgb, var(--ink) 15%, transparent)" }.
 */
export function alphaSteps(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const role of COLOUR_ROLES) {
    for (const step of ALPHA_STEPS) out[`--${role}-${String(step).padStart(2, '0')}`] = `color-mix(in srgb, var(--${role}) ${step}%, transparent)`;
  }
  return out;
}
```

### C.3 Working out a colour set

`src/site/tokens/derive.ts`. This is the only place a colour is worked out.

The rules it follows:

- Lightness moves in steps of 0.02, and only lightness moves. The visitor's hue never changes.
- The tint band gives way before text does.
- A role that cannot pass by moving falls back to a neutral, and says so in `fallbacks`. No failing pair is ever returned.

```ts
import { contrast, fromLch, mix, toLch } from './colour';
import { verifyColourSet, type PairResult, type Role, type Roles } from './roles';

export interface ColourSetResult {
  roles: Roles;
  pairs: PairResult[];
  /** The roles that could not keep the visitor's hue and fell back to a neutral. */
  fallbacks: Role[];
}

export function deriveColourSet(input: { brand: string; highlight?: string; base: 'light' | 'dark' }): ColourSetResult {
  const brand = toLch(input.brand);
  const light = input.base === 'light';
  const chroma = Math.min(brand.C, 0.14);
  const hue = brand.C < 0.04 ? 250 : brand.H; // greys have no hue worth keeping
  const at = (L: number, C = chroma): string => fromLch({ L, C, H: hue });
  const fallbacks: Role[] = [];

  const roles: Roles = {
    bg: at(light ? 0.985 : 0.19, light ? Math.min(chroma, 0.012) : Math.min(chroma, 0.04)),
    surface: at(light ? 1 : 0.24, light ? 0 : Math.min(chroma, 0.04)),
    tint: at(light ? 0.945 : 0.29, Math.min(chroma, 0.07)),
    ink: at(light ? 0.27 : 0.97, light ? chroma : 0.01),
    body: at(light ? 0.42 : 0.88, light ? Math.min(chroma, 0.1) : 0.01),
    muted: at(light ? 0.52 : 0.76, light ? Math.min(chroma, 0.06) : 0.01),
    action: at(brand.L),
    'action-hover': input.brand,
    'on-action': '',
    'action-text': at(brand.L),
    'action-light': at(brand.L),
    highlight: input.highlight ?? fromLch({ L: 0.88, C: 0.17, H: 95 }),
    'on-highlight': '',
    dark: at(light ? 0.32 : 0.13, Math.min(chroma, 0.09)),
    deeper: at(light ? 0.24 : 0.09, Math.min(chroma, 0.08)),
    'on-dark': at(light ? 0.98 : 0.96, 0.01),
    'on-dark-soft': at(light ? 0.86 : 0.82, 0.01),
    line: '',
    'line-strong': '',
    field: light ? at(1, 0) : at(0.26, Math.min(chroma, 0.04)),
    'input-border': '',
    error: fromLch({ L: light ? 0.5 : 0.72, C: 0.19, H: 25 }),
    scrim: at(0.2, 0.04),
  };

  const lightBands = (): string[] => [roles.bg, roles.surface, roles.tint];
  const darkBands = (): string[] => [roles.dark, roles.deeper];
  const passes = (hex: string, grounds: string[], min: number): boolean => grounds.every((g) => contrast(hex, g) >= min);
  const move = (hex: string, direction: 1 | -1): string => {
    const c = toLch(hex);
    const L = c.L + direction * 0.02;
    return L < 0.03 || L > 0.99 ? hex : fromLch({ L, C: c.C, H: c.H });
  };
  /**
   * Steps a colour in one direction until it passes. Returns '' when nothing passes.
   * The hue and the chroma stay those of `start`. Every step is written as hex, which is rounded, so reading
   * them back from each step would let the hue bend a little more at every step.
   */
  const until = (start: string, direction: 1 | -1, ok: (hex: string) => boolean): string => {
    const from = toLch(start);
    let L = from.L;
    let hex = start;
    for (let i = 0; i < 60; i++) {
      if (ok(hex)) return hex;
      L += direction * 0.02;
      if (L < 0.03 || L > 0.99) break;
      hex = fromLch({ L, C: from.C, H: from.H });
    }
    return ok(hex) ? hex : '';
  };
  /** Changes one role in small steps until it passes. Falls back when nothing passes. */
  const settle = (role: Role, direction: 1 | -1, ok: (hex: string) => boolean, fallback: string): void => {
    const fixed = until(roles[role], direction, ok);
    if (!fixed) fallbacks.push(role);
    roles[role] = fixed || fallback;
  };
  const towardText = light ? -1 : 1; // the direction that makes text easier to read on the three bands

  // 1. Text on the three bands. If the tint band is too strong for text, it gives way first.
  for (let i = 0; i < 60 && ![roles.ink, roles.body, roles.muted].every((t) => passes(t, [roles.tint], 4.5)); i++) {
    const next = move(roles.tint, light ? 1 : -1);
    if (next === roles.tint) break;
    roles.tint = next;
  }
  const plainText = at(light ? 0.27 : 0.97, 0.01);
  const readable = (hex: string): boolean => passes(hex, lightBands(), 4.5);
  settle('ink', towardText, readable, plainText);
  settle('body', towardText, readable, plainText);
  settle('muted', towardText, readable, plainText);

  // 2. Accent text on the three bands, and accent text on the dark bands.
  settle('action-text', towardText, readable, roles.ink);
  settle('action-light', 1, (hex) => passes(hex, darkBands(), 4.5), roles['on-dark']);

  // 3. The action fill: text must be able to sit on it. Hover moves away from that text.
  const textFor = (fill: string): string => (contrast(roles['on-dark'], fill) >= contrast(roles.ink, fill) ? roles['on-dark'] : roles.ink);
  const fillOk = (fill: string): boolean => contrast(textFor(fill), fill) >= 4.5;
  let fill = roles.action;
  if (!fillOk(fill)) {
    // Dark text wants a lighter fill. Light text wants a darker one. Then the other way.
    const first = textFor(fill) === roles.ink ? 1 : -1;
    fill = until(fill, first, fillOk) || until(roles.action, first === 1 ? -1 : 1, fillOk) || at(0.5, 0.03);
    if (!fillOk(fill)) fallbacks.push('action');
  }
  roles.action = fill;
  roles['on-action'] = textFor(fill);
  const hover = move(fill, roles['on-action'] === roles.ink ? 1 : -1);
  roles['action-hover'] = contrast(roles['on-action'], hover) >= 4.5 ? hover : fill;

  // 4. The highlight: a light one with dark text. A dark highlight lightens until that works.
  const darkText = at(0.27, light ? chroma : 0.08);
  roles['on-highlight'] = contrast(roles['on-dark'], roles.highlight) > contrast(roles.ink, roles.highlight) ? roles['on-dark'] : roles.ink;
  if (contrast(roles['on-highlight'], roles.highlight) < 4.5) {
    const lighter = until(roles.highlight, 1, (hex) => contrast(darkText, hex) >= 4.5);
    roles.highlight = lighter || fromLch({ L: 0.88, C: 0.17, H: 95 });
    roles['on-highlight'] = darkText;
    if (!lighter) fallbacks.push('highlight');
  }

  // 5. Lines, the field border, the error colour and soft text on dark bands.
  roles.line = mix(roles.bg, roles.ink, 0.12);
  roles['line-strong'] = mix(roles.bg, roles.ink, 0.24);
  roles['input-border'] = roles.muted;
  settle('input-border', towardText, (hex) => passes(hex, [...lightBands(), roles.field], 3), roles.muted);
  settle('error', towardText, (hex) => passes(hex, [...lightBands(), roles.field], 4.5), roles.ink);
  settle('on-dark-soft', 1, (hex) => passes(hex, darkBands(), 4.5), roles['on-dark']);

  return { roles, pairs: verifyColourSet(roles), fallbacks };
}
```

### C.4 The presets

`src/site/tokens/presets/types.ts` and `src/site/tokens/presets/index.ts`. One file per preset.

```ts
// types.ts
import type { Role } from '../roles';

export interface ColourPreset {
  id: string; // kebab-case, never renamed
  name: string;
  brand: string;
  highlight?: string;
  /** Hand-tuned roles, for when a worked-out one cannot pass. */
  roles?: Partial<Record<Role, string>>;
  /** The base the hand-tuned roles were written for. A preset that gives `roles` gives this too. */
  base?: 'light' | 'dark';
}
```

```ts
// index.ts
import { deriveColourSet, type ColourSetResult } from '../derive';
import { verifyColourSet } from '../roles';
import type { ColourChoice } from '../../spec/design';
import type { ColourPreset } from './types';

const files = import.meta.glob('./*.ts', { eager: true }) as Record<string, { default: ColourPreset }>;

export const COLOUR_PRESETS: ColourPreset[] = Object.entries(files)
  .filter(([path]) => !path.endsWith('/index.ts') && !path.endsWith('/types.ts'))
  .map(([, mod]) => mod.default)
  .sort((a, b) => a.name.localeCompare(b.name));

export const getPreset = (id: string): ColourPreset | undefined => COLOUR_PRESETS.find((p) => p.id === id);

/** The full colour set for a design's choice. Nothing else works out colours. */
export function resolveColourSet(choice: ColourChoice, base: 'light' | 'dark'): ColourSetResult {
  const preset = 'preset' in choice ? getPreset(choice.preset) : undefined;
  const brand = preset?.brand ?? ('brand' in choice ? choice.brand : '#808080');
  const highlight = preset?.highlight ?? ('highlight' in choice ? choice.highlight : undefined);
  const derived = deriveColourSet({ brand, highlight, base });
  // The roles a preset writes by hand are for the base it says. On the other base the set is worked out.
  if (!preset?.roles || preset.base !== base) return derived;
  const roles = { ...derived.roles, ...preset.roles };
  return { roles, pairs: verifyColourSet(roles), fallbacks: derived.fallbacks };
}
```

One file for each colour set. Task 1.5 makes all ten, so that its presets test passes from then on. The first line of each block names the file. The table in Task 2.1 says which theme each set is the default for.

`teal-sun` lists all 23 roles. Sunlit is the kit's own look, as `vision.md` says, and a set worked out from the brand and the highlight is not the kit's. One role differs from the kit. The field border is `#76908a`, a little darker than the kit's `#7c9690`. The kit tries its border against the white form card only. This plan also asks for 3:1 on the tint band, where the kit's border gives 2.80:1. The darker border gives 3.28, 3.43, 3.03 and 3.43 on page, surface, tint and field. The roles are written for one base, which the preset says in `base`: `resolveColourSet` uses them on that base only, and on the other base works the set out from the brand and the highlight, as it does for a custom colour.

```ts
// teal-sun.ts
import type { ColourPreset } from './types';

export default {
  id: 'teal-sun',
  name: 'Teal and sun',
  brand: '#2ec4b6',
  highlight: '#f9d45c',
  base: 'light',
  // The kit's own scheme, with a field border that is darker than the kit's.
  roles: {
    bg: '#fbfaf7', surface: '#ffffff', tint: '#e6f4f0', ink: '#0a3a3e', body: '#2c5b5a', muted: '#556c6b',
    action: '#2ec4b6', 'action-hover': '#45d3c6', 'on-action': '#0a3a3e', 'action-text': '#0b7a6e',
    'action-light': '#6ee7db', highlight: '#f9d45c', 'on-highlight': '#0a3a3e', dark: '#0a3a3e',
    deeper: '#062a2d', 'on-dark': '#ffffff', 'on-dark-soft': '#c9dadb', line: '#e1e8e5',
    'line-strong': '#cbd8d4', field: '#ffffff', 'input-border': '#76908a', error: '#b3261e', scrim: '#062a2d',
  },
} satisfies ColourPreset;
```

```ts
// forest.ts
import type { ColourPreset } from './types';

export default {
  id: 'forest',
  name: 'Forest',
  brand: '#5bc48f',
  highlight: '#f9d45c',
} satisfies ColourPreset;
```

```ts
// slate-clay.ts
import type { ColourPreset } from './types';

export default {
  id: 'slate-clay',
  name: 'Slate and clay',
  brand: '#f49a7a',
  highlight: '#f9d45c',
} satisfies ColourPreset;
```

```ts
// ember.ts
import type { ColourPreset } from './types';

export default {
  id: 'ember',
  name: 'Ember',
  brand: '#ff6a3d',
  highlight: '#ffd166',
} satisfies ColourPreset;
```

```ts
// ocean.ts
import type { ColourPreset } from './types';

export default {
  id: 'ocean',
  name: 'Ocean',
  brand: '#2f6fed',
  highlight: '#fbbf24',
} satisfies ColourPreset;
```

```ts
// berry.ts
import type { ColourPreset } from './types';

export default {
  id: 'berry',
  name: 'Berry',
  brand: '#c02663',
  highlight: '#fde68a',
} satisfies ColourPreset;
```

```ts
// ink.ts
import type { ColourPreset } from './types';

export default {
  id: 'ink',
  name: 'Ink',
  brand: '#1f2937',
  highlight: '#f59e0b',
} satisfies ColourPreset;
```

```ts
// copper.ts
import type { ColourPreset } from './types';

export default {
  id: 'copper',
  name: 'Copper',
  brand: '#b45309',
  highlight: '#fde68a',
} satisfies ColourPreset;
```

```ts
// plum.ts
import type { ColourPreset } from './types';

export default {
  id: 'plum',
  name: 'Plum',
  brand: '#7c3aed',
  highlight: '#fde047',
} satisfies ColourPreset;
```

```ts
// olive.ts
import type { ColourPreset } from './types';

export default {
  id: 'olive',
  name: 'Olive',
  brand: '#6b9a2f',
  highlight: '#fcd34d',
} satisfies ColourPreset;
```

## Appendix D: Themes, fonts, icons, base styles and shared parts

### D.1 The base stylesheet

`src/site/themes/styles/base.css`. The reset, the bands, the type, focus, reveal and motion. It holds no colour except through tokens. Under reduced motion it holds the kit's four lines, in print it shows what reveal hid as the kit does, and `[hidden]` wins over any `display` a rule gives an element: a line the kit does not need, because each element it hides guards itself, and a page needs, because a layout may give a shut panel a display.

```css
/* Base: reset, bands, type, focus, reveal and motion. Every colour is a token set by the colour set. */

*, *::before, *::after { box-sizing: border-box; }
* { margin: 0; }
:root { --tap-min: 44px; }
html {
  -webkit-text-size-adjust: 100%;
  scroll-behavior: smooth;
  scroll-padding-top: 5.5rem;
}
img, svg, video { display: block; max-width: 100%; }
img { height: auto; }
button, input, select, textarea { font: inherit; color: inherit; }
button { padding: 0; background: none; border: 0; cursor: pointer; }
a { color: inherit; text-decoration: none; }
ul, ol { padding: 0; list-style: none; }
dl, dd { margin: 0; }

body {
  font-family: var(--font-body);
  font-size: var(--text-base);
  font-weight: var(--weight-body);
  line-height: var(--leading-normal);
  color: var(--body);
  background: var(--bg);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  overflow-wrap: break-word;
}

h1, h2, h3 {
  font-family: var(--font-display);
  font-weight: var(--weight-display);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-heading);
  text-transform: var(--heading-transform);
  color: var(--ink);
  font-optical-sizing: auto;
  overflow-wrap: break-word;
}
h1 { font-size: var(--text-3xl); text-wrap: balance; }
h2 { font-size: var(--text-2xl); text-wrap: balance; }
h3 { font-size: var(--text-xl); }

::selection { background: var(--highlight); color: var(--on-highlight); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
/* A card on the dark band is drawn on a page band, and D.3 gives it the ring of a page band. */
.ui-band-dark :focus-visible { outline-color: var(--action-light); }

.ui-container { width: 100%; max-width: var(--container); margin-inline: auto; padding-inline: var(--gutter); }
main > section { padding-block: var(--space-section); }

.ui-band-page { background: var(--bg); }
.ui-band-surface { background: var(--surface); }
.ui-band-tint { background: var(--tint); }
/* The dark band draws its own text and its headings in the roles of the dark bands, which the verifier holds there
   only. A card on it is drawn on --card-bg, a role of the page bands, and D.3 gives what the card holds their colours. */
.ui-band-dark { background: var(--dark); color: var(--on-dark-soft); }
.ui-band-dark h1, .ui-band-dark h2, .ui-band-dark h3 { color: var(--on-dark); }
footer.ui-band-dark { background: var(--deeper); }

/* A skip link that appears when it is focused. */
.ui-skip-link {
  position: absolute;
  left: var(--gutter);
  top: -100px;
  z-index: 100;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-md);
  background: var(--action);
  color: var(--on-action);
  font-weight: var(--weight-bold);
}
.ui-skip-link:focus { top: 0.75rem; }

/* Reveal. Nothing is hidden unless JavaScript added the class "js". */
.js [data-reveal] {
  opacity: 0;
  translate: 0 var(--reveal-distance);
  transition: opacity var(--reveal-time) var(--ease-out), translate var(--reveal-time) var(--ease-out);
}
.js [data-reveal].is-in { opacity: 1; translate: 0 0; }

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .js [data-reveal] { opacity: 1; translate: none; transition: none; }
  /* The kit's four lines (the starter's styles.css, 1260 to 1265). An animation that loops runs once, and a transition waits for nothing. */
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    transition-delay: 0ms !important;
  }
}

/* In print, what reveal hid is on the page, as the kit shows it: a page is printed from the top, and reveal has not reached what the visitor never scrolled to. */
@media print {
  .ui-skip-link, [data-nav-toggle], [data-action-bar] { display: none !important; }
  .js [data-reveal] { opacity: 1 !important; translate: none !important; }
}

/* The attribute hidden wins over any display a rule gives an element, such as the shut panel of a menu. A browser's own rule for hidden loses to any rule of a stylesheet. The kit has no such line: it guards each element that hides itself. */
[hidden] { display: none !important; }
```

### D.2 Style tokens, fonts and the Sunlit theme

A theme is one TypeScript file and one stylesheet. The stylesheet holds one block, `[data-theme="<id>"] { … }`, which sets every style token, and may then add rules that style the shared parts (`.ui-…`). It never sets a colour role and never touches a layout.

`src/site/themes/tokens.ts` names the tokens. A theme that leaves one out does not validate.

```ts
/** Everything a theme must set. Colours are not here: they come from the colour set. */
export const STYLE_TOKENS = [
  'font-display', 'font-body', 'weight-display', 'weight-body', 'weight-medium', 'weight-bold',
  'tracking-heading', 'tracking-wide', 'heading-transform', 'eyebrow-transform',
  'text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl',
  'leading-tight', 'leading-snug', 'leading-normal',
  'container', 'gutter', 'space-section', 'space-content', 'space-gap', 'pad-card', 'pad-item', 'pad-btn-y', 'pad-btn-x',
  'radius-sm', 'radius-md', 'radius-lg', 'radius-pill', 'btn-radius', 'btn-border-w', 'btn-weight', 'btn-transform',
  'border-w', 'border-style', 'shadow-sm', 'shadow-md', 'shadow-lg', 'shadow-card', 'shadow-hover',
  'card-hover-lift', 'card-hover-border', 'card-radius', 'card-bg', 'card-border',
  'eyebrow-color', 'chip-radius', 'chip-border', 'field-radius', 'field-pad', 'header-bg', 'header-ink',
  'reveal-distance', 'reveal-time', 'ease-out',
] as const;
```

`src/site/themes/types.ts`:

```ts
export interface Theme {
  id: string; // kebab-case, never renamed
  name: string;
  base: 'light' | 'dark';
  fonts: { display: string; body: string }; // ids in FONTS
  colours: { preset: string };
  /** What makes the theme visibly different. It must match the stylesheet. */
  traits: {
    corners: 'sharp' | 'round' | 'pill';
    depth: 'flat' | 'soft' | 'hard';
    motion: 'none' | 'calm' | 'lively';
    headings: 'sentence' | 'upper';
  };
  /** The stylesheet's text. */
  css: string;
}
```

`src/site/themes/index.ts`:

```ts
import { FONTS } from '../fonts';
import { getPreset } from '../tokens/presets';
import { COLOUR_ROLES } from '../tokens/roles';
import { STYLE_TOKENS } from './tokens';
import type { Theme } from './types';

const ORDER = ['sunlit', 'warm', 'clean-modern', 'luxury', 'bold', 'playful', 'nature', 'retro', 'corporate', 'creative'];

const files = import.meta.glob(['./*.ts', '!./index.ts', '!./types.ts', '!./tokens.ts'], { eager: true }) as Record<
  string,
  { default: Theme }
>;

export const THEMES: Theme[] = Object.values(files)
  .map((mod) => mod.default)
  .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id) || a.id.localeCompare(b.id));

export const getTheme = (id: string): Theme | undefined => THEMES.find((t) => t.id === id);

/** What is wrong with a theme, as sentences. Empty when it is fine. */
export function validateTheme(theme: Theme): string[] {
  const problems: string[] = [];
  if (!/^[a-z]+(-[a-z0-9]+)*$/.test(theme.id)) problems.push(`The id "${theme.id}" is not kebab-case.`);
  if (!theme.name.trim()) problems.push('The theme has no name.');
  if (!['light', 'dark'].includes(theme.base)) problems.push(`"${theme.base}" is not a base.`);
  for (const id of [theme.fonts.display, theme.fonts.body]) {
    if (!FONTS[id]) problems.push(`The font "${id}" is not registered.`);
  }
  if (!getPreset(theme.colours.preset)) problems.push(`"${theme.colours.preset}" is not a colour set.`);
  if (!theme.css.includes(`[data-theme="${theme.id}"]`)) problems.push('The stylesheet has no block for the theme.');
  const declared = new Set([...theme.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
  for (const token of STYLE_TOKENS) {
    if (!declared.has(`--${token}`)) problems.push(`The stylesheet does not set --${token}.`);
  }
  for (const role of COLOUR_ROLES) {
    if (new RegExp(`--${role}\\s*:`).test(theme.css)) problems.push(`The stylesheet sets --${role}. Colours come from the colour set.`);
  }
  return problems;
}

/** The @font-face rules for a theme's two fonts, pointing into the given folder. */
export function fontFaces(theme: Theme, folder: string): string {
  const at = folder.replace(/\/$/, '');
  return [...new Set([theme.fonts.display, theme.fonts.body])]
    .map((id) => {
      const font = FONTS[id]!;
      return [
        '@font-face {',
        `  font-family: "${font.family}";`,
        '  font-style: normal;',
        `  font-weight: ${font.weight};`,
        '  font-display: swap;',
        `  src: url("${at}/${id}/${font.file}") format("woff2");`,
        '}',
      ].join('\n');
    })
    .join('\n');
}
```

`src/site/fonts/index.ts` reads the folder `src/site/fonts/sources/`, where each JSON file is one font:

```ts
export interface Font {
  id: string;
  family: string;
  package: string;
  file: string;
  /** The weights the file holds, as CSS writes it: "400 700". */
  weight: string;
}

const sources = import.meta.glob('./sources/*.json', { eager: true }) as Record<string, { default: Font }>;

// A JSON file comes in as a module. Its keys are named exports only where JavaScript allows a name, and "package" is a
// reserved word, so the font is the module's default and not the module.
export const FONTS: Record<string, Font> = Object.fromEntries(Object.values(sources).map((mod) => [mod.default.id, mod.default]));
```

The Sunlit theme, `src/site/themes/sunlit.ts`:

```ts
import css from './styles/sunlit.css?raw';
import type { Theme } from './types';

export default {
  id: 'sunlit',
  name: 'Sunlit',
  base: 'light',
  fonts: { display: 'fraunces', body: 'inter' },
  colours: { preset: 'teal-sun' },
  traits: { corners: 'pill', depth: 'soft', motion: 'calm', headings: 'sentence' },
  css,
} satisfies Theme;
```

`src/site/themes/styles/sunlit.css`:

```css
[data-theme="sunlit"] {
  --font-display: "Fraunces", Georgia, "Times New Roman", serif;
  --font-body: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --weight-display: 580;
  --weight-body: 400;
  --weight-medium: 500;
  --weight-bold: 600;
  --tracking-heading: -0.02em;
  --tracking-wide: 0.14em;
  --heading-transform: none;
  --eyebrow-transform: uppercase;
  --text-xs: 0.8rem;
  --text-sm: 0.92rem;
  --text-base: 1.0625rem;
  --text-lg: 1.125rem;
  --text-xl: clamp(1.4rem, 1rem + 1vw, 1.8rem);
  --text-2xl: clamp(2rem, 1.25rem + 2.6vw, 3.5rem);
  --text-3xl: clamp(2.6rem, 0.4rem + 9vw, 5.4rem);
  --leading-tight: 1.06;
  --leading-snug: 1.25;
  --leading-normal: 1.6;
  --container: 1180px;
  --gutter: clamp(1.25rem, 4vw, 2.5rem);
  --space-section: clamp(3.25rem, 8vw, 6.5rem);
  --space-content: clamp(2rem, 4.5vw, 3rem);
  --space-gap: clamp(0.7rem, 1.5vw, 1.25rem);
  --pad-card: clamp(1.25rem, 3vw, 2rem);
  --pad-item: 1rem;
  --pad-btn-y: 0.95rem;
  --pad-btn-x: 1.7rem;
  --radius-sm: 12px;
  --radius-md: 20px;
  --radius-lg: 28px;
  --radius-pill: 999px;
  --btn-radius: var(--radius-pill);
  --btn-border-w: 0px;
  --btn-weight: var(--weight-bold);
  --btn-transform: none;
  --border-w: 1px;
  --border-style: solid;
  --shadow-sm: 0 1px 2px var(--ink-05), 0 8px 24px -12px var(--ink-18);
  --shadow-md: 0 24px 48px -24px var(--ink-28);
  --shadow-lg: 0 12px 32px -8px var(--ink-24);
  --shadow-card: var(--shadow-sm);
  --shadow-hover: var(--shadow-md);
  --card-hover-lift: 4px;
  --card-hover-border: transparent;
  --card-radius: var(--radius-lg);
  --card-bg: var(--surface);
  --card-border: var(--line);
  --eyebrow-color: var(--action-text);
  --chip-radius: var(--radius-pill);
  --chip-border: var(--line-strong);
  --field-radius: var(--radius-md);
  --field-pad: 0.85rem 1rem;
  --header-bg: var(--bg-90);
  --header-ink: var(--ink);
  --reveal-distance: 16px;
  --reveal-time: 0.55s;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
}

/* Links: a quiet underline that appears on hover. */
[data-theme="sunlit"] a.ui-link:hover { text-decoration: underline; text-underline-offset: 0.2em; }
```

### D.3 The shared parts

`src/site/parts/index.tsx` and `src/site/parts/parts.css`. A layout puts these together and rarely styles them.

```tsx
import { createContext, h, type ComponentChildren, type HTMLAttributes } from 'preact';
import { useContext } from 'preact/hooks';
import { DEFAULT_NAV_LABELS, PHOTO_SHAPES, type LayoutMeta, type PhotoShape, type RenderContext, type SlotSpec } from '../contract/section';
import type { Content, PhotoRef } from '../spec/content';
import { isBlank, type SectionInstance } from '../spec/design';

/** The band a section ended up with, after the rhythm rule. */
export const BandContext = createContext<string | undefined>(undefined);

function lookup(source: unknown, path: string): unknown {
  let value: unknown = source;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** The example for a field: the starter's wording at the same place. */
function exampleAt(examples: Content, sectionId: string, path: string): unknown {
  const root = sectionId === 'site' ? examples.site : examples.sections[sectionId];
  return lookup(root, path);
}

/** Marks a marketing line that still shows its example. Facts and interface text never match. */
export function isSample(ctx: RenderContext, sectionId: string, path: string, value: unknown): Record<string, string> {
  const example = ctx.examples ? exampleAt(ctx.examples, sectionId, path) : undefined;
  return typeof value === 'string' && value !== '' && value === example ? { 'data-sample': '' } : {};
}

/**
 * Whether an optional text is drawn: `undefined` when `isBlank` says the text is blank, and the text as it was typed
 * otherwise. A blank text is empty, only spaces, or made only of characters a reader cannot see. `isBlank` is the one
 * rule the validators hold a text to (B.3): an optional text that is blank passes them, and counts as missing. So a
 * part that asked only whether the text was there drew a paragraph with no words a reader can see, with the margins
 * of its class (issue #67). Nothing here trims a text: one with words is drawn as it was typed.
 */
export function shown(text: string | undefined): string | undefined {
  return text !== undefined && !isBlank(text) ? text : undefined;
}

/** What a layout may give `Section` for the root: any attribute but the ones `Section` sets itself. */
type RootAttributes = Omit<HTMLAttributes<HTMLElement>, 'id' | 'class' | 'children'>;

/**
 * The root of a layout. When an interaction looks for a mark on the root, such as the `data-nav` of a header,
 * the layout gives it here and `Section` puts it on the root. The layout never writes the root tag itself.
 */
export function Section({ section, meta, children, ...root }: {
  section: SectionInstance;
  meta: LayoutMeta;
  children?: ComponentChildren;
} & RootAttributes) {
  const band = useContext(BandContext) ?? meta.band;
  const tag = section.type === 'header' ? 'header' : section.type === 'footer' ? 'footer' : 'section';
  const labelled = tag === 'section' ? { 'aria-labelledby': `${section.id}-heading` } : {};
  // What `Section` sets comes first: the contract test of Task 1.9 reads the root from its start. What the layout
  // gives comes after it. The type above leaves a layout no way to give an id or a class, so the root keeps its own.
  const props = {
    id: section.id,
    class: `s-${section.type}-${section.layout} ui-band-${band}`,
    'data-band': band,
    'data-section': section.type,
    ...labelled,
    ...root,
  };
  return h(tag as 'section', props, children);
}

export function Container({ children, class: extra }: { children?: ComponentChildren; class?: string }) {
  return <div class={extra ? `ui-container ${extra}` : 'ui-container'}>{children}</div>;
}

export function SectionHeading({ id, section, ctx, eyebrow, heading, intro }: {
  id: string;
  section: SectionInstance;
  ctx: RenderContext;
  eyebrow?: string;
  heading: string;
  intro?: string;
}) {
  const eyebrowShown = shown(eyebrow);
  const introShown = shown(intro);
  return (
    <div class="ui-section-heading">
      {eyebrowShown ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrowShown)}>{eyebrowShown}</p> : null}
      <h2 id={`${id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>{heading}</h2>
      {introShown ? <p class="ui-intro" {...isSample(ctx, section.id, 'intro', introShown)}>{introShown}</p> : null}
    </div>
  );
}

export function Button({ variant = 'primary', href, type = 'button', class: extra, children }: {
  variant?: 'primary' | 'secondary' | 'ghost';
  href?: string;
  type?: 'button' | 'submit';
  class?: string;
  children?: ComponentChildren;
}) {
  const class_ = `ui-btn ui-btn-${variant}${extra ? ` ${extra}` : ''}`;
  return href ? (
    <a class={class_} href={href}>{children}</a>
  ) : (
    <button class={class_} type={type}>{children}</button>
  );
}

export function Card({ children, class: extra, hover = false }: { children?: ComponentChildren; class?: string; hover?: boolean }) {
  return <div class={`ui-card${hover ? ' ui-card-hover' : ''}${extra ? ` ${extra}` : ''}`}>{children}</div>;
}

/**
 * What the three parts take beside their text: the mark that `isSample` gives a marketing line (E.4), and anything
 * else an element takes. It goes on the element that holds the text. A class is added to the part's own. No ref is
 * taken: it is typed for one kind of element, and the part decides the element.
 */
type MarkedProps = { class?: string } & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children' | 'ref'>;

export function Eyebrow({ children, class: extra, ...attributes }: { children?: ComponentChildren } & MarkedProps) {
  return <p class={extra ? `ui-eyebrow ${extra}` : 'ui-eyebrow'} {...attributes}>{children}</p>;
}

export function Chip({ children, class: extra, ...attributes }: { children?: ComponentChildren } & MarkedProps) {
  return <span class={extra ? `ui-chip ${extra}` : 'ui-chip'} {...attributes}>{children}</span>;
}

/**
 * A figure with its label. The label is a marketing line (B.2) and the figure is a fact, so what the layout gives
 * beside the two goes on the element that holds the label and nowhere else: facts are never marked.
 */
export function Figure({ value, label, class: extra, ...attributes }: { value: string; label: string } & MarkedProps) {
  return (
    <div class="ui-figure">
      <span class="ui-figure-value">{value}</span>
      <span class={extra ? `ui-figure-label ${extra}` : 'ui-figure-label'} {...attributes}>{label}</span>
    </div>
  );
}

export function Icon({ name, class: extra }: { name: string; class?: string }) {
  return (
    <svg class={`ui-icon${extra ? ` ${extra}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** The address of a file of a photo, or of the placeholder for its shape. */
function fileOf(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string): (width: number) => string {
  return (width) => (photo ? ctx.photoSrc(photo.photoId, shapeId, width) : ctx.placeholderSrc(shapeId, width));
}

/** The files of a shape as `srcset` candidates, smallest first: "…-480.webp 480w, …-720.webp 720w". */
function candidates(file: (width: number) => string, shape: PhotoShape): string {
  return shape.srcset.map((w) => `${file(w)} ${w}w`).join(', ');
}

function imageProps(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string, sizes: string | undefined) {
  const shape = PHOTO_SHAPES[shapeId]!;
  const file = fileOf(ctx, photo, shapeId);
  return {
    src: file(shape.srcset.at(-1)!),
    // A placeholder needs no candidates on an <img> on its own: one file is enough.
    srcset: photo ? candidates(file, shape) : undefined,
    sizes,
    width: shape.width,
    height: shape.height,
    alt: photo ? photo.alt : '',
    loading: 'lazy' as const,
    decoding: 'async' as const,
    style: photo?.focus ? { objectPosition: `${photo.focus.x}% ${photo.focus.y}%` } : undefined,
  };
}

/**
 * What the `<source>` of a photo at two shapes says: the files, and when, and nothing else. A `<source>` inside a
 * `<picture>` takes no `src`: the HTML standard forbids it there. It must name its files in `srcset`, because a
 * browser skips a `<source>` that names none. `style` does nothing on it, and neither do the description and how the
 * image loads: those belong to the `<img>` alone, and an `<img>` without `alt` breaks the kit's baseline of a
 * description on every image.
 *
 * Without a photo the placeholder of the narrow shape is named the same way, at every width the shape has. So a
 * phone draws the placeholder of the phone shape, and not the one of the wide shape that the `<img>` names.
 */
function sourceProps(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string, sizes: string) {
  const shape = PHOTO_SHAPES[shapeId]!;
  return { srcset: candidates(fileOf(ctx, photo, shapeId), shape), sizes, width: shape.width, height: shape.height };
}

/** A photo at one shape, or at two shapes when `slot` gives a phone shape and a wider one. */
export function Photo({ ctx, photo, shape, slot, sizes, class: extra }: {
  ctx: RenderContext;
  photo?: PhotoRef;
  shape?: string;
  slot?: SlotSpec;
  sizes?: string;
  class?: string;
}) {
  const class_ = `ui-photo${extra ? ` ${extra}` : ''}`;
  if (slot && slot.shapes.length > 1) {
    const [narrow, wide] = slot.shapes as [{ shape: string; media?: string; sizes: string }, { shape: string; sizes: string }];
    return (
      <picture class={class_}>
        <source media={narrow.media} {...sourceProps(ctx, photo, narrow.shape, narrow.sizes)} />
        <img {...imageProps(ctx, photo, wide.shape, wide.sizes)} />
      </picture>
    );
  }
  return <img class={class_} {...imageProps(ctx, photo, shape ?? slot?.shapes[0]!.shape ?? 'card', sizes ?? slot?.shapes[0]?.sizes)} />;
}

export function Field({ id, label, type = 'text', name, hint, required, error, maxlength, value }: {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'date' | 'time' | 'number';
  name: string;
  hint?: string;
  required?: boolean;
  error?: string;
  maxlength?: number;
  value?: string;
}) {
  return (
    <div class={`ui-field${error ? ' ui-field-error' : ''}`}>
      <label for={id}>{label}</label>
      {/* Preact's types describe an input one type at a time. The other attributes are the same for all six, so "text" stands for them. */}
      <input id={id} name={name} type={type as 'text'} placeholder={hint} required={required} maxLength={maxlength} value={value}
        aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      {error ? <p class="ui-field-message" id={`${id}-error`}>{error}</p> : null}
    </div>
  );
}

/**
 * What a section is called in the navigation: its own label, or the default name of its type when the label is blank:
 * empty, only spaces, or made only of characters a reader cannot see. `isBlank` decides, the same rule that
 * `validateDesign` holds a label to. Both lines of `NavLinks` ask this one question, so a section is listed exactly
 * when it has a name.
 */
function navLabelOf(section: SectionInstance): string | undefined {
  const own = section.navLabel;
  return own !== undefined && !isBlank(own) ? own : DEFAULT_NAV_LABELS[section.type];
}

/**
 * Links for every section that has a name in the navigation. Each address comes from the context, because the same
 * part is written for the home page of a download and for a legal page, where the link is "../#section".
 */
export function NavLinks({ design, ctx, class: extra }: { design: SectionInstance[]; ctx: RenderContext; class?: string }) {
  const links = design.filter((section) => navLabelOf(section));
  return (
    <ul class={`ui-nav${extra ? ` ${extra}` : ''}`}>
      {links.map((section) => (
        <li key={section.id}>
          <a href={ctx.href('#' + section.id)}>{navLabelOf(section)}</a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The legal links of a footer (Task 1.15): what the client typed, then the four legal pages of the site, which
 * `appendLegalLinks` appends to the footer's content, each page at the address `ctx.href` gives, so from a legal page
 * it is "../privacy/". A list of its own, beside the footer's own links or its sections. Only a footer uses it: a
 * header's menu lists the sections and nothing else.
 */
export function LegalLinks({ links, class: extra }: { links: { label: string; url: string }[]; class?: string }) {
  return (
    <ul class={`ui-nav${extra ? ` ${extra}` : ''}`}>
      {links.map((link, index) => (
        <li key={index}>
          <a href={link.url}>{link.label}</a>
        </li>
      ))}
    </ul>
  );
}
```

`SectionHeading` is the one part that decides whether to draw an optional text of the content: its eyebrow and its intro. It asks `shown` at both lines, and `shown` asks `isBlank` (Appendix A), the rule the validators hold a text to (B.3). So a text that is empty, only spaces, or made only of characters a reader cannot see is left out of the page, as it counts as missing for `validateContent` (issue #50), and a text with words is drawn as it was typed. Before issue #67 the part asked only whether the text was there, and a zero-width space is there: an optional eyebrow made only of one passed the validator and was drawn as a paragraph with no words a reader can see, with the margins of its class. A layout asks `shown` as well wherever it decides to draw an optional text of its own (E.4), and the contract test of Task 1.9 holds every layout to it. `tests/unit/parts.test.tsx` holds the part to this.

`src/site/parts/parts.css`:

```css
.ui-section-heading { display: grid; gap: var(--space-gap); }
.ui-heading { color: var(--ink); }
.ui-intro { color: var(--body); }
/* --body and --muted are held to 4.5:1 on the three light bands only, so on the dark band the intro and a figure's
   label take the soft colour of that band. A card is drawn on --card-bg, so in a card they keep the colours of the
   three light bands. */
.ui-band-dark .ui-intro { color: var(--on-dark-soft); }
.ui-band-dark .ui-card .ui-intro { color: var(--body); }
.ui-eyebrow {
  font-family: var(--font-body);
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  letter-spacing: var(--tracking-wide);
  text-transform: var(--eyebrow-transform);
  color: var(--eyebrow-color);
}
/* --eyebrow-color names a role that the verifier holds to 4.5:1 on the three light bands only, so on the dark band the
   eyebrow takes the accent colour of that band. A card is drawn on --card-bg, so in a card it keeps --eyebrow-color. */
.ui-band-dark .ui-eyebrow { color: var(--action-light); }
.ui-band-dark .ui-card .ui-eyebrow { color: var(--eyebrow-color); }

.ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  min-height: var(--tap-min);
  padding: var(--pad-btn-y) var(--pad-btn-x);
  border: var(--btn-border-w) solid transparent;
  border-radius: var(--btn-radius);
  font-weight: var(--btn-weight);
  text-transform: var(--btn-transform);
  text-align: center;
  cursor: pointer;
  transition: background-color 0.3s var(--ease-out), color 0.3s var(--ease-out), border-color 0.3s var(--ease-out);
}
.ui-btn-primary { background: var(--action); color: var(--on-action); }
.ui-btn-primary:hover { background: var(--action-hover); }
.ui-btn-secondary { background: transparent; color: var(--ink); border-color: var(--input-border); }
.ui-btn-secondary:hover { background: var(--ink-08); }
.ui-btn-ghost { background: transparent; color: var(--action-text); padding-inline: 0.5rem; }
.ui-band-dark .ui-btn-secondary { color: var(--on-dark); border-color: var(--on-dark-soft); }
.ui-band-dark .ui-btn-secondary:hover { background: var(--on-dark-15); }
.ui-band-dark .ui-btn-ghost { color: var(--action-light); }

.ui-card {
  background: var(--card-bg);
  border: var(--border-w) var(--border-style) var(--card-border);
  border-radius: var(--card-radius);
  padding: var(--pad-card);
  box-shadow: var(--shadow-card);
}
.ui-card-hover { transition: translate 0.3s var(--ease-out), box-shadow 0.3s var(--ease-out), border-color 0.3s var(--ease-out); }
.ui-card-hover:hover { translate: 0 calc(0px - var(--card-hover-lift)); box-shadow: var(--shadow-hover); border-color: var(--card-hover-border); }

/* A card is drawn on --card-bg, a role of the three page bands, so a card on the dark band is a piece of a page band
   set into it. Without a colour of its own the card leaves what it holds in the colours of the dark band, and those
   are held to 4.5:1 on the two dark bands only: under a light-base theme the card is light, and its text cannot be
   read on it. So in a card everything takes the colour it has on a page band. The eyebrow keeps --eyebrow-color in
   its own rule above. tests/unit/card-on-dark-band.test.ts reads what a card holds, through the cascade. */
.ui-band-dark .ui-card { color: var(--body); }
.ui-band-dark .ui-card h1, .ui-band-dark .ui-card h2, .ui-band-dark .ui-card h3 { color: var(--ink); }
.ui-band-dark .ui-card .ui-btn-secondary { color: var(--ink); border-color: var(--input-border); }
.ui-band-dark .ui-card .ui-btn-secondary:hover { background: var(--ink-08); }
.ui-band-dark .ui-card .ui-btn-ghost { color: var(--action-text); }
.ui-band-dark .ui-card .ui-chip { color: var(--ink); border-color: var(--chip-border); }
.ui-band-dark .ui-card .ui-figure-value { color: var(--ink); }
/* The ring of what has the keyboard focus is drawn outside the thing, on what is behind it. In a card that is the
   card's fill, a role of the three page bands. The base gives the dark band a ring in --action-light, and that rule
   reached into a card, where under a light-base theme the ring was --action-light on --surface. So a card takes the
   ring of a page band. This rule has the weight of the base's rule for the dark band and comes after it in the stack
   of F.5, so it wins there. It is no heavier than that, so the two rings a field sets for itself still win in a card.
   The form card of E.6 is a light card too. tests/unit/focus-ring-colour.test.ts reads these rings through the cascade. */
.ui-card :focus-visible, .ui-form-card :focus-visible { outline-color: var(--ink); }

.ui-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  min-height: var(--tap-min);
  padding: 0.35rem 0.85rem;
  border: var(--border-w) var(--border-style) var(--chip-border);
  border-radius: var(--chip-radius);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--ink);
}
.ui-band-dark .ui-chip { color: var(--on-dark); border-color: var(--on-dark-30); }

.ui-figure { display: grid; gap: 0.25rem; }
.ui-figure-value { font-family: var(--font-display); font-size: var(--text-2xl); font-weight: var(--weight-display); color: var(--ink); line-height: 1; }
.ui-band-dark .ui-figure-value { color: var(--on-dark); }
.ui-figure-label { font-size: var(--text-sm); color: var(--muted); }
.ui-band-dark .ui-figure-label { color: var(--on-dark-soft); }
.ui-band-dark .ui-card .ui-figure-label { color: var(--muted); }

.ui-icon { width: 1.15em; height: 1.15em; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ui-photo { width: 100%; height: auto; object-fit: cover; background: var(--tint); }
.ui-nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-gap); }
.ui-nav a { display: inline-flex; align-items: center; min-height: var(--tap-min); font-weight: var(--weight-medium); color: var(--header-ink); }

.ui-field { display: grid; gap: 0.4rem; }
.ui-field label { font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--ink); }
/* Every control of a field has the fill of the field and the colour of the typed text, on every band. A text area
   too: a browser fills a text area with white unless a stylesheet fills it, that white is no role, and a hint in
   --muted cannot be read on it on a dark base. A select too: with no rule of its own a browser draws it with its
   own border, square corners and no least height (issue #71). */
.ui-field input,
.ui-field textarea,
.ui-field select {
  width: 100%;
  min-height: var(--tap-min);
  padding: var(--field-pad);
  border: var(--border-w) var(--border-style) var(--input-border);
  border-radius: var(--field-radius);
  background: var(--field);
  color: var(--ink);
}
/* The hint of a field is placeholder text, and it takes a role: --muted, at full strength. A browser draws a hint
   in its own grey unless a rule gives it a colour, and that grey is no role. axe does not read a placeholder:
   tests/unit/field-hint.test.ts reads the hint from these stylesheets. */
.ui-field input::placeholder,
.ui-field textarea::placeholder { color: var(--muted); opacity: 1; }
.ui-band-dark .ui-field label { color: var(--ink); }
.ui-field input:focus-visible,
.ui-field textarea:focus-visible,
.ui-field select:focus-visible { outline: 3px solid var(--action-text); outline-offset: 2px; }
.ui-field-error input,
.ui-field-error textarea,
.ui-field-error select { border-color: var(--error); }
.ui-field-error input:focus-visible,
.ui-field-error textarea:focus-visible,
.ui-field-error select:focus-visible { outline-color: var(--error); }
.ui-field-message { font-size: var(--text-sm); color: var(--error); }

/* A page of mostly words: the legal pages. One column, 68ch wide at the size of the body and centred, with the
   gutter at the sides on a phone. The headings sit in the column of the text: a heading's own "ch" would be wider. */
.ui-prose {
  display: grid;
  grid-template-columns: minmax(0, 68ch);
  justify-content: center;
  gap: var(--space-gap);
  padding-block: var(--space-section);
  padding-inline: var(--gutter);
}
.ui-prose h2 { margin-block-start: var(--space-section); }
.ui-prose li { margin-block-start: var(--space-gap); }
.ui-prose li:first-child { margin-block-start: 0; }
.ui-prose-date { color: var(--muted); }
.ui-form-fields li::marker { color: var(--action-text); }
.ui-prose-table { width: 100%; border-collapse: collapse; font-size: inherit; }
.ui-prose-table caption { text-align: start; font-weight: 600; color: var(--ink); padding-block-end: var(--space-gap); }
.ui-prose-table th,
.ui-prose-table td { text-align: start; vertical-align: top; padding: var(--space-gap) var(--pad-item); border-block-end: var(--border-w) var(--border-style) var(--line); }
/* A table is wider than a phone's column. It sits in a box that scrolls inside the column, so that the page does not
   scroll sideways; the box takes the keyboard's focus (N.2). */
.ui-prose-scroll { overflow-x: auto; }
/* The cookie banner. It sits over the bottom of the window until the visitor chooses. */
.ui-consent {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 60;
  display: grid;
  gap: var(--space-content);
  padding: var(--pad-item) var(--gutter);
  background: var(--surface);
  color: var(--body);
  border-block-start: var(--border-w) var(--border-style) var(--line-strong);
  box-shadow: var(--shadow-lg);
}
.ui-consent[hidden] { display: none; }
.ui-consent-text { margin: 0; max-inline-size: 68ch; }
/* The link to the Cookie policy is told apart from the sentence by an underline, never by its colour alone: the base
   takes the underline off every link, and the link's colour is held to 4.5:1 against the banner's fill, not against
   the sentence around it. Without the underline the plan's axe scan of the banner reports `link-in-text-block`. */
.ui-consent-text a { color: var(--action-text); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.25em; }
.ui-consent-state { margin: 0; font-weight: 600; color: var(--ink); }
.ui-consent-actions { display: flex; flex-wrap: wrap; gap: var(--space-gap); }
/* The two choices have the same size. Only the fill differs. Each starts from 8rem, so that the two share one line
   from the narrowest width the sweep names, 320px, where the banner over the window is 280px wide inside its padding
   in Sunlit and 288px in Bold. On the Cookie policy page the banner is narrower, and its choices start from less:
   the rule with data-consent-always below says by how much. */
.ui-consent button {
  flex: 1 1 8rem;
  min-block-size: 44px;
  padding: var(--pad-btn-y) var(--pad-btn-x);
  font: inherit;
  font-weight: var(--btn-weight);
  border-radius: var(--btn-radius);
  border: var(--btn-border-w) var(--border-style) transparent;
  cursor: pointer;
}
.ui-consent-accept { background: var(--action); color: var(--on-action); }
.ui-consent-accept:hover { background: var(--action-hover); }
.ui-consent-reject { background: transparent; color: var(--ink); border-color: var(--input-border); }
.ui-consent-reject:hover { background: var(--ink-08); }
/* On the Cookie policy page the banner is part of the text, not over the window. */
.ui-consent[data-consent-always] {
  position: static;
  margin-block: var(--space-content);
  border: var(--border-w) var(--border-style) var(--line);
  box-shadow: var(--shadow-sm);
}
/* There the banner sits in a column of text, and is narrower than the one over the window: at 320px its two choices
   have 238px between them in Sunlit and 252px in Bold, where two bases of 8rem and the gap need 267px and 272px. So
   each choice on that page starts from 6rem, and the two still share one line. */
.ui-consent[data-consent-always] button { flex-basis: 6rem; }
/* From 60rem the sentence and the two choices sit side by side. The choices' column is at least two bases and the
   gap (8rem each, above). With `auto` alone it is only as wide as the two labels, under 230px, which is less: the
   row wrapped and "Reject" dropped under "Accept". The vision forbids that, and the plan's own test "the same size
   and sit on the same line" catches it at 1280px. The two columns are given to every banner and taken back from the
   one on the Cookie policy page, because the colour checks cannot read a selector with `:not()` (#176). */
@media (min-width: 60rem) {
  .ui-consent { grid-template-columns: 1fr minmax(calc(16rem + var(--space-gap)), auto); align-items: center; }
  .ui-consent[data-consent-always] { grid-template-columns: none; align-items: normal; }
}
/* The bar for phones (F.2), drawn as the kit draws its own action bar (the starter's styles.css, 1210 to 1237) and in
   tokens (#137). The kit fixes its bar over the bottom of the window and gives its footer room, so that no line of the
   footer lies under it. Here those are one rule: the bar is the last thing in the body, and it sticks to the bottom of
   the window while the page is scrolled, and sits after the footer when the page ends. So no rule has to know that the
   bar is there, which the colour checks could not read: they refuse a selector with :has() or + in it. The bar sits
   under the cookie banner of M.4 (z-index 60), so a choice is never covered, and only a phone or a small tablet shows
   it. The call link is written without a class (F.4), so every link of the bar takes the shape of a secondary button,
   and the main button, which has its own classes, takes its own look back and the rest of the width. */
.ui-action-bar {
  position: sticky;
  bottom: 0;
  z-index: 55;
  display: flex;
  gap: var(--space-gap);
  padding: 0.65rem var(--gutter) calc(0.65rem + env(safe-area-inset-bottom, 0px));
  background: var(--surface-90);
  color: var(--ink);
  border-block-start: var(--border-w) var(--border-style) var(--line-strong);
  box-shadow: 0 -12px 32px -8px var(--ink-24);
  backdrop-filter: blur(12px);
}
.ui-action-bar a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-min);
  padding: var(--pad-btn-y) var(--pad-btn-x);
  border: var(--btn-border-w) var(--border-style) var(--input-border);
  border-radius: var(--btn-radius);
  font-weight: var(--btn-weight);
  color: var(--ink);
  text-decoration: none;
}
.ui-action-bar .ui-btn-primary { flex: 1 1 auto; background: var(--action); color: var(--on-action); border-color: transparent; }
.ui-action-bar .ui-btn-primary:hover { background: var(--action-hover); }
@media (min-width: 60rem) {
  .ui-action-bar { display: none; }
}
```

A card is drawn on `--card-bg`, which Sunlit and Bold fill with `--surface`, one of the three page bands. So a card on the dark band is a piece of a page band set into it, and under a light-base theme it is a light card. The dark band gives a colour to a heading, a chip, the value of a figure and two of the three buttons, and its own colour to a paragraph, and those roles are held to 4.5:1 on the two dark bands only. So D.3 gives a card on the dark band the colours of a page band: the text of the card itself, and each thing the dark band colours, with the edge of a secondary button and the fill it takes under hover. Before those rules, under Sunlit with Teal and sun, a heading, a chip, the value of a figure and a secondary button were `--on-dark` on `--surface` at 1.00:1, plain text was `--on-dark-soft` on `--surface` at 1.44:1, and a ghost button was `--action-light` on `--surface` at 1.49:1. `tests/unit/card-on-dark-band.test.ts` reads, through the cascade, what each thing in a card on the dark band is drawn in and on. It holds every pair the way the verifier does, for every colour set, and holds that the card draws each thing as a card on the page band of its fill does.

The focus ring in a card follows the same rule. The base draws a ring in `--ink`, and on the dark band in `--action-light`, which is held to 4.5:1 on the two dark bands only. That rule reached into a card, and a ring is drawn outside the thing that has the focus, on what is behind it. So before this rule, under a light-base theme, the ring of a link and of each button in a card on the dark band was `--action-light` on `--surface`: at 1.49:1 with Teal and sun and at 1.00:1 with a white brand colour, and under 3:1 for every one of the 18 presets and brand colours and for 10,000 of 10,000 random brand colours. A ring is held to 3:1 or more against what it sits on, as issue #55 says and as WCAG 2.2 asks of a focus indicator. So D.3 gives a card the ring of a page band, `--ink`, on every band. The rule has the weight of the base's rule for the dark band and comes after it in the stack of F.5, so it wins there. It is no heavier than that, so the ring a field sets for itself, and the ring of a field in error, still win in a card. `tests/unit/focus-ring-colour.test.ts` reads, through the cascade, the ring of each thing that can take focus in a card on the dark band, in the form card of contact-1 and in a card on the page band of its fill. It holds each ring to 3:1 on the fill behind it for every colour set, and holds that a card on the dark band draws each ring as a card on the page band of its fill does.

The eyebrow is small text on whatever band a section has. On the dark band it takes `--action-light`, the accent colour of that band, because `--eyebrow-color` is held to 4.5:1 on the three light bands only. A card is drawn on `--card-bg`, so in a card on the dark band the eyebrow keeps `--eyebrow-color`. `tests/unit/eyebrow-colour.test.ts` reads both colours from these stylesheets and holds them to the pairs of the verifier.

The intro and a figure's label are small text on whatever band a section has, in `--body` and in `--muted`. The verifier holds those two roles to 4.5:1 on the three light bands only, so on the dark band both take `--on-dark-soft`, the soft colour of that band. A card is drawn on `--card-bg`, so in a card on the dark band they keep `--body` and `--muted`. `tests/unit/intro-figure-label-colour.test.ts` reads both colours from these stylesheets and holds them to the pairs of the verifier.

A card, a chip and the control of a field are drawn with the edge the theme gives them: `--border-w` wide, in the line style of `--border-style`, in the colour the rules give the edge of that thing. A border takes one width, one line style and one colour, so a stylesheet writes the line style once, as the token, and never again as a word. Written again as the word `solid`, as these rules had it until issue #97, a browser drops the whole declaration and not only the word: the card, the chip or the field then has no border at all. `tests/unit/border-declaration.test.ts` reads every border the stylesheets of a client site declare, with the tokens of each theme put in, and holds that a browser keeps each. It also draws a card, a chip and a field in Chromium from these stylesheets, and holds that each has the edge the theme and these rules mean.

A form card on a dark band is a light card. It sets its own text colours, as the kit learned the hard way: `.s-contact-1 .ui-form-card { background: var(--surface); color: var(--body); }` in the layout that uses it, under the layout's own root class as the stylesheet check of E.2 requires. The ring in it is `--ink`, from the rule above, as in any card.

### D.4 The Bold theme

Added in Task 1.14 to show that the roles work on a dark base. Its font source file, `src/site/fonts/sources/archivo.json`:

```json
{
  "id": "archivo",
  "family": "Archivo",
  "package": "@fontsource-variable/archivo",
  "file": "archivo-latin-wght-normal.woff2",
  "weight": "400 900"
}
```

`src/site/themes/bold.ts`:

```ts
import css from './styles/bold.css?raw';
import type { Theme } from './types';

export default {
  id: 'bold',
  name: 'Bold',
  base: 'dark',
  fonts: { display: 'archivo', body: 'archivo' },
  colours: { preset: 'ember' },
  traits: { corners: 'sharp', depth: 'flat', motion: 'lively', headings: 'upper' },
  css,
} satisfies Theme;
```

Its default colour set is `ember`: `src/site/tokens/presets/ember.ts`, which Task 1.5 made from Appendix C.4. It is not made again here.

`src/site/themes/styles/bold.css`:

```css
[data-theme="bold"] {
  --font-display: "Archivo", "Arial Black", sans-serif;
  --font-body: "Archivo", system-ui, sans-serif;
  --weight-display: 800;
  --weight-body: 400;
  --weight-medium: 500;
  --weight-bold: 700;
  --tracking-heading: 0.01em;
  --tracking-wide: 0.2em;
  --heading-transform: uppercase;
  --eyebrow-transform: uppercase;
  --text-xs: 0.8rem;
  --text-sm: 0.92rem;
  --text-base: 1rem;
  --text-lg: 1.125rem;
  --text-xl: clamp(1.4rem, 1.2rem + 0.8vw, 1.75rem);
  --text-2xl: clamp(2rem, 1rem + 3vw, 3.6rem);
  --text-3xl: clamp(2.8rem, 0.6rem + 8.4vw, 5.6rem);
  --leading-tight: 1;
  --leading-snug: 1.2;
  --leading-normal: 1.55;
  --container: 1240px;
  --gutter: clamp(1rem, 4vw, 2.5rem);
  --space-section: clamp(3.5rem, 9vw, 7rem);
  --space-content: clamp(2rem, 5vw, 3.25rem);
  --space-gap: clamp(1rem, 2vw, 1.5rem);
  --pad-card: clamp(1.25rem, 3vw, 2rem);
  --pad-item: 1rem;
  --pad-btn-y: 0.9rem;
  --pad-btn-x: 1.5rem;
  --radius-sm: 0px;
  --radius-md: 2px;
  --radius-lg: 4px;
  --radius-pill: 4px;
  --btn-radius: var(--radius-sm);
  --btn-border-w: 2px;
  --btn-weight: var(--weight-bold);
  --btn-transform: uppercase;
  --border-w: 2px;
  --border-style: solid;
  --shadow-sm: none;
  --shadow-md: none;
  --shadow-lg: none;
  --shadow-card: none;
  --shadow-hover: none;
  --card-hover-lift: 0px;
  --card-hover-border: var(--action-light);
  --card-radius: var(--radius-sm);
  --card-bg: var(--surface);
  --card-border: var(--line-strong);
  --eyebrow-color: var(--action-text);
  --chip-radius: var(--radius-sm);
  --chip-border: var(--line-strong);
  --field-radius: var(--radius-sm);
  --field-pad: 0.85rem 1rem;
  --header-bg: var(--bg-85);
  --header-ink: var(--ink);
  --reveal-distance: 24px;
  --reveal-time: 0.4s;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
}

/* A grid on the page, and links that are always underlined. */
[data-theme="bold"] .ui-band-page {
  background-image: linear-gradient(var(--line-15) 1px, transparent 1px), linear-gradient(90deg, var(--line-15) 1px, transparent 1px);
  background-size: 48px 48px;
}
[data-theme="bold"] a.ui-link { text-decoration: underline; text-decoration-color: var(--action-light); text-underline-offset: 0.25em; }
```

### D.5 The briefs for the other eight themes

Each theme follows Sunlit's and Bold's shape exactly: one TypeScript file, one stylesheet and one or two font source files. The preset of each theme is already there: Task 1.5 made all ten, one file each, in Appendix C.4, so a theme writes no preset file. The font pairings are suggestions under the SIL Open Font Licence, all in Fontsource. If a package will not install, pick another open-licensed pairing and say so in your report.

A theme gives `--eyebrow-color` a role that the verifier holds to 4.5:1 on the three light bands, because the eyebrow is small text on whatever band a section has. `--action-text` is one. `--action-light` is not one: C.2 gives it to the dark bands, and the verifier holds it to 4.5:1 there only. A theme does nothing else for the eyebrow: on the dark band D.3 gives it `--action-light`, whatever the theme. `tests/unit/eyebrow-colour.test.ts` reads the token of every theme and holds it to this, and reads the colour of the dark band from the stylesheets of the shared parts.

A theme gives `--card-bg` one of the three page bands, as Sunlit and Bold do. A card on the dark band is then a piece of a page band, which D.3 draws in the colours of a page band, and `tests/unit/card-on-dark-band.test.ts` holds what the card is drawn in to the pairs of the verifier on that fill. The ring in it is held to 3:1 on that fill by `tests/unit/focus-ring-colour.test.ts`.

| id | Name | Base | Heading font and body font | Corners, depth, motion, headings | The look, in one line | Default colour set |
|---|---|---|---|---|---|---|
| `warm` | Warm & Inviting | light | Quicksand and Nunito | round, soft, calm, sentence | Cream and soft shapes, generous room, gentle motion | `berry` |
| `clean-modern` | Clean & Modern | light | Manrope and Inter | round, flat, calm, sentence | White, a strict grid, hairline borders, no shadows | `ocean` |
| `luxury` | Luxury & Elegant | light | Cormorant Garamond and Jost | sharp, soft, none, sentence | A fine serif, thin rules, wide margins, nothing moves | `ink` |
| `playful` | Playful & Fun | light | Baloo 2 and Nunito | pill, soft, lively, sentence | Round type, bouncy reveals, tilted cards | `copper` |
| `nature` | Nature & Organic | light | Lora and Work Sans | round, soft, calm, sentence | Earth tones, a leaf line as a divider, calm | `forest` |
| `retro` | Retro & Nostalgic | light | DM Serif Display and Libre Franklin | sharp, hard, none, sentence | Bordered sections and a hard offset shadow | `copper` |
| `corporate` | Corporate & Professional | light | IBM Plex Sans and IBM Plex Sans | round, flat, none, sentence | Structured columns, many cards, nothing decorative | `slate-clay` |
| `creative` | Creative & Artistic | dark | Syne and Inter | pill, hard, lively, upper | Mixed weights, a hard offset shadow, strong motion | `plum` |

"Depth" means what `--shadow-card` is: `flat` is `none`, `soft` is a blurred shadow, and `hard` is an offset shadow with no blur, such as `4px 4px 0 var(--line-strong)`.

Fontsource package names: `@fontsource-variable/quicksand`, `@fontsource-variable/nunito`, `@fontsource-variable/manrope`, `@fontsource-variable/cormorant-garamond`, `@fontsource-variable/jost`, `@fontsource-variable/baloo-2`, `@fontsource-variable/lora`, `@fontsource-variable/work-sans`, `@fontsource/dm-serif-display` (weight `400`), `@fontsource-variable/libre-franklin`, `@fontsource-variable/ibm-plex-sans`, `@fontsource-variable/syne`. A variable font's file is `<family>-latin-wght-normal.woff2`. A static one's is `<family>-latin-400-normal.woff2`.

## Appendix E: The section contract

### E.1 The types

`src/site/contract/section.ts`. This file is public API.

```ts
import type { VNode } from 'preact';
import type { Content, ContentOf, SiteContent } from '../spec/content';
import type { Design, SectionInstance, SectionType } from '../spec/design';

export const BANDS = ['page', 'surface', 'tint', 'dark'] as const;
export type Band = (typeof BANDS)[number];

export const BEHAVIOURS = ['nav', 'reveal', 'carousel', 'form', 'action-bar', 'consent'] as const;
export type Behaviour = (typeof BEHAVIOURS)[number];

export interface PhotoShape {
  id: string;
  width: number;
  height: number;
  /** The widths a download writes for this shape, smallest first. */
  srcset: number[];
}

/** Every photo shape a layout may use. A layout names a shape and never a size of its own. */
export const PHOTO_SHAPES: Record<string, PhotoShape> = {
  'hero-tall': { id: 'hero-tall', width: 1280, height: 1600, srcset: [640, 960, 1280] },
  'hero-phone': { id: 'hero-phone', width: 960, height: 720, srcset: [640, 750, 960] },
  card: { id: 'card', width: 720, height: 540, srcset: [480, 720] },
  portrait: { id: 'portrait', width: 800, height: 1000, srcset: [480, 800] },
  avatar: { id: 'avatar', width: 160, height: 160, srcset: [160] },
  square: { id: 'square', width: 720, height: 720, srcset: [480, 720] },
  wide: { id: 'wide', width: 1920, height: 823, srcset: [960, 1440, 1920] },
};

export interface SlotShape {
  shape: string;
  /** When this shape applies, as a media query. Left out for the wide shape. */
  media?: string;
  /** The `sizes` value for this shape. */
  sizes: string;
}

export interface SlotSpec {
  /** What the layout calls the slot, for example "photo". */
  name: string;
  /** One shape, or a phone shape and a wide one. */
  shapes: SlotShape[];
}

export interface LayoutMeta {
  type: SectionType;
  layout: number;
  /** At most 40 characters, shown in the builder: "Text beside a photo". */
  name: string;
  /** One sentence, at most 90 characters. */
  description: string;
  band: Band;
  behaviours: Behaviour[];
  slots: SlotSpec[];
  /** A "few" layout shows at most 6 items and puts the rest behind "Show more". A "many" layout shows every item. */
  density: 'few' | 'many';
}

export interface RenderContext {
  mode: 'export' | 'preview';
  /**
   * The address of a link, the kit's way: relative, so the site works at a domain root and in a sub-folder.
   * A link to a section starts with "#". From the home page of a download it stays "#offers". From a legal page it becomes "../#contact".
   * In the preview every link is an in-page one that goes nowhere, because there is nowhere to go. (Task 1.15)
   */
  href: (target: string) => string;
  /** The file for a photo at a width. In a download: images/<id>-<shape>-<width>.webp. In the preview: the master copy. */
  photoSrc: (photoId: string, shapeId: string, width: number) => string;
  /** The grey placeholder for a shape. */
  placeholderSrc: (shapeId: string, width: number) => string;
  /** The starter's example wording, to mark marketing lines that still show it. */
  examples?: Content;
}

export interface LayoutProps {
  /** The whole design. A layout that needs the other sections, such as a header that lists them, reads it here. */
  design: Design;
  section: SectionInstance;
  content: ContentOf<SectionType>;
  site: SiteContent;
  ctx: RenderContext;
}

export type LayoutComponent = (props: LayoutProps) => VNode | null;

export interface LayoutModule {
  default: LayoutComponent;
  meta: LayoutMeta;
  css: string;
}

export const SECTION_NAMES: Record<SectionType, string> = {
  header: 'Header',
  hero: 'Hero',
  trust: 'Trust',
  offers: 'Offers',
  about: 'About',
  process: 'How it works',
  features: 'Features',
  gallery: 'Gallery',
  pricing: 'Pricing',
  reviews: 'Reviews',
  location: 'Location',
  faq: 'FAQ',
  cta: 'Call to action',
  contact: 'Contact and booking',
  footer: 'Footer',
};

/** What a section is called in the navigation. A type left out has no link. */
export const DEFAULT_NAV_LABELS: Partial<Record<SectionType, string>> = {
  offers: 'Services',
  about: 'About',
  process: 'How it works',
  features: 'Why us',
  gallery: 'Gallery',
  pricing: 'Pricing',
  reviews: 'Reviews',
  location: 'Find us',
  faq: 'FAQ',
  contact: 'Contact',
};
```

**Links.** A layout never writes `href="#section"` of its own. It calls `ctx.href('#section')`, which gives `#section` on the home page of a download, `../#section` on a legal page, and an inert link in the preview (Task 1.15). The same helper gives the address of a legal page: `ctx.href('/privacy/')`. A layout that links to a section by hand passes every test on the home page and breaks on a legal page. `href` is part of the contract from Task 1.6 on: until Task 1.15 it gives its target unchanged, which is what the home page of a download needs.

**The whole design.** `LayoutProps.design` is the design the layout is being rendered for. A layout that depends only on its own section does not have to read it. One that needs the other sections, such as a header that lists every section with a navigation label and links its button to the first `contact` section, reads `design.sections`. Task 1.6 creates this file, because the shared parts import it. Task 1.7 adds the rest of the contract's folder.

### E.2 The lint and the band rhythm

`src/site/contract/lint.ts`:

```ts
import postcss, { type AtRule, type Declaration } from 'postcss';
import type { SectionType } from '../spec/design';
import { ALPHA_STEPS, COLOUR_ROLES } from '../tokens/roles';
import { STYLE_TOKENS } from '../themes/tokens';

export interface LintError {
  line: number | undefined;
  message: string;
}

/** The one token of the base stylesheet that is not a style token: the smallest touch target. */
const LAYOUT_TOKENS = ['tap-min'];

/** The tokens that hold a font. A layout takes its fonts from these, and from nowhere else. */
const FONT_TOKENS = new Set(['font-display', 'font-body']);

/**
 * Every colour CSS can name with a word. `transparent` and `currentColor` are not here, because neither names a
 * colour of its own: the first lets what is behind show through, and the second is the colour of the text around it.
 *
 * After the colours that CSS Color 4 names come the system colours, which a browser names with a word and draws from
 * the desktop. None of them comes from the theme. The first 19 are the system colours of CSS Color 4, section 2.3.
 * The next 23 are the older ones that section keeps, which browsers still read. The last three are keywords of Blink
 * and WebKit: a browser reads each as a colour, although it starts with a hyphen. Every word is written in lower case,
 * because CSS reads a keyword without its case, and so does this check.
 */
export const NAMED_COLOURS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black', 'blanchedalmond', 'blue',
  'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue', 'cornsilk',
  'crimson', 'cyan', 'darkblue', 'darkcyan', 'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki',
  'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink', 'deepskyblue',
  'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite',
  'gold', 'goldenrod', 'gray', 'green', 'greenyellow', 'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory',
  'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
  'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon', 'lightseagreen',
  'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen',
  'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen',
  'mediumslateblue', 'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
  'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange', 'orangered', 'orchid',
  'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum',
  'powderblue', 'purple', 'rebeccapurple', 'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown',
  'seagreen', 'seashell', 'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
  'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
  // The system colours of CSS Color 4, section 2.3.
  'accentcolor', 'accentcolortext', 'activetext', 'buttonborder', 'buttonface', 'buttontext', 'canvas', 'canvastext',
  'field', 'fieldtext', 'graytext', 'highlight', 'highlighttext', 'linktext', 'mark', 'marktext', 'selecteditem',
  'selecteditemtext', 'visitedtext',
  // The older system colours, which browsers still read.
  'activeborder', 'activecaption', 'appworkspace', 'background', 'buttonhighlight', 'buttonshadow', 'captiontext',
  'inactiveborder', 'inactivecaption', 'inactivecaptiontext', 'infobackground', 'infotext', 'menu', 'menutext',
  'scrollbar', 'threeddarkshadow', 'threedface', 'threedhighlight', 'threedlightshadow', 'threedshadow', 'window',
  'windowframe', 'windowtext',
  // The keywords of Blink and WebKit.
  '-webkit-activelink', '-webkit-focus-ring-color', '-webkit-link',
] as const;
const NAMED = new Set<string>(NAMED_COLOURS);

/** The functions that make a colour out of numbers. `color-mix` is not one of them: it only mixes what it is given. */
const COLOUR_FUNCTIONS = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'light-dark', 'device-cmyk',
]);

/** A keyword that sets no value of its own. */
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);

/**
 * The words that name the style of a line, as a border and an outline take them. `--border-style` holds one of them,
 * so a second one written beside it makes a value that no browser draws.
 */
const LINE_STYLES = new Set(['none', 'hidden', 'dotted', 'dashed', 'solid', 'double', 'groove', 'ridge', 'inset', 'outset']);

/** A value that takes the style of its line from the token. */
const TAKES_STYLE = /var\(\s*--border-style\b/i;

/**
 * What the `font` shorthand may hold besides a family: its style, its weight, its stretch and its size.
 * The system fonts are not here. Each of them sets the family to one of the system's own.
 */
const FONT_WORDS = new Set([
  'normal', 'italic', 'oblique', 'small-caps', 'bold', 'bolder', 'lighter',
  'ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded',
  'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger',
]);

/**
 * The system fonts of the `font` shorthand. Each sets the size, the weight and the family to those of the system, so
 * each is refused as what it is and not as a family. The first six are of CSS itself. The seventh is of Blink and
 * WebKit, and it sets the three to those of a form control.
 */
const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar', '-webkit-control']);

/** The maths that holds a size or a line height in `font`. Each of these names no family. */
const MATH = new Set(['calc', 'min', 'max', 'clamp']);

/**
 * The at-rules a layout writes, each read without its case: conditions on the width and on what a browser supports, and
 * an animation, with or without a prefix. Every other at-rule is refused by its name. `@media`, `@supports` and
 * `@container` pass without a prefix only: no browser ever wrote one with a prefix.
 */
const AT_RULES_ALLOWED = new Set(['media', 'supports', 'container', 'keyframes']);

/**
 * What the at-rules do that a stylesheet is most tempted to write. `stylesheet` is "a layout's stylesheet" for a
 * layout and "this stylesheet" for any other. Every other at-rule is refused without a reason of its own.
 */
const WHAT_IT_DOES: Record<string, (stylesheet: string) => string> = {
  import: () => 'brings in a stylesheet from another file, which may be on another server',
  'font-face': () => 'loads a font, and fonts belong to themes',
  namespace: (stylesheet) => `names an address, and ${stylesheet} holds none`,
};

/**
 * The properties whose value CSS reads as text. A quoted string is refused in every other property: this check takes
 * one out of a value before it reads the words, and CSS reads it as a file in `image()`, `image-set()` and `cross-fade()`.
 */
const TEXT_PROPERTIES = new Set(['content', 'grid', 'grid-area', 'grid-template', 'grid-template-areas']);

/** The property of a declaration as CSS reads a property, without its case: `FONT` is `font`. A variable is not read this way: its name keeps its case. */
const propertyOf = (decl: Declaration): string => decl.prop.toLowerCase();

/** Whether a declaration sets one of the two font tokens. A variable keeps its case, so `--Font-Display` is not one. */
const setsAFont = (decl: Declaration): boolean => decl.prop.startsWith('--') && FONT_TOKENS.has(decl.prop.slice(2));

/** Functions whose words are names, such as a counter, and not values. `url` is not here: a layout's stylesheet holds no address. */
const NAME_FUNCTIONS = new Set(['attr', 'counter', 'counters', 'string', 'env']);

/** One word of a value: a name or a number written as CSS writes it, and the function it sits in. */
type Word = { name: string; inside: string; isFunction: boolean };

const WITHOUT_COMMENT = /\/\*[\s\S]*?\*\//g;
const WITHOUT_TEXT = /"[^"]*"|'[^']*'/g;
const QUOTED = /"[^"]*"|'[^']*'/;
const WORDS = /[+-]?(?:\d+\.?\d*|\.\d+)[\w%.-]*|[a-z_-][\w-]*|#[0-9a-f]{3,8}|[(),/]|\S/gi;

/** Reads a value as its words. Comments, quoted text, numbers and punctuation are left out. */
function words(value: string): Word[] {
  const out: Word[] = [];
  const stack: string[] = [];
  const tokens = value.replace(WITHOUT_COMMENT, ' ').replace(WITHOUT_TEXT, ' ').match(WORDS) ?? [];
  let namesFunction = false;
  for (const [at, token] of tokens.entries()) {
    if (token === '(' && !namesFunction) stack.push('');
    if (token === ')') stack.pop();
    // A word starts with a letter, an underscore or "#", or with a hyphen and a letter: "-webkit-link" is a word. A
    // hyphen on its own is not one, as the minus of "calc(1rem - 2px)".
    if (/^[a-z_#]|^-?[a-z_]/i.test(token)) {
      const name = token.toLowerCase();
      const isFunction = tokens[at + 1] === '(';
      // A function is found by its own name. A word is found by the function it sits in.
      if (isFunction) stack.push(name);
      out.push({ name, inside: stack.at(isFunction ? -2 : -1) ?? '', isFunction });
    }
    namesFunction = tokens[at + 1] === '(' && /^[a-z_]/i.test(token);
  }
  return out;
}

/**
 * What a stylesheet is to the check. A layout's is read with the class its rules are written under, "s-faq-1". One
 * that is no layout's is read without a class, and `theme` says whether it is a theme's: only there may a font be set.
 */
type Sheet = { layout: true; root: string } | { layout: false; theme: boolean };

/**
 * Reads a stylesheet and refuses anything that is not a token. Two rules belong to a layout alone: every rule of its
 * stylesheet is written under its own root class, and it sets no variable but its own. A stylesheet that is no layout's
 * is held to every other rule here. `theme` says whether it is a theme's stylesheet, which alone may set a font.
 */
function lintSheet(css: string, whose: Sheet): LintError[] {
  const errors: LintError[] = [];
  const layout = whose.layout;
  // The class a layout's rules are written under: "s-faq-1". A stylesheet that is no layout's has none.
  const root = whose.layout ? whose.root : undefined;
  // Whether a theme's stylesheet is read: only there may a font family be named.
  const theme = !whose.layout && whose.theme;
  let sheet: postcss.Root;
  try {
    sheet = postcss.parse(css);
  } catch (error) {
    return [{ line: undefined, message: `The stylesheet cannot be read: ${(error as Error).message}` }];
  }

  // The variables the stylesheet sets itself, by name without the dashes: "--s-faq-1-gap: 4px" is kept as
  // "s-faq-1-gap". A layout sets its own only, whose name starts with "--s-faq-1-"; any other stylesheet sets what it
  // needs. Every value of a name is kept, because a stylesheet may set one in more than one rule, and a browser draws
  // the first.
  const own = new Map<string, string[]>();
  sheet.walkDecls(/^--/, (decl) => {
    if (layout && !decl.prop.startsWith(`--${root}-`)) return;
    own.set(decl.prop.slice(2), [...(own.get(decl.prop.slice(2)) ?? []), decl.value]);
  });
  const STYLE = new Set<string>(STYLE_TOKENS);
  const known = new Set<string>([...COLOUR_ROLES, ...STYLE, ...LAYOUT_TOKENS, ...own.keys()]);
  /**
   * The see-through steps of the roles, without their dashes: "ink-05" and "ink-15". A step is one of ALPHA_STEPS,
   * written with two digits as `alphaSteps()` names it. Any other name that starts like a role is an unknown token.
   */
  const STEPS = new Set(COLOUR_ROLES.flatMap((role) => ALPHA_STEPS.map((step) => `${role}-${String(step).padStart(2, '0')}`)));
  const lineOf = (node: { source?: { start?: { line: number } } }): number | undefined => node.source?.start?.line;

  // An at-rule is read without its case, as CSS reads it: "@IMPORT" is "@import". What an allowed one holds is read
  // below, like the rest: every declaration is read wherever it stands.
  sheet.walkAtRules((rule) => {
    const name = rule.name.toLowerCase();
    // A backslash spells what follows the name another way, such as "@media (min-width: \360 0px)". This check reads
    // none of it. The name itself is read by postcss, which reads no at-rule whose name holds a backslash.
    if (rule.params.includes('\\')) {
      errors.push({
        line: lineOf(rule),
        message: `The at-rule @${rule.name} is written with a backslash in what follows its name, which this check does not read. Write it as CSS names it.`,
      });
    }
    // A name of @keyframes is one for the whole page, whatever file writes it: the last rule of a name wins. So a
    // layout names each of its animations with its own prefix, as it names its variables, and no two share a name.
    // A stylesheet that is no layout's has no prefix of its own, and is not held for the name of its animations.
    if (layout && name.endsWith('keyframes') && !rule.params.trim().startsWith(`${root}-`)) {
      errors.push({
        line: lineOf(rule),
        message: `The animation "${rule.params.trim()}" is not named after the layout. A name of @keyframes is one for the whole page, whatever file writes it: start it with "${root}-", as "${root}-spin" does.`,
      });
    }
    if (AT_RULES_ALLOWED.has(name) || name.endsWith('-keyframes')) return;
    // The reason names the stylesheet it is about: "a layout's stylesheet" for a layout, and "this stylesheet" for any other.
    const does = WHAT_IT_DOES[name]?.(layout ? "a layout's stylesheet" : 'this stylesheet');
    const why = does
      ? `: @${name} ${does}`
      : '. This check knows what @media, @supports, @container and @keyframes do with the rules they hold, and of no other at-rule';
    errors.push({
      line: lineOf(rule),
      message: layout ? `A layout does not write @${name} in its stylesheet${why}.` : `This stylesheet does not write @${name}${why}.`,
    });
  });

  /**
   * Takes every `var()`, every `attr()` or every `env()` out of a value, from the outside in, and hands each one to
   * `found` with its first argument and, when it has one, what it falls back to. A call that is never closed is left
   * alone, as a browser leaves it. The first argument of `attr()` and of `env()` is a name and not a value, so it is
   * handed over as nothing.
   */
  const without = (name: 'var' | 'attr' | 'env', value: string, found: (first: string, fallback: string | undefined) => void): string => {
    const open = new RegExp(`\\b${name}\\(`, 'i').exec(value);
    if (!open) return value;
    const from = open.index;
    let depth = 0;
    let comma = -1;
    let end = -1;
    for (let at = from + open[0].length - 1; at < value.length; at++) {
      const char = value[at];
      if (char === '(') depth++;
      else if (char === ')') {
        depth--;
        if (depth === 0) {
          end = at;
          break;
        }
      } else if (char === ',' && depth === 1) comma = at;
    }
    if (end === -1) return value;
    const inside = value.slice(from + open[0].length, end);
    const cut = comma === -1 ? inside.length : comma - from - open[0].length;
    // A token is named without its dashes, as everywhere in this file: "--ink" is looked up as "ink".
    found(name === 'var' ? inside.slice(0, cut).trim().replace(/^--/, '') : '', comma === -1 ? undefined : inside.slice(cut + 1).trim());
    return without(name, `${value.slice(0, from)} ${value.slice(end + 1)}`, found);
  };

  /**
   * The first raw colour in a value whose `var()`, `attr()` and `env()` are taken out: a colour written as a number, or
   * one named with a word. In `font` and in `font-family` a word is not read as a colour: "menu" is a system font
   * there, which `readFont` refuses as one, and a system colour in any other property.
   */
  const rawColour = (value: string, aWordIsAColour = true): string | undefined => {
    for (const { name, inside, isFunction } of words(value)) {
      if (name.startsWith('#')) return name;
      if (isFunction && COLOUR_FUNCTIONS.has(name)) return `${name}()`;
      if (aWordIsAColour && !isFunction && !NAME_FUNCTIONS.has(inside) && NAMED.has(name)) return name;
    }
    return undefined;
  };

  /** Reads what a `var()`, an `attr()` or an `env()` falls back to, when it falls back to anything. */
  const readFallback = (decl: Declaration, fallback: string | undefined): void => {
    if (fallback !== undefined) readValue(decl, fallback);
  };

  /**
   * Reads a value for what this check cannot read, for a token that does not exist and for a raw colour: in the value,
   * in the value of a variable the stylesheet sets and in what each `var()`, each `attr()` and each `env()` falls back to.
   */
  const readValue = (decl: Declaration, value: string): void => {
    // A backslash spells a word another way, such as `\72 ed` for "red". Nothing after it is read.
    if (value.replace(WITHOUT_COMMENT, ' ').includes('\\')) {
      errors.push({
        line: lineOf(decl),
        message: `A backslash is not allowed in "${decl.prop}". This check reads a value word by word, and a backslash spells a word another way.`,
      });
      return;
    }
    // Where CSS reads a quoted string as text, this check reads it as text too: nothing inside it is read.
    const text = TEXT_PROPERTIES.has(propertyOf(decl)) ? value.replace(WITHOUT_TEXT, ' ') : value;
    // What `attr()` falls back to is read as what `var()` falls back to: "attr(data-tone type(<color>), red)" holds a raw colour.
    const noAttr = without('attr', text, (_name, fallback) => readFallback(decl, fallback));
    // What `env()` falls back to is read the same way: "env(x, red)" holds a raw colour.
    const noEnv = without('env', noAttr, (_name, fallback) => readFallback(decl, fallback));
    const rest = without('var', noEnv, (token, fallback) => {
      if (!known.has(token) && !STEPS.has(token)) {
        errors.push({ line: lineOf(decl), message: `An unknown token (--${token}) in "${decl.prop}".` });
      }
      readFallback(decl, fallback);
    });
    // --border-style is the style of the line itself. A line-style word written beside it makes "1px solid solid",
    // which no browser draws, and every word of that value is still a token or a word this check reads, so nothing
    // else here could see it (issue #71).
    const twice = TAKES_STYLE.test(decl.value) ? words(rest).find((word) => !word.isFunction && LINE_STYLES.has(word.name)) : undefined;
    if (twice) {
      errors.push({
        line: lineOf(decl),
        message: `"${decl.prop}" names the style of the line twice: var(--border-style) is that style, and "${twice.name}" is written beside it. A browser reads "1px solid solid" and draws no border. Write var(--border-w) var(--border-style) var(--line).`,
      });
    }
    // Inside an address this check would read nothing, so a colour could hide there.
    if (words(rest).some((word) => word.isFunction && word.name === 'url')) {
      errors.push({
        line: lineOf(decl),
        message: `A url() is not allowed in "${decl.prop}". ${layout ? "A layout's stylesheet" : 'This stylesheet'} holds no address: a file it linked would have no address that moves with a generated site.`,
      });
    }
    // In `font` and in `font-family` a word is a family or a word of the shorthand, and never a colour.
    const property = propertyOf(decl);
    const colour = rawColour(rest, property !== 'font' && property !== 'font-family');
    if (colour) {
      errors.push({ line: lineOf(decl), message: `A raw colour ("${colour}") is not allowed in "${decl.prop}". Use a token.` });
    }
  };

  /**
   * Reads `font` and `font-family`, whatever their case. A family is one of the two font tokens, or a variable the
   * stylesheet sets that holds one. In `font`, a style token, a number and the words of style, weight and size go
   * beside it.
   */
  const readFont = (decl: Declaration, value: string, depth: number): void => {
    // The shorthand is read without its case, as CSS reads a property: "FONT" is "font".
    const shorthand = propertyOf(decl) === 'font';
    const say = (what: string, kind = 'A hard-coded font'): void => {
      errors.push({
        line: lineOf(decl),
        message: `${kind} (${what}) is not allowed in "${decl.prop}". Use var(--font-display) or var(--font-body).`,
      });
    };
    const quoted = QUOTED.exec(value.replace(WITHOUT_COMMENT, ' '))?.[0];
    if (quoted) say(quoted);
    // What `env()` falls back to is read as a font, as what `var()` falls back to is.
    const noEnv = without('env', value, (_name, fallback) => {
      if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
    });
    const rest = without('var', noEnv, (token, fallback) => {
      if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
      if (FONT_TOKENS.has(token) || CSS_WIDE.has(token) || !known.has(token)) return;
      // In `font` a style token is the weight, the size or the line height. It names no family.
      if (shorthand && STYLE.has(token)) return;
      // Every value of the variable is read: it may be set in more than one rule, and a browser draws the first.
      const mine = own.get(token);
      if (mine === undefined || depth >= 8) say(`--${token}, which does not hold a font`);
      else for (const each of mine) readFont(decl, each, depth + 1);
    });
    for (const { name, isFunction } of words(rest)) {
      if (CSS_WIDE.has(name) || (shorthand && FONT_WORDS.has(name))) continue;
      // The maths holds the size or the line height, as "clamp(1rem, 2vw, 1.5rem)" does: it names no family.
      if (shorthand && isFunction && MATH.has(name)) continue;
      // A system font is refused as what it is: each of them sets the family to one of the system's own.
      const system = shorthand && SYSTEM_FONTS.has(name);
      say(system ? name : `"${name}"`, system ? 'A font of the system' : undefined);
    }
  };

  // Every declaration is read for a variable it may not set and for a quoted string, and every value is read, with the
  // value of a variable the stylesheet sets: a raw colour is one wherever it is written. A property is read without its
  // case, as CSS reads it, so under FONT a font is read as under font.
  sheet.walkDecls((decl) => {
    const property = propertyOf(decl);
    // A backslash spells a property another way, such as "\66 ont" for "font". This check reads none of it.
    if (decl.prop.includes('\\')) {
      errors.push({
        line: lineOf(decl),
        message: `The property "${decl.prop}" is written with a backslash, which this check does not read. Write the property as CSS names it.`,
      });
    }
    if (layout) {
      // A layout sets no variable but its own, whose name starts with "--s-faq-1-". A font of the theme, a colour role
      // or a style token set in a rule of the layout would be drawn inside that rule, and nowhere else.
      if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {
        const font = FONT_TOKENS.has(decl.prop.slice(2));
        errors.push({
          line: lineOf(decl),
          message: font
            ? `A layout does not set ${decl.prop}: it is a font of the theme. Use var(${decl.prop}) where the layout needs it.`
            : `A layout does not set ${decl.prop}: a layout sets no variable but its own, and the ones it sets start with "--${root}-", as "--${root}-gap" does.`,
        });
      }
    } else if (!theme && setsAFont(decl)) {
      // A stylesheet that is no theme's does not set a font: a font is a theme's to choose.
      errors.push({
        line: lineOf(decl),
        message: `This stylesheet does not set ${decl.prop}: a font belongs to a theme. Set it in a theme's stylesheet, where a family may be named.`,
      });
    }
    // A quoted string is taken out of a value before its words are read, so nothing in it is read, and CSS reads one as
    // a file in image(), image-set() and cross-fade(). Where CSS reads it as text, it is allowed. A theme names its two
    // fonts in their definitions, and nowhere else: there, and only there, no quoted string is looked for.
    const quoted = theme && setsAFont(decl) ? undefined : QUOTED.exec(decl.value.replace(WITHOUT_COMMENT, ' '))?.[0];
    if (quoted && !TEXT_PROPERTIES.has(property)) {
      errors.push({
        line: lineOf(decl),
        message: `A quoted string (${quoted}) is not allowed in "${decl.prop}". This check takes a quoted string out of a value before it reads its words, and CSS reads one as a file in image(), image-set() and cross-fade(). It is allowed in content, in grid, in grid-area, in grid-template and in grid-template-areas, where CSS reads it as text.`,
      });
    }
    readValue(decl, decl.value);
    if (property === 'font' || property === 'font-family') readFont(decl, decl.value, 0);
  });

  /**
   * The layout's own class, and each class that starts with it, a hyphen and a letter: ".s-faq-1" and ".s-faq-1-inner".
   * After the number comes a letter and never a digit, so no class of layout 1 reads like a class of layout 11.
   * A stylesheet that is no layout's has no class of its own, and every class is allowed in it.
   */
  const ownClass = new RegExp(`^${root}(?:-[a-z][a-z0-9-]*)?$`);
  const otherLayout = /^s-[a-z]+-\d+/;

  sheet.walkRules((rule) => {
    const parent = rule.parent as AtRule | undefined;
    if (parent?.type === 'atrule' && parent.name.toLowerCase().endsWith('keyframes')) return;
    // A backslash spells a class another way, such as ".s-faq-\32 -x" for the class of another layout. This check reads none of it.
    if (rule.selector.includes('\\')) {
      errors.push({
        line: lineOf(rule),
        message: `The selector "${rule.selector}" is written with a backslash, which this check does not read. Write each class as it is named.`,
      });
      return;
    }
    if (!layout) return;
    for (const selector of rule.selectors) {
      const classes = [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
      // A class of another layout is refused even when the rule holds this layout's class too: a layout never styles another.
      const stranger = classes.find(
        (name) => !ownClass.test(name) && (otherLayout.test(name) || name.startsWith(`${root}-`)),
      );
      if (stranger) {
        const why = stranger.startsWith(`${root}`)
          ? 'does not follow the naming: after the number comes a hyphen and a letter'
          : 'belongs to another layout';
        errors.push({
          line: lineOf(rule),
          message: `The selector "${selector}" is outside its own root class .${root}: the class ".${stranger}" ${why}.`,
        });
      } else if (!classes.some((name) => ownClass.test(name))) {
        errors.push({ line: lineOf(rule), message: `The selector "${selector}" is outside its own root class .${root}.` });
      }
    }
  });

  return errors;
}

/** Reads a layout's stylesheet and refuses anything that is not a token under the layout's own root class. */
export function lintLayoutCss(css: string, type: SectionType, layout: number): LintError[] {
  return lintSheet(css, { layout: true, root: `s-${type}-${layout}` });
}

/**
 * Reads a stylesheet that is no layout's: the base, the shared parts, or a theme's. It is held to every rule a layout's
 * is held to but two, its own root class and its own variables. A stylesheet that is no theme's does not set the two
 * font tokens. In a theme's stylesheet, where `theme` is `true`, a font family may be named in their definitions and
 * nowhere else. The name of an animation is not held: a stylesheet that is no layout's has no prefix of its own.
 */
export function lintSheetCss(css: string, theme = false): LintError[] {
  return lintSheet(css, { layout: false, theme });
}
```

**What the check reads.** It holds a layout's stylesheet to seven rules. It reads every value, and also every value of a variable the layout sets and what a `var()`, an `attr()` or an `env()` falls back to. A property and the name of an at-rule are read without their case, as CSS reads them: `FONT` is `font`, and `@MEDIA` is `@media`.

- **Tokens only.** A colour is a colour role (`--ink`), or a see-through step of one (`--ink-15`). A step is one of the eleven of `ALPHA_STEPS`, written with two digits as `alphaSteps()` names it, so `--ink-5` and `--ink-99` are unknown tokens. A font is `--font-display` or `--font-body`. Everything else is a style token of D.2, `--tap-min`, or a variable the layout set itself under its own class (`--s-faq-1-gap`). `color-mix()` of tokens is allowed. A variable the layout sets in more than one rule is read at each of its values, because a browser draws the first: one set to `Arial` in a rule and to `var(--font-body)` in another is refused.
- **No variable but its own.** A layout sets no variable but its own: one whose name starts with `--s-<type>-<n>-`, as `--s-faq-1-gap` does. Refused: any other declaration whose property starts with `--`, in any rule of the layout, on its root class or on an inner one: a font token (`--font-body`, `--font-display`), a colour role (`--ink`) or a style token (`--text-body`, `--tap-min`). Inside that rule a browser would draw the layout's value and not the theme's, and a layout could lower the smallest touch target. The message for a font token says to use `var(--font-body)` or `var(--font-display)`.
- **No colour and no font of its own.** Refused: a colour written as a number (`#fff`, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`), every colour CSS can name with a word, the system colours a browser names with a word and draws from the desktop included (`Canvas`, `LinkText`, `Mark`, `ButtonBorder`, `WindowText`, and `-webkit-link` and `-webkit-focus-ring-color`, which start with a hyphen), and a family named in `font` or in `font-family`, the system fonts included (`caption`, `icon`, `menu`, `message-box`, `small-caption`, `status-bar` and `-webkit-control`), because each of them sets the family to one of the system's own. In `font`, a style token, a number and the maths that holds the size or the line height (`calc()`, `min()`, `max()`, `clamp()`) go beside the font: `font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display)` and `font: clamp(1rem, 2vw, 1.5rem)/1.3 var(--font-display)`. `transparent`, `currentColor` and the CSS-wide keywords name nothing of their own, so they pass. In `font` and in `font-family` a word is read as a font and never as a colour: `menu` is a system font there, and a system colour in any other property.
- **Nothing this check cannot read.** Refused: every `url()`, because a colour inside an address would hide from a check that reads words, and because a file linked from a layout's stylesheet would have no address that moves with a generated site; every at-rule but `@media`, `@supports`, `@container` and `@keyframes`, because this check knows what those four do with the rules they hold and of no other at-rule: `@import` brings in a stylesheet from another file, which may be on another server, `@font-face` loads a font, which belongs to a theme, and `@namespace` names an address. Of the four, `@keyframes` alone passes with a prefix: `@-webkit-keyframes` passes and `@-webkit-media` is refused. What the four hold is read like the rest, so a colour, a font or a `url()` inside one is refused. A quoted string is refused in every value but those of `content`, `grid`, `grid-area`, `grid-template` and `grid-template-areas`, where CSS reads it as text: elsewhere this check would take it out of the value before reading its words, and CSS reads it as a file in `image()`, `image-set()` and `cross-fade()`. A backslash is refused in a value, in a selector, in a property name (`\66 ont` for `font`) and in what follows the name of an at-rule (`@media (min-width: \360 0px)`), because it can spell a colour, a property or a class another way; in the name of an at-rule itself postcss reads no stylesheet at all. What `env()` falls back to is read as what `var()` falls back to: `env(x, red)` holds a raw colour. No stylesheet of a layout in this plan holds any of them.
- **Its own root class.** The selector of every rule holds the layout's class, alone or followed by a hyphen and a name: `.s-faq-1`, `.s-faq-1-inner`, `.js .s-faq-1-item`. The class of another layout, and of the same layout with another number, is refused, also when the rule holds this layout's class too. After the number comes a hyphen and a letter, never a digit, so that no class of layout 1 reads like a class of layout 11.
- **Its own animation.** The name of an animation starts with the layout's own prefix `s-<type>-<n>-`, as its variables do: `@keyframes s-faq-1-fade` passes and `@keyframes fade` is refused. A name of `@keyframes` is one for the whole page, whatever file writes it, and the last rule of a name wins, so no two layouts may share one.
- **No border that names its line style twice.** Refused: a value that uses `var(--border-style)` and, beside it, a word that names the style of a line (`none`, `hidden`, `dotted`, `dashed`, `solid`, `double`, `groove`, `ridge`, `inset`, `outset`). `--border-style` is the style of the line itself, so a border that writes `solid` beside it reads as `1px solid solid`, and no browser draws it (issue #71). `border: var(--border-w) var(--border-style) var(--line)` passes, and so does `border: var(--btn-border-w) solid transparent`, which names the style once.

**A stylesheet that is no layout's.** `lintSheetCss(css, theme)` reads the base, the shared parts and a theme the way `lintLayoutCss` reads a layout, and `tests/unit/lint.test.ts` holds every stylesheet under `src/site/themes/styles` and under `src/site/parts` up to it, each read from the disk. Every rule above holds there but two, the ones that belong to a layout alone: its own root class and its own variables. Every variable such a stylesheet sets is its own. The name of an animation is not held there: no stylesheet of this plan writes one, and a theme will name its own in Task 2.1.

- **A font belongs to a theme.** A stylesheet that is no theme's does not set `--font-display` or `--font-body`, whatever the value. `theme` is `false` for the base and for the parts, and the message says to set a font in a theme's stylesheet.
- **The one exception.** In a theme's stylesheet, where `theme` is `true`, a font family may be named in the definitions of `--font-display` and `--font-body`, and nowhere else. Sunlit's stylesheet names `"Fraunces"` and `"Inter"` there. In any rule of the same stylesheet a family named in `font` or in `font-family` is refused, as it is in a layout, and a quoted string is refused anywhere else, as in any stylesheet. The rest of each definition is read like any value: a `url()`, a raw colour or an unknown token there is refused.
- Everything else is read as it is for a layout: no raw colour, no `url()`, no backslash in a value, in a selector, in a property name or in what follows the name of an at-rule, no token that nothing makes, no at-rule outside the allow-list, and what `env()`, `attr()` and `var()` fall back to. The messages say "This stylesheet" where a layout's say "A layout".

The test makes a known-bad copy of each stylesheet on the disk, with one line that breaks a rule, under `artifacts/` and never in the file, reads it back and expects the refusal with its message. So no rule of the second way passes by reading nothing.

`src/site/contract/bands.ts`:

```ts
import type { Band } from './section';

/** Two neighbours never share a band, unless both use the page background. The second one gives way. */
export function resolveBands(bands: Band[]): Band[] {
  return bands.map((band, i) => (i > 0 && band !== 'page' && band === bands[i - 1] ? 'page' : band));
}
```

### E.3 The catalog

`src/site/contract/catalog.ts`. It finds every layout folder. A new layout adds a folder and edits nothing.

```ts
import { SECTION_TYPES, type Catalog, type SectionType } from '../spec/design';
import { THEMES } from '../themes';
import { COLOUR_PRESETS } from '../tokens/presets';
import type { LayoutComponent, LayoutMeta, LayoutModule } from './section';

type Module = { default: LayoutComponent; meta: LayoutMeta };

const modules = import.meta.glob('/src/site/sections/*/*/index.tsx', { eager: true }) as Record<string, Module>;
const styles = import.meta.glob('/src/site/sections/*/*/style.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Every layout there is, keyed "<type>-<n>", in section order and then by number. */
export const LAYOUTS = new Map<string, LayoutModule>();
for (const type of SECTION_TYPES) {
  const found = Object.entries(modules)
    .map(([path, mod]) => ({ path, mod, match: new RegExp(`/sections/${type}/(\\d+)/index\\.tsx$`).exec(path) }))
    .filter((entry) => entry.match !== null)
    .sort((a, b) => Number(a.match![1]) - Number(b.match![1]));
  for (const { path, mod, match } of found) {
    const key = `${type}-${match![1]}`;
    const css = styles[path.replace(/index\.tsx$/, 'style.css')];
    if (typeof css !== 'string') throw new Error(`The layout ${key} has no style.css.`);
    if (mod.meta.layout !== Number(match![1])) throw new Error(`The layout ${key} says its number is ${mod.meta.layout}.`);
    LAYOUTS.set(key, { default: mod.default, meta: mod.meta, css });
  }
}

export const getLayout = (type: SectionType, layout: number): LayoutModule | undefined => LAYOUTS.get(`${type}-${layout}`);

export const layoutCss = (type: SectionType, layout: number): string => getLayout(type, layout)?.css ?? '';

export const layoutsOf = (type: SectionType): number[] =>
  [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`)).map((key) => Number(key.slice(type.length + 1)));

export const catalog: Catalog = {
  layouts: { layoutsOf },
  themeIds: THEMES.map((theme) => theme.id),
  presetIds: COLOUR_PRESETS.map((preset) => preset.id),
};
```

### E.4 The worked example: `faq/1`

Every one of the 150 layouts has these three files and this shape.

`src/site/sections/faq/1/meta.ts`:

```ts
import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 1,
  name: 'Single column list',
  description: 'Questions stack in one column. Each opens and closes on its own.',
  band: 'page',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
```

`src/site/sections/faq/1/index.tsx`:

```tsx
import { Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Faq1({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-1-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        <div class="s-faq-1-list">
          {faq.items.map((item, index) => (
            <details class="s-faq-1-item" key={index} data-reveal={index < 6 ? '' : undefined}>
              <summary class="s-faq-1-question">
                <span>{item.question}</span>
                <Icon name="plus" class="s-faq-1-icon" />
              </summary>
              <div class="s-faq-1-answer">
                <p>{item.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
```

`src/site/sections/faq/1/style.css`:

```css
.s-faq-1-inner { display: grid; gap: var(--space-content); }
.s-faq-1-list { border-top: var(--border-w) var(--border-style) var(--line); }
.s-faq-1-item { border-bottom: var(--border-w) var(--border-style) var(--line); }
.s-faq-1-question {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-gap);
  min-height: var(--tap-min);
  padding-block: var(--pad-item);
  color: var(--ink);
  font-weight: var(--weight-bold);
  cursor: pointer;
  list-style: none;
}
.s-faq-1-question::-webkit-details-marker { display: none; }
.s-faq-1-question:focus-visible { outline-offset: -3px; }
.s-faq-1-icon { flex: none; color: var(--action-text); transition: rotate 0.3s var(--ease-out); }
.s-faq-1-item[open] .s-faq-1-icon { rotate: 45deg; }
.s-faq-1-answer { padding-block-end: var(--pad-item); max-width: 65ch; }
```

What this example shows, and what every layout does:

- The root comes from `Section`. The layout writes no `<section>` tag, no `id`, and no band. When an interaction looks for a mark on the root, such as the `data-nav` of a header, the layout gives that attribute to `Section`.
- `index.tsx` exports two things: the layout as `default`, and its `meta` by name. The catalog needs both from every layout.
- Every colour is a token. The heading colour, the line colour and the icon colour each have a role.
- Every piece of wording comes from `content`. There is no business copy in the file.
- An optional text that is blank is left out, as one that is not there. Blank is empty, only spaces, or made only of characters a reader cannot see. Nothing requires an optional text, so `validateContent` lets a blank one pass and counts it as missing (B.3). So where a layout decides to draw an optional text of its own, it asks `shown` from the parts (D.3), which asks `isBlank`, and never only whether the text is there: `const eyebrow = shown(hero.eyebrow)`, and then `{eyebrow ? <p class="ui-eyebrow">{eyebrow}</p> : null}`. A text with words is drawn as it was typed. A text that another falls back on is asked for in the same way: `shown(footer.copyrightName) ?? site.businessName`. A value a layout writes into an attribute is asked for too, such as the phone number the form of `contact-1` carries. The contract test of Task 1.9 holds every layout to this.
- The heading passes through `SectionHeading`, which marks it when it is still an example.
- A question is a native expand/collapse element, so it works without JavaScript.
- The class of every rule starts with the layout's root class. The selector `.s-faq-1-item[open] .s-faq-1-icon` does too.

A layout that writes a marketing line anywhere else spreads `isSample(ctx, section.id, path, value)` onto the element that holds the text, with the path the rules use (`"eyebrow"`, `"items.0.description"`):

```tsx
<p class="s-offers-1-text" {...isSample(ctx, section.id, `items.${index}.description`, item.description)}>{item.description}</p>
```

The element that carries `data-sample` holds the text directly, with nothing between the tag and the words.

`Eyebrow`, `Chip` and `Figure` take the same spread and put it on the element that holds the text: `<Figure value={fact.value} label={fact.label} {...isSample(ctx, section.id, 'facts.' + index + '.label', fact.label)} />` marks the label and not the figure, since the label is the marketing line and the figure is a fact.

### E.5 The reference layouts

Built in Task 1.8 and Task 1.9, exactly like E.4.

| Layout | Band | Behaviours | Slots | What it must contain |
|---|---|---|---|---|
| `header-1` "Sticky bar with a pill menu" | `page` | `nav` | none | A sticky bar with the logo, or the business name in the heading font. The navigation links from `NavLinks`, one for every section that has a navigation label. A button to the first `contact` section, or to the phone number when there is none. The toggle and the panel of F.2. Under 880px, without the class `js` no script runs and no button opens the panel, so the list of the panel stands under the bar as the kit's dropdown card does on a phone, and the button stays beside the name: every link can be reached with no script. With the class, the menu is as F.2 says. The announcement line above, when there is one. The root carries `data-nav`, which the layout gives to `Section` |
| `hero-1` "Text beside a photo" | `page` | `action-bar` | `photo`: `hero-phone` up to 880px at `100vw`, then `hero-tall` at `(min-width: 880px) 45vw` | Two columns from 880px. The small label, the `h1`, the sentence under it, two buttons, up to three figures with their labels |
| `faq-1` "Single column list" | `page` | `reveal` | none | E.4 |
| `faq-2` "Two columns, heading stays in view" | `surface` | `reveal` | none | From 900px the heading stays in view on the left while the list scrolls on the right. An FAQ has no small label and no sentence under its heading, so the left column holds the heading alone |
| `contact-1` "Dark band with a form card" | `dark` | `form`, `action-bar` | none | The heading and its sentence, the numbered steps when there are any, and the phone, email and hours from the site. A white card with the form of E.6 |
| `footer-1` "Three columns" | `dark` | none | none | The business name and tagline. The links, or the automatic ones. The legal links, drawn by the `LegalLinks` part of D.3: what the client typed, then the four legal pages of the site, each page at the address `ctx.href` gives (Task 1.15). The phone, the email and the hours, each beside its icon on a line that wraps inside its column (`overflow-wrap: anywhere`, as the kit's own contact line does), so a long address never sticks out of the column. The social links when the site has them, on lines that wrap the same way. The copyright line with the year |

**A layout that asks for `dark` is drawn on `page` too.** The rhythm of E.2 gives the page band to the second of two neighbours that ask for the same band, so a `contact-1` under a dark section and a `footer-1` under a dark section are both drawn on `page`. A layout's stylesheet writes no colour of the dark band outside `.ui-band-dark`: it writes the colours of a page band first, with no band in the selector, and the colours of the dark band after them, under `.ui-band-dark`, as the shared parts do for a sentence under a heading. The band is the root of the layout, so a rule that needs the layout's own class beside the band writes the two as one: `.s-footer-1.ui-band-dark .ui-nav a`, never `.ui-band-dark .s-footer-1 .ui-nav a`, which matches nothing. `tests/unit/layout-draws-on-its-band.test.ts` reads what Chromium draws on both bands.

### E.6 The form markup

The form a `contact` layout writes. The interactions and the Worker both depend on these names.

```html
<form class="ui-form ui-form-card" data-inquiry novalidate action="/api/inquiry" method="post"
      data-email="you@yourbusiness.com" data-phone="416 555 0134" data-success-text="Thanks. We have your request.">
  <!-- The spam field. It stays hidden from sight and from assistive technology. -->
  <input type="text" name="website" value="" tabindex="-1" autocomplete="off" aria-hidden="true" hidden />

  <div class="ui-field">
    <label for="contact-name">Name</label>
    <input id="contact-name" name="name" type="text" required autocomplete="name" maxlength="80" />
  </div>
  <div class="ui-field">
    <label for="contact-email">Email</label>
    <input id="contact-email" name="email" type="email" required autocomplete="email" maxlength="120" />
  </div>

  <!-- Each of these appears only when the content asks for it. -->
  <div class="ui-field">
    <label for="contact-phone">Phone</label>
    <input id="contact-phone" name="phone" type="tel" autocomplete="tel" maxlength="30" />
  </div>
  <div class="ui-field">
    <label for="contact-service">What do you need?</label>
    <select id="contact-service" name="service">
      <option value="">Choose</option>
    </select>
  </div>
  <div class="ui-field">
    <label for="contact-date">Date</label>
    <input id="contact-date" name="date" type="date" />
  </div>
  <div class="ui-field">
    <label for="contact-time">Time</label>
    <input id="contact-time" name="time" type="time" />
  </div>
  <div class="ui-field">
    <label for="contact-party">How many people?</label>
    <input id="contact-party" name="party" type="number" min="1" max="99" />
  </div>
  <div class="ui-field">
    <label for="contact-message">Message</label>
    <textarea id="contact-message" name="message" rows="3" maxlength="2000"></textarea>
  </div>

  <button type="submit" class="ui-btn ui-btn-primary">Send request</button>
  <p class="ui-form-note" data-form-note role="alert"></p>
</form>
```

- Every `id` starts with the section's id, so two contact sections never share one.
- `data-email` is the business's email address from the site. `data-phone` is the business's phone number from the site, and is left out when the site has none. `data-success-text` is the content's `successText`.
- The service list is filled from the first `offers` section on the page: one option per item that has a name, with the item's name as both the value and the text.
- The field names are exactly `name`, `email`, `phone`, `service`, `date`, `time`, `party`, `message` and the spam field `website`. The Worker reads the same names.
- The button is always inside the form, of type `submit`.
- A form card on a dark band is a light card and sets its own text colours: `.s-contact-1 .ui-form-card { background: var(--surface); color: var(--body); }`. The rule sits under the layout's own root class, as the stylesheet check of E.2 requires of every rule. The ring in it is `--ink`, from D.3, on every band.

## Appendix F: The renderer and the interactions

### F.1 The renderer

`src/site/generator/render.tsx`:

```tsx
import { h } from 'preact';
import { render as toHtml } from 'preact-render-to-string';
import { resolveBands } from '../contract/bands';
import { getLayout } from '../contract/catalog';
import type { Band, LayoutProps, RenderContext } from '../contract/section';
import type { Content } from '../spec/content';
import type { Design, SectionInstance } from '../spec/design';
import { BandContext } from '../parts';

export interface RenderInput {
  design: Design;
  content: Content;
  mode: 'export' | 'preview';
  ctx: RenderContext;
  /** The starter's example wording, to mark marketing lines that still show it. */
  examples?: Content;
}

const moduleFor = (section: SectionInstance) => {
  const mod = getLayout(section.type, section.layout);
  if (!mod) throw new Error(`There is no layout ${section.type}-${section.layout}.`);
  return mod;
};

/**
 * Where a link may go: the four places B.3 lets a target point to. A browser drops tabs and line breaks before it
 * reads a scheme, so a target must *start* with what it is.
 */
const LINK_RE = /^(#[a-z0-9-]{1,24}|tel:\+?[0-9 ().-]{5,25}|mailto:[^\s@"<>`\\]+@[^\s@"<>`\\]+\.[^\s@"<>`\\]+|https?:\/\/[^\s"<>`\\]{4,})$/i;

/** Where the tag that opens at `from` ends: the first ">" that is not inside a value between quotes. */
function endOfTag(html: string, from: number): number {
  let quote = '';
  for (let at = from; at < html.length; at++) {
    const c = html[at];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return at;
  }
  return -1;
}

/**
 * The HTML of a section with every link that may not go where it goes written as text: its words stay, and neither
 * tag of the link does. A visitor's target may go to the four places of B.3. `validateContent` refuses any other
 * before a design is sent; this is the second line, for wording that never went through it, as in a preview. The
 * plan's own targets pass as the context gives them (E.1): a section of the page and a page of the site.
 * preact-render-to-string writes a double quote inside an attribute as an entity, so an address is read whole from
 * between its quotes; the entities it writes for "&" and "<" name no scheme, so the address is held as it is written.
 * A link cannot hold a link, so each `</a>` closes the last `<a>` that is open.
 */
function withoutLinksNotGiven(html: string, input: RenderInput): string {
  const given = new Set(input.design.sections.map((section) => input.ctx.href('#' + section.id)));
  const mayGo = (address: string): boolean => {
    const target = address.trim();
    if (LINK_RE.test(target) || given.has(target)) return true;
    const page = /^(?:\.\.\/)?\/?([a-z0-9-]{1,24})\/$/.exec(target);
    return page !== null && input.ctx.href(`/${page[1]}/`) === target;
  };
  const taken: [number, number][] = [];
  const open: { start: number; end: number; mayGo: boolean }[] = [];
  for (const tag of html.matchAll(/<a(?=[\s/>])|<\/a>/g)) {
    if (tag[0] === '</a>') {
      const link = open.pop();
      if (link && !link.mayGo) taken.push([link.start, link.end], [tag.index!, tag.index! + 4]);
      continue;
    }
    const end = endOfTag(html, tag.index! + 2);
    if (end === -1) break;
    const href = /\shref="([^"]*)"/i.exec(html.slice(tag.index! + 2, end));
    open.push({ start: tag.index!, end: end + 1, mayGo: href === null || mayGo(href[1]!) });
  }
  if (taken.length === 0) return html;
  let out = '';
  let at = 0;
  for (const [start, end] of taken.sort((one, other) => one[0] - other[0])) {
    out += html.slice(at, start);
    at = end;
  }
  return out + html.slice(at);
}

/** One section as HTML. `band` overrides the layout's own band, after the rhythm rule. */
export function renderSection(input: RenderInput, section: SectionInstance, band?: Band): string {
  const mod = moduleFor(section);
  const ctx: RenderContext = { ...input.ctx, mode: input.mode, examples: input.examples };
  // A layout is given the whole design, so a header can list the other sections.
  const props = { design: input.design, section, content: input.content.sections[section.id], site: input.content.site, ctx } as LayoutProps;
  const html = toHtml(<BandContext.Provider value={band ?? mod.meta.band}>{h(mod.default, props)}</BandContext.Provider>);
  return withoutLinksNotGiven(html, input);
}

/** The header, then the other sections in order inside <main>, then the footer. */
export function renderBody(input: RenderInput): string {
  const bands = resolveBands(input.design.sections.map((section) => moduleFor(section).meta.band));
  let html = '';
  let main = false;
  input.design.sections.forEach((section, i) => {
    const inside = section.type !== 'header' && section.type !== 'footer';
    if (inside && !main) {
      html += '<main id="main">';
      main = true;
    }
    if (!inside && main) {
      html += '</main>';
      main = false;
    }
    html += renderSection(input, section, bands[i]);
  });
  if (main) html += '</main>';
  return html;
}
```

**A link goes only where a link may go.** After a section is written, `renderSection` reads its HTML. A link stays a link only when its address, trimmed, is one of the four places a target may point to (B.3): a section of the page, a phone number, an email address or a web address. It stays a link too when the address is one the context gives, for a section of the page (`ctx.href('#contact')`) or for a page of the site (`ctx.href('/privacy/')`), as E.1 gives both. Any other link is written as text: its words stay, and neither tag of the link does.

`validateContent` refuses such a target before a design is sent. The renderer is the second line, for wording that never went through it, as in a preview, where a design is drawn as it is typed. So a layout writes a target from the content into `href` as it is, and nothing a visitor types becomes a link to anywhere else. Task 1.8's test lends the catalog a layout that writes links, because `faq-1` writes none.

`renderDocument` in the same file writes the whole page from Appendix F.4.

Task 1.15 adds three things to this file:

- `renderBody` first calls `appendLegalLinks(input.design, input.content, input.ctx.href, legal)`, from `./legal/pages`, and renders the footer from what it returns. It takes `legal` as a second argument, `true` unless it is given: the generator passes `input.legal !== false`, so a download made with `legal: false` has no legal links.
- `renderSubPage(input, article)` writes a legal page: the design's header, then `<main id="main" class="ui-prose">` with an `h1`, the `intro` as `<p class="ui-lede">` when there is one, and the `html`; then the design's footer. It is called with a context whose `href` and photo paths start from the page's own folder (Appendix N.2). What it returns is given to `renderDocument` as `page.body`. Its footer lists the four legal pages like the home page's does, each relative to the page it is on (`../privacy/`): it renders the header and the footer from `appendLegalLinks(design, content, ctx.href)` too.
- `renderDocument` writes the head in the order of Appendix F.4, and takes the new fields of `PageSpec`. A page with a `body` is written with that body where the skeleton has `<header>…</header><main id="main">…</main><footer>…</footer>`, after `bodyStart` and before the action bar. A page with none is written with `renderBody(input)` there.

### F.2 The interactions

Six plain JavaScript files in `src/site/behaviours/`, with no imports and no dependencies. Each is one block that finds what it needs by a `data-` attribute and does nothing when it finds none. The first five come from Task 1.10. The sixth, `consent.js`, comes from Task 1.16 and is written out in Appendix M.

**What a layout writes, and what happens:**

| Interaction | The layout writes | What the script does |
|---|---|---|
| `nav` | `<header data-nav>` holding `.ui-nav a[href^="#"]` links, a `[data-nav-toggle]` button and a `[data-nav-panel]` | The panel starts hidden. The toggle shows and hides it, and keeps `aria-expanded` true to the toggle's state. Escape closes it and returns focus to the toggle. A click outside closes it. The page cannot scroll behind an open menu. After 8px of scrolling the header gets `data-scrolled="true"`. The link whose section is in view gets `aria-current="true"` |
| `reveal` | `data-reveal` on what should rise into place | The element gets `is-in` when it enters the viewport. With reduced motion, or without an observer, everything gets `is-in` at once |
| `carousel` | `[data-carousel]` holding `[data-carousel-track]` with `[data-carousel-item]` children, and `[data-carousel-prev]`, `[data-carousel-next]` | The root's `data-index` says which item is first in view. Off-screen items get `inert` and `aria-hidden="true"`. An arrow is disabled when there is nothing that way |
| `form` | The form of E.6 | F.2.1 |
| `action-bar` | `[data-action-bar]` with the attribute `data-watch`, and elements marked `data-action-watch="button"` and `data-action-watch="form"` | The bar is shown once the button has left the screen, and hidden again when the form comes into view |

`nav.js`:

```js
// The header: a menu that opens and closes, a line after scrolling, and the current link.
{
  const header = document.querySelector('[data-nav]');
  if (header) {
    const setScrolled = () => header.setAttribute('data-scrolled', window.scrollY > 8 ? 'true' : 'false');
    setScrolled();
    window.addEventListener('scroll', setScrolled, { passive: true });

    const toggle = header.querySelector('[data-nav-toggle]');
    const panel = header.querySelector('[data-nav-panel]');
    if (toggle && panel) {
      const close = () => {
        header.classList.remove('ui-nav-open');
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        document.documentElement.style.overflow = '';
      };
      panel.hidden = true;
      toggle.addEventListener('click', () => {
        const open = panel.hidden;
        header.classList.toggle('ui-nav-open', open);
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        document.documentElement.style.overflow = open ? 'hidden' : '';
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !panel.hidden) {
          close();
          toggle.focus();
        }
      });
      document.addEventListener('click', (event) => {
        if (!panel.hidden && !header.contains(event.target)) close();
      });
    }

    const links = [...header.querySelectorAll('.ui-nav a[href^="#"]')];
    const targets = links.map((link) => document.getElementById(link.getAttribute('href').slice(1))).filter(Boolean);
    if (targets.length && 'IntersectionObserver' in window) {
      const mark = () => {
        let current = targets[0];
        for (const target of targets) {
          if (target.getBoundingClientRect().top <= window.innerHeight * 0.4) current = target;
        }
        for (const link of links) {
          if (link.getAttribute('href') === '#' + current.id) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      };
      const observer = new IntersectionObserver(mark, { rootMargin: '-20% 0px -60% 0px' });
      for (const target of targets) observer.observe(target);
      window.addEventListener('scroll', mark, { passive: true });
      mark();
    }
  }
}
```

`reveal.js`:

```js
// Reveal: what should rise into place does so as it enters the viewport.
{
  const items = document.querySelectorAll('[data-reveal]');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (items.length && 'IntersectionObserver' in window && !still) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const item of items) observer.observe(item);
  } else {
    for (const item of items) item.classList.add('is-in');
  }
}
```

`carousel.js`:

```js
// A carousel: one step at a time, and nothing off screen can be tabbed into.
{
  for (const root of document.querySelectorAll('[data-carousel]')) {
    const track = root.querySelector('[data-carousel-track]');
    const items = [...root.querySelectorAll('[data-carousel-item]')];
    const previous = root.querySelector('[data-carousel-prev]');
    const next = root.querySelector('[data-carousel-next]');
    if (!track || items.length < 2) continue;

    let index = 0;
    const step = () => items[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    const visible = () => Math.max(1, Math.round(root.getBoundingClientRect().width / step()));
    const show = () => {
      root.setAttribute('data-index', String(index));
      track.scrollTo({ left: step() * index });
      const count = visible();
      items.forEach((item, i) => {
        const off = i < index || i >= index + count;
        item.toggleAttribute('inert', off);
        if (off) item.setAttribute('aria-hidden', 'true');
        else item.removeAttribute('aria-hidden');
      });
      if (previous) previous.disabled = index === 0;
      if (next) next.disabled = index + count >= items.length;
    };
    if (previous) previous.addEventListener('click', () => { index = Math.max(0, index - 1); show(); });
    if (next) next.addEventListener('click', () => { index = Math.min(items.length - visible(), index + 1); show(); });
    show();
  }
}
```

`form.js`:

```js
// The inquiry form: check the fields, send once, and tell the truth about what happened.
{
  const form = document.querySelector('form[data-inquiry]');
  if (form) {
    const note = form.querySelector('[data-form-note]');
    const button = form.querySelector('button[type="submit"]');
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const say = (text) => { if (note) note.textContent = text; };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (local) {
        say('The form does not send from a local preview. It works on the live site.');
        return;
      }

      const data = {};
      for (const field of form.elements) {
        if (!field.name || field.disabled || ['submit', 'button', 'reset', 'file', 'hidden'].includes(field.type)) continue;
        if (field.type === 'checkbox' || field.type === 'radio') {
          if (field.checked) data[field.name] = field.value;
        } else {
          data[field.name] = field.value;
        }
      }
      const lines = Object.entries(data).map(([key, value]) => key + ': ' + value).join('\n');
      const mailto = 'mailto:' + encodeURIComponent(form.dataset.email || '') +
        '?subject=' + encodeURIComponent('Message from ' + (data.name || 'the website')) +
        '&body=' + encodeURIComponent(lines);

      // A call is offered only when the business gave a phone number. The form carries it, or nothing.
      const phone = form.dataset.phone;
      const fallback = () => {
        say('Sending failed just now, so we opened your email program with the message filled in.' + (phone ? ' You can also call us on ' + phone + '.' : ''));
        if (button) button.disabled = false;
        location.href = mailto;
      };

      if (button) {
        button.disabled = true;
      }
      try {
        const response = await fetch(form.getAttribute('action') || '/api/inquiry', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(data),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result || result.ok !== true) {
          fallback();
          return;
        }
        const done = document.createElement('div');
        done.setAttribute('data-form-success', '');
        done.setAttribute('role', 'status');
        done.setAttribute('tabindex', '-1');
        const title = document.createElement('p');
        title.className = 'ui-form-success-title';
        title.textContent = 'Request received';
        const line = document.createElement('p');
        line.textContent = form.dataset.successText || 'Thanks. We have your request.';
        done.append(title, line);
        if (result.copySent) {
          const copy = document.createElement('p');
          copy.textContent = 'We emailed a copy of your request to ' + (data.email || '') + '.';
          done.append(copy);
        }
        form.replaceWith(done);
        done.focus();
      } catch {
        fallback();
      }
    });
  }
}
```

`action-bar.js`:

```js
// The bar for phones: shown once the main button has left the screen, until the form arrives.
{
  const bar = document.querySelector('[data-action-bar]');
  if (bar && 'IntersectionObserver' in window) {
    let button = true;
    let form = false;
    const update = () => { bar.hidden = button || form; };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.hasAttribute('data-action-watch')) {
          if (entry.target.getAttribute('data-action-watch') === 'form') form = entry.isIntersecting;
          else button = entry.isIntersecting;
        }
      }
      update();
    });
    for (const watched of document.querySelectorAll('[data-action-watch]')) observer.observe(watched);
    update();
  }
}
```

`src/site/generator/scripts.ts` puts them together. `boot.js` holds three lines: two comments and `'use strict';`.

```ts
import { BEHAVIOURS, type Behaviour } from '../contract/section';
import boot from '../behaviours/boot.js?raw';
import nav from '../behaviours/nav.js?raw';
import reveal from '../behaviours/reveal.js?raw';
import carousel from '../behaviours/carousel.js?raw';
import form from '../behaviours/form.js?raw';
import actionBar from '../behaviours/action-bar.js?raw';

/** The one inline line of every page: it says JavaScript is running, so hidden things may be hidden. */
export const INLINE_CLASS_SCRIPT = "document.documentElement.classList.add('js')";

// `consent.js` is written by Task 1.16, so there is no file to import until then, and nothing asks for it.
const SOURCES: Record<Behaviour, string> = { nav, reveal, carousel, form, 'action-bar': actionBar, consent: '' };

/** The whole script of a client site: only the interactions the design uses, each once, inside one function. */
export function buildClientScript(behaviours: Behaviour[]): string {
  const wanted = BEHAVIOURS.filter((name) => behaviours.includes(name));
  return ['// Generated by Website Creator. No dependencies.', `(function () {\n${boot}\n${wanted.map((name) => SOURCES[name]).join('\n')}\n})();`].join('\n');
}
```

Each interaction is one block in braces and ends with a line break, so one function holds all of them with no separator between files. `boot.js` ends in `'use strict';`, the first statement of the function, so every interaction runs in strict mode.

Task 1.16 changes two lines of this file, as its Files line says: it imports `consent.js` as the others are imported, and `SOURCES` holds `consent` in place of the empty string.

### F.3 The fixture pages

`tests/fixtures/pages/`. Each ends with `<script>/*__SCRIPT__*/</script>`, which `openFixture` replaces.

`nav.html`:

```html
<!doctype html>
<html lang="en" class="js">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>nav</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    [hidden] { display: none !important; }
    .ui-nav-panel { padding: 16px; background: #eee; }
  </style>
</head>
<body>
  <header data-nav>
    <a href="#top" class="ui-brand">Brand</a>
    <nav aria-label="Main"><ul class="ui-nav"><li><a href="#a">A</a></li><li><a href="#b">B</a></li></ul></nav>
    <button type="button" data-nav-toggle aria-expanded="false" aria-controls="menu">Menu</button>
    <div id="menu" class="ui-nav-panel" data-nav-panel><ul><li><a href="#a">A</a></li><li><a href="#b">B</a></li></ul></div>
  </header>
  <main id="top"><section id="a" style="height:900px">A</section><section id="b" style="height:900px">B</section></main>
  <script>/*__SCRIPT__*/</script>
</body>
</html>
```

`reveal.html`:

```html
<!doctype html>
<html lang="en" class="js">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>reveal</title></head>
<body style="margin:0">
  <main>
    <p data-reveal style="min-height:60px">First</p>
    <div style="height:2500px"></div>
    <p data-reveal style="min-height:60px">Last</p>
  </main>
  <script>/*__SCRIPT__*/</script>
</body>
</html>
```

`carousel.html`:

```html
<!doctype html>
<html lang="en" class="js">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>carousel</title></head>
<body style="margin:0">
  <div data-carousel style="width:320px;overflow:hidden">
    <div data-carousel-track style="display:flex;overflow-x:auto">
      <div data-carousel-item style="flex:0 0 100%;height:120px">1</div>
      <div data-carousel-item style="flex:0 0 100%;height:120px">2</div>
      <div data-carousel-item style="flex:0 0 100%;height:120px">3</div>
    </div>
    <button type="button" data-carousel-prev>Previous</button>
    <button type="button" data-carousel-next>Next</button>
  </div>
  <script>/*__SCRIPT__*/</script>
</body>
</html>
```

`form.html`:

```html
<!doctype html>
<html lang="en" class="js">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>form</title></head>
<body style="margin:0">
  <form data-inquiry novalidate action="/api/inquiry" method="post" data-email="hello@example.com" data-success-text="Thanks. We have your request.">
    <input type="text" name="website" value="" tabindex="-1" autocomplete="off" aria-hidden="true" hidden />
    <label for="name">Name</label>
    <input id="name" name="name" required />
    <label for="email">Email</label>
    <input id="email" name="email" type="email" required />
    <button type="submit">Send</button>
    <p data-form-note role="alert"></p>
  </form>
  <script>/*__SCRIPT__*/</script>
</body>
</html>
```

`action-bar.html`:

```html
<!doctype html>
<html lang="en" class="js">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>action bar</title>
<style>[hidden] { display: none !important; }</style></head>
<body style="margin:0">
  <a id="hero-button" href="#form" data-action-watch="button" style="display:block;height:60px">Get a quote</a>
  <div id="middle" style="height:1500px">Middle</div>
  <form id="form" data-action-watch="form" style="height:600px">Form</form>
  <div data-action-bar hidden style="position:fixed;bottom:0;left:0;right:0;height:50px">Call | Get a quote</div>
  <script>/*__SCRIPT__*/</script>
</body>
</html>
```

### F.4 What a page holds, and in what order

`renderDocument(input, page)` writes a complete page. The order of the head is the kit's own, from its `02-build-process.md`, Step 5.3. It uses `iconSymbols` from `../icons` for the icons it is given.

```ts
export interface PageSpec {
  title: string;
  /** Left out of the page when it is empty. */
  description: string;
  url: string;
  /** The colour of the browser's bar: the page background. (Task 1.15) */
  themeColor: string;
  /** Stylesheets, relative to the page. A legal page uses "../styles.css". */
  styles: string[];
  /** The favicon, relative to the page. "favicon.svg" unless a page sits in a folder. (Task 1.15) */
  icon?: string;
  /**
   * The folder of the theme's fonts, relative to the page, with its slash at the end: "fonts/" on the home page and
   * "../fonts/" on a legal page. The two preloads of the head are written from it, as the stylesheet is from `styles`
   * and the favicon from `icon`. Left as "fonts/" when a page gives none. (Task 1.15)
   */
  fonts?: string;
  structuredData?: object;
  iconNotice: string;
  icons: string[];
  /** The one inline script. There is never more than one. */
  inlineScript: string;
  script?: string;
  /** The link-preview picture. Left out when there is no picture. */
  og?: { url: string; width: number; height: number; alt: string };
  /** A preload for the hero's photo, as `prioritiseHero` writes it. (Task 1.15) */
  preloadImage?: string;
  /** HTML placed before the header: the cookie banner. (Task 1.15) */
  bodyStart?: string;
  /** HTML placed after the page's script: each tool, held. (Task 1.15) */
  heldScripts?: string;
  /**
   * The body of the page as the generator worked on it. For the home page, what `renderBody` wrote, with the hero's
   * photo fetched first. For a legal page, what `renderSubPage` writes: its own header, article and footer.
   * A page that is given none is written with `renderBody(input)`. (Task 1.15)
   */
  body?: string;
}
```

```html
<!doctype html>
<html lang="en" data-theme="<theme id>" style="--bg:#…; --surface:#…; …every role…">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>…</title>
  <meta name="description" content="…" />                                 (only when there is one)
  <meta name="theme-color" content="<the page background>" />
  <link rel="icon" href="<the favicon, relative to the page>" type="image/svg+xml" />
  <link rel="canonical" href="<url>" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="<business name>" />
  <meta property="og:title" content="…" />
  <meta property="og:description" content="…" />                          (only when there is one)
  <meta property="og:url" content="<url>" />
  <meta property="og:image" content="<absolute address of the picture>" />  (only when there is a picture)
  <meta property="og:image:width" content="<width>" />
  <meta property="og:image:height" content="<height>" />
  <meta property="og:image:alt" content="…" />
  <meta name="twitter:card" content="summary_large_image" />              (only when there is a picture)
  <link rel="preload" href="<the fonts' folder, relative to the page><font id>/<display font file>" as="font" type="font/woff2" crossorigin />   ("fonts/" on the home page, "../fonts/" on a legal page)
  <link rel="preload" href="<the fonts' folder, relative to the page><font id>/<body font file>" as="font" type="font/woff2" crossorigin />
  <link rel="preload" as="image" imagesrcset="…" imagesizes="…" fetchpriority="high" />   (only when the hero has a photo)
  <link rel="stylesheet" href="<first stylesheet>" /> …one a page
  <script>…the one line that adds the class "js"…</script>
  <script type="application/ld+json">…structured data…</script>          (only when there is any)
</head>
<body>
  <!-- Lucide icons, ISC licence: <the notice> -->
  <svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">…<symbol> for every icon the page uses…</svg>
  <a class="ui-skip-link" href="#main">Skip to content</a>
  …bodyStart…                                                             (the cookie banner, when a tool is on)
  <header>…</header>
  <main id="main">…</main>
  <footer>…</footer>
  <div class="ui-action-bar" data-action-bar data-watch="[data-action-watch]" hidden>…</div>       (when the design uses the action bar)
  <script type="module" src="script.js"></script>                        (a download only)
  …heldScripts…                                                           (each tool, held, when any is on)
</body>
</html>
```

- The roles go on `<html>` as inline custom properties, in the order of `COLOUR_ROLES`. The preview and a download write them the same way.
- The title and the description follow the rules in Appendix G.2.
- The structured data of the home page says only what the client typed. It is a `@graph` of three linked descriptions: `LocalBusiness`, `WebSite` and `WebPage` (the shape is in G.2). A legal page has none.
- Text in the JSON block is escaped so that `</script>` typed by a visitor cannot end it.
- **Every value a visitor typed is written into the head as text, never as markup.** Six places hold one: `<title>`, and the `content` of `description`, `og:site_name`, `og:title`, `og:description` and `og:image:alt`. `renderDocument` writes all six through one escape, and nothing else writes them: in `<title>` and in the `content` of an attribute, `&`, `<`, `>` and `"` are written as entities (`&amp;`, `&lt;`, `&gt;` and `&quot;`), the four the builder's own pages escape (O.5). Written as it was typed, `We sell 24" pizzas` ends the `content` of `og:site_name` at its quote, and `">` followed by a tag puts a visitor's own markup into the head of every page of the site. The body needs no rule: preact shows typed text as text. The test of Task 1.11 that reads the head runs on the special wording of B.5, whose every text holds these characters.
- The icon notice is the licence text that ships with the icons.
- Every address in the body is relative, as the kit's Step 7 asks. Only what other sites read is absolute: the canonical address, the link-preview picture and the structured data.
- On a legal page, the favicon, the two font preloads, the stylesheet, the script and every image start with `../`, and a link to a section of the home page is `../#contact`. The two font preloads are written from `PageSpec.fonts`, as the stylesheet is from `styles` and the favicon from `icon` (Task 1.15): `fonts/<font id>/<file>` on the home page, and `../fonts/<font id>/<file>` on a legal page. A page that gives none is written with `fonts/`, so the head of the home page is the same text as before.

### F.5 The stylesheets

`src/site/generator/styles.ts`:

```ts
import base from '../themes/styles/base.css?raw';
import partsCss from '../parts/parts.css?raw';
import { ALL_LAYOUT_CSS, LAYOUTS, layoutCss } from '../contract/catalog';
import { alphaSteps } from '../tokens/roles';
import { THEMES, fontFaces } from '../themes';
import type { Design, SectionType } from '../spec/design';

/** The see-through steps. They name the roles, so they are the same for every colour set. */
const ALPHA_CSS = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;

/** Everything the builder's preview may need: every theme, every layout. Written once, never rewritten. */
export function buildPreviewStyles(): string[] {
  return [
    THEMES.map((theme) => fontFaces(theme, '/fonts')).join('\n'),
    ...THEMES.map((theme) => theme.css),
    ALPHA_CSS,
    base,
    partsCss,
    ...ALL_LAYOUT_CSS,
  ];
}

/** The styles of a downloaded site: its theme, and only the layouts it uses. */
export function buildExportStyles(design: Design, themeId: string): string[] {
  const theme = THEMES.find((t) => t.id === themeId)!;
  const used = [...new Set(design.sections.map((s) => `${s.type}-${s.layout}`))].filter((key) => LAYOUTS.has(key));
  const layouts = used.map((key) => {
    const cut = key.lastIndexOf('-');
    return layoutCss(key.slice(0, cut) as SectionType, Number(key.slice(cut + 1)));
  });
  return [fontFaces(theme, 'fonts'), theme.css, ALPHA_CSS, base, partsCss, ...layouts];
}

/** The colour roles as inline custom properties, for the <html> element. */
export const rolesAsStyle = (roles: Record<string, string>): string =>
  Object.entries(roles).map(([role, hex]) => `--${role}:${hex}`).join(';');
```

`ALL_LAYOUT_CSS` is in `catalog.ts`:

```ts
/** Every layout's stylesheet, in order. */
export const ALL_LAYOUT_CSS: string[] = [...LAYOUTS.values()].map((mod) => mod.css);
```

The colours are never in a stylesheet. They are on `<html>`, in the preview and in a download alike.

## Appendix G: The generated project

### G.1 The files

A download is one folder, `<slug>-site/`, with exactly these files. The four legal pages are left out only when `GenerateInput.legal` is `false`.

```
.gitignore
HANDOFF.md                              the brief for the agent
README.md                               the launch checklist
SETUP-GUIDE.md                          the same steps for a client who does it themselves
check-site.mjs                          lists what must be fixed before launch
site.config.js                          the business details, and where enquiries go
wrangler.jsonc
public/
  _headers
  accessibility/index.html              the Accessibility statement
  cookies/index.html                    the Cookie policy
  favicon.svg
  fonts/<font id>/LICENSE
  fonts/<font id>/<font file>           the theme's fonts
  images/<photo id>-<shape>-<width>.webp  a photo the client added
  images/placeholder-<shape>-<width>.webp a slot the client left empty
  index.html
  og.jpg                                only when the owner's browser drew it
  privacy/index.html                    the Privacy policy
  robots.txt
  script.js
  styles.css
  sitemap.xml
  terms/index.html                      the Terms of use
src/
  emails.js
  index.js
  inquiry.js
```

The home page is the only page until Task 1.15, and the only one the kit's own check reads.

### G.2 The generator

`src/site/generator/project.ts`. It is one async function. It reads binary files (fonts, placeholders) through `assets.read`, so it runs the same in Node and in the owner's browser. It reads its templates as text, each with `?raw`. **A template that is no script is named so that nothing reads it as one:** its name is the name of the file it becomes in the download, with `.template` at the end. Three hold a blank where a value should be, so each is no script: the templates of `site.config.js` (G.3), of the Worker's `src/index.js` (Appendix H) and of `src/emails.js` (G.6). A file under `src/` whose name ends in `.js` is read as JavaScript by `npm run lint`, and the lint stops on a template, because it is no script. The other templates say the same by their names: `_headers`, `gitignore`, `robots.txt`, `sitemap.xml`, `wrangler.jsonc`, and the three guides of G.5, which are Markdown. `worker/inquiry.js` and `check-site.mjs` are scripts, and the lint keeps reading them. **The block is the generator when Stage 1 is done, and Task 1.11 does not write all of it.** A line is a later task's when the last thing on it is the comment `(Task 1.15)` or `(Task 1.16)`. Task 1.11 copies the block without every such line, and writes in their place each line that a comment `// Task 1.11 writes: …` gives, as code and where the comment stands. A `// Task 1.11 writes:` line and the marked line after it are one place: the task named in the marker writes its own line there instead, and takes the comment out. So the generator of Task 1.11 imports nothing that Task 1.15 or Task 1.16 makes, ships the home page alone, holds no tool, and its sitemap lists that page. The tests of Task 1.11 and of Task 1.12 are written for that generator. `head.ts` is made at Task 1.11 with both its functions, which are plain code; the generator imports it from Task 1.15.

```ts
import notice from '../icons/LICENSE?raw';
import { FONTS } from '../fonts';
import { LAYOUTS } from '../contract/catalog';
import { PHOTO_SHAPES, type RenderContext } from '../contract/section';
import type { Behaviour } from '../contract/section'; // (Task 1.15)
import { sampleMarks } from '../spec/samples';
import type { Content, OffersContent, SiteContent } from '../spec/content';
import { isBlank, type Design } from '../spec/design';
import { resolveColourSet } from '../tokens/presets';
import { getTheme } from '../themes';
import { consentBanner, heldScripts, type ActiveTool } from '../consent/banner'; // (Task 1.15)
import { CONSENT_TOOLS } from '../consent/tools'; // (Task 1.15)
import { legalPages } from './legal'; // (Task 1.15)
import { prioritiseHero, relativeTo } from './head'; // (Task 1.15)
import { renderBody, renderDocument } from './render';
import { buildClientScript, INLINE_CLASS_SCRIPT } from './scripts';
import { buildExportStyles } from './styles';
import { fillHandoff } from './guides';
// The templates, each as text.
import checkSite from './check-site.mjs?raw';
import siteConfig from './config/site.config.js.template?raw';
import readme from './guides/README.md?raw';
import setupGuide from './guides/SETUP-GUIDE.md?raw';
import handoffGuide from './guides/HANDOFF.md?raw';
import workerIndex from './worker/index.js.template?raw';
import workerInquiry from './worker/inquiry.js?raw';
import headers from './worker/_headers?raw';
import robots from './worker/robots.txt?raw';
import sitemap from './worker/sitemap.xml?raw';
import wrangler from './worker/wrangler.jsonc?raw';
import gitignore from './worker/gitignore?raw';
import { emails } from '../emails/emails';

export interface ProjectFile {
  path: string;
  data: string | Uint8Array;
}

export interface PhotoRendition {
  photoId: string;
  shapeId: string;
  width: number;
  data: Uint8Array;
}

export interface HandoffData {
  libraryVersion: string;
  createdAt: string;
  version: number;
  approvedAt: string | null;
  contact: { name: string; email: string; phone?: string; businessName?: string; town?: string; about?: string };
  conversation: { author: 'client' | 'admin'; body: string; createdAt: string }[];
}

export interface GenerateInput {
  design: Design;
  content: Content;
  /** The starter's example wording. Without it, nothing is marked as an example. */
  examples?: Content;
  /** Letters, digits and dashes. It names the Worker and the folder. */
  slug: string;
  /** The site's final address, with https:// */
  domain: string;
  /** An IANA zone, such as "America/Toronto". Left out to mark it as not set. */
  timeZone?: string;
  renditions: PhotoRendition[];
  handoff: HandoffData;
  ogImage?: Uint8Array;
  /** The four legal pages. On, unless this is `false`. */ // (Task 1.15)
  legal?: boolean; // (Task 1.15)
  /** The statistics tools the owner chose for this site. Each one waits for the visitor's yes. */ // (Task 1.15)
  tools?: { id: string; account: string }[]; // (Task 1.15)
  /** Reads a binary file of the builder, by its path from the repository root. */
  assets: { read(path: string): Promise<Uint8Array> };
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const escapeXml = (text: string): string => text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/** A stable number from the slug, so each site has its own rate-limit counter. */
function namespaceOf(slug: string): string {
  let hash = 0x811c9dc5;
  for (const char of slug) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return String(1_000_000_000 + (hash % 9_000_000_000));
}

const replaceAll = (text: string, values: Record<string, string>): string =>
  text.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => (key in values ? values[key]! : whole));

/** A marker in `site.config.js`: nothing when the value is set, and the `SAMPLE` comment when it is not. */
const marker = (set: boolean, what: string): string => (set ? '' : `// SAMPLE: not set. ${what}`);

/**
 * Fills the template of `site.config.js` (G.3). Each typed value is made a string of JavaScript with `JSON.stringify`,
 * which escapes a double quote, a backslash and a line break inside it and adds the quotes of its own, and it stands
 * in place of the template's quotes. `replaceAll` alone would put a value in as the visitor typed it: then
 * `We sell 24" pizzas` makes the file no script, so the Worker does not load, and a value written to be code runs
 * when the Worker loads. A value the client did not give is left empty, and its line above carries the `SAMPLE` marker.
 */
function fillSiteConfig(template: string, site: SiteContent, input: GenerateInput): string {
  // Not given is what B.3 counts as nothing: missing, empty, or only characters a reader cannot see. Every value
  // comes out of here as a string, because `JSON.stringify(undefined)` is `undefined`, which replace would write as
  // the word "undefined".
  const typed = (value: string | undefined): string => (value !== undefined && !isBlank(value) ? value : '');
  const email = typed(site.email);
  const website = typed(input.domain);
  const timeZone = typed(input.timeZone);
  return replaceAll(template, {
    businessName: JSON.stringify(typed(site.businessName)),
    tagline: JSON.stringify(typed(site.tagline)),
    phone: JSON.stringify(typed(site.phone)),
    emailMarker: marker(email !== '', 'Type the email address enquiries should go to.'),
    email: JSON.stringify(email),
    websiteMarker: marker(website !== '', 'Type the site’s final address, starting with https://.'),
    website: JSON.stringify(website),
    timeZoneMarker: marker(timeZone !== '', 'Type the business’s time zone, such as America/Toronto.'),
    timeZone: JSON.stringify(timeZone),
  });
}

/**
 * The headers that the rule for every path of `_headers` sets, as the text that fills `{{securityHeaders}}` in the
 * Worker: JSON, written as the inside of the string that `JSON.parse` reads there. The Worker adds them to every
 * answer it builds. (Appendix H)
 */
function headersForTheWorker(policy: string): string {
  const lines = policy.split('\n');
  const start = lines.indexOf('/*');
  if (start === -1) throw new Error('_headers has no rule for every path.');
  const headers: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (!/^\s+\S/.test(line)) break;
    const colon = line.indexOf(':');
    headers[line.slice(0, colon)!.trim()] = line.slice(colon + 1).trim();
  }
  // Said twice as JSON gives the string that holds the JSON, quotes and all. The Worker's own quotes are kept, so they are cut off here.
  return JSON.stringify(JSON.stringify(headers)).slice(1, -1);
}

/**
 * The five colours of the page for an address that is not there, as the values of its blanks in `src/index.js`
 * (Appendix H, row 6): each colour the kit's page uses, from the role it is in the colour set. A colour is worked
 * out and never typed, so `replaceAll` may fill these.
 */
function notFoundColours(roles: Record<string, string>): Record<string, string> {
  return { bg: roles.bg!, ink: roles.ink!, body: roles.body!, action: roles.action!, onAction: roles['on-action']! };
}

/** SHA-256 as base64, the form a security header names a script by. */
async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

export async function generateProject(input: GenerateInput): Promise<ProjectFile[]> {
  const { design, content, examples, renditions, handoff } = input;
  if (!SLUG_RE.test(input.slug)) throw new Error(`"${input.slug}" is not a valid Worker name.`);
  const theme = getTheme(design.theme);
  if (!theme) throw new Error(`"${design.theme}" is not a theme.`);
  const { roles } = resolveColourSet(design.colours, theme.base);

  const modules = design.sections.map((section) => {
    const mod = LAYOUTS.get(`${section.type}-${section.layout}`);
    if (!mod) throw new Error(`There is no layout ${section.type}-${section.layout}.`);
    return mod;
  });
  // Task 1.11 writes: const behaviours = [...new Set(modules.flatMap((mod) => mod.meta.behaviours))];
  // The tools the owner chose. One that is not on the list stops the build. (Task 1.15)
  const tools: ActiveTool[] = (input.tools ?? []).map((setting) => ({ ...CONSENT_TOOLS[setting.id]!, account: setting.account })); // (Task 1.15)
  if (tools.some((tool) => !tool.id)) throw new Error('A tool was chosen that is not a tool on the list.'); // (Task 1.15)
  const behaviours = [...new Set([...modules.flatMap((mod) => mod.meta.behaviours), ...(tools.length ? (['consent'] as Behaviour[]) : [])])]; // (Task 1.15)

  // Photos. Before rendering, read every placeholder the shapes can need.
  const placeholders = new Map<string, Uint8Array>();
  for (const shape of Object.values(PHOTO_SHAPES)) {
    for (const width of shape.srcset) {
      const name = `placeholder-${shape.id}-${width}.webp`;
      placeholders.set(name, await input.assets.read(`public/placeholders/${name}`));
    }
  }

  // The page asks for image paths while it is written down. The bytes are attached afterwards.
  const imagePaths = new Set<string>();
  const remember = (path: string): string => {
    imagePaths.add(path);
    return path;
  };
  const hasRendition = (photoId: string, shapeId: string, width: number): boolean =>
    renditions.some((r) => r.photoId === photoId && r.shapeId === shapeId && r.width === width);
  // Addresses are relative, so each page has its own context: from the home page, and, from Task 1.15, from a legal page.
  const contextFrom = (from: string): RenderContext => ({
    mode: 'export',
    // Task 1.11 writes: href: (target) => target,
    href: (target) => relativeTo(from, target), // (Task 1.15)
    photoSrc: (photoId, shapeId, width) =>
      from + (hasRendition(photoId, shapeId, width)
        ? remember(`images/${photoId}-${shapeId}-${width}.webp`)
        : remember(`images/placeholder-${shapeId}-${width}.webp`)),
    placeholderSrc: (shapeId, width) => from + remember(`images/placeholder-${shapeId}-${width}.webp`),
  });
  const ctx = contextFrom('');

  const site = content.site;
  const samples = examples ? sampleMarks(content, examples, design) : [];
  const marked = (sectionId: string, path: string): boolean => samples.some((sample) => sample.sectionId === sectionId && sample.path === path);

  // The title, in the kit's form when the client gave the parts for it. Never over 60 characters. Task 1.11 writes it,
  // because its own test of the head reads it. Task 1.15 holds every page to the same rules.
  const area = site.areas?.[0] ?? site.address?.city ?? '';
  const offersSection = design.sections.find((section) => section.type === 'offers');
  const sold = offersSection ? (content.sections[offersSection.id] as OffersContent | undefined)?.items[0]?.name : undefined;
  const title =
    [sold && area ? `${site.businessName} — ${sold} in ${area}` : '', site.tagline && !marked('site', 'tagline') ? `${site.businessName} — ${site.tagline}` : '']
      .find((candidate) => candidate.length > 0 && candidate.length <= 60) ?? site.businessName;

  // The description: the first line of the right length that is the client's own. None, if there is not one. Task 1.11
  // writes it, for the same reason.
  const hero = design.sections.find((section) => section.type === 'hero');
  const heroText = hero ? (content.sections[hero.id] as { subheadline?: string } | undefined) : undefined;
  const heroLine = heroText?.subheadline && !(hero && marked(hero.id, 'subheadline')) ? heroText.subheadline : '';
  const description =
    [heroLine, site.tagline && !marked('site', 'tagline') ? site.tagline : ''].find((line) => line.length >= 70 && line.length <= 160) ?? '';

  const render = { design, content, mode: 'export' as const, ctx, examples };
  // The hero's photo is fetched first. (Task 1.15)
  // Task 1.11 writes: const body = renderBody(render);
  const { body, preloadImage } = prioritiseHero(renderBody(render, input.legal !== false)); // (Task 1.15)
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  // Three linked descriptions, each saying only what the client typed.
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LocalBusiness',
        '@id': `${input.domain}/#business`,
        name: site.businessName,
        ...(description ? { description } : {}),
        url: `${input.domain}/`,
        ...(site.phone ? { telephone: site.phone } : {}),
        ...(site.email ? { email: site.email } : {}),
        ...(site.address
          ? { address: { '@type': 'PostalAddress', streetAddress: [site.address.line1, site.address.line2].filter(Boolean).join(', '), addressLocality: site.address.city, ...(site.address.region ? { addressRegion: site.address.region } : {}), ...(site.address.postalCode ? { postalCode: site.address.postalCode } : {}) } }
          : {}),
      },
      { '@type': 'WebSite', '@id': `${input.domain}/#website`, url: `${input.domain}/`, name: site.businessName, publisher: { '@id': `${input.domain}/#business` } },
      { '@type': 'WebPage', '@id': `${input.domain}/#webpage`, url: `${input.domain}/`, name: title, ...(description ? { description } : {}) },
    ],
  };
  const og = input.ogImage ? { url: `${input.domain}/og.jpg`, width: 1200, height: 630, alt: site.businessName } : undefined;
  const page = renderDocument(render, {
    title,
    description,
    url: `${input.domain}/`,
    themeColor: roles.bg,
    styles: ['styles.css'],
    structuredData,
    iconNotice: notice,
    icons,
    inlineScript: INLINE_CLASS_SCRIPT,
    script: 'script.js',
    og,
    preloadImage, // (Task 1.15)
    // The body as `renderBody` wrote it above, with the hero's photo fetched first and the footer's legal links as
    // `legal` says. Left out, `renderDocument` would write the body again without either (Task 1.15).
    body, // (Task 1.15)
    bodyStart: tools.length ? consentBanner(tools, { policyUrl: 'cookies/' }) : undefined, // (Task 1.15)
    heldScripts: heldScripts(tools) || undefined, // (Task 1.15)
  });
  const inlineHash = await sha256Base64(INLINE_CLASS_SCRIPT);
  const lastmod = handoff.createdAt.slice(0, 10);
  const files: ProjectFile[] = [];
  files.push({ path: 'public/index.html', data: page });
  files.push({ path: 'public/styles.css', data: buildExportStyles(design, theme.id).join('\n') });
  files.push({ path: 'public/script.js', data: buildClientScript(behaviours) });
  // The legal pages, each with the site's own header and footer, and each given the picture the home page was given. (Task 1.15)
  const legal = input.legal === false ? [] : legalPages(input, { body, tools, today: lastmod, og }, remember); // (Task 1.15)
  files.push(...legal); // (Task 1.15)
  for (const path of [...imagePaths].sort()) {
    const cut = renditions.find((r) => path === `images/${r.photoId}-${r.shapeId}-${r.width}.webp`);
    const data = cut?.data ?? placeholders.get(path.replace(/^images\//, ''));
    if (!data) throw new Error(`No file was given for ${path}.`);
    files.push({ path: `public/${path}`, data });
  }
  for (const id of new Set([theme.fonts.display, theme.fonts.body])) {
    const font = FONTS[id]!;
    files.push({ path: `public/fonts/${id}/${font.file}`, data: await input.assets.read(`public/fonts/${id}/${font.file}`) });
    files.push({ path: `public/fonts/${id}/LICENSE`, data: new TextDecoder().decode(await input.assets.read(`public/fonts/${id}/LICENSE`)) });
  }
  const initial = escapeXml((site.businessName.trim()[0] ?? 'W').toUpperCase());
  files.push({ path: 'public/favicon.svg', data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${roles.action}"/><text x="32" y="44" font-family="${FONTS[theme.fonts.display]!.family}, Georgia, serif" font-size="36" font-weight="700" text-anchor="middle" fill="${roles['on-action']}">${initial}</text></svg>` });
  // The security policy allows the servers of the tools that are on, and no others. (Task 1.15)
  // It is written once: the same text goes into `_headers` and into the Worker's own answers. (Appendix H)
  // Task 1.11 fills both blanks of the tools with nothing, because no tool is on before Task 1.15, and Task 1.15 fills
  // them with the servers of its tools. A blank left in the policy is no source a browser can read: it takes the one
  // inline script down with it.
  // Task 1.11 writes: const policy = replaceAll(headers, { inlineScriptHash: inlineHash, toolScriptOrigins: '', toolConnectOrigins: '' });
  const policy = replaceAll(headers, { inlineScriptHash: inlineHash, toolScriptOrigins: originsOf(tools, 'scriptOrigin'), toolConnectOrigins: originsOf(tools, 'connectOrigin') }); // (Task 1.15)
  files.push({ path: 'public/_headers', data: policy });
  files.push({ path: 'public/robots.txt', data: replaceAll(robots, { domain: input.domain }) });
  // Every page is in the sitemap: the home page and, from Task 1.15, each legal page.
  const urls = ['', ...legal.map((file) => file.path.replace(/^public\//, '').replace(/index\.html$/, ''))]; // (Task 1.15)
  // Task 1.11 writes: files.push({ path: 'public/sitemap.xml', data: replaceAll(sitemap, { domain: input.domain, lastmod, urls: `  <url>\n    <loc>${input.domain}/</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n` }) });
  files.push({ path: 'public/sitemap.xml', data: replaceAll(sitemap, { domain: input.domain, lastmod, urls: urls.map((path) => `  <url>\n    <loc>${input.domain}/${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n`).join('') }) }); // (Task 1.15)
  files.push({ path: '.gitignore', data: gitignore });
  files.push({ path: 'wrangler.jsonc', data: replaceAll(wrangler, { workerName: input.slug, rateLimitNamespace: namespaceOf(input.slug) }) });
  files.push({ path: 'check-site.mjs', data: checkSite });
  // The 404 page holds the business's name. It goes in as text, as Appendix H says: escaped for a page, then made a
  // string of JavaScript. A backtick or "${" in the name would end the page or run inside it. It holds the five colours
  // of the kit's page as blanks too (Appendix H, row 6): filled from the colour set, which no visitor typed.
  files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { securityHeaders: headersForTheWorker(policy), ...notFoundColours(roles), businessName: JSON.stringify(escapeXml(site.businessName)) }) });
  files.push({ path: 'src/inquiry.js', data: workerInquiry });
  files.push({ path: 'src/emails.js', data: emails({ roles, content, samples }) });
  files.push({ path: 'site.config.js', data: fillSiteConfig(siteConfig, site, input) });
  files.push({ path: 'README.md', data: replaceAll(readme, { businessName: site.businessName, workerName: input.slug, domain: input.domain }) });
  files.push({ path: 'SETUP-GUIDE.md', data: replaceAll(setupGuide, { businessName: site.businessName, workerName: input.slug, domain: input.domain }) });
  files.push({ path: 'HANDOFF.md', data: fillHandoff(handoffGuide, input, samples, [...imagePaths].filter((p) => p.includes('placeholder-')), modules, theme) });
  if (input.ogImage) files.push({ path: 'public/og.jpg', data: input.ogImage });
  return files;
}
```

Three things in it come from the tasks that add them:

```ts
// head.ts (Task 1.15)
/** The first image of the first hero is usually the largest thing on the first screen. The browser is told to fetch it first. */
export function prioritiseHero(body: string): { body: string; preloadImage?: string } {
  // The root is written class="s-hero-1 ui-band-page" (D.3, `Section`), so the class is found by its own edges and not by a space before it.
  const hero = /<section\b[^>]*\bs-hero-\d+\b[^>]*>/.exec(body);
  if (!hero) return { body };
  const start = hero.index;
  const image = /<img\b[^>]*>/.exec(body.slice(start))?.[0];
  if (!image || !image.includes(' loading="lazy"')) return { body };
  const eager = image.replace(' loading="lazy"', ' loading="eager" fetchpriority="high"');
  const attr = (name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(image)?.[1];
  const srcset = attr('srcset');
  const sizes = attr('sizes');
  const src = attr('src');
  const preloadImage = srcset
    ? `<link rel="preload" as="image" imagesrcset="${srcset}"${sizes ? ` imagesizes="${sizes}"` : ''} fetchpriority="high" />`
    : src
      ? `<link rel="preload" as="image" href="${src}" fetchpriority="high" />`
      : undefined;
  return { body: body.slice(0, start) + body.slice(start).replace(image, eager), preloadImage };
}

/** An address the kit's way: relative, so the site works at a domain root and in a sub-folder. `from` is "" for the home page and "privacy/" for a page in a folder. */
export function relativeTo(from: string, target: string): string {
  if (target.startsWith('#')) return (from ? '../' : '') + target;
  return from ? `../${target.replace(/^\//, '')}` : target.replace(/^\//, '');
}
```

```ts
// project.ts (Task 1.15)
/** The servers the tools load from, or send to, as text for the security policy: " https://…" for each, or "". */
const originsOf = (tools: ActiveTool[], field: 'scriptOrigin' | 'connectOrigin'): string =>
  [...new Set(tools.map((tool) => tool[field]).filter(Boolean))].map((origin) => ` ${origin}`).join('');
```

- `sha256Base64` is WebCrypto's `digest` in Node and in the browser alike.
- `emails({ roles, content, samples })` in `src/site/emails/emails.ts` writes `src/emails.js` with the colour set and the email wording inside it.
- `fillSiteConfig` and `fillHandoff` fill their templates from Appendix G.3 and G.5.
- `notFoundColours(roles)` gives `src/index.js` the five colours of the page for an address that is not there, one for each colour the kit's page uses (Appendix H, row 6).
- **A value a visitor typed is never put into a file the Worker runs as it was typed.** `site.config.js` and `src/emails.js` are JavaScript, and JavaScript reads a double quote, a backslash, a line break, a backtick and `${` in what it is given. `We sell 24" pizzas` put between the quotes of a template makes `site.config.js` no script at all, so the Worker does not load: the form answers nothing. A value written to be code runs when the Worker loads, where it can replace `fetch` and read the sending key from the header that carries it. So there is one rule: a typed value goes in through `JSON.stringify`, which makes it a string of JavaScript, and it stands in place of the template's own quotes. The template holds none around the blank (`fillSiteConfig` above, and G.6). `replaceAll` puts a value in as it is given, so it is never given a value a visitor typed as it was typed. It fills `src/index.js` with the name of the 404 page after `escapeXml` and `JSON.stringify` (Appendix H), and with the five colours of that page, which no visitor typed (Appendix H, row 6). It is for the templates that take no value a visitor typed: `_headers`, `robots.txt`, `sitemap.xml` and `wrangler.jsonc`. It is for the three guides of G.5 too, which are documents and not scripts. It is wrong for `site.config.js` and `src/emails.js`, and it is not used on them. Nothing is forbidden to a visitor to make this pass: a business may use a quote, and `validateContent` keeps passing one.
- `imagePaths` is the set the callbacks filled, in the order the page first asked for them.
- A path sorted once, at the end, is what makes the same design give the same files.

### G.3 `site.config.js`

The template, `src/site/generator/config/site.config.js.template`. `fillSiteConfig` (G.2) fills it. **A typed value stands in the file as a string of JavaScript, and the template holds no quotes of its own around its blank:** `fillSiteConfig` writes `JSON.stringify` of the value, which escapes a double quote, a backslash and a line break inside it and adds the quotes. `replaceAll` on this template would put the value in as the visitor typed it, and `We sell 24" pizzas` is then no script. The test of Task 1.11 that would notice, "passes a syntax check on every script it ships", runs on the special wording of B.5 as well as on the ordinary one. A value the client did not give is left empty, and the line above it carries the `SAMPLE` marker.

```js
// Generated by Website Creator. Only the Worker (src/) reads this file. The page is a static file, and its script
// takes what the form needs from the form's own data- attributes.
// Change every line this file marks before the website goes live.

export default {
  business: {
    name: {{businessName}},
    tagline: {{tagline}},
    phone: {{phone}},
    // Enquiries are sent to this address.
    {{emailMarker}}
    email: {{email}},
    // The site's final address. It also decides the address the two emails are sent from.
    {{websiteMarker}}
    website: {{website}},
    // The business's time zone, for the time shown in the emails.
    {{timeZoneMarker}}
    timeZone: {{timeZone}},
    currency: "$",
  },
};
```

A marker is an empty string when the value is set, and otherwise a comment such as `// SAMPLE: not set. Type the email address enquiries should go to.`

### G.4 The other templates

`src/site/generator/worker/wrangler.jsonc`:

```jsonc
// Settings for deploying this website as a Cloudflare Worker. Generated by Website Creator.
// Cloudflare serves the files in /public. Requests that match no file are handled by src/index.js.
// Cloudflare builds it from the repository with `npx wrangler deploy`.
// The site's address and the RESEND_API_KEY secret are set in the Cloudflare dashboard, so a deploy never changes them.
{
  // Must match the Worker's name in the Cloudflare dashboard exactly.
  "name": "{{workerName}}",
  "main": "src/index.js",
  "compatibility_date": "2026-11-01",
  // true until the site has a domain of its own. The Worker is then reachable at an address ending in workers.dev.
  "workers_dev": true,
  // Keeps anything set in the dashboard, such as the sending key.
  "keep_vars": true,
  "assets": { "directory": "./public" },
  // At most 5 form requests a minute from one visitor. The number is this site's own.
  "ratelimits": [{ "name": "INQUIRY_LIMITER", "namespace_id": "{{rateLimitNamespace}}", "simple": { "limit": 5, "period": 60 } }]
}
```

`src/site/generator/worker/_headers`:

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-{{inlineScriptHash}}'{{toolScriptOrigins}}; font-src 'self'; connect-src 'self'{{toolConnectOrigins}}; frame-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/images/*
  Cache-Control: public, max-age=604800
```

The policy allows exactly one inline script: the line that adds the class `js`, by its hash. It allows the servers of the statistics tools the owner chose, and no others (Task 1.15, which writes the line of G.2 that fills them). Both tokens are empty when no tool is on.

`src/site/generator/worker/robots.txt`:

```
User-agent: *
Allow: /

Sitemap: {{domain}}/sitemap.xml
```

`src/site/generator/worker/sitemap.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{{urls}}</urlset>
```

`urls` is one `<url>` block for every page: the home page, then each legal page. Each has its `lastmod`. The kit's document describes a sitemap with one page. The owner asked for legal pages, so this is the one place where the plan adds to the kit's list.

`src/site/generator/worker/gitignore` (the file itself is named `.gitignore` in the download):

```
.wrangler/
node_modules/
.dev.vars
```

### G.5 The three guides

They are written in the kit's voice: plain words, one action per line, a thing to run and what it should print.

**`README.md`**, the launch checklist. Sections, in order:

1. **What this folder holds.** The file list of G.1, one line each.
2. **What you need first.** A GitHub account, a Cloudflare account, the email address enquiries go to, and a Resend account with this site's domain added.
3. **Fix what the check lists.** Run `node check-site.mjs` in this folder. It lists example wording, grey placeholder photos, unset details and an email address that is not an address. It must print `OK` before anything else is done.
4. **Put the site in a repository.** `git init -b main`, add, commit, then `gh repo create <name>-site --private --source=. --remote=origin --push`. A private repository works as long as the host's GitHub connection may read it.
5. **Add it to Cloudflare as a Worker.** Log in to the account that will own the site. Import the repository. Check three settings before saving: the Worker's name is `{{workerName}}` and must match `wrangler.jsonc` exactly, the deploy command is `npx wrangler deploy`, and the production branch is `main`.
6. **Add the sending key.** In the Worker's settings, under variables and secrets, add `RESEND_API_KEY`. Until it is there the form answers "Server not configured", which is right.
7. **Let the sending service use the domain.** In Resend, add `{{domain}}` and complete its checks. The two emails are sent from `hello@` followed by the domain.
8. **Connect the domain.** Add it as a custom domain of the Worker. It must already be in the same Cloudflare account. Then set `"workers_dev": false` in `wrangler.jsonc`.
9. **Send one real request** from a phone. Both emails must arrive: the business's and the visitor's copy.
10. **If a push is not live after ten minutes.** Look at the Worker's build history. Check that the name matches. A hand deploy is `npx wrangler whoami`, which must name the right account, and then `npx wrangler deploy`. Its closing line "No targets deployed" is expected and does not mean nothing went live.

11. **The legal pages.** `public/privacy/`, `public/terms/`, `public/cookies/` and `public/accessibility/` hold the four pages most websites are expected to have. They were written from this website's own form and settings. `check-site.mjs` lists the few details only the business can give. Each is marked `[SAMPLE: …]` in its page. Fill those in. Then someone who knows the law where the business operates reads all four, before the website is announced. If the form changes later, or a statistics tool is switched on, these pages change with it.

**`SETUP-GUIDE.md`** has the same eleven sections for someone who has never used Git: no commands, and "Upload the files" instead of Step 4 (on GitHub: create a repository, then *Add file, Upload files*, and drag the folder's contents in).

**`HANDOFF.md`**, the brief for the agent. It says, in this order:

1. **What this is.** "{{businessName}}'s website, made with Website Creator. Version {{version}}. The client approved it on {{approvedAt}}," or "The client has not approved it yet."
2. **Read first.** `README.md`, then the kit's `01-design-system.md`, `03-client-content.md` and `04-qa-checklist.md`, if the kit is at hand.
3. **The rules.** Publish only what the client supplied. Never invent a review, a price, an hour, a guarantee or a credential. Never weaken a check to make it pass. Report what was not run.
4. **The design.** A table of section, layout name, and description, then the theme and its colour set.
5. **The client.** The contact block from the handover.
6. **The conversation.** Every message between client and owner, oldest first, with who wrote it.
7. **Still to fix.** Every line that is still example wording, with where it is. Every placeholder photo, with its file name. Every business detail that is not set.
8. **The checks.** `node check-site.mjs`, the kit's `check_site.py`, the layout sweep at the 13 widths, and one real labelled email.
9. **Where things live.** The file list of G.1, and the three places a colour comes from: the colour set on `<html>`, the theme block in `styles.css`, and the colours inside `src/emails.js`.
10. **The legal pages.** The four pages and what each one says. Every `[SAMPLE: …]` in them, with its file and line, as wording to obtain from the client: how long enquiries are kept, how quickly they are answered, the address, the region whose law applies, and the day someone checked the accessibility by hand. Then, in plain words: this wording is a draft. Have a lawyer read it. When the download was made with a statistics tool, it names the tool and says that the visitor is asked first.

### G.6 The two emails

`src/site/emails/emails.ts` fills the template `src/site/emails/emails.js.template`, read as text, and so writes `src/emails.js`. The template starts from the kit's `Website Redesign Kit/starter/src/emails.js` and keeps what the kit does well: tables and inline styles, a text version of each email, every typed value escaped, and nothing loaded from outside. It changes three things:

- There is no estimated price. Where the kit showed the price panel, each of the two emails shows what the visitor chose: the service, the date, the time and the number of people, each on a line of its own and only when given (Appendix H, row 2).
- The colours are the site's own. `emails({ roles })` writes the colour set into the file as constants.
- The wording is the content's. The closing line of the visitor's email is the content's `successText`. **Each typed value is written into the file through `JSON.stringify`, as G.2 says for `site.config.js`, in place of the template's own quotes.** The kit's blanks stand inside quotes (`const SIZE_LABEL = "{{size_label}}";`) and inside template literals (`}. {{confirmation_next}}`), which is right for a person who fills in `FILL-IN.json` and wrong for what a visitor typed: there `We sell 24" pizzas` makes the file no script, and a backtick or `${` would end a template literal or run inside it. So `replaceAll` is not used on this file either, and no typed value stands inside a template literal. `emails()` escapes nothing for a page: the Worker escapes each value when it puts it into an email, as the kit does.

Only the HTML of the two emails is escaped. Their text version holds what was typed as it was typed, as the kit's emails do: a text version is shown as text, and an escaped `&lt;` would be shown as `&lt;`. The Worker tests check both, in both emails.

## Appendix H: The form endpoint of a client site

`src/site/generator/worker/index.js.template` and `src/site/generator/worker/inquiry.js` start as copies of the kit's `starter/src/index.js` and `starter/src/inquiry.js`. The kit's trimming and its two-phase send are kept exactly. The kit's order of checks is not kept: the three rules for the whole server hold here too (Part 4, in front of Task 4.1). `POST /api/inquiry` checks in this order, and no check reads the body:

1. The method. Anything but `POST` answers 405 `method`.
2. The sending key and the binding `INQUIRY_LIMITER`. Either one missing answers 500 `not-configured`. A missing setting never makes the route open.
3. The size of the body. Over 512 KB answers 413 `too-large`. That is the cap of the builder's own server (J.1). The size is read from the `Content-Length` header. A request with no header has its bytes counted as it is read, and is refused as soon as the count passes the cap.
4. The site the request comes from. Another site answers 403 `cross-origin`. An `Origin` header that is not a web address, such as `null`, or that is empty, is from another site too. A request with no `Origin` header is allowed.
5. The rate limit. Over the limit answers 429 `too-many`.

The body is read only after all five. Then come the spam field, the fields and the sending, as in the kit.

The Worker reads no `TURNSTILE_SECRET_KEY` and no token, and calls no server but the sending service. The form's protection against spam is the hidden field and the limit of five requests a minute, which `wrangler.jsonc` sets. No file of a download names a bot check. If the owner asks for one, it is new work: its widget, its question at download and its line in the Cookie policy come with it.

The changes from the kit:

| # | Change | Why |
|---|---|---|
| 1 | The settings come from `site.config.js` at the folder's root, not from a price file | There is no price file. The recipient email lives where the owner asked for it |
| 2 | Fields: `name`, `email` and `message` as in the kit. `phone` up to 30. `service`, `date`, `time` and `party` are optional. Each is kept only when it has the shape its field in E.6 gives: a service name of at most 60 characters, a date `YYYY-MM-DD`, a time `HH:MM` and a whole number from 1 to 99. Any other value becomes empty, and the emails leave its line out | The form can ask for more than a message |
| 3 | A body that is a form post, not JSON, is accepted too | A visitor without JavaScript gets a real answer instead of the address bar |
| 4 | The sender's name is in double quotes, and `"`, `\` and `<` are taken out of it, and a line break in it becomes a space. Then comes the address in angle brackets | The kit's unquoted name can make the sending service refuse a business name with a comma. Inside the quotes, `"` and `\` would end them or escape what follows. A line break is not allowed in a header, so every send would fail. And `<` could be read as the start of the address |
| 5 | The sending key goes in the `Authorization` header, as the kit does. A refusal is logged with its status and error code, never the visitor's text. The status is the one the sending service answered, and the error code is the `name` in its answer, such as `validation_error`. Its `message` may quote what the visitor typed, so it is not logged | The kit swallowed the reason |
| 6 | The 404 page and the emails take their colours from the colour set. Each colour the kit's 404 page holds becomes the blank of its role, and the generator fills the five blanks as it fills the name of that page (below, and G.2) | They follow the theme |
| 7 | Every answer the Worker builds carries the five headers that `_headers` sets on every file (G.4), and an HTML answer also `Cache-Control: no-store`. `_headers` cannot do it: Cloudflare applies that file to the files it serves, never to what a Worker answers. The policy is written once: the generator fills `_headers` and the Worker from the same text (G.2). `src/index.js` holds `JSON.parse("{{securityHeaders}}")`, and one function makes every answer, with those headers | Security headers are present on every page and file (`vision.md`) |
| 8 | `console.log` one line per request, whichever request the Worker answers: the method, the path and the status, as `POST /api/inquiry 200` | The owner can see that the form is being used |
| 9 | The 404 page is joined from three pieces of the kit's own text, with the business's name between them as text, as G.2 wrote it. The kit's two `{{business_name}}` blanks are gone | A backtick or `${` in a name would end the page's template literal or run inside it, a `<` in it would be markup, and the kit's check reports a blank that is still there |

**The 404 page of `src/index.js`.** The kit's file holds the page in one template literal, with the business's name in two places. The generator fills the name (G.2) with `JSON.stringify(escapeXml(site.businessName))`: a string of JavaScript that holds the name, with `<`, `>`, `&`, `'` and `"` escaped for a page. The port puts it in as text, and never inside a template literal. In place of the kit's `const NOT_FOUND_PAGE`, to the end of the file:

```js
// The business's name, as the generator wrote it (G.2): a string of JavaScript that holds the name, escaped for a page.
const BUSINESS_NAME = {{businessName}};

// The 404 page, joined from three pieces of the kit's own text, with the name between them. The name never stands
// inside a template literal, where a backtick or "${" in it would end the page or run as code.
const NOT_FOUND_PAGE = NOT_FOUND_HEAD + BUSINESS_NAME + NOT_FOUND_BODY + BUSINESS_NAME + NOT_FOUND_FOOT;
```

`NOT_FOUND_HEAD`, `NOT_FOUND_BODY` and `NOT_FOUND_FOOT` are the kit's own text of that literal, cut where its two blanks stand and with the blanks left out: the text before the first blank, the text between the two, and the text after the second. Row 6 changes the colours inside them.

**The colours of the 404 page (row 6).** The kit's page holds four colours, written by hand (`starter/src/index.js`, lines 34 and 38). Each becomes the blank of its role in the colour set, in the place where the kit's page has it, and G.2 fills the five blanks as it fills the name of the page. A colour is worked out and never typed, so `replaceAll` may fill these.

| The kit’s colour | Where the kit’s page uses it | The role | The blank |
|---|---|---|---|
| `#FBFAF7` | the background of `body` | `--bg` | `{{bg}}` |
| `#0A3A3E` | the text of `body` | `--ink` | `{{ink}}` |
| `#2C5B5A` | the text of `p` | `--body` | `{{body}}` |
| `#2EC4B6` | the background of `a` | `--action` | `{{action}}` |
| `#0A3A3E` | the text of `a` | `--on-action` | `{{onAction}}` |

The page holds no other colour. Under a theme whose base is dark the set gives a dark `--bg` and a light `--ink`, and the page follows.

Every answer:

| Request | Answer |
|---|---|
| Anything but POST to `/api/inquiry` | 405, `{ ok: false, error: "method" }` |
| No sending key on the Worker, or no `INQUIRY_LIMITER` binding | 500, `{ ok: false, error: "not-configured" }`, and the page says so |
| A body over 512 KB | 413, `{ ok: false, error: "too-large" }` |
| From another site | 403, `{ ok: false, error: "cross-origin" }` |
| Over the limit | 429, `{ ok: false, error: "too-many" }` |
| A body that cannot be read, or no body at all | 400, `{ ok: false, error: "bad-request" }` |
| The spam field filled | 200, `{ ok: true }`, and nothing is sent |
| Name under 2 characters, email missing or malformed | 400, `{ ok: false, error: "invalid", fields: ["name"] }` |
| The email to the business refused | 502, `{ ok: false, error: "send-failed" }`, and nothing else is sent |
| The email to the business sent | 200, `{ ok: true, copySent: true }` or `{ ok: true, copySent: false }` |

A form post answers with a page, on success and on every refusal, and the page keeps the status of the answer. `Request received` on success, and otherwise a short page that says `Your request was not sent`, with a `mailto:` link and the business's phone number. This holds before the body is read, for each of the five checks and for a body counted over the cap, because a form post is known by its `Content-Type` header, `application/x-www-form-urlencoded`. The page is built when it is asked for, from `site.config.js`, so it shows each value as text and never as markup: `<b>`, `"` and `'` typed in the business's name or phone number are characters on the page. It makes a link only from a value a link may hold, as a button's target may (B.3): an email address with no whitespace and none of `"`, `<`, `>`, a backtick or a backslash, before the `@` or after it (#137), and a phone number of digits, spaces, brackets, dots and dashes with a leading `+`. Any other value is shown as text, without a link.

## Appendix I: The database

`migrations/0001_init.sql`. The private links and the one-time links are stored as hashes, so a copy of the database holds nothing that opens a door.

```sql
CREATE TABLE admins (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  auth_hash       TEXT NOT NULL,
  kdf_salt        TEXT NOT NULL,
  kdf_iterations  INTEGER NOT NULL,
  created_at      TEXT NOT NULL,
  disabled_at     TEXT
);

CREATE TABLE one_time_links (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL,             -- 'invite' or 'reset'
  token_hash  TEXT NOT NULL UNIQUE,
  email       TEXT NOT NULL,
  admin_id    TEXT,                      -- the admin a reset is for
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);

CREATE TABLE designs (
  id                 TEXT PRIMARY KEY,
  token_hash         TEXT NOT NULL UNIQUE,
  status             TEXT NOT NULL,       -- 'draft', 'new', 'in_review', 'changes_requested', 'approved'
  paid_status        TEXT NOT NULL DEFAULT 'unpaid',
  library_version    TEXT NOT NULL,
  industry           TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  submitted_at       TEXT,
  contact_json       TEXT,
  current_version    INTEGER NOT NULL DEFAULT 1,
  approved_version   INTEGER,
  approved_at        TEXT,
  download_count     INTEGER NOT NULL DEFAULT 0,
  downloaded_at      TEXT,
  downloaded_version INTEGER
);
CREATE INDEX designs_status ON designs(status, created_at DESC);
CREATE INDEX designs_created ON designs(created_at DESC);

CREATE TABLE versions (
  design_id       TEXT NOT NULL,
  number          INTEGER NOT NULL,
  design_json     TEXT NOT NULL,
  content_json    TEXT NOT NULL,
  author_role     TEXT NOT NULL,          -- 'client' or 'admin'
  author_admin_id TEXT,
  note            TEXT,
  created_at      TEXT NOT NULL,
  PRIMARY KEY (design_id, number)
);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,
  design_id       TEXT NOT NULL,
  author_role     TEXT NOT NULL,          -- 'client' or 'admin'
  author_admin_id TEXT,
  visibility      TEXT NOT NULL,          -- 'client' or 'internal'
  section_id      TEXT,
  version_number  INTEGER,
  body            TEXT NOT NULL,
  created_at      TEXT NOT NULL
);
CREATE INDEX messages_design ON messages(design_id, created_at);

CREATE TABLE photos (
  id         TEXT PRIMARY KEY,
  design_id  TEXT NOT NULL,
  kind       TEXT NOT NULL,               -- 'master' or 'thumb'
  mime       TEXT NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  bytes      INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (id, kind)
);
CREATE INDEX photos_design ON photos(design_id);
```

Times are ISO strings in UTC. The database holds no IP address and no tracking data.

## Appendix J: The routes

Every answer is JSON with `ok`. A failure is `{ ok: false, error: "<code>" }` with the status that says which kind.

### J.1 The public routes

`POST /api/designs`, `PUT /api/designs/:token` and `POST /api/designs/:token/submit` check, in this order: the body is read, under 512 KB (413 `too-large`) and one JSON object (400 `invalid-json`), the request is from the builder's own pages (403 `cross-origin`), the rate limit (429 `too-many`), then the content. Two of them carry a bot token, `POST /api/designs` and `POST /api/designs/:token/submit`, and each checks it after the rate limit and before the content (403 `bot`). `PUT /api/designs/:token` carries none and makes no bot check, because it can only change a design that `POST /api/designs` made behind the bot check, and only whoever holds its private link can name it.

`POST` and `PUT` check the content on the server with the page's own checks, `validateDesign` and `validateContent`: the same code the builder page runs, so the server never trusts a check that only the browser made (Task 4.3). Every route of this table that reads JSON answers 400 `invalid-json` to a body that is not JSON or not an object, and to one whose `contact` is not an object or whose `note`, `industry` or `starterId` is not a text or `null`, and never a 500. A refusal stores nothing, so a `GET` after it reads as it did before. When a save is refused, the builder page shows each error and issue at its own field and keeps everything the visitor typed (Task 3.6).

| Method and path | Body | Answer | Notes |
|---|---|---|---|
| `GET /api/config` | none | `{ ok, libraryVersion, turnstileSiteKey, maxPhotos: 30 }` | |
| `POST /api/designs` | `{ design, content, starterId, industry, turnstileToken }` | 201 `{ ok, id, token }` | The design must validate: the server runs `validateDesign` (400 `invalid-design` with `errors`). The wording is checked by `validateContent`: an issue that is not about something missing answers 400 `invalid-content` with `issues`. A draft may still miss things (`REQUIRED`, `TOO_FEW`). Creates a draft and its version 1 |
| `GET /api/designs/:token` | none | `{ ok, design, versions, current, messages, photos }` | `messages` holds only what the client may see. `design` is `{ id, status, currentVersion, approvedVersion, approvedAt, createdAt, updatedAt, submittedAt, industry }`. The contact details are never in this answer |
| `PUT /api/designs/:token` | `{ design, content, note? }` | `{ ok, version }` | The server runs the same checks as for `POST`: `validateDesign` answers 400 `invalid-design` with `errors`, and `validateContent` answers 400 `invalid-content` with `issues` for an issue that is not about something missing. A draft may still miss things (`REQUIRED`, `TOO_FEW`). Nothing is stored on a refusal. On a draft it changes version 1 in place. On a sent design it makes the next version, by `client`. After an approval it sets the status to `changes_requested`. A note becomes a message |
| `POST /api/designs/:token/submit` | `{ contact: { name, email, phone?, businessName?, town?, about?, marketingOptIn? }, agreed: true, turnstileToken }` | `{ ok }` | The wording must be complete (400 `wording-incomplete` with `issues`). Without `agreed: true` it answers 400 `not-agreed`. Sets `new` and the time. Stores the contact details, the time of the agreement (`agreedAt`) and `marketingOptIn` |
| `PUT /api/designs/:token/photos/:photoId?kind=master\|thumb&width=…&height=…` | the file's bytes | 201 `{ ok, id, kind, width, height, bytes }` | 415 `wrong-type` when the bytes are not a WebP or a JPEG. 413 over 4 MB. 409 `too-many` at the 31st photo |
| `GET /api/photos/:photoId/:kind` | none | the file | Public by its unguessable id. Cached for a year |
| `DELETE /api/designs/:token/photos/:photoId` | none | `{ ok }` | Removes both sizes |
| `POST /api/designs/:token/messages` | `{ body, sectionId? }` | 201 `{ ok, id, createdAt }` | By `client`, for the client to see. 1 to 4,000 characters |
| `POST /api/designs/:token/approve` | `{ version, confirmFacts, confirmPhotos }` | `{ ok, version }` | 409 `not-current` for a version that is not the current one. 400 `not-confirmed` when a confirmation is missing |
| `DELETE /api/designs/:token` | none | `{ ok }` | (Task 4.13) Removes the design, every version, every message and every photo. Same site (403) and the rate limit (429). No bot check, because a delete makes nothing public |

A wrong or unknown token answers 404 `not-found`, the same as a missing route, so it cannot be told from a real one. That holds for `DELETE` too: deleting twice is not an error the visitor can learn from.

### J.2 The admin routes

| Method and path | Body | Answer | Notes |
|---|---|---|---|
| `GET /api/admin/needs-setup` | none | `{ ok, setup: boolean }` | True while no admin exists |
| `GET /api/admin/login-params?email=` | none | `{ ok, salt, iterations }` | A real salt, or one derived from the secret for an unknown email |
| `POST /api/admin/login` | `{ email, authKey, turnstileToken }` | `{ ok, admin: { id, email } }` and the cookie | 401 `wrong-credentials`. 429 after 5 attempts a minute |
| `POST /api/admin/logout` | none | `{ ok }` | Clears the cookie |
| `GET /api/admin/session` | none | `{ ok, authenticated: true, admin }` | 401 when not signed in |
| `POST /api/admin/setup` | `{ setupKey, email, salt, iterations, authKey }` | 201 `{ ok, admin }` and the cookie | Only while no admin exists (409 `already-set-up`), and only with the right key (403) |
| `POST /api/admin/team/accept` | `{ token, email, salt, iterations, authKey }` and the cookie | `{ ok, admin }` | Redeems an invitation |
| `POST /api/admin/team/reset` | `{ token, salt, iterations, authKey }` | `{ ok }` | Redeems a reset link. Signs nobody in |
| `GET /api/admin/team` | none | `{ ok, admins: [{ id, email, createdAt, disabledAt }] }` | |
| `POST /api/admin/team/invites` | `{ email }` | 201 `{ ok, url }` | A link that lasts 24 hours |
| `POST /api/admin/team/:adminId/reset-links` | none | 201 `{ ok, url }` | A link that lasts 15 minutes |
| `PATCH /api/admin/team/:adminId` | `{ disabled: boolean }` | `{ ok }` | An admin cannot disable themselves (400) |
| `GET /api/admin/overview` | none | `{ ok, counts: { new, inReview, changesRequested, approved, notDownloaded }, recent: […] }` | The ten newest |
| `GET /api/admin/designs?status=&q=&page=` | none | `{ ok, designs: […], page, pages }` | 50 a page. A row is `{ id, businessName, contactName, email, town, industry, theme, status, paidStatus, currentVersion, approvedVersion, createdAt, submittedAt, downloadCount, sectionCount }` |
| `GET /api/admin/designs/:id` | none | `{ ok, design, contact, versions, current, messages, photos, token }` | `messages` holds the internal notes too. `token` is the client's link |
| `GET /api/admin/designs/:id?version=N` | none | the same, with that version as `current` | |
| `PATCH /api/admin/designs/:id` | `{ status?, paidStatus? }` | `{ ok }` | `status` to `approved` is refused (400 `not-by-admin`) |
| `PUT /api/admin/designs/:id/content` | `{ design, content, note }` | `{ ok, version }` | By `admin`. The server runs the same checks as for `PUT /api/designs/:token` (`validateDesign`, `validateContent` and the shape): 400 `invalid-design` or 400 `invalid-content`, and nothing is stored. The body is read as for `PUT` too: a body that is not JSON or not an object, or a `note` that is not a text, answers 400 `invalid-json`, and nothing is stored. The note, 1 to 500 characters, becomes "We suggested a change: <note>" |
| `POST /api/admin/designs/:id/messages` | `{ body, sectionId?, visibility: 'client' \| 'internal' }` | 201 `{ ok, id, createdAt }` | |
| `POST /api/admin/designs/:id/downloads` | `{ version }` | `{ ok }` | Adds one to the count, and records the version and the time |
| `GET /api/admin/designs/:id/photos/:photoId/master` | none | the file | |
| `GET /api/admin/designs/:id/export` | none | a JSON file, `design-<id>.json` | (Task 4.13) Everything stored about the design: the design, the contact details with the agreement, every version, every message including team notes, and the list of photos with their addresses. `Cache-Control: no-store` |
| `DELETE /api/admin/designs/:id` | none | `{ ok }` | (Task 4.13) Removes the design, every version, every message and every photo |

Every route from `GET /api/admin/team` to the end needs a session and a same-site request. Without a session it answers 401. With no `SESSION_SECRET` set, every admin route answers 503 `not-configured`. A route of this table that reads JSON answers 400 `invalid-json` to a body that is not JSON or not an object, as J.1 says, and never a 500.

### J.3 The API client

`src/shared/api.ts`. Every function throws an `ApiError` with the status and the code, and never shows a server message to a person.

```ts
export class ApiError extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) throw new ApiError(response.status, data.error ?? 'unknown', data);
  return data;
}

export const getConfig = () => call<ApiConfig>('GET', '/api/config');
export const createDesign = (body: NewDesign) => call<{ id: string; token: string }>('POST', '/api/designs', body);
export const getDesign = (token: string) => call<DesignState>('GET', `/api/designs/${token}`);
export const saveDesign = (token: string, body: SavedDesign) => call<{ version: number }>('PUT', `/api/designs/${token}`, body);
export const submitDesign = (token: string, body: Submission) => call<{ ok: true }>('POST', `/api/designs/${token}/submit`, body);
export const postMessage = (token: string, body: NewMessage) => call<{ id: string; createdAt: string }>('POST', `/api/designs/${token}/messages`, body);
export const approveDesign = (token: string, body: Approval) => call<{ version: number }>('POST', `/api/designs/${token}/approve`, body);
export const photoUrl = (photoId: string, kind: 'master' | 'thumb') => `/api/photos/${photoId}/${kind}`;

export async function uploadPhoto(token: string, photoId: string, kind: 'master' | 'thumb', blob: Blob, width: number, height: number) {
  const query = new URLSearchParams({ kind, width: String(width), height: String(height) });
  const response = await fetch(`/api/designs/${token}/photos/${photoId}?${query}`, { method: 'PUT', body: blob, headers: { 'content-type': blob.type } });
  const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) throw new ApiError(response.status, data.error ?? 'unknown');
}

export const deletePhoto = (token: string, photoId: string) => call<{ ok: true }>('DELETE', `/api/designs/${token}/photos/${photoId}`);
export const deleteDesign = (token: string) => call<{ ok: true }>('DELETE', `/api/designs/${token}`);
/** The address of the export. The page opens it as a link with `download`, so the file is saved, not shown. (Task 4.13) */
export const exportUrl = (id: string) => `/api/admin/designs/${id}/export`;
```

The admin calls live in `src/admin/api.ts` on the same `call` function: `needsSetup`, `loginParams`, `login`, `logout`, `session`, `setup`, `acceptInvite`, `resetPassword`, `team`, `invite`, `resetLink`, `setDisabled`, `overview`, `listDesigns`, `getAdminDesign`, `patchDesign`, `saveAdminContent`, `postAdminMessage`, `recordDownload`, `deleteDesign(id)`.

### J.4 The test double

`tests/helpers/api.ts` answers the routes of J.1 and J.2 in memory, so the builder can be tested before the server exists and without a network. `installApiMock(page, config)` answers `GET /api/config` with `{ ok: true, libraryVersion: 'test', turnstileSiteKey: 'test-site-key', maxPhotos: 30, ...config }`. For every other route it does what Appendix J says, on an in-memory state.

```ts
export interface ApiConfig {
  libraryVersion: string;
  turnstileSiteKey: string;
  maxPhotos: number;
}

export interface MockDesign {
  id: string;
  token: string;
  status: string;
  currentVersion: number;
  approvedVersion: number | null;
  saves: { design: unknown; content: unknown; note?: string }[];
  submitted: { name: string; email: string; [key: string]: unknown } | null;
  turnstileToken: string | null;
  messages: { authorRole: 'client' | 'admin'; body: string }[];
}

export interface MockState {
  designs: MockDesign[];
}

export async function installApiMock(page: Page, config: Partial<ApiConfig> = {}): Promise<void>;
/** Makes the double hold one sent design, and returns its private token. */
export function seedDesign(fields: { version: number; approved?: boolean }): string;
/** What the double has been asked so far. */
export function lastApiState(): MockState;
/** What J.1 answers when a save is refused: the code, and the errors or the issues it names. */
export interface Refusal {
  error: 'invalid-design' | 'invalid-content';
  errors?: { code: string; path: string; message: string }[];
  issues?: { sectionId: string; path: string; code: string; message: string }[];
}
/** Makes the double answer 400, with `{ ok: false, ...answer }`, to the next `POST /api/designs` or `PUT /api/designs/:token`, and store nothing. The save after that is answered as before. */
export function refuseNextSave(answer: Refusal): void;
```

The double keeps the bot token it was given in `turnstileToken`, which is how a test proves the token was sent. It keeps `agreed` and `marketingOptIn` in `submitted`, and answers 400 `not-agreed` when `agreed` is not `true` (Task 3.6). It refuses the next save with `refuseNextSave(answer)`, as the real server does when its checks fail (Task 3.6). It answers `DELETE /api/designs/:token` by removing that design (Task 4.13).

## Appendix K: The checks

### K.1 The structure check

`src/site/check/structure.ts` reads a generated project from memory and returns `{ errors, mustFix }`. An `error` means the generator wrote something wrong. A `mustFix` is something the owner still has to do.

The check works page by page (Task 1.15). A page is `public/index.html` or `public/<name>/index.html`. Every rule that reads a page runs on each page, and resolves relative addresses from the page's own folder.

| Code | Kind | What it looks for | The kit's check sees it too |
|---|---|---|---|
| `MISSING_FILE` | error | A file, stylesheet, script or page that a page refers to does not exist. A folder link such as `privacy/` is a reference to `privacy/index.html` | yes, on the home page |
| `UNUSED_FILE` | error | A file under `public/` that no page, stylesheet or script of the download names, other than `_headers`, `robots.txt`, `sitemap.xml`, `favicon.svg`, the `LICENSE` beside a font (`public/fonts/<id>/LICENSE`, which every download ships) and the pages themselves. A page, a stylesheet or a script names a file by a relative address, resolved from its own folder, or by an absolute address on the site's own domain, which is the host of the home page's canonical address. So the home page names `public/og.jpg` from Task 1.15 on, by its `og:image` alone (#137): it is not a file nobody uses | yes |
| `HTML_TAG_NOT_CLOSED` | error | A tag that opens and never closes, or closes without opening | yes |
| `DUPLICATE_ID` | error | Two elements with the same `id` | yes |
| `MORE_THAN_ONE_H1` | error | Not exactly one `h1` | yes |
| `HEADING_SKIPPED` | error | A heading more than one level below the one before it, as O.7 reads it: a page's first heading is read as coming after its `h1` | no |
| `DANGLING_LINK` | error | An in-page link whose target does not exist | yes |
| `IMG_WITHOUT_ALT` | error | An `<img>` with no `alt` attribute | yes |
| `FIELD_WITHOUT_LABEL` | error | An `<input>`, `<select>` or `<textarea>` with no `<label for>` | yes |
| `SCRIPT_MODULE_NOT_MODULE` | error | A script that uses `import` or `export` and is not loaded as a module | yes |
| `FONT_NOT_HOSTED` | error | A font or stylesheet loaded from `fonts.googleapis.com`, `fonts.gstatic.com` or another host | yes |
| `LEFTOVER_NOTE` | error | Visible text that is a note to the client: "replace this", "placeholder", "lorem ipsum", "todo" | yes |
| `LEFTOVER_BLANK` | error | A `{{blank}}` left in any text file | yes |
| `BAD_JSON` | error | Structured data in the page, a block of `application/ld+json`, that does not parse | yes |
| `MISSING_IMPORT` | error | A file that `src/*.js` imports does not exist | yes |
| `FUNCTIONS_FOLDER` | error | An old Pages `functions/` folder | yes |
| `BAD_WORKER_NAME` | error | A Worker name that is empty, over 63 characters, or not letters, digits and dashes | no |
| `REQUIRED_FILE` | error | One of the files of G.1 is missing | no |
| `CSP_HASH` | error | The hash in `_headers` is not the hash of the page's one inline script | no |
| `LEGAL_PAGE_MISSING` | error | A legal page is expected and is missing, or the home page does not link to it | no |
| `PAGE_NOT_LISTED` | error | A page the sitemap leaves out, or a sitemap address with no page | no |
| `TITLE_MISSING` | error | A page with no title | no |
| `TITLE_TOO_LONG` | error | A title over 60 characters, counted as a visitor reads it: the text of `<title>` is unescaped first, so an entity is one character and not six | no |
| `TITLE_USED` | error | A title that another page of the site has, read the same way | no |
| `DESCRIPTION_TOO_LONG` | error | A description over 160 characters | no |
| `DESCRIPTION_USED` | error | A description that another page of the site has | no |
| `CANONICAL_MISSING` | error | A page with no canonical address | no |
| `SHARE_TAGS` | error | (Task 1.15) A page with no `og:title` or no `og:url`, and no `og:description` while it has a description. When the download ships `public/og.jpg`: a page with no `og:image`, `og:image:width`, `og:image:height`, `og:image:alt` or `twitter:card` | no |
| `HERO_IMAGE_LAZY` | error | The first image of the first hero is loaded late, has no `fetchpriority="high"`, or has no preload in the head | no |
| `TOOL_NOT_HELD` | error | (Task 1.16) A script from another server that the browser would run | no |
| `sample` | mustFix | An element with `data-sample` and no `data-blank`, and a `SAMPLE` comment in `src/emails.js` | no |
| `placeholder` | mustFix | A file named `placeholder-*` under `public/images/` | yes, by the photo's hash, for the shapes the kit has |
| `config` | mustFix | A `SAMPLE` comment in `site.config.js`, and an email address that is not an address | no |
| `legal` | mustFix | An element with `data-blank` in a legal page: a detail only the client can supply | no |
| `description` | mustFix | (Task 1.15) No line of 70 to 160 characters was found for the page's description. The client writes one, or the owner shortens one | no |

The kit's check reads `public/index.html` only. It does not read the legal pages, and it does not notice when one is missing. That was checked on 2026-11-24, by running it on a stand-in site. So the last column holds only for faults on the home page, and the structure check is the one that reads every page.

### K.2 `check-site.mjs`

`src/site/generator/check-site.mjs`, copied into every download as it is. Task 1.11 makes the file from this block: the generator (G.2) reads it as text, and the tests of that task list it in a download and check its syntax. Task 1.12 gives it its tests, which run it as it is.

```js
#!/usr/bin/env node
// Lists everything that must be fixed before this website goes live.
// Run it from the project folder:  node check-site.mjs
// It reads the files and changes nothing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};
const filesUnder = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
  } catch {
    return [];
  }
};
const asText = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const rows = [];
// Every page: the home page, then each page in its own folder.
const pages = ['public/index.html', ...filesUnder('public').filter((file) => /[\\/]index\.html$/.test(file) && join('public', 'index.html') !== file)];
for (const page of pages) {
  for (const match of read(page).matchAll(/<([a-z0-9]+)([^>]*\sdata-sample(?:=""|="[^"]*")?)([^>]*)>([\s\S]*?)<\/\1>/g)) {
    // Whether the mark is a blank is read from the whole opening tag: group 2 ends at "data-sample" and what follows,
    // such as data-blank="email", is in group 3. Read from group 2 alone, every blank is listed as example wording.
    const blank = /\sdata-blank=/.test(match[2] + match[3]);
    rows.push([blank ? 'a detail in a legal page that is not set' : 'still example wording', page, asText(match[4]).slice(0, 70)]);
  }
}
// A marker is a line comment that holds the word SAMPLE, as the generator writes it: "// SAMPLE: not set." and what
// to type. A visitor may type the word as well, in a name, a tagline or the closing line of an email. A typed value is
// written as a string of JavaScript, so the word inside it stands inside quotes and never in a comment: it is no marker.
const commentOf = (line) => {
  let quote = '';
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quote) {
      if (char === '\\') at += 1;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '/' && line[at + 1] === '/') return line.slice(at + 2);
  }
  return '';
};
const isMarker = (line) => /SAMPLE/.test(commentOf(line));
// A file is read by its lines whether a line ends in LF or in CR LF, as a checkout by Git for Windows writes it. So a
// file with CR LF is read as one with LF.
const linesOf = (text) => text.split(/\r?\n/);
for (const [path, what] of [['site.config.js', 'a business detail that is not set'], ['src/emails.js', 'email wording that is still an example']]) {
  linesOf(read(path)).forEach((line, index) => {
    if (isMarker(line)) rows.push([what, `${path}:${index + 1}`, line.trim()]);
  });
}
// The address enquiries are sent to. It is read as text and never run. It must be one email address: the builder
// accepts one address only, so an address that is not one was typed by hand, and a typo here fails every enquiry.
// The line is read whatever quote the value is in, with a comma or not, and with a // comment after the value or not.
// A line whose value is not one string is listed as an address that is not an address: the file is never run.
// An address that is empty is listed as not set when the line above it is no SAMPLE marker. With the marker there,
// the marker lists it, once. A file with no line for the address at all is listed as not set the same way.
const ADDRESS = /^(?!.*[:\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u034F\u115F\u1160\u3164\uFFA0\u2800])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;
const configLines = linesOf(read('site.config.js'));
let addressFound = false;
configLines.forEach((line, index) => {
  if (!/^\s*email:\s*/.test(line)) return;
  addressFound = true;
  // The value stands between two quotes of a kind. After it come a comma or not, and a // comment or not.
  const value = /^\s*email:\s*(["'])(.*?)\1\s*,?\s*(?:\/\/.*)?$/.exec(line);
  if (value !== null && value[2] === '') {
    // Not set. Its SAMPLE marker is on the line above it when it is there: then the marker lists it, and not this.
    if (index === 0 || !isMarker(configLines[index - 1])) {
      rows.push(['a business detail that is not set', `site.config.js:${index + 1}`, line.trim()]);
    }
  } else if (value === null || !ADDRESS.test(value[2])) {
    rows.push(['an email address that is not an address', `site.config.js:${index + 1}`, line.trim()]);
  }
});
if (!addressFound) {
  rows.push(['a business detail that is not set', 'site.config.js', 'email: no line for the address enquiries are sent to']);
}
for (const file of filesUnder('public/images')) {
  if (file.includes('placeholder-')) rows.push(['a placeholder photo', file, 'Replace it with a real photo of the same size, keeping the file name']);
}

if (rows.length === 0) {
  console.log('OK. Nothing is left to fix before launch.');
} else {
  console.log(`Fix these ${rows.length} things before this website goes live:\n`);
  for (const [what, where, detail] of rows) console.log(`- ${what}\n    ${where}\n    ${detail}`);
}
process.exit(rows.length === 0 ? 0 : 1);
```

The regex `/<([a-z0-9]+)([^>]*\sdata-sample…)([^>]*)>([\s\S]*?)<\/\1>/g` on `<h2 id="a" class="b" data-sample>Text</h2>` matches: group 1 `h2`, group 2 ` id="a" class="b" data-sample`, group 3 ``, group 4 `Text` ✓. On an element containing a child with the same tag name (`<div data-sample><div>x</div>text</div>`) it stops at the first closing tag ✓. Whether a mark is a blank is read from the whole opening tag, group 2 and group 3 together: on `<span data-sample data-blank="email">[SAMPLE: …]</span>` group 2 is ` data-sample` and ` data-blank="email"` is in group 3. Read from group 2 alone, every blank is listed as example wording and "a detail in a legal page that is not set" is never printed, which is what Task 1.15's own assertion on that sentence finds (issue #25).

The address is read from the line of `email:` as text, whatever quote the value is in, with a comma or not, and with a `//` comment after the value or not. The file is never run. A line whose value is not one string is listed too, as an address that is not an address. An address that is empty is listed here as a business detail that is not set when the line above it is no `SAMPLE` marker; with the marker there, the marker lists it, once. A file with no line for `email` is listed the same way. The rule is the one `validateContent` holds `site.email` to (B.3), and it is written once more here because the script runs with Node and nothing else: when one changes, the other changes with it, and a test reads both and holds them equal.

A line of `site.config.js` or of `src/emails.js` is listed when `SAMPLE` stands in a `//` comment of it, as G.3 writes the marker (`// SAMPLE: not set. Type the email address enquiries should go to.`), and is not listed when the word stands inside a value, in quotes. Nothing holds a business back from a name such as `SAMPLE Studio`, from a tagline that offers a free sample or from a closing line that says so: each is written into its file as it was typed, and the check passes on it. The same reading of a marker decides whether the line above an empty address is one. Both files are read by their lines whether a line ends in LF or in CR LF, as a checkout by Git for Windows writes it: a file with CR LF is read as one with LF, with a comment after the address and without.

### K.3 The sweep harness, the gallery and the sheets

**How a test in Playwright loads the library.** Playwright runs a test file in Node, where `import.meta.glob` is `undefined` and `?raw` is not resolved. So a test cannot import the library as the browser has it: on 2026-11-26 `npx playwright test --project=sweep --list` on the plan's files answered `Total: 0 tests in 0 files` and `TypeError: (intermediate value).glob is not a function` in `src/site/fonts/index.ts`. Vitest can, because it runs on Vite. So a test in Playwright never imports `src/site/` as a value. It asks Vite, as `tests/helpers/page.ts` of Task 1.10 asks it for `scripts.ts`: a Vite server started with `createServer`, with no config file and in middleware mode, and `ssrLoadModule`. That is the one way. This task puts it in one helper, `library(path)`, for any module of the project. Every sweep, gallery and sheet test uses it. The helper of Task 1.10 stays as it is.

- A test file calls `library()` at its top, as `layouts.spec.ts`, `sheets.spec.ts` and `page.spec.ts` do, and names the types with `typeof import(...)`, which TypeScript erases.
- A helper of the tests that imports the library (`serve.ts`, `sweep.ts`) keeps its imports. The test loads the helper through `library()` too.
- `src/site/` does not change for a test. `import.meta.glob` and `?raw` stay where the browser needs them.

Why this way: Vite is what gives the browser its modules, so a test reads the same files through the same transformations, and nothing of the library is copied into a test. The server is started once in each worker, the first time the worker asks for a module, and with the same options as in Task 1.10's helper. So its server opens no hot-reload socket (`ws: false`), for the reason Task 1.10 gives: in middleware mode that socket takes one fixed port, 24678, in each worker, and Vite prints `WebSocket server error: Port 24678 is already in use` on a run that passes.

`tests/helpers/vite.ts`:

```ts
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';

let started: Promise<ViteDevServer> | undefined;

/** One Vite server for this process, started as `tests/helpers/page.ts` starts its own. */
const server = (): Promise<ViteDevServer> =>
  (started ??= createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  }));

/**
 * A module of the project as Vite loads it: the one way a test in Playwright gets the library. Vite resolves what
 * Node cannot: `import.meta.glob`, `?raw`, a JSON file and the JSX of a TSX file, each as the browser gets it.
 * `path` starts from the root of the project, as `/src/site/contract/catalog.ts`.
 */
export async function library<T>(path: string): Promise<T> {
  return (await (await server()).ssrLoadModule(path)) as T;
}
```

`tests/helpers/serve.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { LAYOUTS, THEMES, layoutDocument, sheetDocument, type ProjectFile } from '../sweep/sweep';

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2',
  webp: 'image/webp', jpg: 'image/jpeg', txt: 'text/plain; charset=utf-8', xml: 'application/xml',
};
const typeOf = (path: string): string => MIME[path.split('.').pop() ?? ''] ?? 'application/octet-stream';
const fromDisk = (path: string): Buffer | null => {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
};

/** Serves a generated project from memory at http://site.test. `transform` may change each HTML page, to plant a fault. */
export async function serveProject(page: Page, files: ProjectFile[], transform: (html: string) => string = (html) => html): Promise<void> {
  const table = new Map(files.map((file) => [file.path.replace(/^public\//, ''), file.data]));
  await page.route('http://site.test/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\//, '') || 'index.html';
    const data = table.get(path) ?? fromDisk(join('public', path));
    if (data === undefined || data === null) return route.fulfill({ status: 404, body: 'Not found' });
    const body = typeof data === 'string' ? (path.endsWith('.html') ? transform(data) : data) : Buffer.from(data);
    return route.fulfill({ status: 200, contentType: typeOf(path), body });
  });
}

/** Serves one layout at http://site.test/<layout>/<theme>/<size>.html, and a sheet at /__sheet/<theme>/<type>. */
export async function serveGallery(page: Page, transform: (html: string) => string = (html) => html): Promise<void> {
  await page.route('http://site.test/**', (route) => {
    const parts = new URL(route.request().url()).pathname.split('/').filter(Boolean);
    if (parts[0] === '__sheet' && parts[1] && parts[2]) {
      return route.fulfill({ contentType: MIME.html!, body: transform(sheetDocument(parts[1], parts[2])) });
    }
    const disk = fromDisk(join('public', ...parts));
    if (disk) return route.fulfill({ status: 200, contentType: typeOf(parts.at(-1) ?? ''), body: disk });
    if (parts.length === 3 && parts[0] && parts[1] && parts[2] && LAYOUTS.has(parts[0]) && THEMES.some((one) => one.id === parts[1])) {
      const size = parts[2].replace(/\.html$/, '');
      return route.fulfill({ contentType: MIME.html!, body: transform(layoutDocument(parts[0], parts[1], size as never)) });
    }
    return route.fulfill({ status: 404, body: 'Not found' });
  });
}
```

`tests/sweep/sweep.ts`:

```ts
import { iconSymbols } from '../../src/site/icons';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { buildPreviewStyles, rolesAsStyle } from '../../src/site/generator/styles';
import { renderBody } from '../../src/site/generator/render';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { SECTION_NAMES } from '../../src/site/contract/section';
import { getTheme, THEMES } from '../../src/site/themes';

export { type ProjectFile } from '../../src/site/generator/project';

export const WIDTHS = [320, 340, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
export { LAYOUTS, THEMES, SECTION_NAMES, type FixtureSize };

/** A stand-in photo the browser can draw, so a sweep needs no photo file. */
const STAND_IN = (width: number): string =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

export function layoutDocument(layout: string, themeId: string, size: FixtureSize): string {
  const mod = LAYOUTS.get(layout)!;
  const theme = getTheme(themeId)!;
  const design = {
    v: 1 as const,
    theme: themeId,
    colours: { preset: theme.colours.preset } as const,
    sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }],
  };
  const body = renderBody({
    design,
    content: buildFixtureContent(design, size),
    mode: 'preview',
    ctx: { mode: 'preview', href: (target: string) => target, photoSrc: (_id, shape, width) => STAND_IN(width), placeholderSrc: (shape, width) => STAND_IN(width) },
  });
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  const roles = rolesAsStyle(resolveColourSet(design.colours, theme.base).roles);
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId}" style="${roles}">`,
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${layout} on ${themeId}</title><style>${buildPreviewStyles().join('\n')}</style></head>`,
    `<body><svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${iconSymbols(icons)}</svg>`,
    body,
    '</body></html>',
  ].join('\n');
}

/** One page that stacks every layout of a section type, with its name above it. */
export function sheetDocument(themeId: string, type: string): string {
  const layouts = [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`));
  const blocks = layouts.map((key) => {
    const page = layoutDocument(key, themeId, 'default').replace(/"/g, '&quot;');
    return `<section style="padding:24px 0"><h2 style="font:600 18px system-ui;padding:0 16px 8px">${key}: ${LAYOUTS.get(key)!.meta.name}</h2><iframe title="${key}" srcdoc="${page}" style="width:100%;height:1400px;border:1px solid #ccc"></iframe></section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${themeId} ${type}</title></head><body style="margin:0;background:#fff">${blocks.join('\n')}</body></html>`;
}

/** How far the page scrolls sideways, and what sticks out. Runs in the page. */
export function measure(): { overflow: number; offenders: string[] } {
  const width = document.documentElement.clientWidth;
  const clipped = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };
  const offenders: string[] = [];
  for (const el of document.querySelectorAll('body *')) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.right > width + 0.5 && !clipped(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
  }
  return { overflow: document.documentElement.scrollWidth - width, offenders: [...new Set(offenders)].slice(0, 5) };
}
```

`ProjectFile` is re-exported from `sweep.ts` so the helpers import one file for everything a sweep needs.

`tests/tools/gallery.spec.ts` writes every layout page and every sheet page to `gallery-out/`, and an `index.html` that links to them. Both it and `tests/tools/sheets.spec.ts` get the library through `library()`, the way the start of K.3 gives, as every test in Playwright does. `tests/tools/sheets.spec.ts` screenshots the sheets. A section type that has no layout yet has no sheet, so its test is skipped with a reason instead of waiting for an `iframe` that is not there:

```ts
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Design = typeof import('../../src/site/spec/design');
type Serve = typeof import('../helpers/serve');

const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');

for (const theme of THEMES) {
  for (const type of SECTION_TYPES) {
    test(`sheet: ${theme.id} ${type}`, async ({ page }) => {
      test.skip(process.env.THEME !== undefined && process.env.THEME !== theme.id);
      test.skip(process.env.LAYOUT !== undefined && !process.env.LAYOUT.startsWith(`${type}-`));
      test.skip(![...LAYOUTS.keys()].some((key) => key.startsWith(`${type}-`)), `no layout of the type ${type} is built yet`);
      await serveGallery(page);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/__sheet/${theme.id}/${type}`);
        await expect(page.locator('iframe').first()).toBeVisible();
        mkdirSync(`artifacts/sheets/${theme.id}`, { recursive: true });
        await page.screenshot({ path: `artifacts/sheets/${theme.id}/${type}-${width}.png`, fullPage: true });
      }
    });
  }
}
```

The project `tools` in `playwright.config.ts` is `{ name: 'tools', testMatch: /tests\/tools\/.*\.spec\.ts/, workers: 4 }`. It is not part of `npm run check`. The `webServer` of the same file stays as Task 1.1 gives it: the dev server runs on a port of the tree's own, and a run never uses a server that another tree started.

The accessibility scan of Task 1.13 reports `bypass` as a violation on no layout page, so the scan keeps its tags and a layout page gets no shell of a page around it. A run on 2026-11-26 with `@axe-core/playwright` 4.14.1, on the six layouts at 390px and at 1280px, found the rule `passes` on `hero-1`, `contact-1` and `footer-1`, `inapplicable` on `faq-1` and `faq-2`, and `incomplete` on `header-1`, whose page holds a header and no `main`. The scan reads the incomplete results of axe too, and fails on any of them as on a violation, each with its rule and its elements: text at 1:1 with its background is one, and it is invisible. One incomplete result is measured before it is read (Task 1.14, issue #169): axe stops at a text with a gradient behind it, as the grid of D.4 is behind the text of the page band, and reports `color-contrast` as incomplete. Only that result is measured: a node whose incomplete result is not about a gradient on the node or on an ancestor is reported as not measured. For each node of the gradient's result the audit reads, in the page, the colour of the text against every colour that can be behind it: each solid background colour of the node and of its ancestors up to the band, each gradient behind it by its colour stops and nine points sampled between two stops, and the same of a `::before` or `::after` of the node or of an ancestor that is positioned. It reads the text too, at its own rects: an element that is neither the node nor an ancestor of it, and that has a background or is an image, stands behind the text. The lowest ratio is the reading, held to what the rule of axe asks of that text: 4.5:1, or 3:1 for large text, which is 14pt bold or 18pt. Under it the node is reported as a violation is, with its ratio and its two colours; at or above it the node passes, and the audit says that it measured the node and what it read. A gradient that is not in srgb, a background image that is no gradient, a colour that is not read, and an element that stands behind the text are reported as not measured, and that fails the audit as an incomplete result does. An incomplete result of any other rule fails as it did. On 2026-11-27, with the two blocks above corrected, a run on the six layouts under Sunlit at 390px and at 1280px found no violation and no incomplete result. On 2026-11-27, under Bold (Task 1.14) and with that measurement in place, the same run passed its 12 audits: axe found no violation and reported `color-contrast` as incomplete on 6 of the 12 pages, those of `header-1`, `hero-1` and `faq-1` at each width, and the audit measured their 30 nodes over the grid, the lowest at 6.21:1.

## Appendix L: The briefs for the 150 layouts

One row per layout. The number is the layout's number for good. The name is its `name` in its meta. "Few" is a layout that shows at most 6 items and puts the rest behind "Show more". "Many" shows every item. Where there is no list, there is no density.

Six are built in Stage 1, and their rows say so. The other 144 are built in Task 2.2.

Every row is one arrangement. A layout never shares its skeleton with another layout of its type.

### `header`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Sticky bar with a pill menu | page | A sticky bar with the logo or name, the links and a pill button. On phones the links drop down from a menu button. Built in Stage 1 |
| 2 | Split bar | page | The name on the left, the links in the middle, the button on the right, with a hairline under it |
| 3 | Info strip and slim bar | surface | A slim strip with the phone and the hours above a narrow bar |
| 4 | Transparent over the hero | page | Transparent until the page scrolls, then solid. It suits a hero with a photo or the dark band |
| 5 | Centre logo | page | The logo in the middle, with the links split to the left and the right |
| 6 | Side drawer | page | The name and a "Menu" button. The links slide in from the side |
| 7 | Bottom tabs | page | A row with the name, and a fixed tab bar at the bottom of a phone with four icons and labels |
| 8 | Two-tier bar | surface | A first row with the name, the phone and the social links. A second row with the links and the button |
| 9 | Big wordmark | page | A large wordmark on the left and the links with wide spacing. No button |
| 10 | Announcement bar and minimal bar | page | An announcement line in the highlight colour above a minimal bar with the name and a menu button |

### `hero`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Text beside a photo | page | Two columns. The small label, the headline, the sentence, two buttons and three figures on the left. The photo on the right. Built in Stage 1 |
| 2 | Full-bleed image | dark | A photo across the whole width with a scrim, and the headline in the middle |
| 3 | Giant headline | page | A very large headline over a row of figures. No photo |
| 4 | Split colour block | page | One half in the tint colour holding the text. The other half a photo from edge to edge |
| 5 | Centred stack | page | The small label, the headline, the sentence and two buttons in the middle, then a wide photo |
| 6 | Card on photo | dark | A photo background with a solid card holding the headline and the buttons to one side |
| 7 | Slideshow | dark | Two or three photos that cross-fade, with the text still |
| 8 | Phone-first stack | page | The photo on top, then the headline, buttons the full width of the screen, and the figures |
| 9 | Editorial | page | A narrow column of text, a small portrait, and a line in the owner's name. A lot of space |
| 10 | Offer-led | page | A block in the highlight colour with the offer at the top, the headline under it, and two buttons |

### `trust`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Figure row | page | Three or four large figures with their labels in a row |
| 2 | Logo strip | surface | Partner or press logos in one row |
| 3 | Badge row | page | Round icon badges with a short line under each |
| 4 | Tinted band | tint | Figures and badges together |
| 5 | Dark strip | dark | Figures on the dark band, with large numbers in the accent colour |
| 6 | Divider line | page | A hairline above and below, small figures, compact |
| 7 | Two columns | page | Logos on the left and figures on the right |
| 8 | Stacked list | surface | Each figure as a row: the number, the label, and one line |
| 9 | Card grid | page | Each figure in a small card of its own |
| 10 | Quote strip | tint | One short line from a newspaper or a partner, beside its logo |

### `offers`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Photo cards | page | few | Three or four cards with a photo, the name, a line and the price |
| 2 | Numbered rows | surface | many | Full-width rows with a number, the name, a line and the price |
| 3 | Menu list | page | many | Two columns of rows with dotted leaders, grouped under their category headings |
| 4 | Icon tiles | tint | few | A grid of tiles with an icon, the name and a line |
| 5 | Grouped lists | page | many | Each category is a list that opens and closes |
| 6 | Featured and list | page | few | One item in a large card, and the rest as a compact list beside it |
| 7 | Image-led grid | surface | few | A grid of square photos with the name and the price |
| 8 | Alternating rows | page | few | Photo and text, alternating left and right, for up to five items |
| 9 | Price table | surface | many | A table of name, description and price. It scrolls inside itself on a phone |
| 10 | Carousel | page | few | Cards in a row that moves with arrows |

### `about`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Portrait over tint block | page | A portrait with an offset block in the tint colour, the heading, the story and the figures |
| 2 | Story columns | surface | The story in two columns, with a quotation pulled out |
| 3 | Compact band | page | A small portrait, a short story and the badges in one row |
| 4 | Split with values | page | The story on one side and the values with icons on the other |
| 5 | Timeline | page | The story as three to five dated moments on a vertical line |
| 6 | Big photo band | surface | A photo the full width, with a text card over one corner |
| 7 | Team grid | page | The heading, then a grid of people with a photo, a name and a role |
| 8 | A note from the owner | page | A narrow column of text, a small portrait, and the owner's name |
| 9 | Dark band | dark | The story on the dark band, with a portrait in a frame |
| 10 | Figures and story | page | Figures in a row above a story in two columns. No photo |

### `process`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Three numbered cards | page | A card per step, each with a large number |
| 2 | Vertical timeline | surface | The steps down a line, with a marker at each |
| 3 | Horizontal step bar | page | Numbered circles joined by a line, with the text under each |
| 4 | Alternating rows | tint | Each step a row, alternating between left and right |
| 5 | Steps on a dark band | dark | The heading and the numbered steps on the dark band |
| 6 | Chevron path | page | The steps as chevron shapes made of borders |
| 7 | Simple list | page | A numbered list with bold titles |
| 8 | Icon tiles | surface | Each step an icon tile with a title and a line |
| 9 | Sticky heading | page | The heading stays in view on the left while the steps scroll on the right |
| 10 | Photo steps | surface | Each step with a small photo above it, in a grid |

### `features`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Icon grid | page | many | Columns of an icon, a title and a line |
| 2 | Checklist card | tint | many | The heading on the left, and a white card of ticked lists on the right |
| 3 | Text and list | page | many | A paragraph on one side and a ticked list on the other |
| 4 | Tinted tiles | surface | many | Tiles with an icon and a title |
| 5 | Icon rows | page | many | An icon on the left and the text on the right, with hairlines between |
| 6 | Two groups | page | many | Two groups, each with a small heading and a bullet list |
| 7 | Chips | tint | many | The items as chips in rows that wrap |
| 8 | Numbered grid | surface | many | The items numbered in a grid, with large numbers |
| 9 | Cards on a dark band | dark | many | A card per item on the dark band |
| 10 | Expand and close | page | many | Each item opens to show its line |

### `gallery`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Grid | page | many | Three or four columns of square or landscape photos |
| 2 | Mixed heights | surface | many | Photos of two heights in columns |
| 3 | Carousel | page | few | Photos in a row that moves with arrows |
| 4 | Before and after | surface | few | Pairs of photos side by side, each pair labelled |
| 5 | Full-width strip | dark | few | A row of wide photos from edge to edge |
| 6 | One large, two small | page | few | One large photo and two smaller ones |
| 7 | Slideshow | dark | few | One wide photo at a time, cross-fading |
| 8 | Tilted cards | tint | few | Photos in slightly tilted cards with captions |
| 9 | By group | page | many | Photos grouped under small headings |
| 10 | Thumbnails | surface | many | Small thumbnails in a dense grid |

### `pricing`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Three plan cards | page | many | A card per plan, with the middle one highlighted |
| 2 | Comparison table | surface | many | A row per feature and a column per plan. It scrolls inside itself on a phone |
| 3 | Two cards | page | many | Two plans side by side |
| 4 | Price list rows | surface | many | A row per item with its name, its description and its price |
| 5 | Offer band | page | many | A block in the highlight colour with a large numeral, one line and a button |
| 6 | Monthly and one-time | page | many | Two buttons switch the prices between two periods |
| 7 | Simple rows | page | many | Each plan as a row with a price and a button |
| 8 | Cards on a dark band | dark | many | A card per plan on the dark band |
| 9 | Range cards | page | many | Each card shows a range or a "from" price |
| 10 | One plan in the spotlight | page | many | One plan as a large card, with a list of what it includes |

### `reviews`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Card grid | page | many | Columns of quote cards with a name and a few words about the customer |
| 2 | Carousel | surface | few | Reviews in a row that moves with arrows |
| 3 | One large quote | page | few | One big quotation, with arrows to move between reviews |
| 4 | Mixed heights | tint | many | Reviews of two heights in columns |
| 5 | Source on top | page | many | The rating and a link to the platform, then a list of short reviews |
| 6 | Split | surface | many | The heading and the source on the left, and reviews stacked on the right |
| 7 | Dark band | dark | many | Reviews on the dark band, with large quotation marks |
| 8 | Short rows | page | many | Short reviews as rows with hairlines between |
| 9 | Two columns | surface | many | Reviews in two columns |
| 10 | First one large | page | many | One featured review, then smaller ones |

A reviews section shows nothing until the client adds at least two reviews. It never shows an example one.

### `location`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Address card | page | The address, a button that opens the maps app, and the hours. No embedded map |
| 2 | Hours table | surface | A row per set of days with its hours |
| 3 | Area pills | tint | A line naming the region, and the towns as pills |
| 4 | Address and hours | page | The address in one column and the hours in another |
| 5 | Details on a dark band | dark | The address, the phone and the hours |
| 6 | One line | surface | The address, the phone and the hours on one line |
| 7 | Directions callout | page | A large "Find us", the address, and two buttons |
| 8 | Three cards | page | A card to visit, a card to call, and a card with the hours |
| 9 | Several locations | surface | A list of locations, each with its name, address and hours |
| 10 | Photo backdrop | dark | A photo of the shop with an address card over it |

No layout embeds a map. An embedded map is a third-party script, which the owner switches on or a layout goes without.

### `faq`

| # | Name | Band | Density | What it is |
|---|---|---|---|---|
| 1 | Single column list | page | many | Questions in one column, each opening on its own. Built in Stage 1 |
| 2 | Two columns, heading in view | surface | many | The heading and its sentence on the left, in view from 900px. The list on the right. Built in Stage 1 |
| 3 | Grid of open cards | page | many | Every question and answer on a card, all open |
| 4 | By group | surface | many | Questions grouped under small headings, each one expanding |
| 5 | Index and answers | page | many | An "On this page" list of links, then every answer |
| 6 | Divided list | page | many | All open, with a hairline between questions |
| 7 | On a dark band | dark | many | Questions in one column on the dark band, each expanding |
| 8 | In a tinted card | tint | many | Questions in a card on the tint band, each expanding |
| 9 | Numbered | surface | many | Questions numbered |
| 10 | Short and long | page | many | The common questions as a short list on the left, and full answers on the right |

### `cta`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Highlight band | page | A block in the highlight colour with the headline, one line and a button |
| 2 | Dark band | dark | The headline, one line and a button on the dark band |
| 3 | Text and button | surface | The text on the left and the button on the right |
| 4 | Photo with scrim | dark | A photo background with a scrim, and the headline and button over it |
| 5 | Card | page | A raised card in the middle of the page |
| 6 | Big button | page | A very large headline and one large button |
| 7 | Two buttons | page | The headline with two buttons under it |
| 8 | Bordered box | surface | A box with a border and generous padding |
| 9 | With an icon | tint | An icon tile above the headline |
| 10 | Rounded band | page | A band with large rounded corners, inset from the edges |

### `contact`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Dark band with a form card | dark | The heading, the steps and the contact details on the dark band, and the form in a white card. Built in Stage 1 |
| 2 | Form left, details right | page | The form on the left and the details on the right |
| 3 | Short form in the middle | page | The heading and a short form, both in the middle |
| 4 | Form on a surface | surface | The form, with the contact details under it |
| 5 | Booking card | page | A card that asks for a date, a time and the number of people first |
| 6 | Cards above the form | surface | A card to call, a card to write and a card to visit, then the form |
| 7 | Photo backdrop | dark | A photo with the form card over it |
| 8 | One line | page | Name, email and message in one row on a wide screen |
| 9 | Narrow form | surface | A narrow form on one side, with a long heading beside it |
| 10 | Numbered parts | page | The contact details, the request and the message, each with a numbered heading |

### `footer`

| # | Name | Band | What it is |
|---|---|---|---|
| 1 | Three columns | dark | The name and tagline, the links, and the contact details, with the copyright line. Built in Stage 1 |
| 2 | One row | surface | The mark, the links and the copyright line on one row |
| 3 | Large wordmark | dark | A very large wordmark above the links |
| 4 | Centred stack | surface | The mark in the middle, the links under it, then the copyright line |
| 5 | Contact block | dark | Large contact details on the left and the links on the right |
| 6 | Four columns | surface | Four columns of links and details |
| 7 | With a button | dark | One line of text, a button, and the copyright line |
| 8 | Light footer | page | On the page background, with a hairline above |
| 9 | Photo strip | dark | A thin photo band above a simple footer |
| 10 | Call to action above | surface | A line with a call to action, then a simple footer |

A footer that asks for the `dark` band gets the deeper colour.


---

## Appendix M: Consent

Three files decide what may load before a visitor says yes. They are not a protected area in `vision.md`: the factory merges a change to them on its own review, CI and tests.

### M.1 The tools

`src/site/consent/tools.ts`:

```ts
export interface ConsentTool {
  id: string;
  /** The name shown in the banner and in the Cookie policy. */
  name: string;
  /** What the tool keeps on the visitor's device, in one sentence, for the Cookie policy. */
  stores: string;
  /** The server the tool's script comes from. The security policy allows it. */
  scriptOrigin: string;
  /** The server the tool sends what it learned to. The security policy allows it. */
  connectOrigin?: string;
  /** The script, once the visitor has said yes. "{{id}}" becomes the owner's account or site ID. */
  script: { src: string; attrs?: Record<string, string> };
}

/**
 * Every tool a site can switch on. Each one needs the visitor's yes, including these two,
 * which set no cookie: each one still learns something about what a visitor does.
 * A tool is one script from another server. A page's security policy allows exactly one inline script,
 * so a tool that needs more code than that cannot be added without changing that policy.
 */
export const CONSENT_TOOLS: Record<string, ConsentTool> = {
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare Web Analytics',
    stores: 'No cookie. It counts visits, and it sends each page view to Cloudflare.',
    scriptOrigin: 'https://static.cloudflareinsights.com',
    connectOrigin: 'https://cloudflareinsights.com',
    script: { src: 'https://static.cloudflareinsights.com/beacon.min.js', attrs: { defer: '', 'data-cf-beacon': '{"token": "{{id}}"}' } },
  },
  plausible: {
    id: 'plausible',
    name: 'Plausible',
    stores: 'No cookie. It counts visits, and it sends each page view to Plausible.',
    scriptOrigin: 'https://plausible.io',
    connectOrigin: 'https://plausible.io',
    script: { src: 'https://plausible.io/js/script.js', attrs: { defer: '', 'data-domain': '{{id}}' } },
  },
};
```

The two addresses in each tool come from the service's own instructions of November 2026. Before the first real use, the owner checks in the browser's network panel that the tool is not blocked (5.4).

### M.2 The banner

`src/site/consent/banner.ts`:

```ts
import { CONSENT_TOOLS, type ConsentTool } from './tools';

/** A tool that is switched on, with the owner's account or site ID. */
export interface ActiveTool extends ConsentTool {
  account: string;
}

export interface BannerOptions {
  /** The address of the Cookie policy page, relative to this page. Left out on that page itself. */
  policyUrl?: string;
  /** True on the Cookie policy page, where the banner stays open so the choice can be changed. */
  open?: boolean;
}

/** What the banner says. It is interface text. */
export const BANNER_TEXT = {
  title: 'Cookies on this website',
  sentence: (names: string[]): string => `This website would like to use ${list(names)} to count visits. Nothing is loaded until you say yes.`,
  accept: 'Accept',
  reject: 'Reject',
  policy: 'Cookie policy',
  accepted: 'You have accepted cookies.',
  rejected: 'You have rejected cookies. Nothing that counts visits is loaded.',
};

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function list(names: string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The cookie banner. It is hidden until the consent script opens it, unless `open` is set.
 * It has no heading, so it never disturbs the page's order of headings.
 * "Accept" and "Reject" differ in name only. The unit test of Task 1.16 fails if anything else differs.
 */
export function consentBanner(tools: ActiveTool[], { policyUrl, open = false }: BannerOptions = {}): string {
  const link = policyUrl ? ` <a href="${esc(policyUrl)}">${BANNER_TEXT.policy}</a>` : '';
  return [
    // When it is closed, "hidden" is the last attribute, so the unit test of Task 1.16 reads the closed banner by it.
    `<div class="ui-consent" data-consent${open ? ' data-consent-always' : ''} role="region" aria-label="${BANNER_TEXT.title}" data-accepted="${BANNER_TEXT.accepted}" data-rejected="${BANNER_TEXT.rejected}"${open ? '' : ' tabindex="-1" hidden'}>`,
    `  <p class="ui-consent-text">${BANNER_TEXT.sentence(tools.map((tool) => tool.name))}${link}</p>`,
    '  <p class="ui-consent-state" data-consent-state hidden></p>',
    '  <div class="ui-consent-actions">',
    `    <button type="button" class="ui-consent-accept" data-consent-accept>${BANNER_TEXT.accept}</button>`,
    `    <button type="button" class="ui-consent-reject" data-consent-reject>${BANNER_TEXT.reject}</button>`,
    '  </div>',
    '</div>',
  ].join('\n');
}

/** Each tool as a script the browser will not run. The consent script turns it into a real one after "Accept". */
export function heldScripts(tools: ActiveTool[]): string {
  return tools
    .map((tool) => {
      const known = CONSENT_TOOLS[tool.id];
      if (!known) throw new Error(`"${tool.id}" is not a tool this site can switch on.`);
      const attrs = Object.entries(known.script.attrs ?? {}).map(([name, value]) => ` ${name}="${esc(value.replace('{{id}}', tool.account))}"`).join('');
      return `<script type="text/plain" data-consent-tool="${tool.id}" src="${known.script.src}"${attrs}></script>`;
    })
    .join('\n');
}
```

### M.3 The script

`src/site/behaviours/consent.js`. It goes into `script.ts` like the other five (Appendix F.2).

```js
// Consent: nothing a tool needs runs before the visitor says yes.
// Each tool sits in the page as a script the browser will not run (type="text/plain").
// After "Accept" it becomes a real script. The choice lives in one cookie, and only a click sets it.
(function () {
  var banner = document.querySelector('[data-consent]');
  if (!banner) return;
  var read = function () {
    var match = document.cookie.match(/(?:^|;\s*)consent=(accept|reject)/);
    return match ? match[1] : '';
  };
  // Whether a tool runs in this page. A script that has run cannot be taken back, so the page loads again once one has.
  var running = false;
  var load = function () {
    Array.prototype.forEach.call(document.querySelectorAll('script[type="text/plain"][data-consent-tool]'), function (held) {
      var script = document.createElement('script');
      Array.prototype.forEach.call(held.attributes, function (attr) { script.setAttribute(attr.name, attr.value); });
      script.removeAttribute('type');
      script.removeAttribute('data-consent-tool');
      held.replaceWith(script);
    });
    running = true;
  };
  var choice = read();
  if (choice === 'accept') load();
  // The Cookie policy page keeps the banner open, and says which choice is stored.
  var always = banner.hasAttribute('data-consent-always');
  var state = banner.querySelector('[data-consent-state]');
  var say = function (stored) {
    if (!state || !stored) return;
    state.hidden = false;
    state.textContent = banner.getAttribute(stored === 'accept' ? 'data-accepted' : 'data-rejected');
  };
  say(choice);
  if (!always && !choice) banner.hidden = false;
  banner.addEventListener('click', function (event) {
    var button = event.target.closest('[data-consent-accept], [data-consent-reject]');
    if (!button) return;
    var accepted = button.hasAttribute('data-consent-accept');
    var stored = accepted ? 'accept' : 'reject';
    document.cookie = 'consent=' + stored + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    // The page loads again only when a tool runs in the page (#137): "accept" was stored when the page opened, or
    // "Accept" was clicked in this page. A script that has run cannot be taken back: a fresh page can only match the new
    // choice. On the Cookie policy page the banner stays open, so a later "Reject" has to take the tool back.
    if (running) { location.reload(); return; }
    // No tool runs in the page, so it stays. Each is still held: "Accept" turns each into a real script where it stands.
    if (accepted) load();
    // The banner closes, unless the page keeps it open. There it says which choice is stored.
    if (always) say(stored);
    else banner.hidden = true;
  });
})();
```

What holds, and why:

- **Without JavaScript nothing is tracked.** The held script never runs, and the banner stays hidden. There is nothing to consent to.
- **The cookie is set only by a click.** Its name is `consent`, its value `accept` or `reject`, and it lasts a year.
- **The page loads again only when a tool runs in the page.** That is so when "accept" was stored when the page opened, or when "Accept" was clicked in the page. A script that has run cannot be taken back: a fresh page can only match the new choice. On a first choice no tool runs, so the page stays (#137): "Accept" turns each held script into a real one where it stands, "Reject" loads nothing, and the banner closes, or says which choice is stored on the Cookie policy page. What the visitor typed is still there. On that page the banner stays open, so a later "Reject" finds the tool running and loads the page again.
- **There is no way to close the banner without choosing.** Closing it must not count as a yes.
- **The banner is in the page right after the skip link**, so a keyboard user meets it before the rest of the page. It is drawn at the bottom of the window.

### M.4 The styles

These rules stand in `src/site/parts/parts.css` and in the block of D.3 that gives it, alike: before the rules of the action bar, where the styles of N.3 stand. Task 1.16 writes them in both with its file. Tokens only, as everywhere.

```css
/* The cookie banner. It sits over the bottom of the window until the visitor chooses. */
.ui-consent {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 60;
  display: grid;
  gap: var(--space-content);
  padding: var(--pad-item) var(--gutter);
  background: var(--surface);
  color: var(--body);
  border-block-start: var(--border-w) var(--border-style) var(--line-strong);
  box-shadow: var(--shadow-lg);
}
.ui-consent[hidden] { display: none; }
.ui-consent-text { margin: 0; max-inline-size: 68ch; }
/* The link to the Cookie policy is told apart from the sentence by an underline, never by its colour alone: the base
   takes the underline off every link, and the link's colour is held to 4.5:1 against the banner's fill, not against
   the sentence around it. Without the underline the plan's axe scan of the banner reports `link-in-text-block`. */
.ui-consent-text a { color: var(--action-text); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.25em; }
.ui-consent-state { margin: 0; font-weight: 600; color: var(--ink); }
.ui-consent-actions { display: flex; flex-wrap: wrap; gap: var(--space-gap); }
/* The two choices have the same size. Only the fill differs. Each starts from 8rem, so that the two share one line
   from the narrowest width the sweep names, 320px, where the banner over the window is 280px wide inside its padding
   in Sunlit and 288px in Bold. On the Cookie policy page the banner is narrower, and its choices start from less:
   the rule with data-consent-always below says by how much. */
.ui-consent button {
  flex: 1 1 8rem;
  min-block-size: 44px;
  padding: var(--pad-btn-y) var(--pad-btn-x);
  font: inherit;
  font-weight: var(--btn-weight);
  border-radius: var(--btn-radius);
  border: var(--btn-border-w) var(--border-style) transparent;
  cursor: pointer;
}
.ui-consent-accept { background: var(--action); color: var(--on-action); }
.ui-consent-accept:hover { background: var(--action-hover); }
.ui-consent-reject { background: transparent; color: var(--ink); border-color: var(--input-border); }
.ui-consent-reject:hover { background: var(--ink-08); }
/* On the Cookie policy page the banner is part of the text, not over the window. */
.ui-consent[data-consent-always] {
  position: static;
  margin-block: var(--space-content);
  border: var(--border-w) var(--border-style) var(--line);
  box-shadow: var(--shadow-sm);
}
/* There the banner sits in a column of text, and is narrower than the one over the window: at 320px its two choices
   have 238px between them in Sunlit and 252px in Bold, where two bases of 8rem and the gap need 267px and 272px. So
   each choice on that page starts from 6rem, and the two still share one line. */
.ui-consent[data-consent-always] button { flex-basis: 6rem; }
/* From 60rem the sentence and the two choices sit side by side. The choices' column is at least two bases and the
   gap (8rem each, above). With `auto` alone it is only as wide as the two labels, under 230px, which is less: the
   row wrapped and "Reject" dropped under "Accept". The vision forbids that, and the plan's own test "the same size
   and sit on the same line" catches it at 1280px. The two columns are given to every banner and taken back from the
   one on the Cookie policy page, because the colour checks cannot read a selector with `:not()` (#176). */
@media (min-width: 60rem) {
  .ui-consent { grid-template-columns: 1fr minmax(calc(16rem + var(--space-gap)), auto); align-items: center; }
  .ui-consent[data-consent-always] { grid-template-columns: none; align-items: normal; }
}
```

The pair `--ink` on `--surface` is 4.5:1 or better by the colour rules, and `--input-border` on `--surface` is 3:1 or better, because that is the rule for a field's border. The link to the Cookie policy is underlined because a link is never told apart by colour alone: the base takes the underline off every link, and the link's colour is held to 4.5:1 against the banner's fill, not against the sentence around it, where it is under 3:1, so without the underline the plan's axe scan of the banner (Task 1.16) reports `link-in-text-block`.

### M.5 Where it is switched on

- **A client site:** by the owner's choice at download (Task 4.11). `GenerateInput.tools` carries it to the generator (Appendix G.2). The preview never shows the banner and never loads a tool.
- **The owner's own site:** by `tools` in `content/site.ts` (Appendix O.2). The pages build then writes `public/consent.js`, made with `buildClientScript(['consent'])`, and puts the banner on every public page.
- **The security policy** of each site allows the `scriptOrigin` of each tool that is on in `script-src`, and its `connectOrigin` in `connect-src`. No other server is added.
- **The Cookie policy** of each site lists the `consent` cookie and each tool that is on, with what it stores. It is written from the same list (Appendix N.2 for a client site, Task 3.11 for the owner's site).

### M.6 What is not done, and why

- **No banner when nothing needs consent.** A site with no tool sets no cookie for a visitor and loads nothing from another server. A banner there would only teach people to click "Accept".
- **No per-tool switches in the banner.** There are two tools, and both count visits. "Accept" and "Reject" cover every case. A third kind of tool would bring a third choice.
- **No Google Analytics.** It needs a second piece of inline code. The owner can ask for it later: that means a nonce in the security policy, which is not a protected area.
---

## Appendix N: The legal pages

Two sites carry legal pages, and both are built the same way: from what the site really does, with a marked blank where only a person can know the answer.

| | A client site | The owner's site |
|---|---|---|
| Pages | Privacy policy, Terms of use, Cookie policy, Accessibility statement | The same four, and the Service agreement |
| Where the text comes from | The generator, from templates and the site itself (N.1 to N.3) | Markdown in `content/legal/`, from `content/site.ts` (N.4, Task 3.11) |
| Who fills the blanks | The client, with the owner | The owner, with a lawyer |
| Who says it is finished | The lawyer the owner chooses | The owner's lawyer |

The wording is a draft everywhere. Whether a page is legally enough is a lawyer's decision. No agent says otherwise.

### N.1 The four pages of a client site

`src/site/generator/legal/index.ts`:

```ts
import { legalPages, legalTitle } from './pages';

export interface LegalPage {
  /** The folder and the address: "privacy" is at /privacy/. */
  slug: string;
  title: string;
  /** What the footer link says. */
  navLabel: string;
  /** The page's description for a search engine: 70 to 160 characters. */
  description: string;
}

/** The four legal pages a client site ships with. The footer and the sitemap use this order. */
export const LEGAL_PAGES: readonly LegalPage[] = [
  { slug: 'privacy', title: 'Privacy policy', navLabel: 'Privacy', description: 'What this website asks you for, why it asks, where it goes, and how to have it deleted.' },
  { slug: 'terms', title: 'Terms of use', navLabel: 'Terms', description: 'The rules for using this website, and what its owner is and is not responsible for.' },
  { slug: 'cookies', title: 'Cookie policy', navLabel: 'Cookies', description: 'Every cookie this website sets, what each one is for, and how to say no to the ones that are not needed.' },
  { slug: 'accessibility', title: 'Accessibility statement', navLabel: 'Accessibility', description: 'What this website does to be easy for everyone to use, and how to ask for help if it is not.' },
];

export { legalPages, legalTitle };
```

`src/site/generator/legal/fields.ts`:

```ts
/** How the privacy page names each field of the form. The names are those of Appendix E.6. */
const HOW_ASKED: Record<string, string> = {
  name: 'your name',
  email: 'your email address',
  phone: 'your phone number',
  service: 'what you would like',
  date: 'the date you would like',
  time: 'the time you would like',
  party: 'how many people',
  message: 'your message',
};

export interface FormField {
  name: string;
  /** For a sentence: "your name". */
  asked: string;
}

/**
 * What the page's form really asks for, read from the page itself, in the order the form asks.
 * The hidden spam field is left out: no visitor ever types in it.
 */
export function formFieldsOf(body: string): FormField[] {
  const fields = new Map<string, string>();
  for (const match of body.matchAll(/<(?:input|select|textarea)\b([^>]*)>/g)) {
    const attrs = match[1]!;
    const name = /\sname="([^"]+)"/.exec(attrs)?.[1];
    if (!name || name === 'website' || /\stype="hidden"/.test(attrs) || fields.has(name)) continue;
    fields.set(name, HOW_ASKED[name] ?? name);
  }
  return [...fields].map(([name, asked]) => ({ name, asked }));
}
```

### N.2 How a page is written

`src/site/generator/legal/pages.ts`:

```ts
import notice from '../../icons/LICENSE?raw';
import { consentBanner, heldScripts, type ActiveTool } from '../../consent/banner';
import type { Content, FooterContent } from '../../spec/content';
import type { Design } from '../../spec/design';
import { resolveColourSet } from '../../tokens/presets';
import { getTheme } from '../../themes';
import { relativeTo } from '../head';
import type { GenerateInput, ProjectFile } from '../project';
import { renderDocument, renderSubPage } from '../render';
import { INLINE_CLASS_SCRIPT } from '../scripts';
import type { RenderContext } from '../../contract/section';
import { formFieldsOf } from './fields';
import { LEGAL_PAGES } from './index';
import accessibility from './accessibility.html?raw';
import cookies from './cookies.html?raw';
import privacy from './privacy.html?raw';
import terms from './terms.html?raw';

const TEMPLATES: Record<string, string> = { privacy, terms, cookies, accessibility };

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (parts: string[]): string => (parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** Fills every {{token}}. A token with no value is an error, never an empty string. */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => {
    if (key in values) return values[key]!;
    throw new Error(`A legal page asks for "{{${key}}}", which was not given.`);
  });
}

/**
 * The footer's legal links: what the client typed, then the four pages this site ships with. Nothing is appended when
 * the download is made with `legal: false`: then there are no pages to link to (Task 1.15's test, "can be switched off").
 */
export function appendLegalLinks(design: Design, content: Content, href: (target: string) => string, legal = true): Content {
  const footer = design.sections.find((section) => section.type === 'footer');
  if (!footer || !legal) return content;
  const typed = (content.sections[footer.id] as FooterContent | undefined)?.legalLinks ?? [];
  const made = LEGAL_PAGES.map((page) => ({ label: page.navLabel, url: href(`/${page.slug}/`) }));
  return { ...content, sections: { ...content.sections, [footer.id]: { ...content.sections[footer.id], legalLinks: [...typed, ...made] } } };
}

/** "24 November 2026" from "2026-11-24". */
const dayWords = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A detail only a person can supply: the kit's own mark, with what is missing. It is reported and never filled with something plausible. */
const blank = (name: string, text: string): string => `<span data-sample data-blank="${name}">[SAMPLE: ${text}]</span>`;

/** The sentence that says how to contact the business, or a blank when the client gave no address. */
const writeTo = (email: string): string => (email ? `Write to ${esc(email)}.` : blank('email', 'the address that enquiries and requests are sent to'));

/**
 * A word that only joins two others: in English, and in the few other languages an English business name borrows from.
 * A title cut between words is not left ending in one.
 */
const JOINER = /^(and|or|nor|for|of|the|at|in|on|to|by|from|with|en|et|de|du|des|la|le|les|del|della|di|van|von|der|den|und|&|\+|[-–—/|])$|[,;:]$/i;

/**
 * The title of a legal page. It is never over 60 characters, as the home page's is not (G.2), because
 * `TITLE_TOO_LONG` is an error and a business name may be 60 characters on its own. It is the page's name, a bar and
 * the business's name while the whole fits. Otherwise it is the page's name, a bar and as many whole words of the
 * business's name as fit, and a last word that only joins two others is left off: "Northside Home Services and" is
 * not a name. When not one word of the name fits, it is the page's name alone. It is exported for the test of
 * Task 1.11 that reads the head of the legal pages, which needs the title as the generator writes it.
 */
export function legalTitle(pageTitle: string, businessName: string): string {
  const whole = `${pageTitle} | ${businessName}`;
  if (whole.length <= 60) return whole;
  const room = 60 - pageTitle.length - 3;
  const words: string[] = [];
  for (const word of businessName.split(/\s+/).filter(Boolean)) {
    // The words so far, a space, and this word. The spaces between the words so far are counted once, by `join`.
    if (words.join(' ').length + 1 + word.length > room) break;
    words.push(word);
  }
  while (words.length && JOINER.test(words.at(-1)!)) words.pop();
  return words.length ? `${pageTitle} | ${words.join(' ')}` : pageTitle;
}

/**
 * The four legal pages, each with the site's own header and footer.
 * `home.body` is the rendered home page: what the form asks for is read from it.
 * `home.og` is the link-preview picture the home page was given, when one was drawn. Every legal page is given the same.
 */
export function legalPages(input: GenerateInput, home: { body: string; tools: ActiveTool[]; today: string; og?: { url: string; width: number; height: number; alt: string } }, remember: (path: string) => void): ProjectFile[] {
  const { design, content, examples } = input;
  const site = content.site;
  const theme = getTheme(design.theme);
  if (!theme) throw new Error(`"${design.theme}" is not a theme.`);
  const { roles } = resolveColourSet(design.colours, theme.base);
  const fields = formFieldsOf(home.body);
  const tools = home.tools;
  const names = tools.map((tool) => tool.name);
  const has = (photoId: string, shapeId: string, width: number): boolean =>
    input.renditions.some((r) => r.photoId === photoId && r.shapeId === shapeId && r.width === width);
  const today = dayWords(home.today);

  return LEGAL_PAGES.map((page) => {
    const from = `${page.slug}/`;
    const at = (target: string): string => relativeTo(from, target);
    const file = (path: string): string => {
      remember(path);
      return at(path);
    };
    const ctx: RenderContext = {
      mode: 'export',
      href: at,
      photoSrc: (photoId, shapeId, width) => file(has(photoId, shapeId, width) ? `images/${photoId}-${shapeId}-${width}.webp` : `images/placeholder-${shapeId}-${width}.webp`),
      placeholderSrc: (shapeId, width) => file(`images/placeholder-${shapeId}-${width}.webp`),
    };
    const policy = `<a href="${at('cookies/')}">Cookie policy</a>`;
    const html = fill(TEMPLATES[page.slug]!, {
      businessName: esc(site.businessName),
      contactEmail: writeTo(site.email ?? ''),
      today,
      formFields: fields.length
        ? `<p>The contact form on this website asks for, and only for:</p>\n<ul class="ui-form-fields">${fields.map((field) => `<li data-field="${esc(field.name)}">${esc(field.asked)}</li>`).join('')}</ul>`
        : '<p>This website has no form. It asks you for nothing.</p>',
      cookieSection: tools.length ? `<p>This website would like to use ${esc(list(names))} to count visits. Until you choose, nothing from it is loaded, and you can say no. See the ${policy}.</p>` : '<p>This website sets no cookies, and it uses no statistics or advertising service.</p>',
      cookieTable: tools.length ? cookieTable(tools) : '<p>This website sets no cookies.</p>',
      cookieChoice: tools.length ? consentBanner(tools, { open: true }) : '<p>Because nothing needs your permission, you are not asked.</p>',
      dnt: tools.length ? 'The statistics on this website do not read that setting. Use the Reject button instead.' : 'There is nothing to track, so the setting makes no difference.',
      otherSites: tools.length ? `<p>This website loads ${esc(list(names))} to count visits. It is loaded only after you say yes. See the ${policy}.</p>` : '<p>This website loads nothing from another website that follows you.</p>',
    });
    const render = { design, content, examples, mode: 'export' as const, ctx };
    const body = renderSubPage(render, { title: page.title, html });
    const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
    const isPolicy = page.slug === 'cookies';
    const document = renderDocument(render, {
      title: legalTitle(page.title, site.businessName),
      description: page.description,
      url: `${input.domain}/${page.slug}/`,
      themeColor: roles.bg,
      icon: '../favicon.svg',
      fonts: '../fonts/',
      styles: ['../styles.css'],
      iconNotice: notice,
      icons,
      inlineScript: INLINE_CLASS_SCRIPT,
      script: '../script.js',
      // The picture the home page was given, so a link to this page shows it too.
      og: home.og,
      // The banner waits on the other three pages. On the Cookie policy page it is part of the text, open.
      bodyStart: tools.length && !isPolicy ? consentBanner(tools, { policyUrl: '../cookies/' }) : undefined,
      // Every page holds its tools, held. The Cookie policy page is where a choice is changed, so it is where "Accept"
      // must find them: without this line a visitor who says yes there never gets the tool (Task 1.16's sweep test).
      heldScripts: tools.length ? heldScripts(tools) : undefined,
      // The page's own header, article and footer. Without it `renderDocument` writes the home page's body (F.4).
      body,
    });
    return { path: `public/${page.slug}/index.html`, data: document };
  });
}

/**
 * The table of every cookie, for the Cookie policy. It is never typed by hand.
 * A table is wider than a phone's column, so it sits in a box that scrolls inside the column (`ui-prose-scroll`, D.3).
 * The box takes the keyboard's focus and is named by the heading of its section (`cookies.html`), so that a visitor
 * who cannot use a touch screen can scroll it too: a box that scrolls and takes no focus is a fault an audit reports.
 */
function cookieTable(tools: ActiveTool[]): string {
  const rows = [
    ['<code>consent</code>', 'Remembers that you said yes.', 'Needed, to remember your choice', 'One year'],
    ...tools.map((tool) => [`none (${esc(tool.name)})`, esc(tool.stores), 'Statistics', 'Nothing is stored on your device']),
  ];
  return [
    '<div class="ui-prose-scroll" role="region" aria-labelledby="cookies-table" tabindex="0">',
    '<table class="ui-prose-table">',
    '  <caption>Cookies this website sets</caption>',
    '  <thead><tr><th scope="col">Cookie</th><th scope="col">What it is for</th><th scope="col">Kind</th><th scope="col">How long it lasts</th></tr></thead>',
    `  <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>`,
    '</table>',
    '</div>',
  ].join('\n');
}
```

`blank(name, text)` is defined above `writeTo`, in the code of `pages.ts`: `<span data-sample data-blank="${name}">[SAMPLE: ${text}]</span>`, the mark N.3 writes by hand.

### N.3 The text of the four pages

Four HTML fragments in `src/site/generator/legal/`. Each has no `h1`: `renderSubPage` writes it. They are a draft until the owner's lawyer has read them (`vision.md`, "A legal page tells the truth about its own site"). An agent may change a draft: they are not a protected area, and the factory merges the change on its own review, CI and tests.

**`privacy.html`**

```html
<p class="ui-prose-date">Last updated: {{today}}</p>
<p>{{businessName}} runs this website. This page says what the website asks you for, why, where it goes, and how to ask for it to be deleted.</p>

<h2>What this website asks you for</h2>
{{formFields}}
<p>Nothing else is collected about you. This website has no account, and it does not follow you to other websites.</p>

<h2>Why it is asked for</h2>
<p>To answer your enquiry. What you type is put into an email and sent to {{businessName}}. A copy is also sent to the email address you gave, so that you have a record of what you wrote.</p>

<h2>Where it goes, and how long it is kept</h2>
<p>The email is carried by two companies, Resend and Cloudflare, and delivered to the business. They handle it only to deliver it. {{contactEmail}} {{businessName}} keeps each enquiry <span data-sample data-blank="retention">[SAMPLE: how long enquiries are kept, for example "for two years, and then they are deleted"]</span>.</p>

<h2>Cookies</h2>
{{cookieSection}}

<h2>What is never done with it</h2>
<p>Your details are not sold, rented or given to anyone else. They are not used for advertising. You are not sent news or offers unless you ask for that.</p>

<h2>Your choices</h2>
<p>You may ask what is held about you, ask for it to be corrected, or ask for it to be deleted. <span data-sample data-blank="response">[SAMPLE: how quickly you answer, for example "You will have an answer within 30 days"]</span></p>

<h2>Who is responsible, and which law applies</h2>
<p>{{businessName}} is responsible for this website. <span data-sample data-blank="address">[SAMPLE: the postal address, or the region, where the business operates]</span> This page is read under the law of <span data-sample data-blank="region">[SAMPLE: the province, state or country whose law applies]</span>.</p>

<h2>Changes to this page</h2>
<p>If this page changes, the date at the top changes with it.</p>
```

**`terms.html`**

```html
<p class="ui-prose-date">Last updated: {{today}}</p>
<p>These are the rules for using this website. By using it, you accept them.</p>

<h2>What this website is</h2>
<p>It gives information about {{businessName}} and lets you send an enquiry. It does not sell anything, and it takes no bookings and no payments.</p>

<h2>Using the form</h2>
<p>Send only what you are happy for the business to read. Do not send anything unlawful or abusive, or anything you have no right to send. Do not use the form to send advertising.</p>

<h2>The information on this website</h2>
<p>The prices, hours, services and other details are kept up to date, but they can change. Nothing on this website promises that a service is available at a particular time. If a price or an hour matters to you, confirm it with the business before you rely on it.</p>

<h2>Other websites</h2>
{{otherSites}}
<p>If you follow a link to another website, that website's own rules apply.</p>

<h2>Who is responsible for what</h2>
<p>{{businessName}} is responsible for this website. It is provided in good faith. As far as the law allows, {{businessName}} is not responsible for any loss that comes from using this website, or from not being able to use it. Nothing here excludes anything that the law does not allow to be excluded.</p>

<h2>What belongs to whom</h2>
<p>The words, photographs and other material on this website belong to {{businessName}}, or to the people who gave permission for their use. You may share a link to this website. Please ask before republishing a photograph or a long passage. {{contactEmail}}</p>

<h2>Changes, and which law applies</h2>
<p>These rules can change. The date at the top shows the last change. <span data-sample data-blank="address">[SAMPLE: the postal address, or the region, where the business operates]</span> They are read under the law of <span data-sample data-blank="region">[SAMPLE: the province, state or country whose law applies]</span>.</p>
```

**`cookies.html`**

```html
<p class="ui-prose-date">Last updated: {{today}}</p>
<p>A cookie is a small file that a website stores in your browser. This page lists every cookie this website sets. The list is written from the website's own settings, so it is complete.</p>

<h2 id="cookies-table">Cookies this website sets</h2>
{{cookieTable}}

<h2>Your choice</h2>
{{cookieChoice}}

<h2>Removing cookies</h2>
<p>You can remove cookies at any time in your browser's settings. Its help menu says how.</p>

<h2>The "Do Not Track" setting</h2>
<p>{{dnt}}</p>

<h2>Contact</h2>
<p>Questions about this page: {{contactEmail}}</p>
```

**`accessibility.html`**

```html
<p class="ui-prose-date">Last updated: {{today}}</p>
<p>{{businessName}} wants this website to be easy to use for everyone, including people who use a keyboard, a screen reader or larger text.</p>

<h2>What this website does</h2>
<ul>
  <li>Every part can be reached with a keyboard, and the part you are on is easy to see.</li>
  <li>The text can be made larger, up to twice its size, without anything being cut off.</li>
  <li>Every picture has a description, and every form field has a label.</li>
  <li>The colours are chosen so that the text can be read on every background.</li>
  <li>Movement stops when your device is set to reduce motion.</li>
  <li>The words can be read with JavaScript switched off.</li>
</ul>

<h2>The standard</h2>
<p>This website aims to meet WCAG 2.2 level AA, the standard for accessibility on the web.</p>

<h2>If something is difficult</h2>
<p>If any part of this website is hard for you to use, please say so. <span data-sample data-blank="response">[SAMPLE: how quickly you answer, for example "You will have an answer within 30 days"]</span></p>

<h2>What was checked, and when</h2>
<p>The website is checked by tools on every change. A person last checked it by hand on <span data-sample data-blank="checked">[SAMPLE: the day someone checked the website by hand, for example "12 March 2027"]</span>. The words and photographs come from {{businessName}}, which is responsible for them.</p>
```

The six blanks:

| Blank | On which pages | Who can answer |
|---|---|---|
| `retention` | Privacy | The client |
| `response` | Privacy, Accessibility | The client |
| `address` | Privacy, Terms | The client |
| `region` | Privacy, Terms | The client, with a lawyer |
| `checked` | Accessibility | The owner or the client, on the day of the check |
| `email` | Anywhere the contact address is given, when the client gave none | The client |

The styles for long text (`.ui-prose`, `.ui-prose-date`, `.ui-form-fields li::marker` and `.ui-prose-table`) stand in the stylesheet of the shared parts, `src/site/parts/parts.css`, and in the block of D.3 that gives it, alike: before the rules of the action bar. Task 1.15 writes them in both, so the file stays its block.

### N.4 What each page of the owner's site must cover

The points are `LEGAL_POINTS` in `src/pages/legal.ts`. Each page's first line names its points: `<!-- covers: who-we-are, what-we-collect -->`. A test fails if a page misses one or adds one that is not on its list.

The list is the owner's and the lawyer's to change. When they do, this list changes with it. Neither is a protected area: an agent may make the change, and the factory merges it on its own review, CI and tests. Each page is a draft until the lawyer has read it.

```ts
export const LEGAL_POINTS: Record<'privacy' | 'terms' | 'service-agreement' | 'cookies' | 'accessibility', string[]> = {
  privacy: ['who-we-are', 'what-we-collect', 'how-it-is-collected', 'why-it-is-used', 'cookies', 'who-carries-it', 'how-long-it-is-kept', 'what-is-never-done', 'your-rights', 'security', 'changes', 'contact'],
  terms: ['what-the-service-is', 'who-may-use-it', 'your-private-link', 'your-content', 'acceptable-use', 'no-guarantee', 'who-is-responsible', 'what-belongs-to-whom', 'other-websites', 'changes', 'which-law', 'contact'],
  'service-agreement': ['what-you-buy', 'what-is-included', 'what-is-not-included', 'the-clients-part', 'price-and-payment', 'changes-and-revisions', 'approval', 'the-timeline', 'cancelling-and-refunds', 'who-owns-the-finished-site', 'the-library-and-its-licences', 'promises-and-limits', 'privacy', 'ending-the-agreement', 'which-law', 'contact'],
  cookies: ['what-a-cookie-is', 'every-cookie', 'your-choice', 'changing-your-choice', 'removing-cookies', 'do-not-track', 'contact'],
  accessibility: ['our-aim', 'what-we-do', 'the-standard', 'if-something-is-difficult', 'how-we-respond', 'known-limits', 'when-it-was-checked', 'contact'],
};
```

What each point has to say. Where the builder's behaviour is the source, it is written here as a fact, because it comes from this plan.

**Privacy policy** (`/privacy/`)

| Point | It must say |
|---|---|
| `who-we-are` | The business, by its legal name `{{businessName}}`, and how to contact it |
| `what-we-collect` | What a visitor types in the designer: the business name, the wording, the photographs, and on the send step the name, email address, phone number, business name, town and the "about" text. What a client writes in the conversation. Nothing else: no IP address, no tracking |
| `how-it-is-collected` | Only by being typed. Nothing is read from the device |
| `why-it-is-used` | To answer the enquiry, to prepare a proposal, and to build the website. News and offers only if the visitor ticked the box for them, which is unticked by default |
| `cookies` | The builder sets no cookie for a visitor. It sets one for an administrator who signs in, and one to remember a cookie choice if a statistics tool is on. A link to the Cookie policy |
| `who-carries-it` | The companies that store and carry it: Cloudflare for hosting, storage and the bot check, Resend for email `[SAMPLE: confirm the list with the owner]` |
| `how-long-it-is-kept` | A design that is never sent is deleted after 30 days, with its photographs. A sent design is kept `[SAMPLE: for how long, and until what event]` |
| `what-is-never-done` | Not sold, not rented, not given to anyone else, not used for advertising |
| `your-rights` | To see, to correct, to delete, to withdraw a yes. A visitor can delete their own design from their private link, with no account. A request by email is answered in `[SAMPLE: how many days]` |
| `security` | Private links are unguessable and stored only as a hash. Administrators sign in with a password and a session that lasts 12 hours. Photographs are public only by an unguessable address |
| `changes` | The date at the top is the date of the last change |
| `contact` | `{{contactEmail}}`, and `[SAMPLE: a postal address if the lawyer asks for one]` |

**Terms of use** (`/terms/`)

| Point | It must say |
|---|---|
| `what-the-service-is` | A tool to design a one-page website and send it as an enquiry. It is not hosting, a finished website, or legal advice |
| `who-may-use-it` | Someone old enough to make a contract, for a business they run or are allowed to act for |
| `your-private-link` | The link is the key. Whoever holds it can see, change and approve the design, and delete it. Keep it private. The owner cannot send it again |
| `your-content` | The visitor owns what they upload, and promises they have the right to it. They allow the owner to use it to answer and to build the site. Photographs of people need those people's permission |
| `acceptable-use` | Nothing unlawful, abusive, hateful or infringing. No malware. No attempt to overload the service |
| `no-guarantee` | The service is provided as it is. It can be unavailable. A design that was never sent is deleted after 30 days |
| `who-is-responsible` | The owner's responsibility is limited to `[SAMPLE: the amount a lawyer advises]`, as far as the law allows |
| `what-belongs-to-whom` | The visitor's content is theirs. The themes, layouts and wording of the library are the owner's `[SAMPLE: the owner decides how to describe this]` |
| `other-websites` | Cloudflare's bot check is the only thing loaded from another server when no statistics tool is on. Other websites have their own rules |
| `changes` | The date at the top. Continued use after a change accepts the new terms |
| `which-law` | `[SAMPLE: the province, state or country]` |
| `contact` | `{{contactEmail}}` |

**Service agreement** (`/service-agreement/`)

This is the owner's contract with a client who buys. It takes effect when the client pays, which happens outside the builder.

| Point | It must say |
|---|---|
| `what-you-buy` | A one-page website made from the design the client approved, put online by the owner |
| `what-is-included` | The design as approved, the finished website, its four legal pages as drafts, the contact form wired to send email, and help going live |
| `what-is-not-included` | Domain and hosting fees, the email service's fees, writing the client's content, photography, a logo, a shop, a booking system, and legal advice |
| `the-clients-part` | To supply true wording and photographs, to confirm every fact, to own the rights to what they supply, to answer within `[SAMPLE: how many days]`, and to set up and pay for the accounts in their own name |
| `price-and-payment` | `[SAMPLE: the price, the deposit, when the rest is due, and what happens if a payment is late]`. Prices are on `/prices/` |
| `changes-and-revisions` | `[SAMPLE: how many rounds of changes are included, and what counts as a change rather than a revision]` |
| `approval` | The client approves by pressing "I approve this design" on their private link. That approval is the sign-off. Work starts from it |
| `the-timeline` | `[SAMPLE: how long each step takes, and what the client's delays do to the date]` |
| `cancelling-and-refunds` | `[SAMPLE: what a client can cancel, when, and what is returned]` |
| `who-owns-the-finished-site` | `[SAMPLE: the owner decides. Usually the client owns the finished site and its content once it is paid for]` |
| `the-library-and-its-licences` | The fonts and icons keep their open licences. The library's layouts and themes stay the owner's, and the client may keep using them in their site |
| `promises-and-limits` | The site is built to work on phones and to load fast. No promise of a position on a search engine. The legal pages are drafts and are not legal advice |
| `privacy` | A link to the Privacy policy |
| `ending-the-agreement` | `[SAMPLE: when either side may end it, and what is delivered then]` |
| `which-law` | `[SAMPLE: the province, state or country]` |
| `contact` | `{{contactEmail}}` |

**Cookie policy** (`/cookies/`)

| Point | It must say |
|---|---|
| `what-a-cookie-is` | A small file a website stores in the browser |
| `every-cookie` | The table, written by `cookieTable` from `SERVER_COOKIES` and the tools switched on. Never typed by hand |
| `your-choice` | The banner, when a tool is on. Accept and Reject are equal. Nothing loads before a choice |
| `changing-your-choice` | From this page, any time. The choice lasts a year |
| `removing-cookies` | In the browser's settings |
| `do-not-track` | The builder does not read that setting, because nothing is tracked unless a tool is on. The banner is the way to say no |
| `contact` | `{{contactEmail}}` |

**Accessibility statement** (`/accessibility/`)

| Point | It must say |
|---|---|
| `our-aim` | The site should be easy for everyone, on any device |
| `what-we-do` | Keyboard only, a visible focus, labels on every field, a description on every picture, colours that pass 4.5:1 and 3:1, reduced motion respected, touch targets of 44px, and content that can be read without JavaScript |
| `the-standard` | WCAG 2.2 level AA |
| `if-something-is-difficult` | To write to `{{contactEmail}}` and say which page and what went wrong |
| `how-we-respond` | `[SAMPLE: within how many days]` |
| `known-limits` | A client's own photographs carry the descriptions the client wrote. Video and audio, if a client ever adds them, are the client's responsibility. Anything else found in the checks: `[SAMPLE: add any limit the checks found]` |
| `when-it-was-checked` | By tools on every change. By hand on `[SAMPLE: the day of the last check by hand]` |
| `contact` | `{{contactEmail}}` |
---

## Appendix O: The owner's public site

The pages that sell the service are plain HTML, written when the project is built. A search engine reads them without running any code. The designer is the one part that needs a script, and it loads after the page has loaded.

### O.1 The files

```
content/
  site.ts              the owner's details and choices (O.2)
  home.md              the home page: its title, its sentence, and its sections (O.3)
  faq.json             the questions and answers shown on the home page
  og.jpg               the picture shown beside a link to the site, 1200 by 630
  pages/               prices.md  how-it-works.md
  legal/               privacy.md  terms.md  service-agreement.md  cookies.md  accessibility.md   (Task 3.11)
  blog/                <year>-<month>-<day>-<slug>.md  _template.md  images/                        (Task 3.10)
src/pages/
  build.ts             the entry of `npm run pages`
  read.ts              reads content/, and parses the first lines of a Markdown file
  render.ts            the head, the header, the footer and a whole page
  home.ts              the home page, around the designer
  legal.ts             LEGAL_POINTS (Task 3.11)
  cookies.ts           the cookie table of the Cookie policy page (Task 3.11)
  blog.ts  feed.ts     the blog (Task 3.10)
  seo.ts               the search check
  styles.css           .pg-… styles, tokens only
  templates/_headers   the security policy of the builder
scripts/
  home-plugin.ts       the Vite plugin that puts the home page around the designer
  make-pictures.mjs    draws og.jpg and the designer's picture once
  blog-image.mjs       prepares a picture for a blog post (Task 3.10)
  check-blanks.mjs     lists every blank left in the legal pages (Task 3.11)
  lighthouse.mjs       runs Lighthouse on three public pages
vite.pages.config.ts   the build of the pages: a server-side build, so `?raw` imports work
src/builder/boot.tsx   what index.html loads: it brings in the designer when it is needed
```

### O.2 `content/site.ts`

```ts
/** The owner's own details and choices. Change a value here and run `npm run pages`. A blank is written [SAMPLE: …]. */
export const SITE = {
  /** The name on the builder. */
  name: 'Website Creator',
  /** The business, as a person should read it. */
  businessName: '[SAMPLE: the name of the business]',
  /** Where enquiries and requests are sent. */
  contactEmail: '[SAMPLE: the email address]',
  /** Where the business operates, for the legal pages. */
  address: '[SAMPLE: the postal address, or the region]',
  region: '[SAMPLE: the province, state or country]',
  /** The builder's public address, with https:// and no trailing slash. It must be a well-formed address even while it is a stand-in, because the pages are built from it. */
  // [SAMPLE: the address Cloudflare gave the Worker, once it is deployed]
  url: 'https://website-creator.example.workers.dev',
  /** False until the owner signs off Stage 5. While it is false, every page carries noindex and robots.txt allows nothing. */
  launchReady: false,
  /** The theme and the colour set of the owner's own pages, from the library. */
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  /** Statistics tools switched on for the builder. Each one waits for a visitor's yes. None, by default. */
  tools: [] as { id: string; account: string }[],
};
```

The pages read the details through `{{name}}`. A legal page may use any key of `SITE`.

### O.3 The owner's Markdown

Every file starts with its details between two lines of three dashes. Each line is `name: value`. The text after that is Markdown, and its headings start at `##`. Each page has one `h1`, and it is the page's title.

**A page** (`content/pages/*.md`, `content/legal/*.md`): `title`, `description` (70 to 160 characters), `nav` (optional: shown in the header), `footer` (`company` or `legal`), `updated` (a date, `YYYY-MM-DD`).

**The home page** (`content/home.md`): `title` (30 to 60 characters, and the page's `h1`), `description`. The first paragraph is the sentence under the title. What follows is shown after the designer. Two lines are replaced by the build: `{{faq}}` by the questions from `faq.json`, and `{{posts}}` by the three newest blog posts.

**A blog post**: see O.8.

**A blank** is written `[SAMPLE: what is missing]`. The build shows it as a highlighted mark, so nobody mistakes it for finished text.

`src/pages/read.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface NavLink {
  label: string;
  /** Relative to the home page: "prices/". */
  target: string;
}

export interface MarkdownFile {
  /** The file name without ".md". It is the address: "prices" is at /prices/. */
  name: string;
  meta: Record<string, string>;
  /** The Markdown after the first lines. */
  body: string;
}

export function readMarkdownFile(path: string): MarkdownFile {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const block = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!block) throw new Error(`${path} does not start with its details, between two lines of three dashes.`);
  const meta: Record<string, string> = {};
  for (const line of block[1]!.split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 1) throw new Error(`${path}: a details line has no colon: "${line}".`);
    meta[line.slice(0, colon)!.trim()] = line.slice(colon + 1)!.trim().replace(/^"(.*)"$/, '$1');
  }
  return { name: basename(path, '.md'), meta, body: text.slice(block[0].length).trim() };
}

/** Every Markdown file in a folder that does not start with an underscore, by file name. A folder that does not exist is empty. */
export function readFolder(folder: string): MarkdownFile[] {
  let names: string[] = [];
  try {
    names = readdirSync(folder).filter((name) => name.endsWith('.md') && !name.startsWith('_')).sort();
  } catch {
    return [];
  }
  return names.map((name) => readMarkdownFile(join(folder, name)));
}

/** What `meta.name` holds. It stops the build when it is missing or empty. */
export function need(file: MarkdownFile, key: string): string {
  const value = file.meta[key];
  if (!value) throw new Error(`${file.name}.md has no "${key}".`);
  return value;
}
```

### O.4 What `npm run pages` writes

`vite build --config vite.pages.config.ts` bundles `src/pages/build.ts` to `dist-pages/build.js`. Then Node runs it.

```ts
// vite.pages.config.ts
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

// A server-side build of the pages. It is separate from the main build, which is the Worker and the designer.
export default defineConfig({
  plugins: [preact()],
  build: { ssr: 'src/pages/build.ts', outDir: 'dist-pages', emptyOutDir: true, minify: false, target: 'node22', ssr: { noExternal: ['preact', 'preact-render-to-string'] } },
});
```

`src/pages/build.ts` then writes:

| File | What it is |
|---|---|
| `dist-pages/home.json` | The home page's title, its head, and the two halves that go around the designer. `scripts/home-plugin.ts` reads it |
| `dist-pages/site.json` | `{ "launchReady": … }`, for the search check |
| `public/<name>/index.html` | One page for each Markdown file in `content/pages/` and `content/legal/` |
| `public/blog/index.html`, `public/blog/<slug>/index.html` | The blog (Task 3.10) |
| `public/blog/images/*` | The blog's pictures, copied (Task 3.10) |
| `public/404.html` | The "Page not found" page. It always carries `noindex` |
| `public/pages.css` | The styles of the owner's pages |
| `public/og.jpg` | Copied from `content/og.jpg` |
| `public/robots.txt`, `public/sitemap.xml`, `public/feed.xml` | For search engines |
| `public/_headers` | The security policy, from `src/pages/templates/_headers` |
| `public/consent.js` | Only when a tool is on. Made with `buildClientScript(['consent'])` |

All of those under `public/` are in `.gitignore`, along with `dist-pages/`. They are made anew on every `npm run dev` and every `npm run build`.

In order, the build:

1. Reads `SITE`. It stops if `url` is not a well-formed address that starts with `https://`.
2. Reads the tools. A tool that is not on `CONSENT_TOOLS` stops the build.
3. Reads `content/pages/`, `content/legal/`, `content/home.md`, `content/faq.json`, and the blog.
4. Finds the links for the header (every page with a `nav`, then the blog) and for the footer (`footer: legal` and `footer: company`).
5. Writes each page, the blog, the home page, the 404 page, the three files for search engines, `pages.css`, `_headers` and `consent.js`.

`pages.css` is the library's own base with the owner's page styles on top:

```ts
const theme = THEMES.find((candidate) => candidate.id === SITE.theme)!;
const { roles } = resolveColourSet(SITE.colours, theme.base);
const alpha = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
const pagesCss = [fontFaces(theme, 'fonts'), theme.css, alpha, base, partsCss, ownStyles].join('\n');
```

`robots.txt`:

```
User-agent: *
{{allow}}

Sitemap: {{url}}/sitemap.xml
```

`allow` is `Disallow: /` while `launchReady` is false, and `Allow: /` followed by `Disallow: /d/` and `Disallow: /admin/` once it is true.

`sitemap.xml` holds every public page and nothing else, each with its `lastmod`: the page's `updated` date, and the day of the build for the home page and the blog's list.

`src/pages/templates/_headers` is the builder's security policy, with three tokens: `{{inlineScriptHash}}` for the one line in `index.html`, and `{{toolScriptOrigins}}` and `{{toolConnectOrigins}}` for the tools that are on.

### O.5 The page itself

`src/pages/render.ts` uses template strings, so the pages need no components. It uses the library's tokens, fonts and colour maths, so the lint for raw colours applies to `src/pages/styles.css` as well.

```ts
import { marked } from 'marked';
import { consentBanner, type ActiveTool } from '../site/consent/banner';
import { FONTS } from '../site/fonts';
import { relativeTo } from '../site/generator/head';
import { rolesAsStyle } from '../site/generator/styles';
import { THEMES, fontFaces } from '../site/themes';
import { resolveColourSet } from '../site/tokens/presets';
import type { Site } from '../../content/site';
import type { NavLink } from './read';

marked.use({ gfm: true, breaks: false });

/** Markdown to HTML. Headings in the source start at the second level: each page has one h1, and it is the page's title. */
export const markdown = (text: string): string => marked.parse(text, { async: false }) as string;
export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface PageInput {
  site: Site;
  /** "" for the home page, "privacy/" for a page in a folder. */
  path: string;
  /** The page's own title. The home page's <title> is this alone. Every other page adds the site's name. */
  title: string;
  description: string;
  /** What goes between the header and the footer. */
  body: string;
  structuredData?: object;
  /** The link-preview picture. The site's own, unless a post has a cover. */
  ogImage?: { path: string; alt: string };
  /** The links of the header and of the footer. */
  nav?: NavLink[];
  legal?: NavLink[];
  /** The tools switched on for the site. */
  tools?: ActiveTool[];
}

function lookOf(site: Site) {
  const theme = THEMES.find((candidate) => candidate.id === site.theme);
  if (!theme) throw new Error(`"${site.theme}" is not a theme.`);
  return { theme, roles: resolveColourSet(site.colours, theme.base).roles };
}

const links = (items: NavLink[], at: (target: string) => string): string => items.map((item) => `<a href="${at(item.target)}">${esc(item.label)}</a>`).join('');

/** Everything that goes into <head> after the title, in the kit's order. */
export function headOf(input: PageInput): string {
  const { site, path } = input;
  const { theme, roles } = lookOf(site);
  const at = (target: string): string => relativeTo(path, target);
  const picture = input.ogImage ?? { path: 'og.jpg', alt: site.name };
  const fonts = [...new Set([theme.fonts.display, theme.fonts.body])].map((id) => at(`fonts/${id}/${FONTS[id]!.file}`));
  const json = input.structuredData ? JSON.stringify(input.structuredData).replace(/</g, '\\u003c') : '';
  return [
    `<meta name="description" content="${esc(input.description)}" />`,
    site.launchReady ? '' : '<meta name="robots" content="noindex" />',
    `<meta name="theme-color" content="${roles.bg}" />`,
    `<link rel="icon" href="${at('favicon.svg')}" type="image/svg+xml" />`,
    `<link rel="canonical" href="${site.url}/${path}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${esc(site.name)}" />`,
    `<meta property="og:title" content="${esc(input.title)}" />`,
    `<meta property="og:description" content="${esc(input.description)}" />`,
    `<meta property="og:url" content="${site.url}/${path}" />`,
    `<meta property="og:image" content="${site.url}/${picture.path}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(picture.alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...fonts.map((href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin />`),
    `<link rel="stylesheet" href="${at('pages.css')}" />`,
    json ? `<script type="application/ld+json">${json}</script>` : '',
  ].filter(Boolean).join('\n');
}

export function headerOf(site: Site, path: string, nav: NavLink[]): string {
  const at = (target: string): string => relativeTo(path, target);
  return [
    '<header class="pg-header">',
    `  <a class="pg-wordmark" href="${at('')}">${esc(site.name)}</a>`,
    `  <nav class="pg-nav" aria-label="Main">${links(nav, at)}</nav>`,
    `  <a class="ui-btn ui-btn-primary pg-start" href="${at('#designer')}">Start designing</a>`,
    '</header>',
  ].join('\n');
}

export function footerOf(site: Site, path: string, nav: NavLink[], legal: NavLink[]): string {
  const at = (target: string): string => relativeTo(path, target);
  return [
    '<footer class="pg-footer">',
    `  <p class="pg-footer-name">${esc(site.name)}</p>`,
    `  <nav class="pg-footer-nav" aria-label="Site">${links(nav, at)}</nav>`,
    `  <nav class="pg-footer-legal" aria-label="Legal">${links(legal, at)}</nav>`,
    '</footer>',
  ].join('\n');
}

/** A whole public page. */
export function renderPage(input: PageInput): string {
  const { site, path, tools = [], nav = [], legal = [] } = input;
  const { theme, roles } = lookOf(site);
  const at = (target: string): string => relativeTo(path, target);
  const title = path === '' ? input.title : `${input.title} | ${site.name}`;
  const isPolicy = path === 'cookies/';
  // The banner waits on every page but the Cookie policy page. There it is part of the text, and open.
  const waiting = tools.length && !isPolicy ? consentBanner(tools, { policyUrl: at('cookies/') }) : '';
  const open = tools.length && isPolicy ? consentBanner(tools, { open: true }) : '';
  const script = tools.length ? `<script defer src="${at('consent.js')}"></script>` : '';
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${theme.id}" style="${rolesAsStyle(roles)}">`,
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${esc(title)}</title>`,
    headOf(input),
    '</head>',
    `<body class="pg">${waiting}<a class="ui-skip-link" href="#main">Skip to content</a>${headerOf(site, path, nav)}<main id="main">${input.body}${open}</main>${footerOf(site, path, nav, legal)}${script}</body>`,
    '</html>',
  ].join('\n');
}
```

The order inside `<body>`: the waiting banner, the skip link, the header, the main text, the footer, then `consent.js`.

`src/pages/home.ts` makes three strings for `index.html`:

- `head`: `headOf` for the home page, with the structured data: `Organization` (the name, the address, the email), `WebSite`, and `FAQPage` with every question and answer from `faq.json`. All three in one `@graph`.
- `before`: the header, then the opening from `home.md`. The title is the page's `h1`, the first paragraph the sentence under it, and the button "Start designing" leads to `#designer`.
- `after`: the rest of `home.md`, with `{{faq}}` and `{{posts}}` filled in, then the footer.

The questions are a list. Each question is an `h3` inside the section's `h2`, so no heading level is skipped. The three newest posts are a list of links with their dates.

### O.6 The home page around the designer

`index.html` after Task 3.9:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Website Creator</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/builder/boot.tsx"></script>
  </body>
</html>
```

`scripts/home-plugin.ts` is added to `vite.config.ts`:

```ts
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

interface Home {
  title: string;
  noindex: boolean;
  head: string;
  before: string;
  after: string;
}

/** Puts the owner's home page around the designer. Its content comes from `npm run pages`. */
export function homePlugin(): Plugin {
  return {
    name: 'website-creator:home',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        let home: Home;
        try {
          home = JSON.parse(readFileSync('dist-pages/home.json', 'utf8')) as Home;
        } catch {
          throw new Error('The home page content is missing. Run `npm run pages` first.');
        }
        return html
          .replace(
            '<title>Website Creator</title>',
            `<title>${home.title}</title>\n${home.noindex ? '<meta name="robots" content="noindex" />\n' : ''}<script>document.documentElement.dataset.route=location.pathname==='/'?'home':'app'</script>\n${home.head}`,
          )
          .replace(
            '<div id="app"></div>',
            [
              `<div data-route="home">${home.before}</div>`,
              // The designer's place. Until its code arrives, the visitor sees a picture of it.
              '<section class="pg-designer" id="designer" aria-label="The designer">',
              '  <div class="pg-designer-fallback" id="designer-fallback" data-route="home">',
              '    <img src="designer.webp" alt="A website being designed: a page with arrows beside each section to change its look" width="1280" height="800" decoding="async" />',
              '    <noscript><p class="pg-noscript">The designer needs JavaScript. Everything else on this page can be read without it.</p></noscript>',
              '  </div>',
              '  <div id="app"></div>',
              '</section>',
              `<div data-route="home">${home.after}</div>`,
            ].join('\n'),
          );
      },
    },
  };
}
```

One rule in `src/pages/styles.css` decides what is seen:

```css
/* On the app's own pages (a private link, an admin page) the home page's content is hidden. With no script at all, it is not. */
html[data-route="app"] [data-route="home"] { display: none; }
```

`src/builder/boot.tsx`:

```tsx
// The designer's code is large. On the home page it loads after the page has loaded:
// when the browser is idle, or at once if the visitor asks for it.
const load = () => void import('./main');

const whenIdle: (run: () => void) => number = window.requestIdleCallback
  ? (run) => window.requestIdleCallback(run, { timeout: 2000 })
  : (run) => window.setTimeout(run, 300);

if (location.pathname === '/') {
  const ask = () => void load();
  if (document.readyState === 'complete') whenIdle(ask);
  else window.addEventListener('load', () => whenIdle(ask), { once: true });
  for (const link of document.querySelectorAll('a[href="#designer"]')) link.addEventListener('click', ask, { once: true });
} else {
  load();
}
```

Two changes in `src/builder/main.tsx`:

- When the designer appears on the home page, it removes `#designer-fallback`. From then on the picture is gone and the designer is in its place.
- The level of the step headings depends on the route: `h2` when `document.documentElement.dataset.route === 'home'`, and `h1` otherwise. The tests look the headings up by name, so they pass either way.

The hash in `public/_headers` is the hash of the one line the plugin writes, `document.documentElement.dataset.route=location.pathname==='/'?'home':'app'`. The pages build writes both, so they cannot disagree.

`scripts/make-pictures.mjs` is run by hand, once: it opens the running designer with Playwright, saves `content/designer.webp` (at most 80 KB) and draws `content/og.jpg` (1200 by 630) from the name and the colours, the way `ogImage` does for a client site.

### O.7 The search check

`src/pages/seo.ts`. It has no imports but Node's own, so it runs in a unit test. It reads a built folder as files, the way a search engine does.

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export interface SeoIssue {
  path: string;
  rule: string;
  detail: string;
}

/** The address a page lives at: "" for index.html and "privacy/" for privacy/index.html. */
export const addressOf = (file: string): string => file.replace(/index\.html$/, '');

const decode = (text: string): string =>
  text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attr = (element: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(element)?.[1];

function filesUnder(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const full = join(folder, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full.slice(folder.length + 1).replace(/\\/g, '/')];
  });
}

export function checkSeo(folder: string, site: { launchReady: boolean }): SeoIssue[] {
  const issues: SeoIssue[] = [];
  const add = (path: string, rule: string, detail: string) => issues.push({ path, rule, detail });
  const files = filesUnder(folder);
  const pages = files.filter((file) => file.endsWith('.html') && file !== '404.html');
  const addresses = new Set(pages.map(addressOf));
  const text = (file: string): string => readFileSync(join(folder, file), 'utf8');

  // The site's own address comes from the sitemap.
  const listed = new Set([...text('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!));
  const origin = listed.size ? new URL([...listed][0]!).origin : 'http://unknown.test';
  const expected = (address: string): string => `${origin}/${address}`;

  const titled = new Map<string, string>();
  const described = new Map<string, string>();

  for (const file of pages) {
    const path = addressOf(file);
    const html = text(file);

    const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
    if (!title) add(file, 'title', 'The page has no title.');
    else if (title.length < 30 || title.length > 60) add(file, 'title-length', `"${title}" is ${title.length} characters. A title is 30 to 60.`);
    const otherTitle = titled.get(title);
    if (title && otherTitle) add(file, 'title-used', `"${title}" is also the title of ${otherTitle}.`);
    titled.set(title, file);

    const description = decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '');
    if (!description) add(file, 'description', 'The page has no description.');
    else if (description.length < 70 || description.length > 160) add(file, 'description', `The description is ${description.length} characters. It is 70 to 160.`);
    const otherDescription = described.get(description);
    if (description && otherDescription) add(file, 'description', `The description is also the one of ${otherDescription}.`);
    described.set(description, file);

    const h1s = html.match(/<h1\b/g) ?? [];
    if (h1s.length !== 1) add(file, 'one-h1', `The page has ${h1s.length} headings at the first level. It has exactly one.`);
    let level = 1;
    for (const [, heading] of html.matchAll(/<(h[1-6])\b[^>]*>/g)) {
      const next = Number(heading!.charAt(1));
      if (next > level + 1) add(file, 'heading-order', `An h${next} follows an h${level}. A heading goes down one level at a time.`);
      level = next;
    }

    const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
    if (!canonical) add(file, 'canonical', 'The page has no canonical address.');
    else if (canonical !== expected(path)) add(file, 'canonical', `"${canonical}" is not the page's own address, "${expected(path)}".`);

    for (const name of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt']) {
      if (!html.includes(`<meta property="${name}"`)) add(file, 'share-tags', `The tag ${name} for link previews is missing.`);
    }
    if (!html.includes('<meta name="twitter:card"')) add(file, 'share-tags', 'The tag twitter:card for link previews is missing.');

    for (const [, block] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        JSON.parse(block!);
      } catch {
        add(file, 'structured-data', 'A block of structured data is not valid JSON.');
      }
    }

    if (!/<html\s[^>]*lang="[a-z]{2}(-[A-Za-z]{2})?"/.test(html)) add(file, 'language', 'The page does not say which language it is written in.');

    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!));
    for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
      const target = decode(href!);
      if (target === '#') { add(file, 'internal-link', 'A link goes nowhere: href="#".'); continue; }
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue;
      const url = new URL(target, expected(path));
      if (url.origin !== origin) continue;
      const to = url.pathname === '/' ? '' : url.pathname.slice(1);
      if (!addresses.has(to)) { add(file, 'internal-link', `The link "${target}" leads to no page.`); continue; }
      if (url.hash && to !== '' && !text(`${to}index.html`).includes(`id="${url.hash.slice(1)}"`)) add(file, 'internal-link', `The link "${target}" has no target on the page it leads to.`);
      if (url.hash && to === '' && !ids.has(url.hash.slice(1))) add(file, 'internal-link', `The link "${target}" has no target on this page.`);
    }

    for (const [image] of html.matchAll(/<img\b[^>]*>/g)) {
      if (attr(image!, 'alt') === undefined) add(file, 'image', 'A picture has no description.');
      if (!attr(image!, 'width') || !attr(image!, 'height')) add(file, 'image', 'A picture has no width and height, so the page moves while it loads.');
    }

    const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? '';
    const words = main.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((word) => /[a-z0-9]/i.test(word)).length;
    if (path !== 'blog/' && words < 300) add(file, 'words', `The page has ${words} words. It needs 300, so a search engine has something to read.`);
  }

  for (const address of addresses) if (!listed.has(expected(address))) add(address || 'index.html', 'sitemap', 'The page is missing from the sitemap.');
  for (const address of listed) {
    if (!addresses.has(address.slice(origin.length + 1))) add('sitemap.xml', 'sitemap', `The sitemap lists ${address}, and there is no such page.`);
  }

  if (site.launchReady) {
    for (const file of pages) if (text(file).includes('name="robots" content="noindex"')) add(file, 'noindex', 'The site is ready to be listed, but this page asks not to be.');
    if (text('robots.txt').includes('Disallow: /')) add('robots.txt', 'robots', 'The site is ready to be listed, but robots.txt allows nothing.');
  }
  return issues;
}
```

The rules, in one list, so the vision and the code say the same thing:

| Rule | What it refuses |
|---|---|
| `title`, `title-length`, `title-used` | No title. A title outside 30 to 60 characters. A title another page uses |
| `description` | No description. One outside 70 to 160 characters. One another page uses |
| `one-h1`, `heading-order` | Not exactly one `h1`. A heading more than one level below the one before it |
| `canonical` | No canonical address, or one that is not the page's own |
| `share-tags` | A missing tag for link previews |
| `structured-data` | Structured data that does not parse |
| `language` | A page that does not say its language |
| `internal-link` | A link that leads nowhere, or to an anchor that is not there |
| `image` | A picture without a description, or without its width and height |
| `words` | Fewer than 300 words in the main text, except on the blog's list |
| `sitemap` | A public page the sitemap leaves out, or a sitemap address with no page |
| `noindex`, `robots` | After launch: a page still asking not to be listed, or a `robots.txt` that allows nothing |

A client site has its own versions of these in the structure check (Appendix K.1). They are looser there, because a client's wording cannot be forced into a length: a title may not be over 60 characters, and a description that does not fit is left out and listed.

### O.8 The blog

`src/pages/blog.ts`:

```ts
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readFolder, need } from './read';

export interface Post {
  /** From the file name: "what-to-have-ready". */
  slug: string;
  title: string;
  description: string;
  /** "2026-11-12". */
  published: string;
  updated: string;
  author: string;
  tags: string[];
  draft: boolean;
  /** A picture under content/blog/images/, without a size in its name. */
  cover?: string;
  coverAlt?: string;
  /** The Markdown after the first lines. */
  body: string;
  /** The folder the posts were read from. */
  folder: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

/** Every published post in a folder, newest first. A draft is left out unless `drafts` is true. */
export function readPosts(folder: string, { drafts }: { drafts: boolean }): Post[] {
  const posts = readFolder(folder)
    .map((file) => {
      const match = NAME.exec(`${file.name}.md`);
      if (!match) throw new Error(`${file.name}.md is not named <year>-<month>-<day>-<slug>.md.`);
      const description = need(file, 'description');
      if (description.length < 70 || description.length > 160) throw new Error(`${file.name}.md: its description is ${description.length} characters. It is 70 to 160.`);
      const author = need(file, 'author');
      const published = need(file, 'published');
      if (!DAY.test(published)) throw new Error(`${file.name}.md: "published" must be a date, YYYY-MM-DD.`);
      return {
        slug: match[2]!,
        title: need(file, 'title'),
        description,
        published,
        updated: file.meta.updated ?? published,
        author,
        tags: (file.meta.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
        draft: file.meta.draft === 'true',
        cover: file.meta.cover,
        coverAlt: file.meta.coverAlt,
        body: file.body,
        folder,
      } satisfies Post;
    })
    .filter((post) => drafts || !post.draft)
    .sort((a, b) => b.published.localeCompare(a.published));
  for (const post of posts) {
    if (post.cover && !existsSync(join(folder, 'images', post.cover))) throw new Error(`${post.slug}: there is no picture "${post.cover}" in images/.`);
  }
  return posts;
}

/** Where a post lives, relative to the home page. */
export const postUrl = (post: Post): string => `blog/${post.slug}/`;
```

The first lines of a post. `content/blog/_template.md` holds them with empty values.

```md
---
title: What to have ready before someone builds your website
description: The words, the photographs and the details a website needs. Having them ready is what keeps a website on time.
published: 2026-11-12
updated: 2026-11-12
author: [SAMPLE: the name, as it should appear under the title]
tags: planning, content
draft: true
---
```

`draft: true` leaves a post out of every build, unless `BLOG_DRAFTS=1` is set. `playwright.config.ts` passes `env: { BLOG_DRAFTS: '1' }` to the web server, so the two example posts exist in the tests and nowhere else. To publish is to change the word to `false`.

`src/pages/feed.ts`:

```ts
import type { Post } from './blog';
import type { Site } from '../../content/site';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The feed, in RSS 2.0: the same posts as the list, in the same order. */
export function renderFeed(posts: Post[], site: Pick<Site, 'name' | 'url'>): string {
  const items = posts.map((post) =>
    [
      '    <item>',
      `      <title>${esc(post.title)}</title>`,
      `      <link>${site.url}/blog/${post.slug}/</link>`,
      `      <guid>${site.url}/blog/${post.slug}/</guid>`,
      `      <pubDate>${new Date(`${post.published}T12:00:00Z`).toUTCString()}</pubDate>`,
      `      <description>${esc(post.description)}</description>`,
      '    </item>',
    ].join('\n'),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${esc(site.name)}</title>`,
    `    <link>${site.url}/</link>`,
    `    <description>News and guides from ${esc(site.name)}.</description>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
```

**A picture in a post** is prepared once, with `npm run blog:image -- <file>`. `scripts/blog-image.mjs` uses Playwright to read the picture and writes three files to `content/blog/images/`: `<name>-1600.webp`, `<name>-800.webp`, and `<name>.json` with its width and height. In the Markdown it is `![What the picture shows](images/name.webp)`. The build turns that into an `<img>` with a `srcset` of the two widths, its `width` and `height` from the small file, `loading="lazy"` and `decoding="async"`. A picture without its small file stops the build.

**A post's page** is `renderPage` with `<article class="pg-post">` as its body:

- the title as the page's `h1`;
- one line with the author and the two dates. It carries them as `data-author`, `data-published` and `data-updated`, and shows them as `<time datetime="…">`;
- the cover, when there is one, as the page's link-preview picture too;
- the Markdown;
- the tags as plain words;
- two other posts, and the button "Start designing".

Its structured data is a `@graph` of two: `BlogPosting` with `headline`, `description`, `datePublished`, `dateModified`, `author` as a `Person`, `image` when there is a cover, and `mainEntityOfPage`; and a `BreadcrumbList` of the home page, the blog and the post. The author and the dates are the same three values as the `data-` attributes. The search check fails a post where they differ, or where any is missing.

**The list of posts** is `/blog/`. Its `h1` is "From the blog". Each entry is the title as a link, the date, the author and the description.


### O.9 Lighthouse

`scripts/lighthouse.mjs`:

```js
// Runs Lighthouse, on a phone and a slow connection, on three public pages. It fails under the scores the vision sets.
// Start `npm run preview` first, then run:   npm run check:lighthouse
// Or give a live address:                     npm run check:lighthouse -- https://example.workers.dev
import { chromeLaunch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const base = (process.argv[2] ?? 'http://localhost:8788').replace(/\/$/, '');
const pages = ['/', '/blog/', '/privacy/'];
const floors = { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 };

const chrome = await chromeLaunch({ chromeFlags: ['--headless=new'] });
let failed = false;
try {
  for (const path of pages) {
    const result = await lighthouse(base + path, { output: 'json', onlyCategories: Object.keys(floors), port: chrome.port });
    const scores = Object.fromEntries(Object.keys(floors).map((key) => [key, Math.round(result.lhr.categories[key].score * 100)]));
    const line = Object.entries(scores).map(([key, score]) => `${key} ${score}`).join(', ');
    console.log(`${path}: ${line}`);
    for (const [key, score] of Object.entries(scores)) if (score < floors[key]) failed = true;
  }
} finally {
  await chrome.kill();
}
process.exit(failed ? 1 : 0);
```

If the installed `chrome-launcher` names its function differently, use the name its own README gives and list it in the report. Scores move by a point or two from one run to the next, so run it three times before writing a number down (the kit says the same).

### O.10 The two pictures and the blank check

- `scripts/make-pictures.mjs` makes `content/og.jpg` and `content/designer.webp` once, by hand.
- `scripts/blog-image.mjs` prepares a blog picture.
- `scripts/check-blanks.mjs` is the launcher's list of blanks:

```js
#!/usr/bin/env node
// Lists every blank left in the owner's own pages: a "[SAMPLE: …]" in <folder>/legal/*.md or in <folder>/site.ts.
// usage: node scripts/check-blanks.mjs content
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('Give the folder that holds legal/ and site.ts.');
  process.exit(2);
}
const files = [
  join(root, 'site.ts'),
  ...readdirSync(join(root, 'legal')).filter((name) => name.endsWith('.md')).map((name) => join(root, 'legal', name)),
];
const rows = [];
for (const file of files) {
  readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
    for (const [, blank] of line.matchAll(/\[SAMPLE:[^\]]*\]/g)) rows.push([file, index + 1, blank.trim()]);
  });
}
if (rows.length === 0) {
  console.log('OK. No blank is left.');
} else {
  console.log(`${rows.length} blank${rows.length === 1 ? '' : 's'} left to fill in:\n`);
  for (const [file, line, blank] of rows) console.log(`- ${blank}\n    ${file}:${line}`);
}
process.exit(rows.length === 0 ? 0 : 1);
```
