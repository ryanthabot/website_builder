import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { createSession } from '../../src/server/auth/sessions';
import { KDF_COUNTS, KDF_ITERATIONS, passwordHash } from '../../src/server/auth/passwords';
import { SERVER_COOKIES } from '../../src/shared/cookies';
import { SECURITY_HEADERS, tokenHash } from '../../src/server/security';
import { api, type Answer, closeTheNetwork, loadModule, loadSpec, LOCAL_SESSION_SECRET, localEnv, mutated, ORIGIN, runSpec, type RequestOfPlaywright, type Routes, type SpecTest } from './server-local';
import { blocks, edited, prose, readPlan, section, table, testsOf, type Block, type Plan } from './plan-read';

/**
 * Issue #211, Task 4.6. The sign-in of the admin panel, proven without Playwright, as Task 4.3's are
 * (`tests/unit/server-designs.test.ts` says how): the plan's spec against the real Worker, with the database in memory
 * and `fetch` replaced by a guard that throws. CI runs the spec against the real dev server.
 *
 * What is run: the code of `tests/e2e/api/admin-auth.spec.ts` and of its helper, as the repository has them, in the
 * order of the file on one store. And the files Task 4.6 gives are read against the plan, line for line. Each refusal
 * is proven to fail without the check that makes it. And what the spec cannot is proven: that an unknown email and a
 * wrong password get the same answer, that a link works once (one after the other, and two that cross), that setup is
 * closed once an account exists whatever key is sent, that every admin route answers 503 without a secret, every
 * answer's headers, that no hostile body gets a 500, the rate limit of each route, what is stored (a hash, never a
 * password, a key or a token) and what the log says (nothing).
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.6: /;
const J2 = /^### J\.2 /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/api/admin-auth.spec.ts';
const UNIT = 'tests/unit/auth.test.ts';
const OWN = 'tests/unit/server-auth.test.ts';
const COOKIES = 'src/shared/cookies.ts';
/** The files Task 4.6 gives as blocks of the plan: this file, the spec and the unit test by the line above them, the list of cookies by its first line. */
const HELD = [SPEC, UNIT, COOKIES, OWN];
const ROUTES_FILE = 'src/server/routes/admin-auth.ts';
const ROUTER_FILE = 'src/server/router.ts';
const SESSIONS_FILE = 'src/server/auth/sessions.ts';
const LINKS_FILE = 'src/server/auth/one-time.ts';
const AUTH_FILE = 'src/server/auth/index.ts';
const WAY_IN_FILE = 'src/server/auth/way-in.ts';
/** The stamp's rule, as a test reads it from the real module or from a copy with a part taken out. */
type WayIn = Pick<typeof import('../../src/server/auth/way-in'), 'restamp' | 'WAY_IN'>;
/** The routes of Task 4.6, by the name of their handler, as J.2 writes them. */
const OWN_ROUTES: Routes = {
  loginParams: 'GET /api/admin/login-params?email=',
  login: 'POST /api/admin/login',
  logout: 'POST /api/admin/logout',
  session: 'GET /api/admin/session',
  setup: 'POST /api/admin/setup',
  acceptInvite: 'POST /api/admin/team/accept',
  resetPassword: 'POST /api/admin/team/reset',
  team: 'GET /api/admin/team',
  invite: 'POST /api/admin/team/invites',
  resetLink: 'POST /api/admin/team/:adminId/reset-links',
  setDisabled: 'PATCH /api/admin/team/:adminId',
};
/** The patterns the dispatcher of a mutation run matches a path against. */
const PATTERNS: Routes = { ...OWN_ROUTES, loginParams: 'GET /api/admin/login-params' };

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../../helpers/vite';"));

/** The block of a section that gives `path`: by the line above it, or by its first line for the one the plan opens with the file's name. */
function blockOf(given: Block[], path: string): Block | undefined {
  if (path === COOKIES) return given.find((one) => one.body[0] === `// ${COOKIES}`);
  return given.find((one) => one.before === `\`${path}\`:`);
}

/** What is wrong with the files Task 4.6 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const counts: Record<string, number> = {};
  for (const path of HELD) {
    const found = blockOf(given, path);
    if (!found) {
      wrong.push(`Task 4.6 gives no block that names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC || path === UNIT) counts[path] = testsOf(found).length;
  }
  // The spec takes the helper through `library()` (K.3), runs its tests in order, and on one project: the two
  // end-to-end projects share one database, and it has one first administrator.
  const spec = blockOf(given, SPEC);
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    if (!spec.body.some((line) => line.includes('library<') && line.includes(`'/${HELPERS}'`))) wrong.push(`${SPEC} does not take /${HELPERS} through \`library()\`.`);
    if (!spec.body.includes("test.describe.configure({ mode: 'serial' });")) wrong.push(`${SPEC} does not run its tests in order, and each depends on the one before it.`);
    if (!spec.body.some((line) => line.trim().startsWith('test.skip(') && line.includes('({ isMobile }) => isMobile === true'))) wrong.push(`${SPEC} does not keep to the desktop project, and its first test needs a database with no administrator.`);
  }
  // Step 3 says how many tests pass, and the blocks hold that many: the unit test's, then the spec's.
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests? and \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.6 does not say how many tests it expects.');
  else {
    const [ofTheUnit = 0, ofTheSpec = 0] = [...said.text.matchAll(/\d+/g)].map((one) => Number(one[0]));
    if (ofTheUnit !== counts[UNIT] || ofTheSpec !== counts[SPEC]) {
      wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.6 expects ${ofTheUnit} tests and ${ofTheSpec} tests, and the blocks of the plan hold ${counts[UNIT] ?? 0} and ${counts[SPEC] ?? 0}.`);
    }
  }
  // The task says what the cookie is and how long a link lasts; J.2 says what the routes answer.
  const words = prose(task).map(({ text: line }) => line).join('\n');
  if (!words.includes('`HttpOnly; Secure; SameSite=Strict; Path=/`')) wrong.push('Task 4.6 does not say the attributes of the session cookie.');
  if (!words.includes('An invitation lasts 24 hours and a reset 15 minutes')) wrong.push('Task 4.6 does not say how long an invitation and a reset last.');
  const rows = table(section(plan, J2), /^\| Method and path \| Body \|/);
  const rowOf = (route: string): string => rows.find((cells) => cells[0] === `\`${route}\``)?.join(' ') ?? '';
  for (const route of Object.values(OWN_ROUTES)) if (!rowOf(route)) wrong.push(`J.2 has no row for ${route}.`);
  if (!rowOf('POST /api/admin/login').includes('wrong-credentials')) wrong.push("J.2's row for POST /api/admin/login does not name wrong-credentials.");
  if (!rowOf('POST /api/admin/setup').includes('already-set-up')) wrong.push("J.2's row for POST /api/admin/setup does not name already-set-up.");
  if (!rowOf('POST /api/admin/team/reset').includes('`{ ok, email }`')) wrong.push("J.2's row for POST /api/admin/team/reset does not say that it answers the administrator's address.");
  // Issue #309: J.2 says of the two routes that make a link that they answer `expiresAt` (item 8), and Task 4.6 names the session cookie over HTTPS (item 3).
  if (!rowOf('POST /api/admin/team/invites').includes('`{ ok, url, expiresAt, sent }`')) wrong.push("J.2's row for POST /api/admin/team/invites does not say that it answers expiresAt.");
  if (!rowOf('POST /api/admin/team/:adminId/reset-links').includes('`{ ok, url, expiresAt }`')) wrong.push("J.2's row for POST /api/admin/team/:adminId/reset-links does not say that it answers expiresAt.");
  if (!words.includes('`__Host-wc_session`')) wrong.push('Task 4.6 does not say the name of the session cookie over HTTPS.');
  if (!prose(section(plan, J2)).some(({ text: line }) => line.includes('503 `not-configured`'))) wrong.push('J.2 does not say that every admin route answers 503 not-configured with no SESSION_SECRET.');
  return wrong;
}

/** The import line the plan first wrote at the top of its spec, which Playwright cannot read (K.3). */
const PLAN_FIRST_WROTE = "import { ADMIN, DUMMY, ITERATIONS, authKey, testKey } from '../../helpers/server';";

describe("the files of Task 4.6 are the plan's text", () => {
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

  it('report the spec as the plan first wrote it, which imported the helper directly', () => {
    const asFound = edited(PLAN, [
      // A pattern, so that it names the line of the spec's block and not the line of this file, which is a block too.
      { from: /^const \{ ADMIN, DUMMY, ITERATIONS, authKey, testKey \} = await library/, to: PLAN_FIRST_WROTE },
    ]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE)}`,
      `${SPEC} does not take /${HELPERS} through \`library()\`.`,
    ]);
  });

  it('report a spec that runs its tests in any order, or on both projects', () => {
    const inAnyOrder = edited(PLAN, [{ from: /^test\.describe\.configure\(\{ mode: 'serial' \}\);$/, to: '' }]);
    expect(inAnyOrder).not.toEqual(PLAN);
    expect(wrongIn(inAnyOrder)).toEqual([`${SPEC} is not the block of the plan that gives it, line for line.`, `${SPEC} does not run its tests in order, and each depends on the one before it.`]);
    const anywhere = edited(PLAN, [{ from: /^test\.skip\(/, to: (line) => line.replace('isMobile === true', 'false') }]);
    expect(anywhere).not.toEqual(PLAN);
    expect(wrongIn(anywhere)).toEqual([`${SPEC} is not the block of the plan that gives it, line for line.`, `${SPEC} does not keep to the desktop project, and its first test needs a database with no administrator.`]);
    const inverted = edited(PLAN, [{ from: /^test\.skip\(/, to: (line) => line.replace('isMobile === true', 'isMobile !== true') }]);
    expect(inverted).not.toEqual(PLAN);
    expect(wrongIn(inverted)).toEqual([expect.stringContaining('is not the block of the plan'), expect.stringContaining('does not keep to the desktop project')]);
  });

  it('report a Step 3 that expects other numbers, and a J.2 that loses a code', () => {
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests? and \d+ tests?\./.test(line))!;
    const counted = [...said.text.matchAll(/\d+/g)].map((one) => Number(one[0]));
    const other = PLAN.slice();
    other[said.line - 1] = said.text.replace(`${counted[1]} tests`, `${counted[1]! + 1} tests`);
    expect(other).not.toEqual(PLAN);
    expect(wrongIn(other)).toEqual([expect.stringContaining(`Step 3 of Task 4.6 expects ${counted[0]} tests and ${counted[1]! + 1} tests`)]);
    const silent = edited(PLAN, [{ from: /^\| `POST \/api\/admin\/setup` \|/, to: (line) => line.replace('`already-set-up`', 'closed') }]);
    expect(silent).not.toEqual(PLAN);
    expect(wrongIn(silent)).toEqual(["J.2's row for POST /api/admin/setup does not name already-set-up."]);
  });
});

// ---------- The spec and its helper, as a builder loads them ----------

type Helpers = { ADMIN: { email: string; password: string }; ITERATIONS: number; DUMMY: string; authKey: (email: string, password: string, salt: string, iterations: number) => string };
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as Helpers;
const spec = await loadSpec(SPEC, { '/tests/helpers/server.ts': helpers }, { 'node:crypto': await import('node:crypto') });
const { ADMIN, DUMMY, ITERATIONS, authKey } = helpers;

type Store = ReturnType<typeof localEnv>['store'];
type SignedIn = { env: Env; store: Store; request: RequestOfPlaywright };
const keyOf = (name: string): Record<string, string> => ({ 'x-test-rate-key': `auth-${name}` });
const one = (): string => `${Math.random()}`;
/** What a browser sends for a new password: the salt it drew, the count of iterations, and the key it derived. */
const credentials = (email: string, password: string, salt = randomBytes(16).toString('base64')) => ({ salt, iterations: ITERATIONS, authKey: authKey(email, password, salt, ITERATIONS) });
/** A sign-in as a browser makes one: it asks for the salt first. */
async function loginAs(request: RequestOfPlaywright, email: string, password: string): Promise<Answer> {
  const params = (await (await request.get(`/api/admin/login-params?email=${encodeURIComponent(email)}`, { headers: keyOf(`params-${one()}`) })).json()) as { salt: string; iterations: number };
  return request.post('/api/admin/login', { data: { email, authKey: authKey(email, password, params.salt, params.iterations), turnstileToken: DUMMY }, headers: keyOf(`login-${one()}`) });
}
const setup = (request: RequestOfPlaywright, email = ADMIN.email, key = 'local-setup-key') =>
  request.post('/api/admin/setup', { data: { setupKey: key, email, ...credentials(email, ADMIN.password) }, headers: keyOf(`setup-${one()}`) });
