// Exercises the form handler and the two emails without deploying anything and
// without sending anything: the network is replaced by a stub. Also writes
// sample emails to a folder, so their design can be opened in a browser.
//
// usage: node worker_test.mjs <site folder> [folder for sample emails]
//
// It follows the kit's conventions, so a site that departs from them needs this
// script adjusted to match:
//   src/index.js       exports the Worker:  export default { fetch(request, env) }
//   src/emails.js      exports customerEmail(request) and businessEmail(request)
//   public/pricing.js  the price tables (SIZE_PRICES, FLAT_RATE) and estimate(serviceId, stepId, frequencyId)
//   the form posts the chosen ids to /api/inquiry as home_size, service, frequency
//   the page prints the first step's prices in #price-<frequency id>
//   the large figure in an email has class="figure", and the business email's
//   plain text puts it on the line that starts "ESTIMATED PRICE: "
// It refuses to run while a blank from the starter remains, or a price is still 0.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const site = path.resolve(process.argv[2]);
const previewDir = process.argv[3] ? path.resolve(process.argv[3]) : null;

// ---- Blanks from the starter ----
// Nothing else can be judged until every blank is filled in.
const BLANK = /\{\{([a-z0-9_]+)\}\}/g;
const SKIP = new Set(["images", "fonts", ".git", ".wrangler", "node_modules"]);
function blanksIn(folder) {
  const found = new Set();
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) blanksIn(full).forEach((b) => found.add(b));
    } else if (/\.(html|css|js|txt|xml|jsonc|md)$/.test(entry.name)) {
      for (const m of fs.readFileSync(full, "utf8").matchAll(BLANK)) found.add(m[1]);
    }
  }
  return found;
}
const blanks = blanksIn(site);
if (blanks.size) {
  console.log(`The site still has ${blanks.size} blanks to fill in. Fill in FILL-IN.json and run fill_in.py.`);
  console.log("  " + [...blanks].sort().join(", "));
  process.exit(1);
}

const load = (rel) => import(pathToFileURL(path.join(site, rel)).href);
const worker = (await load("src/index.js")).default;
const emails = await load("src/emails.js");
const pricing = await load("public/pricing.js");

const INBOX = pricing.BUSINESS.email;
const SENDER_HOST = new URL(pricing.BUSINESS.website).host;
const ORIGIN = "https://example.workers.dev";
const KEY = { RESEND_API_KEY: "dummy_key_that_cannot_send_anything" };
const money = pricing.money;

// A site built before the starter used other names for the same two tables.
const SIZE_PRICES = pricing.SIZE_PRICES ?? pricing.STANDARD_CLEAN;
const FLAT_RATE = pricing.FLAT_RATE ?? pricing.MOVE_CLEAN;
if (!SIZE_PRICES || !FLAT_RATE || !pricing.HOME_SIZES || !pricing.FREQUENCIES || !pricing.SERVICES) {
  console.log("pricing.js does not hold what this script expects: HOME_SIZES, FREQUENCIES, SERVICES, SIZE_PRICES and FLAT_RATE (see the kit's starter).");
  console.log("Adjust the script or the price file so that they agree.");
  process.exit(1);
}

const SIZES = pricing.HOME_SIZES;
const FREQUENCIES = pricing.FREQUENCIES;
if (!SIZES.length || !FREQUENCIES.length) {
  console.log("pricing.js needs at least one step and one frequency for this script to make sense.");
  process.exit(1);
}
const sizeIds = ["", ...SIZES.map((s) => s.id)];
const frequencyIds = ["", ...FREQUENCIES.map((f) => f.id)];

// ---- Prices still at 0 ----
// That is how the starter marks a price the client has not given.
const zeroPrices = [];
for (const [sizeId, rates] of Object.entries(SIZE_PRICES)) {
  for (const f of FREQUENCIES) if (!(rates[f.id] > 0)) zeroPrices.push(`${sizeId}, ${f.id}`);
}
if (!(FLAT_RATE.low > 0)) zeroPrices.push("FLAT_RATE.low");
if (!(FLAT_RATE.high > 0)) zeroPrices.push("FLAT_RATE.high");
if (zeroPrices.length) {
  console.log(`${zeroPrices.length} price(s) in public/pricing.js are still 0, so they have not been filled in.`);
  console.log("  " + zeroPrices.join("  |  "));
  process.exit(1);
}

