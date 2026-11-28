import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import type { Design } from '../../src/site/spec/design';
import { catalog } from '../../src/site/contract/catalog';
import { BODY_LIMIT, SECURITY_HEADERS, tokenHash } from '../../src/server/security';
import { api, type Answer, applied, closeTheNetwork, loadModule, loadSpec, localEnv, mutated, ORIGIN, runSpec, ROUTES, type Routes } from './server-local';
import { block, blocks, edited, prose, readPlan, section, testsOf, type Block, type Plan } from './plan-read';

/**
 * Issue #200, Task 4.3. The routes that create, read, save and send a design, proven without Playwright.
 *
 * What is run: the code of `tests/e2e/api/designs.spec.ts` and of its helper, as the repository has them, against the
 * Worker in Node, with the database and the photo store in memory (`server-local.ts`) and `fetch` replaced by a guard
 * that throws. The factory does not run Playwright locally (four agents share one machine), and CI runs that spec
 * against the real dev server; a local database is what that server has too, applied from the same migration.
 *
 * And the files Task 4.3 gives are read against the plan, line for line. Step 4 of the task asks that each refusal be
 * proven to fail without the check that makes it: here each check is taken out of a copy of the routes and the spec
 * is run again, and exactly the tests of that refusal must fail. Each reading is proven to fail on a copy that differs.
 */

// No route of these tasks may reach the network. `fetch` is replaced before any test runs, and each test ends by
// checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.3: /;
const B3 = /^### B\.3 /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/api/designs.spec.ts';
const CATALOG_TEST = 'tests/unit/server-catalog.test.ts';
const LOCAL = 'tests/unit/server-local.ts';
const OWN = 'tests/unit/server-designs.test.ts';
/** The files Task 4.3 gives as blocks of the plan. */
const HELD = [HELPERS, SPEC, CATALOG_TEST, LOCAL, OWN];
const WORKFLOW = '.github/workflows/ci.yml';
const MIGRATION = 'migrations/0001_init.sql';
const APPENDIX_I = /^## Appendix I: /;
const ROUTES_FILE = 'src/server/routes/designs.ts';
/** The routes of Task 4.3, by the name of their handler. */
const OWN_ROUTES: Routes = { createDesign: ROUTES.createDesign!, getDesign: ROUTES.getDesign!, saveDesign: ROUTES.saveDesign!, submitDesign: ROUTES.submitDesign! };

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/**
 * The imports of a test in Playwright that load the library, or a helper that needs it, directly. Playwright cannot
 * read those: it gets them through `library()` (K.3).
 */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../../helpers/vite';"));

/** What is wrong with the files Task 4.3 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  let specTests = 0;
  let catalogTests = 0;
  for (const path of HELD) {
    const found = given.filter((one) => one.before.startsWith(`\`${path}\``));
    if (found.length !== 1) {
      wrong.push(`Task 4.3 gives ${found.length} blocks whose line above names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text(found[0]!.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) specTests = testsOf(found[0]!).length;
    if (path === CATALOG_TEST) catalogTests = testsOf(found[0]!).length;
  }
  // The spec takes the helper and the fixture through `library()`, as every test in Playwright does (K.3).
  const spec = given.find((one) => one.before.startsWith(`\`${SPEC}\``)) as Block | undefined;
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    for (const path of ['/tests/helpers/server.ts', '/tests/fixtures/seed.ts', '/src/site/contract/catalog.ts']) {
      if (!spec.body.some((line) => line.includes('library<') && line.includes(`'${path}'`))) wrong.push(`${SPEC} does not take ${path} through \`library()\`.`);
    }
  }
  // CI applies the migration to its local database before the end-to-end tests, which are the first that store anything.
  const workflow = files[WORKFLOW] ?? file(WORKFLOW);
  const migrated = workflow.indexOf('npm run db:migrate:local');
  if (migrated === -1 || migrated > workflow.indexOf('npm run test:e2e')) wrong.push(`${WORKFLOW} does not apply the local migration before \`npm run test:e2e\`, so the routes of Task 4.3 find no tables in CI.`);
  // Step 3 says how many tests pass, and the blocks hold that many.
  const said = prose(task).find(({ text }) => /^Expected: PASS, \d+ tests and \d+ tests?\./.test(text));
  if (!said) wrong.push('Step 3 of Task 4.3 does not say how many tests it expects.');
  else {
    const [ofTheSpec = 0, ofTheCatalog = 0] = [...said.text.matchAll(/\d+/g)].map((one) => Number(one[0]));
    if (ofTheSpec !== specTests || ofTheCatalog !== catalogTests) {
      wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.3 expects ${ofTheSpec} tests and ${ofTheCatalog} test, and the blocks of the plan hold ${specTests} and ${catalogTests}.`);
    }
  }
  // B.3 says what becomes of a section of the wording whose id the design does not hold: dropped, and not refused.
  if (!/design does not hold is dropped/.test(prose(section(plan, B3)).map(({ text }) => text).join('\n'))) {
    wrong.push('B.3 does not say that a section of the wording whose id the design does not hold is dropped, and not refused.');
  }
  return wrong;
}

/** The two import lines the plan first wrote at the top of its spec, which Playwright cannot read (K.3). */
const PLAN_FIRST_WROTE = [
  "import { DUMMY, createDesign, postJson, sentDesign, submitDesign, testKey } from '../../helpers/server';",
  "import { seed } from '../../fixtures/seed';",
].join('\n');

