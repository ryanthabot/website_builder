import { randomBytes } from 'node:crypto';
import { test as base, type BrowserContextOptions } from '@playwright/test';

/**
 * Issue #340. The suite's own `test`: a rate key of the test's own on every request the test makes.
 *
 * The server counts five a minute for an address and a route (`src/server/ratelimit.ts`), and every request of one run
 * comes from one address. While `ENV` is `development` the header `x-test-rate-key` replaces the address in the key,
 * which is what `testKey` in `./server` gives to a call made through a helper (`adminSession`, `postJson`). Two kinds of
 * call were left out of that: a `request.post` written in a spec, and every request a PAGE makes (the page of an
 * invitation asks `/api/admin/team/link` and `/api/admin/team/accept`; the sign-in page asks `login-params` and
 * `login`). Six of one route inside a minute then shared one bucket, and the sixth was answered 429.
 *
 * This overrides the option `extraHTTPHeaders` of Playwright for each test. Playwright folds that option into the
 * options of every context the `context` fixture opens, so of `page` and of `context.request`, and into the context
 * the `request` fixture opens (read in `playwright/lib/index.js`, 1.65.1: `_combinedContextOptions`, and the two
 * `runBeforeCreate*Context` hooks of `_setupArtifacts`). The `headers` of one call still win over it, so a helper
 * that passes `testKey()` keeps a key of its own.
 *
 * What it does not reach: a context a spec opens by hand (`browser.newContext`). And it disagrees with an
 * `extraHTTPHeaders` set elsewhere: a `test.use` of a spec would replace the key, and one in the configuration's `use`
 * is ignored by every spec that takes this fixture (seen under the real runner: the configuration's header reached
 * nothing). `tests/unit/rate-key-fixture.test.ts` reads that neither is set.
 */

/** A key drawn by chance for each test, as `testKey` draws one for each call: two tests never share a bucket, and a retry starts clean. */
export const rateKeyOf = (): string => randomBytes(8).toString('hex');

/**
 * The fixture on its own, so that a unit reading can call it: hands `use` the headers of every request of the test.
 * Playwright wants the first argument to name its fixtures, and this one is the dependency of Playwright's own
 * `extraHTTPHeaders`: the headers a `contextOptions` sets are kept, and the rate key is added to them.
 */
export async function headersOfThisTest({ contextOptions }: { contextOptions: BrowserContextOptions }, use: (headers: Record<string, string>) => Promise<void>): Promise<void> {
  await use({ ...contextOptions.extraHTTPHeaders, 'x-test-rate-key': rateKeyOf() });
}

export const test = base.extend({ extraHTTPHeaders: headersOfThisTest });

export { expect } from '@playwright/test';