let pass = 0;
let fail = 0;
let calls = [];
let resendStatuses = [200, 200]; // what Resend answers to each call, in order

// Stand in for the network: only Resend should ever be called, and never for real.
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  const status = resendStatuses[Math.min(calls.length - 1, resendStatuses.length - 1)];
  return new Response("stub", { status });
};

async function call(method, pathname, body, env = KEY) {
  calls = [];
  const init = { method, headers: { "content-type": "application/json" } };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  const res = await worker.fetch(new Request(ORIGIN + pathname, init), env, {});
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, text, json };
}
// An email that was never sent reads as empty, so a missing email shows up as
// failed checks instead of crashing the script.
const mail = (i) => (calls[i] ? JSON.parse(calls[i].init.body) : { to: [], from: "", reply_to: "", text: "", html: "", subject: "" });
const resetResend = () => { resendStatuses = [200, 200]; };

function check(name, cond, detail) {
  if (cond) pass += 1;
  else { fail += 1; console.log("  FAIL  " + name + (detail !== undefined ? "  -> " + detail : "")); }
}

// The price figure shown large in an email, or null if the email shows none.
function figure(html) {
  const m = (html || "").match(/class="figure"[^>]*>(?:<span[^>]*>)?([^<]*)/);
  return m ? m[1].trim() : null;
}
// The line of the business email's plain text that carries the figure.
const priceLine = () => mail(0).text.split("\n")[2] || "";

const VALID = {
  name: "Jane Doe",
  phone: "905-555-0100",
  email: "jane@example.com",
  home_size: SIZES[0].id,
  service: pricing.SERVICES[0].id,
  frequency: FREQUENCIES[0].id,
  message: "Test message",
};

// ---- The endpoint and the spam trap ----
let r = await call("GET", "/api/inquiry");
check("GET /api/inquiry is 405 with JSON", r.status === 405 && r.json && r.json.ok === false, r.text);
r = await call("POST", "/api/inquiry", { name: "Bot", email: "bot@example.com", website: "http://spam.example" });
check("spam trap returns ok and sends nothing", r.status === 200 && r.json.ok === true && calls.length === 0, r.text);
r = await call("POST", "/api/inquiry", VALID, {});
check("missing key is 500 'Server not configured'", r.status === 500 && r.json.error === "Server not configured." && calls.length === 0, r.text);

// ---- Validation ----
r = await call("POST", "/api/inquiry", { ...VALID, name: "J" });
check("one-letter name is 400", r.status === 400 && /name/i.test(r.json.error), r.text);
r = await call("POST", "/api/inquiry", { ...VALID, email: "" });
check("missing email is 400 and explains why", r.status === 400 && /email/i.test(r.json.error), r.text);
r = await call("POST", "/api/inquiry", { ...VALID, email: "not-an-email" });
check("bad email is 400", r.status === 400 && /email/i.test(r.json.error), r.text);
r = await call("POST", "/api/inquiry", "this is not json");
check("non-JSON body is 400", r.status === 400, r.text);

