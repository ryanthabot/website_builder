import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BrowserContextOptions } from '@playwright/test';
import { headersOfThisTest } from '../helpers/fixture';

/**
 * Issue #340. The server counts five a minute for an address and a route (`limited`, src/server/routes/admin-auth.ts),
 * and every request of a run of the browser suite comes from one address. So two tests that call one counted route
 * without more share one bucket, and the sixth call in a minute is answered 429 `too-many`, with no `url` in it:
 * that is how `an invitation link sets a password and signs the new admin in` failed on main at random.
 *
 * What is read here: the spec files of the suite under tests/e2e. A spec that names a counted route, or an admin page
 * that calls one from the browser (the sign-in, the setup, the pages of a one-time link), takes its `test` from the
 * suite's fixture (`tests/helpers/fixture.ts`), which puts a rate key of the test's own on every request the page,
 * `context.request` and `request` make. And no `extraHTTPHeaders` is set elsewhere: one in a spec's `test.use` would
 * replace the key, and one in the configuration's `use` is ignored by every spec that takes the fixture, so the two
 * would disagree. The reading fails as soon as a spec calls a counted route on the bare `test` of Playwright, which is
 * the shape of the fault.
 */

const ROOT = process.cwd();
const SUITE = 'tests/e2e';
const HELD_BY_THE_PLAN = ['tests/e2e/api/admin-auth.spec.ts'];

/** The routes the server counts, as a spec writes them, and the pages that call them from the browser. */
const COUNTED = /\/api\/admin\/(login-params|login|setup|team\/(link|invites|accept|reset))['`]|\/reset-links['`]|\/admin\/(login|setup|accept|reset)['"]/;
/** A context a spec opens by hand, which the fixture's `context` and `request` never reach. */
const BY_HAND = /browser\.new(?:Context|Page)\(/;

/** Every spec of the suite, by its path from the root, with the text of each. */
const specs = (): [string, string][] =>
  readdirSync(join(ROOT, SUITE), { recursive: true })
    .map((path) => String(path).replaceAll('\\', '/'))
    .filter((path) => path.endsWith('.spec.ts'))
    .sort()
    .map((path) => [`${SUITE}/${path}`, readFileSync(join(ROOT, SUITE, path), 'utf8')] as [string, string]);

/** Whether a spec takes `test` from the suite's fixture, and does not take that name from Playwright itself. */
const takesTheFixture = (spec: string): boolean =>
  /^import \{[^}]*\btest\b[^}]*\} from '(\.\.\/)+helpers\/fixture';/m.test(spec) && !/^import \{[^}]*\btest\b[^}]*\} from '@playwright\/test';/m.test(spec);

/** What is wrong with the spec files of the suite and its configuration, as a report says. Nothing wrong gives an empty list. */
function wrongIn(all: [string, string][], config: string): string[] {
  const wrong: string[] = [];
  for (const [path, spec] of all) {
    if (HELD_BY_THE_PLAN.includes(path)) continue;
    if (COUNTED.test(spec) && !takesTheFixture(spec)) wrong.push(`${path} calls a counted route, and does not take \`test\` from tests/helpers/fixture.ts.`);
    if (BY_HAND.test(spec) && (COUNTED.test(spec) || /\/admin\//.test(spec))) wrong.push(`${path} opens a context by hand, which carries no rate key, and names an admin page or a counted route.`);
    if (/extraHTTPHeaders/.test(spec)) wrong.push(`${path} sets \`extraHTTPHeaders\` of its own, which replaces the rate key of the fixture.`);
  }
  if (/extraHTTPHeaders/.test(config)) wrong.push('playwright.config.ts sets `extraHTTPHeaders`, which every spec that takes the fixture ignores: the two would disagree.');
  return wrong;
}

