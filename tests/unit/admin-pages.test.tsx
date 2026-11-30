import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Route } from '@playwright/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { ApiError } from '../../src/shared/api';
import * as adminApi from '../../src/admin/api';
import { acceptInvitation, AcceptPage, InvalidLink } from '../../src/admin/pages/AcceptPage';
import { LoginPage, signIn, WRONG } from '../../src/admin/pages/LoginPage';
import { resetWith, ResetPage } from '../../src/admin/pages/ResetPage';
import { createFirst, SETUP_CLOSED, SetupClosed, SetupPage } from '../../src/admin/pages/SetupPage';
import { AdminShell, AuthShell, NewPasswordForm, Notice, Working } from '../../src/admin/AdminShell';
import { deriveAuthKey, failure, KDF_ITERATIONS, loggedInAdmin, newPassword, passwordProblem } from '../../src/admin/auth/client';
import { installApiMock } from '../helpers/api';
import { all, labelled, named, parse, roles, text, type Markup } from './builder-markup';
import { block, blocks, edited, readPlan, section, testsOf } from './plan-read';
/**
 * Issue #229, Task 4.8. The admin pages of the setup, the sign-in, an invitation and a reset, as
 * tests/e2e/admin-pages.spec.ts finds them, read from the markup in Node, and what that spec cannot show on its
 * own: that `deriveAuthKey` is the helper's `authKey`; what each page asks of the server and with what, against the
 * test double (J.4); that one sentence answers an unknown address and a wrong password; where the token of a
 * one-time link and a password go, and that neither reaches a log, a store of the browser or an address.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.8: /;
const J2 = /^### J\.2 /;
const J3 = /^### J\.3 /;
const SPEC = 'tests/e2e/admin-pages.spec.ts';
const OWN = 'tests/unit/admin-pages.test.tsx';
const CLIENT = 'src/admin/auth/client.ts';
const ADMIN_API = 'src/admin/api.ts';
const SHARED_API = 'src/shared/api.ts';
/** The files Task 4.8 gives as blocks of the plan: the spec by the heading above it, the others by the line that names them. */
const HELD = [SPEC, OWN, CLIENT];
const ROUTES_FILE = 'src/server/routes/admin-auth.ts';
const ROUTER_FILE = 'src/server/router.ts';

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const lines = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !/from '\.\.\/helpers\/(vite|turnstile|fixture)'/.test(line));

/** The block of a section that gives `path`: the spec by the heading above it, the others by the line that names them. */
function blockOf(given: ReturnType<typeof blocks>, path: string) {
  return given.find((one) => (path === SPEC ? one.before === '- [ ] **Step 1: Write the failing test**' : one.before === `\`${path}\`:`));
}

/** What is wrong with the files Task 4.8 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: string[], files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const counts: Record<string, number> = {};
  for (const path of HELD) {
    const found = blockOf(given, path);
    if (!found) {
      wrong.push(`Task 4.8 gives no block that names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== lines(found.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) counts[path] = testsOf(found).length;
  }
  // The spec takes the helper through `library()` (K.3); the stub of the bot check and the suite's fixture (issue #340) need no library, so they are imported.
  const spec = blockOf(given, SPEC);
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    if (!spec.body.some((line) => line.includes('library<') && line.includes("'/tests/helpers/server.ts'"))) wrong.push(`${SPEC} does not take /tests/helpers/server.ts through \`library()\`.`);
  }
  // Step 3 says how many tests pass, and the block holds that many.
  const said = section(plan, TASK).lines.find((line) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.8 does not say how many tests it expects.');
  else {
    const expected = Number(said.match(/\d+/)![0]);
    if (expected !== counts[SPEC]) wrong.push(`Step 3 of Task 4.8 expects ${expected} tests, and the block of the plan holds ${counts[SPEC] ?? 0}.`);
  }
  const words = task.lines.join('\n');
  for (const path of [ADMIN_API, SHARED_API]) if (!words.includes(`\`${path}\``)) wrong.push(`Task 4.8 does not list ${path}.`);
  const rows = section(plan, J2).lines.filter((line) => line.startsWith('| `')).map((line) => line.slice(1, -1).split('|').map((cell) => cell.trim()));
  for (const route of ['GET /api/admin/needs-setup', 'POST /api/admin/team/link']) if (!rows.some((cells) => cells[0] === `\`${route}\``)) wrong.push(`J.2 has no row for ${route}.`);
  // The admin calls live on the shared `call` (J.3), which the block of the shared client has to export.
  const shared = block(plan, J3, /^The types the functions take and answer/);
  if (!shared.body.some((line) => line.includes('export async function call<T>('))) wrong.push('The block of src/shared/api.ts in J.3 does not export call, which src/admin/api.ts is written on.');
  return wrong;
}

/** The import line the plan first wrote at the top of its spec, which Playwright cannot read (K.3). */
const PLAN_FIRST_WROTE = "import { ADMIN, adminSession } from '../helpers/server';";

