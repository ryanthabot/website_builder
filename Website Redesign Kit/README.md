# Website redesign kit

A design system, a working method and a complete starter site for a one-page website that sells a local service: cleaning, landscaping, a trade, tutoring, a clinic. The site has a quote form that shows an estimated price and sends two designed emails.

**The kit is complete on its own.** Everything needed to build the site is in this folder: the documents, the scripts, and the starter's code. No other repository is needed.

Where it came from: one real job, the redesign of a cleaning business's website in November 2026. The documents call that site "the cleaning site", and the work on it "the cleaning-site job". Its numbers are the standard the kit is meant to reproduce. Its content, its photos and its prices are not in the kit.

`<kit folder>` in the documents means this folder.

| Measure | Site that job replaced | Site built with this kit |
|---|---|---|
| Sideways scroll on a phone | 5px | 0px, from 320px to 1920px wide |
| Page height on a 390px phone | 14,364px | 8,826px |
| Lighthouse on a phone, slow connection: Performance | not measured | 98 to 99 across three runs on the preview. 97 on the live domain |
| Lighthouse: Accessibility, Best practices, SEO | 97, 100, 100 | 100, 100, 100 |
| Photos checked against their captions | not checked | every one |
| Customer reviews, guarantees and credentials not supplied by the client | several | none |
| Price shown in the form before sending | none | an estimate for every combination the form offers |
| Email sent by the form | one plain message to the business | two designed emails: the request to the business, and a confirmation to the visitor with the price |
| The same layout, given deliberately long wording | sideways scroll at 8 of 13 widths, up to 269px | 0px at all 13 widths |

## What is in the kit

| File | What it is for | Read it when |
|---|---|---|
| `01-design-system.md` | The look: colour, type, spacing, the page skeleton, each component, the estimate panel, the two emails, motion, rules for phone screens | Deciding how the site should look, or changing it for another business |
| `02-build-process.md` | Ten steps from the client's answers to a live site on the client's domain, with the commands that worked | Doing the work |
| `03-client-content.md` | What may go on the page, the questionnaire to send the client, how the estimate is worked out, how to handle missing information | Before building, and before launch |
| `04-qa-checklist.md` | Every check to run, how to use the scripts, and a table of tooling problems with fixes | Before calling anything finished |
| `AGENT-PROMPT.md` | A prompt to hand to an AI agent, with fields for you to fill in | You want an agent to do the work |
| `starter/` | The complete working site, with no business's content in it | Every job starts from a copy of it |
| `scripts/` | Seven small scripts that fill in, check and prove the work | At the end of the job, and after any change |

## The starter

`starter/` is a complete site in the layout Cloudflare Workers use. Copy it, and edit the copy.

```
starter/
  FILL-IN.json          the fill-in sheet
  wrangler.jsonc        settings for the Cloudflare Worker
  public/
    index.html          the whole page
    styles.css
    script.js
    pricing.js          every price, and the estimate
    robots.txt
    sitemap.xml
    images/             16 grey placeholder photos, at the right sizes
    fonts/              two open-licensed font files, with their licences
  src/
    index.js            the Worker
    inquiry.js          the quote form's handler
    emails.js           the two emails
```

**It holds no business's content.** An agent could forget to change one line of a made-up example and publish it. That is how invented reviews once reached the cleaning site. So the starter uses blanks instead of examples:

- Every piece of wording is a blank in double braces, `{{like_this}}`. There are 165, in 264 places.
- Every price is `0`.
- Every photo is a grey placeholder that says `PLACEHOLDER` on it.

The kit's scripts refuse to pass while any of these remains. So nothing made up can reach a live site by being overlooked.

**How a site is built from the starter:**

1. **Type the prices** into `public/pricing.js`.
2. **Fill in `FILL-IN.json`.** It lists every blank, each with a hint on the line after it. The answers come from the client's questionnaire.
3. **Run `fill_in.py`.** It puts the answers into the site and reports any blank still empty.
4. **Fit the shape to the business.** The starter has four steps, two frequencies, four services, eight places and sixteen checklist items, like the cleaning site. Keep the ids, and change the words. Delete what the business does not have.
5. **Replace the photos,** keeping the file names.
6. **Decide about the hero effect.** The main photo is wiped clean by a squeegee edge, which suits a cleaning business. Any other business deletes the two marked lines, and the photo simply appears.

`02-build-process.md`, step 5, has the detail.

## The scripts

Run each from a normal terminal. They change nothing in the site unless asked to, and they send nothing.

| Script | Needs | What it does |
|---|---|---|
| `fill_in.py` | Python | Puts the answers from `FILL-IN.json` into a site. Refuses, and lists what is missing, while any is empty |
| `check_site.py` | Python | Reads the files and lists problems: unclosed tags, broken in-page links, images without `alt`, unlabelled form fields, missing and unused files, fonts loaded from elsewhere, leftover notes, blanks still to fill in, placeholder photos still in place, and a wrong Worker configuration |
| `list_estimates.mjs` | Node | Lists the estimate for every combination the form offers. Flags any range that is not lowest first, that reads "A or B", and any price still at 0 |
| `worker_test.mjs` | Node | Runs the real form handler and email code with the sending service replaced by a stub. About 60 checks, including that the page and the price file agree about the business. Can write sample emails to a folder |
| `preview_server.mjs` | Node | Serves the page and the real handler together, with the network stubbed, so the form can be clicked through in a browser without sending anything |
| `stress_copy.py` | Python | Makes a copy of a site with deliberately long wording, for the layout sweep |
| `prove_kit.py` | Python with Pillow, and Node | Proves that the kit works: see below |

