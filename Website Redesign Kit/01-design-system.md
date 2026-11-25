# 01 — Design system

A visual system for a one-page website that sells a local service: cleaning, landscaping, a trade, tutoring, a clinic.

**Who is reading:** a homeowner, usually on a phone, deciding in a few seconds whether this is a real, trustworthy local business.

**What the page must achieve:** a quote request or a phone call. Everything here serves that.

The code for everything in this document is in the kit's `starter/` folder. Where this document is not detailed enough, read that code.

---

## The idea

The page should look the way the customer wants to feel after hiring the business. For a cleaning service that feeling is "a sunlit, freshly cleaned home", so the page is mostly warm white, with one deep colour for text, one colour for buttons, and one warm colour kept for the single most important offer.

Three decisions do most of the work:

1. **The palette's brightness matches the subject.** Cleaning, health and home services read as bright and light. The earlier version of this site was mostly dark teal, and bright rooms looked murky under it.
2. **A real person is visible on the first screen.** The owner's face and the starting price sit in the hero. For a one-person or small-team business, the owner is the brand.
3. **The page is specific to this business.** Real prices, a real checklist, the real towns served, the owner's name. Nothing that could be pasted onto a competitor's site unchanged.

---

## 1. Colour

### The starter's scheme (teal and yellow)

Every colour is a CSS variable in `:root`, so a new scheme is a change of values, not of rules.

| Variable | Value | Used for | Rule |
|---|---|---|---|
| `--porcelain` | `#FBFAF7` | Page background | Warm near-white, never pure white |
| `--white` | `#FFFFFF` | Cards, form, strip | Sits on the page background |
| `--tint` | `#E6F4F0` | One band, icon tiles, the highlighted price cell | A pale version of the action colour |
| `--deep` (named `--teal-900`) | `#0A3A3E` | Headings, button text on action, two dark bands | The only colour for headings |
| `--deeper` (named `--teal-950`) | `#062A2D` | Footer only | A darker step of `--deep` |
| `--body` (named `--teal-700`) | `#2C5B5A` | Body text | Softer than headings, still high contrast |
| `--muted` | `#556C6B` | Labels, captions, secondary text | Never for anything important |
| `--action` (named `--aqua`) | `#2EC4B6` | Button fill, icon accents | Fill only. Too light to use as text on white |
| `--action-text` (named `--aqua-text`) | `#0B7A6E` | Small accent text on light backgrounds | The darker, text-safe version of the action colour |
| `--action-light` (named `--aqua-light`) | `#6EE7DB` | Accent text and icons on dark backgrounds | The lighter, text-safe version for dark bands |
| `--highlight` (named `--sun`) | `#F9D45C` | One word in the headline, the offer band, the estimated price in the form | Reserved for the one thing to notice in each place. If everything is highlighted, nothing is |
| `--line` | `#E1E8E5` | Card borders | Barely visible on purpose |
| `--line-strong` | `#CBD8D4` | Dividers, town pills, decorative lines | Never for form fields. Too faint to show where a field ends |
| `--input-border` | `#7C9690` | Form-field borders only | 3.2:1 on the white form card. The lowest contrast a field's boundary may have |

### Rules

- **Five roles, no more.** Background, text, action, highlight, lines. A colour that does not fill one of these roles does not belong.
- **The action colour is a fill, not a text colour.** On a light background, text in the action colour fails contrast. Use `--action-text` instead.
- **The highlight colour marks the one thing to notice in each place.** On the page: one word of the hero headline, the offer band, the estimated price in the quote form. In an email: one line of the headline and the figure. Nothing else carries it.
- **Dark colour appears exactly twice as a large area:** the quote section and the footer. Keeping it scarce is what makes it feel like a conclusion.
- **Every text-on-background pair must reach WCAG AA:** 4.5:1 for body text and small labels, 3:1 for large text (24px and up). Compute the ratio. Do not judge by eye.
- **A form field's border needs 3:1 against the surface behind it.** This is the one contrast rule Lighthouse does not test. On the cleaning site the fields sat at 1.47:1, invisible to the audit, until the contrast script was extended to cover them.
- **A light card on a dark band sets its own text colour.** If it does not, everything inside it inherits the band's light text. On the cleaning site the quote form relied on each label and note having its own colour. The message shown after sending had none, and it came out white on white.

