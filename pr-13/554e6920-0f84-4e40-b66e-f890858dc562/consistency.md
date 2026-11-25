# The rules of Appendix B.2, counted

Rule groups: 16 (the site and 15 section types).
Field rules: 120. 15 for the site and 105 for sections.

| By kind | Rules | Required | With a hint | With an example |
|---|---|---|---|---|
| `fact` | 51 | 27 | 36 | 0 |
| `marketing` | 41 | 16 | 0 | 41 |
| `interface` | 28 | 7 | 0 | 26 |

| By type | Rules |
|---|---|
| `boolean` | 11 |
| `button` | 9 |
| `icon` | 3 |
| `long` | 21 |
| `photo` | 8 |
| `price` | 2 |
| `text` | 66 |

Rules with a limit: 87 of 120.
Lists: 25. 3 for the site: areas, hours, social.

| Section | Field rules | Required | Lists (min to max) |
|---|---|---|---|
| `site` | 15 | 7 | areas (0 to 16), hours (0 to 7), social (0 to 8) |
| `header` | 3 | 0 | none |
| `hero` | 8 | 4 | facts (0 to 3) |
| `trust` | 6 | 4 | figures (0 to 4), badges (0 to 6), logos (0 to 8) |
| `offers` | 11 | 3 | items (1 to 40), items.*.tags (0 to 3) |
| `about` | 14 | 8 | paragraphs (1 to 3), figures (0 to 4), values (0 to 4), team (0 to 8), badges (0 to 6) |
| `process` | 6 | 3 | steps (2 to 6) |
| `features` | 6 | 2 | items (3 to 12) |
| `gallery` | 2 | 1 | photos (2 to 24) |
| `pricing` | 10 | 4 | plans (2 to 4), plans.*.features (0 to 10) |
| `reviews` | 8 | 2 | reviews (2 to 24) |
| `location` | 6 | 1 | areas (0 to 16) |
| `faq` | 3 | 3 | items (3 to 12) |
| `cta` | 5 | 2 | none |
| `contact` | 11 | 2 | steps (0 to 3) |
| `footer` | 6 | 4 | links (0 to 12), legalLinks (0 to 3) |

## Every rule path against the content type

The file C:\Users\ourde\.codeden\wt\website-builder\554e6920\artifacts\1.3\probe\run-real\generated\rules-check.ts checks 120 rule paths and 25 list paths against the types of Appendix B.1, one line each, and that every field of every type is covered by a rule. `tsc` reports nothing when they all agree.
