# Website Creator: the core journey

**Status:** superseded on 2026-11-24 by `vision.md` at the workspace root. The owner corrected several of this document's assumptions after it was written. Do not follow this document. Follow `vision.md`. It is kept only as background.

## 1. What this is

Website Creator is a public website where a small-business owner designs their own one-page website and then sends the design to the owner as a lead.

The visitor sees a complete sample site and walks down it from the header to the footer. Arrows on the left and right of each section flip through its layouts. A dropdown changes the theme of the whole site. A colour control changes the colours of the whole site. At the end, the visitor leaves contact details and sends the design.

The design arrives in an admin panel. There the owner opens it and downloads a complete site in the same Cloudflare Worker layout as the Website Redesign Kit, with the contact form already wired to Resend.

Two rules shape everything in this document:

1. **The preview and the download come from the same code.** What the visitor sees is what the owner downloads, apart from the editor controls.
2. **The kit's rules still apply.** Nothing invented reaches a client's live site. Contrast is computed, not judged by eye. Every check is proven to fail.

### Words used in this document

| Word | Meaning |
|---|---|
| Section | One band of the page: header, hero, services, about, process, FAQ, contact, footer |
| Layout | One design of a section. "Hero 2" is the second layout of the hero. Ten per section is the target |
| Theme | The look of the whole site: fonts, corners, shadows, spacing, motion, and a default colour set |
| Colour set | The colours of the whole site: a preset, or the visitor's own |
| Design | One visitor's choices: which sections, which layout of each, in which order, the theme and the colour set |
| Library | All themes, colour sets and layouts, plus the code that turns a design into pages |
| Generator | The part of the library that writes the site files |
| Client site | The site that is downloaded and later goes live for the visitor's business |

## 2. Assumptions to confirm

The staging question was not answered, so the design rests on the assumptions below. Each has a default. Correct any that are wrong.

| # | Assumption | If it is wrong |
|---|---|---|
| A1 | Build the whole journey first on a small library (3 themes, 3 layouts per section), then grow the library to 10 × 10 | Changes the build order, not the design |
| A2 | The customers are local service businesses that want a one-page site, the same audience as the kit | Adds section types such as menus or booking |
| A3 | In version 1 the visitor chooses the look and leaves contact details. They do not type their own wording. The download ships sample wording, which is flagged and must be replaced before launch | Adds an editing step to the builder. It is already planned as a later sub-project |
| A4 | The builder is free to use. There is no payment and no customer account. A shareable link saves a design | Adds checkout and accounts |
| A5 | The launch sections are header, hero, services, about, process, FAQ, contact and footer. Others follow | More designs in the library |
| A6 | There is one administrator, the owner, who signs in with a link sent to their email. There is no password | Adds user management |
| A7 | The builder runs on Cloudflare Workers (not Pages), with Cloudflare's own database (D1), on the owner's existing Cloudflare account | Changes sections 12, 13 and 14 |
| A8 | The project is a new folder named `website-creator`, outside OneDrive | Location only |
| A9 | The owner has a domain for the builder and will verify it in Resend | Lead emails and admin sign-in both need it |

## 3. Goals, and what "done" means

### Goals

1. A visitor can design a site on a phone or a computer in a few minutes, without an account.
2. Every theme works with every layout and every colour set.
3. The download deploys to Cloudflare from a GitHub repository with no edits, and sends both emails once `RESEND_API_KEY` is set and the sending domain is verified in Resend.
4. The owner's existing process keeps working. The kit's structure check runs on a downloaded site without changes.
5. Nothing invented can reach a client's live site without being noticed.

### Not in this sub-project

- The full library of 10 themes and 10 layouts per section. That is the next sub-project.
- Visitors typing their own wording, and the kit's questionnaire.
- AI features.
- Payment, customer accounts, photo upload and multi-page sites.

## 4. What it is built on

**Kept from the Website Redesign Kit**

