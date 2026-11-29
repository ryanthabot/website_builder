import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Route } from '@playwright/test';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { seed } from '../fixtures/seed';
import worker from '../../src/server/index';
import { design } from '../../src/builder/state';
import * as adminApi from '../../src/admin/api';
import type { AdminDesign } from '../../src/admin/api';
import { Composer, sendMessage, Thread } from '../../src/admin/Conversation';
import { notOpenedLine, PhotosPanel, photosOf } from '../../src/admin/PhotosPanel';
import { SummaryPanel } from '../../src/admin/SummaryPanel';
import { NOT_APPROVED, VersionList } from '../../src/admin/VersionList';
import { clientLink, DesignHead, panelFailure, Tabs, ViewTemplate } from '../../src/admin/pages/DesignPage';
import { saveChange, saveFailure } from '../../src/admin/pages/EditDesignPage';
import { ApiError } from '../../src/shared/api';
import { startEditing } from '../../src/review/EditPage';
import { all, labelled, named, parse, roles, text, type Markup } from './builder-markup';
import { blocks, edited, prose, readPlan, section, testsOf, type Block, type Plan } from './plan-read';
import { api, closeTheNetwork, loadModule, localEnv, mutated, runSpec, type Routes, type SpecTest } from './server-local';
import { installApiMock, lastApiState, seedDesign } from '../helpers/api';
/**
 * Issue #240, Task 4.10. The page of one design, as tests/e2e/admin-design.spec.ts finds it, read from the markup in
 * Node, and what that spec cannot show on its own: that the token of the private link is in no markup before the
 * owner's click; that whatever the server answered is drawn as text; that every link stays in the tool; that the
 * administrator's save goes to the plan's route with the note as text and that a refusal says the page's own
 * sentence; and, against the real Worker, the three faults the plan's spec had.
 */

// No route may reach the network. `fetch` is replaced before any test runs, and each test ends by checking that nothing
// tried. A test that answers the double in place of the network puts the guard back when it ends.
const NETWORK = closeTheNetwork();
const GUARD = globalThis.fetch;
afterEach(() => {
  expect(NETWORK.attempts).toEqual([]);
  vi.unstubAllGlobals();
  vi.stubGlobal('fetch', GUARD);
});
afterAll(() => vi.unstubAllGlobals());

const ROOT = process.cwd();
const PLAN = readPlan();
const TASK = /^### Task 4\.10: /;
const HELPERS = 'tests/helpers/server.ts';
const FIXTURE = 'tests/fixtures/input.ts';
const SPEC = 'tests/e2e/admin-design.spec.ts';
/** The spec that measures the look (after the review of PR #249). */
const LOOK = 'tests/e2e/admin-look.spec.ts';
const OWN = 'tests/unit/admin-design.test.tsx';
const ROUTES = 'src/builder/app.tsx';
const OLDER = 'tests/unit/admin-pages.test.tsx';
/** The files of earlier tasks this task changes a little, which its text has to list. */
const TOUCHED = ['src/admin/AdminShell.tsx', 'src/admin/InboxTable.tsx'];
/** The files Task 4.10 gives as blocks of the plan: the spec by the heading above it, the others by the line that names them. */
const HELD = [SPEC, OWN, LOOK];

function blockOf(given: Block[], path: string): Block | undefined {
  return given.find((one) => (path === SPEC ? one.before === '- [ ] **Step 1: Write the failing test**' : one.before === `\`${path}\`:`));
}

/** The text of a file of the repository, with LF line endings. */
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text_ = (body: string[]): string => `${body.join('\n')}\n`;
const quoted = (line: string): string => line.trim().slice(0, 100);

