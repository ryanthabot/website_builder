import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import type { InboxRow } from '../../src/admin/api';
import { AdminShell } from '../../src/admin/AdminShell';
import { InboxTable, arrived, themeName } from '../../src/admin/InboxTable';
import { CountCards, NO_MATCH, signInAgain } from '../../src/admin/pages/DashboardPage';
import { PAID, StatusBadge, STATUS } from '../../src/admin/StatusBadge';
import { ApiError } from '../../src/shared/api';
import { all, named, parse, roles, text, type Markup } from './builder-markup';
import { blocks, edited, prose, readPlan, section, testsOf, type Block, type Plan } from './plan-read';
import { api, closeTheNetwork, loadModule, localEnv } from './server-local';
/**
 * Issue #240, Task 4.9. The dashboard and the inbox, as tests/e2e/admin-dashboard.spec.ts finds them, read from the
 * markup in Node, and what that spec cannot show on its own: why its first test picks its row by the link to the
 * design it made (against the real Worker, with the database in memory); that a row links to this tool alone; that
 * whatever the server answered is drawn as text; and that the shell draws nothing of a design before it knows who
 * is signed in.
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing tried.
const NETWORK = closeTheNetwork();
afterEach(() => {
  expect(NETWORK.attempts).toEqual([]);
  vi.restoreAllMocks();
});
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.9: /;
const HELPERS = 'tests/helpers/server.ts';
const SPEC = 'tests/e2e/admin-dashboard.spec.ts';
const OWN = 'tests/unit/admin-dashboard.test.tsx';
const ROUTES = 'src/builder/app.tsx';
/** The files Task 4.9 gives as blocks of the plan: the spec by the heading above it, this file by the line that names it. */
const HELD = [SPEC, OWN];

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text_ = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !line.endsWith("from '../helpers/vite';"));

/** The block of a section that gives `path`: the spec by the heading above it, this file by the line that names it. */
function blockOf(given: Block[], path: string): Block | undefined {
  return given.find((one) => (path === SPEC ? one.before === '- [ ] **Step 1: Write the failing test**' : one.before === `\`${path}\`:`));
}

/** What is wrong with the files Task 4.9 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const counts: Record<string, number> = {};
  for (const path of HELD) {
    const found = blockOf(given, path);
    if (!found) {
      wrong.push(`Task 4.9 gives no block that names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text_(found.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) counts[path] = testsOf(found).length;
  }
  // The spec takes the helper through `library()` (K.3), and imports nothing else of the project directly.
  const spec = blockOf(given, SPEC);
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    if (!spec.body.some((line) => line.includes('library<') && line.includes(`'/${HELPERS}'`))) wrong.push(`${SPEC} does not take /${HELPERS} through \`library()\`.`);
    // Every test's design has the same business name, and the inbox lists the newest first: the row is the one whose link opens the design the test made.
    if (!spec.body.some((line) => line.includes('a[href="/admin/designs/${a.id}"]'))) wrong.push(`${SPEC} does not pick the row of the first test by the link to the design that test made, so it opens whichever design was sent last.`);
    // Playwright's `request` fixture is isolated from the page: a sign-in made on it never reaches the page. The calls go through `context.request`.
    if (spec.body.some((line) => line.includes('{ page, request }')) || !spec.body.some((line) => line.includes('context.request'))) wrong.push(`${SPEC} makes its calls on the isolated request fixture, whose cookies never reach the page: a test signs in there and its page is sent to the login page.`);
  }
  // Step 3 says how many tests pass, and the block holds that many.
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.9 does not say how many tests it expects.');
  else {
    const expected = Number(said.text.match(/\d+/)![0]);
    if (expected !== counts[SPEC]) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.9 expects ${expected} tests, and the block of the plan holds ${counts[SPEC] ?? 0}.`);
  }
  const words = prose(task).map(({ text: line }) => line).join('\n');
  for (const path of [ROUTES, OWN]) if (!words.includes(`\`${path}\``)) wrong.push(`Task 4.9 does not list ${path}.`);
  return wrong;
}

/** The lines the plan first wrote, which cannot do what the task asks. */
const PLAN_FIRST_WROTE = {
  helper: "import { adminSession, createDesign, submitDesign } from '../helpers/server';",
  row: "  const row = page.getByRole('row').filter({ hasText: 'Northside Café' }).first();",
};

