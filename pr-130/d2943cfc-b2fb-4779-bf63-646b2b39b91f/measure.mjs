// Probe for issue #26: two statements the plan's test file now makes, measured in the Playwright of this repository.
// Not part of the repository's tests. Usage, from the worktree root: node artifacts/issue26/measure.mjs
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.setContent(
    '<form data-inquiry novalidate action="/api/inquiry" method="post">' +
      '<input type="text" name="website" value="" tabindex="-1" autocomplete="off" aria-hidden="true" hidden />' +
      '<label for="name">Name</label><input id="name" name="name" required />' +
      '<label for="email">Email</label><input id="email" name="email" type="email" required />' +
      '<button type="submit">Send</button></form>',
  );
  const every = await page.evaluate(() => [...document.querySelectorAll(':invalid')].map((one) => `${one.tagName}#${one.id || '-'}`));
  const fields = await page.evaluate(() => [...document.querySelectorAll('form :invalid')].map((one) => `${one.tagName}#${one.id || '-'}`));
  console.log(`":invalid" reads ${JSON.stringify(every)}`);
  console.log(`"form :invalid" reads ${JSON.stringify(fields)}`);

  await page.setContent(
    '<body style="margin:0"><a id="hero-button" href="#form" style="display:block;height:60px">Get a quote</a>' +
      '<div id="middle" style="height:1500px">Middle</div><form id="form" style="height:600px">Form</form></body>',
  );
  console.log(`viewport ${page.viewportSize().width}x${page.viewportSize().height}`);
  await page.locator('#middle').scrollIntoViewIfNeeded();
  console.log(`after scrollIntoViewIfNeeded(): scrollY ${await page.evaluate(() => window.scrollY)}`);
  await page.locator('#middle').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  console.log(`after scrollIntoView({ block: "center" }): scrollY ${await page.evaluate(() => window.scrollY)}`);
  console.log(`chromium ${browser.version()}`);
} finally {
  await browser.close();
}
