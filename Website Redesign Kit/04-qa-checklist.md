# 04 — QA checklist

How to check a site built from this kit. Every section applies to every site.

Three habits make the difference:

- **Measure, then look.** The scripts give numbers. Only a person looking at a screenshot can tell whether a photo shows the right thing or a section looks right.
- **A check that was not run is reported as not run.** Never as passed.
- **Prove a check can fail.** A script that printed nothing because it crashed is not a pass. While this kit was being written, its own checking scripts had five kinds of mistake. One crashed on a typo, one searched for a pattern that could never match, one flagged things that were tall by design, one crashed when an email it expected was missing, and one passed an unescaped name because a safe copy of it appeared elsewhere in the same email. Each was found only by running the script against something with a known problem.
- **Reading a page's text is not looking at it.** On the cleaning-site job the message shown after sending was reported as correct because its text read back correctly. It was white on white. Anything a visitor sees gets a screenshot, and the screenshot gets looked at.
- **One step at a time.** Finish a change. Then run the check that depends on it. A check that started before its input changed proves nothing. This kit's own proof once printed `ALL GOOD` from a run that had begun before a corrected file was saved.

The scripts are in the kit's `scripts/` folder. `<kit folder>` below means the path to that kit folder, and `<site folder>` the repository of the site being checked.

---

## A. Serve the site locally

```bash
cd <site folder>/public
python -m http.server 4173 --bind 127.0.0.1
```

Open `http://localhost:4173`. This server does not tell browsers when a file changes. After editing a stylesheet, force a full reload before you judge anything.

It serves the page only. The form cannot send from here, and the page says so under its button. Section I covers testing the form.

---

## B. Structure, links and files

Run the kit's structure check against the site folder. It needs only standard Python. It reads files and changes nothing.

```bash
python -I "<kit folder>/scripts/check_site.py" "<site folder>"
```

Give it the repository root for the Worker layout (site files in `public/`), or the folder that holds `index.html` for a flat layout.

**Pass:** it ends with `OK`. Anything it lists is fixed, not explained away.

It checks:

- HTML tags are closed, ids are unique, and there is exactly one `h1`.
- Every in-page link has a target.
- Every image has an `alt` attribute, and every form control has a label.
- A script that uses `import` or `export` is loaded with `type="module"`.
- Every file that the page, the stylesheet or the scripts mention exists. Every image, font and extra script in the folder is used.
- Fonts are hosted on the site, not loaded from Google.
- The structured data is valid JSON.
- No note meant for the client is left in the visible text.
- No blank from the starter is left. It lists each one, with how many places it is in.
- No photo is still one of the starter's grey placeholders. It lists each one.
- With the Worker layout: `wrangler.jsonc` can be read, its `name`, `main` and `assets.directory` are set, the files they name exist, no old `functions/` folder is left behind, and every file the Worker's code imports exists.

**Prove it can fail.** One command proves every script in the kit, and the starter itself:

```bash
python "<kit folder>/scripts/prove_kit.py"
```

It must end with `ALL GOOD`. It fills a copy of the starter with a fictional lawn-care business, which is nothing like a cleaning business, and requires every check to pass on that. It then plants faults one at a time, in fresh copies, and requires each check to report them. It needs Python with Pillow, and Node.

This check has had faults of its own. On the cleaning-site job it missed a visible "Replace these" note, and it reported `res.json()` as a missing file because a code comment mentioned `res.js`. While the starter was being built, it reported `1 blanks` with no name, because the pattern that finds blanks forgot to capture the name.

It does not run the page's JavaScript. A leftover note inside `script.js` has to be searched for by hand.

---

## C. Layout at every width

Run this in the browser while the local site is open. It loads the site into frames of exact widths and measures each one.

