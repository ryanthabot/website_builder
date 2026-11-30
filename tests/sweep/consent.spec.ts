import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The library and its helpers come through Vite, because Playwright cannot import them (K.3). The types are named
// with `typeof import(...)`, which TypeScript erases.
const { THEMES } = await library<typeof import('../../src/site/themes')>('/src/site/themes/index.ts');
const { generateProject } = await library<typeof import('../../src/site/generator/project')>('/src/site/generator/project.ts');
const { projectInput } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { serveProject } = await library<typeof import('../helpers/serve')>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<typeof import('./sweep')>('/tests/sweep/sweep.ts');

const BANNER = { name: 'Cookies on this website' };

/** A generated site with statistics switched on. `asked()` counts how often the page asked for the tool. */
async function siteWithTool(page: import('@playwright/test').Page, path = '/') {
  let asked = 0;
  await page.route('https://static.cloudflareinsights.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await serveProject(page, await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] }));
  await page.goto(`http://site.test${path}`);
  return () => asked;
}

/** Lets what the page started finish, without waiting a fixed time. */
const settle = (page: import('@playwright/test').Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Counts the times the page is loaded from now on. A click that throws the page away shows as one more (#137). */
function loadsFrom(page: import('@playwright/test').Page): () => number {
  let loads = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) loads += 1;
  });
  return () => loads;
}

test('with no choice stored, the banner shows and nothing has been asked for', async ({ page }) => {
  const asked = await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  await settle(page);
  expect(asked()).toBe(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(1);
});

test('Reject stores the choice, asks for nothing, and the banner stays closed on the next visit', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  await settle(page);
  expect(asked()).toBe(0);
  const cookie = (await page.context().cookies()).find((c) => c.name === 'consent');
  expect(cookie?.value).toBe('reject');
  expect(cookie!.expires! - Date.now() / 1000).toBeGreaterThan(364 * 86_400);
  await page.reload();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
});

test('Accept stores the choice, and the tool loads from then on', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('accept');
});

// A first choice keeps the page (#137). The banner sits beside the form, and a reload threw away what was typed.
const SENTENCE = 'Please call me about a boiler that will not light.';

test('a first "Accept" keeps the page: the tool loads where it was held, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  expect(loads()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(0);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('a first "Reject" keeps the page: nothing loads, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Reject' }).click();
  await settle(page);
  expect(loads()).toBe(0);
  expect(asked()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('on the Cookie policy page, with a choice already stored, a click loads the page again', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
});

test('on the Cookie policy page, with nothing stored, Accept and then Reject loads the page once more, and no tool is left running', async ({ page }) => {
  const asked = await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  expect(loads()).toBe(0);
  // A script that has run cannot be taken back, so the page loads again, and the tool is held once more.
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]:not([type="text/plain"])')).toHaveCount(0);
  expect(asked()).toBe(1);
});

test('Accept and Reject are the same size and sit on the same line', async ({ page }) => {
  await siteWithTool(page);
  const accept = (await page.getByRole('button', { name: 'Accept' }).boundingBox())!;
  const reject = (await page.getByRole('button', { name: 'Reject' }).boundingBox())!;
  expect(Math.abs(reject.height - accept.height)).toBeLessThan(1);
  expect(Math.abs(reject.width - accept.width)).toBeLessThan(2);
  expect(Math.abs(reject.y - accept.y)).toBeLessThan(1);
});

test('with no tool switched on, there is no banner and no cookie', async ({ page }) => {
  await serveProject(page, await generateProject(projectInput()));
  await page.goto('http://site.test/');
  await settle(page);
  await expect(page.getByRole('region', BANNER)).toHaveCount(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(0);
  expect((await page.context().cookies()).map((c) => c.name)).toEqual([]);
});

test('the Cookie policy page keeps the banner open, so a choice can be changed', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  const asked = await siteWithTool(page, '/cookies/');
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await settle(page);
  expect(asked()).toBe(1);
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('reject');
});

test('the banner has no accessibility violations and does not make a phone page scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await siteWithTool(page);
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const theme of THEMES) {
  test(`${theme.id}: the banner does not make the site scroll sideways`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design, tools: [{ id: 'cloudflare', account: 'abc123' }] }));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/');
      await expect(page.getByRole('region', BANNER)).toBeVisible();
      expect((await page.evaluate(measure)).overflow, `${theme.id} at ${width}px`).toBe(0);
    }
  });
}