/** A store with the first administrator made, and a request signed in as them. */
async function asAdmin(over: Record<string, unknown> = {}): Promise<SignedIn> {
  const { env, store } = localEnv(over);
  const request = api(worker.fetch!, env);
  expect((await setup(request)).status()).toBe(201);
  expect((await loginAs(request, ADMIN.email, ADMIN.password)).status()).toBe(200);
  return { env, store, request };
}
/** The token of the link an answer gives. */
const tokenOf = async (res: Answer): Promise<string> => new URL(((await res.json()) as { url: string }).url).searchParams.get('token')!;
/** A request straight to the Worker at `origin`, with the headers a test chooses and no cookie unless it says so. */
const directTo = (origin: string, env: Env, method: string, path: string, options: { headers?: Record<string, string>; data?: unknown; cookie?: string } = {}): Promise<Response> =>
  worker.fetch!(
    new Request(`${origin}${path}`, {
      method,
      headers: { ...(options.data === undefined ? {} : { 'content-type': 'application/json' }), ...(options.cookie ? { cookie: options.cookie } : {}), ...options.headers },
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    }) as Parameters<NonNullable<typeof worker.fetch>>[0],
    env,
    { waitUntil() {} } as never,
  );
/** A request straight to the Worker, at the test's own address. */
const direct = (env: Env, method: string, path: string, options: { headers?: Record<string, string>; data?: unknown; cookie?: string } = {}): Promise<Response> => directTo(ORIGIN, env, method, path, options);

describe('the end-to-end spec of Task 4.6, run against the Worker in Node', () => {
  it('holds the five tests the plan states, each on `request` alone, and they pass in the order of the file on one store', async () => {
    expect(spec).toHaveLength(5);
    expect(spec.filter((one) => !one.fixtures.every((name) => name === 'request'))).toEqual([]);
    const run = await runSpec(worker, spec, { oneEnv: localEnv().env });
    expect(run.said).toEqual([]);
    expect(run.failed).toEqual([]);
  });

  it('could not pass as the plan first wrote it: its first test made another address, and its third signs in as ADMIN', async () => {
    const request = api(worker.fetch!, localEnv().env);
    // The plan's first test, as it first wrote it: an address drawn by chance.
    const other = `first-${randomBytes(4).toString('hex')}@example.com`;
    expect((await setup(request, other)).status()).toBe(201);
    // The third test signs in as ADMIN, who was never made; and setup is closed, so nothing can make that account.
    expect((await loginAs(request, ADMIN.email, ADMIN.password)).status()).toBe(401);
    expect((await setup(request)).status()).toBe(409);
  });
});

// ---------- Each refusal is made by its check ----------