```js
// Layout sweep. Run in the page on the site's own origin (for example http://localhost:4173/).
async () => {
  const WIDTHS = [320, 340, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
  // Things that must stay on one line. Edit the list to match the site.
  const SINGLE_LINE = '.nav > a, .header-phone, .header-cta, .logo-text, .areas-title, .btn';
  const isWrapped = (el) => {
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (cs.visibility === 'hidden' || cs.display === 'none' || box.width === 0) return false;
    let line = parseFloat(cs.lineHeight);
    if (isNaN(line)) line = parseFloat(cs.fontSize) * 1.35;
    const oneLine = line + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
      + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    return box.height > oneLine + 4;
  };
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none';
  document.body.appendChild(host);
  const results = [];
  try {
    for (const w of WIDTHS) {
      const f = document.createElement('iframe');
      f.style.cssText = `width:${w}px;height:800px;border:0;display:block`;
      host.appendChild(f);
      const loaded = new Promise((res) => { f.onload = res; });
      f.src = location.pathname + '?sweep=' + w + '&t=' + Date.now();
      await loaded;
      await new Promise((r) => setTimeout(r, 500));
      const d = f.contentDocument;
      const vw = d.documentElement.clientWidth;
      const clipped = (el) => {
        for (let p = el.parentElement; p && p !== d.body; p = p.parentElement) {
          if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
        }
        return false;
      };
      const offenders = [];
      d.querySelectorAll('body *').forEach((el) => {
        const r = el.getBoundingClientRect();
        const hidden = getComputedStyle(el).visibility === 'hidden';
        if (!hidden && r.width > 0 && r.right > vw + 0.5 && !clipped(el)) {
          offenders.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]);
        }
        for (const pseudo of ['::before', '::after']) {
          const c = getComputedStyle(el, pseudo);
          if (c.content === 'none' || c.position !== 'absolute') continue;
          const x1 = el.getBoundingClientRect().left + parseFloat(c.left) + parseFloat(c.width);
          if (x1 > vw + 0.5) offenders.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0] + pseudo);
        }
      });
      const items = [...d.querySelectorAll(SINGLE_LINE)];
      const wrappedItems = items.filter(isWrapped).map((el) => el.textContent.trim().slice(0, 24));
      const logo = d.querySelector('.logo-text');
      const toggle = d.querySelector('.nav-toggle');
      results.push({
        width: w,
        overflowPx: d.documentElement.scrollWidth - vw,
        offenders: [...new Set(offenders)].slice(0, 5),
        pageHeight: d.documentElement.scrollHeight,
        logoGap: logo && toggle && getComputedStyle(toggle).display !== 'none'
          ? Math.round(toggle.getBoundingClientRect().left - logo.getBoundingClientRect().right)
          : null,
        wrappedItems
      });
      f.remove();
    }
  } finally {
    host.remove();
  }
  return results;
}
```

**Pass:**

- `overflowPx` is `0` at every width.
- `offenders` is empty at every width.
- `logoGap` is a positive number at every phone width.
- `wrappedItems` is empty, or holds only lines you have looked at and meant to wrap. The service-area line and button labels are allowed to wrap when they are too long. A button label that wraps is a sign to shorten it.

**Prove the wrap check works once.** Squeeze one item so that it must wrap, run the check on it, and confirm it is reported. A check that has never failed might not be checking.

**What the sweep does not cover:** hover states, real touch, safe areas on notched phones, or whether anything looks good.

**Run it a second time on the long-content copy.** The layout holds with the wording a site was built for. It has to hold with the wording the next business brings, and nobody knows how long that will be. This script makes a copy of the site with longer wording in the places where length causes trouble: the name, the area line, button labels, service names, the steps, the hours and the prices.

```bash
python "<kit folder>/scripts/stress_copy.py" "<site folder>" "<a scratch folder>"
```

Serve the copy and run the sweep on it. Overflow must still be `0` at every width. Then look at where the text wraps, because a page can stop overflowing and still look wrong.

Why it matters. The cleaning site measures `0` at every width with its own wording. Given this longer wording, it scrolled sideways at 8 of the 13 widths, by up to 269px. The first site built from the starter measures `0` at every width with the same longer wording.

---

## D. Look at it

Screenshots of every section, on desktop and on a phone. Look at each one.

