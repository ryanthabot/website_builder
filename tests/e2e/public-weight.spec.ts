import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

interface FirstScreen {
  requests: number;
  bytes: number;
}

// Issue #302: the blog too, as the vision asks the same of each of the builder's public pages. Its pages are the blog's list and every post
// the build wrote: the sitemap the build wrote lists them, and it was written before this project's server started its preview. The two posts
// are drafts, and a draft is built only with BLOG_DRAFTS=1, which the server is given (playwright.weight.config.ts), as the dev server is.
const BLOG = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map((one) => new URL(one[1]!).pathname).filter((path) => path.startsWith('/blog/'));

// It runs in the project `weight`, which has a configuration of its own (playwright.weight.config.ts), against a preview
// of the production build: the first screen is measured where a visitor gets the page. The dev server adds its own client
// and its unbundled modules, which no visitor downloads. Each path's numbers are printed, for a report.
// Task 3.11 adds the five legal pages. The limits are the same for them.
for (const path of ['/', '/prices/', '/how-it-works/', '/privacy/', '/terms/', '/service-agreement/', '/cookies/', '/accessibility/', ...BLOG]) {
  test(`${path}: the first screen is at most 300 KB in 15 requests`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path, { waitUntil: 'load' });
    // The page is left until its network is idle, so that an answer that comes late is in the page's record. A page
    // whose network is never idle is read as it stands after ten seconds: this wait is no check.
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
    // The first screen is what the page asks for before its `load` event. What is asked for after it is not the first
    // screen: on the home page that is the designer's code, which starts when the browser is idle after `load`
    // (`src/builder/boot.tsx`). "Before" is read on the page's own clock, in the page: a file counts when it started
    // before `loadEventStart`, the moment the load event fired. The test could not tell it from its own side: it hears
    // of the load event a little after the page fired it, and in that gap the designer's two files were asked for.
    // Counted on that clock, they made 8 requests in two runs of four, and 6 in the other two.
    const first = await page.evaluate((): FirstScreen => {
      const own = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      const files = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((one) => one.startTime < own.loadEventStart);
      // Each file is counted with all of its bytes, from the page's own reading of the answer it got. (Read from the
      // test's side, only the answers that had come when the test looked were counted: with three tests at once, a
      // page's two fonts, about 85 kB, were left out of `/prices/`, which read 58,816 bytes.)
      return { requests: 1 + files.length, bytes: own.decodedBodySize + files.reduce((total, one) => total + one.decodedBodySize, 0) };
    });
    console.log(`${path}: ${first.requests} requests, ${first.bytes} bytes before load.`);
    // The page itself and its stylesheet are always asked for before `load`, so less than that is a reading that failed.
    expect(first.requests, path).toBeGreaterThanOrEqual(2);
    expect(first.requests, path).toBeLessThanOrEqual(15);
    expect(first.bytes, path).toBeLessThanOrEqual(300 * 1024);
  });
}

// Without BLOG_DRAFTS=1 no post is built, so none would be read above, and nothing would say so.
test('the blog is read: its list and at least one post', async () => {
  expect(BLOG).toContain('/blog/');
  expect(BLOG.length).toBeGreaterThan(1);
});