/** The imports of a test in Playwright that load the library, or a helper that needs it, directly: it takes them through `library()` (K.3). The helpers of Vite and of the builder need none as a value: the builder's takes the double through `library()` itself. */
const directImports = (spec: string[]): string[] => spec.filter((line) => /^import .* from '\.\.?\//.test(line) && !/from '\.\.\/helpers\/(vite|builder)'/.test(line));

/** What is wrong with the files Task 4.10 gives, as a report says it. Nothing wrong gives an empty list. */
function wrongIn(plan: Plan, files: Record<string, string> = {}): string[] {
  const wrong: string[] = [];
  const task = section(plan, TASK);
  const given = blocks(task);
  const counts: Record<string, number> = {};
  for (const path of HELD) {
    const found = blockOf(given, path);
    if (!found) {
      wrong.push(`Task 4.10 gives no block that names ${path}, and this reads one.`);
      continue;
    }
    if ((files[path] ?? file(path)) !== text_(found.body)) wrong.push(`${path} is not the block of the plan that gives it, line for line.`);
    if (path === SPEC) counts[path] = testsOf(found).length;
  }
  const spec = blockOf(given, SPEC);
  if (spec) {
    for (const line of directImports(spec.body)) wrong.push(`${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(line)}`);
    for (const taken of [HELPERS, FIXTURE]) {
      if (!spec.body.some((line) => line.includes('library<') && line.includes(`'/${taken}'`))) wrong.push(`${SPEC} does not take /${taken} through \`library()\`.`);
    }
    const tests = testsOf(spec);
    // A photo's id is one design's alone, and the two projects share one database: the id of the photo the last test stores is drawn by chance.
    const photos = tests.find((one) => one.name.includes('the photos tab'))?.lines ?? [];
    if (!photos.some((line) => line.includes('randomBytes(')) || photos.some((line) => /photos\/p-photo-0/.test(line))) wrong.push(`${SPEC} stores a photo under an id fixed in the file, which the second browser project finds taken.`);
    // The test named for the client's link reads what that link answers, and hopes the note is not there.
    const team = tests.find((one) => one.name.includes("never shown on the client"))?.lines ?? [];
    if (!(team.some((line) => line.includes('request.get(`/api/designs/${token}`)')) && team.some((line) => line.includes('.toEqual([]);')))) {
      wrong.push(`${SPEC}: its test "a note for the team is never shown on the client’s link" never reads what the client's link answers.`);
    }
    // Playwright's `request` fixture is isolated from the page: a sign-in made on it never reaches the page. The calls go through `context.request`.
    if (spec.body.some((line) => line.includes('{ page, request }')) || !spec.body.some((line) => line.includes('context.request'))) wrong.push(`${SPEC} makes its calls on the isolated request fixture, whose cookies never reach the page: a test signs in there and its page is sent to the login page.`);
    // The address of the edit page already holds `/admin/designs/<id>`: a hope for the design's own page must end where that page ends, or it is true before the save.
    const edit = tests.find((one) => one.name.includes('the owner changes a layout'))?.lines ?? [];
    if (!edit.some((line) => line.includes('toHaveURL(new RegExp(`/admin/designs/${id}$`))'))) wrong.push(`${SPEC}: its test of the edit page hopes for an address that is true while the page is still the edit page, so it never waits for the return to the design.`);
    // Since the builder's own look (issue #234) a section's bar on a phone is one bar, for the section nearest the top of the frame: the preview is brought to the section before its bar is used.
    if (!edit.some((line) => line.includes("bringSection(page, 'faq')"))) wrong.push(`${SPEC}: its test of the edit page uses the bar of the FAQ without bringing the preview to the FAQ first, so on a phone no such bar stands.`);
    // The spec that measures the look makes its calls on the page's own request too, and takes the helper and the fixture through `library()`.
    const look = blockOf(given, LOOK)?.body ?? [];
    if (look.some((line) => line.includes('{ page, request }')) || !look.some((line) => line.includes('context.request'))) wrong.push(`${LOOK} makes its calls on the isolated request fixture, whose cookies never reach the page.`);
    for (const taken of [HELPERS, FIXTURE]) {
      if (!look.some((line) => line.includes('library<') && line.includes(`'/${taken}'`))) wrong.push(`${LOOK} does not take /${taken} through \`library()\`.`);
    }
  }
  const said = prose(task).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line));
  if (!said) wrong.push('Step 3 of Task 4.10 does not say how many tests it expects.');
  else {
    const expected = Number(said.text.match(/\d+/)![0]);
    if (expected !== counts[SPEC]) wrong.push(`plan.md line ${said.line}: Step 3 of Task 4.10 expects ${expected} tests, and the block of the plan holds ${counts[SPEC] ?? 0}.`);
  }
  const words = prose(task).map(({ text: line }) => line).join('\n');
  for (const path of [ROUTES, OWN, OLDER, LOOK, ...TOUCHED]) if (!words.includes(`\`${path}\``)) wrong.push(`Task 4.10 does not list ${path}.`);
  return wrong;
}

/** The lines the plan first wrote, which could not do what the task asks. */
const PLAN_FIRST_WROTE = {
  imports: ["import { TEST_WEBP, adminSession, createDesign, submitDesign, testKey } from '../helpers/server';", "const { TEST_WEBP, adminSession, createDesign, submitDesign, testKey } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');"],
  photo: '  const saved = await request.put(`/api/designs/${token}/photos/p-photo-0?kind=master&width=1&height=1`, {',
};