- The Worker back-end: `index.js`, `inquiry.js` and `emails.js`. They become the back-end of every client site, with the hardening in section 12.
- The CSS patterns: the reset, the `.js` class so nothing is hidden without JavaScript, focus rings, the skip link, and reduced motion.
- The design rules: one `h1`, labels on every field, a 3:1 border on form fields, text that may wrap, and the 13-width layout sweep.
- The scripts. `check_site.py` runs on a downloaded site unchanged. Its layout sweep and its form test are rebuilt inside this project so they run automatically.
- The fonts Fraunces and Inter, with their licence files.

**Kept from the Templates folder (April)**

- The registry idea: a section type has a numbered list of layouts.
- The nine design personalities in `plan.md`. They become nine of the ten themes.
- The 22 old section designs, as ideas only. None of the code is reused.

**Left behind**

- The portal. About six tenths of its code is simulated or unreachable, and its API can start and stop programs on the machine.
- Next.js and Vercel for client sites.
- The Clerk and Supabase leftovers.

**Built new**

- The library (themes, colour sets, layouts, generator).
- The builder page, the send endpoint and the admin panel.
- The checks that prove all of it.

## 5. Approaches considered

| Approach | How it works | Verdict |
|---|---|---|
| **A. One library, static output** | Layouts are small components that are rendered to plain HTML, CSS and a little JavaScript. The same code fills the preview and writes the download. A client site has no framework and no build step, exactly like the kit | **Chosen** |
| B. React client sites | The mono-template's React sections ship to the browser and draw the page there | Rejected. The page is slower, it is empty without JavaScript, search engines see less, and it no longer matches the kit's layout or checks |
| C. Revive the mono-template | Keep Next.js and add the Cloudflare adapter | Rejected. It needs a build step on every client site, its 22 layouts hard-code their copy and colours, and the portal around it cannot go online |

A was chosen because it gives the fastest client sites, keeps them in the layout the kit already proves, and leaves plain files that an agent can polish safely.

## 6. The big idea: one library, three layers

A layout decides **where things go**. A theme decides **how things look**. A colour set decides **what colour they are**.

- Layouts never set a colour or a font.
- Themes never move anything.
- Colour sets never change a shape.

```
                 ONE LIBRARY  (src/site)
     themes  ·  colour sets  ·  layouts  ·  generator
                         |
          +--------------+---------------+
          |                              |
   the visitor's browser          the owner's browser
   live preview                   Download (admin panel)
          |                              |
   the same pages,                a complete site folder (.zip)
   from the same code             in the kit's Worker layout
```

The build tool is Vite, the UI framework is Preact, and the language is TypeScript. The builder needs a build step. Client sites do not.

### 6.1 A design is a small file

A design is a small JSON object. It lists the sections in order, with one layout number each, then the theme and the colour set.

```json
{
  "v": 1,
  "sections": [
    { "type": "header",  "layout": 2 },
    { "type": "hero",    "layout": 1 },
    { "type": "services", "layout": 3 },
    { "type": "about",   "layout": 1 },
    { "type": "process", "layout": 2 },
    { "type": "faq",     "layout": 1 },
    { "type": "contact", "layout": 1 },
    { "type": "footer",  "layout": 3 }
  ],
  "theme": "sunlit",
  "colours": { "preset": "teal-sun" }
}
```

For custom colours, `colours` holds the one or two colours the visitor picked, not the finished set:

```json
"colours": { "brand": "#2ec4b6", "highlight": "#f9d45c" }
```

Rules:

- Header, hero and footer are required. Header is first and footer is last.
- Each other section type appears at most once. It can be removed or moved.
- A design holds at most 12 sections, which leaves room for the section types added later.
- Layout numbers are never reused. A retired layout keeps its number.
- The whole design fits in a shareable link (section 9). The link holds the design in its `#` part, so no account and no database are needed to save one.

### 6.2 Colour roles

Every colour set defines the same list of roles. Layouts use roles and nothing else. The names come from the kit's own colour table, with names chosen for the job each colour does.

