# Known-bad content, and what validateContent returned

Each case changes one thing in content that otherwise has nothing wrong. The place is written as `code` at `section:path`.

| Code | Known-bad content | Returned | Blocked |
|---|---|---|---|
| `REQUIRED` | no business name | `REQUIRED` at `site:businessName` | true |
| `REQUIRED` | a heading left blank | `REQUIRED` at `faq:heading` | true |
| `REQUIRED` | no main button on the hero | `REQUIRED` at `hero:primaryButton` | true |
| `REQUIRED` | a button with no words on it | `REQUIRED` at `cta:button` | true |
| `REQUIRED` | a photo with no description | `REQUIRED` at `offers:items.0.photo` | true |
| `REQUIRED` | a photo with no picture behind it | `REQUIRED` at `offers:items.0.photo` | true |
| `REQUIRED` | an empty place in a list of logos | `REQUIRED` at `trust:logos.0` | true |
| `REQUIRED` | a figure with no number | `REQUIRED` at `hero:facts.0.value` | true |
| `REQUIRED` | an address with no town | `REQUIRED` at `site:address.city` | true |
| `REQUIRED` | a plan with no price | `REQUIRED` at `pricing:plans.0.price` | true |
| `TOO_FEW` | one question | `TOO_FEW` at `faq:items` | true |
| `TOO_FEW` | two questions | `TOO_FEW` at `faq:items` | true |
| `TOO_FEW` | nothing for sale | `TOO_FEW` at `offers:items` | true |
| `TOO_LONG` | a question of 121 characters | `TOO_LONG` at `faq:items.0.question` | true |
| `TOO_LONG` | 25 characters on a button | `TOO_LONG` at `cta:button` | true |
| `TOO_LONG` | a business name of 61 characters | `TOO_LONG` at `site:businessName` | true |
| `TOO_MANY` | 13 questions | `TOO_MANY` at `faq:items` | true |
| `BAD_FORMAT` | a button that points nowhere | `BAD_FORMAT` at `cta:button` | true |
| `BAD_FORMAT` | a phone number too short to be one | `BAD_FORMAT` at `hero:primaryButton` | true |
| `BAD_FORMAT` | a price that is not a number | `BAD_FORMAT` at `offers:items.0.price` | true |
| `BAD_FORMAT` | a price with one decimal | `BAD_FORMAT` at `offers:items.0.price` | true |
| `BAD_FORMAT` | a price of seven digits | `BAD_FORMAT` at `offers:items.0.price` | true |
| `BAD_FORMAT` | a price of an unknown kind | `BAD_FORMAT` at `offers:items.0.price` | true |
| `BAD_FORMAT` | an icon that is a number | `BAD_FORMAT` at `trust:badges.0.icon` | true |
| `BAD_FORMAT` | an answer that is not text | `BAD_FORMAT` at `faq:items.1.answer` | true |
| `EXAMPLE_FACT` | the phone hint left in the field as its value | `EXAMPLE_FACT` at `site:phone` | true |
| `EXAMPLE_FACT` | the email hint left in the field as its value | `EXAMPLE_FACT` at `site:email` | true |

| Code | Cases | Message |
|---|---|---|
| `REQUIRED` | 10 | Business name is needed. |
| `TOO_FEW` | 3 | Add at least 3 more questions. |
| `TOO_LONG` | 3 | Question is at most 120 characters. |
| `TOO_MANY` | 1 | Questions are at most 12. |
| `BAD_FORMAT` | 8 | Button can point to a section, a phone number, an email address or a web address. |
| `EXAMPLE_FACT` | 2 | Phone still shows the hint. Type the real one, or leave it empty. |

## Accepted at the limit

Content changed in these ways returns no issue at all, and does not block. 13 cases.

- a question of 120 characters
- 24 characters on a button
- a business name of 60 characters
- 12 questions
- a price of 45.00
- a price of 123456
- a button that dials a number
- a button that opens an email
- a button that opens a web address
- a button that points to a section id of 24 characters
- a photo with a description and a focus point
- a phone number the visitor typed, which is not the hint
- a heading with a space at each end

## A value a business might really type, which happens to be the hint of its field

The wording step shows a hint as placeholder text (plan line 4002), so these are values the visitor typed. Each one is refused as an example of a fact, and blocks sending.

| Typed | Returned | Blocked |
|---|---|---|
| hours: Monday to Friday, 9am to 5pm | `EXAMPLE_FACT` at `site:hours.0.days`, `EXAMPLE_FACT` at `site:hours.0.time` | true |
| reviews from Google | `EXAMPLE_FACT` at `reviews:source.platform` | true |
| a rating of 4.9 | `EXAMPLE_FACT` at `reviews:source.rating` | true |
| a review dated March 2026 | `EXAMPLE_FACT` at `reviews:reviews.0.date` | true |
| an item tagged Popular | `EXAMPLE_FACT` at `offers:items.0.tags.0` | true |
| a figure of 12 | `EXAMPLE_FACT` at `trust:figures.0.value` | true |
| a badge that says Fully insured | `EXAMPLE_FACT` at `trust:badges.0.text` | true |
| a price per visit | `EXAMPLE_FACT` at `pricing:plans.0.period` | true |
| a hero figure that says From $75 | `EXAMPLE_FACT` at `hero:facts.0.value` | true |

## A required field that holds only spaces

The validator trims a button label and a photo description before it asks whether they are empty. It does not trim any other text field, so the first four pass and are not blocked.

| Content | Returned | Blocked |
|---|---|---|
| the business name is three spaces | nothing | false |
| the FAQ heading is three spaces | nothing | false |
| a required answer is a line break and a tab | nothing | false |
| the hero headline is three spaces | nothing | false |
| the label of a required button is three spaces | `REQUIRED` at `cta:button` | true |
| the description of a logo is three spaces | `REQUIRED` at `trust:logos.0` | true |
