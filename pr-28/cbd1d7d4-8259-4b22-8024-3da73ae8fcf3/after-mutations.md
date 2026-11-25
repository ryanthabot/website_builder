# Every place that reports an issue, changed one at a time

validate.ts has 16 places that report an issue. Each copy changes one of them to report another code, so the validator still runs and still reports something, only with the wrong code.
The place numbers are those of issue #15. Some are not on the line the issue names: place 11 is on line 91, not 90; place 12 is on line 95, not 94.

Tests run against each copy: `tests/unit/content.test.ts`, `tests/unit/content-only-spaces.test.ts`, `tests/unit/content-known-bad.test.ts`.

- The tests go red on **16 of 16** changed copies.
- The tests stay green on **0 of 16**: none.
- The whole of `npm run check` goes red on **16 of 16** changed copies.
- The whole of `npm run check` stays green on **0 of 16**: none.

| Place | Line in the issue | Line here | Reports | Changed to | The tests | Vitest | `npm run check` |
|---|---|---|---|---|---|---|---|
| 1 | 41 | 41 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 2 | 45 | 45 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 3 | 47 | 47 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 4 | 54 | 54 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 5 | 59 | 59 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 6 | 60 | 60 | `TOO_LONG` | `TOO_MANY` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 7 | 62 | 62 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 8 | 69 | 69 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 9 | 79 | 79 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 10 | 84 | 84 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 11 | 90 | 91 | `REQUIRED` | `TOO_LONG` | go red | 2 failed, 1 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 12 | 94 | 95 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 2 failed, 1 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 13 | 98 | 98 | `TOO_LONG` | `TOO_MANY` | go red | 2 failed, 1 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 14 | 100 | 100 | `EXAMPLE_FACT` | `REQUIRED` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 15 | 112 | 112 | `TOO_FEW` | `BAD_FORMAT` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 16 | 113 | 113 | `TOO_MANY` | `TOO_FEW` | go red | 1 failed, 2 passed (3) | **goes red** (exit 1, after check, typecheck, lint, test) |

## The tests that go red, per changed copy

- Place 1, line 41 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a photo that is required and missing: REQUIRED at trust:logos.0
- Place 2, line 45 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a photo with no picture behind it: REQUIRED at offers:items.0.photo
- Place 3, line 47 (`REQUIRED` -> `TOO_LONG`):
  - validateContent needs a description on every photo
- Place 4, line 54 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a button that is required and missing: REQUIRED at hero:primaryButton
- Place 5, line 59 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a button with no words on it: REQUIRED at cta:button
- Place 6, line 60 (`TOO_LONG` -> `TOO_MANY`):
  - validateContent on known-bad content reports more than 24 characters on a button: TOO_LONG at cta:button
- Place 7, line 62 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports a button that points nowhere: BAD_FORMAT at cta:button
- Place 8, line 69 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a price that is required and missing: REQUIRED at pricing:plans.0.price
- Place 9, line 79 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports a price that is not a number: BAD_FORMAT at offers:items.0.price
- Place 10, line 84 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports an icon that is not a name: BAD_FORMAT at trust:badges.0.icon
- Place 11, line 91 (`REQUIRED` -> `TOO_LONG`):
  - a required text field that holds only spaces is the business name: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is a section heading: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is a required answer: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is the hero headline: it is reported as needed, and that blocks sending
  - validateContent flags a required field that is empty, and that blocks sending
- Place 12, line 95 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports text that is not text: BAD_FORMAT at faq:items.1.answer
  - everything else is as it was a field that is not text is still reported as not text
- Place 13, line 98 (`TOO_LONG` -> `TOO_MANY`):
  - everything else is as it was one character too many is still too long
  - validateContent flags text that is too long
- Place 14, line 100 (`EXAMPLE_FACT` -> `REQUIRED`):
  - validateContent never treats an example of a fact as content
- Place 15, line 112 (`TOO_FEW` -> `BAD_FORMAT`):
  - validateContent flags a list that is shorter than its minimum
- Place 16, line 113 (`TOO_MANY` -> `TOO_FEW`):
  - validateContent on known-bad content reports too many items: TOO_MANY at faq:items
