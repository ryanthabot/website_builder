# Every place that reports an issue, changed one at a time

validate.ts has 16 places that report an issue. Each copy changes one of them to report another code, so the validator still compiles and still reports something, only the wrong code.

- The plan's test (9 tests) fails on 5 of 16 changed copies, and still passes on 11.
- The known-bad probe fails on 16 of 16.

| Place | validate.ts line | plan.md line | Reports | Changed to | The plan's test | The known-bad probe |
|---|---|---|---|---|---|---|
| 1 | 41 | 7181 | `REQUIRED` | `TOO_LONG` | **still passes** | fails |
| 2 | 45 | 7185 | `REQUIRED` | `TOO_LONG` | **still passes** | fails |
| 3 | 47 | 7187 | `REQUIRED` | `TOO_LONG` | **fails** | fails |
| 4 | 54 | 7194 | `REQUIRED` | `TOO_LONG` | **still passes** | fails |
| 5 | 59 | 7199 | `REQUIRED` | `TOO_LONG` | **still passes** | fails |
| 6 | 60 | 7200 | `TOO_LONG` | `TOO_MANY` | **still passes** | fails |
| 7 | 62 | 7202 | `BAD_FORMAT` | `EXAMPLE_FACT` | **still passes** | fails |
| 8 | 69 | 7209 | `REQUIRED` | `TOO_LONG` | **still passes** | fails |
| 9 | 79 | 7219 | `BAD_FORMAT` | `EXAMPLE_FACT` | **still passes** | fails |
| 10 | 84 | 7224 | `BAD_FORMAT` | `EXAMPLE_FACT` | **still passes** | fails |
| 11 | 90 | 7230 | `REQUIRED` | `TOO_LONG` | **fails** | fails |
| 12 | 94 | 7234 | `BAD_FORMAT` | `EXAMPLE_FACT` | **still passes** | fails |
| 13 | 98 | 7238 | `TOO_LONG` | `TOO_MANY` | **fails** | fails |
| 14 | 100 | 7240 | `EXAMPLE_FACT` | `REQUIRED` | **fails** | fails |
| 15 | 112 | 7252 | `TOO_FEW` | `BAD_FORMAT` | **fails** | fails |
| 16 | 113 | 7253 | `TOO_MANY` | `TOO_FEW` | **still passes** | fails |

## The places the plan's test does not guard

- Line 41 (plan.md 7181): `REQUIRED`
- Line 45 (plan.md 7185): `REQUIRED`
- Line 54 (plan.md 7194): `REQUIRED`
- Line 59 (plan.md 7199): `REQUIRED`
- Line 60 (plan.md 7200): `TOO_LONG`
- Line 62 (plan.md 7202): `BAD_FORMAT`
- Line 69 (plan.md 7209): `REQUIRED`
- Line 79 (plan.md 7219): `BAD_FORMAT`
- Line 84 (plan.md 7224): `BAD_FORMAT`
- Line 94 (plan.md 7234): `BAD_FORMAT`
- Line 113 (plan.md 7253): `TOO_MANY`