// ---- A valid request sends two emails ----
r = await call("POST", "/api/inquiry", VALID);
check("valid request is 200 ok", r.status === 200 && r.json.ok === true, r.text);
check("a valid request reports that the visitor's copy was sent", r.json.copySent === true, r.text);
check("exactly two calls, both to Resend", calls.length === 2 && calls.every((c) => c.url === "https://api.resend.com/emails"), calls.map((c) => c.url).join(", "));
const toBusiness = mail(0);
const toCustomer = mail(1);
check("the business is emailed first, at its own inbox", toBusiness.to.length === 1 && toBusiness.to[0] === INBOX, JSON.stringify(toBusiness.to));
check("replying to the business email reaches the visitor", toBusiness.reply_to === VALID.email, toBusiness.reply_to);
check("the visitor is emailed second, at their own address", toCustomer.to[0] === VALID.email, JSON.stringify(toCustomer.to));
check("replying to the visitor's email reaches the business", toCustomer.reply_to === INBOX, toCustomer.reply_to);
check("both are sent from the business's own domain", toBusiness.from.endsWith("@" + SENDER_HOST + ">") && toCustomer.from.endsWith("@" + SENDER_HOST + ">"), toBusiness.from);
check("both are HTML with a plain-text alternative", /<!DOCTYPE html>/.test(toBusiness.html) && /<!DOCTYPE html>/.test(toCustomer.html) && toBusiness.text.length > 100 && toCustomer.text.length > 100);
check("both carry the visitor's message", toBusiness.text.includes(VALID.message) && toCustomer.text.includes(VALID.message));

// ---- The figure in both emails is the business's listed price ----
// Services are found by what their estimate looks like, not by name.
const kindOf = (serviceId, sizeId = "", frequencyId = "") => (pricing.estimate(serviceId, sizeId, frequencyId) || {}).kind;
const bySize = pricing.SERVICES.find((s) => kindOf(s.id, SIZES[0].id, FREQUENCIES[0].id) === "price");
const flatRange = pricing.SERVICES.find((s) => s !== bySize && kindOf(s.id) === "range");
const byQuote = pricing.SERVICES.find((s) => kindOf(s.id) === "quote");

if (!bySize) {
  fail += 1;
  console.log("  FAIL  no service is priced by step and frequency, so the price table was not exercised");
}
// The expected figure is worked out here from the raw price table, independently
// of the code that builds the emails.
if (bySize) {
  for (const size of SIZES) {
    const rates = SIZE_PRICES[size.id];
    for (const freq of FREQUENCIES) {
      const expected = money(rates[freq.id]);
      await call("POST", "/api/inquiry", { ...VALID, service: bySize.id, home_size: size.id, frequency: freq.id });
      check(`${bySize.label}, ${size.label}, ${freq.label.toLowerCase()}: both emails show ${expected}`,
        figure(mail(1).html) === expected && priceLine().includes("ESTIMATED PRICE: " + expected + " "),
        figure(mail(1).html) + " | " + priceLine());
    }
    // With no frequency chosen the price is a range across the frequencies.
    await call("POST", "/api/inquiry", { ...VALID, service: bySize.id, home_size: size.id, frequency: "" });
    const listed = FREQUENCIES.map((f) => rates[f.id]);
    const low = Math.min(...listed);
    const high = Math.max(...listed);
    check(`${bySize.label}, ${size.label}, no frequency: a range, lowest first (${money(low)} to ${money(high)})`,
      figure(mail(1).html) === `${money(low)} to ${money(high)}` && priceLine().includes(`${money(low)} to ${money(high)}`),
      figure(mail(1).html) + " | " + priceLine());
  }
}
const flat = [Math.min(FLAT_RATE.low, FLAT_RATE.high), Math.max(FLAT_RATE.low, FLAT_RATE.high)];
if (flatRange) {
  const range = `${money(flat[0])} to ${money(flat[1])}`;
  await call("POST", "/api/inquiry", { ...VALID, service: flatRange.id, home_size: "", frequency: "" });
  check(`${flatRange.label}: both emails show the range ${range}, lowest first`, figure(mail(1).html) === range && priceLine().includes(range), figure(mail(1).html) + " | " + priceLine());
}
if (byQuote) {
  await call("POST", "/api/inquiry", { ...VALID, service: byQuote.id, home_size: SIZES[0].id, frequency: "" });
  check(`${byQuote.label} is priced by quote, so no figure is invented`, !/\$\d/.test(figure(mail(1).html) || "") && !/\$\d/.test(priceLine()), figure(mail(1).html) + " | " + priceLine());
  await call("POST", "/api/inquiry", { ...VALID, service: byQuote.id, frequency: FREQUENCIES[0].id });
  check("'how often' is dropped for a service it does not apply to", !mail(1).text.includes("How often"), mail(1).text.split("\n").slice(5, 9).join(" / "));
}
if (bySize) {
  await call("POST", "/api/inquiry", { ...VALID, service: bySize.id, home_size: "", frequency: "" });
  const lowest = Math.min(...SIZES.map((s) => Math.min(...Object.values(SIZE_PRICES[s.id]))));
  check(`${bySize.label} with no step starts at the lowest listed price`, figure(mail(1).html) === "From " + money(lowest), figure(mail(1).html));
}
r = await call("POST", "/api/inquiry", { ...VALID, home_size: "made-up", service: "bogus", frequency: "never" });
check("unknown choices are treated as not given, with no figure", r.status === 200 && figure(mail(1).html) === null && !mail(1).text.includes("Home size:"), mail(1).text.split("\n").slice(5, 9).join(" / "));

