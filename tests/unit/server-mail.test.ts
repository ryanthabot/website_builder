import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { api, loadModule, localEnv, mutated, ORIGIN, runSpec, type Answer, type RequestOfPlaywright, type SpecTest, type Worker } from './server-local';
import { blocks, edited, readPlan, section, table } from './plan-read';

/**
 * Issue #253. The emails the plan builds and no route sent, sent by the routes that should send them, proven without
 * Playwright as the other routes of the server are (`tests/unit/server-designs.test.ts` says how): the real Worker in
 * Node, the database in memory, and `fetch` replaced.
 *
 * What is run: `POST /api/designs/:token/submit`, which sends the lead email to the owner and the receipt to the
 * client once the send is stored; and `POST /api/admin/team/invites`, which sends the invitation by mail when the
 * owner asks. The page of the invitation is read in `tests/unit/team-page.test.tsx`.
 *
 * Nothing may leave this file. The real `fetch` is put away for the whole file behind a guard that refuses and writes
 * down what tried, and a test puts the sending service in its place: a stub that writes down each mail it is asked for
 * and answers as the test says. `afterEach` puts the guard back and checks that nothing tried.
 */

const ROOT = process.cwd();

/** The text of a file of the repository, with LF line endings. */
function file(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
}
const text = (body: string[]): string => `${body.join('\n')}\n`;

// ---------- Nothing leaves this file ----------

/** One mail as the sending service is asked for it (Task 4.2). */
interface Sent {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}
/** The one address of the sending service. */
const RESEND = 'https://api.resend.com/emails';

const leaving = globalThis.fetch;
const NETWORK = { attempts: [] as string[] };
const guard = async (input: string | URL | Request): Promise<Response> => {
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  NETWORK.attempts.push(address);
  throw new Error('fetch was called by a test that did not stub it. Nothing may leave a test run.');
};

beforeAll(() => {
  globalThis.fetch = guard;
});
afterAll(() => {
  globalThis.fetch = leaving;
  expect(NETWORK.attempts).toEqual([]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(NETWORK.attempts).toEqual([]);
});

const taken = (): Response => new Response('{"id":"ok"}', { status: 200 });
const refused = (status: number): Response => new Response('{"name":"error"}', { status });

/**
 * The sending service, replaced for one test. Every mail it is asked for is written down, in order, and each is
 * answered as `answer` says: taken, where the test says nothing. It is asked for at its own address and no other.
 */
function service(answer: (at: number) => Response | Promise<Response> = taken): { mails: Sent[]; asked: string[] } {
  const mails: Sent[] = [];
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      asked.push(address);
      if (address !== RESEND) {
        NETWORK.attempts.push(address);
        throw new Error('A route asked for another address than the sending service. Nothing may leave a test run.');
      }
      mails.push(JSON.parse(String(init?.body)) as Sent);
      return answer(mails.length - 1);
    }),
  );
  return { mails, asked };
}

// ---------- A Worker, a design and a send ----------

/** A context of the Worker that keeps what a route asks it to wait for, so that a test waits for it too. */
function waiting(): { ctx: ExecutionContext; done: () => Promise<void> } {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (work: Promise<unknown>) => void pending.push(work) } as unknown as ExecutionContext;
  return { ctx, done: async () => void (await Promise.all(pending)) };
}

/** The `request` of Playwright on a Worker, with a context of its own. */
function on(at: Worker, env: Env): { request: RequestOfPlaywright; done: () => Promise<void> } {
  const { ctx, done } = waiting();
  return { request: api((request, envOfRequest) => at.fetch!(request, envOfRequest, ctx), env), done };
}

/** A Worker that has just started: its modules are fresh, so what its log says once is said on its first request. */
async function justStarted(): Promise<Worker> {
  vi.resetModules();
  return (await import('../../src/server/index')).default;
}

/** What a Worker needs to send a courtesy email (Task 4.2): a key and a sender made up, as the tests of that task give them, and the address the owner is told at. */
const MAIL = { RESEND_API_KEY: 'sk_test', MAIL_FROM: 'onboarding@resend.dev', ADMIN_NOTIFY_EMAIL: 'owner@example.com' };
const ROUTES_FILE = 'src/server/routes/designs.ts';
/** The routes that send an email, as the log names them. */
const SUBMIT = 'POST /api/designs/:token/submit';
const INVITE_PATH = '/api/admin/team/invites';
const INVITES = `POST ${INVITE_PATH}`;

