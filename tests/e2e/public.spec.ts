import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { consentBanner } from '../../src/site/consent/banner';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';
import { installApiMock } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';
import { library } from '../helpers/vite';

// Task 3.11: the five legal pages are public pages too, in every test below.
const PAGES = ['/prices/', '/how-it-works/', '/privacy/', '/terms/', '/service-agreement/', '/cookies/', '/accessibility/'];
const ALL = ['/', ...PAGES];
/** The five legal pages, by the name of the link the footer of every page gives them (Task 3.11). */
const LEGAL: readonly (readonly [name: string, folder: string])[] = [
  ['Privacy policy', 'privacy'],
  ['Terms of use', 'terms'],
  ['Service agreement', 'service-agreement'],
  ['Cookie policy', 'cookies'],
  ['Accessibility statement', 'accessibility'],
];

test('the home page can be read with JavaScript switched off', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start designing' }).first()).toHaveAttribute('href', '#designer');
  // Playwright's getByText reads no text inside <noscript>, so the note is looked for by its element.
  const note = page.locator('noscript .pg-noscript');
  await expect(note).toBeVisible();
  await expect(note).toHaveText(/The designer needs JavaScript\./);
  for (const name of ['Prices', 'How it works']) {
    await expect(page.getByRole('contentinfo').getByRole('link', { name }), name).toBeVisible();
  }
  await page.close();
});

test('the designer appears once the page has loaded, and works', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start designing' }).first().click();
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design', level: 2 })).toBeVisible();
});

test('a private link page is the shell alone, with nothing of the home page and no banner, and the step headings are its own h1', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/d/nope');
  await expect(page.locator('html')).toHaveAttribute('data-route', 'app');
  // The shell of the private links and of the admin pages is a file of its own (issue #298): it holds none of the home
  // page, which used to be hidden here by a script, and no banner, whatever is switched on.
  await expect(page.locator('[data-route="home"]')).toHaveCount(0);
  await expect(page.locator('.pg-header, .pg-footer, .pg-designer, [data-consent]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'This link does not work', level: 1 })).toBeVisible();
});

test('every public page but the home page is whole without the designer, and carries no designer code', async ({ page }) => {
  for (const path of PAGES) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('#app').count(), path).toBe(0);
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Prices' }), path).toBeVisible();
  }
});

test('the footer of every public page links to each of the five legal pages by name', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    const footer = page.getByRole('contentinfo');
    for (const [name, folder] of LEGAL) {
      // The home page writes its links from the root, and every other page from its own folder: each leads to the page's own address.
      await expect(footer.getByRole('link', { name, exact: true }), `${path}: ${name}`).toHaveAttribute('href', new RegExp(`(?:^|/)${folder}/$`));
    }
  }
});

test('a wrong address answers 404 with a page a person can read', async ({ page }) => {
  const response = await page.goto('/no-such-page/');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
});

test('nothing is offered to a search engine before launch', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    // The dev server writes a robots meta of its own on the home page, so every one on the page is read.
    const contents = await page.locator('meta[name="robots"]').evaluateAll((metas) => metas.map((meta) => meta.getAttribute('content')));
    expect(contents.length, path).toBeGreaterThan(0);
    expect(contents.every((content) => content === 'noindex'), path).toBe(true);
  }
  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /');
});