// ---------- Each rule of consent, proven to fail where a browser is needed (issue #175, its rule 9) ----------
//
// The readings are the plan's own, above: what a page shows, how big its two buttons are, how often the page is
// loaded and what it asks for. Each runs once more on a page with the fault put in, and must report, so that a reading
// cannot pass on nothing. A fault is put in in memory, in one file of the download. Nothing is fetched: the tool's
// address is answered from the test, and the one request to another server that a known-bad makes is stopped inside
// Playwright, before it leaves the browser.

type ProjectFile = import('../../src/site/generator/project').ProjectFile;

/** The tool's address, answered from the test. `asked()` counts how often the page asked for it. */
async function answerTheTool(page: import('@playwright/test').Page): Promise<() => number> {
  let asked = 0;
  await page.route('https://static.cloudflareinsights.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  return () => asked;
}

/** A download with one tool on and one file of it changed, served as `siteWithTool` serves a site, at the width of a phone. */
async function siteWithFault(page: import('@playwright/test').Page, path: string, change: (text: string) => string, transform?: (html: string) => string): Promise<() => number> {
  const asked = await answerTheTool(page);
  const files = await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] });
  const changed = files.map((file: ProjectFile) => (file.path === path ? { ...file, data: change(typeof file.data === 'string' ? file.data : new TextDecoder().decode(file.data)) } : file));
  await serveProject(page, changed, transform);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://site.test/');
  return asked;
}

test('known-bad, rule 3: without JavaScript the banner never opens and nothing is asked for, and the page keeps everything a visitor needs', async ({ browser }) => {
  // A context with no JavaScript, so no script of the page runs. Its page is served as the others are.
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  /** The reading: the banner stays closed, the heading, the message field and the footer's links are drawn, and the tool stays held. */
  const read = (): Promise<{ wrong: string[]; held: number }> =>
    page.evaluate(() => {
      const drawn = (selector: string): boolean => (document.querySelector(selector)?.getBoundingClientRect().height ?? 0) > 0;
      const banner = document.querySelector<HTMLElement>('[data-consent]');
      return {
        wrong: [
          ...(banner && !banner.hidden ? ['the banner is open'] : []),
          ...(!drawn('h1') ? ['the heading is hidden'] : []),
          ...(!drawn('#contact-message') ? ['the message field is hidden'] : []),
          ...(!drawn('footer a') ? ['the footer’s links are hidden'] : []),
        ],
        held: document.querySelectorAll('script[type="text/plain"]').length,
      };
    });
  const files = await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] });
  const asked = await answerTheTool(page);
  await serveProject(page, files);
  await page.goto('http://site.test/');
  expect(await read()).toEqual({ wrong: [], held: 1 });
  expect(asked()).toBe(0);
  expect(await context.cookies()).toEqual([]);
  // The known-bad: the same page with its content hidden where no script runs. The reading must report it.
  await serveProject(page, files, (html) => html.replace('</head>', '<style>html:not(.js) main, html:not(.js) footer { display: none; }</style></head>'));
  await page.goto('http://site.test/');
  expect((await read()).wrong).toEqual(['the heading is hidden', 'the message field is hidden', 'the footer’s links are hidden']);
  await context.close();
});

/** The reading of the plan's test "the same size and sit on the same line": Reject is as high and as wide as Accept, and on the same line. */
async function sameSizeAndLine(page: import('@playwright/test').Page): Promise<boolean> {
  const accept = (await page.getByRole('button', { name: 'Accept' }).boundingBox())!;
  const reject = (await page.getByRole('button', { name: 'Reject' }).boundingBox())!;
  return Math.abs(reject.height - accept.height) < 1 && Math.abs(reject.width - accept.width) < 2 && Math.abs(reject.y - accept.y) < 1;
}

/** A download with one tool on under a theme, served as the sweep serves a site. */
async function siteUnderTheme(page: import('@playwright/test').Page, theme: { id: string; colours: { preset: string } }): Promise<void> {
  const input = projectInput();
  const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
  await serveProject(page, await generateProject({ ...input, design, tools: [{ id: 'cloudflare', account: 'abc123' }] }));
}