// ---- Every combination the form can offer ----
// Each must put exactly the figure pricing.js gives into both emails, every
// range must run lowest to highest, and nothing may read "A or B".
const wrong = [];
const outOfOrder = [];
let combinations = 0;
for (const svc of pricing.SERVICES) {
  for (const sizeId of sizeIds) {
    for (const frequencyId of frequencyIds) {
      combinations += 1;
      const wanted = pricing.estimate(svc.id, sizeId, frequencyId);
      await call("POST", "/api/inquiry", { ...VALID, service: svc.id, home_size: sizeId, frequency: frequencyId });
      const shown = figure(mail(1).html);
      const business = priceLine();
      const label = `${svc.id} / ${sizeId || "no step"} / ${frequencyId || "no frequency"}`;
      if (shown !== (wanted ? wanted.headline : null) || (wanted && !business.includes(wanted.headline))) {
        wrong.push(`${label}: visitor's email shows "${shown}", business email says "${business}"`);
      }
      const text = [shown, business].join(" ");
      const pair = text.match(/\$(\d+)\s*(?:to|–|-)\s*\$(\d+)/);
      if (/\$\d+ or \$\d+/.test(text) || (pair && Number(pair[1]) >= Number(pair[2]))) outOfOrder.push(`${label}: "${text}"`);
    }
  }
}
check(`every one of the ${combinations} combinations the form offers gives both emails the figure from pricing.js`, wrong.length === 0, wrong.slice(0, 3).join(" ; "));
check("no email shows 'A or B', and every range runs lowest to highest", outOfOrder.length === 0, outOfOrder.slice(0, 3).join(" ; "));

// ---- What the visitor typed is repeated safely ----
const hostile = { ...VALID, name: "Jane <b>Doe</b> & co\nBcc: someone@else.example", message: "Hi <script>alert(1)</script>\nline two", phone: "<img src=x onerror=alert(1)>" };
await call("POST", "/api/inquiry", hostile);
// Both emails repeat what the visitor typed, so both are checked.
const RAW = ["<b>Doe</b>", "<script>alert(1)</script>", "<img src=x onerror=alert(1)>"];
const SAFE = [
  "Jane &lt;b&gt;Doe&lt;/b&gt; &amp; co Bcc: someone@else.example",
  "Hi &lt;script&gt;alert(1)&lt;/script&gt;<br>line two",
  "&lt;img src=x onerror=alert(1)&gt;",
];
for (const [which, i] of [["the visitor's email", 1], ["the business's email", 0]]) {
  const html = mail(i).html;
  // The safe form must be there, and one safe copy is not enough if the raw
  // form is there too somewhere else.
  check(`what the visitor typed is shown as plain text in ${which}`,
    SAFE.every((s) => html.includes(s)) && RAW.every((s) => !html.includes(s)),
    RAW.filter((s) => html.includes(s)).join(" "));
  // Look inside real tags only: the visitor's text is allowed to say "onerror="
  // as plain text. The kit's emails never use <b> or <script>.
  const live = (html.match(/<[^>]*>/g) || []).filter((t) => /^<\s*(script|b)\s*>/i.test(t) || /\son[a-z]+\s*=/i.test(t));
  check(`no live tag from the form reaches ${which}`, live.length === 0, live.join(" "));
  check(`a line break in the name cannot leak into the subject of ${which}`, !/[\r\n]/.test(mail(i).subject), JSON.stringify(mail(i).subject));
}

