Fixes #51.

**Verdict.** The fix is in, and `npm run check` exits 0 on this branch with today's `main` (18012de) merged in: types, lint, 54 test files with 945 passed and 6 skipped, sweep 2 passed. The scope is the five plan tests the issue names, as the comment of 02:30 UTC on #51 settles. Every other test under `tests/unit` that still opens `plan.md` itself is named in the guard as a known file, so a new one is caught and named.

`main` was merged into this branch, not rebased onto it, and the branch is pushed without force.

## What changed

**1. One reader.** `tests/unit/plan-read.ts` is the only file that opens `plan.md` for the five plan tests. Their private copies of "open the plan, find a heading, find its fenced blocks" are gone; each imports the reader:
- `plan-tasks-1-6-to-1-9.test.ts`, `plan-tasks-1-2-to-1-5.test.ts`, `plan-before-task-1-6.test.ts`, `plan-appendix-b.test.ts`, `plan-task-4-3-server-checks.test.ts`.
- The reader gained what they needed and it lacked: the first block of a language under a heading (`firstBlock`, `blocksIn`).
- Two copies (`plan-appendix-b`, `plan-task-4-3`) knew a fence written with backticks only. They now read a fence of tildes too, as the reader does.

**2. The reader no longer takes a heading inside a fenced block for a heading.** Before, a section ended at such a line, and the blocks after it were misread or thrown away. In today's `plan.md` no line inside a block looks like a heading, so no test was passing wrongly. The hole is closed before a plan edit hits it.

**3. Task 1.9's contract test renders every wording.** "writes no link to a section by hand" rendered `'default'` and `'min'` while its comment said every wording. It now renders the five sizes B.5 gives: `long`, `many` and `special` too.

**4. Three counts say what a run shows** (lines below).

**5. The three `fixtures.ts` tests stay, in `plan-appendix-b.test.ts`.** They are the addition the comment of 02:40 UTC on #51 asks for. That is why the five report 86 passed and 1 skipped, against 84 on `main`: no test was lost, and those three are the addition. Until `src/site/spec/fixtures.ts` exists, its comparison is reported `NOT RUN` beside a skipped test; from the day it exists it is compared line for line; and on a scratch copy with the file present and one line changed, the comparison fails and names the line.

## The guard, and the files it names

