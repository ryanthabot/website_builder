# Issue #24, the reproduction

`plan.md` at `ac02ff8` (= `origin/main`, 26 November 2026). vitest 5.1.1, TypeScript 6.0.3, Node 24.21.0, Python 3.14.0.
Nothing is fixed here. `plan.md`, `vision.md` and the kit are not touched. Line numbers are those of `plan.md` at `ac02ff8`.

## How it was run

- `node artifacts/issue-24/run.mjs <scenario>` builds `artifacts/issue-24/copy-<scenario>/` from `plan.md`, a section by its
  heading and a block by the line above it. Tasks 1.1 to 1.5 are the real files of `main`. Tasks 1.6 to 1.12 are the plan's
  own blocks, plus Task 1.6's three packages and what its two scripts and Task 1.11's script make. It then runs what Task
  1.11 Step 6 and Task 1.12 Step 4 say: `npx vitest run tests/generated`, and `npx tsc --noEmit`.
- `node artifacts/issue-24/probe.mjs` reads the site the generator makes and runs the kit's `check_site.py` on it.
- Three scenarios. Each puts right by hand, in the scratch copy alone, one more thing, to see what is behind it:

| Scenario | Put right by hand, in the copy | `npx vitest run tests/generated` | `npx tsc --noEmit` |
|---|---|---|---|
| `plan` | the 16 placeholder files only (A7) | **0 of 59 pass**, 58 fail, 1 skipped | exit 2, **5 errors** (C) |
| `noimport` | + A1, A2 | 33 of 77 pass, 43 fail, 1 skipped | exit 2, 2 errors |
| `worked` | + A3 | **61 of 77 pass, 15 fail**, 1 skipped | exit 2, 2 errors |

The skipped test is `NOT RUN: Python is missing on this machine`, which is skipped because Python is there. The plan promises
`18 tests in project.test.ts and 30 in worker.test.ts` (Task 1.11 Step 6) and `28 tests` for Task 1.12. The files hold 18, 30
and 29 (`checks.test.ts` has one more than Step 4 counts: the `NOT RUN` test).

In `plan`, `project.test.ts` runs 0 tests, as the issue says. `worker.test.ts` runs 30 and all 30 fail in `beforeEach`.
`checks.test.ts` runs 28 and 28 fail.

## A. What the run shows wrong in the plan's own code

**A1. `generateProject` throws on every design.** `plan.md` line 11975 (G.2) calls `imagePaths.filter(...)`, and line 11854
makes `imagePaths` a `Set`. Every test that generates a site fails with `TypeError: imagePaths.filter is not a function`
(`src/site/generator/project.ts:301:95`). This is fault 1 of the issue. TypeScript says the same: line 11975, `TS2339:
Property 'filter' does not exist on type 'Set<string>'`, and `TS7006`.