| Role | Used for | Must reach |
|---|---|---|
| `--bg` | Page background | |
| `--surface` | Cards, strips, the white form card | |
| `--tint` | The pale band | |
| `--ink` | Headings and the strongest text | 4.5:1 on bg, surface and tint |
| `--body` | Body text | 4.5:1 on bg, surface and tint |
| `--muted` | Labels and captions | 4.5:1 on bg, surface and tint |
| `--action` | Button fill and accent fill | 3:1 against bg, surface, tint and dark, so a button's edge is visible |
| `--action-hover` | Button fill on hover | Same as `--action` |
| `--on-action` | Text on the action fill | 4.5:1 on action |
| `--action-text` | Accent text and links on light bands | 4.5:1 on bg, surface and tint |
| `--action-light` | Accent text, links and icons on dark bands | 4.5:1 on dark and deeper |
| `--highlight` | The one thing to notice in a place: a word, the offer, the price | |
| `--on-highlight` | Text on the highlight | 4.5:1 on highlight |
| `--dark` | The dark band, such as the quote section | |
| `--deeper` | The footer | |
| `--on-dark` | Text on dark bands | 4.5:1 on dark and deeper |
| `--on-dark-soft` | Secondary text on dark bands | 4.5:1 on dark and deeper |
| `--line` | Hairlines | Decorative only |
| `--line-strong` | Dividers and pills | Decorative only. Never a form field |
| `--field` | Form-field fill | |
| `--input-border` | Form-field borders | 3:1 on surface and on field |
| `--error` | Error text and error borders | 4.5:1 as text and 3:1 as a border, on field |
| `--scrim` | The dark overlay on a photo | Set by the theme |

Text on a highlight always uses `--on-highlight`.

The generator also makes see-through steps such as `--ink-08` and `--on-dark-70`, so a layout never writes a raw `rgba()`.

The roles are about the job, not about light or dark. A theme on a dark background uses the same roles with dark values.

### 6.3 What a theme changes

| Group | What it controls |
|---|---|
| Type | Heading font, body font, the type scale, heading weight, letter spacing, case and line height |
| Shape | Corner sizes for cards, buttons, images and fields, and the border width |
| Depth | Shadows (none, soft or hard), and the card fill and border |
| Space | Section padding, gaps and card padding (compact or roomy) |
| Parts | Button shape and case, link underline, the small label above a heading, chip style, and what a card does on hover (lift, border, or nothing) |
| Bands | The background of the header and of the footer |
| Motion | None, calm or lively, and the reveal style. Reduced-motion is always respected |
| Texture | A page background texture, if the theme has one |

Switching theme changes every section at once, because the parts (buttons, cards, headings, fields, chips) are shared pieces that read these settings.

**The ten themes (target).** Nine come from `plan.md`'s design personalities. The tenth is the kit's own look, proven on a real job, and it is the default.

| Theme | In one line |
|---|---|
| Sunlit (default) | The kit's look: warm white, a soft serif for headings, pill buttons, soft shadows |
| Clean & Modern | White, a geometric sans, hairline borders, a strict grid |
| Warm & Inviting | Cream, rounded type, soft shapes, gentle motion |
| Luxury & Elegant | Deep colours, a fine serif, thin weights, slow reveals |
| Bold & Edgy | Dark, heavy type, sharp corners, hard lines |
| Playful & Fun | Bright, round shapes, diagonal bands, bouncy motion |
| Nature & Organic | Earth tones, organic shapes, calm motion |
| Retro & Nostalgic | Muted vintage colours, bordered sections, a typewriter feel |
| Corporate & Professional | Navy and grey, structured columns, many cards |
| Creative & Artistic | Mixed typefaces, freeform layouts, scroll-triggered art |

### 6.4 Colour sets and custom colours

**Presets.** A curated list, at least 8 at launch. The kit's three verified schemes (teal and yellow, forest, slate and clay) are the first three. Each preset is one to three seed colours plus a few hand-tuned roles, and every preset must pass every contrast pair in section 6.2.

**Custom colours.** The visitor picks a brand colour and may pick a highlight colour. The generator works out every other role from them. It works in a colour space called OKLCH, which lets it change how light or dark a colour is without shifting the colour itself:

- It changes lightness only. It never changes the visitor's hue.
- `--action-text` is the brand colour darkened until it passes on the three light bands.
- `--action-light` is the brand colour lightened until it passes on the two dark bands.
- `--action` is the brand colour adjusted until text can sit on it at 4.5:1, and until its edge is visible against every band.
- `--ink` is the brand colour taken very dark. `--body`, `--muted`, `--line` and `--dark` are steps of it.
- `--bg`, `--surface` and `--tint` are near-white with a little of the brand hue.
- If a role cannot be made to pass by changing lightness, that role falls back to a neutral and the result says which one. It never ships a failing pair.
- The result includes the contrast ratio of every pair.

**The test.** Ten thousand random colour pairs are run through the generator, and every pair must pass or fall back. The presets are also looked at by eye, because passing ratios do not guarantee a pleasing set.

### 6.5 The rule that makes it hold

**A layout's stylesheet may only use tokens.** No colour is written directly in a layout. A check reads every layout stylesheet and refuses a colour that is not `var(…)` with a known role, `currentColor` or `transparent`.

The kit's own stylesheet has 47 lines with hard-coded colours outside its token block. This check is what stops that from happening across 120 layouts.

## 7. Layouts: the contract

Every layout is one folder: a component, a stylesheet, and a short description.

```
src/site/sections/hero/2/
  index.tsx    the component
  style.css    styles, all written under the root class .s-hero-2
  meta.ts      name, description, background band, which interactions it uses
```

Every layout obeys these rules:

1. **Root element.** The root carries the layout's class, its section `id` (for example `id="faq"`), and its background band: page, surface, tint or dark. The header uses `<header>` and the footer uses `<footer>`.
2. **One heading.** Each section has one `h2`. The hero has the page's only `h1`.
3. **No business copy in the component.** Every piece of wording comes from the content. If an optional piece is missing, its element is left out. This is the kit's first rule for missing information.
4. **No dead links.** Navigation links are built from the sections that exist, so every link has a target.
5. **Tokens only**, as in section 6.5.
6. **Text may wrap.** No fixed height on anything that holds text, and no single-line rule on text whose length a business will decide. Grid and flex children that hold text get `min-width: 0`.
7. **Phone first.** Rules are written for the phone and added as the screen grows.
8. **Works without JavaScript.** Nothing is hidden unless JavaScript is running. A FAQ uses native expand/collapse elements. A carousel without JavaScript is a plain stack.
9. **No JavaScript of its own.** A layout names the interactions it uses (menu, expand/collapse, carousel, reveal, form). Each interaction is written once, shared, and only the ones in use are written into the client site.
10. **Accessibility baseline** from the kit: labels on every field, touch targets of 44px, a visible focus ring on every band, and reduced motion.
11. **Photo slots.** A layout says which photos it has. In version 1 every slot shows the same grey placeholder picture in the preview and in the download, so the two still match.

**Background rhythm.** Two neighbouring sections never share a band, unless both use the page background. If a visitor's choices would put two tinted sections side by side, the second one falls back to the page background. The preview and the download apply this rule in the same place, so they agree.

**Shared parts.** Buttons, cards, headings, small labels, chips, fields and photo slots are shared pieces. Layouts put them together and rarely style them. That is where a theme does most of its work.

### The small library for this sub-project

Eight sections with three layouts each, and three themes chosen to be as different as possible.

| Section | Layout 1 | Layout 2 | Layout 3 |
|---|---|---|---|
| Header | Sticky bar with a pill menu that drops down | Logo left, links in the middle, button right, on a surface with a hairline | A slim phone-and-hours strip above a narrow bar |
| Hero | Text beside a photo, with a price chip | Full-width dark or photo background, headline in the middle | A very large headline over a row of facts, no photo |
| Services | Three photo cards with a price line | Numbered rows with dividers | A two-by-two grid of icon tiles |
| About | Portrait over an offset tinted block, with figures | Story first, in two columns, with a pull quote | A compact band: small portrait, short bio, badges |
| Process | Three numbered cards | A vertical timeline | A horizontal step bar |
| FAQ | A single-column expand/collapse list | Two columns, heading stays in view | A grid of cards, all open |
| Contact | A dark band with numbered steps and a white form card | Form on the left, details on the right | A short form in the middle of the page |
| Footer | A deep footer with three columns | One row: mark, links, copyright | A large wordmark over links |