| View | What to capture | What you are looking for |
|---|---|---|
| Desktop, 1440px | Every section | Matches the design system. Nothing overlapping, cut off or unexpectedly empty |
| Phone, 390px | The first screen only | Photo, headline and both buttons fit without scrolling |
| Phone, 390px | The whole page | Every section. No sideways scroll. No gap wider than a section's padding |
| Phone, 390px | Scrolled past the hero | The action bar is visible at the bottom |
| Phone, 390px | Menu open | Links, button and phone number are readable and inside the card |
| Phone, 390px | The form | Fields are visible as boxes, with and without focus |
| Desktop | The form | A focused field, and a field showing an error |
| Both | The form with a price chosen | The estimate panel is on the tint colour. The figure carries the yellow mark and the text under it names what was chosen |
| Both | The form with a price range | The range reads from the lower price to the higher one, joined by "to" |
| Phone, 390px | After sending | "Request received", then the sentence about the emailed copy, then the phone number, all in dark text on the white card. On the cleaning-site job this message was white on white while its text read back as correct. Look at the colours, and run the contrast check in section G |
| Desktop, window 600px wide | Each sample email | Matches the site: the round mark, the yellow mark, the price block, rounded corners on the dark footer |
| Phone, 390px | Each sample email | Headline and figure fit. Nothing is cut off at the side |
| Both | Link-preview image | The hero, with no header and no scrollbar |
| Both | Every photo | None is still a grey placeholder. A placeholder says `PLACEHOLDER` on it |

**How to get a true phone view.** Use a browser automation tool that sets the viewport, such as Playwright. Chrome on Windows will not make a window narrower than about 500px, so dragging a window smaller, or launching Chrome with a window width of 390, lays the page out at about 500px and then crops it. The result looks broken and means nothing.

Before a whole-page phone screenshot, scroll from top to bottom once. Otherwise the sections that appear on scroll are captured while still invisible.

For whole-page desktop screenshots without an automation tool:

```bash
"C:/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
  --window-size=1440,7000 --force-device-scale-factor=1 --virtual-time-budget=8000 \
  --user-data-dir=<an empty folder> --screenshot=<out.png> "http://localhost:4173/"
```

Set the height to the page's height from the sweep. Cut the tall image into screen-sized strips to look at it properly; a whole page shrunk to fit on one screen hides every defect.

**The emails are part of the design.** Open every sample email that section I writes, and look at it as carefully as the page. On the cleaning-site job each of the four email defects was invisible in the code and obvious on screen.

---

## E. Interactions

Use real clicks and real key presses. Calling an element's `click()` or `focus()` from a script can skip states that a visitor would see.

- [ ] **Menu on a phone:** opens, page cannot scroll behind it, Escape closes it, focus returns to the button.
- [ ] **Price picker:** each option changes the prices. Left and right arrow keys work. Only one button reads "pressed".
- [ ] **Action bar:** hidden while the hero button is on screen. Shown after it leaves. Hidden again at the form.
- [ ] **Estimate, every kind of price.** In the form, choose each in turn and read the panel. A full choice gives one price. A missing "how often" gives a range, lower price first, joined by "to". No step chosen gives "From" and the lowest price. A service priced by quote gives "Free quote", with no number anywhere near it. To see all of them at once, run `node "<kit folder>/scripts/list_estimates.mjs" "<site folder>"`.
- [ ] **The figure stays on one line on phones.** At 320px, 360px and 390px, no figure breaks onto a second line. A single price keeps its full size. Check it on the live site as well as locally, once with the font files held back, because a local preview loads fonts instantly and hides this.
- [ ] **"How often" appears only when it matters.** It is hidden for every service except the one whose price depends on it, and a choice made earlier is cleared when it is hidden.
- [ ] **Quote buttons carry the choice down.** "Get a free quote" under the price picker selects that service and the step picked above it. "Ask for a quote" on a card selects that card's service.
- [ ] **Form, missing details:** submit it empty. Each required field is named. Submit without an email: the email field is named.
- [ ] **Form, bad email:** submit with a malformed address. The browser reports it.
- [ ] **Form, success:** submit valid details with the endpoint simulated. "Request received" appears, and the sentence mentions the emailed copy.
- [ ] **Form, copy refused:** the same, with the endpoint answering that the visitor's copy was not sent. "Request received" appears, and the sentence does not mention a copy.
- [ ] **Form, sending fails:** submit with the endpoint unavailable. The visitor's email program opens with the message filled in, and the button becomes usable again.
- [ ] **On a local preview,** the form does not try to send. A note under the button says why and gives the live address.
- [ ] **Keyboard only:** Tab from the top of the page to the bottom. Every stop shows a visible focus ring, including on the dark quote section.
- [ ] **Reduced motion:** with the operating system's reduce-motion setting on, nothing animates and nothing is hidden.
- [ ] **JavaScript off:** every section is visible and readable. The picker shows the prices printed in the page. The estimate panel shows only its prompt. Nothing is hidden.