**A2. `public/styles.css` is an array, not a file.** Line 11937 gives `buildExportStyles(design, theme.id)` to the file as it
is, and that function returns `string[]` (F.5, line 11607). TypeScript: line 11937, `TS2322: Type 'string[]' is not
assignable to type 'string | Uint8Array'`. At run time `writeProject` (the plan's helper, line 2558) throws on it (`The
"data" argument must be ... Received an instance of Array`), so `beforeAll` of `project.test.ts` fails and its 18 tests are
skipped; `textOf` and every reader of the file fail the same way.

**A3. Every Worker test fails before running.** Line 2568 (`tests/helpers/project.ts`) loads the Worker through `new
Function('url', 'return import(url)')`. Under vitest that is `TypeError: A dynamic import callback was not specified`, in
`beforeEach`, for all 30 tests (`worker.test.ts`, line 2954). This is fault 2 of the issue. With the generator put right
(A1, A2) and this line as the plan gives it: 0 of 30 Worker tests pass.

**A4. The favicon takes a role that does not exist.** Line 11954 fills `fill="${roles.onAction}"`. The role is `on-action`
(C.2), and G.2's own `notFoundColours` (line 11818) reads `roles['on-action']`. TypeScript: line 11954, `TS2551: Property
'onAction' does not exist on type 'Roles'`. The file is written with `fill="undefined"`.

**A5. A line of Task 1.16 does not type-check.** Line 11840, `const tools: ActiveTool[] = (input.tools ?? []).map(...)`.
Under `noUncheckedIndexedAccess`, `CONSENT_TOOLS[setting.id]` may be undefined, so the spread is all-optional. TypeScript:
line 11840, `TS2322: Type '{ account: string; id?: ... }[]' is not assignable to type 'ActiveTool[]'`.

**A6. The generator imports files that Task 1.11 may not make.** Lines 11684 and 11686 import `../consent/banner` (and so
`./tools`) and `./legal`; line 11940 calls `legalPages` unless `input.legal === false`. Those files are Task 1.15's (N.1,
N.2, M.1, M.2). This is the fault noted on the issue at 22:35 UTC. It is not counted in the table: to run anything at all,
the copy stands in the plan's own code for those four files, plus `renderSubPage` (F.1 says in a sentence what Task 1.15
adds) and `blank` (N.2, line 13501, names it and defines it nowhere: TypeScript reports `TS2304: Cannot find name 'blank'`
at line 13386. That file is Task 1.15's).

**A7. `scripts/make-placeholders.mjs` of Task 1.11 Step 4 stops with an error.** `node scripts/make-placeholders.mjs` exits 1:
`TypeError: Cannot read properties of null (reading '1')` at its line 52 (line 3423 of the plan), on the kit's
`owner-avatar.webp`. Step 4 expects `Recorded 16 placeholders.` (line 3431). `placeholders.json` is never written. And the
files it does leave are not the ones the generator reads: line 3391 copies the kit's `service-1-480.webp` as
`placeholder-card-service-1-480.webp.webp` and `hero-m-640.webp` as `placeholder-hero-phone-hero-m-640.webp.webp`. Of the
16 names G.2 reads (lines 11846 to 11850, `placeholder-<shape>-<width>.webp` for every width of E.1), 6 are missing:
`placeholder-hero-phone-{640,750,960}.webp`, `placeholder-card-{480,720}.webp`, `placeholder-avatar-160.webp`. Without
them the generator stops at its first `assets.read`. Every scenario above puts those 16 files there by hand.

## B. The 15 tests that fail in `worked`, each with its line and its cause

The four workarounds of `worked` are A1, A2, A3 and the files of A7. The causes below are what is left.

### `tests/generated/worker.test.ts` (2 of 30)

| Line | Test | Cause |
|---|---|---|
| 3180 | answers 404 to an unknown API path, and a page to an unknown page | expects `isn’t here` (U+2019). The kit's own 404 page has `isn't here` with a straight apostrophe, and Appendix H row 9 (line 12195) joins the page "from three pieces of the kit's own text". The kit is never modified, so the test can never pass as it is written. |
| 3229 | shows the business's name as text on the page for an address that is not there | the same line, `isn’t here`. |

With a port of the Worker written from the table of Appendix H, the other 28 Worker tests pass.

### `tests/generated/project.test.ts` (4 of 18)

| Line | Test | Cause |
|---|---|---|
| 2649 | writes exactly the files of Appendix G.1 | the download has 31 files and the test lists 26. G.2 ships the four legal pages unless `legal` is `false` (lines 11940, 11635), and the default wording has a logo (B.2 line 8349, filled by B.5) for which `projectInput()` gives no rendition, so `public/images/placeholder-avatar-160.webp` is shipped too. |
| 2761 | ships the theme's two fonts with their licences | the stylesheet asks for `fonts/fraunces-latin-wght-normal.woff2` (D.2, line 9689) and the download ships `fonts/fraunces/fraunces-latin-wght-normal.woff2`. This is the fonts fault of the issue. Issue #56 and PR #57 correct line 9689. The kit's own check fails on it too (below). |
| 2769 | has one h1, working in-page links, alt text on every image and a label on every field | three footer links go to `#offers`, and the design has no offers section. B.2 gives `links.*.target` the example `#offers` (line 8546) and B.5 fills the footer's links with it. The kit's own check says the same: `in-page links with no target: #offers, #offers, #offers`. |
| 2823 | writes the three guides from the handover details | expects `version 3`. G.5 (line 12148) says `Version {{version}}`, and a guide written from that sentence holds `Version 3`. |

### `tests/generated/checks.test.ts` (9 of 28 that run)

| Line | Test | Cause |
|---|---|---|
| 3529 | the structure check reports a module script loaded the wrong way | the fault (line 3498, `kit: true`) takes `type="module"` off the page's script. K.1 (line 12483) and the kit's script (lines 110 to 114 of `check_site.py`) report it only when that script uses `import` or `export`. The generated `public/script.js` has neither, so a port of the rule reports nothing. The issue says the check misses two planted faults; this is one that a port of the rule cannot report. |
| 3530 | the structure check reports an email address that is not an address | the `config` kind is reported, and the test also asks that `errors` is empty. It is not, for the causes of the next row. |
| 3535 | reports nothing structural on an untouched generated site | 18 errors: `MISSING_FILE` 10 (the fonts of the row above, two a page), `DANGLING_LINK` 3 (`#offers`), `LEGAL_PAGE_MISSING` 4 and `UNUSED_FILE` 1. |
| 3540 | lists samples, placeholders and unset settings as things to fix, not as errors | 15 errors on the `min` site: the fonts and the same legal-page rows. |
| 3541 | (the same test, its second assertion) | expects exactly `sample`, `placeholder` and `config`. K.1 (line 12508) adds a fourth kind, `description`, and the `min` wording has no line of 70 to 160 characters, so a port with K.1's rows gives four kinds. |
| 3551 | the kit's own structure check passes on an untouched generated site | the kit reports two things: `in-page links with no target: #offers, #offers, #offers` and `files referenced but missing: fonts/fraunces-latin-wght-normal.woff2, fonts/inter-latin-wght-normal.woff2`. |
| 3612, 3630, 3655, 3667 | four `check-site.mjs` tests that expect exit 0 | `check-site.mjs` exits 1 on a site made from `projectInput()`, and lists one thing: `a placeholder photo`, `public/images/placeholder-avatar-160.webp`, the logo of the default wording (line 2649 above). |

The other planted faults are reported: 16 of the 18 `reports ...` tests pass, with `HEADING_SKIPPED` and `BAD_WORKER_NAME`
among them.

**One test passes for the wrong reason.** `fails on every fault it covers` (line 3555) passes, because the untouched site
already fails the kit's check. With the fonts and the three footer links put right by hand, the kit's check prints `OK` on
the untouched site, and it prints `OK` on the site with the module-script fault planted too. So once line 9689 and line
8546 are corrected, that test fails on the fault of line 3498.

**What the kit's check says, run by hand.** On the untouched site: 2 problems, the two above. With the font paths of the
stylesheet and of the preload links, and the three footer links, put right by hand: `OK`. On the `min` site, with the font
paths put right: `OK`.

## C. Type errors in files the plan gives

As the plan is (`plan` and `noimport`): 5.

| Line of `plan.md` | Code | What |
|---|---|---|
| 11840 | TS2322 | A5 |
| 11937 | TS2322 | A2 |
| 11954 | TS2551 | A4 |
| 11975 | TS2339 | A1 |
| 11975 | TS7006 | A1 (`p` has no type once `filter` is not found) |

With A1 and A2 put right (`worked`): 2, at lines 11840 and 11954.

One more, in a file of Task 1.15 that the generator imports: line 13386, `TS2304: Cannot find name 'blank'` (A6).

## D. What stands in, and what was not run

The plan gives no code for these, and each was written as its words say, under `artifacts/issue-24/stand-ins/`:

- `src/site/check/structure.ts`: ported rule for rule from the kit's `check_site.py`, plus the rows of K.1. It is one port.
  A second builder's port may differ in the rows K.1 gives in one line.
- The Worker: `index.js.template` from the kit's `src/index.js` and the table of Appendix H; `inquiry.js` and the emails
  from `tests/unit/plan-appendix-h-worker.ts`; `emails.ts` (G.6), `fillHandoff`, `photos.ts`, `placeholders/index.ts`
  and the three guides (G.5) from their prose.
- `renderDocument` from F.4's shape and the reference of `tests/unit/plan-reference-render-document.ts`.
- The five layouts of Task 1.9 (`tests/unit/plan-reference-layouts.ts`).

Two things in the runs above are the stand-ins' and not the plan's. The legal pages' addresses do not start with `../`
(Task 1.15 adds that to `renderDocument`), which is the `MISSING_FILE` left on the four legal pages after the fix-up. And
the footer of the reference layouts shows no legal links (Task 1.15 adds them), which is `LEGAL_PAGE_MISSING`.

Not run: `npm run lint` and the sweep, which the issue does not ask for. No unit test of Tasks 1.6 to 1.10 was run. The
lint of the plan's `eslint.config.js` on the stand-ins was not run.