| Theme | Base | Type | Shape and depth | Why it is in the first three |
|---|---|---|---|---|
| Sunlit | Light | Soft serif headings, plain body | Pill buttons, soft shadows | The kit's proven look, and the default |
| Bold | Dark | Heavy sans headings | Sharp corners, hard borders, no shadows | Proves the roles work on a dark base |
| Grid | Light | Geometric sans | Small even corners, hairline borders | Proves a tight, flat look |

**Sample wording.** One fictional local-service business per industry starter, written to sound real. It follows the kit's content rules: no reviews, no guarantees, no credentials, and no claims a business would have to make good on.

## 8. The generator: what gets downloaded

The generator is one function: a design goes in, a complete folder of files comes out. It changes nothing outside itself, and the same design always gives the same files.

The folder has the kit's layout, so the kit's structure check runs on it unchanged:

```
<business>-site/
  wrangler.jsonc          the Worker's settings
  .gitignore
  README.md               the launch checklist, step by step
  HANDOFF.md              what was chosen, and everything still to replace
  check-site.mjs          lists anything that must be fixed before launch
  site.config.js          the business details, including the email enquiries go to
  public/
    index.html            the whole page
    styles.css            the theme, the colour set, and only the layouts in use
    script.js             only the interactions in use
    _headers              security headers and cache times
    robots.txt
    sitemap.xml
    fonts/                only the theme's fonts, with their licences
    images/               grey placeholder photos, at the right sizes
  src/
    index.js              the Worker
    inquiry.js            the form's endpoint
    emails.js             the two emails
```

**The email address enquiries go to** is in `site.config.js`, as the owner asked. The Worker reads it from that file. It starts as a marked sample value for the owner to replace.

**Client sites need no build step.** There is nothing to install. Cloudflare builds from the repository with `npx wrangler deploy`, as it does for the kit.

### Nothing invented reaches a live site

A downloaded site contains sample wording, because the visitor did not supply any. Each sample is marked in three ways:

- `data-sample` on the page element it fills.
- A `SAMPLE` comment beside the line in `site.config.js` and in the email wording.
- A list of every sample in `HANDOFF.md`.

`check-site.mjs` runs with Node and nothing else. It lists every sample marker, every placeholder photo, and every unset setting, and it does not pass while any remains. This is the kit's "blanks, not examples" rule, adapted to a site that starts with examples.

### The form on a client site

It follows the kit: the business's email goes first and alone decides success. The visitor's confirmation goes second. The page never promises a copy that was not sent.

Two additions:

- Without JavaScript, the form posts to the Worker, which answers with a simple page. The kit's form without JavaScript put the visitor's details into the address bar instead.
- The emails use the client site's own colour set, which the generator writes into them.

### Spam protection on a client site

- A hidden spam field, as in the kit.
- The request must come from the site's own pages.
- A rate limit of 5 requests a minute per visitor, set in `wrangler.jsonc`. It needs no dashboard step.
- An optional Cloudflare Turnstile bot check. It switches on when the owner adds two settings on the Worker, and stays off otherwise, so a site loads no third-party script until it needs one.

## 9. The builder page

The page **is** the website. A slim, neutral toolbar sits above it. Every band below is the visitor's site.

