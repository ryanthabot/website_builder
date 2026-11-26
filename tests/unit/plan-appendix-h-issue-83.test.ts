import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFERENCE_WORKER } from './plan-appendix-h-worker';

/**
 * Issue #83, step 1. The reference of plan-appendix-h-worker.ts, as it stands on main, against the three answers
 * Appendix H promises and it does not give. The Worker is loaded as the harness of plan-appendix-h-worker.test.ts
 * loads it, with the sending service replaced by a stub. The five headers of `_headers` are filled in by hand here:
 * they are not at issue.
 */

const DIR = join(process.cwd(), 'artifacts', 'appendix-h-83');
const SITE = 'http://site.test';
const CAP = 512 * 1024;
const FORM = 'application/x-www-form-urlencoded';
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': "default-src 'self'" };

type Worker = { fetch: (request: Request, env: Record<string, unknown>) => Promise<Response> };

let worker: Worker;
/** A visitor the limiter refuses from now on. */
let limited: boolean;
const env = () => ({ RESEND_API_KEY: 'test-key', INQUIRY_LIMITER: { limit: async () => ({ success: !limited }) } });

/** A form post, sent the way a form sends it when no script runs. */
const formPost = (headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: { origin: SITE, 'content-type': FORM, ...headers },
    body: new URLSearchParams({ name: 'Jo Smith', email: 'jo@example.com', phone: '416 555 0134', message: 'Hello' }).toString(),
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

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  const write = (path: string, data: string): void => {
    mkdirSync(dirname(join(DIR, path)), { recursive: true });
    writeFileSync(join(DIR, path), data);
  };
  write('package.json', '{ "type": "module" }\n');
  write('site.config.js', 'export default { business: { name: "Northside Home Services", phone: "416 555 0134", email: "hello@northside.example", website: "https://northside.example/" } };\n');
  for (const [path, source] of Object.entries(REFERENCE_WORKER)) {
    write(path, path === 'src/index.js' ? source.replace('{{securityHeaders}}', () => JSON.stringify(JSON.stringify(HEADERS)).slice(1, -1)) : source);
  }
  worker = createRequire(import.meta.url)(join(DIR, 'src/index.js')).default;
});
beforeEach(() => {
  limited = false;
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"id":"ok"}', { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe('issue #83: the reference against the answers Appendix H promises', () => {
  it('answers a form post that is refused before its body is read with the page', async () => {
    // 11537: "A form post answers with a page: `Request received` on success, and otherwise a short page with a
    // `mailto:` link and the business's phone number."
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
      expect.soft(await res.text(), `${name}: the page for a refusal`).toContain('Your request was not sent');
    }
  });

  it('answers 403 cross-origin to an Origin header that is not a web address', async () => {
    // 11502: "The site the request comes from. Another site answers 403 `cross-origin`."
    for (const origin of ['null']) {
      const res = await worker.fetch(formPost({ origin }), env());
      expect.soft(res.status, `Origin: ${origin}`).toBe(403);
    }
  });

  it('answers 400 bad-request to a POST with no body', async () => {
    // 11531: "| A body that cannot be read | 400, `{ ok: false, error: "bad-request" }` |"
    const res = await worker.fetch(new Request(`${SITE}/api/inquiry`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json' } }), env());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'bad-request' });
  });
});
