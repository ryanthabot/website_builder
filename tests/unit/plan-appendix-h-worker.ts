/**
 * The Worker of a client site, written as Appendix H of plan.md says, for plan-appendix-h-worker.test.ts to run the
 * plan's own Worker test against. Task 1.11 writes the real one; this one exists so that the test the plan gives is
 * run before that, and so that each of its tests is shown to fail on the faults of issues #72 and #83.
 *
 * Each file is kept as text and not as a file, because together they are a project that exists only in a scratch
 * folder. No template literal and no dollar-brace is written inside them, so nothing here needs an escape.
 */

export const REFERENCE_WORKER: Record<string, string> = {
  'src/index.js': String.raw`// The Worker of a client site, as Appendix H says.
import CONFIG from "../site.config.js";
import { handleInquiry, notFoundPage } from "./inquiry.js";

// The business's details, as site.config.js keeps them (G.3).
const BUSINESS = CONFIG.business;

// The generator fills this with the headers of the rule for every path of public/_headers (G.2).
const SECURITY_HEADERS = JSON.parse("{{securityHeaders}}");

// Every answer the Worker builds is made by one of the two functions below. Cloudflare applies _headers to the files
// it serves, never to what a Worker answers, so the headers are added here.
const json = (payload, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { ...SECURITY_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const page = (html, status = 200) =>
  new Response(html, { status, headers: { ...SECURITY_HEADERS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/inquiry") return handleInquiry(request, env, json, page);
    if (pathname.startsWith("/api/")) return json({ ok: false, error: "Not found." }, 404);
    return page(notFoundPage(), 404);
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
// What a link may hold, as a button's target may (B.3).
const MAIL_RE = /^[^\s"<>\x60\\]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9 ().-]{5,25}$/;
const escapeXml = (text) => String(text).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

// The checks, each in its own function. A check answers with what it refuses, or with nothing.

const CHECKS = {
  method: (request) => request.method !== "POST" && { status: 405, error: "method" },
  settings: (request, env) => (!env.RESEND_API_KEY || !env.INQUIRY_LIMITER) && { status: 500, error: "not-configured" },
  size: (request) => Number(request.headers.get("content-length")) > CAP && { status: 413, error: "too-large" },
  ownSite: (request) => {
    const origin = request.headers.get("origin");
    // A request with no Origin header did not come from a browser page, so it is allowed.
    if (!origin) return false;
    // An Origin that is not a web address, such as "null" (a page that has no origin of its own), is from another site too.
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

  const details = { name, email, phone: CLEAN(body.phone, 30), message: CLEAN(body.message, 2000), now: new Date() };
  // The business must always hear about a request. The visitor's copy is a courtesy.
  if (!(await sendEmail(env, INBOX, businessEmail(details), email))) return refuse(502, "send-failed");
  const copySent = await sendEmail(env, email, customerEmail(details), INBOX);
  return formPost ? page(contactPage(true)) : json({ ok: true, copySent });
}

async function sendEmail(env, to, message, replyTo) {
  try {
    const answer = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: '"' + BUSINESS.name.replace(/["\\]/g, "") + "\" <" + senderAddress() + ">",
        to: [to],
        reply_to: replyTo,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
    return answer.ok;
  } catch {
    return false;
  }
}

function senderAddress() {
  try {
    return "hello@" + new URL(BUSINESS.website).host;
  } catch {
    return INBOX;
  }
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

export function notFoundPage() {
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="robots" content="noindex" />',
    "<title>Page not found</title>",
    "</head>",
    "<body><main>",
    "<h1>That page isn’t here.</h1>",
    '<p><a href="/">Back to ' + shown(BUSINESS.name) + "</a></p>",
    "</main></body>",
    "</html>",
  ].join("\n");
}
`,

  // The two emails are not at issue in issue #72. These do what the kit does: every typed value is escaped, and there
  // is a text version beside the HTML. As G.6 says (#70), both name the business at the end: escaped in the HTML, and
  // as it was typed in the text version. The closing line of the visitor's email is the content's successText, which
  // the generator writes in as a string of JavaScript.
  'src/emails.js': String.raw`import CONFIG from "../site.config.js";

const BUSINESS = CONFIG.business;

const escapeXml = (text) => String(text).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
const line = (label, value) => (value ? "<p><strong>" + label + ":</strong> " + escapeXml(value) + "</p>" : "");
// The generator writes the successText in as a string of JavaScript, in place of quotes of its own. So this line holds none (G.2, G.6).
const SUCCESS_TEXT = {{successText}};
// The kit's footer (Website Redesign Kit/starter/src/emails.js, lines 189 to 191 and 283 to 285): the business's name, its tagline when it has one, and its phone number, email address and site address on one line.
const signOffHtml = () =>
  "<p>" + escapeXml(BUSINESS.name) + "</p>" +
  (BUSINESS.tagline ? "<p>" + escapeXml(BUSINESS.tagline) + "</p>" : "") +
  "<p>" + escapeXml(BUSINESS.phone) + " &middot; " + escapeXml(BUSINESS.email) + " &middot; " + escapeXml(BUSINESS.website) + "</p>";
const signOffText = () =>
  "\n\n" + BUSINESS.name + (BUSINESS.tagline ? "\n" + BUSINESS.tagline : "") + "\n" + BUSINESS.phone + " | " + BUSINESS.email + " | " + BUSINESS.website;

export function businessEmail(details) {
  return {
    subject: "New request from " + details.name,
    html: "<h1>New request</h1>" + line("Name", details.name) + line("Email", details.email) + line("Phone", details.phone) + line("Message", details.message) + signOffHtml(),
    text: "Name: " + details.name + "\nEmail: " + details.email + "\nPhone: " + details.phone + "\nMessage: " + details.message + signOffText(),
  };
}

export function customerEmail(details) {
  return {
    subject: "We received your request",
    html: "<h1>We received your request</h1>" + line("Message", details.message) + "<p>" + escapeXml(SUCCESS_TEXT) + "</p>" + signOffHtml(),
    text: "Message: " + details.message + "\n\n" + SUCCESS_TEXT + signOffText(),
  };
}
`,
};
