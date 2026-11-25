# Issue #15: scratch work. Not committed (git ignores `artifacts/`).

`validateContent` has places that report an issue. Issue #15 says 11 of them have no known-bad test.

## What is here

| Path | What it is |
|---|---|
| `mutate.mjs` | The probe. Changes one place in `validate.ts` at a time to report another code, runs test files against each changed version, and says which places no test notices. It finds the issue's 16 places by a piece of the message each reports, so a moved line is followed and not lost. |
| `main/` | A scratch checkout used by the probe. At the end it matched commit `f41f68c` (the fix) file for file, with its own `node_modules` from `npm ci`. |
| `draft/` | A scratch copy of pull request #13's head (`6a15fdb`) with the first draft of the test file. |
| `pr13/` | A scratch copy of pull request #13's head, before it was merged. |
| `from-pr13/` | The probe and tables attached to pull request #13, for comparison only. Their line breaks were lost in download. |
| `run-*/` | Logs and tables of runs. Each has `mutations.md`, and one `.log` and `.json` per changed version. A `check.log` is the whole output of `npm run check`. From `run-final-after` on, `exit-code.txt` holds the probe's exit code. |

## How main moved, and what it did to the lines

`main` was `964df40` at the start. It had no `validate.ts`: pull request #13 was still open.

| `main` | What was merged | Effect on this work |
|---|---|---|
| `6a753f8` | #13, Task 1.3 | The content code is on `main`. The five files have the same blob ids as the PR's head. |
| `3673800` | #20, issue #14 | Text is trimmed first. The place the issue calls line 90 is on 91, and line 94 on 95. The test #20 added guards line 95, so 10 places are unguarded from here on, not 11. |
| `f117a74` | #21, issue #16 | Adds `@types/node`. No effect on the validator or on any test. |
| `a03341f` | #23 | Adds a check for web addresses. `validate.ts` has 17 places now: the 16 the issue names, on new lines, and one more on line 116 with its own tests. |

The issue's places on each version of `validate.ts`:

| Place (as the issue lists it) | PR #13 | from `3673800` | from `a03341f` |
|---|---|---|---|
| 3 (a photo with no description), 11 (a text field that is missing), 13, 14, 15: the five the plan's test guards | 47, 90, 98, 100, 112 | 47, 91, 98, 100, 112 | 61, 105, 112, 114, 128 |
| 1, 2, 4, 5, 6, 7, 8, 9, 10, 16: ten of the eleven | 41, 45, 54, 59, 60, 62, 69, 79, 84, 113 | same | 55, 59, 68, 73, 74, 76, 83, 93, 98, 129 |
| 12 (text that is not text) | 94 | 95 | 109 |

## The runs, and what each showed

"Judge" is the test files the probe ran against each changed version. "`npm run check`" means the whole command was run in each version.

**On `main` as it is. These are the numbers in the pull request.**

| Folder | Code | Judge | What the probe showed |
|---|---|---|---|
| **`run-c72-before/`** | **`main` `a03341f` exactly, without the new file** | `npm run check` | unchanged: exit 0, 88 unit tests, 2 sweep tests. **`npm run check` stays green on 10 of the 16 places**: 55, 59, 68, 73, 74, 76, 83, 93, 98, 129. **Exit 1.** |
| **`run-final-after/`** | **the fix, `f41f68c` on `a03341f`, exactly** | `npm run check` | unchanged: exit 0, 100 unit tests, 2 sweep tests. **goes red on 16 of 16**. For each of the 11 places one new test goes red. **Exit 0.** |
| `run-c72-quick/` | the fix before its last comment change, `c72bb3c` | the four content test files | 16 red, 0 green. Exit 0. Unit tests only. |
| `run-worktree/` | the worktree | vitest's own JSON reports | on `f41f68c`: the plan's test 9 of 9, the new file 12 of 12. On `963614e`: all unit tests 57 of 57. |

**On earlier versions of `main`.**

| Folder | Code | Judge | What the probe showed |
|---|---|---|---|
| `run-plan/` | PR #13's head `6a15fdb` | the plan's 9 tests | 5 red, **11 green**: 41, 45, 54, 59, 60, 62, 69, 79, 84, 94, 113. The issue's list. |
| `run-check/` | PR #13's head | `npm run check` | **stays green on 11** of 16 |
| `run-draft/` | PR #13's head + the draft | the draft alone | 11 red (exactly the 11 places), 5 green |
| `run-both/` | PR #13's head + the draft | plan's test + draft | 16 red, 0 green |
| `run-main-plan/` | `main` `6a753f8` | the plan's 9 tests | 5 red, **11 green** |
| `run-main-check/` | `main` `6a753f8` | `npm run check` | **stays green on 11** of 16 |
| `run-main2-unit/` | `main` `3673800` | plan's test + #20's test | 6 red, **10 green** |
| `run-main2-check/` | `main` `3673800` | `npm run check` | **stays green on 10** of 16 |
| `run-main2-both/` | `main` `3673800` + the draft | plan's test + #20's test + draft | 16 red, 0 green |
| `run-branch-check/` | the fix on `3673800`, `04ba077` | `npm run check` | goes red on 16 of 16. Exit 0. |
| `run-before/` | `main` `f117a74` exactly, without the new file | `npm run check` | **stays green on 10** of 16. Exit 1. |
| `run-after/` | the fix on `f117a74`, `963614e`, exactly | `npm run check` | goes red on 16 of 16. Exit 0. |

## About the tables and the logs

- The `.log` and `.json` files are the raw output of the runs. None was changed.
- The `mutations.md` files are tables the probe wrote. In seven of them one thing was changed by hand after the probe wrote them: `run-before`, `run-after`, `run-branch-check`, `run-both`, `run-main2-unit`, `run-main2-check` and `run-main2-both`. The first version of the probe put vitest's summary into a table cell as it comes, with a `|` in it (`1 failed | 1 passed`), which breaks a Markdown table. In those files the `|` was replaced by a comma, which is what the probe writes now.
- From `a03341f` on, the logs end with two lines of warning from Node, `The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set`. The probe sets both. They are harmless.
- `run-c72-before` was made while a file comparison of mine printed a wrong answer (a mistyped git option). The comparison was made again and was clean. The probe's own table and logs of that run were never in doubt.

## Running the probe

```
node artifacts/15/mutate.mjs <root> <new folder under artifacts/> <test file>...
FULL_CHECK=1    also run the whole of `npm run check` in the unchanged copy and in every changed copy
IN_PLACE=1      (needs FULL_CHECK=1) change the root itself and put the original bytes back. The root must have its own node_modules.
ONLY=41,47      only those lines of validate.ts
```

Exit code 0: every place the issue names is guarded. 1: at least one is not. 2: the probe cannot judge.
The probe refuses to judge unless the unchanged copy passes first, and it refuses if a changed copy does not load. It also refuses if it cannot find all 16 places the issue names.

On PowerShell, set the switches like this: `$env:FULL_CHECK = '1'; $env:IN_PLACE = '1'; node artifacts/15/mutate.mjs ...`.
