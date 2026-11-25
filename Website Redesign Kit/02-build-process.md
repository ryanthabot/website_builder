# 02 — Build process

How to get from "a client's answers, and an existing website if there is one" to "a verified new website, live on the client's domain, with a quote form that sends email".

The new site is built from the kit's `starter/` folder, which holds the complete working site. Nothing from any other repository is needed.

Ten steps, in order. Each one says when it is finished. Do not skip step 8. The first version of the cleaning site passed its automated audit and still had misaligned lists, the wrong photos and an unreadable label, because nobody had looked at it.

Commands are written for Windows with Git Bash. They are the ones that worked on the cleaning-site job.

---

## Before you start

**You need**

- The existing website: a local folder or a repository address, and where it is live.
- The client's answers to the questionnaire in `03-client-content.md`.
- The client's photo and logo file, if they have one.
- Somewhere to publish: a GitHub account and, for Cloudflare, a login.
- For the form: an email-sending service (the starter's code uses Resend) and the address the requests should go to.

**One rule for the whole job:** never change the client's existing website or its repository. Build the new site in a new folder, from the starter, and publish it as a new repository and a new hosting project. The client compares the two and chooses. On the cleaning-site job the existing site stayed exactly as it was.

**Folders**

| Folder | Holds |
|---|---|
| `<business>/` | A copy of the kit's `starter/` folder. All editing happens here |
| `_scratch/` | Downloaded photos and screenshots |
| `_tools/` | A Python environment with Pillow, for preparing photos |

Keep downloaded files in their own folder and keep your scripts somewhere else. Run Python with the `-I` flag when it reads downloads.

---

## Step 1 — Look at what exists

Open the current site in a browser and take a screenshot of every section, at 1440px wide and again at a real phone width (390px). Look at each one.

The defects worth hunting for, because all of them were present on the site that job replaced:

1. **A dark tint over every photo.** It makes bright rooms look dirty.
2. **Photos that do not show what their caption says.** "Families" over an empty hotel bedroom.
3. **Emoji used as icons.**
4. **Lists pushed 40px to the right** by the browser's default padding.
5. **Small coloured labels that are nearly invisible,** especially over photos.
6. **A phone page with no button to tap** until the very bottom.

Also note what is good, so you keep it.

**Finished when** you have a written list, and you have seen each problem on a screenshot. Do not trust an audit score for this. Lighthouse cannot see any of the six.

---

## Step 2 — Lock the content

Work through `03-client-content.md`.

Make two lists: what the client has confirmed, and what the existing site says that the client never confirmed. The second list does not go on the new site.

**Finished when** every sentence, price and promise on the new page can be traced to something the client wrote.

---

## Step 3 — Plan, briefly

Decide five things and write them down in about fifteen lines:

1. **The colour scheme.** Pick one from `01-design-system.md` section 1, or make a new one and run the contrast script on it.
2. **The headline.** Under eight words. It names the result.
3. **The sections,** in the order from the design system, with any swap noted.
4. **The signature moment,** if the business's craft suggests one.
5. **Every photo slot,** with a one-line description of what the photo must show.

**Finished when** another person could gather the photos from your list without asking you anything.

---

## Step 4 — Gather the assets

### 4.1 Photos

**The starter ships with grey placeholder photos,** already at the right sizes and file names. Each one says `PLACEHOLDER` on it. Replace every one of them with a real photo, keeping the file names unless the page is changed too. `check_site.py` lists any that are still the placeholders.

**Finding candidates.** Unsplash photos are free to use on a business website, with no credit required. Unsplash refuses requests from scripts, so browse it in a real browser: open a search such as `https://unsplash.com/s/photos/white-kitchen-interior` and collect the image addresses, which look like `photo-1610276173132-c47d148ab626`. A bare download from `https://images.unsplash.com/photo-<id>?w=560&q=60` works fine.

**Choosing.** Download every candidate as a small thumbnail, lay them out on one sheet with labels, and look at the sheet. Then open your three or four favourites at full size. Choose photos that show the *result* the business sells, in one tonal family.

**Cropping and compressing.** Produce WebP files at the widths listed in the design system, section 7. This script crops by fractions of the source, so you can move the window without doing pixel arithmetic:

```python
# build_image.py
# usage: python build_image.py <source.jpg> <out.webp> <width> <height> [left top right bottom]
#        the four optional numbers are fractions of the source (0 to 1). Default: the whole image.
import sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
width, height = int(sys.argv[3]), int(sys.argv[4])
box = [float(v) for v in sys.argv[5:9]] if len(sys.argv) >= 9 else [0, 0, 1, 1]

with Image.open(src) as im:
    im = im.convert("RGB")
    w, h = im.size
    im = im.crop((round(w * box[0]), round(h * box[1]), round(w * box[2]), round(h * box[3])))
    im = im.resize((width, height), Image.LANCZOS)
    im.save(out, "WEBP", quality=80, method=6)
print(out, width, "x", height)
```

```python
# contact_sheet.py
# usage: python contact_sheet.py <folder of thumbnails> <out.jpg> <columns> <rows>
#        Thumbnails are sorted by file name and labelled 1, 2, 3 ... in that order.
import os
import sys
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
cols, rows = int(sys.argv[3]), int(sys.argv[4])
CW, CH, LABEL, PAD = 300, 225, 22, 6

files = sorted(f for f in os.listdir(src) if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp")))
sheet = Image.new("RGB", (cols * (CW + PAD) + PAD, rows * (CH + LABEL + PAD) + PAD), (245, 245, 245))
draw = ImageDraw.Draw(sheet)
for i, name in enumerate(files[: cols * rows]):
    try:
        with Image.open(os.path.join(src, name)) as im:
            im = im.convert("RGB")
            im.thumbnail((CW, CH))
    except OSError as e:
        print("could not open", name, e)
        continue
    x = PAD + (i % cols) * (CW + PAD)
    y = PAD + (i // cols) * (CH + LABEL + PAD)
    sheet.paste(im, (x + (CW - im.width) // 2, y + (CH - im.height) // 2))
    draw.rectangle([x, y, x + CW - 1, y + CH - 1], outline=(170, 170, 170))
    draw.text((x + 4, y + CH + 4), "#%d %s" % (i + 1, name[:34]), fill=(0, 0, 0))
sheet.save(out, "JPEG", quality=84)
print(out, len(files), "files,", sheet.size)
```

To set up Python with Pillow:

```bash
python -m venv _tools/venv
_tools/venv/Scripts/python.exe -m pip install pillow
```

**Checking.** Open every finished image once on its own, then again on the page. The cleaning-site job had a bathroom crop that needed a second look to get the window and the mirror in.

**The owner's photo.** Ask for a clear, upright, smiling portrait; a phone photo is fine. Crop it to 4:5 with the eyes about a third of the way down. Also make a square crop of the head and shoulders for the small round avatar.

**Link-preview image.** One 1200 × 630 JPEG showing the hero. Capture it from the finished page with the header hidden.

### 4.2 Fonts

The starter already holds the two fonts the design uses, Fraunces and Inter, in `public/fonts/`, with their licence files. Both are open source under the SIL Open Font Licence, which asks that the licence travel with the files. Keep the two licence texts beside them.

So there is nothing to do, unless the business has fonts of its own. Then:

1. Ask Google's stylesheet for the Latin subset only. Use a browser's user-agent string, so that it answers with modern font files:

   ```bash
   UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
   curl -s -A "$UA" "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,500..600,100&display=swap" -o fraunces.css
   awk '/\/\* latin \*\//{f=1} f{print} f&&/}/{exit}' fraunces.css | grep -oE "https://[^)]+"
   ```

2. Download the address that prints into `public/fonts/`, and copy the `unicode-range` line out of the `/* latin */` block into the matching `@font-face` rule in `styles.css`.
3. Save the new font's licence text beside the file.
4. Ask only for the weights the site uses: 500 to 600 for Fraunces and 400 to 700 for Inter. Requesting less makes the files smaller.

Host every font on the site itself. Never load one from another server. On the cleaning-site job, hosting the fonts raised the Lighthouse performance score on a phone from 90 to 98.

### 4.3 Icons

The starter uses one line-icon set, Lucide. The icons are inlined as `<symbol>` elements at the top of `<body>` and placed with `<use>`. Lucide is free under the ISC licence, which asks that its notice travel with the icons. The notice is in a comment above the symbols. Keep that comment.

To add an icon, download it and copy the markup from inside the downloaded `<svg>` into a new `<symbol>` in the same block:

```bash
curl -s -o phone.svg "https://cdn.jsdelivr.net/npm/lucide-static@latest/icons/phone.svg"
```

```html
<symbol id="i-phone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="..."/>   <!-- the inner markup of phone.svg -->
</symbol>
```

Place one with `<svg class="icon" aria-hidden="true"><use href="#i-phone"></use></svg>`. Icons are decorative, so every one is `aria-hidden`.

### 4.4 Favicon

The starter's favicon is an inline icon, so there is no file to forget: a dark rounded square with a white letter. The letter is the `business_initial` blank, so it is filled in with everything else. Use the client's real logo file if they have one.

---

## Step 5 — Build

### 5.1 Start from the starter

Copy the kit's `starter/` folder to the working folder. Never edit the starter itself, so that it stays clean for the next job. The copy is a complete working site, in the layout Cloudflare Workers use:

```
FILL-IN.json             the fill-in sheet: every piece of the business's wording, each with a hint
wrangler.jsonc           settings for the Cloudflare Worker
.gitignore               .wrangler/ and node_modules/
public/
  index.html             the whole page
  styles.css             fonts, tokens, reset, components, breakpoints
  script.js              menu, reveal effects, price picker, estimate, form, action bar
  pricing.js             every price and the estimate function: the one source for the page and the emails
  robots.txt
  sitemap.xml
  images/                grey placeholder photos, at the right sizes
  fonts/                 two font files and two licence texts
src/
  index.js               the Worker: hands the form's address to the handler, answers unknown addresses
  inquiry.js             the form's endpoint: validation, spam trap, sending
  emails.js              the two emails, built to match the site
```

No build tools and no packages to install. Without its comments, `wrangler.jsonc` is twelve lines. It holds no secret.

`script.js` is loaded with `<script type="module">`, because it imports `pricing.js`. A script that uses `import` does nothing if the page loads it any other way.

### 5.2 Fill in the starter

The starter holds no business's content. Every piece of wording is a blank in double braces, `{{like_this}}`, and every price is `0`. The kit's scripts refuse to pass while any remains. So nothing made up can reach a live site by being overlooked.

1. **Type the prices into `public/pricing.js`.** Each `0` becomes a price the client gave.
2. **Fill in `FILL-IN.json`.** It lists every blank, each with a hint on the line after it. The answers come from the client's questionnaire. Headlines and short descriptions may be drafted. List every one that is drafted.
3. **Put the answers into the site:**

   ```bash
   python "<kit folder>/scripts/fill_in.py" "<site folder>"
   ```

   It replaces every blank in the site's files, and reports any that is still empty. Fix those and run it again, until it says that no blank remains.
4. **Fit the shape to the business.** The starter has four steps, two frequencies, four services, eight places and sixteen checklist items, like the cleaning site. Keep the ids and change the words. If the client gave fewer, delete the extra buttons, options and list items, in the page and in `pricing.js` together.
5. **Decide about the hero effect.** The starter's main photo starts hazy and is wiped clean, which suits a cleaning business. For any other business, delete the two marked lines in `index.html`, the ones named `wipe-haze` and `wipe-blade`. The photo then simply appears.
6. **Run the structure check,** `check_site.py` (see `04-qa-checklist.md`, section B). It lists anything left over.

After this, edit the site's files directly. `fill_in.py` has done its one job.

**Finished when** `check_site.py` ends with `OK`. That means no blank is left and no photo is still a placeholder.

### 5.3 The head of the page

In this order:

1. Character set, viewport, title, description, theme colour, favicon.
2. Canonical address.
3. Open Graph tags: type, site name, title, description, url, image, image width and height, image alt.
4. `twitter:card` set to `summary_large_image`.
5. Font preloads and the stylesheet.
6. One inline script that adds the class `js` to `<html>`.
7. Structured data as JSON-LD.

The title is built from three of the blanks: `<business name> — <what it sells> in <area>`. The starter already has it in that form.

The `js` class matters. Every "hidden until revealed" style is written under `.js`, so with JavaScript switched off nothing is hidden.

### 5.4 Structured data

Describe the business with `schema.org` types. Include only what the client confirmed. On the cleaning-site job the opening days were left out because the client gave hours but not days.

```json
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": "<business name>",
  "description": "<one or two sentences>",
  "url": "<the final address>",
  "image": "<address of the link-preview image>",
  "telephone": "<+1 plus digits>",
  "email": "<address>",
  "priceRange": "$$",
  "areaServed": { "@type": "AdministrativeArea", "name": "<region>" },
  "address": {
    "@type": "PostalAddress",
    "addressLocality": "<town or region>",
    "addressRegion": "<province or state>",
    "addressCountry": "<two-letter code>"
  }
}
```

### 5.5 How the CSS is organised

One file, in this order: `@font-face`, tokens in `:root`, reset, utilities, components, breakpoints, reduced motion, print.

The reset matters more than it looks. This version is the result of every layout bug on the cleaning-site job:

```css
*, *::before, *::after { box-sizing: border-box; }
* { margin: 0; }
img, svg, video { display: block; max-width: 100%; }
img { height: auto; }
button { padding: 0; background: none; border: 0; cursor: pointer; }
a { color: inherit; text-decoration: none; }
ul, ol { padding: 0; list-style: none; }   /* the default margin reset does not touch this indent */
dl, dd { margin: 0; }
```

Write for the phone first. Add rules inside `@media (min-width: ...)` as the screen grows.

Do not force text onto one line unless it has been measured with the longest wording a business could use. A business's name, its area and its prices can all be longer than the cleaning site's. The checklist has a long-content copy for this (section C).

Give every component its own class name and avoid styling bare elements outside the reset. A rule on `section` and a rule on `.section` will fight each other, and the loser depends on where each one appears in the file.

### 5.6 What the JavaScript does

Small, plain, and in this order. The code is in `starter/public/script.js`.

| Part | Behaviour |
|---|---|
| Header and menu | A hairline appears on the header after scrolling. The menu button opens a dropdown card, locks page scrolling, closes on Escape and returns focus to the button |
| Signature reveal | Waits for the hero image to load, then starts the effect. Shows the clean photo at once when the visitor prefers reduced motion, or when the effect's two layers have been removed from the page |
| Scroll reveal | An `IntersectionObserver` adds `is-in` to each section as it enters the viewport. With no observer or with reduced motion, everything is shown immediately |
| Price picker | Buttons with `aria-pressed`. Click or arrow keys change the prices. The prices come from `pricing.js`. The page also shows the first step's prices as plain HTML, so they are right even before the script runs |
| Estimate | Worked out again from `pricing.js` whenever the step, the service or the frequency changes. The "how often" field appears only for a service whose price depends on it |
| Mobile action bar | Two observers: one on the hero's main button and one on the quote section. The bar shows when the button is not fully on screen and hides at the form |
| Quote form | Checks the required fields. Posts the choices to `api/inquiry`. On success, shows the server's answer, including whether the visitor's copy was emailed. On any failure, opens the visitor's email program with the message filled in |
| Local preview | On `localhost` the form does not post, because there is no server behind it. It says so under the button instead |
| Figure size | The estimated price is measured, and its size steps down until it fits on one line. It is measured again when the phone is turned and when the headline font has loaded |

### 5.7 Prices in one file

`public/pricing.js` is the only place a price is typed. It holds:

- `BUSINESS`: the name, the initial, the tagline, the offer, the phone, the email, the website and the time zone.
- `HOME_SIZES`, `SERVICES`, `FREQUENCIES`: the choices the form offers. Each has an `id`, which the form posts, and the words to show. `HOME_SIZES` is whatever the main price is stepped by. On a cleaning site that is the size of the home. Keep the internal names and change the words.
- `SIZE_PRICES`: the price for each step and each frequency.
- `FLAT_RATE`: the low and high ends of the service charged at a flat rate.
- `SIZED_SERVICE`: the one service whose price depends on the step and the frequency.
- `WORDING`, and each frequency's `priceSentence`: the sentences used in emails. Each is a blank from `FILL-IN.json`. `{price}`, `{service}` and `{size}` mark where the figures go.
- `money()` and `estimate(serviceId, stepId, frequencyId)`, which return the figure and a sentence for any combination, or `null` when there is nothing to show.

The page imports it for the picker and the estimate panel. The Worker imports it for the two emails. Change a price once and it changes everywhere.

Three rules for `estimate()`:

1. **It returns only prices the client published.** When a choice is missing it returns a range or a "From" price, never a guess.
2. **A range is lowest first and joined with "to".** Work it out with `Math.min` and `Math.max`. Do not rely on the order the prices were typed in.
3. **A service priced by quote returns "Free quote",** with no number anywhere near it.

**The one exception.** The page also prints its prices as plain HTML, for visitors whose browser does not run the script, and for search engines. Those eight printed prices are blanks in `FILL-IN.json`, beside the steps' words. So they are typed a second time, and they can disagree with the file. The form-and-emails check in `04-qa-checklist.md`, section I, compares the two. Run it after any price change.

### 5.8 The form's server part

`src/inquiry.js` runs on a Cloudflare Worker. It reads the form, drops obvious bots and sends two emails through Resend, the sending service used on the cleaning-site job.

| Request | Answer |
|---|---|
| Anything other than a POST | 405 with a JSON message |
| The hidden spam field is filled | `{"ok": true}` and nothing is sent |
| The body is not JSON | 400 with a message |
| No sending key is configured on the host | 500, so the page falls back to email |
| No name, or a name under two letters | 400 with a message |
| No email, or one that is not shaped like an email | 400 with a message. Email is required because a copy is sent back to it |
| A step, service or frequency the form does not offer | Treated as not chosen. Nothing is looked up and nothing breaks |
| The email to the business is refused | 502, so the page falls back to email |
| The email to the business is sent | `{"ok": true}` |

Only after the business's email has gone out does it send the confirmation to the visitor. If that one is refused, the request still counts. The answer is then `{"ok": true, "copySent": false}`, and the page leaves out the sentence about the copy.

**The business must always hear about a request.** Its email goes first, and it alone decides whether the request succeeded. The visitor's copy is a courtesy.

The sending key is a secret stored on the host, never in the code. Anything a visitor types is escaped before it is put into an email.

The emails are sent from `hello@` followed by the site's own domain, read from `BUSINESS.website`. The sending service must have accepted that domain. The time in the business's email uses `BUSINESS.timeZone`. Both are blanks in `FILL-IN.json`.

### 5.9 The two emails

`src/emails.js` builds both emails from the same `estimate()` the page uses. The design is in `01-design-system.md`, section 5.

| | To the business | To the visitor |
|---|---|---|
| Sent | First | Second, and only if the first succeeded |
| Subject | "New quote request from Jane Doe — $150 estimated" | "We received your quote request — Business name" |
| A reply goes to | The visitor | The business |
| Contains | The figure, every field, the visitor's message, when it arrived, a reply button | The figure, every field, the visitor's message, "What happens next", a call button |
| If it fails | The visitor is told, and the page falls back to email | The request still counts, and the page is told |

Build the emails with tables and inline styles, because email programs remove style sheets. Escape every piece of typed text. Every piece of wording in them is a blank from `FILL-IN.json`, so the emails are filled in with the page.

**Open both emails before calling them finished.** The check script writes sample emails to a folder (see `04-qa-checklist.md`, section I). The cleaning-site job's emails had four defects that showed only when they were opened: a button with no address, square corners on the dark footer, an initial sitting off-centre, and "of a 3 bedrooms home".

---

## Step 6 — Make it work at every width

Follow section 8 of the design system. Then measure; do not estimate. The measuring script is in `04-qa-checklist.md`.

---

## Step 7 — Search and sharing

- **One `h1`,** then one `h2` per section in page order.
- **The area and the service in the title and the first heading.**
- **Every price as plain text somewhere on the page,** because a picker that draws numbers with JavaScript shows search engines nothing.
- **The printed prices agree with the price file.** The page prints its own copy for visitors without JavaScript. The form-and-emails check in `04-qa-checklist.md`, section I, compares the two.
- **A `robots.txt`** that allows everything and names the sitemap.
- **A `sitemap.xml`** with the one page and its last-modified date.
- **`alt` text on every photo** that says what is in it.
- **Relative addresses for every file** (`styles.css`, `images/hero-640.webp`), so the site works both at a domain root and inside a sub-folder.
- **Absolute addresses only for things other sites read:** the canonical address, the link-preview image and the structured data.

---

## Step 8 — Verify

Work through every item in `04-qa-checklist.md`. A site is not finished while an item is unchecked. If something cannot be checked, the handover says so.

---

## Step 9 — Publish a preview

### 9.1 A new repository

The working folder is a copy of the starter, so it is already a complete site. Give it a repository of its own. Nothing from the client's existing site is copied in, and its repository is never touched.

```bash
cd <site folder>
git init -b main
git add -A
git commit -m "New site for <business>"
gh repo create <business>-site --public --source=. --remote=origin --push
```

A private repository works as well, as long as the host's GitHub integration is allowed to read it.

If the client's existing site is not in a repository at all, put it in one first, unchanged, so that the old version is kept.

### 9.2 A Cloudflare Worker

Cloudflare serves the files in `public/` and runs the form's code. Normally the site is built from the repository and deployed every time something is pushed, so there is nothing to upload by hand. The same command can also be run by hand when a build is late (see the end of this section).

**Once, in the Cloudflare dashboard**

1. Log in to the account that will own the site. For a client's live site that is usually the client's own account.
2. Choose to import a Git repository, and pick this one.
3. Check three settings before saving:
   - The Worker's **name.** It must match `"name"` in `wrangler.jsonc` exactly.
   - The **deploy command,** which is `npx wrangler deploy`. There is nothing to build, so no build command is needed.
   - The **production branch,** which is `main`.
4. Save. The first build starts at once.

Importing a repository makes a Worker, not a Pages project. On the cleaning-site job a Pages project was created first. Its build refused the site, because a `functions` folder and static files were both in the root of the repository. The layout in step 5.1 is the result.

**What to expect**

| | |
|---|---|
| Time from push to live | 3 to 8 minutes on the cleaning-site job |
| Where to watch | The Worker's Deployments tab in the dashboard. "View build history" sits at the bottom of it |
| What GitHub shows | For a direct push to the production branch, nothing. A commit on a pull request gets a comment and a check |

**An address before the domain is connected.** The starter's `wrangler.jsonc` has `"workers_dev": true`. Until the client's domain is attached, the Worker then has an address of its own, of the form `<worker-name>.<account>.workers.dev`, which the dashboard shows. Set it to `false` at launch, once the domain is attached.

**If nothing has deployed after 10 minutes**

- Look at the Worker's build history in the dashboard. A failed build shows its log there.
- Check the Worker's **name** setting. If it differs from `wrangler.jsonc`, the build stops and offers to change the file.
- Look at Cloudflare's status page for the Workers API: `https://www.cloudflarestatus.com`. On the cleaning-site job pushes went unbuilt for more than half an hour during a Workers API incident, while the status page warned that deployments "may not show up right away".
- Push again, or choose to retry the build in the dashboard.
- Deploy by hand (below). On the cleaning-site job this is what put the changes live, and each one was serving within half a minute. It changes the client's live site, so on a real job it waits for the owner's go-ahead.

**The sending key**

Add the key once, as a secret. It is never written into a file.

- In the dashboard: the Worker's settings, under variables and secrets, named `RESEND_API_KEY`.
- Or from a terminal that is logged in to the same account:

```bash
npx wrangler@latest secret put RESEND_API_KEY --name <worker name>
```

The command asks for the value and does not echo it. Until the key is in place the form answers "Server not configured", which is correct.

**Deploying by hand instead of waiting for the build**

Run the same command the build uses, from the site folder, on a computer that Wrangler has signed in to the account owning the Worker:

```bash
cd <site folder>
npx wrangler@latest whoami                               # must name the account that owns the Worker
CI=true WRANGLER_SEND_METRICS=false npx wrangler@latest deploy
```

It uploads a new version and switches the live site to it. On the cleaning-site job the changed files were being served 12 to 24 seconds after the command.

The output ends with `No targets deployed` and then `Current Version ID`. The first line is expected and does not mean the deploy failed. It says only that the command changed no addresses, because the configuration lists none on purpose: the address is bound in the dashboard, so a deploy can never alter it. **Do not read that line as "nothing went live".** On the cleaning-site job it was read that way for several hours, and a delayed build was left waiting when a hand deploy would have fixed it in half a minute.

Then confirm, by comparing a changed file at its live address with the repository (see `04-qa-checklist.md`, section J). The previous version stays listed, and the dashboard can roll back to it.

**One warning about logging in.** `npx wrangler login` signs the computer in to one Cloudflare account and forgets the previous one. If you work on more than one account, check which one you are in before anything that changes a site:

```bash
npx wrangler@latest whoami
```

### 9.3 GitHub Pages instead

Add `robots.txt` and a sitemap, push, then switch Pages on for the repository:

```bash
gh api -X POST https://api.github.com/repos/<account>/<repo>/pages -f "source[branch]=main" -f "source[path]=/"
```

Write the full `https://api.github.com/...` address. Git Bash rewrites a path that starts with `/repos/` into a folder path and the command fails.

GitHub Pages cannot run the form's code. There the form opens the visitor's email program instead, which loses the estimate and both branded emails. That is why the cleaning site uses a Worker.

### 9.4 A local preview while you work

```bash
cd public
python -m http.server 4173 --bind 127.0.0.1
```

Open `http://localhost:4173`. This small server does not tell browsers when a file changes, so after editing a stylesheet force a full reload, or you will be looking at the old one.

**The form on a local preview cannot send,** because there is no Worker behind a plain local server. The page knows when it is on `localhost` and says so under the button, with the live address, instead of trying and failing. On the cleaning-site job the form was tried on a local preview and it opened the email program instead. From the page alone, nobody could tell whether sending was broken or simply not available there.

**To try the form and the emails locally,** the check script in `04-qa-checklist.md`, section I, runs the real handler with the sending service replaced by a stub that can send nothing, and writes sample emails you can open. To click through the form in a browser, serve the page and the handler together in the same way. The checklist explains how.

### 9.5 Launch: the domain and the emails

Do this after the client has approved the preview.

1. **Connect the domain.** In the dashboard, open the Worker's settings and add the domain as a custom domain. The domain must already be in the same Cloudflare account. Then set `"workers_dev": false` in `wrangler.jsonc`, so the temporary address is switched off.
2. **Let the sending service use the domain.** In Resend, add the domain and complete its checks. Emails can then be sent from an address on it, such as `hello@<domain>`.
3. **Add the sending key** to the Worker (see 9.2).
4. **Send one real request** from a phone, labelled as a test. Confirm that both emails arrived: the client's, and the copy to the address that was typed in.
5. **Try the address the other two ways people type it:** without `https://`, and with `www.` in front. Both should reach the site. In the dashboard's SSL settings, switch on "Always Use HTTPS". Add `www.<domain>` as a second custom domain of the Worker.

The cleaning site was launched without step 5. Typed without `https://`, the address loads the site over an unencrypted connection instead of switching to the secure one. Typed with `www.` in front, it does not reach the site at all.

---

## Step 10 — Hand over

The handover has five parts:

1. **Two links:** the new site and the old one.
2. **What changed,** in plain words, with the before-and-after numbers (overflow, page height, audit scores).
3. **What was checked and how.** Say which checks were run, and name anything that was not. Attach the sign-off record from `04-qa-checklist.md`, section L.
4. **What is standing in for the real thing.** Every stock photo, every line you drafted, every list the client has not seen.
5. **What is not switched on yet.** Usually the domain, email sending, and anything the client has not confirmed.

See `03-client-content.md` for the list of things the client must confirm before launch.