describe("the files of Task 4.8 are the plan's text", () => {
  it('say nothing wrong, read as they are', () => {
    expect(wrongIn(PLAN)).toEqual([]);
  });

  it('report a file that differs from its block', () => {
    for (const path of HELD) {
      const asFound = `${file(path)}\n// one line more\n`;
      expect(asFound, path).not.toBe(file(path));
      expect(wrongIn(PLAN, { [path]: asFound }), path).toEqual([expect.stringContaining(path)]);
    }
  });

  it('report the spec as the plan first wrote it, which imported the helper directly, and a Step 3 and a J.2 that lost something', () => {
    const asFound = edited(PLAN, [{ from: /^const \{ ADMIN, adminSession \} = await library/, to: PLAN_FIRST_WROTE }]);
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE)}`,
      `${SPEC} does not take /tests/helpers/server.ts through \`library()\`.`,
    ]);
    const task = section(PLAN, TASK);
    const at = task.at + task.lines.indexOf('Expected: PASS, 5 tests.');
    expect(at).toBeGreaterThan(0);
    const more = PLAN.slice();
    more[at] = 'Expected: PASS, 6 tests.';
    expect(more).not.toEqual(PLAN);
    expect(wrongIn(more)).toEqual([expect.stringContaining('Step 3 of Task 4.8 expects 6 tests')]);
    const noLink = edited(PLAN, [{ from: /^\| `POST \/api\/admin\/team\/link` \|/, to: '' }]);
    expect(wrongIn(noLink)).toEqual([expect.stringContaining('J.2 has no row for POST /api/admin/team/link.')]);
  });
});

// ---------- The browser's half of the sign-in ----------

/** The helper's `authKey`, as tests/helpers/server.ts computes it in Node. */
function authKey(email: string, password: string, salt: string, iterations: number): string {
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const stain = createHash('sha256').update(`${email.toLowerCase()}\n${salt}\n${iterations}`).digest();
  const mixed = Buffer.from(key.map((byte, i) => byte ^ stain[i % stain.length]!));
  return createHash('sha256').update(mixed).digest('base64');
}

describe('deriveAuthKey computes in the browser what authKey computes in the tests', () => {
  it('gives the same key for several addresses, passwords, salts and counts, as the base64 of 32 bytes', async () => {
    expect(KDF_ITERATIONS).toBe(600_000);
    for (const [email, password, salt, iterations] of [
      ['owner@example.com', 'correct horse battery staple', randomBytes(16).toString('base64'), KDF_ITERATIONS],
      ['New.Admin@Example.com', 'a long password for a new admin', 'qL7+z/X9pQ2mR4tW6yB8cA==', KDF_ITERATIONS],
      ['jo@example.com', '<b>&"quoted"', 'AAAAAAAAAAAAAAAAAAAAAA==', 310_001],
    ] as const) {
      const key = await deriveAuthKey(email, password, salt, iterations);
      expect(key).toBe(authKey(email, password, salt, iterations));
      expect(key).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    }
  });

  it('gives another key for another address, another password, another salt or another count', async () => {
    const one = await deriveAuthKey('owner@example.com', 'a password', 'salt-of-16-bytes!', KDF_ITERATIONS);
    expect(await deriveAuthKey('other@example.com', 'a password', 'salt-of-16-bytes!', KDF_ITERATIONS)).not.toBe(one);
    expect(await deriveAuthKey('owner@example.com', 'another password', 'salt-of-16-bytes!', KDF_ITERATIONS)).not.toBe(one);
    expect(await deriveAuthKey('owner@example.com', 'a password', 'another-salt-of-16', KDF_ITERATIONS)).not.toBe(one);
    expect(await deriveAuthKey('owner@example.com', 'a password', 'salt-of-16-bytes!', 310_002)).not.toBe(one);
  });

  it('says no, and sends nothing, when the browser cannot derive a key', async () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => real.getRandomValues(bytes as Uint8Array<ArrayBuffer>) });
    await expect(deriveAuthKey('owner@example.com', 'a password', 'salt-of-16-bytes!', KDF_ITERATIONS)).rejects.toThrow(/cannot/i);
    await expect(newPassword('owner@example.com', 'a password')).rejects.toThrow(/cannot/i);
    vi.stubGlobal('crypto', real);
    const made = await newPassword('owner@example.com', 'a password');
    expect(made.iterations).toBe(KDF_ITERATIONS);
    expect(made.salt).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(made.authKey).toBe(authKey('owner@example.com', 'a password', made.salt, KDF_ITERATIONS));
    expect(JSON.stringify(made)).not.toContain('a password');
  });

  it('a new password needs 12 characters, twice the same', () => {
    expect(passwordProblem('a long password', 'a long password')).toBe('');
    for (const bad of [passwordProblem('short', 'short'), passwordProblem('a long password', 'a long passwor'), passwordProblem('', ''), passwordProblem('   a long password   ', 'a long password')]) {
      expect(bad).toMatch(/\.$/);
    }
  });
});

