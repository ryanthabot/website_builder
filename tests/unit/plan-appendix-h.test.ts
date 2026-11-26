import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { SITE_RULES } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Issue #72. Appendix H of plan.md says what the form endpoint of a client site does. The Worker is not in the
 * repository yet (Task 1.11 makes it), so the endpoint is built here as Appendix H says to build it. The kit's
 * `starter/src/index.js` is copied as it is, and `starter/src/inquiry.js` is copied with row 2, row 3 and the last
 * sentence of the appendix put where the appendix puts them: after the body is read. The kit itself is never changed.
 * The other rows change nothing this file asks about, so the kit's lines stand for them, except the page for a form
 * post (row 5), which is not built because the plan gives no code for it: what that page must carry is read from the
 * plan's text. The page's script, and the page the plan tries it on, are copied from F.2 and F.3 and run in Chromium.
 *
 * A run shows what the endpoint and the page do. A reading shows what the plan says and what it leaves unsaid, which
 * no run can show before the code exists. A section is found by its heading and a block by the line that names it,
 * never by line number, so that editing the plan does not break this.
 */

const ROOT = process.cwd();
const KIT = join(ROOT, 'Website Redesign Kit', 'starter');
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

/** The kit's own text of a file, as the plan's Worker starts from it. */
const kit = (path: string): string => readFileSync(join(KIT, path), 'utf8').replaceAll('\r\n', '\n');

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** A run of lines of the plan. `at` is where the first line is, counted from 0. */
type Part = { at: number; lines: string[] };

/** One section of the plan: from a heading to the next heading of the same or a higher level. */
function section(heading: RegExp): Part {
  const at = PLAN.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, i) => i > at && levelOf(line) >= levelOf(PLAN[at]!));
  return { at, lines: PLAN.slice(at, end === -1 ? undefined : end) };
}

/** A fenced block: what language it names, what is inside it, and the nearest line above that says something. */
type Block = { lang: string; body: string[]; line: number; before: string };

/** The fenced blocks of a section, in the order the plan has them. `line` is where the first line inside is, counted from 1. */
function blocks(part: Part): Block[] {
  const out: Block[] = [];
  for (let at = 0; at < part.lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(part.lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < part.lines.length && !part.lines[close]!.startsWith(open[1]!); close++) body.push(part.lines[close]!);
    if (close === part.lines.length) throw new Error(`A code block of plan.md is not closed: ${part.lines[at]}.`);
    let above = at - 1;
    while (above >= 0 && part.lines[above]!.trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, line: part.at + at + 2, before: above === -1 ? '' : part.lines[above]! });
    at = close;
  }
  return out;
}

/** The one block of a section whose line above it matches `named`. */
function block(heading: RegExp, named: RegExp): Block {
  const found = blocks(section(heading)).find((one) => named.test(one.before));
  if (!found) throw new Error(`plan.md has no block under ${heading} whose line above matches ${named}.`);
  return found;
}

/** The rows of a Markdown table of a section, each as its cells. The header and the line of dashes are left out. */
function table(part: Part, header: RegExp): string[][] {
  const at = part.lines.findIndex((line) => header.test(line));
  if (at === -1) throw new Error(`plan.md has no table under ${part.lines[0]} whose header is ${header}.`);
  const rows: string[][] = [];
  for (const line of part.lines.slice(at + 1)) {
    if (!line.startsWith('|')) break;
    rows.push(line.slice(1, -1).split('|').map((cell) => cell.trim()));
  }
  return rows.slice(1);
}