`example-answers.json` is not a script. It holds a completely filled-in sheet for a fictional lawn-care business, which `prove_kit.py` uses.

## Proving the kit works

```bash
python "<kit folder>/scripts/prove_kit.py"
```

It must end with `ALL GOOD`. It shows four things, and leaves the filled site and its sample emails in a scratch folder for you to open:

1. **The untouched starter is refused** by every check, because its blanks remain.
2. **The starter can be filled in completely.** A copy is filled with the fictional lawn-care business, which is nothing like a cleaning business: yards, not homes, and prices in a different range.
3. **Every check passes on that filled copy.**
4. **Each check still reports a fault when one is planted.** The faults are planted one at a time, in fresh copies.

Building the starter is the first time the kit was used for a second business, and it found real problems:

- **Three layout rules held only because the cleaning site's wording was short.** With a longer area line, the page scrolled sideways by 84px on a 360px phone. A long button label carried the pricing panel off the screen. A price in the thousands did the same to a card. All three now wrap.
- **Switching off the squeegee effect left the main photo invisible,** because the script revealed the photo only when the effect was there. It now reveals the photo at once when the effect is gone.
- **Four pieces of wording still assumed a house was being cleaned,** such as "Choose your home size". They are blanks now.
- **The emails fixed the time zone to Toronto,** and the sender's address to one domain. Both are read from the price file now.
- **Faults in the checking scripts themselves.** One reported a single blank with no name. One passed a wrong phone number, because the right number still appeared in five other places. Both are fixed, and the proof plants those faults.

## How to use it

1. **Run the proof once,** to be sure the kit works on your machine: `python "<kit folder>/scripts/prove_kit.py"`.
2. **Collect the client's information.** Send the questionnaire in `03-client-content.md`. Most of it is needed before building starts.
3. **Brief the agent.** Fill in the job details at the top of `AGENT-PROMPT.md` and give it the prompt together with the path to this folder. The agent needs nothing else.
4. **Check the work.** Ask the agent for the sign-off record from `04-qa-checklist.md`, section L. Run `check_site.py`, `list_estimates.mjs` and `worker_test.mjs` yourself against the finished site. Look at the site on your phone, and open the sample emails.
5. **Get the client's confirmation** with the message in `03-client-content.md`, then connect the domain and switch on email sending (`02-build-process.md`, step 9).
6. **After launch,** have the client do the one real form test, with the message at the end of `03-client-content.md`.

## What the kit does not include

- **Any client's photos, prices or words.** They belong to that business. The starter holds blanks instead.
- **Real photos.** The starter's photos are grey placeholders. Each job supplies its own.
- **Accounts.** A GitHub repository, a Cloudflare account, a domain and an email-sending service are created by you or the client. The kit says what to set in each.

## Revisions

- **2026-11-23.** Kit written from the cleaning site.
  - While the kit was being written, the site's form fields were found to have borders too faint to meet the 3:1 minimum (they were at 1.47:1). The borders were darkened and the site redeployed. The rule is in the design system, section 1.
  - The structure check was corrected after it was found to miss a leftover note on the site that job replaced. It is now tested against a good site and against deliberately broken copies.
- **2026-11-24.** Brought up to date with the cleaning site as launched.
  - **Hosting.** The site runs as a Cloudflare Worker, built from the repository at each push. The kit had described Cloudflare Pages. The build process and the checklist are rewritten for the Worker layout.
  - **Prices in one file.** Every price is written once, in `pricing.js`, and read by the page and by both emails.
  - **The estimate panel.** The form shows the estimated price before it is sent. The first version wrote a range as "$150 or $125". It now reads "$125 to $150".
  - **Two emails.** A request sends a designed email to the business and a confirmation to the visitor.
  - **A confirmation that can be trusted.** The page used to say a copy had been emailed whether or not it had. The server now reports it.
  - **A hand deploy does go live.** `npx wrangler deploy`, run from the site folder, put each change live in 12 to 24 seconds. Its closing line "No targets deployed" refers to addresses only. An earlier note in this kit said a hand deploy did not update the live site. That was wrong.
  - **The figure stays on one line.** "$125 to $150" broke onto two lines on most phones. It passed on the local preview and failed on the live site, because a local preview loads fonts instantly. The checklist says to test with the fonts held back.
  - **The message after sending was invisible.** The white quote card set no text colour of its own, so the message's two sentences were white on white. It had been reported as correct because its text was read back from the page, and nobody had looked at it. The checklist now has a contrast check for every state of that card.
- **2026-11-24, later.** Made self-contained.
  - **The kit needed a private repository.** The documents told an agent to read the cleaning site's code, which is in a private repository. The kit now contains a complete starter site, and nothing points to any other repository.
  - **The starter holds blanks, not examples,** so nothing made up can be published by being overlooked. The scripts refuse to pass while a blank, a price of 0 or a placeholder photo remains.
  - **Nothing specific to one business is left in the starter.** Service names, the time zone and the sender's address are read from the price file or filled in.
  - **A second business was built with it,** a fictional lawn-care company, as a test. That found the three layout rules, the invisible-photo trap and the leftover wording listed above.
  - **`prove_kit.py`** runs the whole proof in one command. It found two faults in the checking scripts themselves.
