| Place | It reports | A test that gives it a bad input | Tests that fail: another code, then nothing |
|---|---|---|---|
| `design.ts:63` | `NOT_AN_OBJECT` at `''` | *design*: "refuses anything that is not an object with version 1" | 2, 2 |
| `design.ts:67` | `BAD_VERSION` at `'v'` | *design*: "refuses anything that is not an object with version 1" | 1, 1 |
| `design.ts:77` | `BAD_ID` at `sections.N` | *design-known-bad*: "reports a section that is text or null: BAD_ID at sections.1" | 1, 1 |
| `design.ts:83` | `BAD_ID` at `${path}.id` | *design*: "refuses a duplicate id and a malformed id" | 1, 1 |
| `design.ts:85` | `DUPLICATE_ID` at `${path}.id` | *design*: "refuses a duplicate id and a malformed id" | 1, 1 |
| `design.ts:91` | `UNKNOWN_TYPE` at `${path}.type` | *design*: "refuses an unknown type, layout, theme and preset" | 1, 1 |
| `design.ts:95` | `BAD_LAYOUT` at `${path}.layout` | *design*: "refuses an unknown type, layout, theme and preset" | 1, 1 |
| `design.ts:99` | `BAD_ID` at `${path}.navLabel` | *design-nav-label*: "refuses a label that is empty" | 3, 3 |
| `design.ts:108` | `TOO_FEW_SECTIONS` at `'sections'` | *design*: "requires at least 4 sections and at most 20" | 1, 2 |
| `design.ts:111` | `TOO_MANY_SECTIONS` at `'sections'` | *design*: "requires at least 4 sections and at most 20" | 1, 1 |
| `design.ts:116` | `MISSING_HEADER` at `'sections'` | *design*: "requires the header first and the footer last" | 1, 2 |
| `design.ts:117` | `HEADER_NOT_FIRST` at `'sections'` | *design*: "requires the header first and the footer last" | 1, 1 |
| `design.ts:118` | `MISSING_FOOTER` at `'sections'` | *design*: "requires the header first and the footer last" | 1, 1 |
| `design.ts:119` | `FOOTER_NOT_LAST` at `'sections'` | *design*: "requires the header first and the footer last" | 1, 1 |
| `design.ts:126` | `NOT_REPEATABLE` at `'sections'` | *design*: "allows one header and one footer only" | 2, 2 |
| `design.ts:131` | `UNKNOWN_THEME` at `'theme'` | *design*: "refuses an unknown type, layout, theme and preset" | 1, 2 |
| `design.ts:138` | `BAD_COLOURS` at `'colours'` | *design-known-bad*: "reports a design with no colour choice: BAD_COLOURS at colours" | 1, 1 |
| `design.ts:141` | `BAD_COLOURS` at `'colours.preset'` | *design*: "refuses an unknown type, layout, theme and preset" | 1, 1 |
| `design.ts:153` | `BAD_COLOURS` at `'colours'` | *design*: "accepts custom colours only as #rrggbb" | 3, 3 |
| `validate.ts:60` | `REQUIRED` at `its path` | *content-known-bad*: "reports a photo that is required and missing: REQUIRED at trust:logos.0" | 1, 1 |
| `validate.ts:66` | `BAD_FORMAT` at `its path` | *content-photo*: "reports a photo that is text as BAD_FORMAT at its path" | 3, 3 |
| `validate.ts:71` | `REQUIRED` at `its path` | *content-known-bad*: "reports a photo with no picture behind it: REQUIRED at offers:items.0.photo" | 3, 3 |
| `validate.ts:73` | `REQUIRED` at `its path` | *content*: "needs a description on every photo" | 1, 1 |
| `validate.ts:80` | `REQUIRED` at `its path` | *content-known-bad*: "reports a button that is required and missing: REQUIRED at hero:primaryButton" | 1, 1 |
| `validate.ts:85` | `REQUIRED` at `its path` | *content-known-bad*: "reports a button with no words on it: REQUIRED at cta:button" | 1, 1 |
| `validate.ts:86` | `TOO_LONG` at `its path` | *content-known-bad*: "reports more than 24 characters on a button: TOO_LONG at cta:button" | 2, 2 |
| `validate.ts:88` | `BAD_FORMAT` at `its path` | *content-footer-link-targets*: "refuses 'javascript:alert(1)', as a button does" | 8, 8 |
| `validate.ts:95` | `REQUIRED` at `its path` | *content-known-bad*: "reports a price that is required and missing: REQUIRED at pricing:plans.0.price" | 1, 1 |
| `validate.ts:105` | `BAD_FORMAT` at `its path` | *content-known-bad*: "reports a price that is not a number: BAD_FORMAT at offers:items.0.price" | 1, 1 |
| `validate.ts:110` | `BAD_FORMAT` at `its path` | *content-known-bad*: "reports an icon that is not a name: BAD_FORMAT at trust:badges.0.icon" | 1, 1 |
| `validate.ts:117` | `REQUIRED` at `its path` | *content-footer-link-targets*: "a target that is empty, or holds only spaces, is still reported as needed, and that blocks sending" | 7, 7 |
| `validate.ts:121` | `BAD_FORMAT` at `its path` | *content-footer-link-targets*: "a value that is not text is still reported as not text" | 4, 4 |
| `validate.ts:124` | `TOO_LONG` at `its path` | *content-footer-link-targets*: "a target as long as the limit allows is accepted, and one character more is still too long" | 4, 4 |
| `validate.ts:126` | `EXAMPLE_FACT` at `its path` | *content-web-addresses*: "the hint is still reported as the hint, and as nothing else" | 38, 38 |
| `validate.ts:128` | `BAD_FORMAT` at `its path` | *content-web-addresses*: "refuses a script address, 'javascript:alert(1)': it is reported at its own path, and that blocks sending" | 32, 32 |
| `validate.ts:130` | `BAD_FORMAT` at `its path` | *content-footer-link-targets*: "refuses a script address, 'javascript:alert(1)': it is reported once, at its own path, and that blocks sending" | 23, 23 |
| `validate.ts:146` | `TOO_FEW` at `its path` | *content*: "flags a required field that is empty, and that blocks sending" | 18, 17 |
| `validate.ts:148` | `TOO_MANY` at `its path` | *content-known-bad*: "reports too many items: TOO_MANY at faq:items" | 2, 2 |