### Contrast script

Run this before writing any colour into the CSS. It prints the ratio and a pass or fail for each pair.

```python
# contrast.py  -  usage: python contrast.py   (edit the pairs at the bottom)
def lum(hexc):
    h = hexc.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def blend(fg, bg, alpha):
    """A translucent foreground flattened onto an opaque background."""
    f, b = fg.lstrip("#"), bg.lstrip("#")
    ch = lambda i: round(alpha * int(f[i:i + 2], 16) + (1 - alpha) * int(b[i:i + 2], 16))
    return "#%02x%02x%02x" % (ch(0), ch(2), ch(4))

def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

PAGE, WHITE, HIGHLIGHT = "#FBFAF7", "#FFFFFF", "#F9D45C"
DEEP, DEEPER, BODY, MUTED = "#0A3A3E", "#062A2D", "#2C5B5A", "#556C6B"
ACTION, ACTION_TEXT, ACTION_LIGHT, TINT = "#2EC4B6", "#0B7A6E", "#6EE7DB", "#E6F4F0"
INPUT_BORDER = "#7C9690"

PAIRS = [
    ("headings on page", DEEP, PAGE, 4.5),
    ("headings on cards", DEEP, WHITE, 4.5),
    ("body text on page", BODY, PAGE, 4.5),
    ("muted text on page", MUTED, PAGE, 4.5),
    ("muted text on cards", MUTED, WHITE, 4.5),
    ("muted text on tint band", MUTED, TINT, 4.5),
    ("accent text on page", ACTION_TEXT, PAGE, 4.5),
    ("button text on action fill", DEEP, ACTION, 4.5),
    ("text on dark band", WHITE, DEEP, 4.5),
    ("soft text on dark band", blend(WHITE, DEEP, 0.78), DEEP, 4.5),
    ("accent text on dark band", ACTION_LIGHT, DEEP, 4.5),
    ("soft text on footer", blend(WHITE, DEEPER, 0.72), DEEPER, 4.5),
    ("headings on highlight", DEEP, HIGHLIGHT, 4.5),
    ("body text on highlight", BODY, HIGHLIGHT, 4.5),
    ("body text on tint band", BODY, TINT, 4.5),
    ("form field border on the form card", INPUT_BORDER, WHITE, 3.0),
    ("form field border on the field fill", INPUT_BORDER, PAGE, 3.0),
]

if __name__ == "__main__":
    failures = 0
    for name, fg, bg, need in PAIRS:
        r = ratio(fg, bg)
        passed = r >= need
        failures += 0 if passed else 1
        print(f"{'PASS' if passed else 'FAIL'}  {r:5.2f}  (needs {need})  {name}")
    print("ALL PASS" if failures == 0 else f"{failures} PAIR(S) FAIL")
```

Lighthouse cannot measure contrast over a photograph. A caption on a hero photo once went almost invisible on the cleaning site while the audit still scored 100. Check those by hand.

### Two more schemes, already verified

Each value below passes every pair in the script. Rename the variables to the generic names in this table when you use them.

