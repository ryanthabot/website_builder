# The brief for the agent

## 1. What this is

{{businessName}}'s website, made with Website Creator. Version {{version}}. {{approval}}

## 2. Read first

`README.md`, then the kit's `01-design-system.md`, `03-client-content.md` and `04-qa-checklist.md`, if the kit is at hand.

## 3. The rules

- Publish only what the client supplied. Never invent a review, a price, an hour, a guarantee or a credential.
- Never weaken a check to make it pass.
- Report what was not run.

## 4. The design

{{design}}

{{photographs}}

## 5. The client

{{contact}}

## 6. The conversation

Every message between client and owner, oldest first, with who wrote it:

{{conversation}}

## 7. Still to fix

Each line below is something the check lists. None may be left when the website goes live.

{{toFix}}

## 8. The checks

Run each of these from the project folder, and write down what each one said:

- `node check-site.mjs` lists every sample, placeholder and blank. Its last line must be `OK. Nothing is left to fix before launch.`
- The kit's `check_site.py` checks the structure of the site. It needs Python. Where Python is missing, report it as not run.
- The layout sweep at the 13 widths, from 320px to 1920px. It must find no sideways scroll.
- One real labelled email, sent from a phone to prove the form works. Send it once, with "TEST" in the message.

## 9. Where things live

- `site.config.js`: the business details, and the address enquiries go to.
- `wrangler.jsonc`: the settings for Cloudflare.
- `public/index.html`: the page.
- `public/privacy/`, `public/terms/`, `public/cookies/`, `public/accessibility/`: the four legal pages.
- `public/styles.css`, `public/script.js`: the page's styles and script.
- `public/favicon.svg`: the favicon, made from the first letter of the business's name.
- `public/fonts/`, `public/images/`: the fonts and the photos, hosted on the site.
- `public/robots.txt`, `public/sitemap.xml`, `public/_headers`: what a search engine reads, and the security headers.
- `src/index.js`, `src/inquiry.js`, `src/emails.js`: the Worker, its form endpoint and the two emails.
- `check-site.mjs`: lists what must be fixed before launch.

A colour comes from one of three places, and from nowhere else:

- the colour set, written on `<html>` of each page as custom properties, one for each role;
- the theme block in `styles.css`, which sets fonts, sizes and shapes;
- the colours inside `src/emails.js`, which the two emails use because an email cannot read a page's variables.

Never write a colour of your own into a stylesheet. Use the role.

## 10. The legal pages

Four legal pages are in `public/`, each with the site's own header and footer, and each written from what this website does:

- `public/privacy/index.html`, the Privacy policy: what the form asks for, why, where it goes, how long it is kept, and how to ask for it to be deleted.
- `public/terms/index.html`, the Terms of use: the rules for using the website, and what its owner is and is not responsible for.
- `public/cookies/index.html`, the Cookie policy: every cookie the website sets, and how to say no to the ones that are not needed.
- `public/accessibility/index.html`, the Accessibility statement: what the website does to be easy for everyone to use, and how to ask for help if it is not.

Every line marked `[SAMPLE: …]` in them is wording to obtain from the client. `node check-site.mjs` lists each one as "a detail in a legal page that is not set", with its file and the words of the marked line. They are:

- how long enquiries are kept (`retention`, on the Privacy policy);
- how quickly they are answered (`response`, on the Privacy policy and the Accessibility statement);
- the postal address, or the region, where the business operates (`address`, on the Privacy policy and the Terms of use);
- the province, state or country whose law applies (`region`, on the Privacy policy and the Terms of use);
- the day someone checked the accessibility by hand (`checked`, on the Accessibility statement).

This wording is a draft. Have a lawyer read it before the website is announced. No agent decides whether a page is legally enough.

When the download was made with a statistics tool, the Cookie policy page names the tool and says what it keeps, and the visitor is asked before anything from it is loaded.