```
+-----------------------------------------------------------------------------+
| Wordmark   Theme [Sunlit v]  Colours [swatch]   Desktop | Tablet | Phone    |
|                                            Copy link        Send my design |
+-----------------------------------------------------------------------------+
|  <   Header  .  2 of 10  .  "Links in the middle"   >       up down remove  |
|  ------------------------------------------------------------------------   |
|  <   Hero  .  1 of 10  .  "Text beside a photo"   >          up down remove  |
|                                                                              |
|  <   Services  .  3 of 10  .  "Numbered rows"   >            up down remove  |
|   ...                                                                        |
|                          [ + Add a section ]                                 |
|  <   Footer  .  3 of 10  .  "Large wordmark"   >                              |
+-----------------------------------------------------------------------------+
|  Send my design                                                              |
|  Name   Email   Phone (optional)                                              |
|  Business name   Town or area   Tell us about your business (optional)        |
|  [ Send ]       "We only use these details to reply to you."                  |
+-----------------------------------------------------------------------------+
```

**Cycling a section.** Arrows sit at the left and right edges of each section and appear when it is hovered or focused. On a phone they are a small always-visible bar under the section. The arrows are real buttons, so they work by keyboard. The label names the layout and reads it to a screen reader. Swapping keeps the page still: only that section is replaced, and the scroll position does not move.

**Theme dropdown.** Lists every theme with a small sample of its heading type and its colours. Choosing one changes the whole site at once, with no reload.

**Colours.** Swatches for the presets, then a brand colour picker and an optional highlight picker. The panel shows the contrast result, so a visitor can see that their colour is readable.

**Add, move, remove.** "Add a section" lists the sections not yet on the page and adds one before the footer. Up and down move a section. The header and footer cannot be moved or removed.

**Phone, tablet and desktop.** The preview narrows to 390px, 768px or the full width.

**Copy link.** Puts the whole design in the link, so the visitor can come back later or show a partner.

**Industry starting points.** On the first visit the visitor picks the kind of business: home cleaning, lawn and garden care, or plumbing and repairs in this sub-project. The page then starts with a recommended section order, theme and colour set, and wording for that trade.

**Surprise me.** Picks a random theme, colour set and layout for every section.

### How the preview works

The site is drawn inside a frame so that its styles cannot leak into the toolbar. The builder writes the same pages into the frame that the generator would write to disk, then adds the editor controls. A theme change updates the frame's settings in place. A layout change replaces that one section.

## 10. Sending a design

The visitor fills in the send panel and presses Send.

1. The browser sends the design and the contact details to `/api/submit`, with a Turnstile token.
2. The server checks, in this order: the request size, the rate limit, that the request comes from the builder's own page, the Turnstile token, and the design against the library that is live right then.
3. The design is stored. This is the record that counts.
4. Two emails follow, without making the visitor wait: one to the owner with the details and a link to the admin panel, and one to the visitor with a link back to their design.

If an email fails, the design is still stored and the failure is logged. A visitor is never told a design was sent when it was not stored.

**Limits.** Name up to 80 characters, email up to 120, phone up to 30, business name and town up to 80 each, the description up to 1,500. The whole request at most 64 KB.

**Privacy.** The stored record holds what the visitor typed and the time it arrived. It holds no IP address and sets no tracking cookie. The send panel says what the details are used for.

**The builder's own email.** It is sent through Resend from the builder's own domain, so the builder needs its own `RESEND_API_KEY` and its own verified domain.

## 11. The admin panel

**Signing in.** The owner types their email address. If it is the administrator's address, a one-time link is emailed. The link signs them in for 12 hours. There is no password to lose or to guess.

- The response is the same whether or not the address matches, so nothing reveals the administrator's address.
- A link works once and expires after 15 minutes.
- Attempts are rate-limited.
- If the administrator's address, the sending key or the session secret is not configured, the admin panel stays closed. It never falls back to being open.

**Inbox.** Newest first: when it arrived, the business name, the contact name, the town, the theme and the status. Filter by status, search by name, email or business. Fifty to a page.

**One design.** The visitor's design, drawn live and read-only, beside the contact details, a summary of the choices, and a notes box. Status: new, contacted, quoted, won or lost.

**Download.** Pressing it builds the site in the owner's browser and saves `<business>-website-<date>.zip`. It is built in the browser and not on the server, because the free Cloudflare plan limits each server request to 10 milliseconds of processing, and building and packing a site can take longer.

