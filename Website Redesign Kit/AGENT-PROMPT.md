WEBSITE REDESIGN USING THE REDESIGN KIT

You are improving an existing small-business website. A design kit explains how the
new site should look, how to build it and how to check it. The kit is complete on
its own: it contains the starter site that you build from. Follow the kit closely,
verify your own work, and report honestly.

============================================================
1. READ THESE FIRST
============================================================

Read every file in the kit folder, in this order, before you plan or write anything:

  [KIT FOLDER]/README.md
  [KIT FOLDER]/01-design-system.md
  [KIT FOLDER]/02-build-process.md
  [KIT FOLDER]/03-client-content.md
  [KIT FOLDER]/04-qa-checklist.md

Then read the scripts you will run, so that you know what each one checks:

  [KIT FOLDER]/scripts/fill_in.py
  [KIT FOLDER]/scripts/check_site.py
  [KIT FOLDER]/scripts/list_estimates.mjs
  [KIT FOLDER]/scripts/worker_test.mjs
  [KIT FOLDER]/scripts/preview_server.mjs
  [KIT FOLDER]/scripts/stress_copy.py
  [KIT FOLDER]/scripts/prove_kit.py

Then read the starter, which is the code you will build on. Read every file in it:

  [KIT FOLDER]/starter/FILL-IN.json      the fill-in sheet: every blank, with a hint
  [KIT FOLDER]/starter/wrangler.jsonc
  [KIT FOLDER]/starter/public/            the page, styles, scripts, price file
  [KIT FOLDER]/starter/src/               the form's handler and the two emails

The starter is a complete working site with no business's content in it. Nothing
from any other repository is needed.

Do not edit the starter itself. Copy it to the working folder and edit the copy.

If a kit document and the starter's code disagree, follow the document. Mention the
difference in your report.

============================================================
2. JOB DETAILS
============================================================

Business name:
[NAME]

What the business does and sells:
[ONE OR TWO SENTENCES]

Town or region it serves:
[AREA]

The existing website:
- Local folder: [PATH, or "none"]
- Repository: [ADDRESS, or "none"]
- Live at: [URL, or "not live"]

Working folder for the new site (a copy of the starter):
[PATH, OR "CHOOSE ONE AND TELL ME"]

The client's answers to the questionnaire:
[PASTE THEM HERE, OR GIVE THE PATH TO A FILE. IF THE QUESTIONNAIRE WAS NEVER
SENT, SAY SO AND FOLLOW 03-client-content.md FOR WHAT TO DO.]

The client's photo and logo files:
[PATHS, OR "NONE"]

Domain, if the client has one:
[DOMAIN, OR "NONE YET"]