// ---- When Resend misbehaves ----
resetResend();
resendStatuses = [401, 200];
r = await call("POST", "/api/inquiry", VALID);
check("if the business email is refused, the visitor is told (502) and the customer is not emailed", r.status === 502 && calls.length === 1, r.status + " " + calls.length);
resetResend();
resendStatuses = [200, 500];
r = await call("POST", "/api/inquiry", VALID);
check("if only the customer confirmation fails, the request still counts as received", r.status === 200 && r.json.ok === true && calls.length === 2, r.status);
check("and it says the copy was not sent, so the page cannot promise one", r.json.copySent === false, r.text);
resetResend();

// ---- Addresses that are not the endpoint ----
r = await call("GET", "/a-page-that-does-not-exist");
check("unknown page is 404 with an HTML page", r.status === 404 && /<html/i.test(r.text), String(r.status) + " " + r.text.slice(0, 60));
r = await call("GET", "/api/something-else");
check("unknown API path is 404 JSON", r.status === 404 && r.json && r.json.ok === false, r.text);

// ---- The secret never leaves the server ----
r = await call("POST", "/api/inquiry", VALID);
check("the key appears in no response and no email", !r.text.includes(KEY.RESEND_API_KEY) && !mail(0).html.includes(KEY.RESEND_API_KEY) && !mail(1).html.includes(KEY.RESEND_API_KEY));

// ---- The page and the price file agree ----
// The page is filled in from FILL-IN.json. The price file is edited by hand. The
// two can drift apart, so the business's facts are compared here.
const html = fs.readFileSync(path.join(site, "public", "index.html"), "utf8");
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#8209;|&nbsp;/g, "-");
const pageText = decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const B = pricing.BUSINESS.offer === undefined ? { ...pricing.BUSINESS, offer: pricing.BUSINESS.firstCleanOffer } : pricing.BUSINESS;
check("the business's name is the same on the page and in the price file", pageText.includes(B.name), B.name);
// Asking only whether the right number appears somewhere is too weak: one place
// can drift while five others are right. So every number on the page is read.
const digits = (s) => s.replace(/\D/g, "");
const telLinks = [...html.matchAll(/href="(tel:[^"]*)"/g)].map((m) => m[1]);
const wrongLinks = telLinks.filter((t) => t !== B.phoneHref);
// North American shapes only. Other formats are checked through the links.
const printed = B.phone && /\(?\d{3}\)?[ .\u2011-]\d{3}[ .\u2011-]\d{4}/.test(B.phone)
  ? [...new Set(pageText.match(/\(?\d{3}\)?[ .\u2011-]\d{3}[ .\u2011-]\d{4}/g) || [])].filter((p) => digits(p) !== digits(B.phone))
  : [];
check("every phone number printed on the page is the one in the price file, and every tap-to-call link dials it",
  telLinks.length > 0 && wrongLinks.length === 0 && printed.length === 0,
  [wrongLinks.join(" "), printed.join(" ")].filter(Boolean).join("  |  ") || `${B.phone} in ${telLinks.length} links`);
const mailLinks = [...html.matchAll(/href="(mailto:[^"]*)"/g)].map((m) => m[1]);
const otherAddresses = [
  ...new Set([...(pageText.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []), ...mailLinks.map((m) => m.replace(/^mailto:/, ""))]),
].filter((a) => a !== B.email);
check("every email address on the page is the one in the price file", otherAddresses.length === 0, otherAddresses.join(" ") || B.email);
check("the site's address in the price file is the one the page names", html.includes(B.websiteLabel), B.websiteLabel);
check("the initial in the round mark is the one in the price file", html.includes(`logo-mark" aria-hidden="true">${B.initial}<`), B.initial);
check("the tagline in the footer is the one in the price file", pageText.includes(B.tagline), B.tagline);

