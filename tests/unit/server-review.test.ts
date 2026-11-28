import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { catalog } from '../../src/site/contract/catalog';
import { BODY_LIMIT, SECURITY_HEADERS, tokenHash } from '../../src/server/security';
import { api, type Answer, closeTheNetwork, loadModule, loadSpec, localEnv, mutated, ORIGIN, runSpec, ROUTES, type RequestOfPlaywright, type Routes, type SpecTest } from './server-local';
import { blocks, edited, prose, readPlan, section, table, testsOf, type Plan } from './plan-read';

/**
 * Issue #211, Task 4.5. The conversation and the approve step, proven without Playwright, as Task 4.3's are
 * (`tests/unit/server-designs.test.ts` says how): the plan's spec against the real Worker, with the database in
 * memory and `fetch` replaced by a guard that throws. CI runs the spec against the real dev server.
 *
 * What is run: the code of `tests/e2e/api/review.spec.ts` and of its helper, as the repository has them. And the
 * files Task 4.5 gives are read against the plan, line for line. Each refusal is proven to fail without the check
 * that makes it, here and in the save, which makes the message of a change after an approval. And what the spec
 * cannot is proven: every answer's headers, that no hostile body gets a 500, the rate limit, what is stored and
 * what the log says.
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.5: /;
const J1 = /^### J\.1 /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/api/review.spec.ts';
const OWN = 'tests/unit/server-review.test.ts';
/** The files Task 4.5 gives as blocks of the plan. */
const HELD = [SPEC, OWN];
const REVIEW_FILE = 'src/server/routes/review.ts';
const DESIGNS_FILE = 'src/server/routes/designs.ts';
/** The routes of Task 4.5, by the name of their handler. */
const OWN_ROUTES: Routes = { postMessage: 'POST /api/designs/:token/messages', approveDesign: 'POST /api/designs/:token/approve' };
const SAVE_ROUTES: Routes = { saveDesign: ROUTES.saveDesign! };

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../../helpers/vite';"));

/** What is wrong with the files Task 4.5 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  let specTests = 0;
  for (const path of HELD) {
    const found = given.filter((one) => one.before.startsWith(`\`${path}\``));
    if (found.length !== 1) {
      wrong.push(`Task 4.5 gives ${found.length} blocks whose line above names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) specTests = testsOf(found[0]!).length;
  }
  // The spec takes the helper through `library()`, as every test in Playwright does (K.3).
  const spec = given.find((one) => one.before.startsWith(`\`${SPEC}\``));
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    if (!spec.body.some((line) => line.includes('library<') && line.includes(`'/${HELPERS}'`))) wrong.push(`${SPEC} does not take /${HELPERS} through \`library()\`.`);
  }
  // The message of a change after an approval is made by the save, so the task modifies the file of the save.
  if (!task.lines.some((line) => line.startsWith('- Modify: ') && line.includes(`\`${DESIGNS_FILE}\``))) {
    wrong.push(`Task 4.5 does not list ${DESIGNS_FILE} among the files it modifies, and the save is where the message of a change after an approval is made.`);
  }
  // Step 3 says how many tests the spec holds, and the block holds that many. The tests of this file are not counted
  // here: they are added as a proof is, and a run gives their number.
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.5 does not say how many tests it expects.');
  else {
    const [count = 0] = [...said.text.matchAll(/\d+/g)].map((one) => Number(one[0]));
    if (count !== specTests) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.5 expects ${count} tests, and the block of the plan holds ${specTests}.`);
  }
  // J.1 names both routes, and what the approve step refuses.
  const rows = table(section(plan, J1), /^\| Method and path \| Body \|/);
  const rowOf = (route: string): string => rows.find((cells) => cells[0] === `\`${route}\``)?.join(' ') ?? '';
  if (!rowOf('POST /api/designs/:token/messages')) wrong.push('J.1 has no row for POST /api/designs/:token/messages.');
  if (!rowOf('POST /api/designs/:token/messages').includes('200 messages')) wrong.push("J.1's row for POST /api/designs/:token/messages does not say that a design holds at most 200 messages.");
  const approve = rowOf('POST /api/designs/:token/approve');
  if (!approve) wrong.push('J.1 has no row for POST /api/designs/:token/approve.');
  for (const code of ['not-current', 'not-confirmed', 'not-draft']) if (approve && !approve.includes(code)) wrong.push(`J.1's row for POST /api/designs/:token/approve does not name ${code}.`);
  return wrong;
}

/** The import line the plan first wrote at the top of its spec, which Playwright cannot read (K.3). */
const PLAN_FIRST_WROTE = "import { createDesign, postJson, sentDesign, submitDesign } from '../../helpers/server';";