test('known-bad, rule 5: a Reject made smaller by a rule is reported by the reading of the two sizes', async ({ page }) => {
  await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  expect(await sameSizeAndLine(page)).toBe(true);
  // A rule after all the others, which makes Reject smaller, narrower and paler.
  await siteWithFault(page, 'public/styles.css', (css) => `${css}\n.ui-consent .ui-consent-reject { flex: 0 0 4rem; min-block-size: 24px; padding: 0; font-size: 0.75rem; opacity: 0.6; }\n`);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  expect(await sameSizeAndLine(page), 'the reading of the sizes let a smaller Reject pass').toBe(false);
});

test('known-bad, rule 6: a script that loads the page again on a first choice is reported: the page is thrown away and the sentence is gone', async ({ page }) => {
  /** The reading of the two tests above: a first "Accept" keeps the page, so nothing is loaded again and the sentence stays in the field. */
  const keepsThePage = async (): Promise<{ loads: number; sentence: string }> => {
    const loads = loadsFrom(page);
    await page.locator('#contact-message').fill(SENTENCE);
    await page.getByRole('button', { name: 'Accept' }).click();
    await settle(page);
    return { loads: loads(), sentence: await page.locator('#contact-message').inputValue() };
  };
  await siteWithTool(page);
  expect(await keepsThePage()).toEqual({ loads: 0, sentence: SENTENCE });
  // The line that loads the page again only when a tool runs in the page, made to load it again on every click. The
  // yes that was just stored is taken out first: with a choice stored, the banner never opens.
  await page.context().clearCookies();
  await siteWithFault(page, 'public/script.js', (script) => script.replace('if (running) { location.reload(); return; }', 'location.reload(); return;'));
  const thrown = await keepsThePage();
  expect(thrown.loads, 'the page was loaded again').toBe(1);
  expect(thrown.sentence, 'what the visitor typed was still in the field').toBe('');
});

test('known-bad, rule 10: the page asks nothing of any server but its own and the tool’s stand-in, and a request to one more server is reported', async ({ page }) => {
  const servers = new Set<string>();
  page.on('request', (request) => servers.add(new URL(request.url()).host));
  /** The reading: every server the page asked is the test's own, or the stand-in that answers for the tool. An address that is its own data asks no server. */
  const askedOf = (): string[] => [...servers].filter((host) => host !== '').sort();
  const elsewhere = (): string[] => askedOf().filter((host) => host !== 'site.test' && host !== 'static.cloudflareinsights.com');
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  expect(askedOf()).toEqual(['site.test', 'static.cloudflareinsights.com']);
  expect(elsewhere()).toEqual([]);
  // The known-bad: a page that asks one more server. The request is stopped before it leaves the browser.
  await page.route('http://127.0.0.1:9/**', (route) => route.abort());
  await siteWithFault(page, 'public/index.html', (html) => html, (html) => html.replace('</body>', '<img src="http://127.0.0.1:9/pixel.png" alt="" /></body>'));
  await page.waitForLoadState('networkidle');
  expect(elsewhere()).toEqual(['127.0.0.1:9']);
});

test('known-bad, the two rules of M.4 (#176): from 60rem the banner has two columns on the home page and one on the Cookie policy page, as :not() gave', async ({ page }) => {
  /** The reading: the Cookie policy page’s banner is in one column at a desktop width. */
  const oneColumn = async (): Promise<boolean> => {
    await page.goto('http://site.test/cookies/');
    return page.getByRole('region', BANNER).evaluate((banner) => getComputedStyle(banner).gridTemplateColumns.split(' ').length === 1);
  };
  await siteWithTool(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('http://site.test/');
  expect(await page.getByRole('region', BANNER).evaluate((banner) => getComputedStyle(banner).gridTemplateColumns.split(' ').length)).toBe(2);
  expect(await oneColumn()).toBe(true);
  // The known-bad: the rule that takes the two columns back, taken out of the stylesheet. The reading must report it.
  await siteWithFault(page, 'public/styles.css', (css) => css.replace('  .ui-consent[data-consent-always] { grid-template-columns: none; align-items: normal; }\n', ''));
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await oneColumn(), 'the Cookie policy page’s banner was left in two columns').toBe(false);
});