| Role | Forest (outdoor work, landscaping) | Slate and clay (trades, contractors) |
|---|---|---|
| Page background | `#FBFAF7` | `#FBFAF7` |
| Cards | `#FFFFFF` | `#FFFFFF` |
| Tint band | `#E6F3EC` | `#EEF1F5` |
| Deep | `#14382B` | `#1F2A37` |
| Deeper (footer) | `#0C261D` | `#141C26` |
| Body text | `#2C5242` | `#3A4757` |
| Muted text | `#4F6A5A` | `#586577` |
| Action fill | `#5BC48F` | `#F49A7A` |
| Action text | `#0D7A50` | `#9C3F22` |
| Action light | `#7FE6B6` | `#FFB596` |
| Highlight | `#F9D45C` | `#F9D45C` |
| Line | `#DFEAE2` | `#E1E6EC` |
| Line strong (decorative) | `#C6D8CC` | `#CBD3DD` |
| Form-field border | `#768F80` | `#7F8D9B` |

---

## 2. Type

Two families, each with one job.

| Job | Family | Weights used | Why |
|---|---|---|---|
| Headlines, prices, names | Fraunces (soft axis at 100) | 500 to 600 | Warm and sturdy. Reads as friendly and confident, not delicate |
| Body, labels, buttons | Inter | 400, 500, 600, 700 | Plain and very legible at small sizes on phones |

Host both on the site itself. Do not load them from Google's server (see `02-build-process.md`, step 4). That change alone raised the cleaning site's Lighthouse performance score on a phone from 90 to 98.

### Scale

| Element | Family | Size | Weight | Line height | Notes |
|---|---|---|---|---|---|
| Hero headline | Fraunces | phones: `clamp(2.6rem, 0.4rem + 9vw, 5.4rem)`; two columns: `clamp(2.75rem, 1rem + 3.2vw, 5.4rem)` | 580 | 1.02 | Two lines maximum |
| Section heading | Fraunces | `clamp(2rem, 1.25rem + 2.6vw, 3.5rem)` | 580 | 1.06 | Letter-spacing −0.02em |
| Card title | Fraunces | 1.4rem to 1.8rem | 580 | 1.06 | |
| Price | Fraunces | `clamp(2.6rem, 12vw, 4.6rem)` | 600 | 1 | Tabular numerals |
| Estimated price in the form | Fraunces | 2.6rem once a price is known; 1.55rem for the prompt line | 600 | 1.1 | Carries the yellow mark when it is a price |
| Offer numeral | Fraunces | `clamp(4.25rem, 20vw, 7.5rem)` | 600 | 0.9 | The largest thing on the page |
| Eyebrow (small label above a heading) | Inter | 0.78rem | 700 | | Uppercase, letter-spacing 0.14em, action-text colour |
| Body | Inter | 1.0625rem | 400 | 1.6 | |
| Lead sentence under a heading | Inter | 1.125rem | 400 | 1.55 | Longest line about 36 characters |
| Caption, label | Inter | 0.8rem to 0.92rem | 500 | | Muted colour |

### Rules

- **Emphasise one word of the headline with the highlight colour behind it,** not with italics. A serif headline with an italic accent word is the most common template look there is.
- **Headlines are sentence case.** Only eyebrows are uppercase.
- **The hero headline is two lines and under eight words,** and it names the result, not the service. "Come home to spotless." rather than "Professional cleaning services".
- **Body text is never smaller than 0.8rem.** Many readers are older.

---

## 3. Spacing, shape, depth

| Thing | Value |
|---|---|
| Widest content | 1180px |
| Side gutter | `clamp(1.25rem, 4vw, 2.5rem)` |
| Space above and below a section | `clamp(3.25rem, 8vw, 6.5rem)` |
| Space between a heading block and its content | `clamp(2rem, 4.5vw, 3rem)` |
| Grid gap | 0.7rem (tight tiles) to 1.5rem (cards) |
| Buttons | Fully rounded (999px) |
| Cards | 20px to 28px |
| Large photo | 28px, 32px on wide screens |
| Icon tile | 12px to 14px |
| Button label | About four words. A longer label wraps inside the pill. A very long one looks clumsy on a small phone, so shorten it |

Three levels of shadow, all soft and all tinted with the deep colour:

```css
--shadow-sm: 0 1px 2px rgba(10, 58, 62, 0.05), 0 8px 24px -12px rgba(10, 58, 62, 0.18);
--shadow-md: 0 24px 48px -24px rgba(10, 58, 62, 0.28);
--shadow-pop: 0 12px 32px -8px rgba(10, 58, 62, 0.24);
```

When you change the deep colour, change the tint inside these shadows to match.

---

## 4. Page skeleton

One page. The navigation scrolls to sections. A visitor never has to work out where to go.

| # | Section | Background | The question it answers |
|---|---|---|---|
| 1 | Header | Page background, 90% opacity, blurred | Where am I, and how do I act? |
| 2 | Hero | Page background | Is this for me, here, and what does it cost? |
| 3 | Service-area strip | White, hairline top and bottom | Do they come to my town? |
| 4 | Services (three photo cards) | Page background | What can I buy? |
| 5 | What's included (checklist) | Tint | What exactly do I get? |
| 6 | Pricing and offer | Page background, highlight band | What will I pay? |
| 7 | Who it's for | White, hairline borders | Is this meant for someone like me? |
| 8 | About the owner | Page background | Who is coming into my home? |
| 9 | Get a quote | Deep colour | How do I start? |
| 10 | Footer | Deeper shade | Where do I find the details? |

The rhythm of backgrounds matters as much as the sections. Base, white, base, tint, base, white, base, dark, darker. It gives the eye a rest between blocks without needing decoration.

On a phone a fixed bar with **Call** and **Get a free quote** sits at the bottom of the screen from the moment the hero button scrolls out of view until the quote form arrives.

A site with a different offer can swap sections 5 and 7 (a checklist for "how it works", tiles for industries served) but should keep the order *hero, offer, proof, price, person, contact*.

---

## 5. Components

Measurements are in `starter/public/styles.css`. These notes explain each one.

### Header
- Sticky. A hairline appears along its bottom edge after 8px of scrolling.
- Contents: round mark (38px, the business initial) with a small sparkle, the business name in the headline font, four or five links, a button. The phone number appears only from 1240px.
- **On phones the links move into a dropdown card** that opens from a 44px round menu button. The card holds the links, the button and the phone number.
- Rule: a header row that is over-full by a single pixel will shrink its items until their text wraps. Measure the row. Keep about 40px spare at the narrowest width of every step, and remove an item rather than let it wrap.

### Hero
- **Phones:** photo on top (4:3), then a small label, the headline, one sentence, two full-width buttons, three short facts.
- **880px and wider:** two columns. Text on the left, photo on the right at 4:5.
- The photo carries two chips: a price chip top-right ("Flat rates from $75") and an owner chip overlapping the bottom-left corner (round portrait, name, role).
- Button one: get a quote. Button two: tap to call, with the number written out.
- The three facts are short and true: starting price, current offer, hours.

### Service-area strip
A line naming the region, followed by the towns as pills. It may wrap onto a second line when the region's name is long. It replaces a map. The default embedded map was the least branded element on the site that job replaced.

### Service cards
Photo (4:3, or 16:10 on phones), title, one sentence, then a price line above a dashed divider. The price lines all sit on the same baseline because the divider is pushed to the bottom of each card.

### Checklist
The left column holds a small label, a heading and one or two sentences. The right holds a white card with a deep-colour header and the items in three groups. Ticks appear one after another when the card scrolls into view.

This section replaces what was the weakest block on the site that job replaced: 800 pixels of dark colour containing six words. A checklist is the craft of a service business made visible. Only use the client's real list.

### Pricing
- **861px and wider:** two columns. On the left a panel with a row of pill buttons (one per option), two large prices side by side, a one-line note and a full-width button. On the right, two smaller quote cards that stretch to match the panel's height.
- The picker is the main idea. The visitor picks their option and sees two large numbers change. On a phone this replaces a table that would be too wide to read.
- The same prices must also exist as plain text for screen readers and search engines. The starter puts the full list in a visually hidden `<ul>` inside the panel.
- **Offer band:** the highlight colour, a numeral at up to 7.5rem, one line of text, and a button in the deep colour.