| Where | The bad input the change lets through | The test that holds it |
|---|---|---|
| `design.ts:62` | a design that is a list (NOT_AN_OBJECT at "") | *design-known-bad*: "reports a design that is a list, text or a number: NOT_AN_OBJECT at ''" |
| `design.ts:76` | a section that is text (BAD_ID at sections.N) | *design-known-bad*: "reports a section that is text or null: BAD_ID at sections.1" |
| `design.ts:139` | another key next to the preset (BAD_COLOURS at colours) | *design-known-bad*: "reports another key next to the preset: BAD_COLOURS at colours" |
| `design.ts:145` | another key next to the brand colour (BAD_COLOURS at colours) | *design-known-bad*: "reports another key next to the brand colour: BAD_COLOURS at colours" |
| `validate.ts:65` | a photo that is text or a number (BAD_FORMAT) | *content-photo*: "reports a photo that is text as BAD_FORMAT at its path" (and 1 more) |
| `validate.ts:65` | a photo that is a list (BAD_FORMAT) | *content-photo*: "reports a photo that is a list as BAD_FORMAT at its path" |
| `validate.ts:71` | a photo id of only spaces (REQUIRED) | *content-photo*: "reports a photo whose id is spaces only as REQUIRED at its path" |
| `validate.ts:34` | a link to a section of 25 characters (BAD_FORMAT) | not noticed by the 214 direct tests. Whole suite: **not run** |
| `validate.ts:34` | a link to a phone number of 26 characters (BAD_FORMAT) | not noticed by the 214 direct tests. Whole suite: **not run** |
| `validate.ts:34` | a link to a phone number of 4 characters, which is allowed | not noticed by the 214 direct tests. Whole suite: **not run** |
| `validate.ts:34` | a link with 3 characters after the scheme, "https://abc", which is allowed | not noticed by the 214 direct tests. Whole suite: **not run** |
| `validate.ts:34` | a link to an email address with no dot in its domain, "mailto:jo@example" (BAD_FORMAT) | not noticed by the 214 direct tests. Whole suite: **not run** |
| `validate.ts:140` | a list that is missing, which counts as none | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 183 more) |
| `design.ts:62` | a design that is text or a number (NOT_AN_OBJECT at "") | *design-known-bad*: "reports a design that is a list, text or a number: NOT_AN_OBJECT at ''" |
| `design.ts:62` | null as a design (NOT_AN_OBJECT at "") | *design*: "refuses anything that is not an object with version 1" |
| `design.ts:72` | sections that are not a list (counted as none) | **no test**: 0 of 310 in the whole suite |
| `design.ts:76` | a section that is null (BAD_ID at sections.N) | *design-known-bad*: "reports a section that is text or null: BAD_ID at sections.1" |
| `design.ts:82` | an id that is a number (BAD_ID at sections.N.id) | not the 214 direct tests; 2 of 310 in the whole suite (which tests was not recorded) |
| `design.ts:57` | an id of 25 characters (BAD_ID) | **no test**: 0 of 310 in the whole suite |
| `design.ts:57` | an id of 1 character, which is allowed | **no test**: 0 of 310 in the whole suite |
| `design.ts:57` | an id with a capital letter, "Faq" (BAD_ID) | **no test**: 0 of 310 in the whole suite |
| `design.ts:98` | a navigation label that is a number (BAD_ID) | not the 214 direct tests; 2 of 310 in the whole suite (which tests was not recorded) |
| `design.ts:98` | a navigation label of only spaces (BAD_ID) | *design-nav-label*: "refuses a label that is empty" (and 1 more) |
| `design.ts:98` | a navigation label of any length (BAD_ID over 24) | *design-nav-label*: "still refuses a label of more than 24 characters, and says it the same way" |
| `design.ts:98` | a navigation label of 25 characters (BAD_ID) | *design-nav-label*: "still refuses a label of more than 24 characters, and says it the same way" |
| `design.ts:98` | a navigation label of 24 characters, which is allowed | *design-nav-label*: "accepts a label of 24 characters" |
| `design.ts:98` | a section with no navigation label, which is allowed | *design-nav-label*: "refuses a label that is empty" (and 15 more) |
| `design.ts:125` | every section that is not repeatable, the first one too | *design-nav-label*: "refuses a label that is empty" (and 13 more) |
| `design.ts:125` | a call to action twice, which is allowed | *design*: "refuses a non-repeatable type twice and allows a repeatable one" |
| `design.ts:139` | one other key and no preset (BAD_COLOURS at colours, not at colours.preset) | *design*: "accepts custom colours only as #rrggbb" (and 1 more) |
| `design.ts:144` | a brand colour with no highlight, which is allowed | *design*: "accepts custom colours only as #rrggbb" (and 1 more) |
| `design.ts:144` | a highlight of null (BAD_COLOURS at colours) | **no test**: 0 of 310 in the whole suite |
| `design.ts:58` | a colour of 5 digits, "#2ec4b" (BAD_COLOURS) | *design*: "accepts custom colours only as #rrggbb" (and 1 more) |
| `design.ts:58` | a colour of 7 digits, "#2ec4b66" (BAD_COLOURS) | *design*: "accepts custom colours only as #rrggbb" (and 1 more) |
| `design.ts:58` | a colour with a letter past f, "#2ec4bG" (BAD_COLOURS) | **no test**: 0 of 310 in the whole suite |
| `design.ts:148` | a colour in capital letters, which is stored in lower case | *design*: "accepts custom colours only as #rrggbb" |
| `design.ts:12` | a design of 3 sections (TOO_FEW_SECTIONS) | **no test**: 0 of 310 in the whole suite |
| `design.ts:12` | a design of 4 sections, which is allowed | *design-nav-label*: "refuses a label that is empty" (and 13 more) |
| `design.ts:12` | a design of 21 sections (TOO_MANY_SECTIONS) | *design*: "requires at least 4 sections and at most 20" |
| `design.ts:12` | a design of 20 sections, which is allowed | not the 214 direct tests; 1 of 310 in the whole suite (which tests was not recorded) |
| `design.ts:158` | a starter that is a number, which is left out | **no test**: 0 of 310 in the whole suite |
| `validate.ts:16` | a photo, a button or a text that is null (REQUIRED) | *content-known-bad*: "reports a photo that is required and missing: REQUIRED at trust:logos.0" |
| `validate.ts:16` | a required text that is "" (REQUIRED) | *content-footer-link-targets*: "a target that is empty, or holds only spaces, is still reported as needed, and that blocks sending" (and 7 more) |
| `validate.ts:60` | an optional photo that is missing, which is allowed | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 130 more) |
| `validate.ts:71` | a photo with no id (REQUIRED) | *content-known-bad*: "reports a photo with no picture behind it: REQUIRED at offers:items.0.photo" |
| `validate.ts:72` | a photo with no description, or a description that is a number (REQUIRED) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:72` | a photo description of only spaces (REQUIRED) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:80` | an optional button that is missing, which is allowed | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 117 more) |
| `validate.ts:84` | a button with no label, or a label that is a number (REQUIRED) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:84` | a button label of only spaces (REQUIRED) | *content-known-bad*: "reports a button with no words on it: REQUIRED at cta:button" |
| `validate.ts:86` | a button label of 25 characters (TOO_LONG) | *content-known-bad*: "reports more than 24 characters on a button: TOO_LONG at cta:button" (and 1 more) |
| `validate.ts:86` | a button label of 24 characters, which is allowed | *content-photo*: "lets 24 characters on a button through, and reports 25 as TOO_LONG at cta:button" |
| `validate.ts:95` | an optional price that is missing, which is allowed | *content*: "needs a description on every photo" (and 1 more) |
| `validate.ts:101` | a fixed price whose amount is not a number (BAD_FORMAT) | *content-known-bad*: "reports a price that is not a number: BAD_FORMAT at offers:items.0.price" |
| `validate.ts:102` | a price "from" whose amount is not a number (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:103` | a range whose low price is not a number (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:103` | a range whose high price is not a number (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:104` | a price on request, which is allowed | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 41 more) |
| `validate.ts:99` | an amount that is a number, 5 (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:35` | an amount of 7 digits (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:35` | an amount of 1 digit, "5.00", which is allowed | **no test**: 0 of 310 in the whole suite |
| `validate.ts:35` | an amount with one decimal, "5.0" (BAD_FORMAT) | **no test**: 0 of 310 in the whole suite |
| `validate.ts:110` | an icon that is empty, which is allowed | *content-too-few*: "is told how many it still needs: 1 in process.steps gives 'Add at least 1 more step.'" (and 1 more) |
| `validate.ts:115` | a text of only spaces (REQUIRED) | *content-footer-link-targets*: "a target that is empty, or holds only spaces, is still reported as needed, and that blocks sending" (and 9 more) |
| `validate.ts:117` | an optional text that is empty, which is allowed | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 130 more) |
| `validate.ts:127` | a text that is not a web address (BAD_FORMAT on a text field) | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 133 more) |
| `validate.ts:129` | a text that is not a link target (BAD_FORMAT on a text field) | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 128 more) |
| `validate.ts:43` | a web address in capital letters, "HTTPS://example.com", which is allowed | **no test**: 0 of 310 in the whole suite |
| `validate.ts:45` | a web address with a port that cannot exist, "https://example.com:99999" (BAD_FORMAT) | *content-web-addresses*: "refuses an address with a port that cannot exist, 'https://example.com:99999', in each of the four fields" |
| `validate.ts:34` | a link to a section, "#contact", which is allowed | *content-fact-hints*: "has nothing else wrong with it, before any of it is typed" (and 61 more) |
| `validate.ts:34` | a link to a phone number, "tel:+15550100", which is allowed | *content-footer-link-targets*: "accepts 'tel:+15550100', as a button does" (and 2 more) |
| `validate.ts:34` | a link to an email address, "mailto:jo@example.com", which is allowed | *content-footer-link-targets*: "accepts 'mailto:jo@example.com', as a button does" |
| `validate.ts:34` | a link to a web address, "https://example.com/x", which is allowed | *content-footer-link-targets*: "accepts 'http://example.com', as a button does" (and 2 more) |