/** Tests of what the spec cannot, each on a store of its own, as a mutation run sends them to the copy of the routes. */
const PROOFS: SpecTest[] = [
  {
    title: 'the routes that need a session answer 401 to a request without one, and set no cookie',
    fixtures: ['request'],
    run: async ({ request }) => {
      const sent = request as RequestOfPlaywright;
      expect((await setup(sent)).status()).toBe(201);
      // Signed out, the context holds no cookie.
      expect((await sent.post('/api/admin/logout')).status()).toBe(200);
      for (const send of [
        () => sent.get('/api/admin/team'),
        () => sent.post('/api/admin/team/invites', { data: { email: 'someone@example.com' }, headers: keyOf('bare-invite') }),
        () => sent.post('/api/admin/team/not-an-admin/reset-links', { headers: keyOf('bare-reset-link') }),
        () => sent.patch('/api/admin/team/not-an-admin', { data: { disabled: true }, headers: keyOf('bare-patch') }),
        // A cookie that was never signed is no session either.
        () => sent.get('/api/admin/team', { headers: { cookie: 'wc_session=not-a-session' } }),
      ]) {
        const res = await send();
        expect(res.status(), await res.text()).toBe(401);
        expect(await res.json()).toEqual({ ok: false, error: 'unauthorized' });
        expect(res.headers()['set-cookie']).toBeUndefined();
      }
    },
  },
  {
    title: 'a sign-in without its bot token is refused',
    fixtures: ['request'],
    run: async ({ request }) => {
      const sent = request as RequestOfPlaywright;
      expect((await setup(sent)).status()).toBe(201);
      const { salt, iterations } = (await (await sent.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`)).json()) as { salt: string; iterations: number };
      const res = await sent.post('/api/admin/login', { data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, salt, iterations), turnstileToken: '' }, headers: keyOf('no-bot') });
      expect(res.status(), await res.text()).toBe(403);
      expect(await res.json()).toEqual({ ok: false, error: 'bot' });
      expect(res.headers()['set-cookie']).toBeUndefined();
    },
  },
  {
    title: 'login-params answers a salt of the same shape for an address with no account, and a count that says nothing',
    fixtures: ['request'],
    run: async ({ request }) => {
      const sent = request as RequestOfPlaywright;
      expect((await setup(sent)).status()).toBe(201);
      const params = async (email: string): Promise<{ salt: string; iterations: number }> =>
        (await (await sent.get(`/api/admin/login-params?email=${encodeURIComponent(email)}`, { headers: keyOf(`shape-${one()}`) })).json()) as { salt: string; iterations: number };
      const known = await params(ADMIN.email);
      const unknown = await params('nobody@example.com');
      // The same names, a salt of the same length and shape, and a count the server stores: one of the two that rows hold (issue #309).
      expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort());
      expect(unknown.salt.length).toBe(known.salt.length);
      expect(unknown.salt).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
      expect(known.iterations).toBe(KDF_ITERATIONS);
      expect(KDF_COUNTS).toContain(unknown.iterations);
      // And never the administrator's own salt.
      expect(unknown.salt).not.toBe(known.salt);
      // The count alone says nowhere whether there is an administrator: addresses with no account are answered both counts, by the address.
      const counts = new Set<number>();
      for (let at = 0; at < 40; at++) counts.add((await params(`nobody-${at}@example.com`)).iterations);
      expect([...counts].sort()).toEqual([...KDF_COUNTS].sort());
      // And always the same one to the same address, so that asking again tells nothing more.
      expect((await params('nobody@example.com')).iterations).toBe(unknown.iterations);
    },
  },
  {
    title: 'login-params is counted as the sign-in is: five a minute for an address, and the sixth is refused',
    fixtures: ['request'],
    run: async ({ request }) => {
      const sent = request as RequestOfPlaywright;
      expect((await setup(sent)).status()).toBe(201);
      const address = { 'cf-connecting-ip': '203.0.113.11' };
      const codes: number[] = [];
      for (let at = 0; at < 6; at++) codes.push((await sent.get('/api/admin/login-params?email=nobody@example.com', { headers: address })).status());
      expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
      const sixth = await sent.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, { headers: address });
      expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
      // Counted apart: the other reads are not counted (the setup signed this request in, so the team list still answers), and the sign-in itself from the same address still goes through.
      expect((await sent.get('/api/admin/team', { headers: address })).status()).toBe(200);
      const { salt, iterations } = (await (await sent.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, { headers: keyOf('counted-params') })).json()) as { salt: string; iterations: number };
      expect((await sent.post('/api/admin/login', { data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, salt, iterations), turnstileToken: DUMMY }, headers: address })).status()).toBe(200);
    },
  },
  {
    title: 'an administrator cannot disable themselves',
    fixtures: ['request'],
    run: async ({ request }) => {
      const sent = request as RequestOfPlaywright;
      expect((await setup(sent)).status()).toBe(201);
      const { admin } = (await (await loginAs(sent, ADMIN.email, ADMIN.password)).json()) as { admin: { id: string } };
      const res = await sent.patch(`/api/admin/team/${admin.id}`, { data: { disabled: true } });
      expect(res.status(), await res.text()).toBe(400);
    },
  },
];
const proofAbout = (...words: string[]): string[] => PROOFS.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));

type Fault = { what: string; edit: (source: string) => string; fails: string[] };
/** The tests of the spec whose title holds one of these, in the order of the spec. */
const testsAbout = (...words: string[]): string[] => spec.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));

const FAULTS: Fault[] = [
  {
    what: 'the verification of the key is taken out of the sign-in',
    edit: (source) => source.replace('const ok = verifyPassword(admin?.auth_hash ?? NOBODY, key);', 'const ok = true;'),
    fails: testsAbout('refused the same way'),
  },
  {
    what: 'a disabled administrator is no longer refused by the sign-in',
    edit: (source) => source.replace('admin.disabled_at !== null', 'false'),
    fails: testsAbout('a disabled admin cannot log in'),
  },
  {
    what: 'the rate limit of the sign-in is taken out',
    edit: (source) => source.replaceAll("await limited(request, env, 'login');", ''),
    fails: testsAbout('too many attempts'),
  },
  {
    what: 'the bot check is taken out of the sign-in',
    edit: (source) => source.replaceAll('await human(request, env, body.turnstileToken);', ''),
    fails: proofAbout('bot token'),
  },
  {
    what: 'the key of the setup is no longer compared',
    edit: (source) => source.replace('!timingSafeEqual(key, body.setupKey)', 'false'),
    fails: testsAbout('the first admin needs the setup key'),
  },
  {
    what: 'the setup no longer closes once an administrator exists',
    edit: (source) => source.replaceAll('throw closed();', 'void 0;'),
    fails: testsAbout('the first admin needs the setup key'),
  },
  {
    what: 'login-params gives no salt to an address that has no account',
    edit: (source) => source.replace(': drawn.salt', ": ''"),
    fails: proofAbout('same shape'),
  },
  {
    what: 'an address that has no account is answered one count alone, the page\'s',
    edit: (source) => source.replace(': drawn.iterations', ': KDF_ITERATIONS').replace("import { db } from '../db';", "import { KDF_ITERATIONS } from '../auth';\nimport { db } from '../db';"),
    fails: proofAbout('same shape'),
  },
  {
    what: 'the count of login-params is taken out',
    edit: (source) => source.replace("await limited(request, env, 'login-params');", ''),
    fails: proofAbout('login-params is counted'),
  },
  {
    what: 'a route that needs a session no longer asks for one',
    edit: (source) => source.replaceAll("if (!me) throw new Refusal(401, 'unauthorized');", ''),
    fails: [...testsAbout('visible once'), ...proofAbout('need a session')],
  },
  {
    what: 'an administrator can disable themselves',
    edit: (source) => source.replace("if (params.adminId === me.id) throw new Refusal(400, 'not-self');", ''),
    fails: proofAbout('cannot disable themselves'),
  },
];

describe('each refusal of Task 4.6 fails without the check that makes it', () => {
  for (const { what, edit, fails } of FAULTS) {
    it(`and only its own tests fail when ${what}`, async () => {
      expect(fails.length, 'the tests hold one of this refusal').toBeGreaterThan(0);
      const instead = await mutated(ROUTES_FILE, edit);
      // The tests of the spec each depend on the one before, so they share one store, fresh for each copy of the
      // routes. Each proof has a store of its own.
      const run = await runSpec(worker, spec, { instead, routes: PATTERNS, oneEnv: localEnv().env });
      const proofs = await runSpec(worker, PROOFS, { instead, routes: PATTERNS });
      expect([...run.failed, ...proofs.failed]).toEqual(fails);
    });
  }

  it('and it is the router that keeps every admin route closed while no secret is set', async () => {
    const { handle } = (await mutated(ROUTER_FILE, (source) => source.replace('sessionSecret(env) === null', 'false'))) as unknown as { handle: typeof import('../../src/server/router').handle };
    const env = { ...localEnv().env, SESSION_SECRET: undefined } as Env;
    const call = (path: string, method = 'GET', data?: unknown): Promise<Response> =>
      handle(new Request(`${ORIGIN}${path}`, { method, headers: data === undefined ? {} : { 'content-type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) }) as Request, env, undefined);
    // With that one check taken out, the routes answer as handlers that have no secret, and not 503.
    expect((await call('/api/admin/session')).status).not.toBe(503);
    expect((await call('/api/admin/team')).status).not.toBe(503);
    expect((await call('/api/admin/logout')).status).not.toBe(503);
    expect((await call('/api/admin/team/reset', 'POST', { token: 'x' })).status).not.toBe(503);
  });

  it('and it is the value of the way in that a session carries which refuses it once the way in has changed', async () => {
    const { env } = await asAdmin();
    const old = valueOf(cookieOf(await loginAs(api(worker.fetch!, env), ADMIN.email, ADMIN.password)));
    // The administrator's way in changed after that session was issued: the row holds another value.
    await env.DB.prepare('UPDATE admins SET auth_changed_at = ? WHERE email = ?').bind(new Date(Date.now() + 1000).toISOString(), ADMIN.email).run();
    const ask = (signedIn: (request: Request, env: Env) => Promise<unknown>): Promise<unknown> => signedIn(new Request(`${ORIGIN}/api/admin/session`, { headers: { cookie: `wc_session=${old}` } }), env);
    const { signedIn } = await import('../../src/server/auth/index');
    expect(await ask(signedIn)).toBeNull();
    // With the equality taken out, the session issued before that change is accepted again.
    const without = (await mutated(AUTH_FILE, (source) => source.replace("const sameWayIn = (wayIn: number, changedAt: unknown): boolean => typeof changedAt === 'string' && wayIn === Date.parse(changedAt);", 'const sameWayIn = (): boolean => true;'))) as unknown as Pick<typeof import('../../src/server/auth/index'), 'signedIn'>;
    expect(await ask(without.signedIn)).not.toBeNull();
  });

  it('and it is the value later than the row\'s that a change writes which ends a session issued in the same millisecond', async () => {
    /** `rule`, on a store of its own: signs the administrator in, changes their way in twice with it, and reads the row and the two sessions after each change. */
    const twice = async (rule: WayIn): Promise<{ stamps: number[]; first: number[]; second: number[] }> => {
      const { env, store, id, fresh, alive } = await stillAdmin();
      const { restamp, WAY_IN } = rule;
      const stamps: number[] = [stampOf(store, id)];
      const first = valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
      await restamp(env.DB, id, WAY_IN);
      stamps.push(stampOf(store, id));
      const firstLives = [await alive(first)];
      const second = valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
      await restamp(env.DB, id, WAY_IN);
      stamps.push(stampOf(store, id));
      return { stamps, first: firstLives, second: [await alive(first), await alive(second)] };
    };
    const later = 'Math.max(now, was + 1)';
    const copy = async (edit: (source: string) => string): Promise<WayIn> => (await mutated(WAY_IN_FILE, edit)) as unknown as WayIn;
    // The real rule: two values after the first, each later than the one before, and each session ended by the change after it, for good.
    expect(await twice(await import('../../src/server/auth/way-in'))).toEqual({ stamps: [STILL, STILL + 1, STILL + 2], first: [401], second: [401, 401] });
    // With "later than the row holds" taken out, a change writes the moment, as the plan first had it: the session issued in that millisecond lives on.
    expect(await twice(await copy((source) => source.replace(later, 'now')))).toEqual({ stamps: [STILL, STILL, STILL], first: [200], second: [200, 200] });
    // With "one millisecond later" only when the moment is the value the row holds, the second change writes the first value again, and the first session comes back.
    expect(await twice(await copy((source) => source.replace(later, '(now === was ? was + 1 : now)')))).toEqual({ stamps: [STILL, STILL + 1, STILL], first: [401], second: [200, 401] });
  });

  it('and it is the guard of the value that was read which keeps two changes that cross from writing one value', async () => {
    const { env, id, fresh, alive } = await stillAdmin();
    const real = await import('../../src/server/auth/way-in');
    /** Two changes that cross, with a sign-in between their writes, and the second under `rule`: it reads the row first and answers its read last. Says whether the session issued between them lives. The first is the real rule's. */
    const crossed = async (rule: WayIn): Promise<number> => {
      let release = (): void => {};
      const read = new Promise<void>((done) => {
        release = done;
      });
      // The store of the second change: its read holds the value it got, and answers only once it is let go.
      const slow = {
        prepare: (sql: string) =>
          sql.startsWith('SELECT auth_changed_at')
            ? { bind: () => ({ first: async (column?: string) => { const held = await env.DB.prepare(sql).bind(id).first<string>(column ?? 'auth_changed_at'); await read; return held; } }) }
            : env.DB.prepare(sql),
      };
      // The second change runs the rule that is read.
      const second = rule.restamp(slow as never, id, rule.WAY_IN);
      await real.restamp(env.DB, id, rule.WAY_IN);
      const between = valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
      release();
      await second;
      return alive(between);
    };
    // The second change finds the row moved, reads it again, and writes a value after the first's: the session issued between them is nobody's.
    expect(await crossed(real)).toBe(401);
    // With the guard taken out, it writes the value it worked out from the one it read, which the first change wrote already: that session lives on.
    const blind = (await mutated(WAY_IN_FILE, (source) => source.replace('WHERE id = ? AND auth_changed_at = ?', 'WHERE id = ? AND ? IS NOT NULL'))) as unknown as WayIn;
    expect(await crossed(blind)).toBe(200);
  });

  it('and it is one-time.ts that makes a link single-use and stored as a hash, and sessions.ts that keeps the cookie from the page', async () => {
    const { issueLink, redeemReset } = await import('../../src/server/auth/one-time');
    const { createSession } = await import('../../src/server/auth/sessions');
    const password = { authHash: 'h', salt: 's', iterations: ITERATIONS };
    const admin = (store: Store): void => void store.sqlite.prepare("INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) VALUES ('a1', 'a@example.com', 'x', 's', 310000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')").run();
    // With the check that a link is unused taken out of both statements, a used link opens a second time.
    const open = (await mutated(LINKS_FILE, (source) => source.replace("const UNUSED = 'token_hash = ? AND used_at IS NULL AND expires_at > ?';", "const UNUSED = 'token_hash = ? AND expires_at > ?';"))) as unknown as Pick<typeof import('../../src/server/auth/one-time'), 'issueLink' | 'redeemReset'>;
    const used = localEnv().store;
    admin(used);
    const link = await issueLink(used.DB as never, 'reset', 'a@example.com', 'a1');
    const at = new Date().toISOString();
    expect(await redeemReset(used.DB as never, link.token, at, password)).toEqual({ email: 'a@example.com' });
    expect(await redeemReset(used.DB as never, link.token, at, password)).toBe('invalid-link');
    expect(await open.redeemReset(used.DB as never, link.token, at, password)).toEqual({ email: 'a@example.com' });
    // With the hash taken out, the store holds what opens the door.
    const clear = (await mutated(LINKS_FILE, (source) => source.replace('kind, tokenHash(token), email', 'kind, token, email'))) as unknown as Pick<typeof import('../../src/server/auth/one-time'), 'issueLink'>;
    const other = localEnv().store;
    const inClear = await clear.issueLink(other.DB as never, 'reset', 'a@example.com', 'a1');
    expect(JSON.stringify(other.sqlite.prepare('SELECT * FROM one_time_links').all())).toContain(inClear.token);
    // With the attribute taken out, the page could read the cookie.
    const page = (await mutated(SESSIONS_FILE, (source) => source.replace('; HttpOnly;', ';'))) as unknown as Pick<typeof import('../../src/server/auth/sessions'), 'sessionCookie'>;
    expect(page.sessionCookie(createSession('a1', 'session-secret-session-secret-session-secret', 0))).not.toContain('HttpOnly');
    await expect(mutated(SESSIONS_FILE, (source) => source.replace('a line no route holds', 'x'))).rejects.toThrow('The edit changed nothing');
  });
});

// ---------- The signature of a session ----------

describe('the signature of a session', () => {
  it('is the HMAC-SHA256 that Node computes, over keys short and long, and what RFC 4231 gives', async () => {
    const { createHmac } = await import('node:crypto');
    const { createSession, hmacSha256 } = await import('../../src/server/auth/sessions');
    const encoder = new TextEncoder();
    const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const base64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    // A key shorter than the block, one of exactly the block's 64 bytes, one longer (which is hashed first), and an empty one.
    const pairs: [string, string][] = [['Jefe', 'what do ya want for nothing?'], ['k'.repeat(64), 'a message'], ['a'.repeat(131), 'Test Using Larger Than Block-Size Key - Hash Key First'], ['', 'an empty key'], ['clé', 'un message avec des accents']];
    for (const [key, message] of pairs) {
      expect(hex(hmacSha256(encoder.encode(key), encoder.encode(message))), `${key.length}: ${message}`).toBe(createHmac('sha256', key).update(message).digest('hex'));
    }
    // RFC 4231, test case 1: a key of 20 bytes 0x0b, and "Hi There".
    expect(hex(hmacSha256(new Uint8Array(20).fill(0x0b), encoder.encode('Hi There')))).toBe('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
    // RFC 4231, test case 2: the key "Jefe".
    expect(hex(hmacSha256(encoder.encode('Jefe'), encoder.encode('what do ya want for nothing?')))).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    // And the cookie's signature is that HMAC, of the id, the expiry and the value of the way in it carries, under the secret.
    const secret = 'session-secret-session-secret-session-secret';
    const [id, expiry, wayIn, signature] = createSession('a1', secret, 1_799_570_400_000, 1_800_000_000_000).split('.') as [string, string, string, string];
    expect(expiry).toBe(String(1_800_000_000_000 + 12 * 3600_000));
    expect(wayIn).toBe('1799570400000');
    expect(signature).toBe(base64Url(createHmac('sha256', secret).update(`${id}.${expiry}.${wayIn}`).digest()));
    // The digest of sessions.ts is a copy, over bytes, of the one in security.ts that is held to the vectors of FIPS:
    // its round constants and its first hash values are the same, word for word.
    const words = (path: string, name: string): string[] => [...new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`).exec(file(path))![1]!.matchAll(/0x[0-9a-f]{8}/g)].map((one) => one[0]);
    for (const name of ['K', 'H']) {
      expect(words('src/server/auth/sessions.ts', name).length, name).toBe(name === 'K' ? 64 : 8);
      expect(words('src/server/auth/sessions.ts', name), name).toEqual(words('src/server/security.ts', name));
    }
  });
});

// ---------- What the routes store, and what they never answer ----------

const everything = (store: Store): string =>
  (store.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[])
    .map((one) => JSON.stringify(store.sqlite.prepare(`SELECT * FROM ${one.name}`).all()))
    .join('\n');