describe('the files of Task 4.3 are the plan\'s text', () => {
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

  it('report the spec as the plan first wrote it, which imported the helper and the fixture directly', () => {
    const asFound = edited(PLAN, [
      {
        // A pattern, so that it names the line of the spec's block and not the line of this file, which is a block too.
        from: /^const \{ DUMMY, createDesign, postJson, sentDesign, submitDesign, testKey \} = await library</,
        until: "const { seed } = await library<typeof import('../../fixtures/seed')>('/tests/fixtures/seed.ts');",
        to: PLAN_FIRST_WROTE,
      },
    ]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      ...PLAN_FIRST_WROTE.split('\n').map((line) => `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`),
      `${SPEC} does not take /tests/helpers/server.ts through \`library()\`.`,
      `${SPEC} does not take /tests/fixtures/seed.ts through \`library()\`.`,
    ]);
  });

  it('report a Step 3 that expects another number, and a CI that migrates after the tests or not at all', () => {
    const said = prose(section(PLAN, TASK)).find(({ text }) => /^Expected: PASS, \d+ tests and \d+ tests?\./.test(text))!;
    const asFound = [...PLAN];
    asFound[said.line - 1] = said.text.replace('18 tests', '17 tests');
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([`plan.md line ${said.line}: Step 3 of Task 4.3 expects 17 tests and 1 test, and the blocks of the plan hold 18 and 1.`]);
    const step = '      - run: npm run db:migrate:local\n';
    const tests = '      - run: npm run test:e2e\n';
    const after = file(WORKFLOW).replace(step, '').replace(tests, `${tests}${step}`);
    expect(after).not.toBe(file(WORKFLOW));
    expect(wrongIn(PLAN, { [WORKFLOW]: after })).toEqual([expect.stringContaining(`${WORKFLOW} does not apply the local migration before`)]);
    const never = file(WORKFLOW).replace(step, '');
    expect(never).not.toBe(file(WORKFLOW));
    expect(wrongIn(PLAN, { [WORKFLOW]: never })).toEqual([expect.stringContaining(`${WORKFLOW} does not apply the local migration before`)]);
  });

  it('report a B.3 that is silent on a section the design does not hold', () => {
    const asFound = edited(PLAN, [{ from: /^A section kept in `content\.sections` whose id the design does not hold/, to: '' }]);
    // The fault is in the copy of the plan, and nowhere else.
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual(['B.3 does not say that a section of the wording whose id the design does not hold is dropped, and not refused.']);
  });
});

// ---------- The migration the routes write through ----------

