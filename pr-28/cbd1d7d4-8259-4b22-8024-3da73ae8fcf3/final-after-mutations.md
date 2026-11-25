# Every place that reports an issue, changed one at a time

validate.ts has 17 places that report an issue: the 16 issue #15 names and 1 more it does not (line 116). Each copy changes one of them to report another code, so the validator still runs and still reports something, only with the wrong code.
The place numbers are those of issue #15. Some are not on the line the issue names: place 1 is on line 55, not 41; place 2 is on line 59, not 45; place 3 is on line 61, not 47; place 4 is on line 68, not 54; place 5 is on line 73, not 59; place 6 is on line 74, not 60; place 7 is on line 76, not 62; place 8 is on line 83, not 69; place 9 is on line 93, not 79; place 10 is on line 98, not 84; place 11 is on line 105, not 90; place 12 is on line 109, not 94; place 13 is on line 112, not 98; place 14 is on line 114, not 100; place 15 is on line 128, not 112; place 16 is on line 129, not 113.

Tests run against each copy: `tests/unit/content.test.ts`, `tests/unit/content-only-spaces.test.ts`, `tests/unit/content-web-addresses.test.ts`, `tests/unit/content-known-bad.test.ts`.

- The tests go red on **16 of 16** places the issue names.
- The tests stay green on **0 of 16**: none.
- The whole of `npm run check` goes red on **16 of 16**.
- The whole of `npm run check` stays green on **0 of 16**: none.

| Place | Line in the issue | Line here | Reports | Changed to | The tests | Vitest | `npm run check` |
|---|---|---|---|---|---|---|---|
| 1 | 41 | 55 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 2 | 45 | 59 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 3 | 47 | 61 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 4 | 54 | 68 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 5 | 59 | 73 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 6 | 60 | 74 | `TOO_LONG` | `TOO_MANY` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 7 | 62 | 76 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 8 | 69 | 83 | `REQUIRED` | `TOO_LONG` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 9 | 79 | 93 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 10 | 84 | 98 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 11 | 90 | 105 | `REQUIRED` | `TOO_LONG` | go red | 3 failed, 1 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 12 | 94 | 109 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 3 failed, 1 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 13 | 98 | 112 | `TOO_LONG` | `TOO_MANY` | go red | 3 failed, 1 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 14 | 100 | 114 | `EXAMPLE_FACT` | `REQUIRED` | go red | 2 failed, 2 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| not named | — | 116 | `BAD_FORMAT` | `EXAMPLE_FACT` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 15 | 112 | 128 | `TOO_FEW` | `BAD_FORMAT` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |
| 16 | 113 | 129 | `TOO_MANY` | `TOO_FEW` | go red | 1 failed, 3 passed (4) | **goes red** (exit 1, after check, typecheck, lint, test) |

## The tests that go red, per changed copy

- Place 1, line 55 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a photo that is required and missing: REQUIRED at trust:logos.0
- Place 2, line 59 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a photo with no picture behind it: REQUIRED at offers:items.0.photo
- Place 3, line 61 (`REQUIRED` -> `TOO_LONG`):
  - validateContent needs a description on every photo
- Place 4, line 68 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a button that is required and missing: REQUIRED at hero:primaryButton
- Place 5, line 73 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a button with no words on it: REQUIRED at cta:button
- Place 6, line 74 (`TOO_LONG` -> `TOO_MANY`):
  - validateContent on known-bad content reports more than 24 characters on a button: TOO_LONG at cta:button
- Place 7, line 76 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports a button that points nowhere: BAD_FORMAT at cta:button
- Place 8, line 83 (`REQUIRED` -> `TOO_LONG`):
  - validateContent on known-bad content reports a price that is required and missing: REQUIRED at pricing:plans.0.price
- Place 9, line 93 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports a price that is not a number: BAD_FORMAT at offers:items.0.price
- Place 10, line 98 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports an icon that is not a name: BAD_FORMAT at trust:badges.0.icon
- Place 11, line 105 (`REQUIRED` -> `TOO_LONG`):
  - a required text field that holds only spaces is the business name: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is a section heading: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is a required answer: it is reported as needed, and that blocks sending
  - a required text field that holds only spaces is the hero headline: it is reported as needed, and that blocks sending
  - everything else is as it was a required address that is empty, or holds only spaces, is still reported as needed
  - validateContent flags a required field that is empty, and that blocks sending