const count = (store: Store, table: string, where = ''): number => Number(store.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}${where}`).get()!.n);
const cookieOf = (res: Answer): string => String(res.headers()['set-cookie'] ?? '');
const valueOf = (header: string): string => header.slice('wc_session='.length, header.indexOf(';'));

// ---------- The clock held still (issue #274) ----------

/** The moment of the failing run of CI on PR #273: a test holds the clock still on it, so a sign-in and a change share a millisecond. */
const STILL = Date.UTC(2026, 10, 29, 5, 15);
afterEach(() => {
  vi.useRealTimers();
});

/** Holds the clock still on `STILL`: only `Date` is replaced, so nothing else that waits is touched. */
const holdTheClock = (): void => {
  vi.useFakeTimers({ toFake: ['Date'], now: STILL });
};

/** The moment the administrator's way in last changed, as their row holds it. */
const stampOf = (store: Store, id: string): number => Date.parse((store.sqlite.prepare('SELECT auth_changed_at FROM admins WHERE id = ?').get(id) as { auth_changed_at: string }).auth_changed_at);

/** A store with the first administrator and a second one, who can disable, enable and reset the first: the clock held still on `STILL`. */
async function stillAdmin(): Promise<{ env: Env; store: Store; request: RequestOfPlaywright; other: RequestOfPlaywright; id: string; fresh: () => Promise<RequestOfPlaywright>; alive: (cookie: string) => Promise<number> }> {
  holdTheClock();
  const { env, request, store } = await asAdmin();
  const fresh = async (): Promise<RequestOfPlaywright> => api(worker.fetch!, env);
  const helper = 'helper@example.com';
  const invited = await tokenOf(await request.post('/api/admin/team/invites', { data: { email: helper }, headers: keyOf('still-invite') }));
  const other = await fresh();
  expect((await other.post('/api/admin/team/accept', { data: { token: invited, email: helper, ...credentials(helper, ADMIN.password) }, headers: keyOf('still-accept') })).status()).toBe(200);
  const id = (store.sqlite.prepare('SELECT id FROM admins WHERE email = ?').get(ADMIN.email) as { id: string }).id;
  const alive = async (cookie: string): Promise<number> => (await direct(env, 'GET', '/api/admin/session', { cookie: `wc_session=${cookie}` })).status;
  return { env, store, request, other, id, fresh, alive };
}

describe('the routes of Task 4.6', () => {
  it('set the cookie the plan gives, and nothing else is in it', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const before = Date.now();
    expect((await setup(request)).status()).toBe(201);
    const res = await loginAs(request, ADMIN.email, ADMIN.password);
    expect(res.status(), await res.text()).toBe(200);
    const header = cookieOf(res);
    // `wc_session=<id>.<expiry>.<wayIn>.<signature>`, with the plan's attributes and the list's twelve hours.
    expect(header).toMatch(/^wc_session=[\da-f-]{36}\.\d{13}\.\d{13}\.[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200$/);
    const [id, expiry, wayIn] = valueOf(header).split('.') as [string, string, string];
    expect(Number(expiry) - before).toBeGreaterThanOrEqual(12 * 3600_000);
    expect(Number(expiry) - before).toBeLessThan(12 * 3600_000 + 60_000);
    // The session carries the value of the way in as the row holds it, in milliseconds from the epoch.
    expect(Number(wayIn)).toBe(stampOf(store, id));
    expect(await res.json()).toMatchObject({ ok: true, admin: { id, email: ADMIN.email } });
    // The first administrator is signed in by the setup itself.
    expect(cookieOf(await setup(api(worker.fetch!, localEnv().env), 'first@example.com'))).toMatch(/^wc_session=[\da-f-]{36}\.\d{13}\./);
  });

  it('name the cookie with the __Host- prefix over HTTPS and without it over HTTP, and read each over its own protocol alone', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    expect((await setup(request)).status()).toBe(201);
    const { salt, iterations } = (await (await request.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, { headers: keyOf('named-params') })).json()) as { salt: string; iterations: number };
    const host = new URL(ORIGIN).host;
    const signIn = (protocol: 'https' | 'http'): Promise<Response> =>
      directTo(`${protocol}://${host}`, env, 'POST', '/api/admin/login', { data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, salt, iterations), turnstileToken: DUMMY }, headers: keyOf(`named-${protocol}`) });
    // Over HTTPS, where the Worker runs and a browser accepts the prefix: the name of the list, the plan's attributes, and no Domain (issue #309).
    const secure = await signIn('https');
    expect(secure.status).toBe(200);
    const header = secure.headers.get('set-cookie') ?? '';
    expect(header).toMatch(/^__Host-wc_session=[\da-f-]{36}\.\d{13}\.\d{13}\.[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200$/);
    expect(header.toLowerCase()).not.toContain('domain');
    const cookie = header.slice('__Host-wc_session='.length, header.indexOf(';'));
    const ask = (protocol: 'https' | 'http', name: string): Promise<Response> => directTo(`${protocol}://${host}`, env, 'GET', '/api/admin/session', { cookie: `${name}=${cookie}` });
    // That session is read over HTTPS by that name alone: over HTTP, or under the name without the prefix, it is nobody's.
    expect((await ask('https', '__Host-wc_session')).status).toBe(200);
    expect((await ask('http', '__Host-wc_session')).status).toBe(401);
    expect((await ask('https', 'wc_session')).status).toBe(401);
    // A sign-out over HTTPS clears the cookie by the name of that protocol.
    const out = await directTo(`https://${host}`, env, 'POST', '/api/admin/logout', { cookie: `__Host-wc_session=${cookie}` });
    expect(out.headers.get('set-cookie')).toBe('__Host-wc_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect((await ask('https', '__Host-wc_session')).status).toBe(401);
    // Over HTTP, as the local dev runtime is, the same cookie has the name without the prefix, and is read over HTTP alone.
    const plain = await signIn('http');
    expect(plain.headers.get('set-cookie') ?? '').toMatch(/^wc_session=[\da-f-]{36}\.\d{13}\.\d{13}\.[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200$/);
    // The list of the builder's cookies, which the Cookie policy is written from, gives the name of the deployed site.
    expect(SERVER_COOKIES.map((one) => one.name)).toEqual(['__Host-wc_session']);
  });

  it('refuse a cookie that was changed, and one that is too old', async () => {
    const { env, request } = await asAdmin();
    const cookie = valueOf(cookieOf(await loginAs(request, ADMIN.email, ADMIN.password)));
    const [id, at, wayIn, signature] = cookie.split('.') as [string, string, string, string];
    expect((await direct(env, 'GET', '/api/admin/session', { cookie: `wc_session=${cookie}` })).status).toBe(200);
    const changed = [
      `${id}.${Number(at) + 1}.${wayIn}.${signature}`,
      `${id}.${at}.${wayIn}.${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`,
      // The value of the way in is signed with the rest.
      `${id}.${at}.${Number(wayIn) + 1}.${signature}`,
      // As cookies were written before issue #274, of three parts, and one with nothing after its expiry.
      `${id}.${at}.${signature}`,
      `${id}.${at}`,
      'not-a-session',
      `${id}.${Number(at) - 12 * 3600_000}.${wayIn}.${signature}`,
      `${id}.${at}.${wayIn}.${signature}.extra`,
      `.${at}.${wayIn}.${signature}`,
      // Signed in earnest, and issued thirteen hours ago.
      createSession(id, LOCAL_SESSION_SECRET, Number(wayIn), Date.now() - 13 * 3600_000),
    ];
    for (const value of changed) {
      const res = await direct(env, 'GET', '/api/admin/session', { cookie: `wc_session=${value}` });
      expect(res.status, value).toBe(401);
      expect(await res.json(), value).toEqual({ ok: false, error: 'unauthorized' });
    }
    // The same cookie under another secret is nobody's: it is read as unsigned.
    const elsewhere = { ...env, SESSION_SECRET: 'another-session-secret-of-at-least-32-characters' } as Env;
    expect((await direct(elsewhere, 'GET', '/api/admin/session', { cookie: `wc_session=${cookie}` })).status).toBe(401);
  });

  it('sign nobody in as an administrator whose way in holds a value that cannot be read, and refuse the sessions issued before', async () => {
    const { env, request } = await asAdmin();
    expect((await request.get('/api/admin/session')).status()).toBe(200);
    await env.DB.prepare("UPDATE admins SET auth_changed_at = 'not a moment'").run();
    expect((await request.get('/api/admin/session')).status()).toBe(401);
    const res = await loginAs(api(worker.fetch!, env), ADMIN.email, ADMIN.password);
    expect(res.status(), await res.text()).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: 'wrong-credentials' });
    expect(cookieOf(res)).toBe('');
  });

  it('end every session of an administrator at a reset, at a disable and an enable, and at a sign-out', async () => {
    const { env, request, store } = await asAdmin();
    const fresh = async (): Promise<RequestOfPlaywright> => api(worker.fetch!, env);
    const id = (store.sqlite.prepare('SELECT id FROM admins').get() as { id: string }).id;
    const alive = async (cookie: string): Promise<number> => (await direct(env, 'GET', '/api/admin/session', { cookie: `wc_session=${cookie}` })).status;
    // A second administrator, who can disable and enable the first one.
    const helper = 'helper@example.com';
    const invited = await tokenOf(await request.post('/api/admin/team/invites', { data: { email: helper }, headers: keyOf('ended-invite') }));
    const other = await fresh();
    expect((await other.post('/api/admin/team/accept', { data: { token: invited, email: helper, ...credentials(helper, ADMIN.password) }, headers: keyOf('ended-accept') })).status()).toBe(200);
    // 1. A reset of the password: a session issued before it is refused on every route that needs one.
    const beforeReset = valueOf(cookieOf(await loginAs(api(worker.fetch!, env), ADMIN.email, ADMIN.password)));
    expect(await alive(beforeReset)).toBe(200);
    const token = await tokenOf(await request.post(`/api/admin/team/${id}/reset-links`, { headers: keyOf('ended-reset-link') }));
    expect((await (await fresh()).post('/api/admin/team/reset', { data: { token, ...credentials(ADMIN.email, 'a new password') }, headers: keyOf('ended-reset') })).status()).toBe(200);
    expect([await alive(beforeReset), (await direct(env, 'GET', '/api/admin/team', { cookie: `wc_session=${beforeReset}` })).status]).toEqual([401, 401]);
    // 2. A disable and an enable: the session issued between the reset and the disable is refused for good, and one issued after the enable works.
    const beforeEnable = valueOf(cookieOf(await loginAs(api(worker.fetch!, env), ADMIN.email, 'a new password')));
    expect(await alive(beforeEnable)).toBe(200);
    expect((await other.patch(`/api/admin/team/${id}`, { data: { disabled: true } })).status()).toBe(200);
    expect(await alive(beforeEnable)).toBe(401);
    expect((await other.patch(`/api/admin/team/${id}`, { data: { disabled: false } })).status()).toBe(200);
    expect(await alive(beforeEnable)).toBe(401);
    const afterEnable = await loginAs(await fresh(), ADMIN.email, 'a new password');
    expect(afterEnable.status()).toBe(200);
    expect(await alive(valueOf(cookieOf(afterEnable)))).toBe(200);
    // 3. A sign-out ends every session of that administrator, not only the one that asked.
    const elsewhere = await fresh();
    const beforeSignOut = valueOf(cookieOf(await loginAs(elsewhere, ADMIN.email, 'a new password')));
    expect(await alive(beforeSignOut)).toBe(200);
    const asking = await fresh();
    expect((await loginAs(asking, ADMIN.email, 'a new password')).status()).toBe(200);
    expect((await asking.post('/api/admin/logout')).status()).toBe(200);
    expect(await alive(beforeSignOut)).toBe(401);
    expect((await elsewhere.get('/api/admin/session')).status()).toBe(401);
    // The second administrator's sessions are their own: none of that touched them.
    expect((await other.get('/api/admin/session')).status()).toBe(200);
  });

  it('sign out: the cookie is cleared with its own name, path and flags, and the session is gone', async () => {
    const { request } = await asAdmin();
    expect(await (await request.get('/api/admin/session')).json()).toMatchObject({ ok: true, authenticated: true, admin: { email: ADMIN.email } });
    const out = await request.post('/api/admin/logout');
    expect(out.status()).toBe(200);
    expect(await out.json()).toEqual({ ok: true });
    expect(cookieOf(out)).toBe('wc_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect((await request.get('/api/admin/session')).status()).toBe(401);
    // Signing out with no session is no error, and says nothing.
    expect((await request.post('/api/admin/logout')).status()).toBe(200);
  });

  it('answer the same thing to an unknown email, a wrong password, a body of the wrong shape and a disabled administrator', async () => {
    const { env, request } = await asAdmin();
    const derived = credentials(ADMIN.email, ADMIN.password).authKey;
    const sends: [string, () => Promise<Answer>][] = [
      ['a wrong password', () => loginAs(request, ADMIN.email, 'not the password')],
      ['an unknown email', () => loginAs(request, 'nobody@example.com', ADMIN.password)],
      ['both wrong', () => loginAs(request, 'nobody@example.com', 'not the password')],
      ['an email in capitals that nobody has', () => loginAs(request, 'NoBody@Example.com', ADMIN.password)],
      ['an email of another kind', () => request.post('/api/admin/login', { data: { email: 5, authKey: derived, turnstileToken: DUMMY }, headers: keyOf('shape-1') })],
      ['no email', () => request.post('/api/admin/login', { data: { authKey: derived, turnstileToken: DUMMY }, headers: keyOf('shape-2') })],
      ['a key of another kind', () => request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: {}, turnstileToken: DUMMY }, headers: keyOf('shape-3') })],
      ['no key at all', () => request.post('/api/admin/login', { data: { email: ADMIN.email, turnstileToken: DUMMY }, headers: keyOf('shape-4') })],
    ];
    // The administrator is disabled after all that, and then sends the right password.
    await env.DB.prepare('UPDATE admins SET disabled_at = ?').bind(new Date().toISOString()).run();
    sends.push(['a disabled administrator', () => loginAs(request, ADMIN.email, ADMIN.password)]);
    const shapes = new Set<string>();
    for (const [kind, send] of sends) {
      const res = await send();
      expect(res.status(), kind).toBe(401);
      expect(await res.json(), kind).toEqual({ ok: false, error: 'wrong-credentials' });
      shapes.add(`${res.status()} ${JSON.stringify(res.headers())}`);
    }
    // One answer, down to the headers and their order, and no cookie in any of them: nothing tells one case from another.
    expect(shapes.size).toBe(1);
    expect([...shapes][0]).not.toContain('set-cookie');
  });

  it('answer 503 not-configured on every admin route while no secret is set, or one too short, and the rest of the server works', async () => {
    for (const secret of [undefined, '', 'too-short-to-be-a-secret'] as const) {
      const named = JSON.stringify(secret);
      const { env, store } = localEnv({ SESSION_SECRET: secret });
      const request = api(worker.fetch!, env);
      const sends: [string, () => Promise<Answer>][] = [
        ['login-params', () => request.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`)],
        ['login', () => request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: keyOf('off-login') })],
        ['logout', () => request.post('/api/admin/logout')],
        ['session', () => request.get('/api/admin/session')],
        ['setup', () => setup(request)],
        ['accept', () => request.post('/api/admin/team/accept', { data: { token: 'x' }, headers: keyOf('off-accept') })],
        ['reset', () => request.post('/api/admin/team/reset', { data: { token: 'x' }, headers: keyOf('off-reset') })],
        ['team', () => request.get('/api/admin/team')],
        ['invites', () => request.post('/api/admin/team/invites', { data: { email: 'x@example.com' }, headers: keyOf('off-invite') })],
        ['reset-links', () => request.post('/api/admin/team/x/reset-links', { headers: keyOf('off-reset-link') })],
        ['patch', () => request.patch('/api/admin/team/x', { data: { disabled: true }, headers: keyOf('off-patch') })],
        ['session, as HEAD', () => request.head('/api/admin/session')],
      ];
      for (const [route, send] of sends) {
        const res = await send();
        expect(res.status(), `${named}: ${route}`).toBe(503);
        expect(res.headers()['set-cookie'], `${named}: ${route}`).toBeUndefined();
        if (route !== 'session, as HEAD') expect(await res.json(), `${named}: ${route}`).toEqual({ ok: false, error: 'not-configured' });
      }
      // Nothing was made, and the public routes are not the admin's: they answer as they always do.
      expect([count(store, 'admins'), count(store, 'one_time_links')]).toEqual([0, 0]);
      expect((await request.get('/api/config')).status()).toBe(200);
    }
  });

  it('answer every request with the five security headers, a HEAD answer and each refusal included', async () => {
    const { request } = await asAdmin();
    const made = await request.post('/api/admin/team/invites', { data: { email: 'new-admin@example.com' }, headers: keyOf('headers-invite') });
    const token = await tokenOf(made);
    const second = await request.post('/api/admin/team/accept', { data: { token, email: 'new-admin@example.com', ...credentials('new-admin@example.com', ADMIN.password) }, headers: keyOf('headers-accept') });
    const answers: [string, Answer][] = [];
    const sends: [string, () => Promise<Answer>][] = [
      ['params', () => request.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`)],
      ['team', () => request.get('/api/admin/team')],
      ['team, as HEAD', () => request.head('/api/admin/team')],
      ['invited', async () => made],
      ['accepted', async () => second],
      ['a link that was used', () => request.post('/api/admin/team/accept', { data: { token, email: 'new-admin@example.com', ...credentials('new-admin@example.com', 'another password') }, headers: keyOf('headers-again') })],
      ['a link that is not one', () => request.post('/api/admin/team/accept', { data: { token: 'nope', email: 'x@example.com', ...credentials('x@example.com', ADMIN.password) }, headers: keyOf('headers-wrong') })],
      ['an invitation for an address that has an account', () => request.post('/api/admin/team/invites', { data: { email: ADMIN.email }, headers: keyOf('headers-taken') })],
      ['an invitation without an address', () => request.post('/api/admin/team/invites', { data: {}, headers: keyOf('headers-no-email') })],
      ['a reset link for nobody', () => request.post('/api/admin/team/nobody/reset-links', { headers: keyOf('headers-nobody') })],
      ['a patch of another kind', () => request.patch('/api/admin/team/nobody', { data: { disabled: 'yes' }, headers: keyOf('headers-patch') })],
      ['a body that is not an object', () => request.post('/api/admin/login', { data: '[]', headers: { 'content-type': 'application/json', ...keyOf('headers-list') } })],
      ['a wrong setup key, on a database with no administrator', () => setup(api(worker.fetch!, localEnv().env), 'another@example.com', 'wrong-key')],
      ['the setup with a wrong key, closed', () => setup(request, 'another@example.com', 'wrong-key')],
      ['the setup, closed', () => setup(request)],
      ['an unknown route', () => request.get('/api/admin/nope')],
      ['another method', () => request.get('/api/admin/login')],
      ['a body over the limit', () => request.post('/api/admin/login', { data: { email: 'x'.repeat(20_000) }, headers: keyOf('headers-big') })],
      ['from another site', () => request.post('/api/admin/logout', { headers: { 'sec-fetch-site': 'cross-site' } })],
      ['without a bot token', () => request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: '' }, headers: keyOf('headers-bot') })],
      ['without a session', () => api(worker.fetch!, localEnv().env).get('/api/admin/team')],
    ];
    for (const [kind, send] of sends) answers.push([kind, await send()]);
    // The sixth invitation of one address in a minute is refused by the rate limit, with the same headers.
    const same = keyOf('headers-limit');
    for (let at = 0; at < 5; at++) expect((await request.post('/api/admin/team/invites', { data: { email: `limit-${at}@example.com` }, headers: same })).status()).toBe(201);
    answers.push(['the sixth invitation of one address', await request.post('/api/admin/team/invites', { data: { email: 'limit-9@example.com' }, headers: same })]);
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({
      params: 200,
      team: 200,
      'team, as HEAD': 200,
      invited: 201,
      accepted: 200,
      'a link that was used': 400,
      'a link that is not one': 400,
      'an invitation for an address that has an account': 409,
      'an invitation without an address': 400,
      'a reset link for nobody': 404,
      'a patch of another kind': 400,
      'a body that is not an object': 400,
      'a wrong setup key, on a database with no administrator': 403,
      'the setup with a wrong key, closed': 409,
      'the setup, closed': 409,
      'an unknown route': 404,
      'another method': 405,
      'a body over the limit': 413,
      'from another site': 403,
      'without a bot token': 403,
      'without a session': 401,
      'the sixth invitation of one address': 429,
    });
    // A HEAD answer is its GET with no body.
    const head = answers.find(([kind]) => kind === 'team, as HEAD')![1];
    expect(await head.text()).toBe('');
    expect(head.headers()).toEqual(answers.find(([kind]) => kind === 'team')![1].headers());
  });

  it('answer 400 to a hostile body on every route that reads one, and never 500', async () => {
    const { request, store } = await asAdmin();
    const deep = (depth: number): unknown => (depth === 0 ? 'x' : { deeper: deep(depth - 1) });
    // A body that is not one object is refused by every route that reads one, before anything else.
    const notObjects: unknown[] = ['{', '[]', 'null', '5', '"text"', 'true'];
    // An object with a name of the language in it, with padding, or nested far: read as any other.
    const padded: Record<string, unknown>[] = [JSON.parse('{"__proto__": {"polluted": 1}}'), { padding: 'x'.repeat(10_000) }, (deep(300) as Record<string, unknown>)];
    const ofWrongShape: unknown[] = [...notObjects, ...padded, {}];
    const good = { salt: randomBytes(16).toString('base64'), iterations: ITERATIONS };
    const weak = (iterations: unknown) => ({ token: 'x', email: 'x@example.com', ...good, iterations, authKey: 'x' });
    const routes: [string, unknown[]][] = [
      // The sign-in is apart (see below): an email or a key of the wrong shape is answered as a wrong one, 401.
      [
        '/api/admin/setup',
        // With the right key and fields of the wrong shape. A body with no key, or another one, is refused as a wrong key (403), whatever else it holds.
        [
          ...notObjects,
          { setupKey: 'local-setup-key', ...padded[0] },
          { setupKey: 'local-setup-key', ...padded[1] },
          { setupKey: 'local-setup-key', ...padded[2] },
          { setupKey: 'local-setup-key' },
          { setupKey: 'local-setup-key', email: 'x@example.com' },
          { setupKey: 'local-setup-key', email: 'not an address', ...good, authKey: 'x' },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, salt: '' },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, salt: {} },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, authKey: 5 },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, iterations: 309_999, authKey: 'x' },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, iterations: 2_000_001, authKey: 'x' },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, iterations: '310000', authKey: 'x' },
          { setupKey: 'local-setup-key', email: 'x@example.com', ...good, iterations: null, authKey: 'x' },
        ],
      ],
      ['/api/admin/team/accept', [...ofWrongShape, { token: 'x' }, { token: 5 }, { token: 'x'.repeat(500), email: 'x@example.com', ...good, authKey: 'x' }, weak(309_999), weak(2_000_001), weak('310000'), weak(310_000.5), { ...weak(ITERATIONS), email: 5 }, { ...weak(ITERATIONS), email: 'not an address' }]],
      ['/api/admin/team/reset', [...ofWrongShape, { token: 'x' }, { token: [], ...good, authKey: 'x' }, weak(1)]],
      ['/api/admin/team/invites', [...ofWrongShape, { email: 5 }, { email: [] }, { email: 'not an address' }, { email: 'x@' }, { email: 'x'.repeat(300) + '@example.com' }]],
      ['/api/admin/team/someone', [...ofWrongShape, { disabled: 'true' }, { disabled: 1 }, { disabled: null }, { disabled: [true] }]],
    ];
    for (const [path, list] of routes) {
      // The setup reads its fields only while no administrator exists, so it is tried on a store of its own.
      const context = path === '/api/admin/setup' ? api(worker.fetch!, localEnv().env) : request;
      for (const data of list) {
        const named = `${path} ${JSON.stringify(data)?.slice(0, 60)}`;
        const res = await context[path.endsWith('/someone') ? 'patch' : 'post'](path, { data, headers: { 'content-type': 'application/json', ...keyOf(`hostile-${one()}`) } });
        expect(res.status(), named).toBe(400);
        expect(await res.json(), named).toMatchObject({ ok: false, error: expect.any(String) });
      }
    }
    // The sign-in: a body that is not one object is 400. An object is read as a sign-in, and refused as a wrong one
    // (401) or for its bot token when that is missing (403): never another answer, and never a cookie.
    for (const data of [...ofWrongShape, { email: ADMIN.email }, { email: ADMIN.email, authKey: 'x' }, { email: 5, authKey: [], turnstileToken: {} }, { email: ADMIN.email, authKey: 'x'.repeat(500), turnstileToken: DUMMY }, { email: 'x'.repeat(10_000), authKey: {}, turnstileToken: DUMMY }]) {
      const named = JSON.stringify(data)?.slice(0, 60);
      const res = await request.post('/api/admin/login', { data, headers: { 'content-type': 'application/json', ...keyOf(`hostile-login-${one()}`) } });
      if (typeof data === 'object' && data !== null && !Array.isArray(data)) expect([401, 403], named).toContain(res.status());
      else expect(res.status(), named).toBe(400);
      expect(res.headers()['set-cookie'], named).toBeUndefined();
    }
    // Nothing of that was stored: one administrator, and no link.
    expect([count(store, 'admins'), count(store, 'one_time_links')]).toEqual([1, 0]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('make a link by chance, store only its hash, and let it work once: one after the other', async () => {
    const { request, store } = await asAdmin();
    const before = Date.now();
    const invited = await request.post('/api/admin/team/invites', { data: { email: 'once@example.com' }, headers: keyOf('once-invite') });
    const { url, expiresAt } = (await invited.json()) as { url: string; expiresAt: string };
    const token = new URL(url).searchParams.get('token')!;
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(url).toBe(`${ORIGIN}/admin/accept?token=${token}`);
    expect(Date.parse(expiresAt) - before).toBeGreaterThanOrEqual(24 * 3600_000);
    expect(Date.parse(expiresAt) - before).toBeLessThan(24 * 3600_000 + 60_000);
    // The store holds the hash of the token, and the token itself is nowhere in it.
    expect(store.sqlite.prepare('SELECT * FROM one_time_links').get()).toMatchObject({ kind: 'invite', token_hash: tokenHash(token), email: 'once@example.com', admin_id: null, used_at: null });
    expect(everything(store)).not.toContain(token);
    // The first redemption makes the administrator, and signs them in.
    const first = await request.post('/api/admin/team/accept', { data: { token, email: 'once@example.com', ...credentials('once@example.com', 'a first password') }, headers: keyOf('once-first') });
    expect(first.status(), await first.text()).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, admin: { email: 'once@example.com' } });
    expect(cookieOf(first)).toMatch(/^wc_session=[\da-f-]{36}\.\d{13}\./);
    expect(store.sqlite.prepare('SELECT used_at FROM one_time_links').get()).toMatchObject({ used_at: expect.stringMatching(/^\d{4}-/) });
    // The second answers 400, sets no cookie, and the password stays the first one's.
    const second = await request.post('/api/admin/team/accept', { data: { token, email: 'once@example.com', ...credentials('once@example.com', 'a second password') }, headers: keyOf('once-second') });
    expect(second.status()).toBe(400);
    expect(await second.json()).toEqual({ ok: false, error: 'invalid-link' });
    expect(cookieOf(second)).toBe('');
    expect(count(store, 'admins')).toBe(2);
    // The link is for one address: another one is refused, and that link stays unused.
    const otherToken = await tokenOf(await request.post('/api/admin/team/invites', { data: { email: 'elsewhere@example.com' }, headers: keyOf('once-elsewhere') }));
    const wrongEmail = await request.post('/api/admin/team/accept', { data: { token: otherToken, email: 'someone-else@example.com', ...credentials('someone-else@example.com', ADMIN.password) }, headers: keyOf('once-wrong-email') });
    expect(wrongEmail.status()).toBe(400);
    expect(await wrongEmail.json()).toEqual({ ok: false, error: 'wrong-email' });
    expect(store.sqlite.prepare("SELECT used_at FROM one_time_links WHERE email = 'elsewhere@example.com'").get()).toMatchObject({ used_at: null });
    // An invitation for an address that has an account is refused, and makes no link.
    expect((await request.post('/api/admin/team/invites', { data: { email: 'once@example.com' }, headers: keyOf('once-taken') })).status()).toBe(409);
    expect(count(store, 'one_time_links')).toBe(2);
  });

  it('let a link work once when two redemptions cross: one succeeds, and one password is stored', async () => {
    for (const kind of ['invite', 'reset'] as const) {
      const { env, request, store } = await asAdmin();
      const email = kind === 'invite' ? 'crossing@example.com' : ADMIN.email;
      let path = '/api/admin/team/reset';
      let body: (password: string) => Record<string, unknown>;
      if (kind === 'invite') {
        const token = await tokenOf(await request.post('/api/admin/team/invites', { data: { email }, headers: keyOf('crossing-invite') }));
        path = '/api/admin/team/accept';
        body = (password) => ({ token, email, ...credentials(email, password) });
      } else {
        const id = (store.sqlite.prepare('SELECT id FROM admins').get() as { id: string }).id;
        const token = await tokenOf(await request.post(`/api/admin/team/${id}/reset-links`, { headers: keyOf('crossing-reset-link') }));
        body = (password) => ({ token, ...credentials(email, password) });
      }
      const redeem = (password: string) => request.post(path, { data: body(password), headers: keyOf(`crossing-${one()}`) });
      const crossed = await Promise.all([redeem('the password of the first'), redeem('the password of the second')]);
      expect(crossed.map((res) => res.status()).sort(), kind).toEqual([200, 400]);
      expect(await crossed.find((res) => res.status() === 400)!.json(), kind).toEqual({ ok: false, error: 'invalid-link' });
      // Exactly one of the two passwords opens the account afterwards.
      const openings = await Promise.all(['the password of the first', 'the password of the second'].map((password) => loginAs(api(worker.fetch!, env), email, password)));
      expect(openings.map((res) => res.status()).sort(), kind).toEqual([200, 401]);
      expect(count(store, 'one_time_links', ' WHERE used_at IS NOT NULL'), kind).toBe(1);
      expect(count(store, 'admins'), kind).toBe(kind === 'invite' ? 2 : 1);
    }
  });

  it('refuse a link that has expired, as the plan says: 24 hours for an invitation and 15 minutes for a reset', async () => {
    const { issueLink, redeemInvite, redeemReset } = await import('../../src/server/auth/one-time');
    const HOUR = 3600_000;
    for (const [kind, life] of [
      ['invite', 24 * HOUR],
      ['reset', 15 * 60_000],
    ] as const) {
      const { store } = localEnv();
      store.sqlite.prepare("INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) VALUES ('a1', 'a@example.com', 'x', 's', 310000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')").run();
      const redeem = kind === 'invite' ? redeemInvite : redeemReset;
      const password = { authHash: 'h', salt: 's', iterations: ITERATIONS };
      // One made before its life began is refused, and is not spent by that.
      const late = await issueLink(store.DB as never, kind, kind === 'invite' ? 'late@example.com' : 'a@example.com', 'a1', Date.now() - life - 1000);
      expect(await redeem(store.DB as never, late.token, new Date().toISOString(), password), kind).toBe('invalid-link');
      expect(store.sqlite.prepare('SELECT used_at FROM one_time_links').get()).toMatchObject({ used_at: null });
      // One made a moment inside its life says when it expires, a moment from now.
      const early = await issueLink(store.DB as never, kind, kind === 'invite' ? 'early@example.com' : 'a@example.com', 'a1', Date.now() - life + 60_000);
      expect(Date.parse(early.expiresAt) - Date.now(), kind).toBeGreaterThan(0);
      expect(Date.parse(early.expiresAt) - Date.now(), kind).toBeLessThanOrEqual(60_000);
    }
  });

  it('keep the setup closed once an account exists, whatever key is sent, and closed with no key set', async () => {
    const { env, request, store } = await asAdmin();
    // With no key in the settings, setup stays closed: it never falls back to being open, not even for the key the example gives.
    const unkeyed = api(worker.fetch!, { ...env, ADMIN_SETUP_KEY: undefined } as Env);
    for (const key of ['local-setup-key', '', 'wrong']) {
      expect((await setup(unkeyed, 'second@example.com', key)).status(), JSON.stringify(key)).toBe(503);
    }
    // The right key, a wrong one and none at all: all 409, no cookie, and no second administrator.
    for (const key of ['local-setup-key', 'wrong-key', '']) {
      const res = await setup(request, 'second@example.com', key);
      expect(res.status(), JSON.stringify(key)).toBe(409);
      expect(await res.json(), JSON.stringify(key)).toEqual({ ok: false, error: 'already-set-up' });
      expect(cookieOf(res)).toBe('');
    }
    expect(count(store, 'admins')).toBe(1);
    // An account put there by hand closes the setup just the same.
    const byHand = localEnv().env;
    await byHand.DB.prepare("INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) VALUES ('by-hand', 'hand@example.com', 'x', 's', 310000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')").run();
    expect((await setup(api(worker.fetch!, byHand), 'third@example.com')).status()).toBe(409);
    // Two setups that cross make one administrator: the statement itself writes only while none exists.
    const racing = localEnv().env;
    const pair = await Promise.all(['racing-one@example.com', 'racing-two@example.com'].map((email) => api(worker.fetch!, racing).post('/api/admin/setup', { data: { setupKey: 'local-setup-key', email, ...credentials(email, ADMIN.password) }, headers: keyOf(`race-${one()}`) })));
    expect(pair.map((res) => res.status()).sort()).toEqual([201, 409]);
  });

  it('store a hash of the key, and never a password, a key, a token or the setup key', async () => {
    const { request, store } = await asAdmin();
    const made = credentials('stored@example.com', ADMIN.password);
    const invited = await request.post('/api/admin/team/invites', { data: { email: 'stored@example.com' }, headers: keyOf('stored-invite') });
    const token = await tokenOf(invited);
    const all = everything(store);
    expect(all).not.toContain(ADMIN.password);
    expect(all).not.toContain('local-setup-key');
    expect(all).not.toContain(token);
    expect(all).not.toContain(made.authKey);
    // The key the first administrator's browser derived is in no row either: only its hash is, as 64 hex characters.
    const admin = store.sqlite.prepare('SELECT * FROM admins').get() as Record<string, unknown>;
    expect(admin).toMatchObject({ email: ADMIN.email.toLowerCase(), kdf_iterations: ITERATIONS, disabled_at: null });
    expect(admin.auth_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(all).not.toContain(authKey(ADMIN.email, ADMIN.password, String(admin.kdf_salt), ITERATIONS));
    // An email in capitals is one account, kept in small letters: the second setup of it is refused, and either way
    // of writing it signs in.
    const caps = localEnv();
    const capsRequest = api(worker.fetch!, caps.env);
    expect((await setup(capsRequest, 'CAPS@example.com')).status()).toBe(201);
    expect((await setup(capsRequest, 'caps@example.com')).status()).toBe(409);
    expect(count(caps.store, 'admins')).toBe(1);
    expect((await loginAs(capsRequest, 'Caps@Example.com', ADMIN.password)).status()).toBe(200);
    // The list of the team says nothing about any of that.
    expect(await (await request.get('/api/admin/team')).json()).toEqual({ ok: true, admins: [{ id: admin.id, email: ADMIN.email, createdAt: admin.created_at, disabledAt: null }] });
  });

  it('answer an administrator whose password was set before the count was raised with that count, and sign them in with a key derived at it', async () => {
    const { env, store, request } = await asAdmin();
    // A row as it was before issue #309: the count the page derived with then.
    const older = 'older@example.com';
    const salt = randomBytes(16).toString('base64');
    await env.DB.prepare("INSERT INTO admins (id, email, auth_hash, kdf_salt, kdf_iterations, created_at, auth_changed_at) VALUES ('older', ?, ?, ?, 310000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
      .bind(older, passwordHash(authKey(older, ADMIN.password, salt, 310_000)), salt)
      .run();
    expect(await (await request.get(`/api/admin/login-params?email=${older}`, { headers: keyOf('older-params') })).json()).toEqual({ ok: true, salt, iterations: 310_000 });
    expect((await loginAs(request, older, ADMIN.password)).status()).toBe(200);
    // An administrator made today holds the page's count, and a new password is stored at nothing under it.
    expect((store.sqlite.prepare('SELECT kdf_iterations FROM admins WHERE email = ?').get(ADMIN.email) as { kdf_iterations: number }).kdf_iterations).toBe(KDF_ITERATIONS);
    const fresh = localEnv();
    const weak = randomBytes(16).toString('base64');
    const refused = await api(worker.fetch!, fresh.env).post('/api/admin/setup', { data: { setupKey: 'local-setup-key', email: 'weak@example.com', salt: weak, iterations: 310_000, authKey: authKey('weak@example.com', ADMIN.password, weak, 310_000) }, headers: keyOf('old-count') });
    expect(refused.status()).toBe(400);
    expect(count(fresh.store, 'admins')).toBe(0);
  });

  it("let an administrator reset the password of another: it takes no address, answers the administrator's own, and signs nobody in", async () => {
    const { env, request, store } = await asAdmin();
    const email = 'reset@example.com';
    const token = await tokenOf(await request.post('/api/admin/team/invites', { data: { email }, headers: keyOf('reset-invite') }));
    expect((await request.post('/api/admin/team/accept', { data: { token, email, ...credentials(email, 'an old password') }, headers: keyOf('reset-accept') })).status()).toBe(200);
    const other = (store.sqlite.prepare('SELECT id FROM admins WHERE email = ?').get(email) as { id: string }).id;
    const before = Date.now();
    const made = await request.post(`/api/admin/team/${other}/reset-links`, { headers: keyOf('reset-link') });
    expect(made.status(), await made.text()).toBe(201);
    const reset = await tokenOf(made);
    const answer = (await made.json()) as { url: string; expiresAt: string };
    expect(answer.url).toBe(`${ORIGIN}/admin/reset?token=${reset}`);
    expect(Date.parse(answer.expiresAt) - before).toBeGreaterThanOrEqual(15 * 60_000);
    expect(Date.parse(answer.expiresAt) - before).toBeLessThan(15 * 60_000 + 60_000);
    // A reset needs no session: a context of its own redeems it, and is not signed in by it. The body names no
    // address, and one sent with it is not read: the key belongs to the administrator the link was made for. The
    // answer names that administrator's address, which is the one the key has to be derived with.
    const bare = api(worker.fetch!, env);
    const redeemed = await bare.post('/api/admin/team/reset', { data: { token: reset, email: 'someone-else@example.com', ...credentials(email, 'a new password') }, headers: keyOf('reset-redeem') });
    expect(redeemed.status(), await redeemed.text()).toBe(200);
    expect(await redeemed.json()).toEqual({ ok: true, email });
    expect(cookieOf(redeemed)).toBe('');
    expect((await bare.get('/api/admin/session')).status()).toBe(401);
    // The old password no longer opens the account, the new one does, and the link is spent.
    expect((await loginAs(api(worker.fetch!, env), email, 'an old password')).status()).toBe(401);
    expect((await loginAs(api(worker.fetch!, env), email, 'a new password')).status()).toBe(200);
    expect((await request.post('/api/admin/team/reset', { data: { token: reset, ...credentials(email, 'a third password') }, headers: keyOf('reset-again') })).status()).toBe(400);
    expect((await loginAs(api(worker.fetch!, env), email, 'a new password')).status()).toBe(200);
  });

  it('say nothing of an address from a reset link that is not valid: one answer, whatever is sent with it', async () => {
    const { env, request, store } = await asAdmin();
    const other = 'another@example.com';
    const token = await tokenOf(await request.post('/api/admin/team/invites', { data: { email: other }, headers: keyOf('unknown-invite') }));
    expect((await request.post('/api/admin/team/accept', { data: { token, email: other, ...credentials(other, ADMIN.password) }, headers: keyOf('unknown-accept') })).status()).toBe(200);
    const id = (store.sqlite.prepare('SELECT id FROM admins WHERE email = ?').get(other) as { id: string }).id;
    const { issueLink } = await import('../../src/server/auth/one-time');
    const spent = await tokenOf(await request.post(`/api/admin/team/${id}/reset-links`, { headers: keyOf('unknown-link-spent') }));
    // Spent: redeemed once, with the password the account already has.
    expect((await api(worker.fetch!, env).post('/api/admin/team/reset', { data: { token: spent, ...credentials(other, ADMIN.password) }, headers: keyOf('unknown-link-spend') })).status()).toBe(200);
    // One that expired a minute ago: a reset lasts fifteen minutes.
    const expired = (await issueLink(env.DB, 'reset', other, id, Date.now() - 16 * 60_000)).token;
    const bare = api(worker.fetch!, env);
    const shapes = new Set<string>();
    for (const link of ['not-a-token', spent, expired]) {
      for (const sent of [{}, { email: ADMIN.email }, { email: other }, { email: 'nobody@example.com' }]) {
        const res = await bare.post('/api/admin/team/reset', { data: { token: link, ...credentials(other, ADMIN.password), ...sent }, headers: keyOf(`unknown-${one()}`) });
        expect(res.status(), `${link} ${JSON.stringify(sent)}`).toBe(400);
        const body = JSON.stringify(await res.json());
        expect(body, `${link} ${JSON.stringify(sent)}`).not.toContain('@');
        shapes.add(`${res.status()} ${body} ${JSON.stringify(res.headers())}`);
      }
    }
    // One answer for a link that is not one, was used or has expired, whichever address is sent: 400 invalid-link.
    expect([...shapes]).toEqual([expect.stringContaining('"error":"invalid-link"')]);
    // And the password is the one it was: nothing was written.
    expect((await loginAs(api(worker.fetch!, env), other, ADMIN.password)).status()).toBe(200);
  });

  it('disable an administrator, which ends their session at once, and enable them again', async () => {
    const { env, request, store } = await asAdmin();
    const email = 'turned-off@example.com';
    const token = await tokenOf(await request.post('/api/admin/team/invites', { data: { email }, headers: keyOf('off-invite') }));
    const other = api(worker.fetch!, env);
    expect((await other.post('/api/admin/team/accept', { data: { token, email, ...credentials(email, ADMIN.password) }, headers: keyOf('off-accept') })).status()).toBe(200);
    const id = (store.sqlite.prepare('SELECT id FROM admins WHERE email = ?').get(email) as { id: string }).id;
    expect((await other.get('/api/admin/session')).status()).toBe(200);
    const disabled = await request.patch(`/api/admin/team/${id}`, { data: { disabled: true } });
    expect(disabled.status(), await disabled.text()).toBe(200);
    expect(await disabled.json()).toEqual({ ok: true });
    // The session they held is refused from then on, and so is a sign-in.
    expect((await other.get('/api/admin/session')).status()).toBe(401);
    expect((await other.get('/api/admin/team')).status()).toBe(401);
    expect((await loginAs(api(worker.fetch!, env), email, ADMIN.password)).status()).toBe(401);
    expect(await (await request.get('/api/admin/team')).json()).toMatchObject({ admins: expect.arrayContaining([expect.objectContaining({ email, disabledAt: expect.stringMatching(/^\d{4}-/) })]) });
    // Enabled again, with the same password. The session held before the disable does not come back: the enable ends
    // every session issued before it.
    expect((await request.patch(`/api/admin/team/${id}`, { data: { disabled: false } })).status()).toBe(200);
    expect((await other.get('/api/admin/session')).status()).toBe(401);
    expect((await loginAs(api(worker.fetch!, env), email, ADMIN.password)).status()).toBe(200);
    // Nobody by that id: 404, and nothing changes.
    expect((await request.patch('/api/admin/team/nobody', { data: { disabled: true } })).status()).toBe(404);
    expect(count(store, 'admins', ' WHERE disabled_at IS NOT NULL')).toBe(0);
  });

  it('count each route apart, five a minute for an address, and refuse the sixth', async () => {
    const { env, request } = await asAdmin();
    const address = { 'cf-connecting-ip': '203.0.113.9' };
    const six = async (send: () => Promise<Answer>): Promise<number[]> => {
      const codes: number[] = [];
      for (let at = 0; at < 6; at++) codes.push((await send()).status());
      return codes;
    };
    const refused = (codes: number[], first: number): number[] => [...Array<number>(5).fill(first), 429];
    expect(await six(() => request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: address }))).toEqual(refused([], 401));
    // The sign-in spent its five, and the other routes are counted on their own. The setup is closed here (409), and a reset link for nobody is 404.
    expect(await six(() => request.post('/api/admin/setup', { data: { setupKey: 'local-setup-key' }, headers: address }))).toEqual(refused([], 409));
    expect(await six(() => request.post('/api/admin/team/invites', { data: { email: 'counted@example.com' }, headers: address }))).toEqual(refused([], 201));
    expect(await six(() => request.post('/api/admin/team/nobody/reset-links', { headers: address }))).toEqual(refused([], 404));
    expect(await six(() => request.post('/api/admin/team/reset', { data: { token: 'x' }, headers: address }))).toEqual(refused([], 400));
    expect(await six(() => api(worker.fetch!, env).post('/api/admin/team/accept', { data: { token: 'x' }, headers: address }))).toEqual(refused([], 400));
    // The seventh of the sign-in is still refused, with the same answer.
    expect(await (await request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: address })).json()).toEqual({ ok: false, error: 'too-many' });
    // The reads are not counted: a sixth of the team list still answers. The sign-in's parameters are counted, apart (a proof above). The sign-out is not counted either, and it ends the session.
    for (let at = 0; at < 6; at++) {
      expect((await request.get('/api/admin/team', { headers: address })).status()).toBe(200);
    }
    expect((await request.post('/api/admin/logout', { headers: address })).status()).toBe(200);
    expect((await request.post('/api/admin/logout', { headers: address })).status()).toBe(200);
    expect((await request.get('/api/admin/team', { headers: address })).status()).toBe(401);
    // Another address is not touched by the first one's count: its first sign-in goes through.
    const elsewhere = { 'cf-connecting-ip': '203.0.113.10' };
    const params = (await (await request.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, { headers: elsewhere })).json()) as { salt: string; iterations: number };
    expect((await request.post('/api/admin/login', { data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, params.salt, params.iterations), turnstileToken: DUMMY }, headers: elsewhere })).status()).toBe(200);
  });

  it('refuse a request from another site on every route that changes something, before anything is stored', async () => {
    const { env, store } = await asAdmin();
    const before = everything(store);
    const sites: Record<string, string>[] = [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://elsewhere.example' }, { origin: 'null' }, { origin: '' }];
    const sends: [string, (headers: Record<string, string>) => Promise<Response>][] = [
      ['POST /api/admin/login', (headers) => direct(env, 'POST', '/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers })],
      ['POST /api/admin/setup', (headers) => direct(env, 'POST', '/api/admin/setup', { data: { setupKey: 'local-setup-key', email: 'x@example.com' }, headers })],
      ['POST /api/admin/team/accept', (headers) => direct(env, 'POST', '/api/admin/team/accept', { data: { token: 'x' }, headers })],
      ['POST /api/admin/team/reset', (headers) => direct(env, 'POST', '/api/admin/team/reset', { data: { token: 'x' }, headers })],
      ['POST /api/admin/logout', (headers) => direct(env, 'POST', '/api/admin/logout', { headers })],
      ['POST /api/admin/team/invites', (headers) => direct(env, 'POST', '/api/admin/team/invites', { data: { email: 'x@example.com' }, headers })],
      ['POST /api/admin/team/:id/reset-links', (headers) => direct(env, 'POST', '/api/admin/team/x/reset-links', { headers })],
      ['PATCH /api/admin/team/:id', (headers) => direct(env, 'PATCH', '/api/admin/team/x', { data: { disabled: true }, headers })],
    ];
    for (const site of sites) {
      const named = JSON.stringify(site);
      for (const [route, send] of sends) {
        const res = await send({ ...site, ...keyOf(`site-${one()}`) });
        expect(res.status, `${named}: ${route}`).toBe(403);
        expect(await res.json(), `${named}: ${route}`).toEqual({ ok: false, error: 'cross-origin' });
      }
    }
    // A request that carries neither header did not come from a browser page, and goes on, as the tests' own do.
    expect((await direct(env, 'POST', '/api/admin/logout')).status).toBe(200);
    expect((await direct(env, 'POST', '/api/admin/logout', { headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(200);
    expect((await direct(env, 'POST', '/api/admin/logout', { headers: { origin: ORIGIN } })).status).toBe(200);
    // A session is no exception: with one, a change asked from another site is refused just the same.
    expect(everything(store)).toBe(before);
  });

  it('change nothing on a GET or a HEAD, and log nothing of what a sign-in holds', async () => {
    const { env, request, store } = await asAdmin();
    await request.post('/api/admin/team/invites', { data: { email: 'quiet@example.com' }, headers: keyOf('quiet') });
    const before = everything(store);
    for (const path of ['/api/admin/team', `/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`, '/api/admin/session']) {
      expect((await request.get(path)).status()).toBe(200);
      expect((await request.head(path)).status()).toBe(200);
    }
    expect(everything(store)).toBe(before);
    const logs = [vi.spyOn(console, 'log').mockImplementation(() => {}), vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})];
    try {
      // A whole sign-in, an invitation and a redemption say nothing in the log.
      expect((await loginAs(request, ADMIN.email, ADMIN.password)).status()).toBe(200);
      const invited = await request.post('/api/admin/team/invites', { data: { email: 'logged@example.com' }, headers: keyOf('logged') });
      const token = await tokenOf(invited);
      expect((await request.post('/api/admin/team/accept', { data: { token, email: 'logged@example.com', ...credentials('logged@example.com', ADMIN.password) }, headers: keyOf('logged-accept') })).status()).toBe(200);
      expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
      // A failure is logged by the router, with the name of the route and the status, and with nothing else.
      const away = api(worker.fetch!, { ...env, DB: { prepare: () => { throw new Error('the database is away'); } } } as unknown as Env);
      const key = credentials(ADMIN.email, ADMIN.password).authKey;
      const failed = await away.post('/api/admin/login', { data: { email: 'an-address-nobody-may-see@example.com', authKey: key, turnstileToken: DUMMY }, headers: keyOf('log') });
      expect(failed.status()).toBe(500);
      expect(await failed.json()).toEqual({ ok: false, error: 'server-error' });
      expect(logs[0]!.mock.calls).toEqual([]);
      expect(logs[2]!.mock.calls).toEqual([]);
      expect(logs[1]!.mock.calls).toHaveLength(1);
      const said = logs[1]!.mock.calls.flat().map(String).join(' ');
      expect(said).toContain('POST /api/admin/login');
      expect(said).not.toContain('an-address-nobody-may-see');
      expect(said).not.toContain(key);
      expect(said).not.toContain(ADMIN.password);
    } finally {
      for (const log of logs) log.mockRestore();
    }
  });

  it('sweep the one-time links in the nightly cleanup: those that expired and those used more than seven days ago, and nothing on a wrong clock', async () => {
    const { issueLink } = await import('../../src/server/auth/one-time');
    const { runCleanup, storesOf } = await import('../../src/server/cleanup');
    const { env, store } = localEnv();
    const HOUR = 3600_000;
    const DAY = 24 * HOUR;
    const now = Date.now();
    const links = (table: string) => (store.sqlite.prepare(`SELECT token_hash FROM ${table}`).all() as { token_hash: string }[]).map((one) => one.token_hash).sort();
    // A link that can still be used, and one used an hour ago whose expiry is still to come: both are kept.
    const fresh = (await issueLink(store.DB as never, 'invite', 'fresh@example.com', null, now - HOUR)).token;
    const usedToday = (await issueLink(store.DB as never, 'invite', 'used-today@example.com', null, now - HOUR)).token;
    store.sqlite.prepare('UPDATE one_time_links SET used_at = ? WHERE token_hash = ?').run(new Date(now - HOUR / 2).toISOString(), tokenHash(usedToday));
    // One that expired yesterday: it goes.
    const expired = (await issueLink(store.DB as never, 'invite', 'expired@example.com', null, now - 2 * DAY)).token;
    // One used eight days ago whose expiry is still to come: it goes too, though no link the routes make lasts that long.
    const usedLongAgo = tokenHash('used-eight-days-ago');
    store.sqlite.prepare("INSERT INTO one_time_links (id, kind, token_hash, email, admin_id, expires_at, used_at) VALUES ('used-long-ago', 'invite', ?, 'x@example.com', NULL, ?, ?)").run(usedLongAgo, new Date(now + DAY).toISOString(), new Date(now - 8 * DAY).toISOString());
    const before = links('one_time_links');
    expect(before).toHaveLength(4);
    // A clock that cannot be right: the cleanup refuses before it reads anything, and every row stays.
    const { db, storage } = storesOf(env);
    await expect(runCleanup(db, storage, Date.UTC(2020, 0, 1))).rejects.toThrow('did not run');
    expect(links('one_time_links')).toEqual(before);
    const swept = await runCleanup(db, storage, now);
    expect(swept).toEqual({ designs: 0, objects: 0, links: 2 });
    expect(links('one_time_links')).toEqual([tokenHash(fresh), tokenHash(usedToday)].sort());
    expect(links('one_time_links')).not.toContain(tokenHash(expired));
    expect(links('one_time_links')).not.toContain(usedLongAgo);
  });

  it('call nobody: the bot check of the sign-in is made in development without a call, and the guard stops a route that would call', async () => {
    const { request } = await asAdmin();
    expect((await loginAs(request, ADMIN.email, ADMIN.password)).status()).toBe(200);
    expect(NETWORK.attempts).toEqual([]);
    // With another secret the token is sent to Cloudflare to be checked: that is the call a test must never make.
    const production = api(worker.fetch!, localEnv({ ENV: 'production', TURNSTILE_SECRET_KEY: 'a-made-up-secret-of-no-service' }).env);
    expect((await setup(production)).status()).toBe(201);
    const { salt, iterations } = (await (await production.get(`/api/admin/login-params?email=${encodeURIComponent(ADMIN.email)}`)).json()) as { salt: string; iterations: number };
    expect((await production.post('/api/admin/login', { data: { email: ADMIN.email, authKey: authKey(ADMIN.email, ADMIN.password, salt, iterations), turnstileToken: 'a-token-that-is-not-the-dummy' }, headers: keyOf('production') })).status()).toBe(403);
    expect(NETWORK.attempts).toEqual(['https://challenges.cloudflare.com/turnstile/v0/siteverify']);
    // With no secret for the bot check at all, the sign-in stays closed and says so.
    const uncheckable = api(worker.fetch!, localEnv({ TURNSTILE_SECRET_KEY: undefined }).env);
    expect((await setup(uncheckable)).status()).toBe(201);
    const res = await uncheckable.post('/api/admin/login', { data: { email: ADMIN.email, authKey: 'x', turnstileToken: DUMMY }, headers: keyOf('uncheckable') });
    expect(res.status()).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: 'not-configured' });
    // This test made the one call on purpose; every other test must make none.
    NETWORK.attempts.length = 0;
  });
});

// ---------- A session issued in the same millisecond as a change (issue #274) ----------

describe('a session issued in the same millisecond as a change', () => {
  it('is refused after a reset: the session is nobody\'s on every route that needs one', async () => {
    const { env, request, store, id, fresh, alive } = await stillAdmin();
    expect(stampOf(store, id)).toBe(STILL);
    const beforeReset = valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
    expect(await alive(beforeReset)).toBe(200);
    const token = await tokenOf(await request.post(`/api/admin/team/${id}/reset-links`, { headers: keyOf('still-reset-link') }));
    expect((await (await fresh()).post('/api/admin/team/reset', { data: { token, ...credentials(ADMIN.email, 'a new password') }, headers: keyOf('still-reset') })).status()).toBe(200);
    // The clock never moved: the sign-in and the reset are of one millisecond.
    expect(Date.now()).toBe(STILL);
    expect([await alive(beforeReset), (await direct(env, 'GET', '/api/admin/team', { cookie: `wc_session=${beforeReset}` })).status]).toEqual([401, 401]);
    // The reset stamped a moment of its own: one millisecond later, as now was the value the row held.
    expect(stampOf(store, id)).toBe(STILL + 1);
  });

  it('is refused after a sign-out: it ends every session of that administrator', async () => {
    const { fresh, alive } = await stillAdmin();
    const elsewhere = await fresh();
    const beforeSignOut = valueOf(cookieOf(await loginAs(elsewhere, ADMIN.email, ADMIN.password)));
    expect(await alive(beforeSignOut)).toBe(200);
    const asking = await fresh();
    expect((await loginAs(asking, ADMIN.email, ADMIN.password)).status()).toBe(200);
    expect((await asking.post('/api/admin/logout')).status()).toBe(200);
    expect(Date.now()).toBe(STILL);
    expect(await alive(beforeSignOut)).toBe(401);
    expect((await elsewhere.get('/api/admin/session')).status()).toBe(401);
  });

  it('is refused after a disable and an enable, for good', async () => {
    const { other, id, fresh, alive } = await stillAdmin();
    const beforeDisable = valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
    expect(await alive(beforeDisable)).toBe(200);
    expect((await other.patch(`/api/admin/team/${id}`, { data: { disabled: true } })).status()).toBe(200);
    expect(await alive(beforeDisable)).toBe(401);
    expect((await other.patch(`/api/admin/team/${id}`, { data: { disabled: false } })).status()).toBe(200);
    expect(Date.now()).toBe(STILL);
    expect(await alive(beforeDisable)).toBe(401);
  });

  it('is refused after each of two changes in one millisecond: each ends the sessions issued before it, and stamps a value of its own', async () => {
    const { store, id, fresh, alive } = await stillAdmin();
    const signedIn = async (): Promise<string> => valueOf(cookieOf(await loginAs(await fresh(), ADMIN.email, ADMIN.password)));
    const signOut = async (): Promise<void> => {
      const asking = await fresh();
      expect((await loginAs(asking, ADMIN.email, ADMIN.password)).status()).toBe(200);
      expect((await asking.post('/api/admin/logout')).status()).toBe(200);
    };
    const first = await signedIn();
    const stamps = [stampOf(store, id)];
    await signOut();
    stamps.push(stampOf(store, id));
    expect(await alive(first)).toBe(401);
    // Issued after the first change and before the second, in the same millisecond as both.
    const second = await signedIn();
    expect(await alive(second)).toBe(200);
    await signOut();
    stamps.push(stampOf(store, id));
    expect(Date.now()).toBe(STILL);
    expect(await alive(second)).toBe(401);
    expect(await alive(first)).toBe(401);
    // Three moments of one millisecond that never share a value: the row held each one in turn.
    expect(stamps).toEqual([STILL, STILL + 1, STILL + 2]);
    const third = await signedIn();
    expect(await alive(third)).toBe(200);
  });

  it('is that administrator\'s when it is issued right after the change: the setup\'s own, an acceptance\'s own, and a sign-in after a reset', async () => {
    // The setup makes the administrator and signs them in in one millisecond.
    holdTheClock();
    const { env, request, store } = await asAdmin();
    expect(Date.now()).toBe(STILL);
    const id = (store.sqlite.prepare('SELECT id FROM admins').get() as { id: string }).id;
    expect(stampOf(store, id)).toBe(STILL);
    expect((await request.get('/api/admin/session')).status()).toBe(200);
    // An acceptance makes another and signs them in in that millisecond too.
    const email = 'accepted@example.com';
    const token = await tokenOf(await request.post('/api/admin/team/invites', { data: { email }, headers: keyOf('after-invite') }));
    const accepted = await api(worker.fetch!, env);
    expect((await accepted.post('/api/admin/team/accept', { data: { token, email, ...credentials(email, ADMIN.password) }, headers: keyOf('after-accept') })).status()).toBe(200);
    expect((await accepted.get('/api/admin/session')).status()).toBe(200);
    // A reset, then a sign-in, in one millisecond: that session is the administrator's, and the one before the reset is not.
    const beforeReset = valueOf(cookieOf(await loginAs(api(worker.fetch!, env), ADMIN.email, ADMIN.password)));
    const reset = await tokenOf(await request.post(`/api/admin/team/${id}/reset-links`, { headers: keyOf('after-reset-link') }));
    expect((await (await api(worker.fetch!, env)).post('/api/admin/team/reset', { data: { token: reset, ...credentials(ADMIN.email, 'a new password') }, headers: keyOf('after-reset') })).status()).toBe(200);
    const afterReset = await loginAs(api(worker.fetch!, env), ADMIN.email, 'a new password');
    expect(afterReset.status()).toBe(200);
    const alive = async (cookie: string): Promise<number> => (await direct(env, 'GET', '/api/admin/session', { cookie: `wc_session=${cookie}` })).status;
    expect([await alive(beforeReset), await alive(valueOf(cookieOf(afterReset)))]).toEqual([401, 200]);
    expect(Date.now()).toBe(STILL);
  });
});
