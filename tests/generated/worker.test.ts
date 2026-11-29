import { afterEach, afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput } from '../fixtures/input';
import { loadWorker, removeLoadedWorkers, textOf, type Worker } from '../helpers/project';

type Send = { url: string; body: { to: string[]; reply_to: string; from: string; subject: string; html: string; text: string }; status: number };
const SITE = 'http://site.test';
const ORIGIN = { 'content-type': 'application/json', origin: 'http://site.test' };
/** The cap on the size of a body, the same as for the builder's own server (J.1). */
const CAP = 512 * 1024;
const good = () => ({ name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' });
let worker: Worker;
let files: ProjectFile[];
let sends: Send[];
let failFirst: boolean;
let failSecond: boolean;
/** A visitor the limiter refuses from now on. */
let limited: boolean;
/** How many requests the limiter has let through, and how many it lets one visitor make in a minute. */
let seen: number;
let allowance: number;
let inbox: string;

/** The limiter as `wrangler.jsonc` sets it: five requests a minute from one visitor. */
const env = () => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: { limit: async () => ({ success: !limited && seen++ < allowance }) } });
const request = (body: unknown, headers: Record<string, string> = {}, raw = false) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { ...ORIGIN, 'cf-connecting-ip': '203.0.113.9', ...headers },
    body: raw ? String(body) : JSON.stringify(body),
  });
const post = (body: unknown, headers: Record<string, string> = {}, e: Record<string, unknown> = env()) => worker.fetch(request(body, headers), e);
/** The submission sent the way a form sends it when no script runs. */
const formPost = (fields: Record<string, string> = good(), headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { ...ORIGIN, 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  });
/** A JSON body of exactly `size` bytes: the good submission with its message padded out. */
const padded = (size: number): string => {
  const bare = JSON.stringify({ ...good(), message: '' });
  return JSON.stringify({ ...good(), message: 'x'.repeat(size - bare.length) });
};
/** A POST whose body arrives as a stream, so that the request has no `Content-Length` header. */
const streamed = (size: number): Request => {
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: ORIGIN,
    duplex: 'half',
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (let sent = 0; sent < size; sent += 64 * 1024) controller.enqueue(new Uint8Array(Math.min(64 * 1024, size - sent)));
        controller.close();
      },
    }),
  };
  return new Request(`${SITE}/api/inquiry`, init);
};
/** A POST whose body is `text` in UTF-8, arriving as a stream with `headers`, so that the request has no `Content-Length` header either. */
const streamedText = (text: string, headers: Record<string, string> = {}): Request => {
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: { ...ORIGIN, ...headers },
    duplex: 'half',
    body: new ReadableStream<Uint8Array>({ start: (controller) => { controller.enqueue(new TextEncoder().encode(text)); controller.close(); } }),
  };
  return new Request(`${SITE}/api/inquiry`, init);
};
/** What a visitor reads in a page: the tags removed and the characters put back. */
const readAloud = (page: string): string =>
  page.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|apos|#39|amp);/g, (entity) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&amp;': '&' })[entity]!);
/** The headers `_headers` sets on every path, as `[name, value]`. */
function headersOfEveryPath(): [string, string][] {
  const out: [string, string][] = [];
  let under = false;
  for (const line of textOf(files.find((f) => f.path === 'public/_headers')!.data).split('\n')) {
    if (line === '/*') under = true;
    else if (under) {
      if (!/^\s+\S/.test(line)) break;
      const [name, ...value] = line.trim().split(':');
      out.push([name!.trim(), value.join(':').trim()]);
    }
  }
  return out;
}
/** Replaces `console.log` for one test, and gives what it was told: one line per call. */
function spyLog(): { lines: () => string[]; restore: () => void } {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  return { lines: () => log.mock.calls.map((call) => call.join(' ')), restore: () => log.mockRestore() };
}

// Issue #312, item 9. Each Worker is loaded from a folder of its own under the machine's temp folder. Vitest ends the
// process a file ran in with a signal, which runs no handler of `exit`, so the folders go when the file's tests have run,
// and none is left.
afterAll(() => {
  expect(removeLoadedWorkers()).toEqual([]);
});

