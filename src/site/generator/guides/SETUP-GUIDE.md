# Putting {{businessName}} online, without commands

This guide has the same steps as `README.md`, for someone who has never used Git. Nothing here is typed into a command line.

## 1. What this folder holds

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
- `README.md`, `SETUP-GUIDE.md`, `HANDOFF.md`: the checklist with commands, this guide, and the brief for the agent.

## 2. What you need first

- A GitHub account.
- A Cloudflare account.
- The email address enquiries go to.
- A Resend account, with this site's domain added.

## 3. Fix what the check lists

The check is a small program in this folder, `check-site.mjs`. Ask whoever built this site to run it for you and send you its list. It lists what is still example wording, which photos are grey placeholders, and which details are not set. Everything it lists must be fixed before the site goes live. When nothing is left, the check ends with `OK. Nothing is left to fix before launch.`

## 4. Upload the files

On GitHub: create a new repository, then choose *Add file*, *Upload files*, and drag the contents of this folder into it. Commit the files. The repository may be private.

## 5. Add it to Cloudflare as a Worker

Log in to Cloudflare and import the repository from GitHub. Check three settings before saving:

- The Worker's name is `{{workerName}}` and must match `wrangler.jsonc` exactly.
- The deploy command is `npx wrangler deploy`.
- The production branch is `main`.

## 6. Add the sending key

In the Worker's settings, under variables and secrets, add `RESEND_API_KEY`. Until it is there the form answers "Server not configured", which is right.

## 7. Let the sending service use the domain

In Resend, add the domain of `{{domain}}` (Resend asks for the name alone, without `https://`) and complete its checks, until Resend shows it as verified. The two emails are sent from `hello@` followed by the domain. The form is not ready until both are done: the key is set and the domain is verified in Resend.

## 8. Connect the domain

Add it as a custom domain of the Worker. It must already be in the same Cloudflare account. Then ask whoever built this site to set `"workers_dev": false` in `wrangler.jsonc`.

## 9. Send one real request

Send one real request from a phone. Both emails must arrive: the business's and the visitor's copy.

## 10. If a push is not live after ten minutes

Look at the Worker's build history in Cloudflare. Check that the name matches. Ask whoever built this site to deploy it by hand.

## 11. The legal pages

The pages `privacy`, `terms`, `cookies` and `accessibility` are in the `public` folder. They are the four pages most websites are expected to have: the privacy policy, the terms of use, the cookie policy and the accessibility statement. They were written from this website's own form and settings.

The check (step 3) lists the few details only the business can give. Each is marked `[SAMPLE: …]` in its page. Ask whoever built this site to fill those in, and give them what they ask for: how long enquiries are kept, how quickly they are answered, the address, the region whose law applies, and the day someone checked the accessibility by hand.

Then someone who knows the law where the business operates reads all four, before the website is announced. Until then this wording is a draft.