describe("the files of Task 4.9 are the plan's text", () => {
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

  it("report the spec as the plan first wrote it: the helper imported directly, and the first row of a name every design has", () => {
    const asFound = edited(PLAN, [{ from: /^const \{ adminSession, createDesign, submitDesign \} = await library/, to: PLAN_FIRST_WROTE.helper }]);
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE.helper)}`,
      `${SPEC} does not take /${HELPERS} through \`library()\`.`,
    ]);
    // A pattern that names the line of the spec's block, and not the line of this file, which holds the same words in a string.
    const firstRow = edited(PLAN, [{ from: /^ {2}const row = page\.getByRole\('row'\)\.filter\(\{ has: page\.locator/, to: PLAN_FIRST_WROTE.row }]);
    expect(firstRow).not.toEqual(PLAN);
    expect(wrongIn(firstRow)).toEqual([`${SPEC} is not the block of the plan that gives it, line for line.`, expect.stringContaining('does not pick the row of the first test by the link')]);
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line))!;
    const other = PLAN.slice();
    other[said.line - 1] = said.text.replace('2 tests', '3 tests');
    expect(other).not.toEqual(PLAN);
    expect(wrongIn(other)).toEqual([expect.stringContaining('Step 3 of Task 4.9 expects 3 tests')]);
  });

  it('report the spec as the plan first wrote it: signed in on the isolated request fixture, whose cookies never reach the page', () => {
    const out = PLAN.slice();
    const spec = blockOf(blocks(section(PLAN, TASK)), SPEC)!;
    for (let at = spec.line - 1; at < spec.line - 1 + spec.body.length; at++) {
      out[at] = PLAN[at]!.trim() === 'const request = context.request;' ? '' : PLAN[at]!.replace('async ({ page, context }) => {', 'async ({ page, request }) => {');
    }
    expect(out).not.toEqual(PLAN);
    expect(wrongIn(out)).toEqual([`${SPEC} is not the block of the plan that gives it, line for line.`, expect.stringContaining('isolated request fixture')]);
  });
});

// ---------- The helper, as a builder loads it ----------

const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as typeof import('../helpers/server');
/** The helper takes the `request` of Playwright; the harness gives the methods it uses. */
const forHelper = (request: ReturnType<typeof api>): APIRequestContext => request as unknown as APIRequestContext;

// ---------- The page, read from the markup ----------

const ISO = '2026-11-28T14:05:00.000Z';
const TYPED = '<img src=x onerror=alert(1)>';
const COUNTS = { new: 3, inReview: 5, changesRequested: 2, approved: 7, notDownloaded: 1 };
const NAMES = ['New', 'In review', 'Changes requested', 'Approved', 'Not downloaded yet'];
const FILTERS = ['new', 'in_review', 'changes_requested', 'approved', 'not_downloaded'];
const page = (element: unknown): Markup => parse(render(element as never));
const cards = (active?: string): Markup => page(<CountCards counts={COUNTS} active={active} />);
const row = (over: Partial<InboxRow> = {}): InboxRow => ({ id: 'd1', businessName: 'Northside Café', contactName: 'Jo Smith', email: 'jo@example.com', town: 'Northside', industry: 'food', theme: 'sunlit', status: 'new', paidStatus: 'unpaid', currentVersion: 3, approvedVersion: null, createdAt: ISO, submittedAt: ISO, downloadCount: 0, sectionCount: 5, ...over });
const table = (rows: InboxRow[], empty = ''): Markup => page(<InboxTable rows={rows} empty={empty} />);
const hrefs = (root: Markup): (string | undefined)[] => all(root, (one) => one.name === 'a').map((one) => one.attrs.href);