**Older designs.** A record stores the library version it was made with. If the library has changed since, the panel says so before the owner downloads.

## 12. Safety and spam protection

| Where | Protection |
|---|---|
| Sending a design | Turnstile, Cloudflare's own bot check, always on. A missing Turnstile secret blocks sending rather than allowing it |
| Sending a design | 5 sends a minute per visitor |
| Admin sign-in | Emailed one-time link, single use, 15-minute expiry, 3 attempts a minute per visitor |
| Admin pages | A signed session cookie that scripts in the page cannot read, sent only to the builder's own site, and refused on requests that come from another site |
| Every secret | Stored on the Worker in the Cloudflare dashboard. Never in the code or the repository |
| Client-site form | Hidden spam field, same-site check, rate limit, optional Turnstile (section 8) |
| Visitor and owner text | Shown as text, never as markup, on the page and in emails |
| Every page and file | Security headers and cache times from a `_headers` file. The kit has none |

The rate limits use Cloudflare's rate-limit binding, which is generally available. The documentation I read does not say whether every plan has it, so the first task of Increment 1 confirms it on the owner's account. If it is not available, the fallback is a counter table in the database.

## 13. Checks

The kit's three habits apply: measure, then look. A check that was not run is reported as not run. Every check is proven to fail.

| Layer | What it checks | How |
|---|---|---|
| Colour | Every contrast pair for every preset, and for 10,000 random custom colours | Unit tests |
| Tokens | No layout stylesheet contains a raw colour | Unit tests over every layout |
| Designs | Invalid designs are refused. A shared link gives back the same design | Unit tests |
| Generator | The same design gives the same files. Text typed by a visitor appears as text | Unit tests |
| Generated site | Files exist and are consistent. The kit's `check_site.py` passes on it unchanged. The Worker bundles. Every path of the form: 15 or more cases with the sending service replaced by a stub | Tests that write a site to a temporary folder and run on it |
| Layout | No sideways scroll at 13 widths, from 320px to 1920px, with normal wording, with long wording and with the minimum | Playwright, the kit's sweep rebuilt. About 2,800 measurements in this sub-project |
| Accessibility | The automated audit on every layout and theme, plus the kit's contrast check of the form card in every state | Playwright |
| Weight | A client site's first screen on a phone is at most 300 KB in 15 requests | Test |
| Whole journey | Design, share, send, appear in the admin panel, download, unpack | Playwright against a local copy with test keys |
| Proven to fail | A layout that overflows, a stylesheet with a raw colour, a preset that fails contrast, a script hidden in a text field, a broken link. Each must be reported | Tests with known-bad examples. The run fails if one of them passes |
| By hand, before each release | Screenshots of every layout under every theme, looked at by the owner. Lighthouse on a phone at 95 or higher. One real deploy, and one real labelled email | The owner, following the kit's checklist |

## 14. Running and deploying the builder

| Command | What it does |
|---|---|
| `npm run dev` | Runs the builder and its server locally, with a local copy of the database |
| `npm test` | Unit tests |
| `npm run check` | Types, lint, unit tests, layout sweep, accessibility and the generated-site tests |
| `npm run gallery` | Builds a page showing every layout under every theme, for screenshots and review |
| `npm run deploy` | Applies database changes, builds, and deploys |

**One deploy.** Cloudflare serves the app's files and runs the server code from the same Worker. Requests to `/api/` reach the server. Everything else gets the app.

**From GitHub.** The repository is connected to Cloudflare, as for the kit. The deploy command is `npm run deploy`. Every push to `main` goes live.

**One-time setup, in the Cloudflare dashboard**

1. Create the database and put its ID in `wrangler.jsonc`.
2. Add three secrets: `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY` and `SESSION_SECRET`.
3. Add two settings: the administrator's email address, and the public key of a new Turnstile widget for the builder's domain.
4. Attach the domain, and verify that domain in Resend.