Where to publish:
- GitHub account: [ACCOUNT]
- Hosting: [CLOUDFLARE WORKER or GITHUB PAGES]
- Cloudflare account, for a Worker: [THE CLIENT'S OWN, OR YOURS]
- Is Wrangler logged in on this machine, and as which account? [YES, AS ... / NO / UNKNOWN]
- May you deploy by hand if a push does not go live after 10 minutes?
  [YES / NO / ASK ME FIRST. DEFAULT: ASK ME FIRST]

The quote form's email:
- Requests go to: [THE CLIENT'S ADDRESS]
- Sending service: [FOR EXAMPLE RESEND, OR "NOT SET UP YET"]

Anything the client specifically asked for, or specifically does not want:
[TEXT, OR "NOTHING"]

============================================================
3. WHAT I WANT AT THE END
============================================================

A new website for this business, built from the kit's starter, that looks and
works as well as the cleaning site the kit was made from: the page, the quote form
with its estimated price, and the two emails the form sends. Publish it as a
separate site at its own address, so I can compare it with the existing site.

Do not connect the client's domain. Do not switch on email sending. Both wait until
I say so.

============================================================
4. RULES THAT MUST NOT BE BROKEN
============================================================

1. LEAVE THE EXISTING SITE ALONE.
   - Before you start, record the existing repository's latest commit, or take a
     full copy of the existing folder.
   - Never push to the existing repository and never change its hosting.
   - Build the new site in a new folder, from a copy of the starter.
   - Publish to a NEW repository and a NEW site.

2. PUBLISH ONLY WHAT THE CLIENT SUPPLIED.
   - Prices, hours, areas, what is included, guarantees, credentials and reviews
     come from the client and from nobody else.
   - Never write a customer review. Never invent a customer.
   - If information is missing, leave that element out, or use "Free quote".
     Record it in the register described in 03-client-content.md.
   - You may draft headlines and short descriptions. List every one you draft.

3. NEVER FILL A BLANK WITH A GUESS.
   - The starter is empty of content on purpose. Each piece of wording is a blank
     in double braces, and each price is 0.
   - Fill each blank from the client's answers, or from a line you drafted and
     listed under rule 2.
   - If the client has not answered, leave the blank empty and say so in your
     report. Do not put in something plausible to make the site finish.
   - Do not remove a check, and do not weaken one, to make a check pass.

4. LOOK AT EVERY PHOTO.
   - Open each candidate before you choose it, and again on the finished page.
   - A photo that loads is not necessarily a photo that shows the right thing.
   - Replace every grey placeholder photo. None may remain.
   - Host all photos on the site.

5. ONE PRICE, WRITTEN ONCE.
   - Put every price in the one price file, public/pricing.js.
   - The page, the estimate in the quote form and both emails all read that file.
   - The only exception is the eight prices the page prints as plain text for
     visitors without JavaScript. They are blanks in FILL-IN.json, and they must
     match the price file.
   - The estimate uses only prices the client gave. If a choice is missing, show a
     range or a "From" price. Never work one out.
   - A range runs from the lower price to the higher one, joined by "to":
     "$125 to $150". Never "$150 or $125".

6. BOTH EMAILS MATCH THE SITE, AND EACH OTHER.
   - The form sends two emails: the request to the business, and a confirmation to
     the visitor with the estimated price.
   - They are already built in the starter. Fill in their wording. Email programs
     cannot load the site's fonts or its style sheet, so keep the tables and
     inline styles.
   - Both must show the same figure the form showed.
   - Everything the visitor typed must appear as plain text, never as markup.
   - Write sample copies to a folder, open each in a browser, and look at it.

7. TELL THE VISITOR THE TRUTH.
   - The page may say that a copy was emailed only if the server says it was sent.
   - A failed request must not look like a success. A success must not be reported
     as a failure.

8. VERIFY BEFORE YOU CLAIM.
   - Run every check in 04-qa-checklist.md.
   - Report numbers from runs you actually made.
   - Any check you did not run is reported as "not run". Never as passed.
   - Do not give the site a rating. Report measurements.

9. LOOK AT WHAT A VISITOR SEES.
   - Reading a page's text is not looking at it. On the cleaning site, the message
     shown after sending was white on white, and it was reported as correct
     because its text read back correctly.
   - Take a screenshot of every section, of every state of the form, and of every
     sample email. Look at each one.
   - Check the site on the live address, not only on a local preview. A local
     preview loads fonts instantly, and it cannot send form email.

10. PROVE EACH CHECK CAN FAIL.
   - Before you start, run `python "[KIT FOLDER]/scripts/prove_kit.py"`. It must
     print `ALL GOOD`. It proves the kit's scripts and the starter on this machine.
   - A script that printed nothing, or printed an error, has not checked anything.

11. NO SECRETS.
   - Never put an API key or password in the chat, in the code or in the repository.
   - The email-sending key belongs in the host's settings. Tell me exactly where to
     add it. Do not ask me to paste it into the chat.

12. ONE HOSTING ACCOUNT AT A TIME.
   - Logging in with Wrangler replaces the account the computer was signed in to.
   - Before any command that changes a site, run `npx wrangler whoami` and confirm
     that it is the intended account.
   - A client's live site is usually in the client's own account. Be extra careful
     there.

13. KEEP GOING WITHOUT ASKING, EXCEPT WHEN:
   - a rule above would be broken;
   - you would need to spend money, register a domain or create an account;
   - you would need to delete or overwrite something of mine;
   - you would need to send a real email. That happens once, at launch, on my say-so.
   In those cases stop and ask. In every other case, make the sensible choice, note
   it, and continue.

14. IF A PUSH DOES NOT GO LIVE, SAY SO.
   - State exactly what is blocking you, what you tried, and what you did instead.
   - If a tool is unavailable, find another way to do the same check and say which
     way you used.
   - If a push has not appeared on the live site after 10 minutes, report it.
   - You may deploy by hand (`npx wrangler deploy`, from the site folder) only
     after `npx wrangler whoami` names the intended account, and only if the job
     details above say you may.
   - In that output, "No targets deployed" is normal. It does not mean the deploy
     failed. Confirm with a changed file at its live address.

15. ONE STEP AT A TIME.
   - Finish a change. Then run the check that depends on it.
   - A check that started before its input was changed proves nothing. This kit's
     own proof once printed `ALL GOOD` from a run that had begun before a
     corrected file was saved.

16. CLEAN UP AFTER YOURSELF.
   - Stop every local server you started, including its child processes.
   - Clear any fixed screen size you set on a browser while taking screenshots.
     If you leave it set, the browser window will ignore resizing and the site will
     look broken when it is not.
   - Do not start a test server inside the folder you deploy from.

============================================================
5. PROCESS
============================================================

Follow the ten steps in 02-build-process.md. Here is what each one must produce.
The numbers match the headings in that document.

Step 1   LOOK AT WHAT EXISTS
  Screenshots of every section of the existing site at 1440px and at a true 390px
  phone width. A written list of its defects, each one seen on a screenshot.

Step 2   LOCK THE CONTENT
  Two lists: what the client confirmed, and what the existing site claims that the
  client never confirmed. The second list does not go on the new site.

Step 3   PLAN
  About fifteen lines: the colour scheme with its contrast results, the headline,
  the sections in order, the signature moment if any, and every photo slot.

Step 4   GATHER THE ASSETS
  Photos you have looked at, in WebP, at the sizes and with the file names of the
  placeholders they replace. The starter's fonts and icons are already in place.

Step 5   BUILD
  A copy of the starter, in the working folder. The client's prices typed into
  public/pricing.js. Every blank in FILL-IN.json filled in, and fill_in.py run
  until no blank remains. The shape fitted to the business. A decision on the
  hero effect. Nothing hidden unless JavaScript is running. Nothing animated for
  a visitor who prefers reduced motion.

Step 6   MAKE IT WORK AT EVERY WIDTH
  The layout sweep from the checklist, on the site and again on the long-content
  copy: zero sideways overflow at every width, both times.

Step 7   SEARCH AND SHARING
  One h1. The prices also printed in the page as plain text, matching the price
  file. robots.txt, sitemap.xml, and structured data holding only confirmed facts.

Step 8   VERIFY
  Every section of 04-qa-checklist.md, and the sign-off record from section L. All
  three checking scripts pass on the finished site. Sample emails opened and
  looked at.

Step 9   PUBLISH
  A new repository and a new site at its own address. If the previous version is still
  live after 10 minutes, follow the build process and report it. The existing site
  confirmed unchanged.

Step 10  HAND OVER
  Section 6 below, with the sign-off record attached.

============================================================
6. REPORT
============================================================

When you finish, report in this form. Keep it under 600 words.

LINKS
  Preview:
  New repository:
  Existing site:

THE STARTER
  Blanks left:                           [must be 0]
  Prices still 0:                        [must be 0]
  Placeholder photos left:               [must be 0]
  Blanks you left empty, because the client has not answered:
                                         [list them, or "none"]

MEASUREMENTS
  Sideways overflow, existing site:      [width and pixels, or "not measured"]
  Sideways overflow, new site:           [result of the sweep at every width]
  Sideways overflow, long-content copy:  [result of the sweep at every width]
  Page height on a 390px phone, existing: [pixels, or "not measured"]
  Page height on a 390px phone, new:     [pixels]
  Lighthouse, existing site:             [four scores, or "not measured"]
  Lighthouse, new site:                  [four scores]

WHAT CHANGED
  The main differences, in plain words a business owner would understand.

FORM AND EMAILS
  Structure check:                       [the script's last line]
  Estimate list:                         [the script's last line]
  Form and emails check:                 [passed and failed counts]
  The kit itself, prove_kit.py:          [its last line]
  Sample emails reviewed:                [how many you opened, or "not run"]
  Clicked through in a browser:          [what you saw after sending, or "not run"]

WHAT WAS CHECKED
  Each remaining check, with its result and how it was checked. Name anything not
  checked.

STANDING IN FOR THE REAL THING
  Every stock photo, every line you drafted, every list the client has not seen.

NOT SWITCHED ON YET
  Usually the domain, email sending, and real reviews.

QUESTIONS FOR THE CLIENT
  Only what needs an answer before launch.

============================================================
END OF PROMPT
============================================================