/**
 * What one page costs the test below: a download under its theme, once for each four pages, and the reading of the two
 * buttons. Playwright gives a test thirty seconds, and the test reads the page under every theme on the disk, on two
 * pages at two widths: on the runner of CI its forty pages took 6.8 seconds on one run (main at 12976ea) and 7.4 on
 * another (pull request #238). The limit grows with what the test reads (issue #239).
 */
const CHOICE_PAGE_MS = 1000;

test('Accept and Reject are the same size and sit on the same line on the home page and on the Cookie policy page, at 320px and at 1280px, under both themes', async ({ page }) => {
  const pages = ['/', '/cookies/'];
  const widths = [320, 1280];
  // The limit grows with what the test reads, and hides no theme, no page and no width.
  test.setTimeout(THEMES.length * pages.length * widths.length * CHOICE_PAGE_MS);
  for (const theme of THEMES) {
    await siteUnderTheme(page, theme);
    for (const path of pages) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test${path}`);
        await expect(page.getByRole('region', BANNER)).toBeVisible();
        expect(await sameSizeAndLine(page), `${theme.id}, ${path}, ${width}px`).toBe(true);
      }
    }
  }
});

test('known-bad, the two choices on the Cookie policy page: with the rule that lets them start from less taken out, the reading reports two lines', async ({ page }) => {
  await siteWithFault(page, 'public/styles.css', (css) => css.replace('.ui-consent[data-consent-always] button { flex-basis: 6rem; }\n', ''));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('http://site.test/cookies/');
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  expect(await sameSizeAndLine(page), 'the reading let Accept and Reject sit on two lines').toBe(false);
});

// ---------- The two choices are one control, drawn twice (issue #271) ----------
//
// The reading of the sizes above passed on main while "Reject" was a line of text beside a filled "Accept": its edge
// was transparent under every theme, because the rule for both choices made it so and was the heavier selector, and
// 0px wide under five. So the rule is read whole, and each fault is put back on its own below: the reading must name it.

/** The widths the two choices are read at: the narrowest width the sweep names, a phone, and a desktop. */
const CONTROL_WIDTHS = [320, 390, 1280] as const;

/** What is measured of one choice. `filled` and `edge` say whether a colour is drawn at all: "rgba(0, 0, 0, 0)" is none. */
interface Choice { height: number; width: number; top: number; fontSize: number; filled: boolean; edge: boolean }

/**
 * What is wrong with the two choices, as a report: nothing, or each fault. They are one control, drawn twice: the same
 * height and the same width, on one line, in one font size, and neither smaller than the least target, --tap-min.
 * "Accept" is filled, and "Reject" has the edge of a field: a choice that is a line of text is no choice.
 */
async function oneControlDrawnTwice(page: import('@playwright/test').Page): Promise<string[]> {
  const read: { accept: Choice; reject: Choice; tap: number } = await page.evaluate(() => {
    const shown = (colour: string): boolean => colour !== 'transparent' && !/^rgba\(\s*0,\s*0,\s*0,\s*0\)$/.test(colour);
    const of = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector)!;
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        height: box.height, width: box.width, top: box.top, fontSize: parseFloat(style.fontSize),
        filled: shown(style.backgroundColor),
        edge: parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none' && shown(style.borderTopColor),
      };
    };
    const tap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap-min'));
    return { accept: of('[data-consent-accept]'), reject: of('[data-consent-reject]'), tap };
  });
  const { accept, reject, tap } = read;
  const px = (value: number): string => `${Math.round(value * 10) / 10}px`;
  const choices: [string, Choice][] = [['Accept', accept], ['Reject', reject]];
  return [
    ...(Math.abs(reject.height - accept.height) < 1 ? [] : [`"Reject" is ${px(reject.height)} high and "Accept" ${px(accept.height)}`]),
    ...(Math.abs(reject.width - accept.width) < 2 ? [] : [`"Reject" is ${px(reject.width)} wide and "Accept" ${px(accept.width)}`]),
    ...(Math.abs(reject.top - accept.top) < 1 ? [] : ['"Reject" does not sit on the line of "Accept"']),
    ...(reject.fontSize === accept.fontSize ? [] : [`"Reject" is written in ${reject.fontSize}px and "Accept" in ${accept.fontSize}px`]),
    ...choices.flatMap(([name, one]) => [
      ...(one.height >= tap ? [] : [`"${name}" is ${px(one.height)} high, under the least target of ${tap}px`]),
      ...(one.width >= tap ? [] : [`"${name}" is ${px(one.width)} wide, under the least target of ${tap}px`]),
    ]),
    ...(accept.filled ? [] : ['"Accept" is not filled']),
    ...(reject.edge ? [] : ['"Reject" has no edge: it is a line of text']),
  ];
}

test('Accept and Reject are one control, drawn twice: the same height and the same width at 320px, 390px and 1280px, on one line, in one font size, no smaller than the least target, with Accept filled and Reject edged like a field', async ({ page }) => {
  const pages = ['/', '/cookies/'];
  // The limit grows with what the test reads, and hides no theme, no page and no width.
  test.setTimeout(THEMES.length * pages.length * CONTROL_WIDTHS.length * CHOICE_PAGE_MS);
  for (const theme of THEMES) {
    await siteUnderTheme(page, theme);
    for (const path of pages) {
      for (const width of CONTROL_WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test${path}`);
        await expect(page.getByRole('region', BANNER)).toBeVisible();
        expect(await oneControlDrawnTwice(page), `${theme.id}, ${path}, ${width}px`).toEqual([]);
      }
    }
  }
});

