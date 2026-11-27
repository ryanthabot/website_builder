# Putting {{businessName}} online

This folder is a complete website. Three things are needed before it can go live: the sending key, the site's domain verified in Resend, and the email address in `site.config.js`. This checklist goes through everything in order.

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
- `README.md`, `SETUP-GUIDE.md`, `HANDOFF.md`: this checklist, the same steps without commands, and the brief for the agent.

## 2. What you need first

- A GitHub account.
- A Cloudflare account.
- The email address enquiries go to.
- A Resend account, with this site's domain added.

## 3. Fix what the check lists

Run, in this folder:

```
node check-site.mjs
```

It lists example wording, grey placeholder photos, unset details and an email address that is not an address. It must print `OK. Nothing is left to fix before launch.` before anything else is done.

## 4. Put the site in a repository

Run, in this folder:

```
git init -b main
git add -A
git commit -m "My website"
gh repo create {{workerName}}-site --private --source=. --remote=origin --push
```

The last command ends with the address of the new repository. A private repository works as long as the host's GitHub connection may read it.

## 5. Add it to Cloudflare as a Worker

Log in to the account that will own the site. Import the repository. Check three settings before saving:

- The Worker's name is `{{workerName}}` and must match `wrangler.jsonc` exactly.
- The deploy command is `npx wrangler deploy`.
- The production branch is `main`.

## 6. Add the sending key

In the Worker's settings, under variables and secrets, add `RESEND_API_KEY`. Until it is there the form answers "Server not configured", which is right.

## 7. Let the sending service use the domain

In Resend, add the domain of `{{domain}}` (Resend asks for the name alone, without `https://`) and complete its checks, until Resend shows it as verified. The two emails are sent from `hello@` followed by the domain. The form is not ready until both are done: the key is set and the domain is verified in Resend.

## 8. Connect the domain

Add it as a custom domain of the Worker. It must already be in the same Cloudflare account. Then set `"workers_dev": false` in `wrangler.jsonc`.

## 9. Send one real request

Send one real request from a phone. Both emails must arrive: the business's and the visitor's copy.

## 10. If a push is not live after ten minutes

Look at the Worker's build history. Check that the name matches. A hand deploy is `npx wrangler whoami`, which must name the right account, and then `npx wrangler deploy`. Its closing line "No targets deployed" is expected and does not mean nothing went live.

## 11. The legal pages

`public/privacy/`, `public/terms/`, `public/cookies/` and `public/accessibility/` hold the four pages most websites are expected to have: the privacy policy, the terms of use, the cookie policy and the accessibility statement.

They were written from this website's own form and settings, so they say what the website really asks for and what it sets. `check-site.mjs` (step 3) lists the few details only the business can give: how long enquiries are kept, how quickly they are answered, the address, the region whose law applies, and the day someone checked the accessibility by hand. Each is marked `[SAMPLE: …]` in its page. Fill those in.

Then someone who knows the law where the business operates reads all four, before the website is announced. Until then this wording is a draft.

These pages are written when the website is downloaded. If the form changes later, or a statistics tool is switched on, download the website again: these pages change with it.
