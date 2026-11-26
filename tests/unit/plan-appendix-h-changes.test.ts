import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';

/**
 * Issue #105. Rows 2, 4, 5, 6 and 8 of the changes from the kit that Appendix H lists, with the fourth of its checks,
 * asked of the reference of plan-appendix-h-worker.ts straight and in this process, as plan-appendix-h-answers.test.ts
 * asks it for the answers of issue #83. The 24 tests the plan gave for the Worker passed on that reference while it
 * did four of the five rows not at all and half of the fifth: so each is asked here in its own right.
 * plan-appendix-h-worker.test.ts runs the plan's own Worker test, which holds them too, in a scratch folder. This
 * file is the short way back to each.
 *
 * The Worker is loaded with the sending service replaced by a stub that keeps each send, and with `console.log`
 * replaced by a spy. The blanks the generator fills are filled in by hand: the five headers of `_headers`, the closing
 * line of the visitor's email, and the colours of a colour set. Which five the headers are is not at issue here.
 */

const DIR = join(process.cwd(), 'artifacts', 'appendix-h-105');
const SITE = 'http://site.test';
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': "default-src 'self'" };
const SUCCESS_TEXT = "Thanks. We'll be in touch soon.";
/** The business of the fixture of Task 1.11. */
const BUSINESS = { name: 'Northside Home Services', tagline: 'Done well, every time.', phone: '416 555 0134', email: 'hello@northside.example', website: 'https://northside.example/', timeZone: 'America/Toronto' };
const GOOD = { name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' };
/** What a visitor chose, as the form of E.6 sends it. The service holds markup, so the HTML is told from the text. */
const CHOICES = { service: 'Paint a <b>front</b> door', date: '2026-12-01', time: '10:30', party: '17' };

type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };
type Mail = { to: string[]; reply_to: string; from: string; subject: string; html: string; text: string };

let worker: Worker;
/** Each send the Worker asked the sending service for. */
let sends: Mail[];
const env = () => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: { limit: async () => ({ success: true }) } });

/** A JSON post to the endpoint, with the headers given. */
const post = (body: unknown, headers: Record<string, string> = {}) =>
  worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env());
/** A GET of `path`. */
const get = (path: string) => worker.fetch(new Request(SITE + path), env());
/** The sending service, replaced by a stub that keeps each send and answers with `status` and `body`. */
const service = (status = 200, body = '{"id":"ok"}') =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      sends.push(JSON.parse(String(init?.body)) as Mail);
      return new Response(body, { status });
    }),
  );
/** Replaces `console.log`, and reads back what it was given: one line per call. */
function spyLog(): () => string[] {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  return () => log.mock.calls.map((call) => call.join(' '));
}
/** What an email's HTML makes of typed text: `<`, `>` and `&` as entities. */
const escaped = (value: string): string => value.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** The roles of a colour set, each as the generator fills a blank: the role in camelCase, which is how `replaceAll` reads a key. */
function coloursOf(preset: string): Record<string, string> {
  const { roles } = resolveColourSet({ preset }, 'light');
  return Object.fromEntries(Object.entries(roles).map(([role, hex]) => [role.replace(/-([a-z])/g, (_whole, letter: string) => letter.toUpperCase()), hex]));
}

let folders = 0;
/** A Worker folder with the blanks of the reference filled in by hand, as the generator fills them. */
function workerWith(business: Record<string, string>, colours: Record<string, string>): Worker {
  const dir = join(DIR, `worker-${folders++}`);
  const write = (path: string, data: string): void => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), data);
  };
  write('package.json', '{ "type": "module" }\n');
  write('site.config.js', `export default ${JSON.stringify({ business })};\n`);
  for (const [path, source] of Object.entries(REFERENCE_WORKER)) {
    const filled = source
      .replace('{{securityHeaders}}', () => JSON.stringify(JSON.stringify(HEADERS)).slice(1, -1))
      .replace('{{successText}}', () => JSON.stringify(SUCCESS_TEXT))
      .replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key) => colours[key] ?? whole);
    // A blank that nothing fills would ship in a download, so the reference holds none that this does not fill.
    expect(filled, `${path}: a blank left in the Worker`).not.toContain('{{');
    write(path, filled);
  }
  return createRequire(import.meta.url)(join(dir, 'src/index.js')).default;
}

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
});
beforeEach(() => {
  worker = workerWith(BUSINESS, coloursOf('teal-sun'));
  sends = [];
  service();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
});