describe("the files of Task 4.10 are the plan's text", () => {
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

  it("report the spec as the plan first wrote it: the fixture and the helper imported directly, a photo's id fixed, and a test that never reads the client's answer", () => {
    // The lines are changed inside the spec's block alone: the spec that measures the look holds the same two imports, and the reader of the plan refuses an edit that is not unique.
    const block = blockOf(blocks(section(PLAN, TASK)), SPEC)!;
    const first = block.line - 1;
    const asPlanFirstWrote = (line: string): string => {
      if (/^const \{ TEST_WEBP \} = await library/.test(line)) return PLAN_FIRST_WROTE.imports[0]!;
      if (/^const \{ adminSession, createDesign, submitDesign, testKey \} = await library/.test(line)) return '';
      if (/^ {2}const photoId = `photo-\$\{randomBytes/.test(line)) return '';
      if (/^ {2}const saved = await request\.put\(`\/api\/designs\/\$\{token\}\/photos\/\$\{photoId\}/.test(line)) return PLAN_FIRST_WROTE.photo;
      if (/^ {2}expect\(messages\.map\(\(m\) => m\.body\)\)\.toEqual\(\[\]\);/.test(line)) return '  expect(messages.length).toBeGreaterThan(-1);';
      return line;
    };
    const asFound = PLAN.map((line, at) => (at >= first && at < first + block.body.length ? asPlanFirstWrote(line) : line));
    expect(asFound).not.toEqual(PLAN);
    expect(wrongIn(asFound)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      `${SPEC} imports directly what Playwright cannot read, and takes through \`library()\`: ${quoted(PLAN_FIRST_WROTE.imports[0]!)}`,
      `${SPEC} does not take /${HELPERS} through \`library()\`.`,
      `${SPEC} does not take /${FIXTURE} through \`library()\`.`,
      expect.stringContaining('stores a photo under an id fixed in the file'),
      expect.stringContaining("never reads what the client's link answers"),
    ]);
    const said = prose(section(PLAN, TASK)).find(({ text: line }) => /^Expected: PASS, \d+ tests?\./.test(line))!;
    const other = PLAN.slice();
    other[said.line - 1] = said.text.replace('5 tests', '6 tests');
    expect(other).not.toEqual(PLAN);
    expect(wrongIn(other)).toEqual([expect.stringContaining('Step 3 of Task 4.10 expects 6 tests')]);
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

  it('report the spec as the plan first wrote it: a hope for the design page that the address of the edit page already satisfies', () => {
    const spec = blockOf(blocks(section(PLAN, TASK)), SPEC)!;
    const out = edited(PLAN, [{ from: /^ {2}await expect\(page\)\.toHaveURL\(new RegExp\(`\/admin\/designs\/\$\{id\}\$`\)\);$/, to: '  await expect(page).toHaveURL(new RegExp(`/admin/designs/${id}`));' }]);
    expect(wrongIn(out)).toEqual([`${SPEC} is not the block of the plan that gives it, line for line.`, expect.stringContaining('hopes for an address that is true while the page is still the edit page')]);
    // And without the line that brings the preview to the FAQ, as the plan first wrote the test. The line is taken from this spec's block alone: the builder's own specs hold the same one.
    const unbrought = out.slice();
    const brought = spec.body.findIndex((line) => line.trim() === "await bringSection(page, 'faq');");
    expect(brought).toBeGreaterThan(-1);
    unbrought[spec.line - 1 + brought] = '';
    expect(unbrought).not.toEqual(out);
    expect(wrongIn(unbrought)).toEqual([
      `${SPEC} is not the block of the plan that gives it, line for line.`,
      expect.stringContaining('hopes for an address that is true while the page is still the edit page'),
      expect.stringContaining('without bringing the preview to the FAQ first'),
    ]);
  });
});

// ---------- The three faults of the review of PR #249, as the styles read ----------

describe('the styles carry what the review of PR #249 asked for (the measurements themselves are tests/e2e/admin-look.spec.ts)', () => {
  const page_ = file('src/admin/pages/DesignPage.tsx');
  const boxes = file('src/admin/Conversation.tsx');
  const edit = file('src/admin/pages/EditDesignPage.tsx');

  it('on a desk the page is the window and no shorter: a window that is not tall scrolls the page instead of squeezing the tabs', () => {
    expect(page_).toContain('#app:has(.a-design){display:flex;flex-direction:column;height:100dvh;min-height:46rem}');
    expect(page_).not.toContain('height:100dvh;overflow:hidden}');
    expect(page_).toContain('grid-template-rows:auto max-content minmax(14rem,1fr) auto}');
    expect(edit).toContain('#app:has(.a-edit){display:flex;flex-direction:column;height:100dvh;min-height:42rem}');
  });

  it('the strip of tabs is never squeezed, and its tabs are narrow enough for the column of a desk', () => {
    expect(page_).toContain('.a-tabs{display:flex;min-height:var(--tap-min);');
    expect(page_).toContain('padding:0 .6rem;margin-block-end:-1px');
    expect(page_).not.toContain('padding:0 .9rem;');
  });

  it('on a phone each button of the two boxes stands in a row of its own, under its box', () => {
    expect(boxes).toContain('.a-box .ui-btn{grid-column:1;grid-row:2;justify-self:end}');
    expect(boxes).toContain('.a-box .ui-field{grid-column:1;grid-row:1}');
  });
});

// ---------- The helper, as a builder loads it ----------

const helpers = (await loadModule(file(HELPERS), { 'node:crypto': await import('node:crypto'), '@playwright/test': { expect }, '../fixtures/seed': { seed } })) as typeof import('../helpers/server');
const { TEST_WEBP } = await import('../fixtures/input');
/** The helper takes the `request` of Playwright; the harness gives the methods it uses. */
const forHelper = (request: ReturnType<typeof api>): Parameters<typeof helpers.createDesign>[0] => request as never;

// ---------- The page, read from the markup ----------

const ISO = '2026-11-28T14:05:00.000Z';
const TOKEN = 'TOKEN_nobody-can-guess_0123456789_-';
const TYPED = '<img src=x onerror=alert(1)>';
const seeded = seed('default');
const version = (number: number, authorRole: 'client' | 'admin', note: string | null): AdminDesign['versions'][number] => ({ number, design: structuredClone(seeded.design), content: structuredClone(seeded.content), authorRole, note, createdAt: ISO });
const message = (id: string, authorRole: 'client' | 'admin', visibility: 'client' | 'internal', body: string): AdminDesign['messages'][number] => ({ id, authorRole, visibility, sectionId: null, versionNumber: null, body, createdAt: ISO });
const STATE: AdminDesign = {
  ok: true,
  design: { id: 'd1', status: 'new', currentVersion: 2, approvedVersion: null, approvedAt: null, createdAt: ISO, updatedAt: ISO, submittedAt: ISO, industry: 'food', paidStatus: 'unpaid', downloadCount: 0, downloadedVersion: null, downloadedAt: null },
  contact: { name: 'Jo Smith', email: 'jo@example.com', phone: '+44 20 7946 0000', businessName: 'Northside Café', town: 'Northside', about: 'A café by the park.', agreed: true, agreedAt: ISO, marketingOptIn: true },
  versions: [version(1, 'client', null), version(2, 'admin', 'Moved the photo.')],
  current: version(2, 'admin', 'Moved the photo.'),
  messages: [message('m1', 'client', 'client', 'Could the photo be on the left?'), message('m2', 'admin', 'internal', 'Quote the usual price.')],
  photos: [
    { id: 'p1', kind: 'master', width: 800, height: 600, bytes: 1000, createdAt: ISO },
    { id: 'p1', kind: 'thumb', width: 160, height: 120, bytes: 100, createdAt: ISO },
  ],
  token: TOKEN,
};
const page = (element: unknown): Markup => parse(render(element as never));
const noop = (): void => undefined;
const head = (over: Partial<Parameters<typeof DesignHead>[0]> = {}): Markup => page(<DesignHead state={STATE} form={{ status: 'new', paidStatus: 'unpaid' }} saved="" saving={false} onChange={noop} onCopy={noop} {...over} />);
const hrefs = (root: Markup): string[] => all(root, (one) => one.name === 'a').map((one) => one.attrs.href ?? '');
const buttons = (root: Markup): string[] => roles(root, 'button').map((one) => named(one));
const options = (root: Markup): string[] => all(root, (one) => one.name === 'option').map((one) => text(one));

/** The elements a text is written in and no child element is, as Playwright's getByText finds them. */
function innermost(root: Markup, wanted: RegExp): Markup[] {
  return all(root, (one) => wanted.test(text(one)) && !one.children.some((child) => wanted.test(text(child))));
}

describe('the page of one design, as tests/e2e/admin-design.spec.ts finds it', () => {
  it('the status and the paid status are two selects, the first with no option Approved, and nothing else is named Status', () => {
    const root = head();
    const status = labelled(root, 'Status', true);
    expect(status).toHaveLength(1);
    expect(status[0]!.name).toBe('select');
    const chosen = (select: Markup): string[] => all(select, (one) => one.name === 'option').filter((one) => 'selected' in one.attrs).map((one) => one.attrs.value ?? '');
    expect(chosen(status[0]!)).toEqual(['new']);
    expect(options(status[0]!)).toEqual(['New', 'In review', 'Changes requested']);
    const paid = labelled(root, 'Paid status');
    expect(paid).toHaveLength(1);
    expect(all(paid[0]!, (one) => one.name === 'option').map((one) => one.attrs.value)).toEqual(['unpaid', 'deposit', 'paid']);
    expect(chosen(paid[0]!)).toEqual(['unpaid']);
    expect(buttons(root)).toContain('Copy client link');
  });

  it('a design that is a draft or approved says so where it cannot be set, and Approved is never a choice', () => {
    const draft = head({ form: { status: 'draft', paidStatus: 'unpaid' } });
    expect(options(labelled(draft, 'Status', true)[0]!)).toEqual(['Draft (not sent)', 'New', 'In review', 'Changes requested']);
    const approved = head({ form: { status: 'approved', paidStatus: 'paid' } });
    expect(options(labelled(approved, 'Status', true)[0]!)).toEqual(['Approved by the client', 'New', 'In review', 'Changes requested']);
  });

  it('names the design, opens its demo in a new tab from this tool alone, and holds no part of the private link', () => {
    const root = head();
    expect(all(root, (one) => one.name === 'h1').map((one) => text(one))).toEqual(['Northside Café']);
    // The way to the demo stands above the demo (ViewTemplate), not in the head: on a desk that gives the tab's content a row more.
    const view = all(page(<ViewTemplate id="d1" shown={2} />), (one) => one.name === 'a');
    expect(view.map((one) => [named(one), one.attrs.href, one.attrs.target, one.attrs.rel])).toEqual([['View template', '/admin/designs/d1/demo?v=2', '_blank', 'noopener']]);
    expect(hrefs(root)).toEqual([]);
    for (const one of [render(<DesignHead state={STATE} form={{ status: 'new', paidStatus: 'unpaid' }} saved="" saving={false} onChange={noop} onCopy={noop} />), render(<ViewTemplate id="d1" shown={2} />)]) {
      expect(one).not.toContain(TOKEN);
      expect(one).not.toContain(TOKEN.slice(0, 12));
      expect(one).not.toContain('/d/');
    }
  });

  it('has three tabs, the second named for the photos it holds to look at', () => {
    const root = page(<Tabs tab="summary" notOpened={1} go={noop} />);
    expect(roles(root, 'tab').map((one) => named(one))).toEqual(['Summary', 'Photos 1 to look at', 'Conversation']);
    expect(all(root, (one) => one.name === 'button').filter((one) => /not opened yet/.test(text(one)))).toEqual([]);
  });

  it('the two boxes and their buttons carry the names the spec reads, and "Send" names one button', () => {
    const root = page(<Composer send={async () => undefined} />);
    for (const label of ['Write to the client', 'Note for the team only']) {
      const found = labelled(root, label);
      expect(found, label).toHaveLength(1);
      expect(found[0]!.name).toBe('textarea');
    }
    expect(buttons(root)).toEqual(['Send', 'Add note']);
  });

  it('the thread shows every message as text, and a note for the team only is marked so', () => {
    const html = render(<Thread state={{ ...STATE, messages: [...STATE.messages, message('m3', 'client', 'client', TYPED)] }} client="Jo Smith" />);
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
    const root = parse(html);
    const marked = all(root, (one) => one.name === 'li' && one.attrs['data-visibility'] === 'internal');
    expect(marked).toHaveLength(1);
    expect(text(marked[0]!)).toContain('Team only');
    expect(text(marked[0]!)).toContain('Quote the usual price.');
    expect(all(root, (one) => one.name === 'li' && one.attrs['data-visibility'] === 'client')).toHaveLength(2);
  });

  it('every version can be downloaded from its own button, which Task 4.11 makes active, and a version the client did not approve says so', () => {
    const root = page(<VersionList state={STATE} shown={2} onChoose={noop} toLookAt={1} id="d1" name="Northside Home Services" />);
    const download = roles(root, 'button').filter((one) => /^Download version \d+$/.test(named(one)));
    expect(download.map((one) => named(one))).toEqual(['Download version 2', 'Download version 1']);
    // With the design's id each button is active. The one question of a download is asked once, it is off, and no box for a Site ID stands until a tool is chosen.
    expect(download.every((one) => 'disabled' in one.attrs)).toBe(false);
    const stats = labelled(root, 'Statistics', true);
    expect(stats.map((one) => one.name)).toEqual(['select']);
    expect(all(stats[0]!, (one) => one.name === 'option').map((one) => one.attrs.value)).toEqual(['none', 'cloudflare', 'plausible']);
    expect(labelled(root, 'Site ID', true)).toEqual([]);
    expect(text(root)).not.toContain('not built yet');
    expect(text(root)).toContain(NOT_APPROVED);
    expect(innermost(root, /not the version the client approved/)).toHaveLength(2);
    expect(all(root, (one) => one.name === 'button' && /not opened yet/.test(text(one)))).toEqual([]);
  });

  it('the photos are one for each id, each opened by its own button, and one line counts the ones not opened yet', () => {
    const photos = photosOf(STATE);
    expect(photos.map((one) => [one.id, one.thumb, one.master])).toEqual([['p1', '/api/photos/p1/thumb', '/api/photos/p1/master']]);
    const root = page(<PhotosPanel photos={photos} opened={[]} onOpen={noop} />);
    expect(roles(root, 'button').map((one) => named(one))).toEqual(['Open photo']);
    expect(innermost(root, /1 photo not opened yet/)).toHaveLength(1);
    const seen = page(<PhotosPanel photos={photos} opened={['p1']} onOpen={noop} />);
    expect(innermost(seen, /0 photos not opened yet/)).toHaveLength(1);
    expect(notOpenedLine(3)).toBe('3 photos not opened yet');
  });

  it('the summary tells what the client agreed to, lists the design a line a section with a way to change it, and links to nothing outside this tool', () => {
    const html = render(<SummaryPanel state={STATE} id="d1" shown={2} toLookAt={0} onChoose={noop} />);
    const root = parse(html);
    const said = text(root);
    for (const words of ['Jo Smith', 'jo@example.com', '+44 20 7946 0000', 'Northside', 'A café by the park.', 'agreed', 'news and offers']) expect(said.toLowerCase(), words).toContain(words.toLowerCase());
    expect(all(root, (one) => one.name === 'a').filter((one) => named(one).startsWith('Change')).length).toBe(seeded.design.sections.length);
    expect(all(root, (one) => one.name === 'a').filter((one) => named(one) === 'Export everything stored').map((one) => one.attrs)).toEqual([expect.objectContaining({ href: '/api/admin/designs/d1/export', download: '' })]);
    // Task 4.13 gives "Delete this design" its action: a button of the tool that asks, where the link that did nothing stood. No link goes to a delete.
    expect(all(root, (one) => one.name === 'a').filter((one) => named(one) === 'Delete this design')).toEqual([]);
    expect(all(root, (one) => one.name === 'button').filter((one) => named(one) === 'Delete this design').map((one) => one.attrs)).toEqual([expect.objectContaining({ type: 'button' })]);
    for (const href of hrefs(root)) expect(href.startsWith('/') || href.startsWith('mailto:') || href.startsWith('tel:'), href).toBe(true);
    expect(html).not.toContain(TOKEN);
  });

  it('draws whatever the client typed as text, and no address of theirs becomes a link', () => {
    const html = render(<SummaryPanel state={{ ...STATE, contact: { ...STATE.contact, email: TYPED, phone: TYPED, about: TYPED } }} id="d1" shown={2} toLookAt={0} onChoose={noop} />);
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
    for (const href of hrefs(parse(html))) expect(href.startsWith('/'), href).toBe(true);
  });
});

// ---------- The private link ----------

describe('the private link of the client', () => {
  it('is an address of this site, and nothing at all when the server could not read it back', () => {
    expect(clientLink(null, 'http://builder.test')).toBeNull();
    expect(clientLink('abc_-123', 'http://builder.test')).toBe('http://builder.test/d/abc_-123');
    expect(clientLink('a/b?c', 'http://builder.test')).toBe('http://builder.test/d/a%2Fb%3Fc');
  });

  it('is had from the server by one call, and the calls of the page go to this site alone', async () => {
    const calls = await withDouble();
    await signedIn();
    seedDesign({ version: 1 });
    const id = lastApiState().designs[0]!.id;
    calls.length = 0;
    const state = await adminApi.getAdminDesign(id);
    expect(state.token).toBeTruthy();
    expect(calls.map((one) => one.path)).toEqual([`/api/admin/designs/${id}`]);
    for (const one of calls) expect(one.path.startsWith('/api/')).toBe(true);
  });
});

describe('a refusal of the server', () => {
  it('is put into one sentence of the page, and never into the server’s own words', () => {
    const SERVER = 'The server wrote this.';
    for (const error of [new ApiError(404, 'not-found', { message: SERVER }), new ApiError(400, 'invalid-json', { message: SERVER }), new ApiError(429, 'too-many', { message: SERVER }), new TypeError('Failed to fetch')]) {
      const said = panelFailure(error, 'this design');
      const saved = saveFailure(error);
      for (const sentence of [said, saved]) {
        expect(sentence).toMatch(/\.$/);
        expect(sentence).not.toContain(SERVER);
        expect(sentence).not.toContain(TOKEN);
      }
    }
    expect(panelFailure(new ApiError(404, 'not-found'), 'this design')).toMatch(/no longer here/);
    expect(saveFailure(new ApiError(429, 'too-many'))).toMatch(/version/);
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
    let sent: { status: number; headers: Record<string, string>; body?: string } | undefined;
    const request = {
      url: () => url.href,
      method: () => init.method ?? 'GET',
      postData: () => body,
      postDataBuffer: () => (body === null ? Buffer.alloc(0) : Buffer.from(body)),
      allHeaders: async () => ({ cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), 'sec-fetch-site': 'same-origin' }),
    };
    await answer({ request: () => request, fulfill: async (what: { status: number; headers: Record<string, string>; body?: string }) => void (sent = what) } as unknown as Route);
    const line = sent?.headers?.['set-cookie'];
    if (line) {
      for (const part of [line]) {
        const [pair, ...attributes] = part.split(';');
        const at = pair!.indexOf('=');
        if (attributes.some((one) => /max-age=0/i.test(one))) jar.delete(pair!.slice(0, at).trim());
        else jar.set(pair!.slice(0, at).trim(), pair!.slice(at + 1).trim());
      }
    }
    return new Response(sent?.body ?? '', { status: sent?.status ?? 500, headers: { 'content-type': 'application/json' } });
  });
  return calls;
}
/** Signs the first administrator in on the double. */
const signedIn = (): Promise<unknown> => adminApi.setup({ setupKey: 'test-setup-key', email: 'owner@example.com', salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iterations: 310_000, authKey: 'a-key-the-double-keeps' });

describe('the administrator’s save, against the test double', () => {
  it('sends the design, the wording and the note as text to the plan’s route, and the note becomes the client’s message', async () => {
    const calls = await withDouble();
    await signedIn();
    seedDesign({ version: 1 });
    const id = lastApiState().designs[0]!.id;
    startEditing({ current: { design: structuredClone(seeded.design), content: structuredClone(seeded.content) } });
    design.value = { ...design.value, theme: 'bold' };
    calls.length = 0;
    expect(await saveChange(id, 'Try this FAQ layout instead.')).toEqual({ ok: true, version: 2 });
    expect(calls.map((one) => [one.init.method, one.path])).toEqual([['PUT', `/api/admin/designs/${id}/content`]]);
    const sent = JSON.parse(String(calls[0]!.init.body)) as { design: { theme: string }; content: unknown; note: string };
    expect(sent).toEqual({ design: expect.objectContaining({ theme: 'bold' }), content: expect.any(Object), note: 'Try this FAQ layout instead.' });
    expect(lastApiState().designs[0]!.messages.at(-1)?.body).toBe('We suggested a change: Try this FAQ layout instead.');
  });

  it('is refused by the double as the server refuses it, and what the page then says is its own sentence', async () => {
    const calls = await withDouble();
    await signedIn();
    seedDesign({ version: 1 });
    const id = lastApiState().designs[0]!.id;
    startEditing({ current: { design: structuredClone(seeded.design), content: structuredClone(seeded.content) } });
    design.value = { ...design.value, sections: design.value.sections.filter((one) => one.type !== 'header') };
    calls.length = 0;
    const refused = await saveChange(id, 'Took the header away.').catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect((refused as ApiError).code).toBe('invalid-design');
    const errors = ((refused as ApiError).extra.errors as { message: string }[]).map((one) => one.message);
    expect(errors.length).toBeGreaterThan(0);
    for (const sentence of [saveFailure(refused), panelFailure(refused, 'this change')]) for (const message of errors) expect(sentence).not.toContain(message);
    expect(lastApiState().designs[0]!.saves).toHaveLength(1);
  });

  it('a message to the client and a note for the team go to the plan’s route with who may see it', async () => {
    const calls = await withDouble();
    await signedIn();
    seedDesign({ version: 1 });
    const id = lastApiState().designs[0]!.id;
    calls.length = 0;
    const toClient = await sendMessage(id, 'What a lovely start.', 'client', 1);
    const note = await sendMessage(id, 'Quote the usual price.', 'internal', 1);
    expect([toClient.visibility, note.visibility, toClient.authorRole, note.body]).toEqual(['client', 'internal', 'admin', 'Quote the usual price.']);
    expect(calls.map((one) => JSON.parse(String(one.init.body)))).toEqual([
      { body: 'What a lovely start.', visibility: 'client' },
      { body: 'Quote the usual price.', visibility: 'internal' },
    ]);
  });
});

// ---------- The plan's spec, against the real Worker ----------

const DESIGNS = 'src/server/routes/designs.ts';
const CLIENT_ROUTES: Routes = { getDesign: 'GET /api/designs/:token' };

/** What the corrected second test hopes of the server, without a browser: a note for the team is on the admin's answer and on no other. */
const TEAM_NOTE: SpecTest = {
  title: 'a note for the team is never shown on the client’s link',
  fixtures: ['request'],
  run: async ({ request }) => {
    const api_ = request as unknown as ReturnType<typeof api>;
    await helpers.adminSession(forHelper(api_));
    const { id, token } = await helpers.createDesign(forHelper(api_));
    expect((await api_.post(`/api/admin/designs/${id}/messages`, { data: { body: 'Internal only.', visibility: 'internal' } })).status()).toBe(201);
    const admin = (await (await api_.get(`/api/admin/designs/${id}`)).json()) as { messages: { body: string }[] };
    expect(admin.messages.map((one) => one.body)).toEqual(['Internal only.']);
    const client = (await (await api_.get(`/api/designs/${token}`)).json()) as { messages: { body: string }[] };
    expect(client.messages.map((one) => one.body)).toEqual([]);
  },
};

describe("the plan's spec of Task 4.10, against the real Worker", () => {
  it("holds: the client's link answers no note for the team", async () => {
    expect((await runSpec(worker, [TEAM_NOTE])).failed).toEqual([]);
  });

  it("and the same hope fails on a server that hands the note to the client, which is what the plan's test never looked at", async () => {
    const instead = await mutated(DESIGNS, (source) => source.replace(" AND visibility = 'client' ORDER BY created_at, rowid", ' ORDER BY created_at, rowid'));
    expect((await runSpec(worker, [TEAM_NOTE], { instead, routes: CLIENT_ROUTES })).failed).toEqual([TEAM_NOTE.title]);
  });

  it("could not store its photo as the plan first wrote it: an id fixed in the file is taken by the first project's design", async () => {
    const request = api(worker.fetch!, localEnv().env);
    const first = await helpers.createDesign(forHelper(request));
    const second = await helpers.createDesign(forHelper(request));
    const put = (token: string) => request.put(`/api/designs/${token}/photos/p-photo-0?kind=master&width=1&height=1`, { data: Buffer.from(TEST_WEBP), headers: { 'content-type': 'image/webp' } });
    expect((await put(first.token)).status()).toBe(201);
    const again = await put(second.token);
    expect(again.status()).toBe(409);
    expect(await again.json()).toEqual({ ok: false, error: 'taken' });
  });

  it('stores it under an id drawn by chance, as the spec now does', async () => {
    const request = api(worker.fetch!, localEnv().env);
    const first = await helpers.createDesign(forHelper(request));
    const second = await helpers.createDesign(forHelper(request));
    const id = `photo-${(await import('node:crypto')).randomBytes(6).toString('hex')}`;
    const put = (token: string, photo: string) => request.put(`/api/designs/${token}/photos/${photo}?kind=master&width=1&height=1`, { data: Buffer.from(TEST_WEBP), headers: { 'content-type': 'image/webp' } });
    expect((await put(first.token, id)).status()).toBe(201);
    expect((await put(second.token, `${id}-again`)).status()).toBe(201);
  });
});
