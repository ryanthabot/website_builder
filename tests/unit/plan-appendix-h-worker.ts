/**
 * The Worker of a client site, written as Appendix H of plan.md says, for plan-appendix-h-worker.test.ts to run the
 * plan's own Worker test against. Task 1.11 writes the real one; this one exists so that the test the plan gives is
 * run before that, and so that each of its tests is shown to fail on the faults of issues #72, #83 and #105.
 *
 * Each file is kept as text and not as a file, because together they are a project that exists only in a scratch
 * folder. No template literal and no dollar-brace is written inside them, so nothing here needs an escape.
 *
 * The generator fills the blanks: `{{securityHeaders}}` in `src/index.js`, as the inside of a string that holds JSON;
 * the five colour blanks of `src/index.js` and the six of `src/emails.js`, each with a colour (Appendix H, row 6, and
 * G.6); and `{{successText}}` in `src/emails.js`, as a string of JavaScript.
 */

export const REFERENCE_WORKER: Record<string, string> = {
  'src/index.js': String.raw`// The Worker of a client site, as Appendix H says.
import CONFIG from "../site.config.js";
import { handleInquiry, notFoundPage } from "./inquiry.js";

// The business's details, as site.config.js keeps them (G.3).
const BUSINESS = CONFIG.business;

// The generator fills this with the headers of the rule for every path of public/_headers (G.2).
const SECURITY_HEADERS = JSON.parse("{{securityHeaders}}");

// The colours of the page for an address that is not there (Appendix H, row 6): each colour the kit's page holds, as
// the blank of its role in the colour set. The generator fills them (G.2).
const PAGE_COLOURS = { bg: "{{bg}}", ink: "{{ink}}", body: "{{body}}", action: "{{action}}", onAction: "{{onAction}}" };

// Every answer the Worker builds is made by one of the two functions below. Cloudflare applies _headers to the files
// it serves, never to what a Worker answers, so the headers are added here.
const json = (payload, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { ...SECURITY_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const page = (html, status = 200) =>
  new Response(html, { status, headers: { ...SECURITY_HEADERS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    let answer;
    if (pathname === "/api/inquiry") answer = await handleInquiry(request, env, json, page);
    else if (pathname.startsWith("/api/")) answer = json({ ok: false, error: "Not found." }, 404);
    else answer = page(notFoundPage(PAGE_COLOURS), 404);
    // One line per request (Appendix H, row 8): the method, the path and the status. Nothing a visitor typed.
    console.log(request.method, pathname, answer.status);
    return answer;
  },
};
`,

  'src/inquiry.js': String.raw`// The form endpoint of a client site, as Appendix H says.
import CONFIG from "../site.config.js";
import { businessEmail, customerEmail } from "./emails.js";

// The business's details, as site.config.js keeps them (G.3).
const BUSINESS = CONFIG.business;
const INBOX = BUSINESS.email;
// The cap on the size of a body, the same as for the builder's own server (J.1).
const CAP = 512 * 1024;
const CLEAN = (value, max) => String(value ?? "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// What a link may hold, as a button's target may (B.3). None of the five characters stands before the @ or after it (#137).
const MAIL_RE = /^[^\s"<>\x60\\@]+@[^\s"<>\x60\\@]+\.[^\s"<>\x60\\@]+$/;
const PHONE_RE = /^\+?[0-9 ().-]{5,25}$/;
const escapeXml = (text) => String(text).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

// The checks, each in its own function. A check answers with what it refuses, or with nothing.

const CHECKS = {
  method: (request) => request.method !== "POST" && { status: 405, error: "method" },
  settings: (request, env) => (!env.RESEND_API_KEY || !env.INQUIRY_LIMITER) && { status: 500, error: "not-configured" },
  size: (request) => Number(request.headers.get("content-length")) > CAP && { status: 413, error: "too-large" },
  ownSite: (request) => {
    // A request with no Origin header at all did not come from a browser page, so it is allowed.
    const origin = request.headers.get("origin");
    if (origin === null) return false;
    // An Origin that is not a web address, such as "null" (a page that has no origin of its own) or an empty one, is
    // from another site too.
    return hostOf(origin) !== new URL(request.url).host && { status: 403, error: "cross-origin" };
  },
  rateLimit: async (request, env) => {
    const { success } = await env.INQUIRY_LIMITER.limit({ key: request.headers.get("cf-connecting-ip") });
    return !success && { status: 429, error: "too-many" };
  },
};
// The order of Appendix H. None of the five reads the body.
const ORDER = ["method", "settings", "size", "ownSite", "rateLimit"];

/** The host an Origin header names, or null when the header is not a web address. */
function hostOf(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

// The four choices of the form (Appendix H, row 2). Each is kept only when it has the shape its field in E.6 gives:
// the name of an offer, of at most 60 characters; a date; a time; a whole number from 1 to 99. Any other value is
// empty, and the emails leave its line out.
const KNOWN = {
  service: (text) => text.length > 0 && text.length <= 60,
  date: (text) => /^\d{4}-\d{2}-\d{2}$/.test(text),
  time: (text) => /^\d{2}:\d{2}$/.test(text),
  party: (text) => /^(0?[1-9]|[1-9]\d)$/.test(text),
};
const choice = (value, known) => {
  const text = String(value ?? "").trim();
  return known(text) ? text : "";
};

/** Reads the body and counts its bytes. Stops at the first byte over the cap. */
async function readWithin(request, cap) {
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) {
      await reader.cancel();
      throw { tooLarge: true };
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** The body of each request, once it has been read. */
const bodies = new WeakMap();

/** Reads the body once for each request. With no Content-Length header the bytes are counted as they come. */
async function readTheBody(request) {
  if (bodies.has(request)) return bodies.get(request);
  const body = await theBody(request);
  bodies.set(request, body);
  return body;
}

async function theBody(request) {
  // A request with no body is a body that cannot be read.
  if (request.body === null) return null;
  let text;
  try {
    text = request.headers.get("content-length") === null ? await readWithin(request, CAP) : await request.text();
  } catch (error) {
    if (error && error.tooLarge) return { tooLarge: true };
    throw error;
  }
  if ((request.headers.get("content-type") || "").includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function handleInquiry(request, env, json, page) {
  // A form post is known before its body is read, by its Content-Type header, and every answer to it is the page.
  const formPost = (request.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  const refuse = (status, error, fields) =>
    formPost ? page(contactPage(false), status) : json(fields ? { ok: false, error, fields } : { ok: false, error }, status);

  for (const name of ORDER) {
    const refusal = await CHECKS[name](request, env);
    if (refusal) return refuse(refusal.status, refusal.error);
  }

  // The body, read only now that every check has passed.
  const body = await readTheBody(request);
  if (body && body.tooLarge) return refuse(413, "too-large");
  if (body === null || typeof body !== "object") return refuse(400, "bad-request");

  // The spam field: bots fill hidden fields. Answered politely, and nothing is sent.
  if (CLEAN(body.website, 100)) return formPost ? page(contactPage(true)) : json({ ok: true });

  const name = CLEAN(body.name, 80).replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ");
  const email = CLEAN(body.email, 120);
  if (name.length < 2) return refuse(400, "invalid", ["name"]);
  if (!email || !EMAIL_RE.test(email)) return refuse(400, "invalid", ["email"]);

  const details = {
    name,
    email,
    phone: CLEAN(body.phone, 30),
    service: choice(body.service, KNOWN.service),
    date: choice(body.date, KNOWN.date),
    time: choice(body.time, KNOWN.time),
    party: choice(body.party, KNOWN.party),
    message: CLEAN(body.message, 2000),
    now: new Date(),
  };
  // The business must always hear about a request. The visitor's copy is a courtesy.
  if (!(await sendEmail(env, request, INBOX, businessEmail(details), email, "the email to the business"))) return refuse(502, "send-failed");
  const copySent = await sendEmail(env, request, email, customerEmail(details), INBOX, "the copy to the visitor");
  return formPost ? page(contactPage(true)) : json({ ok: true, copySent });
}

/**
 * Asks the sending service for one email, and says whether it went. A refusal goes on the console with the status of
 * the answer and its error code, and never with what a visitor typed (Appendix H, row 5): the message of the answer
 * may quote it, so it is not read.
 */
async function sendEmail(env, request, to, message, replyTo, which) {
  const { method } = request;
  const { pathname } = new URL(request.url);
  let answer;
  try {
    answer = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: senderName(),
        to: [to],
        reply_to: replyTo,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
  } catch (error) {
    // Only the kind of the error is written. Its message may hold what a visitor typed.
    console.log(method, pathname, "the sending service was not reached for " + which + ":", error?.name ?? "Error");
    return false;
  }
  const { status, ok } = answer;
  const code = ok ? "" : String((await answer.json().catch(() => null))?.name ?? "unknown");
  if (!ok) console.log(method, pathname, "the sending service refused " + which + ":", status, code);
  return ok;
}

function senderAddress() {
  try {
    return "hello@" + new URL(BUSINESS.website).host;
  } catch {
    return INBOX;
  }
}

/**
 * The sender of the two emails (Appendix H, row 4): the business's name in double quotes, then the address in angle
 * brackets. A double quote, a backslash and "<" are taken out of the name, and a line break becomes a space, so that
 * nothing in it can end the quotes, break the header or open the address. A name with nothing left gives the address alone.
 */
function senderName() {
  const name = String(BUSINESS.name ?? "")
    .replace(/["\\<]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  const address = senderAddress();
  return name ? '"' + name + '" <' + address + ">" : address;
}

// The pages the Worker builds. Each value of site.config.js is shown as text. A link is made only from a value a
// link may hold; any other value is text without a link.

const shown = (value) => escapeXml(String(value));

function linkTo(kind, value, allowed) {
  if (!value) return "";
  const text = "<span>" + shown(value) + "</span>";
  return allowed.test(value) ? '<a href="' + kind + escapeXml(value) + '">' + shown(value) + "</a>" : text;
}

/** The page a form post answers with. It is built when it is asked for, from site.config.js. */
function contactPage(received) {
  const title = received ? "Request received" : "Your request was not sent";
  const lead = received
    ? "<p>Thank you. We have your request.</p>"
    : "<p>Something went wrong on our side. Please write to us and we will answer as soon as we can.</p>";
  const contact = [linkTo("mailto:", CLEAN(BUSINESS.email, 120), MAIL_RE), linkTo("tel:", CLEAN(BUSINESS.phone, 30), PHONE_RE)]
    .filter(Boolean)
    .join(" ");
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="robots" content="noindex" />',
    "<title>" + shown(title) + " — " + shown(BUSINESS.name) + "</title>",
    "</head>",
    "<body>",
    "<main>",
    "<h1>" + shown(title) + "</h1>",
    "<p>" + shown(BUSINESS.name) + "</p>",
    lead,
    "<p>" + contact + "</p>",
    '<p><a href="/">Back to the home page</a></p>',
    "</main>",
    "</body>",
    "</html>",
  ].join("\n");
}

/**
 * The page for an address that is not there: the kit's page (Website Redesign Kit/starter/src/index.js), built when
 * it is asked for from site.config.js, so each value is shown as text. Its colours are those of the colour set, each
 * where the kit's page has its own (Appendix H, row 6).
 */
export function notFoundPage(colours) {
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="robots" content="noindex" />',
    "<title>Page not found</title>",
    "<style>",
    "  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; background: " + colours.bg + "; color: " + colours.ink + '; font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: center; }',
    "  main { max-width: 30rem; }",
    '  h1 { margin: 0 0 0.75rem; font-family: Georgia, "Times New Roman", serif; font-weight: 500; font-size: 2.4rem; line-height: 1.1; }',
    "  p { margin: 0 0 1.75rem; color: " + colours.body + "; font-size: 1.0625rem; line-height: 1.6; }",
    "  a { display: inline-block; padding: 0.95rem 1.7rem; border-radius: 999px; background: " + colours.action + "; color: " + colours.onAction + "; font-weight: 600; text-decoration: none; }",
    "</style>",
    "</head>",
    "<body><main>",
    "<h1>That page isn't here.</h1>",
    "<p>The address may be mistyped, or the page has moved.</p>",
    '<p><a href="/">Back to ' + shown(BUSINESS.name) + "</a></p>",
    "</main></body>",
    "</html>",
  ].join("\n");
}
`,

  // The two emails do what the kit does: every typed value is escaped, there is a text version beside the HTML, and the
  // look is a card of the page background on the dark band. As G.6 says (#70), both name the business at the end:
  // escaped in the HTML, and as it was typed in the text version. The colours are the colour set, each colour of the
  // kit's emails as the role it is in the set (G.6). What the visitor chose is shown in both, each on a line of its own
  // and only when given, where the kit showed its estimated price (G.6, Appendix H row 2). The closing line of the
  // visitor's email is the content's successText, which the generator writes in as a string of JavaScript.
  'src/emails.js': String.raw`import CONFIG from "../site.config.js";

const BUSINESS = CONFIG.business;

// The colour set, as the generator writes it (G.6): the kit's colours, each as the role it is in the set.
const DARK = "{{dark}}"; // the kit's TEAL: the band behind the card, and the footer
const ON_DARK = "{{onDark}}"; // the first line of the footer
const ON_DARK_SOFT = "{{onDarkSoft}}"; // the other lines of the footer
const BG = "{{bg}}"; // the kit's CREAM: the card
const INK = "{{ink}}"; // the kit's TEAL, as the text of the card
const TINT = "{{tint}}"; // the kit's MINT: the block of what the visitor chose

const escapeXml = (text) => String(text).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
const line = (label, value) => (value ? "<p><strong>" + label + ":</strong> " + escapeXml(value) + "</p>" : "");
// The generator writes the successText in as a string of JavaScript, in place of quotes of its own. So this line holds none (G.2, G.6).
const SUCCESS_TEXT = {{successText}};
// What the visitor chose (G.6), named with the words the form uses for each (E.6). As a label, a question loses its question mark, as in the kit.
const CHOSEN = [
  ["What do you need", "service"],
  ["Date", "date"],
  ["Time", "time"],
  ["How many people", "party"],
];
/** The block of what the visitor chose, where the kit showed its price panel. Nothing when the visitor chose none of the four. */
const choicesHtml = (details) => {
  const rows = CHOSEN.map(([label, field]) => line(label, details[field])).join("");
  return rows
    ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin:0 0 32px;"><tr><td style="background-color:' + TINT + '; border-radius:18px; padding:26px 20px 24px;">' + rows + "</td></tr></table>"
    : "";
};
/** The same lines in the text of an email, each as "label: value" and only when given. */
const choicesText = (details) => CHOSEN.map(([label, field]) => (details[field] ? label + ": " + details[field] + "\n" : "")).join("");
// The kit's footer (Website Redesign Kit/starter/src/emails.js, lines 189 to 191 and 283 to 285): the business's name, its tagline when it has one, and its phone number, email address and site address on one line.
const signOffHtml = () =>
  '<p style="margin:0 0 2px; font-size:18px; color:' + ON_DARK + ';">' + escapeXml(BUSINESS.name) + "</p>" +
  (BUSINESS.tagline ? '<p style="margin:0 0 14px; font-size:14px; color:' + ON_DARK_SOFT + ';">' + escapeXml(BUSINESS.tagline) + "</p>" : "") +
  '<p style="margin:0; font-size:13px; line-height:1.6; color:' + ON_DARK_SOFT + ';">' + escapeXml(BUSINESS.phone) + " &middot; " + escapeXml(BUSINESS.email) + " &middot; " + escapeXml(BUSINESS.website) + "</p>";
const signOffText = () =>
  "\n\n" + BUSINESS.name + (BUSINESS.tagline ? "\n" + BUSINESS.tagline : "") + "\n" + BUSINESS.phone + " | " + BUSINESS.email + " | " + BUSINESS.website;
/** The kit's look (starter/src/emails.js, its layout): a card of the page background on the dark band, with the footer at its end. */
const layout = (title, content) =>
  [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>" + escapeXml(title) + "</title>",
    "</head>",
    '<body style="margin:0; padding:32px 12px 40px; background-color:' + DARK + ';">',
    // The kit's card: the content on the page background, rounded at the top, and the footer on the dark band, rounded at
    // the bottom. Each carries its own fill, so no fill shows behind the other's corners.
    '  <div style="max-width:600px; margin:0 auto; color:' + INK + '; font-family:Arial, Helvetica, sans-serif;">',
    '    <div style="padding:40px 44px 36px; background-color:' + BG + '; border-radius:24px 24px 0 0;">',
    content,
    "    </div>",
    '    <div style="padding:28px 44px 30px; background-color:' + DARK + '; border-radius:0 0 24px 24px;">',
    signOffHtml(),
    "    </div>",
    "  </div>",
    "</body>",
    "</html>",
  ].join("\n");

export function businessEmail(details) {
  return {
    subject: "New request from " + details.name,
    html: layout(
      "New request",
      "<h1>New request</h1>" + line("Name", details.name) + line("Email", details.email) + line("Phone", details.phone) + choicesHtml(details) + line("Message", details.message),
    ),
    text:
      "Name: " + details.name + "\nEmail: " + details.email + "\nPhone: " + details.phone + "\n" + choicesText(details) + "Message: " + details.message + signOffText(),
  };
}

export function customerEmail(details) {
  return {
    subject: "We received your request",
    html: layout(
      "We received your request",
      "<h1>We received your request</h1>" + choicesHtml(details) + line("Message", details.message) + "<p>" + escapeXml(SUCCESS_TEXT) + "</p>",
    ),
    text: choicesText(details) + "Message: " + details.message + "\n\n" + SUCCESS_TEXT + signOffText(),
  };
}
`,
};
