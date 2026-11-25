# Every place that reports an issue, changed one at a time

validate.ts has 16 places that report an issue. Each copy changes one of them to report another code, so the validator still runs and still reports something, only with the wrong code.

Tests run against each copy: `tests/unit/content.test.ts`.

- The tests go red on **5 of 16** changed copies.
- The tests stay green on **11 of 16**: 41, 45, 54, 59, 60, 62, 69, 79, 84, 94, 113.
- The whole of `npm run check` goes red on **5 of 16** changed copies.
- The whole of `npm run check` stays green on **11 of 16**: 41, 45, 54, 59, 60, 62, 69, 79, 84, 94, 113.

| Place | validate.ts line | Reports | Changed to | The tests | Vitest | `npm run check` |
|---|---|---|---|---|---|---|
| 1 | 41 | `REQUIRED` | `TOO_LONG` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 2 | 45 | `REQUIRED` | `TOO_LONG` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 3 | 47 | `REQUIRED` | `TOO_LONG` | go red | 1 failed (1) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 4 | 54 | `REQUIRED` | `TOO_LONG` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 5 | 59 | `REQUIRED` | `TOO_LONG` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 6 | 60 | `TOO_LONG` | `TOO_MANY` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 7 | 62 | `BAD_FORMAT` | `EXAMPLE_FACT` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 8 | 69 | `REQUIRED` | `TOO_LONG` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 9 | 79 | `BAD_FORMAT` | `EXAMPLE_FACT` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 10 | 84 | `BAD_FORMAT` | `EXAMPLE_FACT` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 11 | 90 | `REQUIRED` | `TOO_LONG` | go red | 1 failed (1) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 12 | 94 | `BAD_FORMAT` | `EXAMPLE_FACT` | **stay green** | 1 passed (1) | **stays green** (exit 0) |
| 13 | 98 | `TOO_LONG` | `TOO_MANY` | go red | 1 failed (1) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 14 | 100 | `EXAMPLE_FACT` | `REQUIRED` | go red | 1 failed (1) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 15 | 112 | `TOO_FEW` | `BAD_FORMAT` | go red | 1 failed (1) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 16 | 113 | `TOO_MANY` | `TOO_FEW` | **stay green** | 1 passed (1) | **stays green** (exit 0) |

## The tests that go red, per changed copy

- Line 47 (`REQUIRED` -> `TOO_LONG`):
  - validateContent needs a description on every photo
- Line 90 (`REQUIRED` -> `TOO_LONG`):
  - validateContent flags a required field that is empty, and that blocks sending
- Line 98 (`TOO_LONG` -> `TOO_MANY`):
  - validateContent flags text that is too long
- Line 100 (`EXAMPLE_FACT` -> `REQUIRED`):
  - validateContent never treats an example of a fact as content
- Line 112 (`TOO_FEW` -> `BAD_FORMAT`):
  - validateContent flags a list that is shorter than its minimum