/** Every code block of the plan, of any language: the lines inside it, and the line its first line is on, counted from 1. */
function codeBlocks(): { at: number; lines: string[] }[] {
  const out: { at: number; lines: string[] }[] = [];
  for (let at = 0; at < PLAN.length; at++) {
    const open = /^(`{3,}|~{3,})\S*\s*$/.exec(PLAN[at]!);
    if (!open) continue;
    const end = PLAN.findIndex((line, i) => i > at && line.startsWith(open[1]!));
    if (end === -1) throw new Error(`A code block of plan.md is not closed: ${PLAN[at]}.`);
    out.push({ at: at + 2, lines: PLAN.slice(at + 1, end) });
    at = end;
  }
  return out;
}

/** The tests of a test file the plan gives: each `it(` with its lines, up to the next `it(`. */
function testsOf(file: Block): { name: string; lines: string[] }[] {
  const out: { name: string; lines: string[] }[] = [];
  for (const line of file.body) {
    if (/^\s*it\(/.test(line)) out.push({ name: line.trim(), lines: [] });
    else if (out.length) out.at(-1)!.lines.push(line);
  }
  return out;
}

/** A line of a section or of a block of the plan, as a report names it. */
const inPart = (part: Part, at: number, text: string): string => `plan.md line ${part.at + at + 1}: ${text.trim()}`;
const inBlock = (one: Block, at: number): string => `plan.md line ${one.line + at}: ${one.body[at]!.trim()}`;

// What the plan says today, found by heading.

const APPENDIX_H = section(/^## Appendix H: /);
const CHANGES = table(APPENDIX_H, /^\| # \| Change \| Why \|/);
const ANSWERS = table(APPENDIX_H, /^\| Request \| Answer \|/);
/** The error code an answer gives, or "ok" when the answer is a success. */
const codeOf = (answer: string | undefined): string => /error: "([a-z-]+)"/.exec(answer ?? '')?.[1] ?? 'ok';
const CODES = ANSWERS.map((row) => codeOf(row[1]));

const WORKER_TEST = block(/^### Task 1\.11: /, /^`tests\/generated\/worker\.test\.ts`:/);
const FORM_MARKUP = blocks(section(/^### E\.6 /)).find((one) => one.lang === 'html')!;
const FORM_JS = block(/^### F\.2 /, /^`form\.js`:/);
const FORM_PAGE = block(/^### F\.3 /, /^`form\.html`:/);
const F4 = section(/^### F\.4 /);
const G2 = section(/^### G\.2 /);
const SITE_CONFIG = block(/^### G\.3 /, /`src\/site\/generator\/config\/site\.config\.js`/);
const G4 = section(/^### G\.4 /);
const HEADERS = block(/^### G\.4 /, /`src\/site\/generator\/worker\/_headers`/);
const K1 = section(/^### K\.1 /);
const TASK_1_12 = section(/^### Task 1\.12: /);

/** The names of the headers a rule of `_headers` sets, in order. */
function headersOf(rule: string): string[] {
  const at = HEADERS.body.indexOf(rule);
  if (at === -1) throw new Error(`The _headers of the plan has no rule ${rule}.`);
  const names: string[] = [];
  for (const line of HEADERS.body.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break;
    names.push(line.split(':')[0]!.trim());
  }
  return names;
}
/** The five headers `_headers` sets on every page and file of the site. */
const FIVE = headersOf('/*');

// The endpoint, built as Appendix H says.

/** Row 2 of the table of Appendix H, and its last sentence, as code. They go after "is the body readable". */
const OWN_SITE_AND_LIMIT = `  // Row 2: the request comes from the site's own pages (403), and it is under the rate limit (429).
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: "cross-origin" }, 403);
  }
  // The last sentence of Appendix H: with no INQUIRY_LIMITER binding, the request goes ahead.
  if (env.INQUIRY_LIMITER) {
    const { success } = await env.INQUIRY_LIMITER.limit({ key: request.headers.get("cf-connecting-ip") });
    if (!success) return json({ ok: false, error: "too-many" }, 429);
  }
`;

/** Row 3 of the table of Appendix H, as code. It goes after the rate limit, as the table of answers has it. */
const BOT_CHECK = `  // Row 3: with TURNSTILE_SECRET_KEY set on the Worker, the token in the body is verified.
  if (env.TURNSTILE_SECRET_KEY) {
    const answer = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: String(body.turnstileToken ?? "") }),
    });
    const verdict = await answer.json().catch(() => ({}));
    if (verdict.success !== true) return json({ ok: false, error: "bot" }, 403);
  }