describe("the files of Task 4.5 are the plan's text", () => {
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
      { from: /^const \{ createDesign, postJson, sentDesign, submitDesign \} = await library/, to: PLAN_FIRST_WROTE },
    ]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE)}`,
      `${SPEC} does not take /${HELPERS} through \`library()\`.`,
    ]);
  });

  it('report a Step 3 that expects another number, a Files line that leaves the save out, and a J.1 that loses a code', () => {
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line))!;
    const counted = Number(said.text.match(/\d+/)![0]);
    const other = PLAN.slice();
    other[said.line - 1] = said.text.replace(`${counted} tests`, `${counted + 1} tests`);
    expect(other).not.toEqual(PLAN);
    expect(wrongIn(other)).toEqual([expect.stringContaining(`Step 3 of Task 4.5 expects ${counted + 1} tests`)]);
    const unmodified = edited(PLAN, [{ from: /^- Modify: `src\/server\/router\.ts`, `src\/server\/routes\/designs\.ts`/, to: '- Modify: `src/server/router.ts`' }]);
    expect(unmodified).not.toEqual(PLAN);
    expect(wrongIn(unmodified)).toEqual([expect.stringContaining(`Task 4.5 does not list ${DESIGNS_FILE}`)]);
    const silent = edited(PLAN, [{ from: /^\| `POST \/api\/designs\/:token\/approve` \|/, to: (line) => line.replace('409 `not-current` for a version that is not the current one. ', '') }]);
    expect(silent).not.toEqual(PLAN);
    expect(wrongIn(silent)).toEqual(["J.1's row for POST /api/designs/:token/approve does not name not-current."]);
  });
});

// ---------- The spec and its helper, as a builder loads them ----------

/** What the helper's `sentDesign()` gives: the design and the wording of the fixture, with the names `POST /api/designs` reads. */
type Sent = { design: Record<string, unknown>; content: unknown; [name: string]: unknown };
type Helpers = { DUMMY: string; sentDesign: () => Sent };
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as Helpers;
const spec = await loadSpec(SPEC, { '/tests/helpers/server.ts': helpers, '/tests/fixtures/seed.ts': { seed }, '/src/site/contract/catalog.ts': { catalog } });
const DUMMY = helpers.DUMMY;

describe('the end-to-end spec of Task 4.5, run against the Worker in Node', () => {
  it('holds the four tests the plan states, each on `request` alone', () => {
    expect(spec).toHaveLength(4);
    expect(spec.filter((one) => !one.fixtures.every((name) => name === 'request'))).toEqual([]);
  });

  for (const one of spec) {
    it(one.title, async () => {
      await one.run({ request: api(worker.fetch!, localEnv().env) });
    });
  }
});

// ---------- Each refusal is made by its check ----------

type Store = ReturnType<typeof localEnv>['store'];
const design = (): Sent => helpers.sentDesign();
const contact = { name: 'Jo Smith', email: 'jo@example.com' };
/** A key of the rate limit for a test, as each kind is counted five a minute for a key. */
const keyOf = (name: string): Record<string, string> => ({ 'x-test-rate-key': `review-${name}` });
/** A key of its own for each of many requests, as a test that sends more than five needs. */
const one = (): string => `${Math.random()}`;
const yes = (version: number) => ({ version, confirmFacts: true, confirmPhotos: true });

/** A test of what the spec cannot: each message of one address is counted, and an approval apart. The design is sent first: only a design that was sent can be approved. */
const COUNTED: SpecTest = {
  title: 'the sixth message of one address in a minute is refused, and an approval is counted apart',
  fixtures: ['request'],
  run: async ({ request }) => {
    const sent = request as RequestOfPlaywright;
    const { token } = (await (await sent.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } })).json()) as { token: string };
    expect((await sent.post(`/api/designs/${token}/submit`, { data: { contact, agreed: true, turnstileToken: DUMMY }, headers: keyOf('one-address-send') })).status()).toBe(200);
    const headers = keyOf('one-address');
    const codes: number[] = [];
    for (let at = 0; at < 6; at++) codes.push((await sent.post(`/api/designs/${token}/messages`, { data: { body: 'A message' }, headers })).status());
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
    expect(await (await sent.post(`/api/designs/${token}/approve`, { data: yes(1), headers })).json()).toEqual({ ok: true, version: 1 });
  },
};