test('known-bad, the two choices (#271): a Reject made half as wide is reported, and so are the two rules of main, each put back on its own: an edge 0px wide, and an edge made transparent', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  expect(await oneControlDrawnTwice(page)).toEqual([]);
  // The known-bad of the size: "Reject" is given half the width it had. Its side room is cut too, or its own label
  // would keep it wider than half: a flex item is no narrower than its content. Nothing else changes, so this is the
  // one fault.
  const was = (await page.getByRole('button', { name: 'Reject' }).boundingBox())!.width;
  const half = Math.round((was / 2) * 10) / 10;
  await page.addStyleTag({ content: `.ui-consent .ui-consent-reject { flex: 0 0 ${half}px; padding-inline: 0.5rem; }` });
  const narrow = await oneControlDrawnTwice(page);
  expect(narrow, 'the reading let a Reject half as wide pass').toHaveLength(1);
  expect(narrow[0]).toMatch(new RegExp(`^"Reject" is ${half}px wide and "Accept" \\d+(\\.\\d+)?px$`));
  // The known-bads of the edge: the two rules of main, each put back on its own, so that the reading is asked of the
  // width alone and then of the colour alone. Under Sunlit, the theme here, the first gives a choice's edge the width
  // of a button's, 0px, and the second lets the rule for both choices make the edge of "Reject" transparent, 1px wide.
  // Each is read back from the page before the reading runs, so each is the one fault it says.
  const edgeOfReject = (): Promise<{ width: number; shown: boolean }> =>
    page.getByRole('button', { name: 'Reject' }).evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: parseFloat(style.borderTopWidth), shown: style.borderTopColor !== 'transparent' && style.borderTopColor !== 'rgba(0, 0, 0, 0)' };
    });
  const rulesOfMain = [
    {
      fault: "a choice's edge as wide as a button's",
      zeroWidth: true,
      colourShown: true,
      change: (css: string) => css.replace(/(\.ui-consent button \{[^}]*?)border: var\(--border-w\) var\(--border-style\) transparent;/, '$1border: var(--btn-border-w) var(--border-style) transparent;'),
    },
    {
      fault: 'the edge of "Reject" made transparent by the rule above it',
      zeroWidth: false,
      colourShown: false,
      change: (css: string) => css.replace('.ui-consent .ui-consent-reject { background: transparent;', '.ui-consent-reject { background: transparent;'),
    },
  ];
  for (const { fault, zeroWidth, colourShown, change } of rulesOfMain) {
    let found = 0;
    await siteWithFault(page, 'public/styles.css', (css) => {
      const old = change(css);
      found += old === css ? 0 : 1;
      return old;
    });
    expect(found, `the known-bad of ${fault} did not find its rule in styles.css`).toBe(1);
    await expect(page.getByRole('region', BANNER)).toBeVisible();
    const edge = await edgeOfReject();
    expect(edge.width === 0, `${fault}: the edge is ${edge.width}px wide`).toBe(zeroWidth);
    expect(edge.shown, `${fault}: the colour of the edge is ${edge.shown ? 'drawn' : 'transparent'}`).toBe(colourShown);
    expect(await oneControlDrawnTwice(page), `the reading let ${fault} pass`).toEqual(['"Reject" has no edge: it is a line of text']);
  }
});

