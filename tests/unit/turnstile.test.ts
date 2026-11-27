import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../../src/server/turnstile';

const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
const TEST_SECRET = '1x0000000000000000000000000000000AA';
const env = (over: Record<string, string | undefined>) => over as never;
// A stub says what it is given, so that a test can read the request it was called with.
const reply = (body: unknown) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status: 200 }));

// Nothing may leave this file. `fetch` is a guard that refuses, for the whole file, unless a test stubs it. The
// `afterEach` below then puts the guard back, and never the real `fetch`.
const leaving = globalThis.fetch;
const refused = { count: 0 };
const guard = async (): Promise<Response> => {
  refused.count++;
  throw new Error('fetch was called by a test that did not stub it. Nothing may leave a test run.');
};

beforeAll(() => {
  globalThis.fetch = guard;
});
afterAll(() => {
  globalThis.fetch = leaving;
});

afterEach(() => vi.unstubAllGlobals());

describe('verifyTurnstile', () => {
  it('fails closed when no secret is configured', async () => {
    expect(await verifyTurnstile(env({ ENV: 'production' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'not-configured' });
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), '', '1.2.3.4')).toEqual({ ok: false, reason: 'missing' });
  });

  it('accepts the dummy token in development only', async () => {
    const fetchMock = reply({ success: false });
    vi.stubGlobal('fetch', fetchMock);
    expect(await verifyTurnstile(env({ ENV: 'development', TURNSTILE_SECRET_KEY: TEST_SECRET }), DUMMY, '1.2.3.4')).toEqual({ ok: true });
    // The published test secret makes the published dummy token pass at Cloudflare, so outside development it would
    // open the route to anyone. It is refused as no secret is, and Cloudflare is not asked.
    for (const ENV of ['production', 'Development', 'development ', undefined]) {
      expect(await verifyTurnstile(env({ ENV, TURNSTILE_SECRET_KEY: TEST_SECRET }), DUMMY, '1.2.3.4'), String(ENV)).toEqual({ ok: false, reason: 'not-configured' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await verifyTurnstile(env({ ENV: 'development', TURNSTILE_SECRET_KEY: 'a-real-secret' }), DUMMY, '1.2.3.4')).toEqual({ ok: false, reason: 'rejected' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a wrong hostname when one is expected', async () => {
    vi.stubGlobal('fetch', reply({ success: true, hostname: 'evil.test' }));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k', TURNSTILE_EXPECTED_HOST: 'builder.example' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'wrong-host' });
  });

  it('treats a network failure as a rejection', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => { throw new Error('offline'); }));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('sends the secret and the token, never logs them', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchMock = reply({ success: true });
    vi.stubGlobal('fetch', fetchMock);
    await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4');
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as { secret: string; response: string };
    expect(body).toMatchObject({ secret: 'k', response: 'tok' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('k');
    log.mockRestore();
  });

  it('reaches no network when a test forgets to stub fetch', async () => {
    const before = refused.count;
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
    expect(refused.count).toBe(before + 1);
  });

  it('accepts a token for the expected host, and sends the address with it', async () => {
    const fetchMock = reply({ success: true, hostname: 'builder.example' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k', TURNSTILE_EXPECTED_HOST: 'builder.example' }), 'tok', '203.0.113.7')).toEqual({ ok: true });
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toMatchObject({ secret: 'k', response: 'tok', remoteip: '203.0.113.7' });
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  });

  it('treats a reply that is not JSON as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('<html>down</html>', { status: 200 })));
    expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('refuses a token that is too long without asking, and logs nothing on any path', async () => {
    const fetchMock = reply({ success: true });
    vi.stubGlobal('fetch', fetchMock);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      // Cloudflare says a token is at most 2048 characters.
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'x'.repeat(2049), '1.2.3.4')).toEqual({ ok: false, reason: 'rejected' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), 'tok', '1.2.3.4')).toEqual({ ok: true });
      expect(await verifyTurnstile(env({ ENV: 'production' }), 'tok', '1.2.3.4')).toEqual({ ok: false, reason: 'not-configured' });
      expect(await verifyTurnstile(env({ ENV: 'production', TURNSTILE_SECRET_KEY: 'k' }), '', '1.2.3.4')).toEqual({ ok: false, reason: 'missing' });
      expect([log.mock.calls.length, error.mock.calls.length, warn.mock.calls.length]).toEqual([0, 0, 0]);
    } finally {
      log.mockRestore();
      error.mockRestore();
      warn.mockRestore();
    }
  });
});