/** A test of what the spec cannot: a design holds at most 200 messages. */
const CAPPED: SpecTest = {
  title: 'a design holds at most 200 messages, and the 201st is refused with nothing stored',
  fixtures: ['request'],
  run: async ({ request }) => {
    const sent = request as RequestOfPlaywright;
    const { token } = (await (await sent.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } })).json()) as { token: string };
    const codes = new Set<number>();
    for (let at = 0; at < 200; at++) codes.add((await sent.post(`/api/designs/${token}/messages`, { data: { body: `Message ${at}` }, headers: keyOf(`cap-${at}`) })).status());
    expect([...codes]).toEqual([201]);
    const over = await sent.post(`/api/designs/${token}/messages`, { data: { body: 'One too many' }, headers: keyOf('cap-over') });
    expect(over.status(), await over.text()).toBe(429);
    expect(await over.json()).toEqual({ ok: false, error: 'too-many' });
    expect((await stateOf(sent, token)).messages).toHaveLength(200);
  },
};

/** A test of what the spec cannot: only a design that was sent can be approved. */
const SENT: SpecTest = {
  title: 'only a design that was sent can be approved',
  fixtures: ['request'],
  run: async ({ request }) => {
    const sent = request as RequestOfPlaywright;
    const { token } = (await (await sent.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } })).json()) as { token: string };
    const draft = await sent.post(`/api/designs/${token}/approve`, { data: yes(1), headers: keyOf('draft-approve') });
    expect(draft.status(), await draft.text()).toBe(409);
    expect(await draft.json()).toEqual({ ok: false, error: 'not-draft' });
    const state = await stateOf(sent, token);
    expect(state.design).toMatchObject({ status: 'draft', approvedVersion: null, approvedAt: null });
    expect(state.messages).toEqual([]);
    expect((await sent.post(`/api/designs/${token}/submit`, { data: { contact, agreed: true, turnstileToken: DUMMY }, headers: keyOf('draft-send') })).status()).toBe(200);
    expect((await sent.post(`/api/designs/${token}/approve`, { data: yes(1), headers: keyOf('draft-approved') })).status()).toBe(200);
  },
};

type Fault = { file: string; what: string; edit: (source: string) => string; routes: Routes; fails: string[] };

/** The tests of the spec whose title holds one of these, in the order of the spec. */
const testsAbout = (...words: string[]): string[] => spec.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));

const FAULTS: Fault[] = [
  {
    file: REVIEW_FILE,
    what: 'the check of a blank or too long message is taken out',
    edit: (source) => source.replace("if (!text || text.length > MESSAGE_LIMIT) throw new Refusal(400, 'invalid-json');", ''),
    routes: OWN_ROUTES,
    fails: testsAbout('an empty one is refused'),
  },
  {
    file: REVIEW_FILE,
    what: 'the check of the section is taken out',
    edit: (source) => source.replace("if (!held.includes(sectionId)) throw new Refusal(400, 'invalid-json');", ''),
    routes: OWN_ROUTES,
    fails: testsAbout('an empty one is refused'),
  },
  {
    file: REVIEW_FILE,
    what: 'the answer to a missing confirmation is taken out',
    edit: (source) => source.replace("if (body.confirmFacts !== true || body.confirmPhotos !== true) throw new Refusal(400, 'not-confirmed');", ''),
    routes: OWN_ROUTES,
    fails: testsAbout('both confirmations'),
  },
  {
    file: REVIEW_FILE,
    what: 'the answer to a version that is not the current one is taken out',
    edit: (source) => source.replaceAll('throw notCurrent();', 'void 0;'),
    routes: OWN_ROUTES,
    fails: testsAbout('both confirmations'),
  },
  {
    file: REVIEW_FILE,
    what: 'the answer to an unknown private link is taken out',
    edit: (source) => source.replace("if (!row) throw new Refusal(404, 'not-found');", ''),
    routes: OWN_ROUTES,
    fails: testsAbout('a link that does not work'),
  },
  {
    file: REVIEW_FILE,
    what: 'the rate limit of a message is taken out',
    edit: (source) => source.replaceAll("await limited(request, env, 'message');", ''),
    routes: OWN_ROUTES,
    fails: [COUNTED.title],
  },
  {
    file: REVIEW_FILE,
    what: 'the count that caps a design at 200 messages is taken out',
    edit: (source) => source.replace('.bind(id, sectionId, text, at, row.id, MESSAGE_CAP)', '.bind(id, sectionId, text, at, row.id, Number.MAX_SAFE_INTEGER)'),
    routes: OWN_ROUTES,
    fails: [CAPPED.title],
  },
  {
    file: REVIEW_FILE,
    what: 'the answer to a draft on the approve step is taken out',
    edit: (source) => source.replaceAll('throw notDraft();', 'void 0;'),
    routes: OWN_ROUTES,
    fails: [SENT.title],
  },
  {
    file: DESIGNS_FILE,
    what: 'the message of a change after an approval is taken out of the save',
    edit: (source) => source.replace("AND status = 'approved' AND approved_version IS NOT NULL AND ", 'AND 0 = 1 AND '),
    routes: SAVE_ROUTES,
    fails: testsAbout('a change after approval'),
  },
  {
    file: DESIGNS_FILE,
    what: 'the change of the status after an approval is taken out of the save',
    edit: (source) => source.replace("status = CASE WHEN status = 'approved' THEN 'changes_requested' ELSE status END", 'status = status'),
    routes: SAVE_ROUTES,
    fails: testsAbout('a change after approval'),
  },
];

