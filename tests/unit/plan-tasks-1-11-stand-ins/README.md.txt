# Putting {{businessName}} online

A STAND-IN for issue #24: G.5 of plan.md describes this guide in prose and gives no text. This file is written from its ten sections.

## 1. What this folder holds

- `site.config.js`: the business details, and where enquiries go.
- `wrangler.jsonc`: the settings for Cloudflare.
- `public/index.html`: the page.
- `public/privacy/`, `public/terms/`, `public/cookies/`, `public/accessibility/`: the four legal pages.
- `public/styles.css`, `public/script.js`: the page's styles and script.
- `public/fonts/`, `public/images/`: the fonts and the photos, hosted on the site.
- `public/robots.txt`, `public/sitemap.xml`, `public/_headers`: what a search engine reads, and the security headers.
- `src/index.js`, `src/inquiry.js`, `src/emails.js`: the Worker and its form endpoint.
- `check-site.mjs`: lists what must be fixed before launch.
- `README.md`, `SETUP-GUIDE.md`, `HANDOFF.md`: this checklist, the same steps without commands, and the brief for the agent.

## 2. What you need first

- A GitHub account.
- A Cloudflare account.
- The email address enquiries go to.
- A Resend account, with this site's domain added.

## 3. Fix what the check lists

Run `node check-site.mjs` in this folder. It lists example wording, grey placeholder photos, unset details and an email address that is not an address. It must print `OK` before anything else is done.

## 4. Put the site in a repository

Run, in this folder:

```
git init -b main
git add -A
git commit -m "My website"
gh repo create {{workerName}}-site --private --source=. --remote=origin --push
```

A private repository works as long as the host's GitHub connection may read it.

## 5. Add it to Cloudflare as a Worker

Log in to the account that will own the site. Import the repository. Check three settings before saving:

- The Worker's name is `{{workerName}}` and must match `wrangler.jsonc` exactly.
- The deploy command is `npx wrangler deploy`.
- The production branch is `main`.

## 6. Add the sending key

In the Worker's settings, under variables and secrets, add `RESEND_API_KEY`. Until it is there the form answers "Server not configured", which is right.

## 7. Let the sending service use the domain

In Resend, add `{{domain}}` and complete its checks. The two emails are sent from `hello@` followed by the domain.

## 8. Connect the domain

Add it as a custom domain of the Worker. It must already be in the same Cloudflare account. Then set `"workers_dev": false` in `wrangler.jsonc`.

## 9. Send one real request

Send one real request from a phone. Both emails must arrive: the business's and the visitor's copy.

## 10. If a push is not live after ten minutes

Look at the Worker's build history. Check that the name matches. A hand deploy is `npx wrangler whoami`, which must name the right account, and then `npx wrangler deploy`. Its closing line "No targets deployed" is expected and does not mean nothing went live.

## 11. The legal pages

`public/privacy/`, `public/terms/`, `public/cookies/` and `public/accessibility/` hold the four pages most websites are expected to have. They were written from this website's own form and settings. `check-site.mjs` lists the few details only the business can give. Each is marked `[SAMPLE: …]` in its page. Fill those in. Then someone who knows the law where the business operates reads all four, before the website is announced. If the form changes later, or a statistics tool is switched on, these pages change with it.