// ---------- The pages, as the spec finds them ----------

const TOKEN = 'TOKEN_nobody-can-guess_0123456789_-';
const TYPED = '<b>Jo</b> & "friends"';
const page = (element: unknown): Markup => parse(render(element as never));
const headings = (root: Markup): string[] => all(root, (one) => one.name === 'h1').map((one) => text(one));
const buttons = (root: Markup): string[] => roles(root, 'button').map((one) => named(one));
const login = (): Markup => page(<LoginPage />);
const form = (): Markup => page(<NewPasswordForm button="Create my password" onSubmit={async () => 'done'} />);

describe('the pages, as tests/e2e/admin-pages.spec.ts finds them', () => {
  it('the login page asks for an email and a password, and for nothing else', () => {
    const root = login();
    expect(headings(root)).toEqual(['Sign in']);
    expect(labelled(root, 'Email')).toHaveLength(1);
    expect(labelled(root, 'Email')[0]!.attrs.type).toBe('email');
    expect(labelled(root, 'Password')).toHaveLength(1);
    expect(labelled(root, 'Password')[0]!.attrs.type).toBe('password');
    expect(buttons(root)).toEqual(['Log in']);
    expect(roles(root, 'alert')).toHaveLength(0);
    expect(roles(root, 'status').map((one) => text(one))).toEqual([]);
    expect(all(root, (one) => one.name === 'a').map((one) => one.attrs.href)).toEqual(['#main', '/']);
  });

  it('a new password is typed twice, and the word alone names two fields: the spec looks for the first by its whole label', () => {
    const root = form();
    expect(labelled(root, 'Password again')).toHaveLength(1);
    // As Playwright's getByLabel('Password') finds them: two fields, which is a strict-mode violation. So the spec asks for the whole label.
    expect(labelled(root, 'Password')).toHaveLength(2);
    expect(labelled(root, 'Password', true)).toHaveLength(1);
    expect(labelled(root, 'Password', true)[0]!.attrs.type).toBe('password');
    expect(buttons(root)).toEqual(['Create my password']);
    expect(roles(root, 'alert')).toHaveLength(0);
  });

  it('the accept and reset pages name their button, show the address as text, and keep the token out of their markup', () => {
    const accepted = page(<AcceptPage token={TOKEN} />);
    expect(text(accepted)).not.toContain(TOKEN);
    expect(text(accepted)).not.toContain(TOKEN.slice(0, 12));
    expect(buttons(accepted)).toEqual([]);
    const reset = page(<ResetPage token={TOKEN} />);
    expect(text(reset)).not.toContain(TOKEN);
    expect(buttons(page(<NewPasswordForm button="Save my new password" onSubmit={async () => 'done'} />))).toEqual(['Save my new password']);
  });

  it('a link that does not work says so, shows no field, and shows what it is told as text and never as markup', () => {
    const html = render(<InvalidLink notice={TYPED} />);
    // As preact-render-to-string writes it: "<" as an entity and the rest of the text as it was typed.
    expect(html).toContain('&lt;b>Jo&lt;/b> &amp; &quot;friends&quot;');
    expect(html).not.toContain('<b>');
    const root = parse(html);
    expect(headings(root)).toEqual(['This link does not work']);
    expect(labelled(root, 'Password')).toHaveLength(0);
    expect(text(root)).toMatch(/new link/i);
  });

  it('the setup page is closed once an account exists: it says so and asks for no key', () => {
    const closed = page(<SetupClosed />);
    expect(text(closed)).toMatch(/already set up/);
    expect(labelled(closed, 'Setup key')).toHaveLength(0);
    expect(SETUP_CLOSED).toMatch(/already set up/);
    const opening = page(<SetupPage />);
    expect(labelled(opening, 'Setup key')).toHaveLength(0);
  });

  it('the shell of the panel signs nobody in by itself, and offers the way out', () => {
    const root = page(<AdminShell>Nothing</AdminShell>);
    expect(headings(root)).toEqual([]);
    expect(buttons(root)).toEqual([]);
    expect(all(root, (one) => one.name === 'a').map((one) => one.attrs.href)).toEqual(['#main']);
    expect(text(page(<AuthShell>Sign in</AuthShell>))).toContain('Website Creator');
  });

  it('"Working…" is a status, and a refusal is one alert', () => {
    expect(text(page(<Working on />))).toBe('Working…');
    expect(roles(page(<Working on />), 'status')).toHaveLength(1);
    expect(roles(page(<Working on={false} />), 'status')).toHaveLength(0);
    expect(text(page(<Working on={false} />))).toBe('');
    const notice = page(<Notice text={WRONG} />);
    expect(roles(notice, 'alert')).toHaveLength(1);
    expect(text(notice)).toBe(WRONG);
    expect(roles(page(<Notice text="" />), 'alert')).toHaveLength(0);
  });
});