describe('each refusal of Task 4.5 fails without the check that makes it', () => {
  for (const { file: where, what, edit, routes, fails } of FAULTS) {
    it(`and only its own tests fail when ${what}`, async () => {
      expect(fails.length, 'the spec holds a test of this refusal').toBeGreaterThan(0);
      const instead = await mutated(where, edit);
      expect((await runSpec(worker, [...spec, COUNTED, CAPPED, SENT], { instead, routes })).failed).toEqual(fails);
    });
  }

  it('and a check that moved is reported, never passed over', async () => {
    await expect(mutated(REVIEW_FILE, (source) => source.replace('a line no route holds', 'x'))).rejects.toThrow('The edit changed nothing');
  });
});

// ---------- What the routes store, and what they never answer ----------

/** A design of its own on a store of its own, made and sent. */
async function aSentDesign(request: RequestOfPlaywright): Promise<{ id: string; token: string }> {
  const made = (await (await request.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY }, headers: keyOf(`made-${Math.random()}`) })).json()) as { id: string; token: string };
  const sent = await request.post(`/api/designs/${made.token}/submit`, { data: { contact, agreed: true, turnstileToken: DUMMY }, headers: keyOf(`sent-${Math.random()}`) });
  expect(sent.status(), await sent.text()).toBe(200);
  return made;
}
const count = (store: Store, table: string, where = ''): number => Number(store.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}${where}`).get()!.n);
type State = { design: Record<string, unknown>; messages: Record<string, unknown>[] };
const stateOf = async (request: RequestOfPlaywright, token: string): Promise<State> => (await (await request.get(`/api/designs/${token}`)).json()) as State;

describe('the routes of Task 4.5', () => {
  it('answer every request with the five security headers, a HEAD answer and each refusal included', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const { token } = await aSentDesign(request);
    const message = (data: unknown, name: string) => request.post(`/api/designs/${token}/messages`, { data, headers: keyOf(name) });
    const approve = (data: unknown, name: string) => request.post(`/api/designs/${token}/approve`, { data, headers: keyOf(name) });
    const answers: [string, Answer][] = [];
    const sends: [string, () => Promise<Answer>][] = [
      ['a message', () => message({ body: 'A message' }, 'headers-1')],
      ['read', () => request.get(`/api/designs/${token}`)],
      ['read, as HEAD', () => request.head(`/api/designs/${token}`)],
      ['a blank message', () => message({ body: '   ' }, 'headers-2')],
      ['a section the design does not hold', () => message({ body: 'x', sectionId: 'nope' }, 'headers-3')],
      ['a missing confirmation', () => approve({ version: 1, confirmFacts: true, confirmPhotos: false }, 'headers-4')],
      ['a version that is not current', () => approve(yes(2), 'headers-5')],
      ['approved', () => approve(yes(1), 'headers-6')],
      ['an unknown private link, to write', () => request.post('/api/designs/not-a-real-link/messages', { data: { body: 'x' }, headers: keyOf('headers-7') })],
      ['an unknown private link, to approve', () => request.post('/api/designs/not-a-real-link/approve', { data: yes(1), headers: keyOf('headers-8') })],
      ['another method', () => request.get(`/api/designs/${token}/messages`)],
      ['a body over the limit', () => message({ body: 'x'.repeat(BODY_LIMIT) }, 'headers-9')],
      ['from another site', () => request.post(`/api/designs/${token}/messages`, { data: { body: 'x' }, headers: { 'sec-fetch-site': 'cross-site', ...keyOf('headers-10') } })],
    ];
    for (const [kind, send] of sends) answers.push([kind, await send()]);
    // The sixth message of one key in a minute is refused by the rate limit, with the same headers.
    for (let at = 0; at < 5; at++) expect((await message({ body: 'x' }, 'headers-limit')).status()).toBe(201);
    answers.push(['the sixth message of one address', await message({ body: 'x' }, 'headers-limit')]);
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({
      'a message': 201,
      read: 200,
      'read, as HEAD': 200,
      'a blank message': 400,
      'a section the design does not hold': 400,
      'a missing confirmation': 400,
      'a version that is not current': 409,
      approved: 200,
      'an unknown private link, to write': 404,
      'an unknown private link, to approve': 404,
      'another method': 405,
      'a body over the limit': 413,
      'from another site': 403,
      'the sixth message of one address': 429,
    });
    // A HEAD answer is its GET with no body.
    const head = answers.find(([kind]) => kind === 'read, as HEAD')![1];
    expect(await head.text()).toBe('');
    expect(head.headers()).toEqual(answers.find(([kind]) => kind === 'read')![1].headers());
  });

  it('answer 400 to a hostile body, and never 500', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const { token } = await aSentDesign(request);
    const deep = (depth: number): unknown => (depth === 0 ? 'x' : { deeper: deep(depth - 1) });
    const confirmed = (version: unknown) => ({ version, confirmFacts: true, confirmPhotos: true });
    const messages: unknown[] = [
      '{',
      '[]',
      'null',
      '5',
      '"text"',
      'true',
      {},
      { body: 5 },
      { body: null },
      { body: [] },
      { body: {} },
      { body: 'x'.repeat(4001) },
      { body: '   ' },
      { body: 'x', sectionId: 5 },
      { body: 'x', sectionId: {} },
      { body: 'x', sectionId: '' },
      { body: 'x', sectionId: 'x'.repeat(5000) },
      deep(300),
    ];
    for (const [at, data] of messages.entries()) {
      const named = JSON.stringify(data)?.slice(0, 60);
      const res = await request.post(`/api/designs/${token}/messages`, { data, headers: { 'content-type': 'application/json', ...keyOf(`hostile-message-${at}`) } });
      expect(res.status(), named).toBe(400);
      expect(await res.json(), named).toMatchObject({ ok: false, error: expect.any(String) });
    }
    const approvals: unknown[] = [
      '{',
      '[]',
      'null',
      '5',
      '"text"',
      {},
      { version: 1 },
      { version: 1, confirmFacts: true },
      { version: 1, confirmPhotos: true },
      { version: 1, confirmFacts: 1, confirmPhotos: true },
      { version: 1, confirmFacts: 'true', confirmPhotos: true },
      confirmed('1'),
      confirmed(1.5),
      confirmed(0),
      confirmed(-1),
      confirmed(1e21),
      confirmed(null),
      confirmed({}),
      confirmed([]),
      deep(300),
      { version: 1, confirmFacts: true, padding: 'x'.repeat(200_000) },
    ];
    for (const [at, data] of approvals.entries()) {
      const named = JSON.stringify(data)?.slice(0, 60);
      const res = await request.post(`/api/designs/${token}/approve`, { data, headers: { 'content-type': 'application/json', ...keyOf(`hostile-approve-${at}`) } });
      expect(res.status(), named).toBe(400);
      expect(await res.json(), named).toMatchObject({ ok: false, error: expect.any(String) });
    }
    // Nothing of that was stored: the design is as it was sent, and nothing was approved.
    const state = await stateOf(request, token);
    expect(state.design.status).toBe('new');
    expect(state.messages).toEqual([]);
  });

  it('read a body that holds a name of the language as any other, and pollute nothing', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const { token } = await aSentDesign(request);
    // JSON.parse makes an own property of the name, so nothing is polluted before the route reads the body. The route
    // reads the names it knows and no other.
    const message = await request.post(`/api/designs/${token}/messages`, { data: JSON.parse('{"body": "x", "__proto__": {"polluted": 1}, "constructor": {"prototype": {"polluted": 1}}}'), headers: keyOf('proto-1') });
    expect(message.status(), await message.text()).toBe(201);
    const approve = await request.post(`/api/designs/${token}/approve`, { data: JSON.parse('{"version": 7, "confirmFacts": true, "confirmPhotos": true, "__proto__": {"polluted": 1}}'), headers: keyOf('proto-2') });
    expect(approve.status(), await approve.text()).toBe(409);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call({}, 'polluted')).toBe(false);
    expect((await stateOf(request, token)).design.status).toBe('new');
  });

  it('answer 400 to a stream that fails while its body is read, on each route, and logs nothing', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await aSentDesign(request);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    /** A body that gives some bytes and then fails, as a line that goes down does. */
    const failing = (): ReadableStream<Uint8Array> => {
      let pulls = 0;
      return new ReadableStream<Uint8Array>({
        pull: (controller) => {
          if (pulls++ === 0) controller.enqueue(new TextEncoder().encode('{"body":'));
          else setTimeout(() => controller.error(new Error('the line went down')), 5);
        },
      });
    };
    try {
      for (const path of [`/api/designs/${token}/messages`, `/api/designs/${token}/approve`]) {
        const res = await worker.fetch!(
          new Request(`${ORIGIN}${path}`, { method: 'POST', body: failing(), duplex: 'half', headers: { 'content-type': 'application/json', ...keyOf('stream') } } as RequestInit) as Parameters<NonNullable<typeof worker.fetch>>[0],
          env,
          { waitUntil() {} } as never,
        );
        expect(res.status, path).toBe(400);
        expect(await res.json(), path).toEqual({ ok: false, error: 'invalid-json' });
      }
      expect(log.mock.calls).toEqual([]);
      expect((await stateOf(request, token)).messages).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('store a message by the client, tied to the current version, and never the private link or an address', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const address = { 'cf-connecting-ip': '203.0.113.9', ...keyOf('stored-1') };
    const { id, token } = (await (await request.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY }, headers: address })).json()) as { id: string; token: string };
    const stored = await request.post(`/api/designs/${token}/messages`, { data: { body: '  Could the hero be on the left?  ', sectionId: 'hero' }, headers: address });
    expect(stored.status(), await stored.text()).toBe(201);
    const answer = (await stored.json()) as { ok: boolean; id: string; createdAt: string };
    expect(answer.ok).toBe(true);
    expect(answer.id).toMatch(/^[\da-f-]{36}$/);
    expect(answer.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const tables = (store.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((one) => one.name);
    const everything = tables.map((table) => JSON.stringify(store.sqlite.prepare(`SELECT * FROM ${table}`).all())).join('\n');
    expect(tables).toEqual(expect.arrayContaining(['designs', 'versions', 'messages', 'photos', 'admins', 'one_time_links']));
    expect(everything).not.toContain(token);
    expect(everything).not.toContain('203.0.113.9');
    expect(everything).not.toContain('review-stored-1');
    expect(store.sqlite.prepare('SELECT * FROM messages').get()).toMatchObject({ id: answer.id, design_id: id, author_role: 'client', visibility: 'client', section_id: 'hero', version_number: 1, body: 'Could the hero be on the left?', created_at: answer.createdAt });
    expect((store.sqlite.prepare('SELECT token_hash FROM designs').get() as { token_hash: string }).token_hash).toBe(tokenHash(token));
    expect((await stateOf(request, token)).messages).toMatchObject([{ id: answer.id, authorRole: 'client', sectionId: 'hero', versionNumber: 1, body: 'Could the hero be on the left?', createdAt: answer.createdAt }]);
  });

  it('record the approval of the current version with its time and its message, and nothing more the second time', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { id, token } = await aSentDesign(request);
    const before = store.sqlite.prepare('SELECT updated_at, approved_version, approved_at FROM designs').get() as Record<string, unknown>;
    expect(before).toMatchObject({ approved_version: null, approved_at: null });
    const approved = await request.post(`/api/designs/${token}/approve`, { data: yes(1), headers: keyOf('approve-1') });
    expect(approved.status(), await approved.text()).toBe(200);
    expect(await approved.json()).toEqual({ ok: true, version: 1 });
    const row = store.sqlite.prepare('SELECT status, approved_version, approved_at, updated_at FROM designs').get() as Record<string, unknown>;
    expect(row.status).toBe('approved');
    expect(row.approved_version).toBe(1);
    expect(String(row.approved_at)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // An approval is not a change to the design: the time of the last change stays.
    expect(row.updated_at).toBe(before.updated_at);
    expect(store.sqlite.prepare('SELECT * FROM messages').get()).toMatchObject({ design_id: id, author_role: 'client', visibility: 'client', section_id: null, version_number: 1, body: 'The client approved version 1.', created_at: row.approved_at });
    // The same version approved again writes nothing: no second message, and the first time stays.
    const again = await request.post(`/api/designs/${token}/approve`, { data: yes(1), headers: keyOf('approve-2') });
    expect(await again.json()).toEqual({ ok: true, version: 1 });
    expect(count(store, 'messages')).toBe(1);
    expect((store.sqlite.prepare('SELECT approved_at FROM designs').get() as Record<string, unknown>).approved_at).toBe(row.approved_at);
    // A message after an approval does not take the approval away.
    expect((await request.post(`/api/designs/${token}/messages`, { data: { body: 'Thank you' }, headers: keyOf('approve-3') })).status()).toBe(201);
    expect((await stateOf(request, token)).design).toMatchObject({ status: 'approved', approvedVersion: 1 });
  });

  it('make a change after an approval a message, once, and none when the save is refused', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await aSentDesign(request);
    expect((await request.post(`/api/designs/${token}/approve`, { data: yes(1), headers: keyOf('change-1') })).status()).toBe(200);
    const approvedAt = (store.sqlite.prepare('SELECT approved_at FROM designs').get() as Record<string, unknown>).approved_at;
    const save = (name: string, body: Sent = design()) => request.put(`/api/designs/${token}`, { data: body, headers: keyOf(name) });
    expect(await (await save('change-2')).json()).toEqual({ ok: true, version: 2 });
    let state = await stateOf(request, token);
    expect(state.design).toMatchObject({ status: 'changes_requested', approvedVersion: 1, currentVersion: 2, approvedAt });
    expect(state.messages.at(-1)).toMatchObject({ authorRole: 'client', sectionId: null, versionNumber: 2, body: 'The design changed after version 1 was approved.' });
    // A second change while the design already asks for changes makes no second message.
    expect(await (await save('change-3')).json()).toEqual({ ok: true, version: 3 });
    expect(count(store, 'messages', " WHERE body = 'The design changed after version 1 was approved.'")).toBe(1);
    // A save that is refused stores nothing, and makes no message: the design is approved at version 3 first.
    expect((await request.post(`/api/designs/${token}/approve`, { data: yes(3), headers: keyOf('change-4') })).status()).toBe(200);
    const refused = { ...design(), design: {} };
    expect((await save('change-5', refused)).status()).toBe(400);
    expect(count(store, 'messages', " WHERE body LIKE 'The design changed after version %'")).toBe(1);
    state = await stateOf(request, token);
    expect(state.design).toMatchObject({ status: 'approved', currentVersion: 3, approvedVersion: 3 });
  });

  it('hold at most 200 messages for a design: two that cross leave 200, the next is refused with nothing stored, and a design that is gone answers 404', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } })).json()) as { token: string };
    const message = () => request.post(`/api/designs/${token}/messages`, { data: { body: 'A message' }, headers: keyOf(`cap-${one()}`) });
    for (let at = 0; at < 199; at++) expect((await message()).status(), String(at)).toBe(201);
    // Two that cross: one of them takes the last place, and the other is refused. The insert's own condition counts.
    const crossed = await Promise.all([message(), message()]);
    expect(count(store, 'messages')).toBe(200);
    expect([...crossed.map((res) => res.status())].sort()).toEqual([201, 429]);
    const over = await message();
    expect(over.status(), await over.text()).toBe(429);
    expect(await over.json()).toEqual({ ok: false, error: 'too-many' });
    expect(count(store, 'messages')).toBe(200);
    // A design that is gone by then is nobody's, as everywhere.
    store.sqlite.prepare('DELETE FROM designs').run();
    expect((await message()).status()).toBe(404);
  });

  it('point a message at a section of the current version only', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await aSentDesign(request);
    const body = design();
    const without = 'faq';
    body.design = { ...body.design, sections: (body.design.sections as { id: string }[]).filter((section) => section.id !== without) };
    const content = body.content as { sections: Record<string, unknown> };
    body.content = { ...content, sections: Object.fromEntries(Object.entries(content.sections).filter(([id]) => id !== without)) };
    expect((await request.put(`/api/designs/${token}`, { data: body, headers: keyOf('section-1') })).status()).toBe(200);
    expect((await request.post(`/api/designs/${token}/messages`, { data: { body: 'x', sectionId: without }, headers: keyOf('section-2') })).status()).toBe(400);
    const kept = await request.post(`/api/designs/${token}/messages`, { data: { body: 'x', sectionId: 'hero' }, headers: keyOf('section-3') });
    expect(kept.status()).toBe(201);
    // The message is tied to the version that is current when it is written.
    expect((await stateOf(request, token)).messages.at(-1)).toMatchObject({ sectionId: 'hero', versionNumber: 2 });
  });

  it('refuse a request from another site on both routes, before anything is stored', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = await aSentDesign(request);
    const before = ['designs', 'versions', 'messages'].map((table) => count(store, table));
    const elsewhere: Record<string, string>[] = [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://elsewhere.example' }, { origin: 'null' }, { origin: '' }];
    for (const headers of elsewhere) {
      const named = JSON.stringify(headers);
      const message = await request.post(`/api/designs/${token}/messages`, { data: { body: 'x' }, headers: { ...headers, ...keyOf('origin') } });
      expect(message.status(), named).toBe(403);
      expect(await message.json(), named).toEqual({ ok: false, error: 'cross-origin' });
      expect((await request.post(`/api/designs/${token}/approve`, { data: yes(1), headers: { ...headers, ...keyOf('origin') } })).status(), named).toBe(403);
    }
    expect(['designs', 'versions', 'messages'].map((table) => count(store, table))).toEqual(before);
  });

  it('log a failure with the name of the route and never the path, which holds a private link', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env } = localEnv({ DB: { prepare: () => { throw new Error('the database is away'); } } });
      for (const [path, route] of [
        ['/messages', 'POST /api/designs/:token/messages'],
        ['/approve', 'POST /api/designs/:token/approve'],
      ] as const) {
        const res = await api(worker.fetch!, env).post(`/api/designs/s3cret-token-of-a-private-link${path}`, { data: { body: 'a body nobody may read', version: 1, confirmFacts: true, confirmPhotos: true }, headers: keyOf('log') });
        expect(res.status()).toBe(500);
        expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
        const said = log.mock.calls.flat().map(String).join(' ');
        expect(said).toContain(route);
        expect(said).not.toContain('s3cret-token');
        expect(said).not.toContain('a body nobody may read');
        log.mockClear();
      }
      expect(log.mock.calls).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('answer an unknown private link as a missing route, so the two cannot be told apart', async () => {
    const request = api(worker.fetch!, localEnv().env);
    for (const [path, data] of [
      ['/messages', { body: 'x' }],
      ['/approve', yes(1)],
    ] as const) {
      const unknown = await request.post(`/api/designs/not-a-real-link${path}`, { data, headers: keyOf('unknown') });
      const missing = await request.post(`/api/nope${path}`, { data, headers: keyOf('unknown') });
      expect([unknown.status(), await unknown.json(), unknown.headers()]).toEqual([missing.status(), await missing.json(), missing.headers()]);
    }
  });

  it('count a message and an approval apart, five a minute each for an address', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const { token } = await aSentDesign(request);
    const headers = { 'cf-connecting-ip': '203.0.113.9' };
    const message = () => request.post(`/api/designs/${token}/messages`, { data: { body: 'x' }, headers });
    const approve = () => request.post(`/api/designs/${token}/approve`, { data: yes(2), headers });
    const messages: number[] = [];
    for (let at = 0; at < 6; at++) messages.push((await message()).status());
    expect(messages).toEqual([201, 201, 201, 201, 201, 429]);
    // Five messages spent, an approval of the same address is counted on its own, and is refused by its own count.
    const approvals: number[] = [];
    for (let at = 0; at < 6; at++) approvals.push((await approve()).status());
    expect(approvals).toEqual([409, 409, 409, 409, 409, 429]);
    expect(await (await approve()).json()).toEqual({ ok: false, error: 'too-many' });
  });
});