### Who it's for
Six cards in three columns: an icon in a tinted tile, a title, one sentence. The sixth card is a call to action in the deep colour. On phones the cards show only the icon and the title, in two columns, with the sixth card across the full row.

Do not illustrate these with photographs of people. Matching stock photos of "families" or "seniors" to their captions failed on the site that job replaced. Icons are honest and never wrong.

### About the owner
A portrait (4:5, cropped to 4:3 on phones so the face stays large) over a tinted block offset toward the bottom-right, with a small badge carrying the name. Beside it, a heading, two or three short factual sentences, and three figures.

### Get a quote
Deep colour band. On the left: heading, three numbered steps, then phone, email and hours in large text. On the right: a white card holding the form. The steps justify their numbering because they are a real sequence.

Keep the form short. On the cleaning site it is:

| Field | Required | Notes |
|---|---|---|
| Name | Yes | |
| Phone | No | |
| Email | Yes | A copy of the request is emailed to this address, so it cannot be optional |
| Step | Yes | What the main price is stepped by. A cleaning site calls it "Home size". The choices are the rows of the price table |
| Service | Yes | |
| How often | No | Shown only for a service whose price depends on it, and hidden again for any other |
| Message | No | Two rows, with a short hint as the placeholder: "Pets, trouble spots, preferred days…" |

Field borders use `--input-border`, not the decorative line colour. A focused field turns to the accent-text colour with a soft 4px ring. A field with an error turns red and wins over the focus colour.

### The estimate panel
Between the fields and the button: a rounded panel that shows the estimated price for the choices made, before anything is sent. A visitor who sees the price knows what to expect, and finds out now rather than by email if it is beyond their budget.

- **Before a price is known,** the panel is a quiet outline on the page background with a prompt. The prompt is one of the blanks in the starter, for example "Choose your yard size and service".
- **Once a price is known,** the panel turns to the tint colour and the figure grows to 2.6rem.
- **The figure stays on one line.** A range such as "$125 to $150" is wider than most phones at that size, and it broke as "$125 to" over "$150" at widths from 320px to 390px while a single price stayed whole. The script now measures the figure and steps its size down, in three steps to 1.55rem, only as far as needed. It measures again when the phone is turned and again when the headline font has loaded, because the stand-in font shown first is a different width. A single price keeps the full size.
- **The figure carries the yellow mark when it is a price.** "Free quote" does not: it is an answer, not a number.
- **Under the figure,** one line naming what was chosen ("Standard clean · 2 bedrooms · one-time") and one muted line that keeps the estimate honest, for example "We confirm your final price when we reply."
- **The panel is announced** to screen readers when it changes (`aria-live="polite"`).

The figure comes from the price file (see `02-build-process.md`, step 5), never from the form's own script. The same function feeds the two emails, so a visitor sees one price everywhere.

| The visitor has chosen | The figure reads | Example |
|---|---|---|
| Everything the price depends on | The price | `$150` |
| Not quite everything, or the client gave a range | The low end, "to", the high end | `$125 to $150` |
| No step chosen, so only the starting price is known | "From" and the lowest price | `From $75` |
| A service the client prices by quote | "Free quote" | `Free quote` |

**A range always runs from the lowest price to the highest and always uses "to".** The first version of the cleaning site wrote "$150 or $125", following the order in which the prices had been listed. The developer saw it on the live site within minutes of publishing. "Or" between two amounts sounds like a question, and the wrong order reads as a mistake.

### After sending
The form is replaced by a centred message: a round tick on the tint colour, "Request received", one or two sentences, and the phone number as a link.