describe('the migration of Appendix I', () => {
  /** The names of the tables, or of the indexes the migration makes (not the ones SQLite makes for a key). */
  const names = (sqlite: ReturnType<typeof applied>, kind: 'table' | 'index'): string[] =>
    (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = ? ORDER BY name").all(kind) as { name: string }[]).map((one) => one.name).filter((name) => !name.startsWith('sqlite_'));

  it('is the file, and runs on SQLite, where it makes every table and index the routes and the cleanup use', () => {
    const given = text(block(PLAN, APPENDIX_I, /^`migrations\/0001_init\.sql`/).body);
    expect(file(MIGRATION)).toBe(given);
    const sqlite = applied(file(MIGRATION));
    // `photo_days` is the photo store's budget of a day (issue #213).
    expect(names(sqlite, 'table')).toEqual(['admins', 'designs', 'messages', 'one_time_links', 'photo_days', 'photos', 'rate_counts', 'versions']);
    expect(names(sqlite, 'index')).toEqual(['designs_created', 'designs_status', 'messages_design', 'photos_design', 'photos_one_design']);
  });

  it('did not run as the plan first wrote it: a photo had two primary keys, and no database could be made', () => {
    const asFound = text(block(PLAN, APPENDIX_I, /^`migrations\/0001_init\.sql`/).body).replace(
      "  id         TEXT NOT NULL,               -- the id the browser made: unguessable, and one design's alone\n",
      '  id         TEXT PRIMARY KEY,\n',
    );
    expect(asFound).not.toBe(file(MIGRATION));
    expect(() => applied(asFound)).toThrow('table "photos" has more than one primary key');
  });

  it('lets one design alone hold a photo id, so that a photo read by its id alone is never another design\'s', () => {
    const { store } = localEnv();
    const put = (id: string, kind: string, design: string) =>
      store.sqlite.prepare('INSERT INTO photos (id, design_id, kind, mime, width, height, bytes, created_at) VALUES (?, ?, ?, ?, 1, 1, 1, ?)').run(id, design, kind, 'image/webp', '2026-11-27T00:00:00.000Z');
    put('a-photo-id', 'master', 'design-one');
    put('a-photo-id', 'thumb', 'design-one');
    // The same id again is refused by the primary key in the same design and by the index in another, and a thumb of
    // another design by the primary key too.
    expect(() => put('a-photo-id', 'master', 'design-one')).toThrow('UNIQUE constraint failed: photos.id');
    expect(() => put('a-photo-id', 'master', 'design-two')).toThrow('UNIQUE constraint failed: photos.id');
    expect(() => put('a-photo-id', 'thumb', 'design-two')).toThrow('UNIQUE constraint failed: photos.id');
    expect((store.sqlite.prepare('SELECT design_id FROM photos').all() as { design_id: string }[]).map((one) => one.design_id)).toEqual(['design-one', 'design-one']);
    // Another id is another design's to hold.
    expect(() => put('another-id', 'master', 'design-two')).not.toThrow();
  });
});

// ---------- The spec and its helper, as a builder loads them ----------

/** What the helper's `sentDesign()` gives: the design and the wording of the fixture, with the names `POST /api/designs` reads. */
type Sent = { design: Record<string, unknown>; content: unknown; [name: string]: unknown };
type Helpers = { DUMMY: string; sentDesign: () => Sent };
const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as Helpers;
const spec = await loadSpec(SPEC, { '/tests/helpers/server.ts': helpers, '/tests/fixtures/seed.ts': { seed }, '/src/site/contract/catalog.ts': { catalog } });
const { DUMMY } = helpers;

describe('the end-to-end spec of Task 4.3, run against the Worker in Node', () => {
  it('holds the eighteen tests the plan states, each on `request` alone', () => {
    expect(spec).toHaveLength(18);
    expect(spec.filter((one) => !one.fixtures.every((name) => name === 'request'))).toEqual([]);
  });

  for (const one of spec) {
    it(one.title, async () => {
      await one.run({ request: api(worker.fetch!, localEnv().env) });
    });
  }
});

// ---------- Each refusal is made by its check (Step 4) ----------

type Fault = { what: string; edit: (source: string) => string; fails: string[] };

/** The tests of the spec whose title holds one of these, in the order of the spec. */
const testsAbout = (...words: string[]): string[] => spec.map((one) => one.title).filter((title) => words.some((word) => title.includes(word)));

const FAULTS: Fault[] = [
  {
    what: 'validateDesign is taken out',
    edit: (source) => source.replace('const checked = validateDesign(body.design, catalog);', 'const checked = { ok: true, design: body.design };'),
    fails: testsAbout('breaks the rules', 'a design with no header'),
  },
  {
    what: 'the wording check is taken out of checkBody',
    edit: (source) => source.replace('validateContent(content as Content, checked.design).filter((issue) => !MISSING.includes(issue.code))', '[]'),
    fails: testsAbout('a link to a script address', 'a text over its limit', 'a script address where a web address'),
  },
  {
    what: 'shapeIssues is taken out',
    edit: (source) => source.replace('shapeIssues(content, checked.design)', '[]'),
    fails: testsAbout('wording of the wrong shape'),
  },
  {
    what: 'the answer to a body that is not an object is taken out',
    edit: (source) => source.replace("if (!isObject(body)) throw new Refusal(400, 'invalid-json');", ''),
    fails: testsAbout('a body that is not JSON, or not an object'),
  },
  {
    what: 'the answer to a contact that is not an object is taken out',
    edit: (source) => source.replace("if (!isObject(body.contact)) throw new Refusal(400, 'invalid-json');", ''),
    fails: testsAbout('what is sent is checked: a body that is not JSON'),
  },
  {
    what: 'the reading of industry and starterId is taken out',
    edit: (source) => source.replace('optionalText(body.industry, TEXT_LIMIT)', 'null').replace('optionalText(body.starterId, TEXT_LIMIT)', 'null'),
    fails: testsAbout('an industry or a starting design'),
  },
  {
    what: 'the reading of the note is taken out, with the note itself',
    edit: (source) => source.replace('optionalText(body.note, NOTE_LIMIT)', 'null'),
    fails: testsAbout('Saving a sent design makes a new version', 'a note of another kind'),
  },
  {
    what: 'the bot check is taken out',
    edit: (source) => source.replaceAll('await human(request, env, body.turnstileToken);', ''),
    fails: testsAbout('the bot check is applied', 'the real rate limit'),
  },
  {
    what: 'the rate limit is taken out',
    edit: (source) => source.replaceAll(/await limited\(request, env, '(create|save|submit)'\);\n/g, ''),
    fails: testsAbout('the real rate limit'),
  },
  {
    what: 'the tick that says the terms were read is not asked for',
    edit: (source) => source.replace("if (body.agreed !== true) throw new Refusal(400, 'not-agreed');", ''),
    fails: testsAbout('refused until the visitor has agreed'),
  },
  {
    what: 'the wording is no longer asked to be complete before a design is sent',
    edit: (source) => source.replace("if (issues.length) throw new Refusal(400, 'wording-incomplete', { issues });", ''),
    fails: testsAbout('sending needs complete wording'),
  },
];

describe('each refusal of Task 4.3 fails without the check that makes it', () => {
  for (const { what, edit, fails } of FAULTS) {
    it(`and only its own tests fail when ${what}`, async () => {
      expect(fails.length, 'the spec holds a test of this refusal').toBeGreaterThan(0);
      const instead = await mutated(ROUTES_FILE, edit);
      expect((await runSpec(worker, spec, { instead, routes: OWN_ROUTES })).failed).toEqual(fails);
    });
  }

  it('and a check that moved is reported, never passed over', async () => {
    await expect(mutated(ROUTES_FILE, (source) => source.replace('a line no route holds', 'x'))).rejects.toThrow('The edit changed nothing');
  });
});

// ---------- What the routes store, and what they never answer ----------

type Store = ReturnType<typeof localEnv>['store'];
const design = (): Sent => helpers.sentDesign();
const contact = { name: 'Jo Smith', email: 'jo@example.com' };
const count = (store: Store, table: string): number => Number(store.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n);

describe('the routes of Task 4.3', () => {
  it('answer every request with the five security headers, a HEAD answer and each refusal included', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const key = (name: string) => ({ 'x-test-rate-key': name });
    const made = await request.post('/api/designs', { data: design(), headers: key('headers-1') });
    const { token } = (await made.json()) as { token: string };
    const sent = (agreed: boolean) => ({ contact, agreed, turnstileToken: DUMMY });
    const answers: [string, Answer][] = [['created', made]];
    const rest: [string, () => Promise<Answer>][] = [
      ['read', () => request.get(`/api/designs/${token}`)],
      ['read, as HEAD', () => request.head(`/api/designs/${token}`)],
      ['saved', () => request.put(`/api/designs/${token}`, { data: design(), headers: key('headers-2') })],
      ['sent', () => request.post(`/api/designs/${token}/submit`, { data: sent(true), headers: key('headers-3') })],
      ['sent without the tick', () => request.post(`/api/designs/${token}/submit`, { data: sent(false), headers: key('headers-4') })],
      ['a design that breaks the rules', () => request.post('/api/designs', { data: { ...design(), design: {} }, headers: key('headers-5') })],
      ['a body that is not an object', () => request.put(`/api/designs/${token}`, { data: '[]', headers: { 'content-type': 'application/json', ...key('headers-6') } })],
      ['no bot token', () => request.post('/api/designs', { data: { ...design(), turnstileToken: '' }, headers: key('headers-7') })],
      ['an unknown private link', () => request.get('/api/designs/not-a-real-link')],
      ['an unknown private link, to save', () => request.put('/api/designs/not-a-real-link', { data: design(), headers: key('headers-8') })],
      ['another method', () => request.get('/api/designs')],
      ['a body over the limit', () => request.post('/api/designs', { data: { big: 'x'.repeat(BODY_LIMIT) }, headers: key('headers-9') })],
    ];
    for (const [kind, send] of rest) answers.push([kind, await send()]);
    const statuses: Record<string, number> = {};
    for (const [kind, res] of answers) {
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers()[name.toLowerCase()], `${kind}: ${name}`).toBe(value);
      expect(res.headers()['cache-control'], `${kind}: never cached`).toBe('no-store');
      expect(res.headers()['x-robots-tag'], `${kind}: never indexed`).toBe('noindex');
      statuses[kind] = res.status();
    }
    expect(statuses).toEqual({
      created: 201,
      read: 200,
      'read, as HEAD': 200,
      saved: 200,
      sent: 200,
      'sent without the tick': 400,
      'a design that breaks the rules': 400,
      'a body that is not an object': 400,
      'no bot token': 403,
      'an unknown private link': 404,
      'an unknown private link, to save': 404,
      'another method': 405,
      'a body over the limit': 413,
    });
    // A HEAD answer is its GET with no body.
    const head = answers.find(([kind]) => kind === 'read, as HEAD')![1];
    expect(await head.text()).toBe('');
    expect(head.headers()).toEqual(answers.find(([kind]) => kind === 'read')![1].headers());
    // The sixth request of one key in a minute is refused by the rate limit, with the same headers.
    const same = key('headers-limit');
    for (let at = 0; at < 5; at++) expect((await request.post('/api/designs', { data: { ...design(), turnstileToken: '' }, headers: same })).status()).toBe(403);
    const sixth = await request.post('/api/designs', { data: { ...design(), turnstileToken: '' }, headers: same });
    expect(sixth.status()).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: 'too-many' });
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(sixth.headers()[name.toLowerCase()], name).toBe(value);
  });

  it('answer 400 to a hostile body, and never 500', async () => {
    const good = design();
    const deep = (depth: number): unknown => (depth === 0 ? 'x' : { deeper: deep(depth - 1) });
    const bodies: unknown[] = [
      '{',
      '[]',
      'null',
      '5',
      '"text"',
      'true',
      {},
      { design: 'x', content: 'y' },
      { design: null, content: null },
      { design: [], content: {} },
      { design: { v: 1, sections: 'x' }, content: { site: {}, sections: {} } },
      { design: { v: 1, sections: [null, 5, 'x'] }, content: { site: {}, sections: {} } },
      { design: { ...good.design, sections: [{ id: 'a', type: 'nope', layout: 1 }] }, content: good.content },
      { design: { ...good.design, theme: {}, colours: [] }, content: good.content },
      { design: good.design, content: [] },
      { design: good.design, content: { site: [], sections: null } },
      { design: good.design, content: { site: { address: 5, hours: 'x', areas: {}, social: [null], logo: 3 }, sections: { footer: { links: [1] } } } },
      { design: good.design, content: { site: { businessName: 'x'.repeat(100_000) }, sections: {} } },
      { design: good.design, content: { site: deep(300), sections: {} } },
      { ...good, industry: { a: 1 }, starterId: 5 },
      { ...good, industry: 'x'.repeat(5_000) },
      { ...good, turnstileToken: { token: DUMMY } },
      { ...good, turnstileToken: 'x'.repeat(3_000) },
      JSON.parse('{"design": {}, "content": {}, "__proto__": {"x": 1}}'),
    ];
    for (const [at, body] of bodies.entries()) {
      const named = JSON.stringify(body)?.slice(0, 60);
      const res = await api(worker.fetch!, localEnv().env).post('/api/designs', { data: body, headers: { 'x-test-rate-key': `hostile-${at}` } });
      expect([400, 403], named).toContain(res.status());
      if (res.status() === 400) expect(await res.json(), named).toMatchObject({ ok: false, error: expect.any(String) });
    }
    // The same on the other two routes, on a design of their own.
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: good })).json()) as { token: string };
    const toSave: unknown[] = ['{', '[]', 'null', '5', '"text"', { design: null, content: null }, { ...good, note: { a: 1 } }, { ...good, note: 'x'.repeat(5_000) }];
    for (const [at, data] of toSave.entries()) {
      const named = JSON.stringify(data)?.slice(0, 60);
      const res = await request.put(`/api/designs/${token}`, { data, headers: { 'content-type': 'application/json', 'x-test-rate-key': `hostile-put-${at}` } });
      expect(res.status(), named).toBe(400);
    }
    const toSend: unknown[] = [
      '{',
      '[]',
      'null',
      '5',
      { contact: [], agreed: true, turnstileToken: DUMMY },
      { contact: 'x', agreed: true, turnstileToken: DUMMY },
      { contact: {}, agreed: true, turnstileToken: DUMMY },
      { contact: { name: 'Jo Smith' }, agreed: true, turnstileToken: DUMMY },
      { contact: { email: 'jo@example.com' }, agreed: true, turnstileToken: DUMMY },
      { contact: { email: 5, name: 'Jo Smith' }, agreed: true, turnstileToken: DUMMY },
      { contact: { email: 'x'.repeat(5_000), name: 'Jo Smith' }, agreed: true, turnstileToken: DUMMY },
      { contact: { email: 'not an address', name: 'Jo Smith' }, agreed: true, turnstileToken: DUMMY },
    ];
    for (const [at, data] of toSend.entries()) {
      const named = JSON.stringify(data)?.slice(0, 60);
      const res = await request.post(`/api/designs/${token}/submit`, { data, headers: { 'content-type': 'application/json', 'x-test-rate-key': `hostile-send-${at}` } });
      expect(res.status(), named).toBe(400);
      expect(await res.json(), named).toEqual({ ok: false, error: 'invalid-json' });
    }
    // Nothing of that was stored: the design is as it was made.
    expect(['designs', 'versions', 'messages'].map((table) => count(store, table))).toEqual([1, 1, 0]);
  });

  it('store no private link and no address, and the contact details only where the owner reads them', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const address = { 'cf-connecting-ip': '203.0.113.9', 'x-test-rate-key': 'store-1' };
    const { id, token } = (await (await request.post('/api/designs', { data: design(), headers: address })).json()) as { id: string; token: string };
    await request.post(`/api/designs/${token}/submit`, { data: { contact: { ...contact, businessName: 'Northside Café', town: 'Northside' }, agreed: true, turnstileToken: DUMMY }, headers: address });
    const tables = (store.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((one) => one.name);
    const stored = tables.map((table) => JSON.stringify(store.sqlite.prepare(`SELECT * FROM ${table}`).all())).join('\n');
    expect(tables).toEqual(expect.arrayContaining(['designs', 'versions', 'messages', 'photos', 'rate_counts']));
    expect(stored).not.toContain(token);
    expect(stored).not.toContain('203.0.113.9');
    expect(stored).not.toContain('store-1');
    const row = store.sqlite.prepare('SELECT * FROM designs').get() as Record<string, unknown>;
    expect(row).toMatchObject({ id, token_hash: tokenHash(token), status: 'new', library_version: '1', industry: 'food', current_version: 1, approved_version: null, paid_status: 'unpaid' });
    expect(row.submitted_at).toBe(row.updated_at);
    expect(JSON.parse(row.contact_json as string)).toEqual({ name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside', marketingOptIn: false, agreedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    expect(['versions', 'messages', 'photos'].map((table) => count(store, table))).toEqual([1, 0, 0]);
  });

  it('keep what the visitor asked for as news, and the time of the tick, as the stored record', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    await request.post(`/api/designs/${token}/submit`, { data: { contact: { ...contact, marketingOptIn: true, about: '   ' }, agreed: true, turnstileToken: DUMMY }, headers: { 'x-test-rate-key': 'store-2' } });
    const stored = JSON.parse((store.sqlite.prepare('SELECT contact_json FROM designs').get() as Record<string, unknown>).contact_json as string);
    expect(stored).toMatchObject({ name: 'Jo Smith', email: 'jo@example.com', marketingOptIn: true });
    expect(stored).not.toHaveProperty('about');
  });

  it('count in the database when the binding of the rate limit is missing, and never by an address', async () => {
    const { env, store } = localEnv({ SUBMIT_LIMITER: undefined });
    const codes: number[] = [];
    for (let at = 0; at < 6; at++) codes.push((await api(worker.fetch!, env).post('/api/designs', { data: design(), headers: { 'cf-connecting-ip': '203.0.113.9' } })).status());
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
    const rows = store.sqlite.prepare('SELECT * FROM rate_counts').all() as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ signature: expect.stringMatching(/^[0-9a-f]{64}$/), hits: 6 });
    expect(JSON.stringify(rows)).not.toContain('203.0.113.9');
  });

  it('log a failure with the name of the route and never the path, which holds a private link', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { env } = localEnv({ DB: { prepare: () => { throw new Error('the database is away'); } } });
      const res = await api(worker.fetch!, env).put('/api/designs/s3cret-token-of-a-private-link', { data: design(), headers: { 'x-test-rate-key': 'log-1' } });
      expect(res.status()).toBe(500);
      expect(await res.json()).toEqual({ ok: false, error: 'server-error' });
      expect(log.mock.calls).toHaveLength(1);
      const said = log.mock.calls.flat().map(String).join(' ');
      expect(said).toContain('PUT /api/designs/:token');
      expect(said).not.toContain('s3cret-token');
    } finally {
      log.mockRestore();
    }
  });

  it('answer an unknown private link as a missing route, so the two cannot be told apart', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const unknown = await request.get('/api/designs/not-a-real-link');
    const missing = await request.get('/api/nope');
    expect([unknown.status(), await unknown.json(), unknown.headers()]).toEqual([missing.status(), await missing.json(), missing.headers()]);
  });

  it('store nothing on a refusal', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const before = ['designs', 'versions', 'messages'].map((table) => count(store, table));
    for (const data of [{ ...design(), design: {} }, { ...design(), content: { site: [], sections: {} } }, { ...design(), note: [] }]) {
      expect((await request.put(`/api/designs/${token}`, { data, headers: { 'x-test-rate-key': 'store-3' } })).status()).toBe(400);
    }
    expect(['designs', 'versions', 'messages'].map((table) => count(store, table))).toEqual(before);
  });

  it('make a note a message by the client, tied to its version, and a blank note no message', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    expect((await request.put(`/api/designs/${token}`, { data: { ...design(), note: '   ' }, headers: { 'x-test-rate-key': 'note-1' } })).status()).toBe(200);
    expect(count(store, 'messages')).toBe(0);
    expect((await request.put(`/api/designs/${token}`, { data: { ...design(), note: '  Moved the FAQ up  ' }, headers: { 'x-test-rate-key': 'note-2' } })).status()).toBe(200);
    const id = (store.sqlite.prepare('SELECT id FROM designs').get() as Record<string, unknown>).id;
    expect(store.sqlite.prepare('SELECT * FROM messages').get()).toMatchObject({ design_id: id, author_role: 'client', visibility: 'client', section_id: null, version_number: 1, body: 'Moved the FAQ up' });
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { messages: unknown[] };
    expect(state.messages).toMatchObject([{ body: 'Moved the FAQ up', authorRole: 'client' }]);
  });

  it('call nobody in development with the test secret, and the guard stops a route that would call', async () => {
    const request = api(worker.fetch!, localEnv().env);
    // In development, with the published test secret, the published dummy token passes and nothing is called.
    expect((await request.post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } })).status()).toBe(201);
    expect(NETWORK.attempts).toEqual([]);
    // With another secret the token is sent to Cloudflare to be checked: that is the call a test must never make.
    const production = api(worker.fetch!, localEnv({ ENV: 'production', TURNSTILE_SECRET_KEY: 'a-made-up-secret-of-no-service' }).env);
    expect((await production.post('/api/designs', { data: { ...design(), turnstileToken: 'a-token-that-is-not-the-dummy' } })).status()).toBe(403);
    expect(NETWORK.attempts).toEqual(['https://challenges.cloudflare.com/turnstile/v0/siteverify']);
    // This test made the one call on purpose; every other test must make none.
    NETWORK.attempts.length = 0;
  });
});