describe('no test of the browser suite calls a counted route without a rate key of its own', () => {
  it('every spec that names a counted route takes its test from the suite\'s fixture', () => {
    expect(wrongIn(specs(), readFileSync(join(ROOT, 'playwright.config.ts'), 'utf8'))).toEqual([]);
  });

  it('reads the spec that failed on main: two calls of the invitation route on the bare test of Playwright', () => {
    const asMain = "import { expect, test } from '@playwright/test';\nconst invite = await request.post('/api/admin/team/invites', { data: { email } });\n";
    expect(wrongIn([['tests/e2e/admin-pages.spec.ts', asMain], ['tests/e2e/api/admin-auth.spec.ts', asMain]], '')).toEqual([
      'tests/e2e/admin-pages.spec.ts calls a counted route, and does not take `test` from tests/helpers/fixture.ts.',
    ]);
  });

  it('reads a context opened by hand that names an admin page', () => {
    const byHand = "import { test } from '../helpers/fixture';\nconst context = await browser.newContext({ viewport: { width: 390, height: 800 } });\nawait context.newPage().goto('/admin/login');\n";
    expect(wrongIn([['tests/e2e/look.spec.ts', byHand]], '')).toEqual([
      'tests/e2e/look.spec.ts opens a context by hand, which carries no rate key, and names an admin page or a counted route.',
    ]);
  });

  it('reads an extraHTTPHeaders set by the configuration, or by a spec', () => {
    const own = "import { test } from '../helpers/fixture';\ntest.use({ extraHTTPHeaders: { 'x-test-rate-key': 'one-for-all' } });\n";
    expect(wrongIn([['tests/e2e/admin-pages.spec.ts', own]], 'use: { extraHTTPHeaders: {} }')).toEqual([
      "tests/e2e/admin-pages.spec.ts sets `extraHTTPHeaders` of its own, which replaces the rate key of the fixture.",
      'playwright.config.ts sets `extraHTTPHeaders`, which every spec that takes the fixture ignores: the two would disagree.',
    ]);
  });

  it('names the one spec that is left as it is, and why', () => {
    // Task 4.6 of plan.md holds it line for line, and tests/unit/server-auth.test.ts runs its code in Node. Its calls
    // without a key are setup x3 in one test, and one invitation and one accept in another: no two tests share.
    expect(HELD_BY_THE_PLAN).toEqual(['tests/e2e/api/admin-auth.spec.ts']);
    expect(specs().map(([path]) => path)).toContain(HELD_BY_THE_PLAN[0]);
  });
});

describe('the fixture the specs take their test from', () => {
  /** What the fixture hands `use`, as Playwright would receive it, with the headers a `contextOptions` sets, if any. */
  const keyOf = async (contextOptions: BrowserContextOptions = {}): Promise<Record<string, string>> => {
    let got: Record<string, string> | undefined;
    await headersOfThisTest({ contextOptions }, async (headers) => {
      got = headers;
    });
    if (!got) throw new Error('The fixture called no `use`.');
    return got;
  };

  it('hands the requests of a test one rate key, and two tests never the same one', async () => {
    const [first, second, third] = await Promise.all([keyOf(), keyOf(), keyOf()]);
    for (const headers of [first, second, third]) {
      expect(Object.keys(headers)).toEqual(['x-test-rate-key']);
      expect(headers['x-test-rate-key']).toMatch(/^[0-9a-f]{16}$/);
    }
    expect(new Set([first['x-test-rate-key'], second['x-test-rate-key'], third['x-test-rate-key']]).size).toBe(3);
  });

  it('keeps the headers a contextOptions sets, and adds the key to them', async () => {
    expect(await keyOf({ extraHTTPHeaders: { 'x-one': '1' } })).toEqual({ 'x-one': '1', 'x-test-rate-key': expect.stringMatching(/^[0-9a-f]{16}$/) });
  });

  it('is the option of Playwright that both the context and `request` read, wired to the fixture by name', () => {
    // `extraHTTPHeaders` is the one option Playwright folds into every context the `context` fixture opens and into
    // the context the `request` fixture opens. A key hung on an option of the suite's own would reach neither.
    const fixture = readFileSync(join(ROOT, 'tests/helpers/fixture.ts'), 'utf8');
    expect(fixture).toMatch(/base\.extend\(\{ extraHTTPHeaders: headersOfThisTest \}\)/);
  });
});