type Body = { design: unknown; content: { site: Record<string, unknown> } };
type Helpers = {
  DUMMY: string;
  ADMIN: { email: string; password: string };
  ITERATIONS: number;
  authKey: (email: string, password: string, salt: string, iterations: number) => string;
  adminSession: (api: RequestOfPlaywright) => Promise<unknown>;
  sentDesign: () => Body;
};
const HELPERS = 'tests/helpers/server.ts';
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as Helpers;

const CONTACT = { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Cafe', town: 'Northside' };
/** What a visitor sends to `submit`: the contact details, the tick and the bot token of the tests. */
const toSend = (contact: Record<string, unknown> = CONTACT, rest: Record<string, unknown> = {}): Record<string, unknown> => ({ contact, agreed: true, turnstileToken: helpers.DUMMY, ...rest });

type Store = ReturnType<typeof localEnv>['store'];
/** The one row of `designs`, as a test reads it. */
const designRow = (store: Store): { id: string; status: string; contact_json: string | null } => store.sqlite.prepare('SELECT id, status, contact_json FROM designs').get() as { id: string; status: string; contact_json: string | null };

/** A draft, made as a visitor makes one. */
async function aDraft(request: RequestOfPlaywright): Promise<{ id: string; token: string }> {
  const made = await request.post('/api/designs', { data: helpers.sentDesign() });
  expect(made.status(), await made.text()).toBe(201);
  return (await made.json()) as { id: string; token: string };
}

/** Sends a design, and gives the answer. */
const send = (request: RequestOfPlaywright, token: string, data: Record<string, unknown> = toSend(), headers: Record<string, string> = {}): Promise<Answer> => request.post(`/api/designs/${token}/submit`, { data, headers });

/** Every link the html of a mail holds. */
const linksIn = (html: string): string[] => [...html.matchAll(/href="([^"]*)"/g)].map((one) => one[1]!.replaceAll('&amp;', '&'));

/** One line of the log, as a test reads it. */
const line = (call: unknown[]): string => call.map(String).join(' ');

/** What `POST /api/admin/team/invites` answers (J.2). */
interface Invitation {
  ok: boolean;
  url: string;
  expiresAt: string;
  sent: boolean;
}

/** A Worker with its first administrator, and a request signed in as them (`tests/helpers/server.ts`, Task 4.6). */
async function asAdmin(at: Worker, env: Env): Promise<{ request: RequestOfPlaywright; done: () => Promise<void> }> {
  const page = on(at, env);
  await helpers.adminSession(page.request);
  return page;
}

/** Redeems an invitation, as the page it opens does: gives the status. */
async function accept(env: Env, token: string, email: string): Promise<number> {
  const salt = randomBytes(16).toString('base64');
  const res = await api(worker.fetch!, env).post('/api/admin/team/accept', { data: { token, email, salt, iterations: helpers.ITERATIONS, authKey: helpers.authKey(email, 'a password for a cousin', salt, helpers.ITERATIONS) } });
  return res.status();
}

// ---------- A design that is sent ----------

describe('a design that is sent', () => {
  it('makes the server send two emails: the lead to ADMIN_NOTIFY_EMAIL and the receipt to the address the client typed, each to that one address and no other', async () => {
    const { env, store } = localEnv(MAIL);
    const { mails, asked } = service();
    const { request, done } = on(worker, env);
    const { id, token } = await aDraft(request);
    const res = await send(request, token);
    expect([res.status(), await res.json()]).toEqual([200, { ok: true }]);
    await done();
    // Two mails were asked of the sending service, at its own address and nowhere else.
    expect(asked).toEqual([RESEND, RESEND]);
    expect(mails.map((one) => one.to)).toEqual([[MAIL.ADMIN_NOTIFY_EMAIL], [CONTACT.email]]);
    // Each holds one address and no copy to anyone else, and the sender from the settings.
    for (const one of mails) {
      expect(Object.keys(one).sort()).toEqual(['from', 'html', 'subject', 'text', 'to']);
      expect(one.from).toBe(MAIL.MAIL_FROM);
    }
    const [lead, receipt] = mails as [Sent, Sent];
    // The lead: what the owner needs to open the design in the panel, and never the client's private link.
    expect(lead.subject).toBe('New design from Northside Cafe');
    expect(linksIn(lead.html)).toEqual([`${ORIGIN}/admin/designs/${id}`]);
    expect(JSON.stringify(lead)).not.toContain(token);
    // The receipt: the client's own link, and no other.
    expect(receipt.subject).toBe('We received your design');
    expect(linksIn(receipt.html)).toEqual([`${ORIGIN}/d/${token}`]);
    expect(receipt.text).toContain(`${ORIGIN}/d/${token}`);
    // The emails are a courtesy: the stored design is the record, and it says the send happened.
    expect(designRow(store)).toMatchObject({ id, status: 'new' });
    expect(JSON.parse(designRow(store).contact_json!)).toMatchObject({ name: CONTACT.name, email: CONTACT.email, marketingOptIn: false });
  });

  it('shows a name with a tag and a quote as text, in both emails', async () => {
    const typed = 'Jo <b>"Sons" & Co';
    const { env } = localEnv(MAIL);
    const { mails } = service();
    const { request, done } = on(worker, env);
    const { token } = await aDraft(request);
    expect((await send(request, token, toSend({ ...CONTACT, name: typed, businessName: typed }))).status()).toBe(200);
    await done();
    const [lead, receipt] = mails as [Sent, Sent];
    for (const one of mails) {
      // The html escapes what was typed, and the text holds it as it was typed.
      expect(one.html).not.toContain('<b>');
      expect(one.html).toContain('Jo &lt;b&gt;&quot;Sons&quot; &amp; Co');
      expect(one.text).toContain(typed);
      expect(linksIn(one.html)).toHaveLength(1);
    }
    // A subject is text too: what was typed, as it was typed.
    expect(lead.subject).toBe(`New design from ${typed}`);
    expect(receipt.html).toContain('Hi Jo &lt;b&gt;&quot;Sons&quot; &amp; Co,');
  });

  const OFF = [
    { setting: 'ADMIN_NOTIFY_EMAIL', goes: [[CONTACT.email]] as string[][], said: 'ADMIN_NOTIFY_EMAIL' },
    { setting: 'RESEND_API_KEY', goes: [] as string[][], said: 'RESEND_API_KEY' },
    { setting: 'MAIL_FROM', goes: [] as string[][], said: 'MAIL_FROM' },
  ];
  for (const { setting, goes, said } of OFF) {
    it(`sends ${goes.length ? 'no lead email' : 'nothing'} while ${setting} is empty, and says once in the log why`, async () => {
      const { env } = localEnv({ ...MAIL, [setting]: '' });
      const { mails } = service();
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      try {
        const { request, done } = on(await justStarted(), env);
        for (let at = 0; at < 2; at++) {
          const { token } = await aDraft(request);
          expect((await send(request, token)).status()).toBe(200);
        }
        await done();
        // Two sends, and only the mails that can go went.
        expect(mails.map((one) => one.to)).toEqual([...goes, ...goes]);
        // One line says why, on the first send. The second says nothing more.
        expect(log.mock.calls).toHaveLength(1);
        expect(line(log.mock.calls[0]!)).toContain(said);
        expect(line(log.mock.calls[0]!)).not.toContain(CONTACT.email);
      } finally {
        log.mockRestore();
      }
    });
  }

  it('answers as it would have, and logs one line, when a send fails', async () => {
    const { env, store } = localEnv(MAIL);
    // The service refuses the lead and takes the receipt.
    const { mails } = service((at) => (at === 0 ? refused(500) : taken()));
    const { request, done } = on(worker, env);
    const { token } = await aDraft(request);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await send(request, token);
      await done();
      // The answer and the stored record are those of any send: the emails are a courtesy, and never the record.
      expect([res.status(), await res.json()]).toEqual([200, { ok: true }]);
      expect(designRow(store)).toMatchObject({ status: 'new' });
      expect(mails.map((one) => one.to)).toEqual([[MAIL.ADMIN_NOTIFY_EMAIL], [CONTACT.email]]);
      // One mail did not go: one line, with the route's name and the status, and nothing of the visitor's.
      expect(log.mock.calls).toHaveLength(1);
      const said = line(log.mock.calls[0]!);
      expect(said).toContain('POST /api/designs/:token/submit');
      expect(said).toContain('500');
      for (const secret of [MAIL.ADMIN_NOTIFY_EMAIL, CONTACT.email, CONTACT.name, CONTACT.businessName, token, MAIL.RESEND_API_KEY, MAIL.MAIL_FROM]) expect(said).not.toContain(secret);
    } finally {
      log.mockRestore();
    }
  });

  it('logs one line for each mail when the sending service cannot be reached, and the answer is the same', async () => {
    const { env, store } = localEnv(MAIL);
    const { mails } = service(() => Promise.reject(new Error('offline')));
    const { request, done } = on(worker, env);
    const { token } = await aDraft(request);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await send(request, token);
      await done();
      expect([res.status(), await res.json()]).toEqual([200, { ok: true }]);
      expect(designRow(store)).toMatchObject({ status: 'new' });
      expect(mails).toHaveLength(2);
      expect(log.mock.calls).toHaveLength(2);
      for (const call of log.mock.calls) {
        expect(line(call)).toContain('POST /api/designs/:token/submit');
        expect(line(call)).toContain('could not be reached');
        expect(line(call)).not.toContain(CONTACT.email);
      }
    } finally {
      log.mockRestore();
    }
  });

  /**
   * Every refusal of `submit`, on a design of its own: 404, 400 three times, 403 and 429. Nothing is asked of the
   * sending service, and the design is still a draft that was never sent.
   */
  async function refuseASend(request: RequestOfPlaywright, store: Store, mails: Sent[]): Promise<void> {
    const { token } = await aDraft(request);
    // A draft whose wording is not complete: the save of a draft may miss things, and the send may not.
    const body = helpers.sentDesign();
    const saved = await request.put(`/api/designs/${token}`, { data: { ...body, content: { ...body.content, site: { ...body.content.site, businessName: '' } } } });
    expect(saved.status(), await saved.text()).toBe(200);
    const own = (name: string): Record<string, string> => ({ 'x-test-rate-key': `refused-${name}` });
    const refusals: [number, () => Promise<Answer>][] = [
      [404, () => send(request, 'not-a-real-link', toSend(), own('unknown'))],
      [400, () => send(request, token, toSend(CONTACT, { agreed: false }), own('tick'))],
      [400, () => send(request, token, toSend({ ...CONTACT, email: 'not an address' }), own('address'))],
      [400, () => send(request, token, toSend(), own('wording'))],
      [403, () => send(request, token, toSend(CONTACT, { turnstileToken: '' }), own('bot'))],
    ];
    for (const [status, refusedSend] of refusals) {
      const res = await refusedSend();
      const answer = (await res.json()) as { ok: boolean; error: string };
      expect([res.status(), answer.ok, typeof answer.error]).toEqual([status, false, 'string']);
    }
    // Five sends from one address in a minute: the sixth is refused by the rate limit, though its body is good.
    const same = own('limit');
    for (let at = 0; at < 5; at++) expect((await send(request, token, toSend(CONTACT, { agreed: false }), same)).status()).toBe(400);
    const sixth = await send(request, token, toSend(), same);
    expect([sixth.status(), await sixth.json()]).toEqual([429, { ok: false, error: 'too-many' }]);
    expect(mails).toEqual([]);
    // And the design is still a draft that was never sent.
    expect(designRow(store)).toMatchObject({ status: 'draft', contact_json: null });
  }

  const REFUSED = 'a design that is refused sends nothing';

  it('sends nothing for a design that is refused', async () => {
    const { mails } = service();
    const { env, store } = localEnv(MAIL);
    await refuseASend(on(worker, env).request, store, mails);
  });

  it('and that fails on a copy of the routes that sends before the design is stored', async () => {
    const { mails } = service();
    const signature = 'export async function submitDesign(request: Request, env: Env, ctx: ExecutionContext | undefined, params: Params): Promise<Response> {\n';
    const instead = await mutated(ROUTES_FILE, (source) => source.replace(signature, `${signature}  await tellOfASend(request, env, ctx, { id: 'x', token: 'x', contact: { name: 'X', email: 'x@example.com' }, design: { theme: 'sunlit', sections: [] } });\n`));
    const proof = (store: Store): SpecTest => ({ title: REFUSED, fixtures: ['request'], run: async ({ request }) => void (await refuseASend(request as RequestOfPlaywright, store, mails)) });
    // On the real routes it passes, and nothing was asked of the service.
    const real = localEnv(MAIL);
    expect((await runSpec(worker, [proof(real.store)], { oneEnv: real.env })).failed).toEqual([]);
    expect(mails).toEqual([]);
    // On the copy, a refused design sends before it is refused: it fails.
    const copy = localEnv(MAIL);
    expect((await runSpec(worker, [proof(copy.store)], { instead, routes: { submitDesign: SUBMIT }, oneEnv: copy.env })).failed).toEqual([REFUSED]);
    expect(mails.slice(0, 2).map((one) => one.to)).toEqual([[MAIL.ADMIN_NOTIFY_EMAIL], ['x@example.com']]);
  });

  it('answers the visitor before the sending service has answered, where the Worker is given a context', async () => {
    const { env } = localEnv(MAIL);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const answered = { count: 0 };
    const { mails } = service(async () => {
      await gate;
      answered.count++;
      return taken();
    });
    const { request, done } = on(worker, env);
    const { token } = await aDraft(request);
    expect((await send(request, token)).status()).toBe(200);
    // Both mails were asked for, and the answer did not wait for the service to take them.
    expect(mails).toHaveLength(2);
    expect(answered.count).toBe(0);
    release();
    await done();
    expect(answered.count).toBe(2);
  });

  it('waits for the sends itself where the Worker is given no context, as when a test calls a handler itself', async () => {
    const { env } = localEnv(MAIL);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { mails } = service(async () => {
      await gate;
      return taken();
    });
    const { token } = await aDraft(api(worker.fetch!, env));
    const pending = worker.fetch!(
      new Request(`${ORIGIN}/api/designs/${token}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(toSend()) }) as Parameters<NonNullable<typeof worker.fetch>>[0],
      env,
      undefined as never,
    );
    let settled = false;
    void pending.then(
      () => (settled = true),
      () => (settled = true),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Both mails were asked for, and nothing answers the visitor until the service has answered.
    expect(mails).toHaveLength(2);
    expect(settled).toBe(false);
    release();
    const res = await pending;
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    expect(mails).toHaveLength(2);
    expect(settled).toBe(true);
  });
});

// ---------- An invitation ----------

const COUSIN = 'cousin@example.com';

describe('an invitation', () => {
  it('goes by email, to the invited address alone and holding the link that was made, when the owner asks and a key is set', async () => {
    const { env, store } = localEnv(MAIL);
    const { mails, asked } = service();
    const { request, done } = await asAdmin(worker, env);
    const res = await request.post(INVITE_PATH, { data: { email: COUSIN, send: true } });
    await done();
    const answer = (await res.json()) as Invitation;
    expect([res.status(), answer.ok, answer.sent, typeof answer.expiresAt]).toEqual([201, true, true, 'string']);
    // One mail, to the invited address and to no other, holding the link that was made and no other.
    expect(asked).toEqual([RESEND]);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toEqual([COUSIN]);
    expect(Object.keys(mails[0]!).sort()).toEqual(['from', 'html', 'subject', 'text', 'to']);
    expect(mails[0]!.subject).toBe('Your invitation to the Website Creator panel');
    expect(linksIn(mails[0]!.html)).toEqual([answer.url]);
    expect(mails[0]!.text).toContain(answer.url);
    // The link is the one that was made: it makes the invited address an administrator.
    expect((store.sqlite.prepare('SELECT email FROM one_time_links').all() as { email: string }[]).map((one) => one.email)).toEqual([COUSIN]);
    expect(await accept(env, new URL(answer.url).searchParams.get('token')!, COUSIN)).toBe(200);
  });

  it('is not sent, and the answer says so, when the box is unticked', async () => {
    const { env } = localEnv(MAIL);
    const { mails } = service();
    const { request, done } = await asAdmin(worker, env);
    for (const data of [{ email: 'first@example.com' }, { email: COUSIN, send: false }]) {
      const res = await request.post(INVITE_PATH, { data });
      const answer = (await res.json()) as Invitation;
      expect([res.status(), answer.sent, typeof answer.url]).toEqual([201, false, 'string']);
    }
    await done();
    expect(mails).toEqual([]);
  });

  it('is not sent with no key, and the answer says so', async () => {
    const { env } = localEnv({ ...MAIL, RESEND_API_KEY: '' });
    const { mails } = service();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const { request, done } = await asAdmin(await justStarted(), env);
      for (const email of ['first@example.com', COUSIN]) {
        const res = await request.post(INVITE_PATH, { data: { email, send: true } });
        const answer = (await res.json()) as Invitation;
        expect([res.status(), answer.sent, typeof answer.url]).toEqual([201, false, 'string']);
      }
      await done();
      expect(mails).toEqual([]);
      // One line says why, with the route's name: once, and never an address.
      expect(log.mock.calls).toHaveLength(1);
      expect(line(log.mock.calls[0]!)).toContain(INVITES);
      expect(line(log.mock.calls[0]!)).toContain('RESEND_API_KEY');
      expect(line(log.mock.calls[0]!)).not.toContain('@');
    } finally {
      log.mockRestore();
    }
  });

  it('answers sent: false, and changes nothing else, when the send fails', async () => {
    const { env } = localEnv(MAIL);
    const { mails } = service(() => refused(500));
    const { request, done } = await asAdmin(worker, env);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await request.post(INVITE_PATH, { data: { email: COUSIN, send: true } });
      await done();
      const answer = (await res.json()) as Invitation;
      expect([res.status(), answer.sent, typeof answer.url, typeof answer.expiresAt]).toEqual([201, false, 'string', 'string']);
      expect(mails.map((one) => one.to)).toEqual([[COUSIN]]);
      // One line, with the route's name and the status, and nothing of the address or of the link.
      expect(log.mock.calls).toHaveLength(1);
      const said = line(log.mock.calls[0]!);
      expect(said).toContain(INVITES);
      expect(said).toContain('500');
      expect(said).not.toContain('@');
      // The link is the one that was made, and it works as if the mail had gone.
      expect(await accept(env, new URL(answer.url).searchParams.get('token')!, COUSIN)).toBe(200);
    } finally {
      log.mockRestore();
    }
  });

  it('sends nothing for an invitation that is refused', async () => {
    const { env, store } = localEnv(MAIL);
    const { mails } = service();
    const { request } = await asAdmin(worker, env);
    const refusals: [number, () => Promise<Answer>][] = [
      [401, () => api(worker.fetch!, env).post(INVITE_PATH, { data: { email: COUSIN, send: true }, headers: { 'x-test-rate-key': 'signed-out' } })],
      [409, () => request.post(INVITE_PATH, { data: { email: helpers.ADMIN.email, send: true } })],
      [400, () => request.post(INVITE_PATH, { data: { send: true } })],
      [400, () => request.post(INVITE_PATH, { data: { email: 'not an address', send: true } })],
      // A `send` of another kind than a boolean is not a body the route reads.
      [400, () => request.post(INVITE_PATH, { data: { email: 'x@example.com', send: 'yes' } })],
    ];
    for (const [status, invite] of refusals) {
      const res = await invite();
      expect([res.status(), await res.json()]).toEqual([status, { ok: false, error: expect.any(String) }]);
    }
    expect(mails).toEqual([]);
    expect((store.sqlite.prepare('SELECT COUNT(*) AS n FROM one_time_links').get() as { n: number }).n).toBe(0);
  });
});

// ---------- The plan says it ----------

const PLAN = readPlan();
const TASK_4_3 = /^### Task 4\.3: /;
const TASK_4_12 = /^### Task 4\.12: /;
const J_1 = /^### J\.1 /;
const J_2 = /^### J\.2 /;
const OWN = 'tests/unit/server-mail.test.ts';

/** The cells of the row of a route in a table of the plan: the route, the body, the answer and the notes. Empty where the plan has no such row. */
function rowOf(plan: string[], appendix: RegExp, route: string): string[] {
  return table(section(plan, appendix), /^\| Method and path \| Body \|/).find((cells) => cells[0] === `\`${route}\``) ?? [];
}

/** What the plan does not say of the emails a route sends, as a report says it. Nothing missing gives an empty list. */
function unsaidIn(plan: string[]): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK_4_3);
  const given = blocks(task).filter((one) => one.before.startsWith(`\`${OWN}\``));
  if (given.length !== 1) wrong.push(`Task 4.3 gives ${given.length} blocks whose line above names ${OWN}, and this reads one.`);
  else if (file(OWN) !== text(given[0]!.body)) wrong.push(`${OWN} is not the block of the plan that gives it, line for line.`);
  const bullet = task.lines.find((one) => one.startsWith('**The two emails of a send**')) ?? '';
  for (const [word, what] of [
    ['after the send is stored', 'that a mail goes out only after the send is stored'],
    ['`leadEmail(', 'the builder of the lead email'],
    ['`clientReceiptEmail(', "the builder of the client's receipt"],
    ['`ADMIN_NOTIFY_EMAIL`', 'where the lead goes'],
    ['`new URL(request.url).origin`', "where the client's link is built from"],
    ['`ctx.waitUntil`', 'where the sends are waited for'],
    ['one line in the log', 'that a failed send is one line in the log'],
  ] as const) {
    if (!bullet.includes(word)) wrong.push(`Task 4.3 has no line that starts with "**The two emails of a send**" and says ${what}.`);
  }
  const row = rowOf(plan, J_1, SUBMIT);
  if (!row.length) wrong.push(`J.1 has no row for ${SUBMIT}.`);
  else if (!row[3]!.includes('two emails')) wrong.push(`J.1: the row of ${SUBMIT} does not say that the route sends two emails.`);
  const invites = rowOf(plan, J_2, INVITES);
  if (!invites.length) wrong.push(`J.2 has no row for ${INVITES}.`);
  for (const [cell, word, what] of [
    [1, 'send', 'that the body takes `send`'],
    [2, 'sent', 'that the answer says `sent`'],
    [3, '`RESEND_API_KEY`', 'that the mail needs a key'],
  ] as const) {
    if (invites.length && !invites[cell]!.includes(word)) wrong.push(`J.2: the row of ${INVITES} does not say ${what}.`);
  }
  const team = section(plan, TASK_4_12).lines.find((one) => one.startsWith('An admin cannot disable themselves, so their own row has no button.')) ?? '';
  for (const word of ['`send: true`', '`sent`', 'mail program']) {
    if (!team.includes(word)) wrong.push(`Task 4.12 does not say "${word}" of the box that sends an invitation by email.`);
  }
  return wrong;
}

describe('the plan says what the server does with its emails', () => {
  it('and nothing is missing', () => {
    expect(unsaidIn(PLAN)).toEqual([]);
  });

  it('and reports a copy of the plan where a line is left out', () => {
    // The bullet gone: the readings of Task 4.3 speak, and no other.
    const noBullet = edited(PLAN, [{ from: /^\*\*The two emails of a send\*\*/, to: '' }]);
    expect(noBullet).not.toEqual(PLAN);
    const ofTheTask = unsaidIn(noBullet);
    expect(ofTheTask.filter((one) => !one.startsWith('Task 4.3 has no line'))).toEqual([]);
    expect(ofTheTask).toHaveLength(7);
    // The row of J.1 without the two emails: the reading of J.1 speaks, and no other.
    const noRow = edited(PLAN, [{ from: /^\| `POST \/api\/designs\/:token\/submit` \|/, to: (one) => one.replace('sends two emails', 'sends nothing') }]);
    expect(noRow).not.toEqual(PLAN);
    expect(unsaidIn(noRow)).toEqual([`J.1: the row of ${SUBMIT} does not say that the route sends two emails.`]);
    // The row of J.2 without `sent` in its answer: the reading of J.2 speaks, and no other. (Since issue #309 the row also says `expiresAt`, which stays.)
    const noAnswer = edited(PLAN, [{ from: /^\| `POST \/api\/admin\/team\/invites` \|/, to: (one) => one.replace('`{ ok, url, expiresAt, sent }`', '`{ ok, url, expiresAt }`') }]);
    expect(noAnswer).not.toEqual(PLAN);
    expect(unsaidIn(noAnswer)).toEqual([`J.2: the row of ${INVITES} does not say that the answer says \`sent\`.`]);
    // Task 4.12 without what the page does with the box: its three readings speak, and no other.
    const noPage = edited(PLAN, [{ from: /^An admin cannot disable themselves, so their own row has no button\. Emailing a link is a checkbox/, to: 'An admin cannot disable themselves, so their own row has no button.' }]);
    expect(noPage).not.toEqual(PLAN);
    const ofThePage = unsaidIn(noPage);
    expect(ofThePage.filter((one) => !one.startsWith('Task 4.12 does not say'))).toEqual([]);
    expect(ofThePage).toHaveLength(3);
  });

  it('and reports itself, when the plan gives it otherwise', () => {
    const asFound = edited(PLAN, [{ from: /^describe\('the plan says what the server does with its emails'/, to: (one) => `${one}\n// one line more` }]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(unsaidIn(asFound)).toEqual([`${OWN} is not the block of the plan that gives it, line for line.`]);
  });
});