`;

/** The kit's inquiry.js with what Appendix H adds put where the appendix puts it. Everything else is the kit's line. */
function inquiryAsThePlanHasIt(): string {
  const honeypot = '  // Honeypot: bots fill hidden fields. Accept quietly and send nothing.';
  const kitInquiry = kit('src/inquiry.js');
  if (!kitInquiry.includes(honeypot)) throw new Error('The kit\'s inquiry.js has no honeypot line, so Appendix H has nowhere to put its checks.');
  return kitInquiry.replace(honeypot, () => `${OWN_SITE_AND_LIMIT}\n${BOT_CHECK}\n${honeypot}`);
}

/** The two emails are not at issue here (issue #72 leaves them out), so the kit's Worker is given two that only carry what was typed. */
const EMAILS = `export const businessEmail = (details) => ({ subject: 'Request', html: '<p>' + details.name + '</p>', text: details.name });
export const customerEmail = () => ({ subject: 'Your request', html: '<p></p>', text: '' });
`;

type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };

/**
 * Writes the endpoint to a private folder, as the plan's `writeProject` does, and loads it in Node. The plan's own
 * `loadWorker` loads it through `new Function('url', 'return import(url)')`, which this test runner refuses
 * (`A dynamic import callback was not specified`). Issue #24 holds the tests of the Worker that fail as written.
 */
async function loadTheEndpoint(): Promise<{ worker: Worker; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'wc-appendix-h-'));
  mkdirSync(join(dir, 'src'));
  mkdirSync(join(dir, 'public'));
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(join(dir, 'public', 'pricing.js'), kit('public/pricing.js'));
  writeFileSync(join(dir, 'src', 'index.js'), kit('src/index.js'));
  writeFileSync(join(dir, 'src', 'inquiry.js'), inquiryAsThePlanHasIt());
  writeFileSync(join(dir, 'src', 'emails.js'), EMAILS);
  // Node 22 loads a module with no top-level await through require too, and that works inside a test runner.
  const require = createRequire(import.meta.url);
  try {
    return { worker: require(join(dir, 'src', 'index.js')).default as Worker, dir };
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

// The network, replaced by a stub: nothing is sent, and every call is kept.

type Call = { url: string };

let calls: Call[];
let limited: boolean;

/** What Cloudflare's bot check answers to a token that is not there. */
const BOT_REFUSED = { success: false, 'error-codes': ['invalid-input-response'] };

function stubTheNetwork(): void {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL | Request) => {
      const to = String(url);
      calls.push({ url: to });
      return new Response(JSON.stringify(to.startsWith('https://challenges.cloudflare.com/') ? BOT_REFUSED : { id: 'ok' }), { status: 200 });
    }),
  );
}

const SITE = 'http://site.test';
const GOOD = { name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' };
const LIMITER = { limit: async () => ({ success: !limited }) };
/** What the Worker has on Cloudflare: the sending key and the limiter, and anything a test adds. */
const env = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: LIMITER, ...extra });

/** A POST to the endpoint that remembers whether its body was read. */
function post(body: string, headers: Record<string, string> = {}): { request: Request; read: () => boolean } {
  const real = new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
  let read = false;
  const through =
    (work: () => Promise<unknown>) =>
    async () => {
      read = true;
      return work();
    };
  const request = {
    method: real.method,
    url: real.url,
    headers: real.headers,
    json: through(() => real.json()),
    text: through(() => real.text()),
    formData: through(() => real.formData()),
    arrayBuffer: through(() => real.arrayBuffer()),
  } as unknown as Request;
  return { request, read: () => read };
}

/** An answer as a report shows it: the status and the text. */
const answerOf = async (res: Response): Promise<{ status: number; text: string }> => ({ status: res.status, text: await res.text() });

// The page, as the plan gives it, run in Chromium.

/** What the page sent to the endpoint, and what it said when the endpoint failed. */
type FromThePage = { body: Record<string, unknown>; note: string };

/** The plan's form page (F.3) with the plan's form script (F.2) where the page keeps a place for it. */
const THE_PAGE = FORM_PAGE.body.join('\n').replace('/*__SCRIPT__*/', () => FORM_JS.body.join('\n'));

/** Fills the plan's form page and sends it once. The endpoint answers what `answer` says. The note is read only when it is still there. */
async function sendOnce(browser: Browser, answer: { status: number; body: string }, until: (page: Page) => Promise<unknown>, wantNote: boolean): Promise<{ body: string; note: string }> {
  const page = await browser.newPage();
  let body = '';
  await page.route(`${SITE}/**`, async (route) => {
    if (new URL(route.request().url()).pathname === '/api/inquiry') {
      body = route.request().postData() ?? '';
      return route.fulfill({ status: answer.status, contentType: 'application/json', body: answer.body });
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: THE_PAGE });
  });
  await page.goto(`${SITE}/`);
  await page.getByLabel('Name').fill('Jo');
  await page.getByLabel('Email').fill('jo@example.com');
  await page.getByRole('button', { name: 'Send' }).click();
  await until(page);
  // On success the script replaces the form, and the note with it.
  const note = wantNote ? ((await page.locator('[data-form-note]').textContent()) ?? '') : '';
  await page.close();
  return { body, note };
}

async function runThePageInChromium(): Promise<FromThePage> {
  const browser = await chromium.launch();
  try {
    const received = await sendOnce(browser, { status: 200, body: '{"ok":true,"copySent":true}' }, (page) => page.locator('[data-form-success]').waitFor(), false);
    const failed = await sendOnce(
      browser,
      { status: 502, body: '{"ok":false}' },
      (page) => page.waitForFunction(() => (document.querySelector('[data-form-note]')?.textContent ?? '') !== ''),
      true,
    );
    return { body: JSON.parse(received.body) as Record<string, unknown>, note: failed.note };
  } finally {
    await browser.close();
  }
}

let endpoint: { worker: Worker; dir: string };
let fromThePage: FromThePage;

beforeAll(async () => {
  endpoint = await loadTheEndpoint();
  fromThePage = await runThePageInChromium();
});

afterAll(() => {
  // Only a folder this file made is removed. An empty path would be the folder the tests run in.
  if (endpoint) rmSync(endpoint.dir, { recursive: true, force: true });
});

beforeEach(() => {
  limited = false;
  stubTheNetwork();
});

afterEach(() => vi.unstubAllGlobals());

// 1. The body is read before the caller is checked, and with no limit on its size.

describe('1. who is checked before the body is read', () => {
  it('refuses a request from another site before its body is read', async () => {
    const other = post(JSON.stringify(GOOD), { origin: 'http://evil.test' });
    const res = await endpoint.worker.fetch(other.request, env());
    const answer = await answerOf(res);
    expect(answer.status, answer.text).toBe(403);
    expect(other.read(), 'the body of a request from another site was read').toBe(false);
  });

  it('refuses a request over the limit before its body is read', async () => {
    limited = true;
    const many = post(JSON.stringify(GOOD));
    const res = await endpoint.worker.fetch(many.request, env());
    const answer = await answerOf(res);
    expect(answer.status, answer.text).toBe(429);
    expect(many.read(), 'the body of a request over the limit was read').toBe(false);
  });

  it('refuses a body over the cap with 413 too-large, as the plan\'s own server does, and sends nothing', async () => {
    // The plan's own server refuses 600,000 characters with 413 (Task 4.1). Its cap is 512 KB (J.1).
    const big = JSON.stringify({ ...GOOD, message: 'x'.repeat(600_000) });
    const res = await endpoint.worker.fetch(post(big).request, env());
    const answer = await answerOf(res);
    expect(answer.status, `${Buffer.byteLength(big)} bytes were sent and the answer was ${answer.text}. Calls made: ${calls.map((c) => c.url).join(', ') || 'none'}`).toBe(413);
    expect(JSON.parse(answer.text)).toMatchObject({ ok: false, error: 'too-large' });
    expect(calls).toHaveLength(0);
  });

  it('says so in Appendix H: 413 too-large in the table of answers before cross-origin and too-many, the cap named, and no check after the body is read', () => {
    const said: string[] = [];
    const place = CODES.indexOf('too-large');
    if (place === -1) said.push(`Appendix H's table of answers has no 413 too-large. Its codes, in order: ${CODES.join(', ')}.`);
    else if (place > CODES.indexOf('cross-origin') || place > CODES.indexOf('too-many')) said.push(`too-large comes after cross-origin or too-many: ${CODES.join(', ')}.`);
    if (!APPENDIX_H.lines.some((line) => /512 KB/.test(line))) said.push('Appendix H names no cap on the size of the body.');
    APPENDIX_H.lines.forEach((line, at) => {
      if (/after "is the key set" and "is the body readable"/i.test(line)) said.push(inPart(APPENDIX_H, at, line));
    });
    expect(said).toEqual([]);
  });
});

// 2. Two settings fail open.

describe('2. a missing setting', () => {
  it('answers not-configured when the INQUIRY_LIMITER binding is missing, as it does for a missing sending key, and sends nothing', async () => {
    const res = await endpoint.worker.fetch(post(JSON.stringify(GOOD)).request, { RESEND_API_KEY: 'test-key' });
    const answer = await answerOf(res);
    expect(answer.status, `With no limiter the answer was ${answer.text}. Calls made: ${calls.map((c) => c.url).join(', ') || 'none'}`).toBe(500);
    expect(JSON.parse(answer.text)).toMatchObject({ ok: false, error: 'not-configured' });
    expect(calls).toHaveLength(0);
  });

  it('says so in Appendix H, and no longer that the request goes ahead', () => {
    const said: string[] = [];
    APPENDIX_H.lines.forEach((line, at) => {
      if (/INQUIRY_LIMITER` is absent/.test(line)) said.push(inPart(APPENDIX_H, at, line));
    });
    expect(said, 'Appendix H still says the request goes ahead').toEqual([]);
    expect(APPENDIX_H.lines.some((line) => /INQUIRY_LIMITER/.test(line) && /not-configured/.test(line)), 'Appendix H does not say a missing INQUIRY_LIMITER answers not-configured').toBe(true);
  });
});

// 3. The bot check has no working state.

describe('3. the bot check', () => {
  it('is sent no token by the page, which is what the plan\'s own test relies on', () => {
    // The premise of the next test: the page as the plan writes it sends the form's fields and nothing else.
    expect(Object.keys(fromThePage.body).sort()).toEqual(['email', 'name', 'website']);
  });

  it('answers 200 to what the page sends when a Turnstile secret is left on the Worker, and calls no server but the sending service', async () => {
    // site.config.js tells the owner to add the secret to the Worker. Every visitor sends what the page sends.
    const res = await endpoint.worker.fetch(post(JSON.stringify(fromThePage.body)).request, env({ TURNSTILE_SECRET_KEY: 'turn-secret' }));
    const answer = await answerOf(res);
    expect(answer.status, `A good submission was answered ${answer.text}. Calls made: ${calls.map((c) => c.url).join(', ') || 'none'}`).toBe(200);
    expect(calls.map((c) => c.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
  });

  it('is left out of a client site by the plan', () => {
    const left: string[] = [];
    CHANGES.forEach((row) => {
      if (/turnstile/i.test(row[1] ?? '')) left.push(`Appendix H, row ${row[0]}: ${row[1]}`);
    });
    ANSWERS.forEach((row) => {
      if (codeOf(row[1]) === 'bot') left.push(`Appendix H's table of answers: ${row.join(' | ')}`);
    });
    SITE_CONFIG.body.forEach((line, at) => {
      if (/turnstile|page's script/i.test(line)) left.push(`site.config.js, ${inBlock(SITE_CONFIG, at)}`);
    });
    HEADERS.body.forEach((line, at) => {
      if (/challenges\.cloudflare\.com/.test(line)) left.push(`_headers, ${inBlock(HEADERS, at)}`);
    });
    G4.lines.forEach((line, at) => {
      if (/bot check/i.test(line)) left.push(inPart(G4, at, line));
    });
    K1.lines.forEach((line, at) => {
      if (/^\| `TOOL_NOT_HELD`/.test(line) && /bot check/i.test(line)) left.push(inPart(K1, at, line));
    });
    WORKER_TEST.body.forEach((line, at) => {
      if (/TURNSTILE_SECRET_KEY|challenges\.cloudflare\.com/.test(line)) left.push(`tests/generated/worker.test.ts, ${inBlock(WORKER_TEST, at)}`);
    });
    expect(left).toEqual([]);
  });
});

// 4. A block nothing reads.

/**
 * Whether a line is about the settings block of the page. The generator's own import of the `site.config.js` template
 * is not: that is the file of G.3, which the Worker reads.
 */