/*
 * Issue #330, item 19 of #245: a known-bad for each other check of the reading above. It held that the two choices are of one height and one width, on
 * one line, in one font size, no smaller than the least target, and that "Accept" is filled; only the edge of "Reject" had a page known to be reported.
 * Each rule below is written over the page, the reading runs, and must say its fault alone: so each check is seen to fail. The page is the one the
 * known-bad above reads, under Sunlit at 390px, where the two choices are of one height and share one line.
 */
test('known-bad, the other checks of the two choices (#330): a Reject of another height, on another line, in another font size, two choices under the least target in height and in width, and an Accept not filled are each reported, and alone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  expect(await oneControlDrawnTwice(page)).toEqual([]);
  const any = '[\\d.]+';
  const knownBads: [fault: string, css: string, reported: RegExp[]][] = [
    // "Reject" is given the height of two targets (4rem), and the two no longer stretch to one height.
    ['a Reject of another height', '.ui-consent-actions { align-items: flex-start; } .ui-consent .ui-consent-reject { min-block-size: 4rem; }', [new RegExp(`^"Reject" is 64px high and "Accept" ${any}px$`)]],
    // The choices stand one under the other: as wide as before, on two lines.
    ['two choices on two lines', '.ui-consent-actions { flex-direction: column; }', [/^"Reject" does not sit on the line of "Accept"$/]],
    // "Reject" is written larger; its label still fits in its half of the line, so the widths are one.
    ['a Reject in another font size', '.ui-consent .ui-consent-reject { font-size: 1.25rem; }', [new RegExp(`^"Reject" is written in ${any}px and "Accept" in ${any}px$`)]],
    // Both choices lose their room: as high as one line of their words, under the least target.
    ['two choices under the least target in height', '.ui-consent button { min-block-size: 24px; padding-block: 0; }', [new RegExp(`^"Accept" is ${any}px high, under the least target of ${any}px$`), new RegExp(`^"Reject" is ${any}px high, under the least target of ${any}px$`)]],
    // Both choices are 2rem wide, and their labels are cut by the box.
    ['two choices under the least target in width', '.ui-consent button { flex: 0 0 2rem; min-inline-size: 0; padding-inline: 0; overflow: hidden; }', [new RegExp(`^"Accept" is 32px wide, under the least target of ${any}px$`), new RegExp(`^"Reject" is 32px wide, under the least target of ${any}px$`)]],
    // "Accept" loses its fill: it is a line of words, as "Reject" was on main (#271).
    ['an Accept not filled', '.ui-consent .ui-consent-accept { background: transparent; }', [/^"Accept" is not filled$/]],
  ];
  for (const [fault, css, reported] of knownBads) {
    const style = await page.addStyleTag({ content: css });
    const found = await oneControlDrawnTwice(page);
    await style.evaluate((node) => node.parentNode?.removeChild(node));
    expect(found, `${fault}: the reading let it pass`).toHaveLength(reported.length);
    found.forEach((one, at) => expect(one, `${fault}: fault ${at + 1}`).toMatch(reported[at]!));
    // The rule is off the page again: the reading stands right, so the next fault is asked alone.
    expect(await oneControlDrawnTwice(page), `${fault}: its rule stayed on the page`).toEqual([]);
  }
});

/**
 * What the keyboard can do with the box of the table, as a report: it is focusable by its markup, it takes the focus,
 * and the right arrow scrolls it; or which of the three fails. (Chromium alone makes a scroller reachable without a
 * tabindex, which is why the markup is read too.) A key's scroll is animated: the box moves over the next frames, and
 * later on a slow machine, so the reading waits for it instead of reading the box at once.
 */
