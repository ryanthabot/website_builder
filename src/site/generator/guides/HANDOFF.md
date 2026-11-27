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