**Reading styles from a script.** A value read a moment after a change can be half-way through a transition. On the cleaning-site job a field was measured during its focus transition and looked broken. Wait for the transition to finish, read the value twice, and click for real before concluding anything.

---

## F. Content

- [ ] Every item in the register (`03-client-content.md`) is marked confirmed, or is listed in the handover.
- [ ] No review, guarantee, credential or award is on the page unless the client supplied it.
- [ ] Every price matches the client's answer, with its condition.
- [ ] Every estimate matches the price file. `list_estimates.mjs` ends with "Every range runs lowest to highest, and none reads 'A or B'".
- [ ] The prices printed in the page's HTML match the price file. The form-and-emails check in section I compares them.
- [ ] Both emails show the same figure the form showed.
- [ ] The client's email address is right in every place it decides something: on the page, in the price file (which decides where requests are sent), and as the reply address on the visitor's email.
- [ ] The emails are sent from an address on the client's domain, and the sending service has accepted that domain.
- [ ] Hours include days only if the client gave days.
- [ ] Every link goes somewhere. Search the page for `href="#"`: there should be none.
- [ ] Tapping the phone number on a phone starts a call to the right number.
- [ ] Each photo shows what its caption and its `alt` text say it shows.
- [ ] Every line drafted by you is in the handover list, including the wording of the two emails.

---

## G. Accessibility

Run the contrast script from the design system. Then check by hand what no audit covers:

- [ ] Text over photographs is readable. Lighthouse cannot measure these.
- [ ] Form-field borders reach 3:1 against the form card.
- [ ] The focus ring is visible on light and on dark backgrounds.
- [ ] Touch targets are at least 44px.
- [ ] A screen reader would get the full price list, not only the currently selected price.
- [ ] The estimate panel is announced when it changes, and so is the message after sending.

### Text contrast inside the form card

Lighthouse reads the page once, in its first state. It never sees the message that appears after sending. So measure that card yourself, in every state it can be in. Run this in the page. Edit the selector if the card has another class.

```js
// Lists every piece of text inside one container that is hard to read.
() => {
  const root = document.querySelector('.quote-form');
  const parse = (c) => { const m = (c || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const over = (top, under) => ({ r: top.a * top.r + (1 - top.a) * under.r, g: top.a * top.g + (1 - top.a) * under.g, b: top.a * top.b + (1 - top.a) * under.b, a: 1 });
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // What is actually behind the text, with any see-through layers blended in
  const behind = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; } }
    let base = layers.pop() || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 1) base = over(base, { r: 255, g: 255, b: 255, a: 1 });
    while (layers.length) base = over(layers.pop(), base);
    return base;
  };
  const found = [];
  root.querySelectorAll('*').forEach((el) => {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    if (!text) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.getBoundingClientRect().width === 0) return;
    const bg = behind(el);
    const r = ratio(over(parse(cs.color), bg), bg);
    found.push({ text: text.slice(0, 44), colour: cs.color, ratio: Math.round(r * 100) / 100, pass: r >= (parseFloat(cs.fontSize) >= 24 ? 3 : 4.5) });
  });
  return { checked: found.length, failing: found.filter((x) => !x.pass) };
}
```