const ofTheBlock = (line: string): boolean => /site-config|siteConfig/.test(line) && !/site\.config\.js/.test(line);

describe('4. the settings block of the home page', () => {
  it('is read by no script of the plan', () => {
    // The premise of the next test. The lines that write the block, or break it, are left out of the search.
    const writes = [
      (line: string) => line.includes('<script type="application/json" id="site-config">'),
      (line: string) => line.includes('siteConfig?: object;'),
      (line: string) => line.includes('siteConfig: { phone:'),
      (line: string) => line.includes('id="site-config">)'),
    ];
    const readers = codeBlocks().flatMap((one) =>
      one.lines.filter((line) => ofTheBlock(line) && !writes.some((written) => written(line))).map((line) => `plan.md line ${one.at + one.lines.indexOf(line)}: ${line.trim()}`),
    );
    expect(readers).toEqual([]);
  });

  it('is left out of the home page, and out of the fault the plan plants', () => {
    const written: string[] = [];
    [F4, G2, TASK_1_12].forEach((part) => {
      part.lines.forEach((line, at) => {
        if (ofTheBlock(line)) written.push(inPart(part, at, line));
      });
    });
    expect(written).toEqual([]);
  });
});

// 5. No security header on what the Worker builds.
//
// Cloudflare, "Headers", Workers static assets: "Custom headers defined in the `_headers` file are not applied to
// responses generated by your Worker code, even if the request URL matches a rule defined in `_headers`."