// ---------- What the pages ask of the server, against the test double ----------

/** A call the page made: its address and what it sent. */
type Call = { path: string; init: RequestInit };
/** The double of J.4, answering the calls of one browser context in place of the network, with the cookies an answer sets. */
async function withDouble(): Promise<Call[]> {
  let answer: (route: Route) => Promise<void> = async () => undefined;
  await installApiMock({ route: (_pattern: string, handler: (route: Route) => Promise<void>) => void (answer = handler) } as unknown as Page);
  const jar = new Map<string, string>();
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    calls.push({ path, init });
    const url = new URL(path, 'http://builder.test');
    const body = typeof init.body === 'string' ? init.body : null;
    let sent: { status: number; headers: Record<string, string>; body?: string } | undefined;    const request = {
      url: () => url.href,
      method: () => init.method ?? 'GET',
      postData: () => body,
      postDataBuffer: () => (body === null ? Buffer.alloc(0) : Buffer.from(body)),
      allHeaders: async () => ({ cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), 'sec-fetch-site': 'same-origin' }),
    };
    await answer({ request: () => request, fulfill: async (what: { status: number; headers: Record<string, string>; body?: string }) => void (sent = what) } as unknown as Route);
    const line = sent?.headers?.['set-cookie'];
    if (line) for (const part of [line]) {
      const [pair, ...attributes] = part.split(';');
      const at = pair!.indexOf('=');
      if (attributes.some((one) => /max-age=0/i.test(one))) jar.delete(pair!.slice(0, at).trim());
      else jar.set(pair!.slice(0, at).trim(), pair!.slice(at + 1).trim());
    }
    return new Response(sent?.body ?? '', { status: sent?.status ?? 500, headers: { 'content-type': 'application/json' } });
  });
  return calls;
}
const tokenOf = async (): Promise<string> => 'XXXX.DUMMY.TOKEN.XXXX';
const bodies = (calls: Call[]): string[] => calls.map((one) => String(one.init.body ?? ''));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('what the pages ask of the server, against the test double', () => {
  it('a wrong password and an unknown address get one sentence, and one request holds the key and never the password', async () => {
    const calls = await withDouble();
    await adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', ...await newPassword('owner@example.com', 'correct horse battery staple') });
    calls.length = 0;
    expect(await signIn({ email: 'owner@example.com', password: 'not the password', token: tokenOf })).toEqual({ notice: WRONG });
    expect(await signIn({ email: 'nobody@example.com', password: 'correct horse battery staple', token: tokenOf })).toEqual({ notice: WRONG });
    expect(WRONG).toBe('That email and password do not match.');
    expect(calls.map((one) => one.path)).toEqual(['/api/admin/login-params?email=owner%40example.com', '/api/admin/login', '/api/admin/login-params?email=nobody%40example.com', '/api/admin/login']);
    for (const body of bodies(calls)) {
      expect(body).not.toContain('not the password');
      expect(body).not.toContain('correct horse battery staple');
    }
    expect(JSON.parse(bodies(calls)[1]!)).toEqual({ email: 'owner@example.com', authKey: expect.stringMatching(/^[A-Za-z0-9+/]{43}=$/), turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' });
  });

  it('the right password signs in, and the session is then the one the server knows', async () => {
    const calls = await withDouble();
    await adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', ...await newPassword('owner@example.com', 'correct horse battery staple') });
    // The setup signs the first administrator in, here as on the server. Out first, to see the sign-in alone.
    await adminApi.logout();
    expect(await loggedInAdmin()).toBeNull();
    expect(await signIn({ email: 'Owner@Example.com', password: 'correct horse battery staple', token: tokenOf })).toBe('signed-in');
    expect(await loggedInAdmin()).toEqual({ id: expect.any(String), email: 'owner@example.com' });
    await adminApi.logout();
    expect(await loggedInAdmin()).toBeNull();
    const paths = calls.map((one) => one.path);
    expect(paths.filter((one) => one.startsWith('/api/admin/login'))).toEqual(['/api/admin/login-params?email=Owner%40Example.com', '/api/admin/login']);
    expect(paths.filter((one) => one === '/api/admin/logout')).toHaveLength(2);
    // Nothing else is asked of the server by a sign-in and a sign-out: no design, no team.
    expect(paths.every((one) => /\/api\/admin\/(login|logout|session|setup)/.test(one))).toBe(true);
  });

  it('the first administrator is set up with the key, the address and the key of a new password, and never the password', async () => {
    const calls = await withDouble();
    expect(await adminApi.needsSetup()).toEqual({ ok: true, setup: true });
    expect(await createFirst({ setupKey: 'test-setup-key', email: 'owner@example.com', password: 'correct horse battery staple' })).toBe('signed-in');
    expect(await adminApi.needsSetup()).toEqual({ ok: true, setup: false });
    expect(calls.map((one) => one.path)).toEqual(['/api/admin/needs-setup', '/api/admin/setup', '/api/admin/needs-setup']);
    const body = JSON.parse(bodies(calls)[1]!) as Record<string, unknown>;
    expect(body).toEqual({ setupKey: 'test-setup-key', email: 'owner@example.com', salt: expect.any(String), iterations: KDF_ITERATIONS, authKey: expect.stringMatching(/^[A-Za-z0-9+/]{43}=$/) });
    for (const sent of bodies(calls)) expect(sent).not.toContain('correct horse battery staple');
  });

  it('an invitation is asked for its address first, then redeemed with that address: the token goes to those two calls alone', async () => {
    const calls = await withDouble();
    await adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', ...await newPassword('owner@example.com', 'correct horse battery staple') });
    const invited = await adminApi.invite('new-admin@example.com');
    const token = new URL(invited.url, 'http://builder.test').searchParams.get('token')!;
    calls.length = 0;
    const forget = (): void => undefined;
    expect(await acceptInvitation(token, 'a long password for a new admin', forget)).toBe('signed-in');
    expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/accept']);
    expect(JSON.parse(bodies(calls)[0]!)).toEqual({ token });
    expect(JSON.parse(bodies(calls)[1]!)).toEqual({ token, email: 'new-admin@example.com', salt: expect.any(String), iterations: KDF_ITERATIONS, authKey: authKey('new-admin@example.com', 'a long password for a new admin', (JSON.parse(bodies(calls)[1]!) as { salt: string }).salt, KDF_ITERATIONS) });
    expect(await loggedInAdmin()).toEqual({ id: expect.any(String), email: 'new-admin@example.com' });
    // The link works once.
    expect(await acceptInvitation(token, 'another long password', forget)).toEqual({ notice: expect.stringMatching(/\.$/), spent: true });
  });

  it('a reset link is asked for its address, then redeemed with it: it signs nobody in', async () => {
    const calls = await withDouble();
    const first = await adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', ...await newPassword('owner@example.com', 'correct horse battery staple') });
    const link = await adminApi.resetLink(first.admin.id);
    const token = new URL(link.url, 'http://builder.test').searchParams.get('token')!;
    calls.length = 0;
    expect(await resetWith(token, 'a long new password', () => undefined)).toBe('reset');
    expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/reset']);
    expect(JSON.parse(bodies(calls)[1]!)).toMatchObject({ token, iterations: KDF_ITERATIONS });
    expect(JSON.parse(bodies(calls)[1]!)).not.toHaveProperty('email');
    expect(await loggedInAdmin()).toBeNull();
    expect(await signIn({ email: 'owner@example.com', password: 'a long new password', token: tokenOf })).toBe('signed-in');
  });

  it('a link that is not one is refused before anything is derived, and the token leaves the page', async () => {
    const calls = await withDouble();
    const forget = vi.fn();
    expect(await acceptInvitation('not-a-link', 'a long password for a new admin', forget)).toEqual({ notice: expect.stringMatching(/\.$/), spent: true });
    expect(await resetWith('not-a-link', 'a long password', forget)).toEqual({ notice: expect.stringMatching(/\.$/), spent: true });
    expect(calls.map((one) => one.path)).toEqual(['/api/admin/team/link', '/api/admin/team/link']);
    expect(forget).toHaveBeenCalledTimes(2);
    // An address with no token is not a link at all: the server is not asked.
    calls.length = 0;
    await resetWith('', 'a long password', forget);
    expect(calls).toEqual([]);
  });

  it('says one sentence of the page’s own for any other way the server answered', () => {
    const SERVER = 'The server wrote this.';
    for (const error of [new ApiError(429, 'too-many', { message: SERVER }), new ApiError(503, 'not-configured', { message: SERVER }), new ApiError(403, 'bot'), new ApiError(400, 'invalid-token', { message: SERVER }), new ApiError(409, 'already-admin', { message: SERVER }), new ApiError(400, 'wrong-setup-key', { message: SERVER }), new TypeError('Failed to fetch')]) {
      const said = failure(error);
      expect(said).toMatch(/\.$/);
      expect(said).not.toContain(SERVER);
      expect(said).not.toContain(TOKEN);
      expect(said.toLowerCase()).not.toContain('password do not match');
    }
    expect(failure(new ApiError(429, 'too-many'))).toMatch(/minute/);
    expect(failure(new ApiError(403, 'bot'))).toMatch(/bot check/i);
    expect(failure(new ApiError(409, 'already-admin'))).toMatch(/exists/i);
    expect(failure(new ApiError(400, 'wrong-key'))).toMatch(/setup key/i);
    expect(failure(new ApiError(500, 'server-error'))).toMatch(/\.$/);
  });
});

describe('where the token of a one-time link and a password go', () => {
  /** Every source file under a folder of the project, by path from the root. */
  const sources = (folder: string): Record<string, string> => {
    const out: Record<string, string> = {};
    const walk = (at: string): void => {
      for (const entry of readdirSync(join(ROOT, at), { withFileTypes: true })) {
        const path = `${at}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name)) out[path] = readFileSync(join(ROOT, path), 'utf8');
      }
    };
    walk(folder);
    return out;
  };

  it('nothing under src/admin writes a log, a store of the browser, a request of its own or markup', () => {
    const files = sources('src/admin');
    expect(Object.keys(files).sort()).toEqual(['src/admin/AdminShell.tsx', 'src/admin/Conversation.tsx', 'src/admin/DownloadButton.tsx', 'src/admin/InboxTable.tsx', 'src/admin/PhotosPanel.tsx', 'src/admin/StatusBadge.tsx', 'src/admin/SummaryPanel.tsx', 'src/admin/VersionList.tsx', 'src/admin/api.ts', 'src/admin/auth/client.ts', 'src/admin/download/build.ts', 'src/admin/download/og.ts', 'src/admin/download/renditions.ts', 'src/admin/pages/AcceptPage.tsx', 'src/admin/pages/DashboardPage.tsx', 'src/admin/pages/DemoPage.tsx', 'src/admin/pages/DesignPage.tsx', 'src/admin/pages/EditDesignPage.tsx', 'src/admin/pages/LoginPage.tsx', 'src/admin/pages/ResetPage.tsx', 'src/admin/pages/SetupPage.tsx', 'src/admin/pages/TeamPage.tsx']);
    for (const [name, source] of Object.entries(files)) {
      for (const forbidden of ['console.', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', '.postMessage(', 'fetch(', 'dangerouslySetInnerHTML', 'innerHTML', 'eval(']) {
        expect(source, `${name} holds "${forbidden}"`).not.toContain(forbidden);
      }
    }
    // The plan’s client alone speaks to the server, on the shared `call`.
    expect(files[ADMIN_API]).toContain("from '../shared/api'");
    expect(file(SHARED_API)).toContain('export async function call<T>(');
    for (const name of Object.keys(files).filter((one) => one !== ADMIN_API)) expect(files[name], `${name} calls fetch`).not.toContain('= fetch');
  });

  it('the admin calls are the ones J.3 names, each on the shared call, and each goes to this site alone', async () => {
    const named_ = /export (?:const|function) (\w+)/g;
    const names = [...file(ADMIN_API).matchAll(named_)].map((one) => one[1]);
    const said = section(PLAN, J3).lines.find((line) => line.startsWith('The admin calls live in'));
    const listed = [...said!.matchAll(/`(\w+)`/g)].map((one) => one[1]).filter((one) => one !== 'src/admin/api.ts' && one !== 'call');
    for (const name of listed) expect(names, `J.3 names ${name}`).toContain(name);
    expect(names).toContain('link');
    // Every route from the team on needs a session: the first administrator gives the context one.
    const calls = await withDouble();
    await adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', ...await newPassword('owner@example.com', 'correct horse battery staple') });
    calls.length = 0;
    // The double holds no design here and answers 404: what matters is where each call went, and how.
    const quiet = (call: Promise<unknown>): Promise<unknown> => call.catch(() => undefined);
    await quiet(adminApi.overview());
    await quiet(adminApi.listDesigns({ status: 'new', q: "o'brien", page: 2 }));
    await quiet(adminApi.getAdminDesign('a/b', 3));
    await quiet(adminApi.patchDesign('d1', { status: 'in_review', paidStatus: 'deposit' }));
    await quiet(adminApi.saveAdminContent('d1', { design: {} as never, content: {} as never, note: 'A note.' }));
    await quiet(adminApi.postAdminMessage('d1', { body: 'Hello', visibility: 'internal' }));
    await quiet(adminApi.recordDownload('d1', 2));
    await quiet(adminApi.setDisabled('a1', true));
    expect(calls.map((one) => one.path)).toEqual([
      '/api/admin/overview',
      '/api/admin/designs?status=new&q=o%27brien&page=2',
      '/api/admin/designs/a%2Fb?version=3',
      '/api/admin/designs/d1',
      '/api/admin/designs/d1/content',
      '/api/admin/designs/d1/messages',
      '/api/admin/designs/d1/downloads',
      '/api/admin/team/a1',
    ]);
    expect(calls.map((one) => one.init.method)).toEqual(['GET', 'GET', 'GET', 'PATCH', 'PUT', 'POST', 'POST', 'PATCH']);
    for (const one of calls) expect(one.path.startsWith('/')).toBe(true);
  });

  it('the routes Task 4.8 adds are registered, and sealed behind the session secret like every admin route', () => {
    const routes = file(ROUTER_FILE);
    expect(routes).toContain("route('GET', '/api/admin/needs-setup', needsSetup);");
    expect(routes).toContain("route('POST', '/api/admin/team/link', link, { maxBytes: AUTH_BODY_LIMIT });");
    // Like every admin route, they answer 503 while no session secret is set, and 403 from another site on any method.
    expect(routes).toContain("if (found.path.startsWith('/api/admin/')) {");
    expect(routes).toContain("error(503, 'not-configured')");
    expect(routes).toContain("error(403, 'cross-origin')");
    expect(file(ROUTES_FILE)).not.toContain('console.');
  });
});