async function keyboardReachesTheBox(page: import('@playwright/test').Page): Promise<string> {
  const box = page.locator('.ui-prose-scroll');
  if ((await box.evaluate((el) => el.tabIndex)) < 0) return 'the box takes no focus by its markup: no tabindex';
  await box.focus();
  if (!(await box.evaluate((el) => document.activeElement === el))) return 'the box is focusable by its markup, but takes no focus';
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  let moved = 0;
  try {
    await expect.poll(async () => (moved = await box.evaluate((el) => el.scrollLeft)), { message: 'the right arrow scrolls the box' }).toBeGreaterThan(0);
  } catch {
    // Reported by what follows: the box did not move in the time the reading waits.
  }
  return moved > 0 ? `the box is focusable by its markup, takes the focus, and the right arrow scrolls it (${Math.round(moved)}px after two presses)` : 'the box takes the focus, but the right arrow does not scroll it';
}
const KEYBOARD_REACHES = /^the box is focusable by its markup, takes the focus, and the right arrow scrolls it/;

/**
 * What is wider than the viewport, as a report: how far the page runs past it, and the first elements whose right edge
 * is beyond it, each with its width. So that a machine difference is reported with its cause, and not as a bare number.
 */
async function widerThanTheViewport(page: import('@playwright/test').Page): Promise<{ overflow: number; report: string }> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - width;
    const name = (el: Element): string => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
    const clipped = (el: Element): boolean => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
      return false;
    };
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > width + 0.5 && !clipped(el))
      .slice(0, 5)
      .map((el) => `${name(el)}, ${Math.round(el.getBoundingClientRect().width)}px wide, its right edge at ${Math.round(el.getBoundingClientRect().right)}px`);
    return { overflow, report: `the page runs ${overflow}px past the viewport of ${width}px${wide.length ? `: ${wide.join('; ')}` : ''}` };
  });
}

/** The widths of a phone the Cookie policy page is read at. */
const PHONE_WIDTHS = [300, 320, 390] as const;
/**
 * What one page costs the test below: a download under its theme, the reading of the keyboard and an audit. Playwright
 * gives a test thirty seconds, and the test reads the page under every theme on the disk at every width of a phone: on
 * the runner of CI its thirty pages took 19.8 seconds on one run and ran past thirty on a slower one (pull request #238).
 */
const COOKIE_PAGE_MS = 2000;

test('the Cookie policy page with a tool on does not scroll sideways on a phone: its table scrolls inside a box the keyboard can reach, and axe finds nothing', async ({ page }) => {
  // The limit grows with what the test reads, and hides no theme and no width.
  test.setTimeout(THEMES.length * PHONE_WIDTHS.length * COOKIE_PAGE_MS);
  for (const theme of THEMES) {
    await siteUnderTheme(page, theme);
    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/cookies/');
      await page.locator('table.ui-prose-table').waitFor({ state: 'attached' });
      const found = await widerThanTheViewport(page);
      expect(found.overflow, `${theme.id} at ${width}px: ${found.report}`).toBe(0);
      expect(await keyboardReachesTheBox(page), `${theme.id} at ${width}px`).toMatch(KEYBOARD_REACHES);
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes`), `${theme.id} at ${width}px`).toEqual([]);
    }
  }
});

test('known-bad, the table: with the box’s scroll taken away the page runs past the viewport and names the table, and with its focus taken away the keyboard reading says why', async ({ page }) => {
  await siteUnderTheme(page, THEMES[0]!);
  for (const width of [300, 320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('http://site.test/cookies/');
    expect((await widerThanTheViewport(page)).overflow, `at ${width}px`).toBe(0);
    expect(await keyboardReachesTheBox(page), `at ${width}px`).toMatch(KEYBOARD_REACHES);
    // The scroll taken from the box: the table is as wide as its content, and the page with it. The reading names it.
    const away = await page.addStyleTag({ content: '.ui-prose-scroll { overflow: visible !important; }' });
    const run = await widerThanTheViewport(page);
    expect(run.overflow, `the reading let the page scroll sideways at ${width}px`).toBeGreaterThan(0);
    expect(run.report, `the reading did not name what is wider at ${width}px`).toMatch(/runs \d+px past the viewport of \d+px: (div\.ui-prose-scroll|table\.ui-prose-table), \d+px wide/);
    await away.evaluate((style) => style.parentNode?.removeChild(style));
    // The focus taken from the box: the reading fails for its own reason.
    await page.goto('http://site.test/cookies/');
    await page.locator('.ui-prose-scroll').evaluate((el) => el.removeAttribute('tabindex'));
    expect(await keyboardReachesTheBox(page), `the reading let a box that takes no focus pass at ${width}px`).toBe('the box takes no focus by its markup: no tabindex');
  }
});