- Place 12, line 109 (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - validateContent on known-bad content reports text that is not text: BAD_FORMAT at faq:items.1.answer
  - everything else is as it was a field that is not text is still reported as not text
  - everything else is as it was a value that is not text is still reported as not text
- Place 13, line 112 (`TOO_LONG` -> `TOO_MANY`):
  - everything else is as it was one character too many is still too long
  - everything else is as it was an address as long as the limit allows is accepted, and one character more is still too long
  - validateContent flags text that is too long
- Place 14, line 114 (`EXAMPLE_FACT` -> `REQUIRED`):
  - everything else is as it was the hint is still reported as the hint, and as nothing else
  - validateContent never treats an example of a fact as content
- Line 116 (not named) (`BAD_FORMAT` -> `EXAMPLE_FACT`):
  - the address in a social link refuses a script address, "javascript:alert(1)": it is reported at its own path, and that blocks sending
  - the address in a social link refuses a data address, "data:text/html,x": it is reported at its own path, and that blocks sending
  - the address in a social link refuses a script address in another scheme, "vbscript:x": it is reported at its own path, and that blocks sending
  - the address in a social link refuses an address with no scheme, "//example.com": it is reported at its own path, and that blocks sending
  - the address in a social link refuses a bare word, "example.com": it is reported at its own path, and that blocks sending
  - the address in the link to the reviews refuses a script address, "javascript:alert(1)": it is reported at its own path, and that blocks sending
  - the address in the link to the reviews refuses a data address, "data:text/html,x": it is reported at its own path, and that blocks sending
  - the address in the link to the reviews refuses a script address in another scheme, "vbscript:x": it is reported at its own path, and that blocks sending
  - the address in the link to the reviews refuses an address with no scheme, "//example.com": it is reported at its own path, and that blocks sending
  - the address in the link to the reviews refuses a bare word, "example.com": it is reported at its own path, and that blocks sending
  - the address in the link for directions refuses a script address, "javascript:alert(1)": it is reported at its own path, and that blocks sending
  - the address in the link for directions refuses a data address, "data:text/html,x": it is reported at its own path, and that blocks sending
  - the address in the link for directions refuses a script address in another scheme, "vbscript:x": it is reported at its own path, and that blocks sending
  - the address in the link for directions refuses an address with no scheme, "//example.com": it is reported at its own path, and that blocks sending
  - the address in the link for directions refuses a bare word, "example.com": it is reported at its own path, and that blocks sending
  - the address in a typed legal link refuses a script address, "javascript:alert(1)": it is reported at its own path, and that blocks sending
  - the address in a typed legal link refuses a data address, "data:text/html,x": it is reported at its own path, and that blocks sending
  - the address in a typed legal link refuses a script address in another scheme, "vbscript:x": it is reported at its own path, and that blocks sending
  - the address in a typed legal link refuses an address with no scheme, "//example.com": it is reported at its own path, and that blocks sending
  - the address in a typed legal link refuses a bare word, "example.com": it is reported at its own path, and that blocks sending
  - other addresses that are not web addresses refuses a scheme in capital letters, "JavaScript:alert(1)", in each of the four fields
  - other addresses that are not web addresses refuses a script address with spaces around it, "  javascript:alert(1)  ", in each of the four fields
  - other addresses that are not web addresses refuses a script address with a tab inside its scheme, "java\tscript:alert(1)", in each of the four fields
  - other addresses that are not web addresses refuses a script address with a line break inside its scheme, "java\nscript:alert(1)", in each of the four fields
  - other addresses that are not web addresses refuses a scheme with nothing after it, "http://", in each of the four fields
  - other addresses that are not web addresses refuses a scheme with no slashes, "https:example.com", in each of the four fields
  - other addresses that are not web addresses refuses an address with a space inside it, "https://exa mple.com/x", in each of the four fields
  - other addresses that are not web addresses refuses an address with a port that cannot exist, "https://example.com:99999", in each of the four fields
  - other addresses that are not web addresses refuses an email address, "mailto:jo@example.com", in each of the four fields
  - other addresses that are not web addresses refuses a phone number, "tel:+15550100", in each of the four fields
  - other addresses that are not web addresses refuses a section of the page, "#contact", in each of the four fields
  - other addresses that are not web addresses refuses a path with no site, "/about", in each of the four fields
- Place 15, line 128 (`TOO_FEW` -> `BAD_FORMAT`):
  - validateContent flags a list that is shorter than its minimum
- Place 16, line 129 (`TOO_MANY` -> `TOO_FEW`):
  - validateContent on known-bad content reports too many items: TOO_MANY at faq:items