describe('5. the headers of what the Worker builds', () => {
  it('are the five of _headers on every answer, and an HTML answer also has Cache-Control: no-store', async () => {
    const get = (path: string) => new Request(`${SITE}${path}`);
    const answers: [string, Promise<Response>][] = [
      ['POST /api/inquiry (200)', endpoint.worker.fetch(post(JSON.stringify(GOOD)).request, env())],
      ['GET /api/inquiry (405, JSON)', endpoint.worker.fetch(get('/api/inquiry'), env())],
      ['GET /api/nope (404, JSON)', endpoint.worker.fetch(get('/api/nope'), env())],
      ['GET /nope (404, HTML)', endpoint.worker.fetch(get('/nope'), env())],
    ];
    const missing: string[] = [];
    for (const [name, pending] of answers) {
      const res = await pending;
      const html = res.headers.get('content-type')?.includes('text/html') ?? false;
      // Each header the answer must carry, and the value it must have where the plan names one.
      const wanted: [string, RegExp | null][] = [
        ...FIVE.map((header): [string, RegExp | null] => [header, null]),
        ...(html ? [['Cache-Control', /no-store/] as [string, RegExp | null]] : []),
      ];
      const gone = wanted.filter(([header, value]) => {
        const sent = res.headers.get(header);
        return sent === null || (value !== null && !value.test(sent));
      });
      if (gone.length) missing.push(`${name}: ${gone.map(([header]) => header).join(', ')}. It sent: ${[...res.headers.keys()].sort().join(', ')}.`);
    }
    expect(missing).toEqual([]);
  });

  it('are asked for in Appendix H, from the same text as _headers', () => {
    const said = APPENDIX_H.lines.filter((line) => /no-store/.test(line) && /_headers/.test(line)).length;
    expect(said, 'Appendix H says nothing about the headers of the answers the Worker builds').toBeGreaterThan(0);
  });
});