- The guard is in `tests/unit/plan-read.test.ts`, under "one reader of plan.md, beside the known files that still open plan.md themselves".
- It fails only for a file under `tests/unit` that opens `plan.md` itself and is neither the reader nor on this list of known files that still do:
  - On `main`, seven, found by one search on the merged tree: `card-on-dark-band`, `eyebrow-colour`, `field-hint`, `focus-ring-colour`, `intro-figure-label-colour`, `parts-stylesheet-is-the-plan`, `plan-task-1-11-typed-values`.
  - In open pull requests, two: `plan-tasks-1-11-to-1-12` (#134) and `plan-tasks-1-15-and-1-16` (#129).
- `plan-task-1-13.test.ts` is not on the list. On today's `main` it reads through the reader: `const PLAN = readPlan();`, its line 52.
- Proven to fail: in a scratch copy of `tests/unit` with the old line added back to `plan-before-task-1-6.test.ts`, the guard fails and names the file. The untouched copy passes.

## The reader's known-bad: the rule, and the line that fails

**The rule taken out**, in a scratch copy of `tests/unit/plan-read.ts`: a heading inside a fenced block is not a heading. `!inside[i] &&` is removed from both lines of `section`.

The reader, lines 47 and 49:
```
const at = plan.findIndex((line, i) => !inside[i] && heading.test(line));
const end = plan.findIndex((line, i) => i > at && !inside[i] && levelOf(line) >= levelOf(plan[at]!));
```
The scratch copy:
```
const at = plan.findIndex((line, i) => heading.test(line));
const end = plan.findIndex((line, i) => i > at && levelOf(line) >= levelOf(plan[at]!));
```
The run, `node node_modules/vitest/vitest.mjs run --root artifacts/issue-51/scratch tests/unit/plan-read.test.ts -t "small document"`, gives 5 failed, 2 passed, 2 skipped (9). The line that fails first, as the run prints it:
````
FAIL  tests/unit/plan-read.test.ts > the reader of plan.md, on a small document > does not take a heading inside a fenced block for a heading: a section runs on to the next heading outside a block
AssertionError: expected '```md' to be '```'
````
The other four that fail:
- finds a heading outside a block, and not the one inside it: `expected 8 to be 10`
- ends a block at its closing fence when a heading follows at once: `A code block of plan.md is not closed: ```md.`
- names the file above a block: `A code block of plan.md is not closed: ```.`
- gives the first block of a language under a heading.

The two that pass do not depend on the rule: a fence made of tildes, and a block with no language.

## Lines replaced

In `plan.md`, three lines, all in Task 1.9, found by their text:
- `-    const written = (page: Design, type: SectionType, size: 'default' | 'min'): string =>`
  `+    const written = (page: Design, type: SectionType, size: 'default' | 'long' | 'min' | 'many' | 'special'): string =>`
- `-      (['default', 'min'] as const).flatMap((size) => {`
  `+      (['default', 'long', 'min', 'many', 'special'] as const).flatMap((size) => {`
- `-Expected: PASS, 51 tests: eight for each of the six layouts, and two for the set: one that shows a layout is given the whole design, and one that shows no link to a section is written by hand.`
  `+Expected: PASS, 51 tests: eight for each of the six layouts, and three for the set: one that shows the catalog lists the six layouts, one that shows a layout is given the whole design, and one that shows no link to a section is written by hand.`

In `tests/unit/plan-tasks-1-6-to-1-9.test.ts`, one comment:
- `-/** What the last step of a task says. Task 1.6: "Expected: PASS, 14 tests." Task 1.9: "Expected: PASS, 50 tests: …". */`
  `+/** What the last step of a task says. Task 1.6: "Expected: PASS, 17 tests." Task 1.9: "Expected: PASS, 51 tests: …". */`

The issue said 15 tests for Task 1.6. The plan says 17 there now; a run shows 17 of 17.

## Test results

Windows, Node 24.21.0, vitest 5.1.1, TypeScript 6.0.3. The runs below are on this branch with `main` at 18012de merged in, at head 2005a5a, unless a line says otherwise.

**The reproduction, before and after.** `node node_modules/vitest/vitest.mjs run tests/unit/plan-read.test.ts tests/unit/plan-task-1-9-wordings.test.ts`
- Before the fix, on `main` at ac02ff8 plus the two new files: 2 files failed. 8 failed, 2 passed (10).
- After the fix: 2 files passed. 12 passed (12). Two tests were added on the way: the first block of a language, and the guard of the known files.

**The five plan tests, before and after.** `node node_modules/vitest/vitest.mjs run <the five files> --reporter=verbose`. Passing tests in each:

| File | `main` | This branch |
|---|---|---|
| `plan-appendix-b.test.ts` | 5 | 8, and 1 skipped |
| `plan-before-task-1-6.test.ts` | 8 | 8 |
| `plan-task-4-3-server-checks.test.ts` | 29 | 29 |
| `plan-tasks-1-2-to-1-5.test.ts` | 6 | 6 |
| `plan-tasks-1-6-to-1-9.test.ts` | 36 | 36 |
| All five | 84 passed, 114.21 s | 86 passed, 1 skipped |

The three more in `plan-appendix-b.test.ts` are the addition the comment of 02:40 UTC asks for (point 5 above).

**Each still fails on the faults it plants.** These pass on the branch: `report every fault, and each by the check that owns it` (25 faults); the five tests with the old lines of `NavLinks`, of `font` and of the navigation label put back, among them `and the plan's own contract test of Task 1.9 reports the link written by hand`; `report a test that disagrees with the code, and a type error`; the eight tests of Task 4.3 with one thing taken out; `report the button helper when it is put back into B.2`; `reports the file, and names the line`.

**The harness's own numbers, on the branch:** Task 1.6: 17 of 17 pass, the plan promises 17. Task 1.9: 51 of 51, promises 51. With the old lines of `NavLinks` put back: the plan's own contract test of Task 1.9: 50 of 51, on `expected 'header-1, default: href="#faq"' to be undefined`.

**The reader is proven to fail.** Above, under "The reader's known-bad": 5 failed, 2 passed, 2 skipped (9).

**The guard is proven to fail.** In a scratch copy of `tests/unit` (`artifacts/issue-51/scratch-guard`) with the old line `const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);` added back to `plan-before-task-1-6.test.ts`:
````
FAIL  tests/unit/plan-read.test.ts > one reader of plan.md, beside the known files that still open plan.md themselves > names a file under tests/unit that opens plan.md itself and is neither the reader nor one of the known files that still do
AssertionError: expected [ 'plan-before-task-1-6.test.ts' ] to deeply equal []
````
The untouched copy passes the two tests of the guard.

**Types and lint.** `tsc --noEmit`: 0 errors. `eslint .`: 0 problems.

**`npm run check`: exit 0.**
- `npm run typecheck`: pass. `npm run lint`: pass.
- `npm run test`: 54 files passed. 945 passed, 6 skipped (951). 154.09 s.
- `npm run test:sweep`: 2 passed.

An earlier round of this pull request had three local runs that were not green: typecheck and lint passed, and the unit tests failed on timeouts and a Windows file lock that moved between heavy tests. Other sessions were running their own checks on the machine at the time. The run above, made with the machine quiet, is green, as the reviewer's own run was.

**Not run:** nothing was looked at in a browser, because nothing visible changed. The two footer faults of the reproduction were not planted again in this round; their run is in the evidence of the first round, and the harness's own known-bad (the old lines of `NavLinks` put back) was run again here.

## Found and left alone

- **Seven other test files on `main` still open `plan.md` their own way.** All came after the issue, and the comment of 02:30 UTC leaves them for a later issue. They are the known files the guard names.
- **Every reader ends a section at the next heading of the same or deeper level**, while its comment says "same or higher". On `plan.md`, 36 of 155 sections end elsewhere than by the stated rule (19 early, 17 running on past it). Not changed here: fixing it moves what the 21 files that import the reader read. It wants its own issue.

## Assumptions

- The reader is the existing `plan-read.ts`, not a new `plan-reader.ts`, as the comment of 02:30 UTC asks.
- `special` is rendered as well as `long` and `many`, because B.5 gives five sizes and the comment says every wording.
- The harness comment keeps its two examples, with numbers that are true now, and a test holds them to the plan.
- The wording test now reads the plan's list of sizes without regard to their order, as the reviewer noted it should.

`git diff --stat main -- vision.md "Website Redesign Kit"` prints nothing.
