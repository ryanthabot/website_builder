# Vision

Website Creator is a public website where a small-business owner designs their own one-page website, adds their own wording and photos, and sends the design to the owner as a lead. In the admin panel the owner opens the design as a demo site, goes back and forth with the client until it is confirmed, and downloads a complete project that is ready to deploy. An agent then turns the template into the client's finished site and puts it online through GitHub and Cloudflare, with the contact form already wired to Resend.

It is the owner's business: a way to bring in customers for custom websites. Whatever a client chooses, the download must be complete, so the service is instant for every choice. There are over a quadrillion possible sites, so nothing is built ahead per combination. Every site is assembled from parts, by the same code that draws the preview.

The downloaded site has the layout of the owner's Website Redesign Kit and obeys that kit's rules. The kit sits beside this file, in the folder `Website Redesign Kit/`. `plan.md` sits beside this file too. It gives the order of work, the contracts and the checks for each piece.

The factory scores every piece of work against this file. When a proposal and this file disagree, this file wins. When `plan.md` and this file disagree, this file wins as well. Where this file is silent, ask the owner instead of guessing.

## Goals

Everything below must exist before the builder is announced or shared with clients. It may run on its free address for testing during the build, unlisted. Nothing goes live with a partial library.

- **The full library.**
  - 10 themes: Sunlit (the default, the kit's own look), Clean & Modern, Warm & Inviting, Luxury & Elegant, Bold & Edgy, Playful & Fun, Nature & Organic, Retro & Nostalgic, Corporate & Professional, Creative & Artistic.
  - 15 section types: header, hero, trust, offers, about, process, features, gallery, pricing, reviews, location, FAQ, call to action, contact and booking, footer.
  - 10 layouts for each section type: 150 layouts. Every layout must look right under every theme and every colour set.
  - At least 8 colour sets, plus the visitor's own colours.
  - Starting designs: finished sites for each industry group listed under "Target users", at least two per group. A visitor changes one of these instead of facing 150 layouts cold.
- **A builder page that works on a phone and needs no account.**
  - The page is the website, from header to footer.
  - Arrows on the left and right of each section cycle through its 10 layouts and say which one is showing.
  - A dropdown changes the theme of the whole site at once.
  - A colour control changes the colours of the whole site: a preset, or the visitor's own brand colour.
  - Sections can be added, removed and moved. A site has at least 4 sections and may use all 15 types. Header is first and footer is last. Offers, features, gallery and call to action may each appear more than once, each with its own wording and layout. No site has more than 20 sections.
  - A content step takes the visitor's own wording, following the kit's questionnaire: business name, what they offer and the prices, hours, address or areas served, their story, FAQs, and their real reviews. Anything they skip is left off the site.
  - Visitors upload their own photos and drag each one to choose what stays in frame. A slot left empty stays a marked placeholder for the owner to fill.
  - The visitor can preview at phone and desktop widths, save, and come back later through a private link.
- **Sending.** The visitor leaves contact details and sends the design. They tick a box to say they have read the Privacy policy and the Terms of use. It is stored, and that stored record is the source of truth.
- **Legal pages, on both sites.**
  - The builder's own site has five pages: Privacy policy, Terms of use, Service agreement, Cookie policy and Accessibility statement. They are linked from the footer of every page.
  - Every client site has four: Privacy policy, Terms of use, Cookie policy and Accessibility statement. The service agreement is the owner's contract with the client, so it belongs to the builder only.
  - Each page is written from what its own site really does: what its form asks for, what it stores, which services carry the data and which cookies it sets. It is built from the same lists that build those things, so it cannot drift from them.
  - What only a person can know is a marked blank: the legal name, the address, where the business operates, how long enquiries are kept. A blank is never filled with a guess.
  - The wording is a draft until a lawyer chosen by the owner has read it. This project does not give legal advice, and no agent says that a page is legally compliant.
- **A visitor can accept or reject cookies.**
  - By default, neither site sets a cookie that is not strictly needed. The builder sets one only to keep an administrator signed in, and one to remember a cookie choice. A client site sets none.
  - When the owner switches on a statistics or advertising tool, that site shows a banner. "Accept" and "Reject" are the same size and equally easy to find. Nothing from such a tool loads before a choice is made.
  - The choice is remembered for a year and can be changed from the Cookie policy page.
  - The Cookie policy lists every cookie by name, purpose and lifetime.
- **The owner's own public site.** Besides the builder, the owner's site has pages that sell the service: a home page, prices, how it works, a blog, and the legal pages.
  - Every public page holds its real content in its HTML, before any script runs, so a search engine can read it without running code.
  - The designer loads only when a visitor comes to it. The rest of the page stays fast.
  - A wrong address answers "page not found" with the proper status. Private links and admin pages are kept out of search engines.
- **Search and speed.**
  - Every public page on both sites has one title, one description, one `h1`, the links used for sharing, and structured data that repeats what is on the page and adds nothing.
  - A sitemap lists every public page and nothing else.
  - Lighthouse on a phone: performance 95 or higher, and 100 for accessibility, best practices and search engine optimisation.
  - A blog post is written by a person, has an author and a date, and says only true things.
  - What is not promised: a position on Google. The code makes a page readable, fast and correctly described. Where it ranks also depends on its content, its links, its reviews and time. Nothing in this project claims otherwise.
- **An admin dashboard** with password sign-in, for the owner and any admins they add.
  - An overview (new, waiting on the client, approved, not yet downloaded), an inbox with filters and search, and a team page to add, disable and reset admins.
  - "View template" opens a submitted design as a demo site: the full page, with no editor controls.
  - Statuses: new, in review, changes requested, approved. Downloads are tracked separately: when, which version, and how many times.
  - A separate paid status (unpaid, deposit paid, paid) that a human sets by hand.
- **A review loop between owner and client.**
  - A private link shows the client the demo site with a message thread beside it. A message can point at one section.
  - Every change saves a new version, and earlier versions stay listed. The client changes the design through their link. An admin can also change it in the panel, to show an alternative.
  - The client presses "I approve this design" on one version. They confirm their facts and that they may use the photos. The time and the version are recorded.
  - A change after approval makes a new, unapproved version, and the panel shows that the design changed.
- **A download that is complete, whenever the owner wants it.** One click builds a zip in the owner's browser, of the approved version or of any other version the owner picks. The panel warns when the version is not the approved one. The zip contains:
  - A Cloudflare Workers project in the kit's layout, with no build step and nothing to install: `wrangler.jsonc`, `public/` (the page, four legal pages, styles, script, security headers, robots, sitemap, fonts with their licences, images) and `src/` (the Worker, the form endpoint, the two emails).
  - `site.config.js`, which holds the business details, including the email address that enquiries go to.
  - `README.md` with the launch checklist, a plain-language setup guide for a client who puts the site online themselves, and `HANDOFF.md`, the brief for the agent.
  - `check-site.mjs`, which lists everything that must be fixed before launch.
  - Everything the agent needs, so that nothing has to be found in another folder: the approved design, the conversation, the client's content, and which items are still samples or placeholders.
  - Support for both ways to go live: the owner's agent pushes the project to a new GitHub repository and connects Cloudflare, or the client uploads the zip to GitHub and sets up Cloudflare and Resend by following the guide.
- **A client site that needs only three things to go live.** `RESEND_API_KEY` set as a Cloudflare secret, the site's domain verified in Resend, and the email address in `site.config.js`. The form works, with spam protection, and sends the kit's two emails.
  - Its four legal pages are complete as generated, except for the few details only the client knows. Those are marked and listed in `check-site.mjs` and `HANDOFF.md`, in the same way as sample wording.
  - A statistics tool is off unless the owner chooses one at download. The choice is made once, and the banner, the Cookie policy and the security policy of that site all follow from it.
- **A builder that runs on Cloudflare Workers** on the owner's existing Cloudflare account and its free plan, with Cloudflare's database (D1) and file storage (R2). It starts on the free `workers.dev` address. The owner adds a domain later.
- **Build order.** Stage 1 comes first, and is finished and verified before any other starts, because everything else is built on its contracts. Stages 2, 3 and 4 then run at the same time, each in its own folders. Stage 5 comes last.
  1. The engine and its checks: colour roles, themes, the section contract, the generator, the client-site Worker, and the tests that prove the checks can fail.
  2. The library, grown to all 150 layouts.
  3. The builder page, with content and photos, the owner's public pages, the blog and the legal pages.
  4. The admin dashboard and the review loop, with the ways a person's data can be deleted or handed over.
  5. The owner's launch checks: every layout looked at under every theme, a real deploy of a downloaded site, one real labelled email, a lawyer's reading of the legal pages, and the site shown to the search engines.

## Target users

- **Small-business owners, who are the owner's prospective clients.** Any business that needs one page: restaurants, cafés, shops, trades, salons, clinics, gyms, professional services, venues and others. They need to see what they would get before they pay. They need to choose without jargon, mostly on a phone, and without an account. They need it to be fast.
  - Industry groups with starting designs at launch: home services and trades; restaurants, cafés and food; retail shops; beauty and wellness; health, fitness and care; professional services; creative services and events; pet services; auto services; teaching and lessons.
- **The owner, who runs this as a business.** They need every lead in one place. They need to review with a client without losing track, and to download a complete project at any moment. They need to trust that whatever a client chose is ready.
- **Admins the owner adds.** They have the same tools as the owner.
- **The owner's agents.** This includes the factory that works from this file, and the agent that finishes each client site. They need this file, complete downloads, briefs with nothing ambiguous, and checks they can run.
- **Visitors to client sites.** These are the clients' customers, and most of them are on phones. They need a fast, readable and trustworthy page, and a form that works.
- **People who find the owner's site through a search.** They are future clients who do not know the builder exists yet. They need an answer they can read on a phone, quickly, and a clear next step.

## Principles

- Small, well-tested changes. One behaviour per change. No drive-by refactors, and no rewriting a working file to style it differently.
- Keep the public API stable. A saved design must render the same site after any change. Treat five things as public API: the design file format, the colour roles, the section contract, the layout of the generated project, and the names `RESEND_API_KEY` and `site.config.js`. Change them only by adding, or with a migration that keeps old designs working.
- **One library, three layers.**
  - A layout decides where things go. A theme decides how things look. A colour set decides what colour they are.
  - Layouts never set a colour or a font. Themes never move anything. Colour sets never change a shape.
  - The preview and the download come from the same code. The only visible difference is the editor controls. The same design always gives the same files.
- **Assembled, never pre-built.**
  - No combination is built, stored or checked one by one.
  - What is checked: every layout under every theme, the rules for how sections join, and a few hundred whole sites.
  - The joining rules: every navigation link has a target. There is one `h1`, then one `h2` per section in page order. Two neighbouring sections never share a background, unless both use the page background.
- **The contract for every layout.**
  - One folder per layout: the component, a stylesheet written under its own root class, and a short description.
  - The root carries the layout's class, its section `id`, and its background band (page, surface, tint or dark).
  - No business wording inside a layout. Every piece of text comes from the content. If an optional piece is missing, its element is left out.
  - Text may wrap. No fixed height on anything that holds text. No single-line rule on text whose length a business will decide.
  - Phone first. Nothing is hidden unless JavaScript is running.
  - No JavaScript of its own. A layout names the interactions it uses (menu, expand and collapse, carousel, reveal, form). Each interaction is written once and shared.
  - The kit's accessibility baseline: a label on every field, touch targets of 44px, a visible focus ring on every band, and reduced motion respected.
  - The standard is WCAG 2.2 level AA. Automated tools find only part of the problems, so a person also checks each release with the keyboard only, at 200% zoom, with a screen reader, and with reduced motion switched on.
- **Colour.**
  - Every colour set fills the same roles: `--bg`, `--surface`, `--tint`, `--ink`, `--body`, `--muted`, `--action`, `--action-hover`, `--on-action`, `--action-text`, `--action-light`, `--highlight`, `--on-highlight`, `--dark`, `--deeper`, `--on-dark`, `--on-dark-soft`, `--line`, `--line-strong`, `--field`, `--input-border`, `--error`, `--scrim`.
  - A layout uses these roles and nothing else. No raw colour and no hard-coded font. A check reads every stylesheet and refuses anything else.
  - Contrast is computed, never judged by eye: 4.5:1 for text, and 3:1 for large text, button edges and field borders, on every band the element appears on.
  - Presets must pass every pair. A custom colour set is worked out from the visitor's brand colour (and an optional highlight colour) by changing lightness only, never the hue. A role that cannot pass falls back to a neutral and says so. No failing pair is ever shipped.
  - A theme changes the fonts, the type scale, corner sizes, borders, shadows, spacing, the shape of buttons, cards, chips and fields, the backgrounds of the header and footer, the motion, and an optional texture.
- **The kit's rules.**
  - Publish only what the client supplied. Never invent a review, a customer, a price, an hour, a guarantee or a credential.
  - When information is missing, leave the element out, or use something true and general such as "Free quote". Never a plausible guess.
  - Reviews appear only when the client supplied them.
  - There are three kinds of content, and each is treated differently. Facts (prices, hours, areas, contact details, what is included, credentials, guarantees, reviews, and the names of what is sold) come from the client only. Marketing lines (headlines, descriptions, the story, the steps) may start from an example. Interface text (button labels, form messages) belongs to the builder.
  - A fact is exported only when the client typed it. An example of a fact is shown as a hint and is never exported. A marketing line that still shows its example is exported and flagged as drafted, for the client to confirm.
  - Examples must be flagged. A marketing line that is still an example carries `data-sample` on its element and a line in `HANDOFF.md`. An unset business detail carries a `SAMPLE` comment in `site.config.js`. `check-site.mjs` does not pass while any sample marker or placeholder photo remains.
  - Look at every photo. The client's photos are reviewed in the panel before download.
  - Measure, then look. Scripts give numbers. A person looks at screenshots.
  - A check that was not run is reported as not run.
  - Prove that a check can fail.
  - "Ready after the API key" also means the domain is verified in Resend. Say so wherever the launch steps are written.
- **Nothing is tracked before a yes.**
  - A cookie that is not strictly needed is set only after the visitor chose "Accept". A script that watches what visitors do is not loaded before that.
  - A site that uses no such tool shows no banner. A banner for the sake of one teaches people to click "Accept" without reading.
  - "Reject" is never smaller, further away, paler or slower than "Accept". Nothing is ticked in advance. Closing the banner is not a yes.
  - The tools are one list. The banner, the Cookie policy, the security policy and the test that nothing loads early all read that list.
- **A legal page tells the truth about its own site.**
  - It is built from what the site does: the fields its form asks for, the tables it stores, the services that carry the data, the cookies it sets.
  - What only a person can supply is a marked blank, in the kit's own way: reported, never filled with something plausible.
  - A draft is labelled a draft until the owner's lawyer has read it. Whether a page is legally enough is a lawyer's decision, never an agent's.
  - What a policy promises can be done. A visitor can delete their own design through their private link. The owner can delete one, or hand over everything stored about it.
- **Search engines read what a person reads.**
  - The content of a public page is in its HTML. A script may add to a page. It is never the only place the page's content exists.
  - Every page says what it is with one `h1`, one title and one description, and no two pages share them.
  - Structured data repeats what is visible and adds nothing.
  - There is no trick to rank higher: no hidden text, no pages made only for search engines, no copied content, no bought links, no invented reviews or statistics. The owner's own site obeys the content rules it asks of its clients.
- **The owner's own wording is the owner's.** Agents may draft the public pages and the legal pages, marked as drafts with blanks. The owner writes the blog posts, or has them written, and a person reads every post before it is published.
- **A client site stays simple.**
  - Plain HTML, CSS and a little JavaScript. No framework, no build step, no packages.
  - Fonts and images are hosted on the site. No third-party script loads unless the owner switches one on. When one is switched on, the visitor is asked first.
  - Secrets live on the Worker in the Cloudflare dashboard, never in code and never in the repository.
  - Text typed by a visitor is shown as text, never as markup, on the page and in emails.
- **The builder stays small, cheap and safe.**
  - On the free plan a server request gets 10 milliseconds of processing. Heavy work therefore runs in the browser: drawing the preview, building the zip, resizing photos and hashing passwords.
  - Fail closed. If a secret or a setting is missing, the feature stays off or locked. It never falls back to being open.
  - The private link is the key. Whoever holds it can view, comment on, change and approve that design. Links are unguessable, are never listed, and their pages are kept out of search engines. So are the admin pages: both are sent with a header that tells search engines not to list them, whatever a page itself may say.
  - The database holds no IP address and no tracking data. Nothing about a visitor is kept beyond what they typed and the times things happened.
  - Photos stay in the visitor's browser until they save or send. They are then uploaded once, behind the same bot check, with limits on size and number.
  - Drafts that are never sent, and their photos, are deleted after 30 days.
  - Email is a courtesy, never the record. Until the owner has a verified domain, Resend only delivers to the owner's own address, so the review conversation lives on the review page.
  - Slow password hashing runs in the admin's browser. The server stores and compares a hash of the result. An admin can issue a one-time sign-in link to another admin, so a reset never depends on email.
- **How the project is worked on.**
  - The Website Redesign Kit sits beside this file, in the folder `Website Redesign Kit/`, and is never modified. Read its five documents before changing anything that produces a client site. Build on its starter code for the client-site Worker. Generated sites keep the kit's layout, and the kit's structure check must pass on them unchanged.
  - Nothing is reused from the owner's old Templates folder. The portal, the mono-template and the Next.js projects are not part of this project.
  - A layout number is never reused. A retired layout keeps its number. Theme, section, colour-set and role names are never renamed.
  - The project is the folder that holds this file. It is a git repository, and it is kept outside OneDrive.
  - Its layout: the library in `src/site/`, the builder page in `src/builder/`, the client's review page in `src/review/`, the admin dashboard in `src/admin/`, the code those pages share in `src/shared/`, the server in `src/server/`, database migrations in `migrations/`, the owner's public pages in `src/pages/`, and their wording in `content/`.
  - The technical choices are settled, so that no piece of work re-opens them: TypeScript throughout, Vite to build, Preact for the app and for layouts (rendered to static HTML for client sites), Vitest and Playwright for tests, and Cloudflare Workers rather than Pages.
  - Plain language for the owner: the verdict first, then the reason, then what was verified and what was not.
  - The full library before launch. Payment outside. AI only when the owner asks.

## Out of scope

- Payment or checkout in any form. Payment happens entirely outside the builder for now. No Stripe, PayPal, cart, invoice or paywall. The owner will ask when they want it wired up.
- AI features, and any AI API key, until the owner asks. When the owner asks: keys are Worker secrets. AI may draft a marketing line only if it is labelled as drafted for the client to approve. It never writes a price, a review, an hour, a guarantee or a credential. Calls are rate-limited.
- Accounts and passwords for visitors. A private link is how a design is saved and found again.
- Anything that Goals does not name. Extra features wait until the owner asks for them, including logo-to-colours, shuffle, QR codes, popularity statistics, care-plan tools and review collection.
- A blog, online ordering, booking with live availability, or payment on a client site. A client site is one page and its four legal pages. A blog may come to client sites later, when the owner asks.
- A framework or a build step on a client site, and Cloudflare Pages for the builder.
- Editing anything under `Website Redesign Kit/`.
- Editing `plan.md` to make work easier. A task that seems wrong is reported, not rewritten.
- Reviving code from the owner's old portal, mono-template or cleaning templates.
- A raw colour, a hard-coded font, or business wording written inside a layout.
- Reusing a retired layout number, or renaming a theme, a section, a colour set or a role.
- Sending a real email from a test, a build or a preview.
- Deploying to Cloudflare, pushing to GitHub, changing DNS, verifying a domain in Resend, or adding a secret, without the owner's explicit go-ahead in that conversation.
- Third-party trackers, analytics, advertising, chat widgets or embedded maps on a client site by default. The same on the builder: nothing that watches a visitor is switched on by default.
- A consent banner shown when nothing needs consent, or any design that makes "Reject" harder than "Accept".
- Legal advice. The legal pages are drafts for a lawyer to read. No agent says that a page is legally compliant, and none is published as final before the owner's lawyer has read it.
- Promising a search ranking, a Google score, or a fixed place on a results page.
- Tricks to rank higher: hidden text, pages made only for search engines, copying another site's content, buying links, or an invented review or statistic.
- A blog post published without a person reading it first.
- Inventing content: a review, a customer, a price, an hour, a guarantee, a credential, or a business that could be mistaken for a real one. This holds for the owner's own site as much as for a client's.
- Approving on the client's behalf, or downloading on the owner's behalf.
- Announcing the builder, or sharing its public link with a client, before the owner signs off the launch checks.
- Deleting or overwriting the owner's files, submissions or photos without being asked.

## Quality bar

- Every behaviour change comes with tests.
- CI is green before merge.
- One command, `npm run check`, runs everything: types, lint, unit tests, the layout sweep, accessibility, the generated-site tests and the search check. All of it must pass.
- Every check is proven to fail. Each check has a known-bad example that it must report, and the run fails if a check passes its bad example.
- Colour: every contrast pair passes for every preset and for 10,000 random custom colours. A fallback is reported, never hidden.
- Tokens: every layout stylesheet passes the check for raw colours.
- Layout: zero sideways scroll at 13 widths, from 320px to 1920px, for every layout under every theme, with normal wording, with long wording and with the minimum.
- Accessibility: WCAG 2.2 level AA. The automated audit passes on every layout under every theme, on the builder, on the admin panel and on every public page. The text in the form card passes the contrast check in every state of the form. A person checks each release with the keyboard only, at 200% zoom, with a screen reader and with reduced motion.
- Generated site: the kit's `check_site.py` passes unchanged. It needs Python. Where Python is missing, that one check is reported as not run. `check-site.mjs` lists every sample, placeholder and blank. The Worker bundles. The form is tested on every path with the sending service replaced by a stub. The same design gives the same files. Its four legal pages exist and are linked from its footer.
- Legal pages: a check lists every blank in them. The builder's pages have no blank left when the builder is announced. A client site's blanks are listed by `check-site.mjs` and in `HANDOFF.md`, and the check does not pass while any remains.
- Consent: a test proves each of these. Nothing loads before "Accept". "Reject" stores the choice and loads nothing. The banner stays closed once a choice is stored. It can be opened again from the Cookie policy page. No banner appears when no tool is switched on. "Accept" and "Reject" are the same size.
- Search: one command, `npm run check:seo`, checks every public page of the builder and fails on any of these. More than one `h1`, or a heading level skipped. A title outside 30 to 60 characters, or one another page uses. A description outside 70 to 160 characters, or one another page uses. No canonical address. A missing link for sharing. Structured data that does not parse. An internal link that leads nowhere. An image without a description. A sitemap that differs from the list of public pages. A client site's own pages are held to the same rules where a client's wording allows, by the structure check.
- Weight: the first screen of a client site on a phone is at most 300 KB in 15 requests. The same for each of the builder's public pages. Lighthouse on a phone scores 95 or higher for performance, and 100 for accessibility, best practices and search engine optimisation, on the home page, on a blog post and on a legal page. It is run by hand before each release.
- The whole journey is tested end to end: design, wording, photos, private link, send, appear in the inbox, message thread, version, approve, download, unpack, and the downloaded site passes its checks.
- Security: admin routes fail closed. The session cookie cannot be read by scripts in the page and is sent only to the builder's own site. Sending and sign-in are rate-limited. The bot check is verified on the server. Visitor and client text is escaped. Security headers are present on every page and file.
- Privacy: a visitor's design can be deleted through its private link, and the owner can delete one or export everything stored about it. After a delete, nothing remains in the database or the photo store. A design cannot be sent without the tick that says the terms were read.
- No secrets in the repository, and no real credentials in tests or examples.
- A check that was not run is reported as "not run", never as passed. Every report gives numbers from runs that were actually made.
- Visual gate: no layout ships until a person has looked at it under all 10 themes. Agents may screen first. They never approve.
- Small changes: one behaviour per change, and the owner-facing documents updated with it.
- The owner's launch checks are done by hand and signed off by the owner before anything is announced.

## Protected areas

Paths (globs in backticks) and topics that always need a human. The factory never merges
changes that touch them; they go to your inbox.

- `**/auth/**`
- `**/migrations/**`
- `.github/workflows/**`
- `LICENSE`
- payments
- licensing
- `wrangler.jsonc`, `wrangler.toml` and `wrangler.json`: the Worker's name, bindings and settings
- `package.json`: scripts that deploy or migrate, and dependencies
- `.dev.vars*` and `.env*`: local secrets, which are never committed
- `src/site/tokens/**`, `src/site/contract/**` and `src/site/spec/**`: colour roles, the section contract and the design file format
- `src/site/generator/worker/**`, `src/site/generator/config/**` and `src/site/emails/**`: code that ships to every client site, decides where enquiries go, or sends email
- `src/site/check/**`, `tests/fixtures/bad/**` and the lists of planted faults inside test files: the release checks and the examples that prove they can fail
- `src/site/fonts/**`, `public/fonts/**`, `src/site/placeholders/**` and `public/placeholders/**`: fonts, licences and placeholder images that ship to clients
- `src/site/generator/guides/**`: the README, the client setup guide and the agent brief
- `src/site/generator/legal/**` and `content/legal/**`: the legal pages a client site ships with, and the owner's own legal pages. Their wording needs a person
- `content/site.ts` and `content/blog/**`: the owner's own details and the owner's published words
- `src/site/behaviours/consent.js` and `src/site/consent/**`: the cookie banner and the list of tools, which decide what may load before a visitor says yes
- `src/pages/seo.ts` and `scripts/lighthouse.mjs`: the search check and the speed check
- deleting a design, and exporting what is stored about one
- the approve-and-lock logic: which version is approved, and what a download contains
- photo upload, storage and deletion
- rate limits, the bot check and security headers
- anything that writes or removes sample wording, placeholders, reviews, prices, hours or credentials
- `vision.md` and `plan.md`
- `Website Redesign Kit/**`, which is never modified
- real deploys, real emails, DNS, domain verification, Cloudflare secrets and GitHub pushes
- publishing or announcing the builder
