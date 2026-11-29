# Library sign-off: every layout under every theme

**The sheets were made on 29 November 2026, and they show `main` at commit `4aa503847e56987dd7f0a6e6692d57d93261c726`, drawn by the tool of issue #265.**

No layout ships until a person has looked at it under all ten themes. This sheet is for that look. An agent made the sheets and screened them first. An agent never approves: the owner does.

## What signing means

Signing means that you have looked at every one of the 150 layouts under each of the ten themes, and that each one is right as it is. It also means that every change you asked for has been made and looked at again. Nothing is announced before this sheet is signed.

## How to look

The sheets are pictures, so they are not in the repository. They were copied for you into `C:\Users\ourde\AppData\Local\Temp\opencode\library-sign-off\`. Keep a copy of that folder somewhere of your own: a temp folder can be emptied.

- `sheets\<theme>\<section type>-1280.png` is one sheet: the ten layouts of one section type under one theme, one under another, each with its name above it, at a computer's width. The same sheet at a phone's width ends in `-390.png`.
- Each layout is shown whole, as a visitor sees it on the builder: its frame is as tall as the layout, a photograph stands in every photo slot, a header's menu has its links, and a button is a button. The photographs are example photographs of the tool, not the business's own: they are houses, work in a home and people, for the example business of the wording. The phone number on a sheet is one reserved for fiction, so that the links that need a number are there.
- A downloaded site is another matter: a photo slot a visitor leaves empty carries the plan's own grey placeholder there, by design, until the owner fills it.
- `gallery\index.html` lists every layout under every theme as a page of its own, with four wordings (default, long, minimum, many), and every sheet as a page. The pages of a layout are the pages the sweep measures, and each gives the layout one section on its own, with a flat square in a photo slot: open a sheet to see a layout as it stands on a page. Opened straight from the folder, a page draws with the computer's own fonts in place of the theme's fonts. The sheets show the theme's fonts.
- `old-2026-11-28\` holds what was left in this folder from 28 November 2026 and is not current: the long contact pictures of the earlier sheets, which were cut at 1,400px, and the report, the template and the tools of that day. Nothing was deleted.

To make the sheets and the gallery again, be at commit `4aa503847e56987dd7f0a6e6692d57d93261c726` with the tool of issue #265, run `node scripts/sheets-photos.mjs` once for the photographs, then `npm run sheets`, then `npm run gallery`.

## Left for the owner

Things the screening saw that a person must decide on. One line each: the layout, and what to look at.

footer-7 and footer-9 looked alike on the earlier sheets, where footer-9 had no photograph to draw. On these sheets footer-9 has a band of photograph above its footer and no button, and footer-7 has its call button at the right and no band, as a look at the sheets under Sunlit, Bold & Edgy and Luxury & Elegant shows: the pair is off this list.

- `trust-1 and trust-5`: they look alike.
- `offers-1 and offers-10`: they look alike.
- `faq-1 and faq-8`: they look alike.
- `cta-4 and cta-5`: they look alike.
- `hero-9`: the right half of the page is empty.
- `hero-10`: at 390px, the width of a phone.
- `hero-4`: under Bold & Edgy and under Creative & Artistic.
- `about-7`: with six or more people.
- `The last row of a grid`: a row that cannot be filled: 5 or 7 items in rows of four, and the 8 logo squares.
- `features-6`: the empty cell beside its third group.
- `location-2`: the empty space at 1280px.
- `contact-7`: its sheet shows a photograph in its slot, although the content format cannot carry one for a client's site today: a client's site draws the placeholder there until the format can.
- `footer-5 and footer-6`: footer-5's column of links from 880px, and footer-6's four columns. The plan's brief in Appendix L keeps them.
- `pricing-10`: its list, with an empty cell.

## How to ask for a change

One line for each change: the layout's name, the theme, and what is wrong. Write `all themes` when the same thing shows under every theme. For example:

- `hero-9, all themes: the right half of the page is empty at 1280px.`
- `contact-1, Sunlit: the labels sit inside the fields.`

Put the lines in the pull request that adds this sheet, or in the table under "Changes you ask for" below. What the agents saw when they screened these sheets is in that pull request, under "Seen in the sheets". It is a list of things to look at, not a verdict.

## Each change is made and looked at again, and the sheet is signed again

Each change you ask for is made, checked by `npm run check`, and drawn on a new sheet for you to look at. After the last change, this sheet is signed again: a signature holds for the sheets it names, made from the commit it names.

## Changes you ask for

| # | The layout, the theme, and what is wrong | Done and looked at again on (day) |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |

## The layouts

One line per layout: its name, its section type, and the file of its sheet under each theme folder.

- `header-1` Sticky bar with a pill menu: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-2` Split bar: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-3` Info strip and slim bar: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-4` Transparent over the hero: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-5` Centre logo: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-6` Side drawer: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-7` Bottom tabs: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-8` Two-tier bar: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-9` Big wordmark: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `header-10` Announcement bar and minimal bar: Header. `sheets/<theme>/header-1280.png` and `sheets/<theme>/header-390.png`.
- `hero-1` Text beside a photo: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-2` Full-bleed image: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-3` Giant headline: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-4` Split colour block: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-5` Centred stack: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-6` Card on photo: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-7` Slideshow: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-8` Phone-first stack: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-9` Editorial: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `hero-10` Offer-led: Hero. `sheets/<theme>/hero-1280.png` and `sheets/<theme>/hero-390.png`.
- `trust-1` Figure row: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-2` Logo strip: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-3` Badge row: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-4` Tinted band: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-5` Dark strip: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-6` Divider line: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-7` Two columns: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-8` Stacked list: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-9` Card grid: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `trust-10` Quote strip: Trust. `sheets/<theme>/trust-1280.png` and `sheets/<theme>/trust-390.png`.
- `offers-1` Photo cards: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-2` Numbered rows: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-3` Menu list: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-4` Icon tiles: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-5` Grouped lists: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-6` Featured and list: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-7` Image-led grid: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-8` Alternating rows: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-9` Price table: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `offers-10` Carousel: Offers. `sheets/<theme>/offers-1280.png` and `sheets/<theme>/offers-390.png`.
- `about-1` Portrait over tint block: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-2` Story columns: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-3` Compact band: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-4` Split with values: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-5` Timeline: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-6` Big photo band: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-7` Team grid: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-8` A note from the owner: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-9` Dark band: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `about-10` Figures and story: About. `sheets/<theme>/about-1280.png` and `sheets/<theme>/about-390.png`.
- `process-1` Three numbered cards: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-2` Vertical timeline: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-3` Horizontal step bar: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-4` Alternating rows: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-5` Steps on a dark band: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-6` Chevron path: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-7` Simple list: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-8` Icon tiles: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-9` Sticky heading: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `process-10` Photo steps: Process. `sheets/<theme>/process-1280.png` and `sheets/<theme>/process-390.png`.
- `features-1` Icon grid: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-2` Checklist card: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-3` Text and list: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-4` Tinted tiles: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-5` Icon rows: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-6` Two groups: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-7` Chips: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-8` Numbered grid: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-9` Cards on a dark band: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `features-10` Expand and close: Features. `sheets/<theme>/features-1280.png` and `sheets/<theme>/features-390.png`.
- `gallery-1` Grid: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-2` Mixed heights: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-3` Carousel: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-4` Before and after: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-5` Full-width strip: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-6` One large, two small: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-7` Slideshow: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-8` Tilted cards: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-9` By group: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `gallery-10` Thumbnails: Gallery. `sheets/<theme>/gallery-1280.png` and `sheets/<theme>/gallery-390.png`.
- `pricing-1` Three plan cards: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-2` Comparison table: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-3` Two cards: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-4` Price list rows: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-5` Offer band: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-6` Monthly and one-time: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-7` Simple rows: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-8` Cards on a dark band: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-9` Range cards: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `pricing-10` One plan in the spotlight: Pricing. `sheets/<theme>/pricing-1280.png` and `sheets/<theme>/pricing-390.png`.
- `reviews-1` Card grid: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-2` Carousel: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-3` One large quote: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-4` Mixed heights: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-5` Source on top: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-6` Split: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-7` Dark band: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-8` Short rows: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-9` Two columns: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `reviews-10` First one large: Reviews. `sheets/<theme>/reviews-1280.png` and `sheets/<theme>/reviews-390.png`.
- `location-1` Address card: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-2` Hours table: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-3` Area pills: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-4` Address and hours: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-5` Details on a dark band: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-6` One line: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-7` Directions callout: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-8` Three cards: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-9` Several locations: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `location-10` Photo backdrop: Location. `sheets/<theme>/location-1280.png` and `sheets/<theme>/location-390.png`.
- `faq-1` Single column list: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-2` Two columns, heading stays in view: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-3` Grid of open cards: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-4` By group: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-5` Index and answers: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-6` Divided list: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-7` On a dark band: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-8` In a tinted card: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-9` Numbered: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `faq-10` Short and long: FAQ. `sheets/<theme>/faq-1280.png` and `sheets/<theme>/faq-390.png`.
- `cta-1` Highlight band: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-2` Dark band: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-3` Text and button: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-4` Photo with scrim: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-5` Card: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-6` Big button: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-7` Two buttons: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-8` Bordered box: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-9` With an icon: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `cta-10` Rounded band: Call to action. `sheets/<theme>/cta-1280.png` and `sheets/<theme>/cta-390.png`.
- `contact-1` Dark band with a form card: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-2` Form left, details right: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-3` Short form in the middle: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-4` Form on a surface: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-5` Booking card: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-6` Cards above the form: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-7` Photo backdrop: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-8` One line: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-9` Narrow form: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `contact-10` Numbered parts: Contact and booking. `sheets/<theme>/contact-1280.png` and `sheets/<theme>/contact-390.png`.
- `footer-1` Three columns: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-2` One row: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-3` Large wordmark: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-4` Centred stack: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-5` Contact block: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-6` Four columns: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-7` With a button: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-8` Light footer: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-9` Photo strip: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.
- `footer-10` Call to action above: Footer. `sheets/<theme>/footer-1280.png` and `sheets/<theme>/footer-390.png`.

## The sheets

One row per section type, one column per theme. Each cell names the sheet of that section type under that theme, at the computer's width and at the phone's width.

| Section type | Sunlit<br>`sunlit` | Clean & Modern<br>`clean-modern` | Warm & Inviting<br>`warm` | Luxury & Elegant<br>`luxury` | Bold & Edgy<br>`bold` | Playful & Fun<br>`playful` | Nature & Organic<br>`nature` | Retro & Nostalgic<br>`retro` | Corporate & Professional<br>`corporate` | Creative & Artistic<br>`creative` |
|---|---|---|---|---|---|---|---|---|---|---|
| Header<br>`header` | `sheets/sunlit/header-1280.png`<br>`sheets/sunlit/header-390.png` | `sheets/clean-modern/header-1280.png`<br>`sheets/clean-modern/header-390.png` | `sheets/warm/header-1280.png`<br>`sheets/warm/header-390.png` | `sheets/luxury/header-1280.png`<br>`sheets/luxury/header-390.png` | `sheets/bold/header-1280.png`<br>`sheets/bold/header-390.png` | `sheets/playful/header-1280.png`<br>`sheets/playful/header-390.png` | `sheets/nature/header-1280.png`<br>`sheets/nature/header-390.png` | `sheets/retro/header-1280.png`<br>`sheets/retro/header-390.png` | `sheets/corporate/header-1280.png`<br>`sheets/corporate/header-390.png` | `sheets/creative/header-1280.png`<br>`sheets/creative/header-390.png` |
| Hero<br>`hero` | `sheets/sunlit/hero-1280.png`<br>`sheets/sunlit/hero-390.png` | `sheets/clean-modern/hero-1280.png`<br>`sheets/clean-modern/hero-390.png` | `sheets/warm/hero-1280.png`<br>`sheets/warm/hero-390.png` | `sheets/luxury/hero-1280.png`<br>`sheets/luxury/hero-390.png` | `sheets/bold/hero-1280.png`<br>`sheets/bold/hero-390.png` | `sheets/playful/hero-1280.png`<br>`sheets/playful/hero-390.png` | `sheets/nature/hero-1280.png`<br>`sheets/nature/hero-390.png` | `sheets/retro/hero-1280.png`<br>`sheets/retro/hero-390.png` | `sheets/corporate/hero-1280.png`<br>`sheets/corporate/hero-390.png` | `sheets/creative/hero-1280.png`<br>`sheets/creative/hero-390.png` |
| Trust<br>`trust` | `sheets/sunlit/trust-1280.png`<br>`sheets/sunlit/trust-390.png` | `sheets/clean-modern/trust-1280.png`<br>`sheets/clean-modern/trust-390.png` | `sheets/warm/trust-1280.png`<br>`sheets/warm/trust-390.png` | `sheets/luxury/trust-1280.png`<br>`sheets/luxury/trust-390.png` | `sheets/bold/trust-1280.png`<br>`sheets/bold/trust-390.png` | `sheets/playful/trust-1280.png`<br>`sheets/playful/trust-390.png` | `sheets/nature/trust-1280.png`<br>`sheets/nature/trust-390.png` | `sheets/retro/trust-1280.png`<br>`sheets/retro/trust-390.png` | `sheets/corporate/trust-1280.png`<br>`sheets/corporate/trust-390.png` | `sheets/creative/trust-1280.png`<br>`sheets/creative/trust-390.png` |
| Offers<br>`offers` | `sheets/sunlit/offers-1280.png`<br>`sheets/sunlit/offers-390.png` | `sheets/clean-modern/offers-1280.png`<br>`sheets/clean-modern/offers-390.png` | `sheets/warm/offers-1280.png`<br>`sheets/warm/offers-390.png` | `sheets/luxury/offers-1280.png`<br>`sheets/luxury/offers-390.png` | `sheets/bold/offers-1280.png`<br>`sheets/bold/offers-390.png` | `sheets/playful/offers-1280.png`<br>`sheets/playful/offers-390.png` | `sheets/nature/offers-1280.png`<br>`sheets/nature/offers-390.png` | `sheets/retro/offers-1280.png`<br>`sheets/retro/offers-390.png` | `sheets/corporate/offers-1280.png`<br>`sheets/corporate/offers-390.png` | `sheets/creative/offers-1280.png`<br>`sheets/creative/offers-390.png` |
| About<br>`about` | `sheets/sunlit/about-1280.png`<br>`sheets/sunlit/about-390.png` | `sheets/clean-modern/about-1280.png`<br>`sheets/clean-modern/about-390.png` | `sheets/warm/about-1280.png`<br>`sheets/warm/about-390.png` | `sheets/luxury/about-1280.png`<br>`sheets/luxury/about-390.png` | `sheets/bold/about-1280.png`<br>`sheets/bold/about-390.png` | `sheets/playful/about-1280.png`<br>`sheets/playful/about-390.png` | `sheets/nature/about-1280.png`<br>`sheets/nature/about-390.png` | `sheets/retro/about-1280.png`<br>`sheets/retro/about-390.png` | `sheets/corporate/about-1280.png`<br>`sheets/corporate/about-390.png` | `sheets/creative/about-1280.png`<br>`sheets/creative/about-390.png` |
| Process<br>`process` | `sheets/sunlit/process-1280.png`<br>`sheets/sunlit/process-390.png` | `sheets/clean-modern/process-1280.png`<br>`sheets/clean-modern/process-390.png` | `sheets/warm/process-1280.png`<br>`sheets/warm/process-390.png` | `sheets/luxury/process-1280.png`<br>`sheets/luxury/process-390.png` | `sheets/bold/process-1280.png`<br>`sheets/bold/process-390.png` | `sheets/playful/process-1280.png`<br>`sheets/playful/process-390.png` | `sheets/nature/process-1280.png`<br>`sheets/nature/process-390.png` | `sheets/retro/process-1280.png`<br>`sheets/retro/process-390.png` | `sheets/corporate/process-1280.png`<br>`sheets/corporate/process-390.png` | `sheets/creative/process-1280.png`<br>`sheets/creative/process-390.png` |
| Features<br>`features` | `sheets/sunlit/features-1280.png`<br>`sheets/sunlit/features-390.png` | `sheets/clean-modern/features-1280.png`<br>`sheets/clean-modern/features-390.png` | `sheets/warm/features-1280.png`<br>`sheets/warm/features-390.png` | `sheets/luxury/features-1280.png`<br>`sheets/luxury/features-390.png` | `sheets/bold/features-1280.png`<br>`sheets/bold/features-390.png` | `sheets/playful/features-1280.png`<br>`sheets/playful/features-390.png` | `sheets/nature/features-1280.png`<br>`sheets/nature/features-390.png` | `sheets/retro/features-1280.png`<br>`sheets/retro/features-390.png` | `sheets/corporate/features-1280.png`<br>`sheets/corporate/features-390.png` | `sheets/creative/features-1280.png`<br>`sheets/creative/features-390.png` |
| Gallery<br>`gallery` | `sheets/sunlit/gallery-1280.png`<br>`sheets/sunlit/gallery-390.png` | `sheets/clean-modern/gallery-1280.png`<br>`sheets/clean-modern/gallery-390.png` | `sheets/warm/gallery-1280.png`<br>`sheets/warm/gallery-390.png` | `sheets/luxury/gallery-1280.png`<br>`sheets/luxury/gallery-390.png` | `sheets/bold/gallery-1280.png`<br>`sheets/bold/gallery-390.png` | `sheets/playful/gallery-1280.png`<br>`sheets/playful/gallery-390.png` | `sheets/nature/gallery-1280.png`<br>`sheets/nature/gallery-390.png` | `sheets/retro/gallery-1280.png`<br>`sheets/retro/gallery-390.png` | `sheets/corporate/gallery-1280.png`<br>`sheets/corporate/gallery-390.png` | `sheets/creative/gallery-1280.png`<br>`sheets/creative/gallery-390.png` |
| Pricing<br>`pricing` | `sheets/sunlit/pricing-1280.png`<br>`sheets/sunlit/pricing-390.png` | `sheets/clean-modern/pricing-1280.png`<br>`sheets/clean-modern/pricing-390.png` | `sheets/warm/pricing-1280.png`<br>`sheets/warm/pricing-390.png` | `sheets/luxury/pricing-1280.png`<br>`sheets/luxury/pricing-390.png` | `sheets/bold/pricing-1280.png`<br>`sheets/bold/pricing-390.png` | `sheets/playful/pricing-1280.png`<br>`sheets/playful/pricing-390.png` | `sheets/nature/pricing-1280.png`<br>`sheets/nature/pricing-390.png` | `sheets/retro/pricing-1280.png`<br>`sheets/retro/pricing-390.png` | `sheets/corporate/pricing-1280.png`<br>`sheets/corporate/pricing-390.png` | `sheets/creative/pricing-1280.png`<br>`sheets/creative/pricing-390.png` |
| Reviews<br>`reviews` | `sheets/sunlit/reviews-1280.png`<br>`sheets/sunlit/reviews-390.png` | `sheets/clean-modern/reviews-1280.png`<br>`sheets/clean-modern/reviews-390.png` | `sheets/warm/reviews-1280.png`<br>`sheets/warm/reviews-390.png` | `sheets/luxury/reviews-1280.png`<br>`sheets/luxury/reviews-390.png` | `sheets/bold/reviews-1280.png`<br>`sheets/bold/reviews-390.png` | `sheets/playful/reviews-1280.png`<br>`sheets/playful/reviews-390.png` | `sheets/nature/reviews-1280.png`<br>`sheets/nature/reviews-390.png` | `sheets/retro/reviews-1280.png`<br>`sheets/retro/reviews-390.png` | `sheets/corporate/reviews-1280.png`<br>`sheets/corporate/reviews-390.png` | `sheets/creative/reviews-1280.png`<br>`sheets/creative/reviews-390.png` |
| Location<br>`location` | `sheets/sunlit/location-1280.png`<br>`sheets/sunlit/location-390.png` | `sheets/clean-modern/location-1280.png`<br>`sheets/clean-modern/location-390.png` | `sheets/warm/location-1280.png`<br>`sheets/warm/location-390.png` | `sheets/luxury/location-1280.png`<br>`sheets/luxury/location-390.png` | `sheets/bold/location-1280.png`<br>`sheets/bold/location-390.png` | `sheets/playful/location-1280.png`<br>`sheets/playful/location-390.png` | `sheets/nature/location-1280.png`<br>`sheets/nature/location-390.png` | `sheets/retro/location-1280.png`<br>`sheets/retro/location-390.png` | `sheets/corporate/location-1280.png`<br>`sheets/corporate/location-390.png` | `sheets/creative/location-1280.png`<br>`sheets/creative/location-390.png` |
| FAQ<br>`faq` | `sheets/sunlit/faq-1280.png`<br>`sheets/sunlit/faq-390.png` | `sheets/clean-modern/faq-1280.png`<br>`sheets/clean-modern/faq-390.png` | `sheets/warm/faq-1280.png`<br>`sheets/warm/faq-390.png` | `sheets/luxury/faq-1280.png`<br>`sheets/luxury/faq-390.png` | `sheets/bold/faq-1280.png`<br>`sheets/bold/faq-390.png` | `sheets/playful/faq-1280.png`<br>`sheets/playful/faq-390.png` | `sheets/nature/faq-1280.png`<br>`sheets/nature/faq-390.png` | `sheets/retro/faq-1280.png`<br>`sheets/retro/faq-390.png` | `sheets/corporate/faq-1280.png`<br>`sheets/corporate/faq-390.png` | `sheets/creative/faq-1280.png`<br>`sheets/creative/faq-390.png` |
| Call to action<br>`cta` | `sheets/sunlit/cta-1280.png`<br>`sheets/sunlit/cta-390.png` | `sheets/clean-modern/cta-1280.png`<br>`sheets/clean-modern/cta-390.png` | `sheets/warm/cta-1280.png`<br>`sheets/warm/cta-390.png` | `sheets/luxury/cta-1280.png`<br>`sheets/luxury/cta-390.png` | `sheets/bold/cta-1280.png`<br>`sheets/bold/cta-390.png` | `sheets/playful/cta-1280.png`<br>`sheets/playful/cta-390.png` | `sheets/nature/cta-1280.png`<br>`sheets/nature/cta-390.png` | `sheets/retro/cta-1280.png`<br>`sheets/retro/cta-390.png` | `sheets/corporate/cta-1280.png`<br>`sheets/corporate/cta-390.png` | `sheets/creative/cta-1280.png`<br>`sheets/creative/cta-390.png` |
| Contact and booking<br>`contact` | `sheets/sunlit/contact-1280.png`<br>`sheets/sunlit/contact-390.png` | `sheets/clean-modern/contact-1280.png`<br>`sheets/clean-modern/contact-390.png` | `sheets/warm/contact-1280.png`<br>`sheets/warm/contact-390.png` | `sheets/luxury/contact-1280.png`<br>`sheets/luxury/contact-390.png` | `sheets/bold/contact-1280.png`<br>`sheets/bold/contact-390.png` | `sheets/playful/contact-1280.png`<br>`sheets/playful/contact-390.png` | `sheets/nature/contact-1280.png`<br>`sheets/nature/contact-390.png` | `sheets/retro/contact-1280.png`<br>`sheets/retro/contact-390.png` | `sheets/corporate/contact-1280.png`<br>`sheets/corporate/contact-390.png` | `sheets/creative/contact-1280.png`<br>`sheets/creative/contact-390.png` |
| Footer<br>`footer` | `sheets/sunlit/footer-1280.png`<br>`sheets/sunlit/footer-390.png` | `sheets/clean-modern/footer-1280.png`<br>`sheets/clean-modern/footer-390.png` | `sheets/warm/footer-1280.png`<br>`sheets/warm/footer-390.png` | `sheets/luxury/footer-1280.png`<br>`sheets/luxury/footer-390.png` | `sheets/bold/footer-1280.png`<br>`sheets/bold/footer-390.png` | `sheets/playful/footer-1280.png`<br>`sheets/playful/footer-390.png` | `sheets/nature/footer-1280.png`<br>`sheets/nature/footer-390.png` | `sheets/retro/footer-1280.png`<br>`sheets/retro/footer-390.png` | `sheets/corporate/footer-1280.png`<br>`sheets/corporate/footer-390.png` | `sheets/creative/footer-1280.png`<br>`sheets/creative/footer-390.png` |

Name: ______________________________

Day: ______________________________