describe('the reference against the changes from the kit that Appendix H lists (issue #105)', () => {
  it('row 2 and G.6: shows the four choices in both emails, escaped in the HTML and as typed in the text', async () => {
    expect((await post({ ...GOOD, ...CHOICES })).status).toBe(200);
    expect(sends).toHaveLength(2);
    for (const [at, email] of [[0, 'the business’s email'], [1, 'the visitor’s copy']] as const) {
      for (const [field, value] of Object.entries(CHOICES)) {
        expect(sends[at]!.text, `${email}: ${field} in the text`).toContain(value);
        expect(sends[at]!.html, `${email}: ${field} in the HTML`).toContain(escaped(value));
        expect(sends[at]!.html, `${email}: ${field} as markup`).not.toContain('<b>');
      }
    }
  });

  it('row 2: gives no line to a choice not given, and none to a value of another shape', async () => {
    /** Posts `body` and gives the two emails it sent, as the lines of their text. */
    const linesOf = async (body: unknown): Promise<string[][]> => {
      sends = [];
      expect((await post(body)).status).toBe(200);
      expect(sends).toHaveLength(2);
      return sends.map((send) => send.text.split('\n'));
    };
    const full = await linesOf({ ...GOOD, ...CHOICES });
    const bare = await linesOf(GOOD);
    for (const [at, email] of [[0, 'the business’s email'], [1, 'the visitor’s copy']] as const) {
      // Each choice is a line of its own, and a post without them has every line the other has but those four.
      expect(full[at]!.length - bare[at]!.length, `${email}: one line per choice`).toBe(4);
      expect(bare[at]!.every((line) => full[at]!.includes(line)), `${email}: no line without a choice`).toBe(true);
      for (const value of Object.values(CHOICES)) expect(bare[at]!.join('\n'), `${email}: ${value}`).not.toContain(value);
    }
    // The shape E.6's inputs give: a name of at most 60 characters, a date, a time and a whole number from 1 to 99.
    const other = { service: 'x'.repeat(61), date: 'tomorrow', time: '10', party: '1.5' };
    expect(await linesOf({ ...GOOD, ...other })).toEqual(bare);
  });

  it('row 4: quotes the sender’s name, with the quote, the backslash, the line break and "<" removed from it', async () => {
    // A name with each character that would end the quotes, break the header or open an address.
    const name = '"Back\\slash\n`Lash` ${<b>Bakery</b>} </script> and more';
    for (const character of ['"', '\\', '\n', '<']) expect(name, 'the check looked').toContain(character);
    worker = workerWith({ ...BUSINESS, name }, coloursOf('teal-sun'));
    expect((await post(GOOD)).status).toBe(200);
    expect(sends).toHaveLength(2);
    // The name in double quotes, then the address in angle brackets. A real fetch refuses a header value with a line break.
    for (const send of sends) expect(send.from).toMatch(/^"[^"\\\r\n<]*" <[^<>\s]+>$/);
  });

  it('row 8: logs one line per request, with the method, the path and the status', async () => {
    const lines = spyLog();
    expect((await post(GOOD)).status).toBe(200);
    expect((await post(GOOD, { origin: 'http://evil.test' })).status).toBe(403);
    expect((await get('/api/inquiry')).status).toBe(405);
    expect((await get('/nope')).status).toBe(404);
    // One line for each request, and no more for a request that sent two emails.
    expect(lines()).toEqual(['POST /api/inquiry 200', 'POST /api/inquiry 403', 'GET /api/inquiry 405', 'GET /nope 404']);
  });

  it('row 5: logs a send the service refuses with its status and error code, and never the visitor’s text', async () => {
    const lines = spyLog();
    service(422, '{"name":"validation_error"}');
    const visitor = { name: 'Jo Smith', email: 'jo@example.com', message: 'A quiet knock at the back door' };
    expect((await post({ ...GOOD, ...visitor })).status).toBe(502);
    const refused = lines().filter((line) => /\b422\b/.test(line) && /\bvalidation_error\b/.test(line));
    expect(refused, 'one line with the status and the error code of the refusal').toHaveLength(1);
    for (const text of Object.values(visitor)) expect(lines().join('\n'), `the visitor’s ${text} on the console`).not.toContain(text);
  });

  it('row 6: takes the colours of the page for an address that is not there, and of the emails, from the colour set', async () => {
    const kit = coloursOf('teal-sun');
    const other = coloursOf('plum');
    // The check looked: the kit's page holds the kit's own colours by hand (starter/src/index.js, lines 34 and 38).
    expect([kit.bg, kit.ink]).toEqual(['#fbfaf7', '#0a3a3e']);
    expect([other.bg, other.ink]).not.toEqual([kit.bg, kit.ink]);
    for (const [name, colours] of [['teal-sun', kit], ['plum', other]] as const) {
      worker = workerWith(BUSINESS, colours);
      const page = await (await get('/nope')).text();
      expect(page, `${name}: the page background`).toContain(colours.bg!);
      expect(page, `${name}: the text colour`).toContain(colours.ink!);
      if (name === 'plum') expect(page.toLowerCase(), 'a colour of the kit’s page').not.toMatch(/#fbfaf7|#0a3a3e/);
      sends = [];
      await post(GOOD);
      for (const [at, email] of [[0, 'the business’s email'], [1, 'the visitor’s copy']] as const) {
        expect(sends[at]!.html, `${name}: ${email}, the page background`).toContain(colours.bg!);
        expect(sends[at]!.html, `${name}: ${email}, the text colour`).toContain(colours.ink!);
      }
    }
  });

  it('check 4: answers 403 cross-origin to an Origin header that is empty, as to `null`', async () => {
    for (const origin of ['', ' ', 'null', 'site.test']) {
      const res = await post(GOOD, { origin });
      expect(res.status, JSON.stringify(origin)).toBe(403);
      expect(await res.json(), JSON.stringify(origin)).toMatchObject({ ok: false, error: 'cross-origin' });
    }
    // A request with no Origin header did not come from a browser page, so it is allowed.
    const none = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GOOD) }), env());
    expect(none.status).toBe(200);
    expect(sends).toHaveLength(2);
  });
});