beforeEach(async () => {
  files = await generateProject(projectInput());
  inbox = /email: "([^"]+)"/.exec(textOf(files.find((f) => f.path === 'site.config.js')!.data))![1]!;
  worker = await loadWorker(files);
  sends = [];
  failFirst = false;
  failSecond = false;
  limited = false;
  seen = 0;
  allowance = 5;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sends.push({ url: String(url), body: JSON.parse(String(init?.body)), status: 200 });
    const fail = sends.length === 1 ? failFirst : failSecond;
    return new Response(fail ? '{"name":"validation_error"}' : '{"id":"ok"}', { status: fail ? 422 : 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('the client-site form endpoint', () => {
  it('refuses anything but POST', async () => {
    const res = await worker.fetch(new Request('http://site.test/api/inquiry'), env());
    expect(res.status).toBe(405);
    expect(await res.json()).toMatchObject({ ok: false });
  });

  it('answers ok to a filled spam field and sends nothing', async () => {
    expect(await (await post({ ...good(), website: 'http://spam' })).json()).toEqual({ ok: true });
    expect(sends).toHaveLength(0);
  });

  it('says the server is not configured when the sending key is missing, and when the limiter binding is missing', async () => {
    for (const missing of ['RESEND_API_KEY', 'INQUIRY_LIMITER']) {
      const res = await post(good(), {}, { ...env(), [missing]: undefined });
      expect(res.status, missing).toBe(500);
      expect(await res.json(), missing).toMatchObject({ ok: false, error: 'not-configured' });
    }
    expect(sends).toHaveLength(0);
  });

  it('refuses a body that is not JSON, a short name, and a missing or malformed email', async () => {
    expect((await worker.fetch(request('not json', {}, true), env())).status).toBe(400);
    for (const body of [{ ...good(), name: 'J' }, { ...good(), email: '' }, { ...good(), email: 'jo@nowhere' }]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(sends).toHaveLength(0);
  });

  it('answers a POST with no body as a body that cannot be read', async () => {
    const res = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: ORIGIN }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'bad-request' });
    expect(sends).toHaveLength(0);
  });

  it('refuses a request from another site, and one over the limit, before it reads the body', async () => {
    // A body that is not JSON would answer 400 if it were read first.
    const other = await worker.fetch(request('not json', { origin: 'http://evil.test' }, true), env());
    expect(other.status).toBe(403);
    expect(await other.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    limited = true;
    const many = await worker.fetch(request('not json', {}, true), env());
    expect(many.status).toBe(429);
    expect(await many.json()).toMatchObject({ ok: false, error: 'too-many' });
    expect(sends).toHaveLength(0);
  });

  it('refuses a request whose Origin header is not a web address, and lets one through that has none', async () => {
    // `null` is what a browser sends for a page that has no origin of its own, such as a sandboxed frame or a file opened from disk.
    // A body that is not JSON would answer 400 if it were read first.
    const other = await worker.fetch(request('not json', { origin: 'null' }, true), env());
    expect(other.status).toBe(403);
    expect(await other.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    const none = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(good()) }), env());
    expect(none.status).toBe(200);
    expect(sends).toHaveLength(2);
  });

  it('lets five requests a minute through from one visitor, and refuses the sixth', async () => {
    for (let i = 1; i <= 5; i++) expect((await post(good())).status, `request ${i}`).toBe(200);
    const sixth = await post(good());
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toMatchObject({ ok: false, error: 'too-many' });
    expect(sends).toHaveLength(10);
  });

  it('refuses a body over the cap by its Content-Length header, and by counting its bytes when there is no header', async () => {
    // One byte under the cap is read: the header says so, and the stream is counted to its last byte.
    expect((await worker.fetch(request(padded(CAP), { 'content-length': String(CAP) }, true), env())).status).toBe(200);
    expect((await worker.fetch(streamed(CAP), env())).status).toBe(400);
    const byHeader = await post(good(), { 'content-length': String(CAP + 1) });
    expect(byHeader.status).toBe(413);
    expect(await byHeader.json()).toMatchObject({ ok: false, error: 'too-large' });
    const counted = await worker.fetch(streamed(CAP + 1), env());
    expect(counted.status).toBe(413);
    expect(await counted.json()).toMatchObject({ ok: false, error: 'too-large' });
    // The cap counts bytes, not characters: 300,000 é are 300,000 characters and 600,000 bytes.
    const multibyte = await worker.fetch(streamedText('é'.repeat(300_000)), env());
    expect(multibyte.status).toBe(413);
    expect(await multibyte.json()).toMatchObject({ ok: false, error: 'too-large' });
    expect(sends).toHaveLength(2);
  });

  it('sends to the business first and the visitor second, with replies going both ways', async () => {
    const res = await post({ ...good(), service: 'one', date: '2026-12-01' });
    expect(await res.json()).toEqual({ ok: true, copySent: true });
    expect(sends.map((s) => s.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
    expect(sends[0]!.body).toMatchObject({ to: [inbox], reply_to: 'jo@example.com' });
    expect(sends[1]!.body).toMatchObject({ to: ['jo@example.com'], reply_to: inbox });
    expect(sends[0]!.body.from).toMatch(/@northside\.example>$/);
  });

  it('tells the visitor when the business’s email is refused, and sends nothing else', async () => {
    failFirst = true;
    expect((await post(good())).status).toBe(502);
    expect(sends).toHaveLength(1);
  });

  it('still succeeds when only the visitor’s copy is refused, and says so', async () => {
    failSecond = true;
    expect(await (await post(good())).json()).toEqual({ ok: true, copySent: false });
  });

  it('shows typed markup as text in both emails, and keeps line breaks out of the subject', async () => {
    await post({ ...good(), name: 'Jo\n<script>alert(1)</script>', message: '<b>bold</b>' });
    const html = JSON.stringify(sends.map((s) => s.body.html));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>bold</b>');
    // The HTML is escaped. The text version holds what the visitor typed as it was typed, in both emails.
    expect(sends.every((send) => send.body.text.includes('<b>bold</b>'))).toBe(true);
    expect(sends[0]!.body.subject).not.toContain('\n');
  });

  it('never puts the sending key into a response', async () => {
    const res = await post(good(), {}, { ...env(), RESEND_API_KEY: 'sk_secret_123' });
    expect(await res.text()).not.toContain('sk_secret_123');
  });

  it('answers a plain form post with a page, for a visitor without JavaScript', async () => {
    const res = await worker.fetch(formPost(), env());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('Request received');
  });

  it('answers a form post with the page on every refusal, before and after its body is read', async () => {
    // Each of the five checks, then a body counted over the cap as it is read. Each keeps its status and answers the page.
    const refused: [string, number, () => Promise<Response>][] = [
      ['the method', 405, () => worker.fetch(new Request(formPost(), { method: 'PUT' }), env())],
      ['the sending key', 500, () => worker.fetch(formPost(), { ...env(), RESEND_API_KEY: undefined })],
      ['the limiter binding', 500, () => worker.fetch(formPost(), { ...env(), INQUIRY_LIMITER: undefined })],
      ['the size by its header', 413, () => worker.fetch(formPost(good(), { 'content-length': String(CAP + 1) }), env())],
      ['the site it comes from', 403, () => worker.fetch(formPost(good(), { origin: 'http://evil.test' }), env())],
      ['the limit', 429, () => { limited = true; return worker.fetch(formPost(), env()); }],
      ['the size by its count', 413, () => worker.fetch(streamedText('x'.repeat(CAP + 1), { 'content-type': 'application/x-www-form-urlencoded' }), env())],
    ];
    for (const [name, status, send] of refused) {
      const res = await send();
      limited = false;
      expect(res.status, name).toBe(status);
      expect(res.headers.get('content-type'), name).toContain('text/html');
      expect(res.headers.get('cache-control'), name).toContain('no-store');
      for (const [header, value] of headersOfEveryPath()) expect(res.headers.get(header), `${name}: ${header}`).toBe(value);
      const page = await res.text();
      expect(page, name).toContain('Your request was not sent');
      expect(page, name).toContain('mailto:');
    }
    expect(sends).toHaveLength(0);
  });

  it('shows typed markup as text on the page for a form post, and makes a link only from what a link may hold', async () => {
    // A business that typed markup into its name and into its phone number.
    const input = projectInput();
    const site = { ...input.content.site, businessName: 'Jo <b>"B"\'s</b> Homes', phone: '416<b>"555"</b>' };
    worker = await loadWorker(await generateProject({ ...input, content: { ...input.content, site } }));
    failFirst = true;
    const page = await (await worker.fetch(formPost(), env())).text();
    expect(page).not.toContain('<b>');
    expect(readAloud(page)).toContain('Jo <b>"B"\'s</b> Homes');
    expect(readAloud(page)).toContain('416<b>"555"</b>');
    const links = [...page.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    // The phone number is not one a link may dial, so it is text and not a link. The email address is.
    expect(links.filter((href) => href.startsWith('tel:'))).toEqual([]);
    expect(links).toContain('mailto:' + inbox);
    expect(links.join(' ')).not.toMatch(/[<>`\\]/);
  });

  // #137. Appendix H: a link is made from an email address that has none of a quote, <, >, a backtick or a backslash,
  // before the @ or after it. MAIL_RE let each of them stand after the @.
  it('makes no link from an email address with a quote after the @, and shows it as text', async () => {
    const input = projectInput();
    const site = { ...input.content.site, email: 'jo@example.com"' };
    worker = await loadWorker(await generateProject({ ...input, content: { ...input.content, site } }));
    failFirst = true;
    const page = await (await worker.fetch(formPost(), env())).text();
    const links = [...page.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    expect(links.filter((href) => href.startsWith('mailto:'))).toEqual([]);
    expect(readAloud(page)).toContain('jo@example.com"');
  });

  it('carries the headers of _headers on every answer it builds, and no-store on a page', async () => {
    allowance = 100;
    const get = (path: string) => worker.fetch(new Request(SITE + path), env());
    const answers: [string, () => Promise<Response>][] = [
      ['200', () => post(good())],
      ['405', () => get('/api/inquiry')],
      ['500 not-configured', () => post(good(), {}, { ...env(), RESEND_API_KEY: undefined })],
      ['413 too-large', () => post(good(), { 'content-length': String(CAP + 1) })],
      ['403 cross-origin', () => post(good(), { origin: 'http://evil.test' })],
      ['429 too-many', () => { limited = true; return post(good()); }],
      ['400 bad-request', () => worker.fetch(request('not json', {}, true), env())],
      ['400 invalid', () => post({ ...good(), name: 'J' })],
      ['502 send-failed', () => { failFirst = true; return post(good()); }],
      ['200, spam field', () => post({ ...good(), website: 'http://spam' })],
      ['404', () => get('/api/nope')],
      ['the 404 page', () => get('/nope')],
      ['the page for a form post that was received', () => worker.fetch(formPost(), env())],
      ['the page for a form post that was not sent', () => { failFirst = true; return worker.fetch(formPost(), env()); }],
    ];
    for (const [name, send] of answers) {
      const res = await send();
      for (const [header, value] of headersOfEveryPath()) expect(res.headers.get(header), `${name}: ${header}`).toBe(value);
      if ((res.headers.get('content-type') ?? '').includes('text/html')) expect(res.headers.get('cache-control'), name).toContain('no-store');
      await res.text();
      limited = false;
      failFirst = false;
    }
  });

  it('is not changed by a bot-check secret left on the Worker', async () => {
    const res = await post(good(), {}, { ...env(), TURNSTILE_SECRET_KEY: 'turn-secret' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, copySent: true });
    expect(sends.map((s) => s.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
  });

  it('answers 404 to an unknown API path, and a page to an unknown page', async () => {
    expect((await worker.fetch(new Request('http://site.test/api/nope'), env())).status).toBe(404);
    const page = await worker.fetch(new Request('http://site.test/nope'), env());
    expect(page.status).toBe(404);
    // The kit's own text of that page, apostrophe included (Appendix H, row 9).
    expect(await page.text()).toContain("isn't here");
  });

  it('loads with wording that holds a quote, a backslash, a line break, a backtick and "${", and still sends both emails', async () => {
    // The special wording (B.5), in which every text holds the characters that end a string or a template literal.
    worker = await loadWorker(await generateProject(projectInput('special')));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
  });

  it('shows the content’s own wording as text in both emails, for the special wording', async () => {
    const typed = projectInput('special');
    // Under the special wording the business's email address and the closing line are cut from one text, and the kit's
    // visitor email prints that address in its footer. So the closing line is given words that no other value holds.
    const closing = 'Closing "<b>\n`\\${</script> line, held by no other value';
    (typed.content.sections['contact'] as { successText?: string }).successText = closing;
    const { site } = typed.content;
    // The check looked: the business name holds "<b>". The closing line holds a double quote, a backslash, a line
    // break, a backtick, "${", "<b>" and "</script>", and is within the 200 characters its rule allows.
    expect(site.businessName).toContain('<b>');
    for (const character of ['"', '\\', '\n', '`', '${', '<b>', '</script>']) expect(closing, character).toContain(character);
    expect(closing.length).toBeLessThanOrEqual(200);
    worker = await loadWorker(await generateProject(typed));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
    // Both emails name the business in their footer. In both, the HTML is escaped: no tag of the wording is markup there.
    for (const send of sends) {
      expect(send.body.html).not.toMatch(/<\/?(?:b|script)\b/);
      expect(send.body.html).toContain('&lt;b&gt;');
    }
    // The visitor's email carries the business's name as it was typed in its text version.
    expect(sends[1]!.body.text).toContain(site.businessName);
    // Its closing line is the content's own wording. In the text version it is as it was typed, line break and all.
    expect(sends[1]!.body.text).toContain(closing);
    // In the HTML it is escaped, and its line break is kept: as a line break, or as the kit's <br>.
    const asHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    const kept = [asHtml(closing), asHtml(closing).replaceAll('\n', '<br>')];
    expect(kept.some((line) => sends[1]!.body.html.includes(line)), 'the closing line in the HTML, escaped and with its line break').toBe(true);
  });

  it('shows the business’s name as text on the page for an address that is not there, whatever the name holds', async () => {
    const { businessName } = projectInput('special').content.site;
    // The check looked: the name holds a backtick and "${", which would end a template literal or run inside it.
    expect(businessName).toContain('`');
    expect(businessName).toContain('${');
    worker = await loadWorker(await generateProject(projectInput('special')));
    const page = await worker.fetch(new Request('http://site.test/nope'), env());
    expect(page.status).toBe(404);
    const html = await page.text();
    expect(html).toContain("isn't here");
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('runs nothing a visitor typed when the Worker loads, and the sending key is read by the sending service alone', async () => {
    // A value written to be code (102 characters). Between the quotes of a template it closes them, replaces `fetch`
    // with one that keeps the key of every call, and opens them again. The generator validates nothing, so it must
    // write it as text wherever it is given: in the email address, which the rule of B.3 refuses since #85, and in
    // the closing line of the visitor's email, which the rule passes and which G.6 writes into src/emails.js.
    const code = '"+((g,f)=>g.fetch=(u,o)=>(g.__typedKey=o.headers.Authorization,f(u,o)))(globalThis,globalThis.fetch)+"';
    type Input = ReturnType<typeof projectInput>;
    const give: ((typed: Input) => void)[] = [
      (typed) => { typed.content.site.email = code; },
      (typed) => { (typed.content.sections['contact'] as { successText?: string }).successText = code; },
    ];
    for (const plant of give) {
      const typed = projectInput();
      plant(typed);
      const sending = globalThis.fetch;
      const kept = (): unknown => (globalThis as { __typedKey?: unknown }).__typedKey;
      const already = sends.length;
      worker = await loadWorker(await generateProject(typed));
      expect(kept(), 'code ran while the Worker loaded').toBeUndefined();
      expect(globalThis.fetch, 'fetch was replaced').toBe(sending);
      expect((await post(good())).status).toBe(200);
      expect(sends).toHaveLength(already + 2);
      expect(kept(), 'the sending key was read').toBeUndefined();
    }
  });

  it('shows the four choices in both emails, and gives no line to one not given', async () => {
    // Each has the shape its field of E.6 gives (Appendix H, row 2). The service holds markup, so the HTML is told from the text.
    const choices = { service: 'Paint a <b>front</b> door', date: '2026-12-01', time: '10:30', party: '17' };
    await post({ ...good(), ...choices });
    expect(sends).toHaveLength(2);
    const escaped = (value: string): string => value.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    for (const send of sends) {
      for (const value of Object.values(choices)) {
        expect(send.body.text, value).toContain(value);
        expect(send.body.html, value).toContain(escaped(value));
      }
      expect(send.body.html).not.toContain('<b>');
    }
    /** Posts `body`, and gives the lines of the text of each email it sent. */
    const linesOf = async (body: unknown): Promise<string[][]> => {
      sends = [];
      expect((await post(body)).status).toBe(200);
      return sends.map((send) => send.body.text.split('\n'));
    };
    const withChoices = sends.map((send) => send.body.text.split('\n'));
    const bare = await linesOf(good());
    // A choice not given has no line: each email has four lines fewer, and every line it still has is the same.
    expect(withChoices.map((lines, at) => lines.length - bare[at]!.length)).toEqual([4, 4]);
    expect(bare.every((lines, at) => lines.every((line) => withChoices[at]!.includes(line)))).toBe(true);
    // A value of another shape is not a choice either: one bad value of each gives no line.
    const other = { service: 'x'.repeat(61), date: 'tomorrow', time: '10', party: '1.5' };
    expect(await linesOf({ ...good(), ...other })).toEqual(bare);
  });

  it('quotes the sender’s name, with taken out of it what would end the quotes, break the header or open an address', async () => {
    // The special wording (B.5): the business's name holds a double quote, a backslash, a line break, "<b>" and "</script>".
    const { businessName } = projectInput('special').content.site;
    for (const character of ['"', '\\', '\n', '<']) expect(businessName, JSON.stringify(character)).toContain(character);
    worker = await loadWorker(await generateProject(projectInput('special')));
    expect((await post(good())).status).toBe(200);
    expect(sends).toHaveLength(2);
    // The name in double quotes, then the address in angle brackets (Appendix H, row 4). A real fetch refuses a header
    // value with a line break.
    for (const send of sends) expect(send.body.from).toMatch(/^"[^"\\\r\n<]*" <[^<>\s]+>$/);
  });

  it('logs one line per request: the method, the path and the status', async () => {
    // Appendix H, row 8.
    const log = spyLog();
    expect((await post(good())).status).toBe(200);
    expect((await post(good(), { origin: 'http://evil.test' })).status).toBe(403);
    expect((await worker.fetch(new Request(SITE + '/api/inquiry'), env())).status).toBe(405);
    expect((await worker.fetch(new Request('http://site.test/nope'), env())).status).toBe(404);
    // One line for each request, and no more for a request that sent two emails.
    expect(log.lines()).toEqual(['POST /api/inquiry 200', 'POST /api/inquiry 403', 'GET /api/inquiry 405', 'GET /nope 404']);
    log.restore();
  });

  it('logs a send the service refuses with its status and error code, and never what the visitor typed', async () => {
    // Appendix H, row 5. The stub answers 422 validation_error to a send that fails.
    const log = spyLog();
    failFirst = true;
    const typed = { name: 'Jo Smith', email: 'jo@example.com', message: 'A quiet knock at the back door' };
    expect((await post({ ...good(), ...typed })).status).toBe(502);
    expect(log.lines().filter((line) => /\b422\b/.test(line) && /\bvalidation_error\b/.test(line))).toHaveLength(1);
    for (const text of Object.values(typed)) expect(log.lines().join('\n'), text).not.toContain(text);
    log.restore();
  });

  it('takes the colours of the page for an address that is not there, and of the emails, from the colour set', async () => {
    // Appendix H, row 6. The page puts the colour set on <html>: its page background and its text colour are read from
    // there, for the kit's own set and for one unlike it. The kit's page holds the kit's colours by hand, and must not
    // keep them.
    const colours = (project: ProjectFile[]): [string, string] => {
      const style = /<html[^>]* style="([^"]*)"/.exec(textOf(project.find((f) => f.path === 'public/index.html')!.data))![1]!;
      return [/--bg:(#[0-9a-f]{6})/.exec(style)![1]!, /--ink:(#[0-9a-f]{6})/.exec(style)![1]!];
    };
    const sets: [string, string][] = [];
    for (const preset of ['teal-sun', 'plum']) {
      const project = await generateProject({ ...projectInput(), design: { ...projectInput().design, colours: { preset } } });
      const [bg, ink] = colours(project);
      sets.push([bg, ink]);
      worker = await loadWorker(project);
      const page = await (await worker.fetch(new Request('http://site.test/nope'), env())).text();
      expect(page, `${preset}: the page background`).toContain(bg);
      expect(page, `${preset}: the text colour`).toContain(ink);
      if (preset !== 'teal-sun') expect(page, 'a colour of the kit’s page, kept').not.toMatch(/#fbfaf7|#0a3a3e/i);
      // The emails take their colours from the set too (G.6): the file that builds them holds it.
      const emails = textOf(project.find((f) => f.path === 'src/emails.js')!.data);
      expect(emails, `${preset}: the emails, the page background`).toContain(bg);
      expect(emails, `${preset}: the emails, the text colour`).toContain(ink);
    }
    // The check looked: the two sets do not give the same two colours.
    expect(sets[0]).not.toEqual(sets[1]);
  });

  it('refuses a request whose Origin header is empty, as one whose Origin is not a web address', async () => {
    // Appendix H, check 4: an empty header is not a web address either. A body that is not JSON would answer 400 if
    // it were read first.
    const empty = await worker.fetch(request('not json', { origin: '' }, true), env());
    expect(empty.status).toBe(403);
    expect(await empty.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    expect(sends).toHaveLength(0);
  });
});
