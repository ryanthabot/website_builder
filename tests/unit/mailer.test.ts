import { afterEach, afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clientReceiptEmail, leadEmail, linkEmail, sendMail } from '../../src/server/mailer';

const env = () => ({ RESEND_API_KEY: 'sk_test', MAIL_FROM: 'onboarding@resend.dev' }) as never;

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

describe('sendMail', () => {
  it('sends through Resend with the key in the header and the sender from settings', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"id":"ok"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendMail(env(), { to: 'jo@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://api.resend.com/emails');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer sk_test');
    expect(JSON.parse(String(init!.body))).toMatchObject({ from: 'onboarding@resend.dev', to: ['jo@example.com'] });
  });

  it('answers false, and does not throw, when sending fails or no key is set', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"name":"error"}', { status: 500 })));
    expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => { throw new Error('offline'); }));
    expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
    expect(await sendMail({} as never, { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
  });

  it('reaches no network when a test forgets to stub fetch', async () => {
    const before = refused.count;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
      expect(refused.count).toBe(before + 1);
    } finally {
      log.mockRestore();
    }
  });

  it('sends to a list, and never puts the key or an address in the log', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{"name":"error"}', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await sendMail(env(), { to: 'a@b.co', subject: 's', html: 'h', text: 't' })).toBe(false);
      expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).to).toEqual(['a@b.co']);
      expect(log.mock.calls.length).toBeGreaterThan(0);
      expect(JSON.stringify(log.mock.calls)).not.toContain('sk_test');
      expect(JSON.stringify(log.mock.calls)).not.toContain('a@b.co');
    } finally {
      log.mockRestore();
    }
  });

  it('sends nothing without a key or without a sender', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const mail = { to: 'a@b.co', subject: 's', html: 'h', text: 't' };
    expect(await sendMail({ RESEND_API_KEY: 'sk_test' } as never, mail)).toBe(false);
    expect(await sendMail({ MAIL_FROM: 'onboarding@resend.dev' } as never, mail)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the email builders', () => {
  it('show typed text as text', () => {
    const mail = leadEmail({ name: 'Jo<script>', businessName: 'Café & Sons', email: 'jo@example.com', town: 'Northside' }, { id: 'd1', theme: 'Sunlit', sections: 5 }, 'https://builder.example');
    expect(mail.html).toContain('Jo&lt;script&gt;');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('https://builder.example/admin/designs/d1');
    expect(clientReceiptEmail('https://builder.example/d/tok_en', 'Jo').html).toContain('https://builder.example/d/tok_en');
    expect(linkEmail('https://builder.example/admin/accept?token=abc', 'invite').subject).not.toContain('token');
  });

  it('show every typed value as text, in the text of each mail as it was typed', () => {
    const typed = 'Jo & "Sons" <b>\'Café\'</b>';
    const lead = leadEmail({ name: typed, businessName: typed, email: typed, town: typed }, { id: 'd1', theme: 'Sunlit', sections: 5 }, 'https://builder.example');
    expect(lead.html).not.toContain('<b>');
    expect(lead.html).toContain('&lt;b&gt;&#39;Café&#39;&lt;/b&gt;');
    expect(lead.text).toContain(typed);
    for (const built of [clientReceiptEmail('https://builder.example/d/tok_en', typed), linkEmail('https://builder.example/admin/accept?token=abc', 'reset')]) {
      expect(built.html).not.toContain('<b>');
      expect(built.text).toContain('https://builder.example');
    }
    for (const kind of ['invite', 'reset'] as const) {
      const built = linkEmail('https://builder.example/admin/accept?token=abc', kind);
      // The link is the mail's business, so its body holds it. Its subject does not: a subject is read by more eyes.
      expect(built.subject).not.toContain('token');
      expect(built.html).toContain('https://builder.example/admin/accept?token=abc');
      expect(built.text).toContain('https://builder.example/admin/accept?token=abc');
    }
  });

  it('make no link of an address that is not a web address', () => {
    expect(clientReceiptEmail('javascript:alert(1)', 'Jo').html).not.toContain('href="javascript:');
    expect(clientReceiptEmail('javascript:alert(1)', 'Jo').text).not.toContain('javascript:');
    expect(leadEmail({ name: 'Jo', businessName: 'Café', email: 'jo@example.com', town: 'Northside' }, { id: 'd/1', theme: 'Sunlit', sections: 5 }, 'https://builder.example/').html).toContain('https://builder.example/admin/designs/d%2F1');
  });
});