**Pass:** `failing` is empty. Run it in each state of the card, at a desktop width and at a phone width:

1. The form before sending.
2. After sending, with the visitor's copy emailed.
3. After sending, without it (section I explains how to make the stub refuse the copy).
4. With any note showing under the button, such as the one on a local preview.

**Prove it can fail.** Remove the card's text colour, or any one colour rule inside it, and confirm that the script reports the text.

**Then look at the card.** A measurement says the text is readable. It does not say the message reads well, or that anything is in the wrong place.

On the cleaning site the message after sending was white on white for about an hour. Its text had been read back from the page and reported as correct. Nobody had looked at it.

---

## H. Performance, accessibility and SEO scores

```bash
CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" npx lighthouse@latest <url> \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output-path=<report.json> --chrome-flags="--headless=new --no-sandbox" --quiet
```

**Targets on the phone setting** (the cleaning site's scores are in brackets):

| Category | Target |
|---|---|
| Performance | 95 or higher (98 to 99 across three runs on the preview) |
| Accessibility | 100 (100) |
| Best practices | 100 (100) |
| SEO | 100 (100) |

Read the report's metrics as well as the scores. Figures from the cleaning site: first paint about 1.0 to 1.1s, main content visible about 1.8 to 2.0s, no layout shift, about 280KB in 11 requests. Scores move by a point or two from one run to the next, so run the audit more than once before reporting a number.

**Run it against the live address as well as the preview.** The host may add something the preview did not have. On the cleaning site the live domain scored 97 for performance, because the host adds one request for its own statistics.

If performance is below 95, the usual causes in order: fonts loaded from another server, a hero image larger than needed, unoptimised photos.

**An audit score of 100 means the audit found nothing it looks for.** It does not look at layout, photos, field borders or text on images.

---

## I. The form and the two emails

### Every path, without sending anything

The kit's script runs the real handler and the real email code, with the sending service replaced by a stub. Nothing can be sent, and no key is needed. It needs Node.

```bash
node "<kit folder>/scripts/worker_test.mjs" "<site folder>" "<a folder for sample emails>"
```

**Pass:** it ends with `0 failed`. On a site built from the starter it runs about 60 checks. With a folder for sample emails given, it runs one more and writes the emails there. That folder is optional.

It refuses to run at all while a blank remains in the site or a price is still `0`, and says which are left.

| Area | What it confirms |
|---|---|
| The endpoint | `GET` is refused. The spam trap answers "ok" and sends nothing. A missing key is reported as "not configured" |
| Validation | A short name, a missing email and a malformed email are each refused with a message. A body that is not JSON is refused |
| Two emails | Exactly two calls are made, both to the sending service. The business is first, at its own inbox. The visitor is second, at their own address. A reply to either goes to the other person |
| The figure | For every combination the form can offer, both emails carry exactly the figure the price file gives. The expected figures are worked out from the raw price table, independently of the code being tested |
| Ranges | No email reads "A or B" between two amounts. Every range runs from the lower price to the higher |
| Typed text | Markup typed into any field appears as plain text in both emails. No live tag reaches an email. A line break in the name cannot leak into the subject |
| Failure | If the business's email is refused, the visitor is told and nothing else is sent. If only the visitor's copy is refused, the request still counts and the answer says the copy was not sent |
| The page and the price file agree | The page is filled in from `FILL-IN.json`, and the price file is typed by hand, so they can drift. The business's name, initial, tagline, phone number, email address and site address must be the same in both. Every phone number printed on the page is the right one, and every tap-to-call link dials it. Every email address on the page is the right one |
| The printed prices | The prices printed in the page's HTML match the price file. The lowest one is shown as a "From" price, and the flat-rate range on the page is the one in the file |
| The promise | The page does not promise a copy unless the server sent one |

With a folder given, it also writes five sample emails there: to the customer, to the business, both for a price range, and one for a service priced by quote. Open them in a browser and look (section D).

**Prove it can fail.** `prove_kit.py` does this for you. It breaks one thing at a time in fresh copies, and each must be reported. The faults, each with a check that must fail:

| Break this | This check fails |
|---|---|
| The line that sends the visitor's copy | "exactly two calls" |
| `esc(name)` becomes `name` in the business email | "shown as plain text in the business's email" |
| The step is replaced by a made-up id | "both emails show" the listed price |
| The phone number is wrong in one place on the page, while five others are right | "every phone number printed on the page" |
| A tap-to-call link dials the wrong number | "every phone number printed on the page" |
| The email address is wrong in one place on the page | "every email address on the page" |
| A price printed on the page differs from the price file | "page's picker shows the first step's prices" |
| A price is still `0` | The script refuses to run, and names the price |
| The reply address is dropped from the business email | "replying to the business email reaches the visitor" |
| The range is written with "or", higher price first | "no email shows 'A or B'" |
| The server stops reporting whether the copy was sent | "reports that the visitor's copy was sent" |
| The page always promises a copy | "only promises a copy when the server sent one" |

The script must reach its summary line every time. A crash is not a report.

### Click through the form in a browser

The script above tests the server and the emails. To see the page's own behaviour with a server behind it, run the kit's preview server. It serves the page and the real handler together, with the network stubbed in the same way.

```bash
node "<kit folder>/scripts/preview_server.mjs" "<site folder>"
```

Then:

1. Open `http://preview.localhost:4190/`. The page refuses to send from `localhost` and `127.0.0.1`, so the address has an extra word in front. Browsers resolve it to this computer.
2. Choose a step and a service, and read the estimate.
3. Send once. The message mentions the emailed copy.
4. Switch the stub so that the visitor's copy is refused: open `http://127.0.0.1:4190/__mode?failCopy=1`.
5. Reload the page and send again. The message does not mention a copy.
6. Switch it back: `http://127.0.0.1:4190/__mode?failCopy=0`.

Stop the server when finished (see section K).

### On the live site

Send requests directly. Neither of these sends an email:

```bash
BASE="https://<the site's address>"
curl -s -i "$BASE/api/inquiry"                 # expect 405 and a JSON message
curl -s -i -X POST -H 'content-type: application/json' -d '{"name":"Check"}' "$BASE/api/inquiry"
                                               # expect 400 and a message about the email
```

If the first answer is a web page, the Worker is not handling that address. If a valid request answers "Server not configured", the sending key is missing from the Worker.

### One real send, labelled as a test

This is the only check that proves emails arrive. It sends real email, so do it once, on purpose, and say so.

- Use the client's own address as the visitor's email. Then both emails go to the client, and no stranger is written to.
- Make the name say what it is: "Test from <your name>, please ignore".
- Expect `{"ok":true,"copySent":true}`.
- Confirm with the client that both arrived: the request, and the copy with the estimated price. Ask whether either landed in the junk folder.

The key lives in the host's settings. Never put it in a command to make this work.

---

## J. After publishing

- [ ] The page loads at its public address.
- [ ] The title in the browser tab is the right one.
- [ ] Every stylesheet, script, font and image loads. Fonts are served as `font/woff2`, images as `image/webp`.
- [ ] **The live site is the version you pushed.** A push takes 3 to 8 minutes to appear, and GitHub shows nothing about a direct push. Compare a file at its live address with the repository. If the previous version is still live after 10 minutes, see `02-build-process.md`, step 9.
- [ ] The form endpoint answers (section I).
- [ ] `robots.txt` and `sitemap.xml` load.
- [ ] The client's existing site and its repository are unchanged. Note the original repository's latest commit before starting and compare afterwards.
- [ ] Run the layout sweep and Lighthouse against the public address, not only against localhost.

**How to compare a live file with the repository.** The same command on both sides should print the same code:

```bash
curl -s "https://<the site's address>/script.js" | tr -d '\r' | sha1sum   # what visitors are served
git show <commit>:public/script.js | tr -d '\r' | sha1sum                   # what was pushed
```

Repeat for each file the change touched. On the cleaning site a change was visible 12 to 24 seconds after a hand deploy, so allow a minute before concluding that it has not arrived.

---

## K. Tooling problems and their fixes

Most rows are things that happened on the cleaning-site job. The rest happened while the starter was being tested.

| Symptom | Cause | Fix |
|---|---|---|
| A build fails with "This project has a `functions` directory and static files in its root" | The repository was imported as a Pages project, or a Pages layout was kept | Move the site files into `public/` and the form's code into `src/`, and add `wrangler.jsonc`. Import the repository so that it makes a Worker |
| The build stops and mentions a name in `wrangler.jsonc` | The Worker's name in the dashboard differs from the one in the file | Make them the same. On the cleaning-site job the repository had a longer name than the Worker |
| A push is not live after 10 minutes | A delayed build, or trouble at the host | Look at the Worker's build history in the dashboard, then at the host's status page. On the cleaning-site job pushes went unbuilt for more than half an hour during a Workers API incident. Wrangler's sign-in cannot read the build history, and neither can GitHub. A hand deploy (`02-build-process.md`, step 9) put the changes live in under half a minute |
| A fix works on the local preview and not on the live site | The page measured something before the site's font had loaded. The stand-in font is a different width. A local preview loads fonts instantly, so it never shows this | On the cleaning-site job a price range that fitted locally wrapped on the live site. Test with the font files held back, and measure again after `document.fonts.ready` |
| A price range breaks onto two lines on phones | "$125 to $150" is wider than most phones at the full size, while a single price fits | The starter's script measures the figure and steps its size down until it fits, again when the phone is turned and again when the font has loaded |
| A long name, button label or price pushes the page sideways | Three rules forced text onto one line. They held only because the cleaning site's wording happened to be short | The starter lets the service-area line, button labels and the big price in a card wrap. Test every site with the long-content copy (section C) |
| A photo that says `PLACEHOLDER` is on the site | The starter's placeholder photo was never replaced | Replace every photo in `images/`. `check_site.py` lists any left |
| The page shows `{{business_name}}`, or a price of `$0` | The starter was published before it was filled in | Fill in `FILL-IN.json`, run `fill_in.py`, and type the prices into `pricing.js`. The scripts refuse to pass until then |
| The main photo never appears after the hero effect was removed | The photo is hidden until the script reveals it, and an older script revealed it only when the effect was there | Use the starter's `script.js`, which reveals the photo at once when the effect is gone. Then look at the first screen |
| A check passed, but its input had just changed | The change and the check were started together, and the check read the old file | Change first. Wait. Then check |
| The estimate list refuses a site built before the starter | That site's price file uses other names | The form-and-emails check understands the older names `STANDARD_CLEAN`, `MOVE_CLEAN` and `firstCleanOffer`. The estimate list does not |
| Text inside a card is invisible | A light card on a dark band set no text colour of its own, so everything in it inherited the band's light text. The fields looked right only because each one had its own colour. A message added later had none | Give the card a text colour. Then run the contrast check in section G on every state of the card |
| A check says the text is right, and the page looks wrong | The check read the page's text. It did not look at colours, sizes or position | After any check that reads text, look at a screenshot of the same thing |
| A valid form request answers "Server not configured" | The sending key is not on the Worker | Add `RESEND_API_KEY` in the dashboard, or with `wrangler secret put` |
| `/api/inquiry` answers with a web page | The Worker is not handling that address | Check that the domain is attached to the Worker |
| `wrangler deploy` prints "No targets deployed" | The configuration lists no address. The address is bound in the dashboard on purpose | This line is expected. It does not mean the deploy failed: the new version is live. Do not read it as "nothing went live". Confirm with a changed file at its live address (section J) |
| Wrangler answers "Authentication error [code: 10000]" | The host's Workers API is degraded | Check the status page. On the cleaning-site job it cleared by itself after about 20 minutes. It is not a problem with the key or the login |
| Wrangler reaches a different account than before | `wrangler login` replaces the previous login | Check with `npx wrangler whoami` before anything that changes a site |
| The form opens the email program on a local preview | There is no Worker behind a plain local server | Test the form on the live site, or with the stubbed preview in section I |
| The page does not respond when the browser window is resized | A browser automation tool had the viewport locked to a fixed size for screenshots | Clear the tool's viewport override when finished. Check the site in an ordinary browser or on a phone |
| A phone screenshot is cut off on the right | Chrome on Windows has a minimum window width of about 500px | Use a tool that sets the viewport (Playwright), not a resized or headless window |
| The whole page is visible except the sections that appear on scroll | Scroll-reveal has not fired because nothing scrolled | Scroll through the page before capturing |
| A browser tool stops responding | Either the page is busy or the tool's connection is stuck | Check whether the browser is using processor time. If it is idle, the tool is stuck: use another tool |
| A list is indented by about 40px | The reset clears margins but not the browser's list padding | `ul, ol { padding: 0 }` |
| A few pixels of sideways scroll on phones, and no element is found | A decorative `::before` or `::after` hanging past the edge | The sweep checks pseudo-elements. Cap the overhang with `max()` |
| Header items wrap into two lines on wide screens | The row is over-full, possibly by one pixel, so items shrink to their narrowest | Measure the row. Remove an item or show the phone number later |
| The logo runs into the menu button on narrow phones | Long name in one unbreakable line | Smaller text below 400px, plus `text-overflow: ellipsis` |
| A card's hover lift does not work | The scroll reveal sets `transform`, which overrides it | Reveal with `translate` and `scale` instead |
| A photo box is zero pixels wide on phones | An empty box centred with automatic margins has no width | `width: 100%` |
| A wide table pushes the page sideways | The table cannot shrink, and its card refuses to shrink either | Scroll container around the table, `min-width: 0` on the card |
| An old stylesheet is shown after an edit | The local server sends no cache instructions | Force a full reload |
| A script read the wrong style | The value was read during a transition | Wait, read twice, use real clicks |
| A price reads "$150 or $125" | The range was written in the order the prices were typed | Lowest first with `Math.min`, joined by "to". The estimate list and the email check both flag it |
| A visitor is told a copy was emailed, and none arrived | The sending service refused the visitor's address | The server reports it as `copySent: false`, and the page leaves the sentence out |
| `gh api` says "invalid API endpoint" | Git Bash rewrites a path starting with `/repos/` | Write the full `https://api.github.com/...` address |
| A local test server keeps files locked after being stopped | Stopping the command leaves the server's processes running | Stop the whole process tree (`taskkill //PID <pid> //T //F` on Windows). Never start it inside the folder you upload |
| A script printed an error or nothing | A typo in a script typed inline | Keep checking scripts in files, and run each one once against something it should flag |
| A check script stops before its summary | It was not written to survive the thing it found | A crash is not a pass. Fix the script, then plant the fault again |
| Images do not appear, with a "blocked" message in the console | Hot-linked images were blocked by the browser | Host every image on the site |

---

## L. Sign-off record

Copy this into the handover and fill it in. "Not run" is an acceptable entry. A blank is not.

| Check | Result | Evidence |
|---|---|---|
| Structure and files (section B) | | the script's last line |
| Blanks left, prices still 0, placeholder photos left | | 0, 0 and 0 |
| Layout sweep, 13 widths | | overflow at each width |
| Layout sweep on the long-content copy | | overflow at each width |
| Screenshots reviewed: page | | number of views, desktop and phone |
| Sample emails reviewed | | number of emails |
| Interactions | | items checked, and any not checked |
| Content register | | confirmed / drafted / placeholder counts |
| Contrast script | | number of pairs |
| Text contrast in every state of the form card (section G) | | pieces checked, and any failing |
| Lighthouse | | four scores, preview and live |
| Form and emails, all paths (section I) | | passed and failed counts |
| Each check proven to fail | | what was planted, and what reported it |
| The kit itself | | the last line of `prove_kit.py` |
| One real send | | both emails arrived, or not run |
| Live checks after publishing | | |