test('the public pages have no accessibility violations', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.map((v) => `${path} ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});

test('on a phone the cookie table is stacked, so nothing is hidden beyond an edge; from 560px it is a table in a box that scrolls inside, and the page never does', async ({ page }) => {
  const measure = async (width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/cookies/');
    await page.evaluate(() => document.fonts.ready);
    return page.evaluate(() => {
      const box = document.querySelector('.pg-table')!;
      const names = [...document.querySelectorAll('.pg-cell-name')];
      // The caption of the table, as its own box: where it starts against the inside of the card, how many lines it
      // takes, and whether its text is whole. It overflowed a narrow box of its own when the table was made blocks
      // and nothing was said of it (the first review of PR #270), which the scroll width of the card could not see.
      const caption = document.querySelector('.pg-table caption')!;
      const captionBox = caption.getBoundingClientRect();
      const cardStyle = getComputedStyle(box);
      const lines = document.createRange();
      lines.selectNodeContents(caption);
      return {
        page: document.documentElement.scrollWidth,
        window: window.innerWidth,
        boxScrolls: box.scrollWidth > box.clientWidth,
        headerShown: getComputedStyle(document.querySelector('thead')!).display !== 'none',
        namesShown: names.filter((name) => getComputedStyle(name).display !== 'none').length,
        names: names.length,
        cells: document.querySelectorAll('tbody td').length,
        caption: {
          display: getComputedStyle(caption).display,
          text: caption.textContent,
          left: captionBox.left,
          insideLeft: box.getBoundingClientRect().left + parseFloat(cardStyle.borderLeftWidth) + parseFloat(cardStyle.paddingLeft),
          width: captionBox.width,
          insideWidth: box.getBoundingClientRect().width - parseFloat(cardStyle.borderLeftWidth) - parseFloat(cardStyle.borderRightWidth) - parseFloat(cardStyle.paddingLeft) - parseFloat(cardStyle.paddingRight),
          lines: lines.getClientRects().length,
          whole: caption.scrollWidth <= caption.clientWidth,
        },
      };
    });
  };
  // At 390px each cell shows its own name, under the one before it: the box has nothing to scroll.
  const phone = await measure(390);
  expect(phone.page, '390px: the page does not scroll sideways').toBe(phone.window);
  expect(phone.boxScrolls, '390px: nothing is hidden beyond an edge').toBe(false);
  expect(phone.headerShown, '390px: the row of names gives way to a name on each cell').toBe(false);
  expect(phone.namesShown, '390px: every cell shows its name').toBe(phone.cells);
  // The caption is one whole line across the card, above the rows: it starts inside the card, takes its full width, and is not cut.
  expect(phone.caption.text).toBe('Cookies this website sets');
  expect(phone.caption.display, '390px: the caption is a block').toBe('block');
  expect(phone.caption.left, '390px: the caption starts inside the card').toBeGreaterThanOrEqual(phone.caption.insideLeft - 0.5);
  expect(phone.caption.width, '390px: the caption is as wide as the card').toBeGreaterThanOrEqual(phone.caption.insideWidth - 0.5);
  expect(phone.caption.whole, '390px: the caption is whole').toBe(true);
  expect(phone.caption.lines, '390px: the caption is one line').toBe(1);
  // At 1280px it is a table with its row of names, and the page still does not scroll sideways.
  const desk = await measure(1280);
  expect(desk.page, '1280px: the page does not scroll sideways').toBe(desk.window);
  expect(desk.headerShown, '1280px: the row of names is shown').toBe(true);
  expect(desk.namesShown, '1280px: a cell does not repeat its name').toBe(0);
});

/**
 * The banner a tool switched on puts at the end of the Cookie policy page (Task 3.11): its two choices are one control,
 * drawn twice. The page itself says "Accept" and "Reject" are the same size, and the vision asks that "Reject" is never
 * smaller or paler than "Accept". No tool is on in content/site.ts, so the page wears no banner when it is served: the
 * banner is put where `renderPage` puts it, and it is read through the page's own stylesheet.
 */
test("the banner's two choices are the same height and the same font size, each drawn as a control, on one line at 320px and at 390px", async ({ page }) => {
  const banner = consentBanner([{ ...CONSENT_TOOLS.cloudflare!, account: 'abc123' }], { open: true });
  const read = async (width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/cookies/');
    await page.evaluate((html) => document.querySelector('main')!.insertAdjacentHTML('beforeend', html), banner);
    await page.evaluate(() => document.fonts.ready);
    return page.evaluate(() => {
      const of = (selector: string) => {
        const element = document.querySelector(selector)!;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { width: box.width, height: box.height, top: box.top, bottom: box.bottom, fontSize: style.fontSize, edge: parseFloat(style.borderTopWidth) > 0 && style.borderTopColor !== 'rgba(0, 0, 0, 0)', filled: style.backgroundColor !== 'rgba(0, 0, 0, 0)' };
      };
      return { accept: of('[data-consent-accept]'), reject: of('[data-consent-reject]') };
    });
  };
  for (const width of [320, 390]) {
    const { accept, reject } = await read(width);
    expect(reject.height, `${width}px: the same height`).toBe(accept.height);
    expect(reject.width, `${width}px: the same width`).toBe(accept.width);
    expect(reject.fontSize, `${width}px: the same font size`).toBe(accept.fontSize);
    // On one line: neither stands under the other.
    expect(reject.top, `${width}px: on one line`).toBe(accept.top);
    // Each is drawn as a control of its own: filled, or with an edge that can be seen. Plain text is neither, and a
    // transparent edge is none.
    expect(accept.filled || accept.edge, `${width}px: "Accept" is a control`).toBe(true);
    expect(reject.filled || reject.edge, `${width}px: "Reject" is a control, not plain text`).toBe(true);
  }
});

// ---------- The banner at work on the owner's pages, with a statistics tool switched on ----------

const BANNER = { name: 'Cookies on this website' };
const HELD = 'script[type="text/plain"][data-consent-tool="cloudflare"]';
const TOOL = 'script[src="https://static.cloudflareinsights.com/beacon.min.js"]:not([type="text/plain"])';

/** Lets what the page started finish, without waiting a fixed time. */
const settle = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Counts the times the page is loaded from now on. A click that throws the page away shows as one more (#137). */
function loadsFrom(page: Page): () => number {
  let loads = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) loads += 1;
  });
  return () => loads;
}

/** The consent cookie as the browser holds it: its value, and how many days it has left. */
const stored = async (page: Page): Promise<{ value: string; days: number } | undefined> => {
  const cookie = (await page.context().cookies()).find((one) => one.name === 'consent');
  return cookie && { value: cookie.value, days: (cookie.expires - Date.now() / 1000) / 86_400 };
};

/**
 * The owner's own pages with a statistics tool switched on, as `renderPage` writes them, at a made-up address: the
 * page, its stylesheet and the real consent script (`buildClientScript`, what `npm run pages` writes to consent.js).
 * No tool is on in content/site.ts, so no served page wears a banner. The tool's own address is answered with an empty
 * script and counted: nothing is called for real. `asked()` gives the count.
 */
async function ownerSiteWithTool(page: Page, path: string): Promise<() => number> {
  const { buildClientScript } = await library<typeof import('../../src/site/generator/scripts')>('/src/site/generator/scripts.ts');
  const { CONSENT_TOOLS } = await library<typeof import('../../src/site/consent/tools')>('/src/site/consent/tools.ts');
  const { content, legalPageOf } = await library<typeof import('../../src/pages/build')>('/src/pages/build.ts');
  const { SITE } = await library<typeof import('../../content/site')>('/content/site.ts');
  const tool = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };
  const { nav, legalLinks, legal } = content();
  const pages = new Map(legal.map((file) => [`/${file.name}/`, legalPageOf({ ...SITE, tools: [tool] }, file, nav, legalLinks, [tool])]));
  let asked = 0;
  await page.route('https://static.cloudflareinsights.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await page.route('http://owner.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pages.has(pathname)) return route.fulfill({ contentType: 'text/html', body: pages.get(pathname)! });
    if (pathname === '/consent.js') return route.fulfill({ contentType: 'text/javascript', body: buildClientScript(['consent']) });
    if (pathname === '/pages.css') return route.fulfill({ contentType: 'text/css', body: readFileSync('public/pages.css', 'utf8') });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto(`http://owner.test${path}`);
  return () => asked;
}

test("on the owner's pages, before a choice the tool is held in the page and nothing of it is requested", async ({ page }) => {
  const asked = await ownerSiteWithTool(page, '/privacy/');
  // Held: a script the browser will not run, by the library's own path, until "Accept" turns it into a real one.
  await expect(page.locator(HELD)).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  await settle(page);
  expect(asked()).toBe(0);
  expect(await page.locator(TOOL).count()).toBe(0);
});

test('on the owner\'s pages, "Accept" writes the consent cookie for a year and the tool is loaded; a visitor who chose is not asked again', async ({ page }) => {
  const asked = await ownerSiteWithTool(page, '/privacy/');
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.locator(HELD)).toHaveCount(0);
  await expect(page.locator(TOOL)).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  const cookie = await stored(page);
  expect(cookie?.value).toBe('accept');
  expect(cookie!.days).toBeGreaterThan(364);
  // The next visit inside the year: no banner, and the tool loads from then on.
  await page.reload();
  await expect.poll(() => asked()).toBe(2);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
});