// ---- The figures printed in the page match the price table ----
// The page prints prices of its own, for visitors whose browser does not run
// the script, and those must agree with pricing.js.
const firstRates = SIZE_PRICES[SIZES[0].id];
check("page's picker shows the first step's prices", FREQUENCIES.every((f) => html.includes(`id="price-${f.id}">${firstRates[f.id]}<`)), FREQUENCIES.map((f) => `price-${f.id}=${firstRates[f.id]}`).join(" "));
check("page's price list prints every step's prices, in the table's order", SIZES.every((s) => {
  // "$100 one-time, $75 ..." reads as "$100", then anything but a digit, then "$75".
  const run = FREQUENCIES.map((f) => "\\$" + SIZE_PRICES[s.id][f.id] + "(?!\\d)").join("\\D+");
  return new RegExp(run).test(pageText);
}), SIZES.map((s) => FREQUENCIES.map((f) => "$" + SIZE_PRICES[s.id][f.id]).join(" then ")).join(" | "));
const lowestAll = Math.min(...SIZES.map((s) => Math.min(...Object.values(SIZE_PRICES[s.id]))));
check("the lowest price is printed on the page as a 'From' price", pageText.includes("From " + money(lowestAll)), "From " + money(lowestAll));
if (flatRange) {
  check("the flat rate printed on the page is the one in the price file",
    new RegExp("\\$" + flat[0] + "\\s*[\u2013-]\\s*\\$" + flat[1]).test(pageText), `${money(flat[0])}\u2013${money(flat[1])}`);
}
check("page's offer matches the figure quoted in the confirmation email", pageText.includes(B.offer), B.offer + " | " + (pageText.match(/\d+%\s*off[^.]{0,30}/) || ["not found on the page"])[0]);

// ---- The page only promises a copy when the server sent one ----
const scriptLines = fs.readFileSync(path.join(site, "public", "script.js"), "utf8").split("\n");
const promise = scriptLines.findIndex((l) => l.includes("emailed a copy"));
check("the page only promises a copy when the server sent one",
  promise > 0 && /json\.copySent/.test(scriptLines.join("\n")) && /if \(copySent\)/.test(scriptLines.slice(Math.max(0, promise - 4), promise).join("\n")),
  promise < 0 ? "the page never says it emailed a copy, which is also fine if the message says so another way" : scriptLines[promise].trim());

// ---- Sample emails, to look at ----
if (previewDir) {
  fs.mkdirSync(previewDir, { recursive: true });
  const sample = {
    name: VALID.name, email: VALID.email, phone: VALID.phone,
    homeSizeId: SIZES[Math.min(1, SIZES.length - 1)].id,
    serviceId: bySize ? bySize.id : "",
    frequencyId: FREQUENCIES[0].id,
    message: "Please call before arriving. The side gate is a little stiff.",
    now: new Date(),
  };
  const files = {
    "customer-email.html": emails.customerEmail(sample),
    "business-email.html": emails.businessEmail(sample),
    "customer-email-price-range.html": emails.customerEmail({ ...sample, frequencyId: "" }),
    "business-email-price-range.html": emails.businessEmail({ ...sample, frequencyId: "" }),
  };
  if (byQuote) files["customer-email-quote.html"] = emails.customerEmail({ ...sample, serviceId: byQuote.id, frequencyId: "" });
  for (const [file, message] of Object.entries(files)) {
    fs.writeFileSync(path.join(previewDir, file), message.html);
    fs.writeFileSync(path.join(previewDir, file.replace(".html", ".txt")), message.text);
  }
  const firstFigure = figure(files["customer-email.html"].html);
  check("sample emails really contain the choices and the figure", firstFigure && files["customer-email.html"].html.includes(">" + firstFigure + "<") && files["business-email.html"].html.includes(">" + firstFigure + "<"));
  console.log("  sample emails written to " + previewDir);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
