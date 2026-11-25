# Issue #15: scratch work. Not committed (git ignores `artifacts/`).

`validateContent` has 16 places that report an issue. Issue #15 says 11 of them have no known-bad test.

## What is here

| Path | What it is |
|---|---|
| `mutate.mjs` | The probe. Changes one place in `validate.ts` at a time to report another code, runs test files against each changed version, and says which places no test notices. |
| `main/` | A scratch checkout used by the probe. At the end it matched commit `963614e` (the fix) file for file, with its own `node_modules` from `npm ci`. |
| `draft/` | A scratch copy of pull request #13's head (`6a15fdb`) with the first draft of the test file. |
| `pr13/` | A scratch copy of pull request #13's head, before it was merged. |
| `from-pr13/` | The probe and tables attached to pull request #13, for comparison only. Their line breaks were lost in download. |
| `run-*/` | Logs and tables of runs. Each has `mutations.md`, and one `.log` and `.json` per changed version. A `check.log` is the whole output of `npm run check`. |

## The runs, and what each showed

"Judge" is the test files the probe ran against each changed version. "`npm run check`" means the whole command was run in each version.

| Folder | Code | Judge | What the probe showed |
|---|---|---|---|
| `run-plan/` | PR #13's head `6a15fdb` | the plan's 9 tests | 5 red, **11 green**: 41, 45, 54, 59, 60, 62, 69, 79, 84, 94, 113. The issue's list. |
| `run-check/` | PR #13's head | `npm run check` | **stays green on 11** of 16 |
| `run-draft/` | PR #13's head + the draft | the draft alone | 11 red (exactly the 11 places), 5 green (the ones the plan's test guards) |
| `run-both/` | PR #13's head + the draft | plan's test + draft | 16 red, 0 green |
| `run-main-plan/` | `main` `6a753f8` (after #13 merged) | the plan's 9 tests | 5 red, **11 green** |
| `run-main-check/` | `main` `6a753f8` | `npm run check` | **stays green on 11** of 16 |
| `run-main2-unit/` | `main` `3673800` (after #20 merged) | plan's test + #20's test | 6 red, **10 green**: 41, 45, 54, 59, 60, 62, 69, 79, 84, 113 |
| `run-main2-check/` | `main` `3673800` | `npm run check` | **stays green on 10** of 16 |
| `run-main2-both/` | `main` `3673800` + the draft | plan's test + #20's test + draft | 16 red, 0 green |
| `run-branch-check/` | the fix before its last rebase, `04ba077` on `3673800` | `npm run check` | **goes red on 16** of 16. Exit 0. |
| **`run-before/`** | **`main` `f117a74` exactly, without the new file** | `npm run check` | **stays green on 10** of 16. **Exit 1.** |
| **`run-after/`** | **the fix, `963614e` on `f117a74`, exactly** | `npm run check` | **goes red on 16** of 16. **Exit 0.** |
| `run-final-quick/` | the fix `963614e`, with the probe as it is now | the three content test files | 16 red, 0 green. Exit 0. |

The "line" numbers are those of `validate.ts` in each run's code. After #20 merged, the place the issue calls line 90 is on line 91, and the one it calls line 94 is on line 95.

One thing in seven `mutations.md` files was changed by hand after the probe wrote them: `run-before`, `run-after`, `run-branch-check`, `run-both`, `run-main2-unit`, `run-main2-check` and `run-main2-both`. The first version of the probe put vitest's summary into a table cell as it comes, with a `|` in it (`1 failed | 1 passed`), which breaks a Markdown table. In those files the `|` was replaced by a comma, which is what the probe writes now. No `.log` or `.json` was changed.

## What changed while this was being measured

`main` moved four times:

- `964df40` at the start. It had no `validate.ts`: pull request #13 was still open.
- `6a753f8`: #13 merged (21:03 UTC). The five files have the same blob ids as the PR's head.
- `3673800`: #20 merged (21:27 UTC), the fix for issue #14. Its new test guards the line-95 place, text that is not text. So from then on 10 places had no known-bad test, not 11.
- `f117a74`: #21 merged, the fix for issue #16. It adds `@types/node`. It does not touch the validator or any test.

## Running the probe

```
node artifacts/15/mutate.mjs <root> <new folder under artifacts/> <test file>...
FULL_CHECK=1    also run the whole of `npm run check` in the unchanged copy and in every changed copy
IN_PLACE=1      (needs FULL_CHECK=1) change the root itself and put the original bytes back. The root must have its own node_modules.
ONLY=41,47      only those lines of validate.ts
```

Exit code 0: every place is guarded. 1: at least one place is not. 2: the probe cannot judge.
The probe refuses to judge unless the unchanged copy passes first, and it refuses if a changed copy does not load.

On PowerShell, set the switches like this: `$env:FULL_CHECK = '1'; $env:IN_PLACE = '1'; node artifacts/15/mutate.mjs ...`.