test('on the owner\'s pages, "Reject" writes the consent cookie for a year and nothing is loaded, now and on the next visit', async ({ page }) => {
  const asked = await ownerSiteWithTool(page, '/privacy/');
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  await settle(page);
  expect(asked()).toBe(0);
  await expect(page.locator(HELD)).toHaveCount(1);
  const cookie = await stored(page);
  expect(cookie?.value).toBe('reject');
  expect(cookie!.days).toBeGreaterThan(364);
  await page.reload();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  await settle(page);
  expect(asked()).toBe(0);
  await expect(page.locator(HELD)).toHaveCount(1);
});

test("the open banner on the owner's Cookie policy page stores the new choice, and the tool follows it", async ({ page }) => {
  // With "accept" stored the tool runs from the start. The banner stands open on that page, so a later "Reject" stores the new choice and takes the tool back.
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://owner.test/' }]);
  const asked = await ownerSiteWithTool(page, '/cookies/');
  await expect.poll(() => asked()).toBe(1);
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies. Nothing that counts visits is loaded.')).toBeVisible();
  expect((await stored(page))?.value).toBe('reject');
  await expect(page.locator(TOOL)).toHaveCount(0);
  await expect(page.locator(HELD)).toHaveCount(1);
  expect(asked()).toBe(1);
});