// ---------- After the security review of #210 ----------

/** A body that gives some bytes and then fails, as a line that goes down does. */
const failing = (): ReadableStream<Uint8Array> => {
  let pulls = 0;
  return new ReadableStream<Uint8Array>({
    pull: (controller) => {
      if (pulls++ === 0) controller.enqueue(new TextEncoder().encode('{"design":'));
      else setTimeout(() => controller.error(new Error('the line went down')), 5);
    },
  });
};

/** A request whose body arrives as a stream that fails, straight to the Worker. */
const streamed = (env: Env, path: string, method: string): Promise<Response> =>
  worker.fetch!(new Request(`${ORIGIN}${path}`, { method, body: failing(), duplex: 'half', headers: { 'content-type': 'application/json' } } as RequestInit) as Parameters<NonNullable<typeof worker.fetch>>[0], env, {
    waitUntil() {},
  } as never);

describe('after the security review of #210', () => {
  it('answers 400 to a stream that fails while its body is read, on each route that reads one, and logs nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const [method, path] of [['POST', '/api/designs'], ['PUT', `/api/designs/${token}`], ['POST', `/api/designs/${token}/submit`]] as const) {
        const res = await streamed(env, path, method);
        expect(res.status, path).toBe(400);
        expect(await res.json(), path).toEqual({ ok: false, error: 'invalid-json' });
      }
      expect(log.mock.calls).toEqual([]);
      expect(['designs', 'versions'].map((table) => count(store, table))).toEqual([1, 1]);
    } finally {
      log.mockRestore();
    }
  });

  it('answers 503 not-configured when the secret of the bot check is missing, as Part 4 says, and stays closed', async () => {
    // No secret at all, and the published test secret outside development, which is no secret there.
    for (const over of [{ TURNSTILE_SECRET_KEY: undefined }, { ENV: 'production' }]) {
      const named = JSON.stringify(over);
      const made = await api(worker.fetch!, localEnv(over).env).post('/api/designs', { data: { ...design(), turnstileToken: DUMMY } });
      expect(made.status(), named).toBe(503);
      expect(await made.json(), named).toEqual({ ok: false, error: 'not-configured' });
    }
    // So does sending a design that was made where the secret is set.
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const sent = await api(worker.fetch!, localEnv({ TURNSTILE_SECRET_KEY: undefined }).env).post(`/api/designs/${token}/submit`, { data: { contact, agreed: true, turnstileToken: DUMMY } });
    expect(sent.status()).toBe(503);
    expect(await sent.json()).toEqual({ ok: false, error: 'not-configured' });
    expect((store.sqlite.prepare('SELECT status FROM designs').get() as { status: string }).status).toBe('draft');
  });

  it('refuses a wording that holds a name the format does not hold, and stores nothing', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const body = design();
    const content = body.content as Record<string, Record<string, unknown>>;
    const site = content.site!;
    const sections = content.sections as Record<string, Record<string, unknown>>;
    const hero = sections.hero!;
    const faq = sections.faq!;
    const contactSection = sections.contact!;
    const footer = sections.footer!;
    // Padding in every place a wording has: its root, the site, a name's inside, an item of a list, a button, a photo and its focus, and a section.
    const padded = {
      ...content,
      extra: 'x'.repeat(200_000),
      site: { ...site, padding: 1, address: { ...(site.address as Record<string, unknown>), padding: 1 }, hours: [{ ...((site.hours as Record<string, unknown>[])[0]!), padding: 1 }] },
      sections: {
        ...sections,
        hero: {
          ...hero,
          padding: 1,
          primaryButton: { ...(hero.primaryButton as Record<string, unknown>), padding: 1 },
          facts: [{ ...((hero.facts as Record<string, unknown>[])[0]!), padding: 1 }],
          photo: { photoId: 'a-photo', alt: 'A photo', padding: 1, focus: { x: 1, y: 2, padding: 3 } },
        },
        faq: { ...faq, items: [{ ...((faq.items as Record<string, unknown>[])[0]!), padding: 1 }] },
        contact: { ...contactSection, fields: { ...(contactSection.fields as Record<string, unknown>), padding: true } },
        footer: { ...footer, links: [{ ...((footer.links as Record<string, unknown>[])[0]!), padding: 1 }] },
      },
    };
    const res = await request.put(`/api/designs/${token}`, { data: { design: body.design, content: padded }, headers: { 'x-test-rate-key': 'padded' } });
    expect(res.status()).toBe(400);
    const answer = (await res.json()) as { error: string; issues: { sectionId: string; path: string; code: string; message: string }[] };
    expect(answer.error).toBe('invalid-content');
    const places = answer.issues.map((one) => `${one.sectionId}:${one.path}`);
    expect(places).toHaveLength(12);
    expect(places).toEqual(
      expect.arrayContaining([
        'site:extra',
        'site:padding',
        'site:address.padding',
        'site:hours.0.padding',
        'hero:padding',
        'hero:primaryButton.padding',
        'hero:facts.0.padding',
        'hero:photo.padding',
        'hero:photo.focus.padding',
        'faq:items.0.padding',
        'contact:fields.padding',
        'footer:links.0.padding',
      ]),
    );
    expect(answer.issues.every((one) => one.code === 'BAD_FORMAT')).toBe(true);
    // The padding is named, never repeated back.
    expect(JSON.stringify(answer)).not.toContain('xxxxx');
    expect(['versions', 'messages'].map((table) => count(store, table))).toEqual([1, 0]);
  });

  it('holds every wording the fixture builds, for every section type and every size, as the page writes it', async () => {
    const { buildFixtureContent } = await import('../../src/site/spec/fixtures');
    const { SECTION_TYPES } = await import('../../src/site/spec/design');
    const { shapeIssues } = await import('../../src/server/routes/designs');
    const ofEveryType = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })) } as Design;
    for (const size of ['default', 'long', 'min', 'many', 'special'] as const) {
      expect(shapeIssues(buildFixtureContent(ofEveryType, size), ofEveryType), size).toEqual([]);
    }
  });

  it('drops a section the design does not hold, and stores nothing of it', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const body = design();
    const content = body.content as Record<string, Record<string, unknown>>;
    // Two sections the design does not hold: one padded, one not even an object. Neither is read, so neither is stored.
    const padded = { ...content, sections: { ...content.sections, 'a-section-the-design-does-not-hold': { pad: 'x'.repeat(200_000) }, 'another-one': 'not even an object' } };
    const saved = await request.put(`/api/designs/${token}`, { data: { design: body.design, content: padded }, headers: { 'x-test-rate-key': 'orphan' } });
    expect(saved.status()).toBe(200);
    const stored = (store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json;
    expect(stored).not.toContain('a-section-the-design-does-not-hold');
    expect(stored).not.toContain('xxxxx');
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { current: { content: { sections: Record<string, unknown> } } };
    expect(Object.keys(state.current.content.sections).sort()).toEqual(['contact', 'faq', 'footer', 'header', 'hero']);
  });

  it('still refuses a section the design holds whose wording is not an object', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: design() })).json()) as { token: string };
    const body = design();
    const content = body.content as Record<string, Record<string, unknown>>;
    const res = await request.put(`/api/designs/${token}`, { data: { ...body, content: { ...content, sections: { ...content.sections, hero: 'not an object' } } }, headers: { 'x-test-rate-key': 'held' } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'hero', path: '' }] });
    expect(count(store, 'versions')).toBe(1);
  });
});
