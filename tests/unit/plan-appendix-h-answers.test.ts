import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';

/**
 * Issue #83. The three answers Appendix H promises, which the reference of plan-appendix-h-worker.ts did not give,
 * asked of it straight and in this process. The harness of plan-appendix-h-worker.test.ts runs the plan's own Worker
 * test, which holds these requests too, in a scratch folder. This file is the short way back to each of them.
 *
 * The Worker is loaded with the sending service replaced by a stub. The five headers of `_headers` are filled in by
 * hand: which five they are is not at issue, only that each answer carries them, because a thrown error carries nothing.
 */

const DIR = join(process.cwd(), 'artifacts', 'appendix-h-83');
const SITE = 'http://site.test';
const CAP = 512 * 1024;
const FORM = 'application/x-www-form-urlencoded';
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': "default-src 'self'" };
const GOOD = { name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' };

type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };

let worker: Worker;
/** A visitor the limiter refuses from now on. */
let limited: boolean;
const env = () => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: { limit: async () => ({ success: !limited }) } });
/** The kit's own colours, for the colour blanks of the reference (issue #105: Appendix H, row 6, and G.6). Which colours is not at issue here. */
const KIT_COLOURS: Record<string, string> = { bg: '#fbfaf7', ink: '#0a3a3e', body: '#2c5b5a', action: '#2ec4b6', onAction: '#0a3a3e', dark: '#0a3a3e', onDark: '#ffffff', onDarkSoft: '#c9dadb', tint: '#e6f4f0' };

/** A form post, sent the way a form sends it when no script runs. */
const formPost = (headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { origin: SITE, 'content-type': FORM, ...headers },
    body: new URLSearchParams(GOOD).toString(),
  });
/** A form post whose body of `size` zero bytes arrives as a stream, so that it has no `Content-Length` header. */
const streamedForm = (size: number): Request => {
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: { origin: SITE, 'content-type': FORM },
    duplex: 'half',
    body: new ReadableStream<Uint8Array>({ start: (controller) => { controller.enqueue(new Uint8Array(size)); controller.close(); } }),
  };
  return new Request(`${SITE}/api/inquiry`, init);
};
/** What an answer the Worker builds carries: the five headers it was given, and no-store. */
const carriesHeaders = (name: string, res: Response): void => {
  expect.soft(res.headers.get('cache-control'), `${name}: no-store`).toContain('no-store');
  for (const [header, value] of Object.entries(HEADERS)) expect.soft(res.headers.get(header), `${name}: ${header}`).toBe(value);
};

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  const write = (path: string, data: string): void => {
    mkdirSync(dirname(join(DIR, path)), { recursive: true });
    writeFileSync(join(DIR, path), data);
  };
  write('package.json', '{ "type": "module" }\n');
  write('site.config.js', 'export default { business: { name: "Northside Home Services", phone: "416 555 0134", email: "hello@northside.example", website: "https://northside.example/" } };\n');
  // Two files of the reference hold a marker, which the generator fills (#70): `src/index.js` the headers of `_headers`,
  // and `src/emails.js` the closing line of the visitor's email, as a string of JavaScript (G.6).
  const filled: Record<string, (source: string) => string> = {
    'src/index.js': (source) => source.replace('{{securityHeaders}}', () => JSON.stringify(JSON.stringify(HEADERS)).slice(1, -1)),
    'src/emails.js': (source) => source.replace('{{successText}}', () => JSON.stringify("Thanks. We'll be in touch soon.")),
  };
  for (const [path, source] of Object.entries(REFERENCE_WORKER)) {
    const fill = filled[path];
    // The colour blanks come first, so that the two markers above are left for their own filling.
    const withColours = source.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key) => KIT_COLOURS[key] ?? whole);
    write(path, fill ? fill(withColours) : withColours);
  }
  worker = createRequire(import.meta.url)(join(DIR, 'src/index.js')).default;
});
beforeEach(() => {
  limited = false;
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"id":"ok"}', { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe('the reference against the three answers Appendix H promises (issue #83)', () => {
  it('answers a form post that is refused before its body is read with the page', async () => {
    // "A form post answers with a page, on success and on every refusal, and the page keeps the status of the answer."
    const refused: [string, number, () => Promise<Response>][] = [
      [
        'over the limit',
        429,
        async () => {
          limited = true;
          const res = await worker.fetch(formPost(), env());
          limited = false;
          return res;
        },
      ],
      ['no sending key on the Worker', 500, () => worker.fetch(formPost(), { ...env(), RESEND_API_KEY: undefined })],
      ['no INQUIRY_LIMITER binding', 500, () => worker.fetch(formPost(), { ...env(), INQUIRY_LIMITER: undefined })],
      ['a Content-Length over the cap', 413, () => worker.fetch(formPost({ 'content-length': String(CAP + 1) }), env())],
      ['a body counted over the cap', 413, () => worker.fetch(streamedForm(CAP + 1), env())],
      ['from another site', 403, () => worker.fetch(formPost({ origin: 'http://evil.test' }), env())],
    ];
    for (const [name, status, send] of refused) {
      const res = await send();
      expect.soft(res.status, `${name}: the status of the refusal`).toBe(status);
      expect.soft(res.headers.get('content-type'), `${name}: a page, not JSON`).toContain('text/html');
      carriesHeaders(`${name}: the page`, res);
      const page = await res.text();
      expect.soft(page, `${name}: the page for a refusal`).toContain('Your request was not sent');
      expect.soft(page, `${name}: a mailto link`).toContain('mailto:');
    }
  });

  it('answers 403 cross-origin to an Origin header that is not a web address', async () => {
    // "An `Origin` header that is not a web address, such as `null`, is from another site too."
    const json = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { origin: 'null', 'content-type': 'application/json' }, body: JSON.stringify(GOOD) }), env());
    expect(json.status).toBe(403);
    expect(await json.json()).toMatchObject({ ok: false, error: 'cross-origin' });
    carriesHeaders('Origin: null', json);
    // The same refusal to a form post is the page, with the status of the refusal.
    const form = await worker.fetch(formPost({ origin: 'null' }), env());
    expect(form.status).toBe(403);
    expect(form.headers.get('content-type')).toContain('text/html');
    expect(await form.text()).toContain('Your request was not sent');
  });

  it('answers 400 bad-request to a POST with no body', async () => {
    // "A body that cannot be read, or no body at all" answers 400 bad-request.
    const res = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json' } }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'bad-request' });
    carriesHeaders('no body', res);
  });
});