/** The elements a text is written in and no child element is, as Playwright's getByText finds them. */
function innermost(root: Markup, wanted: RegExp): Markup[] {
  return all(root, (one) => wanted.test(text(one)) && !one.children.some((child) => wanted.test(text(child))));
}

describe('the dashboard, as tests/e2e/admin-dashboard.spec.ts finds it', () => {
  it('the count cards are the five the plan names, each a heading with its number, and "New" names one heading alone', () => {
    const root = cards();
    const headings = all(root, (one) => one.name === 'h2').map((one) => text(one));
    expect(headings).toEqual(NAMES);
    // As `getByRole('heading', { name: 'New' })` finds them, by a part of the name and without regard to case.
    expect(all(root, (one) => ['h1', 'h2', 'h3'].includes(one.name)).filter((one) => text(one).toLowerCase().includes('new'))).toHaveLength(1);
    for (const name of NAMES) expect(text(root), name).toContain(String(Object.values(COUNTS)[NAMES.indexOf(name)]));
    expect(hrefs(root)).toEqual(FILTERS.map((one) => `/admin?status=${one}`));
  });

  it('a card that is the filter of the moment says so, and the others say nothing', () => {
    const current = all(cards('approved'), (one) => one.attrs['aria-current'] !== undefined).map((one) => [one.attrs['aria-current'], text(one)]);
    expect(current).toEqual([['true', 'Approved7']]);
    expect(all(cards(), (one) => one.attrs['aria-current'] !== undefined)).toEqual([]);
  });

  it('the inbox is a table: one row a design, and a link in each row that opens it and another that opens its demo', () => {
    const root = table([row(), row({ id: 'd2', businessName: 'Bakertown Bakery', status: 'approved', paidStatus: 'deposit' })]);
    const rows = roles(root, 'row');
    expect(rows).toHaveLength(3);
    const mine = rows.filter((one) => text(one).includes('Northside Café'));
    expect(mine).toHaveLength(1);
    const links = all(mine[0]!, (one) => one.name === 'a');
    expect(links.filter((one) => /Northside Café/.test(named(one)))).toEqual([expect.objectContaining({ attrs: expect.objectContaining({ href: '/admin/designs/d1' }) })]);
    expect(links.filter((one) => named(one) === 'View template').map((one) => one.attrs)).toEqual([expect.objectContaining({ href: '/admin/designs/d1/demo?v=3', target: '_blank', rel: 'noopener' })]);
    expect(text(mine[0]!)).toContain('Jo Smith');
    expect(text(mine[0]!)).toContain('Northside');
    expect(text(mine[0]!)).toContain(themeName('sunlit'));
    for (const href of hrefs(root)) expect(href?.startsWith('/admin/'), href).toBe(true);
  });

  it('says so, once, when nothing matches, and shows what was typed as text', () => {
    const root = table([], NO_MATCH(TYPED, ''));
    expect(innermost(root, /No designs match/)).toHaveLength(1);
    expect(text(root)).toContain(`No designs match “${TYPED}”`);
    expect(render(<InboxTable rows={[]} empty={NO_MATCH(TYPED, '')} />)).not.toContain('<img');
    expect(all(root, (one) => one.name === 'img')).toEqual([]);
  });

  it('draws whatever the server answered as text, and no element of it as markup', () => {
    const html = render(<InboxTable rows={[row({ businessName: TYPED, contactName: TYPED, town: TYPED, theme: TYPED, status: TYPED, paidStatus: TYPED })]} empty="" />);
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
    const root = parse(html);
    expect(all(root, (one) => ['img', 'script', 'iframe', 'style'].includes(one.name))).toEqual([]);
    for (const link of all(root, (one) => one.name === 'a')) expect(link.attrs.href?.startsWith('/admin/designs/d1'), link.attrs.href).toBe(true);
  });

  it('a status is a badge with its word, and a value the page does not know is shown as it came', () => {
    for (const [value, word] of Object.entries(STATUS)) expect(text(page(<StatusBadge value={value} />))).toBe(word);
    for (const [value, word] of Object.entries(PAID)) expect(text(page(<StatusBadge value={value} kind="paid" />))).toBe(word);
    expect(text(page(<StatusBadge value="TBD" />))).toBe('TBD');
  });

  it('when it arrived is a day, a month and a time, in the clock of whoever reads it, and a text that is no moment says nothing', () => {
    // The minutes and the hour are the reader's, so only the shape is held.
    expect(arrived(ISO)).toMatch(/^\d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/);
    expect(arrived(null)).toBe('');
    expect(arrived('yesterday')).toBe('');
  });

  it('the shell draws nothing of a design before it knows who is signed in', () => {
    const html = render(<AdminShell><InboxTable rows={[row()]} empty="" /></AdminShell>);
    expect(html).not.toContain('Northside Café');
    expect(html).not.toContain('jo@example.com');
    expect(html).toContain('We are checking your session');
  });
});