What the sentence says depends on what happened. If the visitor's copy was emailed: "Thanks. We've emailed a copy of your request, with your estimated price, to name@address." If the sending service refused that address, the request still counts, and the message says only: "Thanks. We've received your request, and we'll be in touch to confirm your price and a time that works." **The page never promises an email that was not sent.**

The email address the visitor typed is added to the page as text, never as markup.

### The two emails
Every request sends two emails, both built to match the site: one to the business, and one to the person who asked, repeating what they entered together with the estimated price.

Email programs cannot load the site's fonts, ignore modern page layout and remove style sheets. So the emails use a different technique to reach the same look:

| Part of the site | In an email |
|---|---|
| Fraunces and Inter | Georgia for headlines and figures, Arial for body text |
| Grid and flex layout | Tables one cell wide, with the styles written on each element |
| The deep-colour band | A deep-colour background holding a cream card at most 600px wide, with 24px corners |
| The round mark with the initial | A 44px circle in the action colour at the top of the card |
| The yellow mark | Behind the second line of the headline, and behind the figure |
| The price panel | The same tint block, the same label, the figure at 46px (34px on narrow screens) |
| Pill buttons | A pill in the action colour with text in the deep colour |

Each email is three pieces, in this order:

1. **A small uppercase label, then a headline of two lines,** the second one on the yellow mark. To the customer: "Quote request received", then "Thanks, Jane. We've received your request." To the business: "New quote request", then "from Jane Doe."
2. **The price block,** then a table of what the visitor entered, one row per field, with the label in small capitals on the left.
3. **One button.** In the customer's email, a call button and the line "Prefer to write? Just reply to this email." In the business's email, a reply button. The business's email shows the phone number as a tap-to-call link.

The customer's email also has a short numbered list, "What happens next", repeating the three steps from the page.

Every email has a plain-text version carrying the same information, for programs that show neither images nor styles, and for accessibility.

**Replying works in both directions.** A reply to the business's email goes to the visitor. A reply to the customer's email goes to the business.

Rules:

- **Both emails show the figure the form showed.** They read it from the same price file.
- **Everything the visitor typed is shown as plain text.** The emails escape it, so typed markup can never become part of the email.
- **Nothing is invented.** A service priced by quote shows "Free quote" in both emails, never a number.
- **Say what the estimate is.** Both emails say that the business confirms the final price.
- **Load nothing from outside.** No images, no fonts, no tracking. An email is complete on its own.

### Footer
Deeper shade. Mark and name, the tagline, the same links, phone, email, and the copyright line with the region.

### Mobile action bar
Two buttons fixed to the bottom edge, shown at 760px and below. It appears when the hero's main button is no longer fully on screen and disappears when the quote form comes into view. The footer receives matching bottom padding so the bar never covers it.

---

## 6. Motion

Less than you think. One planned moment, a quiet reveal, and nothing else.

| Effect | Where | Timing |
|---|---|---|
| Signature reveal | Hero photo | 1.7s, starting 0.5s after the image loads |
| Scroll reveal | Section headings and cards | 0.55s, 16px upward, staggered by 60ms to 90ms |
| Ticking checklist | Included card | 0.4s per tick, 45ms apart |
| Hover | Cards lift 4px, photos grow to 1.05 | 0.3s and 0.7s, only on devices with a pointer |

### The signature moment
Pick **one** effect that belongs to the business's craft. On the cleaning site the hero photo starts hazy and is wiped clean by a squeegee edge, because the business is cleaning. The haze is a second copy of the same photo with `filter: blur(9px) saturate(0.45) brightness(1.12) contrast(0.78)`. A `clip-path` polygon sweeps across it from left to right and a thin white gradient bar runs along the edge.

The starter ships with this effect. It belongs to cleaning only. For any other business, delete the two lines marked in `index.html`, the ones named `wipe-haze` and `wipe-blade`. The photo then simply appears. Switching it off was once a trap: the photo stayed hidden, because the script revealed it only when the effect was there. The starter's script reveals the photo at once when the effect is gone.

