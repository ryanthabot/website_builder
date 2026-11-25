# The changes made for the type check and the lint, each given something wrong

Each copy is the committed files with one change. The first row shows the copies pass before anything is changed.

| Copy | Check | Result |
|---|---|---|
| The committed files, unchanged | `tsc and eslint` | tsc exit 0, 0 errors. eslint exit 0, 0 problems. |
| The `offers` helper of the test is given a number, on the plan's line 818 | `tsc` | exit 2. 1 error: TS2322 at tests/unit/content.test.ts(31,28). |
| `validate.ts` line 26 (plan line 7166) as the plan writes it, without `!` | `tsc` | exit 2. 1 error: TS2538 at src/site/spec/validate.ts(26,51). |
| `schema.ts` with the plan's line 6918 put back | `eslint` | exit 1. 1 problem: 45:7 error 'button' is assigned a value but never used. Allowed unused vars must match /^_/u @typescript-eslint/no-unused-vars. |