**The free plan is enough.** One hundred thousand server requests a day. Files are free and unlimited. The database allows five million reads and one hundred thousand writes a day.

**The builder's own wording.** The builder needs a wordmark, a line about the service, the "what happens next" text and a privacy note. These start as marked samples in one settings file, and `npm run check` lists any that are still unfilled. The owner writes them.

## 15. Build order: three increments

Each increment ends with something that works and is deployed.

### Increment 1: the library and the generator

The colour roles and their tests, the three themes, the 24 layouts, the contract checks, the generator, and the client-site Worker with its hardening. No builder page yet. A gallery page stands in for it.

**Done when**

1. `npm run check` passes, and every check has been shown to fail.
2. The owner has looked at the gallery and approved the three themes.
3. A downloaded site has been pushed to GitHub, imported into Cloudflare as a Worker, and deployed with no edits. With `RESEND_API_KEY` set and the domain verified in Resend, one real labelled test produced both emails.

Increment 1 goes first because "the download is ready to deploy" is the riskiest claim in the whole product.

### Increment 2: the builder page

The live preview, the arrows, the theme dropdown, colours, add/move/remove, the device sizes, the shareable link, industry starting points, "Surprise me", the send panel and `/api/submit` with its emails.

**Done when**

1. The whole journey test passes from design to stored record.
2. On a phone, a visitor can design and send a site.
3. The builder is deployed, and a real send arrived in the database and in the owner's inbox.

### Increment 3: the admin panel

Sign-in by emailed link, the inbox, the design view, notes and status, and the download.

**Done when**

1. The owner can sign in from the link, open a design and download it.
2. The downloaded file passes Increment 1's checks and deploys.

After each increment is approved, its implementation plan is written and reviewed before any code.

## 16. Later sub-projects

| Sub-project | What it adds |
|---|---|
| The library to 10 × 10 | The other 7 themes, the other 7 layouts of each section, and more section types: call to action, figures, pricing, what's included, service area, who it's for, gallery, reviews |
| Content | Visitors type their own wording. The kit's questionnaire becomes a step. The price estimate joins the form. A download arrives as a finished content sheet |
| AI helpers | Copy help, pre-fill from an existing profile or site, and an assistant in the admin panel. Keys stay on the server. AI may draft a marketing line, labelled as drafted. It never writes a price, a review or a credential |
| Growth | Logo-to-colours, photo upload with automatic cropping, sample photos in the preview, popularity statistics, packages and prices, a review-collection link |

**Sample photos.** The preview could show real sample photos while the download keeps grey placeholders. That would be the one deliberate difference between the two, and it should be decided when the library grows.

## 17. Risks

| Risk | Answer |
|---|---|
| 120 layouts × 10 themes produce combinations that look wrong | Tokens only, enforced by a check. The full layout sweep on every combination. Screenshots looked at by the owner before anything ships |
| The rate-limit binding is not on the owner's plan | Confirmed in the first task of Increment 1. Fallback: a counter table in the database |
| A visitor expects the live site to equal the preview, with their own content | Every layout is swept with long wording and with the minimum. The owner's polishing step is in `HANDOFF.md` |
| A download is made with a library that has changed since | The record stores the library version. The panel warns before download |
| Resend needs the domain verified, which the builder cannot do | It is a step of the generated `README.md` and of the kit's launch notes |
| The owner is the only administrator | A new link is sent whenever it is needed. Rotating the session secret signs out every device at once |
| Scope grows into content and AI | Both are separate sub-projects with their own plans |

## 18. Notes on the workspace

- The Templates folder holds four `node_modules` folders, about 90,000 files, all synced by OneDrive. Syncing during a build causes locked files and slow saves on Windows. The new project is better placed outside OneDrive, or OneDrive should be told not to sync `node_modules`.
- `Templates/cleaning-modern/.clerk/.tmp/keyless.json` is a real development sign-in key that no code uses. It is outside git and synced by OneDrive. It should be deleted. Nothing has been changed.
- The kit is never modified by this project. The generated layout conforms to the kit, not the other way round.