// ---------- A session that ended ----------

describe('a call the server refuses', () => {
  it('sends to the login page on 401 and on 403, and on nothing else', () => {
    const went: string[] = [];
    vi.stubGlobal('location', { replace: (to: string) => went.push(to), origin: 'http://builder.test', search: '', pathname: '/admin' });
    expect(signInAgain(new ApiError(401, 'unauthorized'))).toBe(true);
    expect(signInAgain(new ApiError(403, 'cross-origin'))).toBe(true);
    expect(signInAgain(new ApiError(404, 'not-found'))).toBe(false);
    expect(signInAgain(new ApiError(500, 'server-error'))).toBe(false);
    expect(signInAgain(new TypeError('Failed to fetch'))).toBe(false);
    expect(went).toEqual(['/admin/login', '/admin/login']);
  });
});

// ---------- The inbox, against the real Worker ----------

describe('why the first test picks its row by the design it made, read from the real Worker', () => {
  it('lists the newest first, so the first design with a name every design has is the one sent last', async () => {
    const request = api(worker.fetch!, localEnv().env);
    await helpers.adminSession(forHelper(request));
    const a = await helpers.createDesign(forHelper(request));
    await helpers.submitDesign(forHelper(request), a.token);
    const b = await helpers.createDesign(forHelper(request));
    await helpers.submitDesign(forHelper(request), b.token);
    const inbox = (await (await request.get('/api/admin/designs')).json()) as { designs: { id: string; businessName: string }[]; page: number; pages: number };
    expect(inbox.designs.map((one) => one.id)).toEqual([b.id, a.id]);
    // What the plan first hoped: that the first row named Northside Café opens the design the test made. It is the other one.
    expect(inbox.designs[0]!.businessName).toBe('Northside Café');
    expect(inbox.designs[0]!.id).not.toBe(a.id);
    // The row of the design the test made is found by its link, wherever it stands.
    expect(inbox.designs.find((one) => `/admin/designs/${one.id}` === `/admin/designs/${a.id}`)?.id).toBe(a.id);
    const overview = (await (await request.get('/api/admin/overview')).json()) as { counts: { new: number } };
    expect(overview.counts.new).toBe(2);
  });

  it('a search by a name no design has answers no design, and by an id answers that one alone', async () => {
    const request = api(worker.fetch!, localEnv().env);
    await helpers.adminSession(forHelper(request));
    const a = await helpers.createDesign(forHelper(request));
    await helpers.submitDesign(forHelper(request), a.token);
    const none = (await (await request.get('/api/admin/designs?q=no-such-business-xyz')).json()) as { designs: unknown[]; pages: number };
    expect(none.designs).toEqual([]);
    expect(none.pages).toBe(1);
    const one = (await (await request.get(`/api/admin/designs?q=${a.id}`)).json()) as { designs: { id: string }[] };
    expect(one.designs.map((each) => each.id)).toEqual([a.id]);
  });
});
