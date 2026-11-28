import { expect, test } from '@playwright/test';

// It runs in the project `weight`, which has a configuration of its own (playwright.weight.config.ts), against a preview
// of the production build: the first screen is measured where a visitor gets the page. The dev server adds its own client
// and its unbundled modules, which no visitor downloads. Each path's numbers are printed, for a report.
for (const path of ['/', '/prices/', '/how-it-works/']) {
  test(`${path}: the first screen is at most 300 KB in 15 requests`, async ({ page }) => {
    let beforeLoad = true;
    let requests = 0;
    // The size of each answer, read in its own time. A read that cannot finish, because the page is closed, is nothing.
    const sizes: Promise<number>[] = [];
    // The first screen is what the page asks for before its `load` event. What is asked for after it is not the first
    // screen: on the home page that is the designer's code, which waits for the load on purpose (plan.md O.6). So a
    // request is counted when it starts before `load`, and one that starts after it is not, whatever the clock does.
    const asked = new Set<import('@playwright/test').Request>();
    page.on('request', (request) => {
      if (!beforeLoad) return;
      requests += 1;
      asked.add(request);
    });
    page.on('response', (response) => {
      if (!asked.has(response.request())) return;
      sizes.push(response.body().then((body) => body.byteLength, () => 0));
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path, { waitUntil: 'load' });
    beforeLoad = false;
    let bytes = 0;
    while (sizes.length) bytes += (await sizes.shift())!;
    console.log(`${path}: ${requests} requests, ${bytes} bytes before load.`);
    expect(requests, path).toBeLessThanOrEqual(15);
    expect(bytes, path).toBeLessThanOrEqual(300 * 1024);
    await page.close();
  });
}
