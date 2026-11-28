import { expect, test } from '@playwright/test';

for (const path of ['/', '/prices/', '/how-it-works/']) {
  test(`${path}: the first screen is at most 300 KB in 15 requests`, async ({ page }) => {
    let requests = 0;
    // The size of each answer, read in its own time. A read that cannot finish, because the page is closed, is nothing.
    const sizes: Promise<number>[] = [];
    page.on('response', (response) => {
      requests += 1;
      sizes.push(response.body().then((body) => body.byteLength, () => 0));
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path, { waitUntil: 'load' });
    let bytes = 0;
    while (sizes.length) bytes += (await sizes.shift())!;
    expect(requests, path).toBeLessThanOrEqual(15);
    expect(bytes, path).toBeLessThanOrEqual(300 * 1024);
    await page.close();
  });
}