If nothing fits the business honestly, leave it out. A fade is better than a gimmick.

### Rules
- **Reveal with the `translate` and `scale` properties, never with `transform`.** A reveal that sets `transform` will override every hover lift on the same element.
- **Hide nothing unless JavaScript is running.** The page adds a `js` class to `<html>` with one inline line, and all hidden initial states are written under `.js`.
- **Respect `prefers-reduced-motion`.** Everything is visible at once and nothing moves.
- **Never animate prices, form fields or error messages.**

---

## 7. Icons and photos

### Icons
- One line-icon set, drawn with a consistent stroke. The starter uses Lucide (ISC licence), inlined as `<symbol>` elements at the top of `<body>` and placed with `<use>`.
- **No emoji.** They render differently on every device and read as informal.
- Icons are decorative. Every one is `aria-hidden`.

### Photos
- **Look at every photo before you use it, and again in place.** A file that loads is not a file that shows the right thing.
- **Show the result, not the audience.** Clean rooms for a cleaning service, finished gardens for a landscaper. Avoid stock scenes of people smiling at the camera.
- **Keep one tonal family.** On the cleaning site: bright, warm, white and wood, with real daylight.
- **The owner's real photo is the most valuable image on the page.** Ask for a clear, upright, smiling portrait. A phone photo is fine.
- **Stock photos are not the client's work.** Say so in the handover, and offer to swap in real job photos.
- **Host every image on the site.** Do not hot-link to a photo service. Some hot-linked images were silently blocked by the browser on the cleaning-site job.
- **Serve WebP at two or three widths per slot** and choose with `srcset`. Sizes in the starter. Each grey placeholder photo has these sizes:

| Slot | Shape | Widths produced |
|---|---|---|
| Hero, two-column layout | 4:5 | 640, 960, 1280 |
| Hero, phones | 4:3 | 640, 750, 960 |
| Service cards | 4:3 | 480, 720 |
| Owner portrait | 4:5 | 480, 800 |
| Round avatar (shown at 64px at most) | 1:1 | 160 |
| Link-preview image | 1200 × 630 | one JPEG |

On a phone the cleaning site's page is about 280KB in 11 requests, measured as transferred on its live site. The hosting service adds one request of its own for statistics.

---

## 8. Responsive rules

Write for the phone first, then add rules at `min-width`.

| From | What changes |
|---|---|
| 340px | Tightly packed tiles go two-up |
| 481px | Hero buttons sit side by side |
| 560px | Phone and email fields share a row |
| 640px | Service cards, checklist groups and "who it's for" go three-up |
| 760px | The mobile action bar switches off |
| 880px | Hero becomes two columns |
| 860px | Pricing, about and footer become two or three columns |
| 1000px | Header shows its links inline |
| 1240px | Header shows the phone number |

Use one tidy scale for a new site, for example 480, 640, 760, 880, 1024, 1240. The starter's stylesheet mixes 640 with 641 and 760 with 761, because its rules were added at different times on the cleaning site. That works, but it is harder to maintain.

### Rules learned the hard way