// 6. Typed text in a page.

describe('6. what the client typed, on the page for a form post', () => {
  it('passes the plan\'s own validation: a business name, a phone number and an email address with markup in them are plain text to it', () => {
    // The premise of the next test. The three are plain text to the rules (B.2), so nothing stops markup.
    const design: Design = { v: 1, sections: [], theme: 'sunlit', colours: { preset: 'teal-sun' } };
    const content = {
      site: { businessName: 'Jo <script>alert(1)</script>', phone: '<img src=x onerror=alert(1)>', email: 'jo@example.com', address: { city: 'Toronto' } },
      sections: {},
    } as Content;
    expect(SITE_RULES.filter((rule) => ['businessName', 'phone', 'email'].includes(rule.path)).map((rule) => rule.type)).toEqual(['text', 'text', 'text']);
    expect(validateContent(content, design)).toEqual([]);
  });

  it('is said to be shown as text, and a test of the plan proves it', () => {
    const said: string[] = [];
    if (!APPENDIX_H.lines.some((line) => /form post/.test(line) && /as text|escap/.test(line))) {
      said.push('Appendix H says nowhere that the page for a form post shows typed text as text.');
    }
    const tried = testsOf(WORKER_TEST).filter((one) => one.lines.some((line) => line.includes('x-www-form-urlencoded')));
    if (!tried.some((one) => one.lines.some((line) => /&lt;|as text/.test(line)))) {
      said.push(`No test of tests/generated/worker.test.ts sends typed markup in a form post and looks for it as text. The form posts there: ${tried.map((one) => one.name).join(' ') || 'none'}.`);
    }
    expect(said).toEqual([]);
  });
});

// 7. A note that says more than the site knows.

describe('7. the note when sending fails', () => {
  it('offers no call on a site where the business gave no phone number', () => {
    // The premise: the form of E.6 carries an email address and a success line, and no phone number.
    expect(FORM_MARKUP.body.join('\n')).not.toMatch(/data-phone|tel:/);
    expect(fromThePage.note).not.toMatch(/call us/i);
  });
});