1. **Reset list padding.** `* { margin: 0 }` leaves the browser's default 40px indent on every list. On the cleaning site six lists were pushed 40px to the right. Add `ul, ol { padding: 0; list-style: none }` and set bullets back explicitly where they are wanted.
2. **A box with no content collapses.** A photo box sized only by `aspect-ratio` and centred with `margin-inline: auto` shrank to zero on the cleaning site. Give it `width: 100%`.
3. **Grid items refuse to shrink below their content** unless you set `min-width: 0`. Do it on any card that holds a table or preformatted text.
4. **Wide tables scroll inside their card.** Wrap the table in a container with `overflow-x: auto` and set `min-width: 0` on the card.
5. **Cap decorative overhangs.** A coloured block behind a portrait reached 7% past the photo, which was wider than the phone's gutter and caused 1px to 7px of sideways scroll. Write `right: max(-7%, -16px)`.
6. **Never trust `white-space: nowrap` inside a row** without measuring the row (see the header rule above), or on any text whose length the next business will decide.
7. **Keep the phone page short.** The site that job replaced was 14,364px tall on a phone. In the starter: descriptions are dropped from tight tiles, quote cards collapse to a single row, the portrait is cropped shorter, and section padding shrinks. It is about 8,800px.
8. **Text may wrap.** Three rules in the starter forced text onto one line: the service-area line, button labels, and the big price in a pricing card. They held on the cleaning site, whose wording happened to be short. Tested with longer wording, the area line made the page scroll sideways by 84px on a 360px phone. A long button label carried the whole pricing panel off the screen, and a price in the thousands did the same to a card. All three now wrap. A long business name in the header is trimmed with an ellipsis, which is the intended fallback when the header row is truly full. Every site is tested with a long-content copy (see `04-qa-checklist.md`, section C).

---

## 9. Accessibility baseline

Non-negotiable, because Lighthouse will fail half of these and real visitors feel all of them.

- A "Skip to content" link as the first focusable element.
- One `<h1>`. Sections are `<section>` elements with `aria-labelledby`.
- Every form control has a visible `<label>`.
- A visible focus ring on every interactive element (`:focus-visible`), in a colour that stands out on both light and dark bands.
- Touch targets at least 44px.
- The menu button reports `aria-expanded`, closes on Escape, and returns focus to the button.
- Buttons that select one option report `aria-pressed`. Price changes are announced through `aria-live="polite"`.
- The estimated price in the form is announced when it changes, and the message after sending is a status region, so a screen reader hears the result.
- All images have `alt` text. Decorative ones have `alt=""`.
- Contrast at AA, computed (see section 1). This includes 3:1 on the border of every form field.
- A visible focus state on every form field, and an error state that stays visible while the field is focused.
- Reduced-motion preferences respected.
- The spam-trap field is hidden from assistive technology as well as from sight.

---

## 10. Changing it for another business

### What changes

| Change | How to decide |
|---|---|
| The four colour roles | Start from one of the three schemes in section 1, or pick a new one and run the contrast script |
| Shadow tint | Match the deep colour |
| Signature moment | One effect drawn from the business's craft, or none |
| Photos | The business's own finished work where possible, otherwise results in the same tonal family |
| Icon set | The same set usually works. Change it only if the business has its own |
| Section 5 | A checklist, a process, a gallery, whatever best shows the craft |
| Every word | From the client. See `03-client-content.md` |

### What does not change

The page skeleton, the type pairing, the section background rhythm, the hero structure with the owner chip and the price, the picker-based pricing, the estimate panel in the quote form, the two emails, the mobile action bar, the accessibility baseline, and every rule in sections 8 and 9.

A different headline font is allowed only when the business has a strong existing brand. In that case keep the division of labour: one characterful face for headlines, one plain face for everything else.

---

## 11. Do and don't

**Do**

- Show the price and the owner in the first screen.
- Use real numbers, real names and real places.
- Leave more space than feels comfortable, then remove one more element.
- Check every claim against what the client wrote.
- Show the price before the visitor asks, and the same price in every email.
- Check the layout once with longer wording than the client gave. Businesses differ in how long their names, areas and prices are.
- Write a range from the lowest price to the highest, with "to": "$125 to $150".

**Don't**

- Put a dark tint over a bright photo.
- Use emoji as icons, or three identical text-only cards.
- Put a customer review, a guarantee or a credential on the page unless the client supplied it.
- Publish a photo you have not looked at.
- Write "$150 or $125". It is the wrong order, and "or" between two prices sounds unsure.
- Send a plain-text email that ignores the site's design, or one that shows a different price from the page.
- Call a site finished because an automated audit scored 100.
