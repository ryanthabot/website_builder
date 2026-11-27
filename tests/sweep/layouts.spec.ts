import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');

test.describe.configure({ mode: 'parallel' });

for (const key of LAYOUTS.keys()) {
  for (const theme of THEMES) {
    for (const size of ['default', 'long', 'min', 'many'] as const) {
      test(`${key} on ${theme.id}, ${size} wording: no sideways scroll at ${WIDTHS.length} widths`, async ({ page }) => {
        await serveGallery(page);
        await page.goto(`http://site.test/${key}/${theme.id}/${size}.html`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const result = await page.evaluate(measure);
          expect(result.overflow, `${key} ${theme.id} ${size} at ${width}px: ${result.offenders.join(', ')}`).toBe(0);
        }
      });
    }

    for (const width of [390, 1280]) {
      test(`${key} on ${theme.id} at ${width}px: no accessibility violations`, async ({ page }) => {
        await serveGallery(page);
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/${key}/${theme.id}/default.html`);
        const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        // An incomplete result is read as a violation is: text at 1:1 with its background is one, and it is invisible.
        const found = [...scan.violations, ...scan.incomplete].map((v) => `${v.id}: ${v.nodes.length} nodes: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`);
        expect(found).toEqual([]);
      });
    }
  }
}

test('the sweep itself reports a layout known to overflow', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://site.test/${[...LAYOUTS.keys()][0]}/${THEMES[0]!.id}/default.html`);
  expect((await page.evaluate(measure)).overflow).toBeGreaterThan(0);
});

// ---------- Task 1.13, after the plan's text (issue #163): the corrections of K.3, each held by its own reading, and a known-bad example for each reading of the sweep and of the audit ----------

type Styles = typeof import('../../src/site/generator/styles');
const { buildPreviewStyles } = await library<Styles>('/src/site/generator/styles.ts');

/** The tags of the audit, as the tests above read them. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const firstLayout = [...LAYOUTS.keys()][0]!;
const firstTheme = THEMES[0]!;
const pageOf = (layout: string, theme = firstTheme.id): string => `http://site.test/${layout}/${theme}/default.html`;
/** The styles of a layout page as the page should hold them: the parts of the preview, one on each line. */
const STYLES = buildPreviewStyles().join('\n');

/**
 * How many rules the browser keeps in the page's own <style>, how many the same styles keep when they are parsed on
 * their own, and what two of them give the page: the box model of the body and a token of the theme. Runs in the page.
 */
function rulesKept(styles: string): { page: number; whole: number; boxSizing: string; sectionSpace: string } {
  const probe = document.createElement('style');
  probe.textContent = styles;
  document.head.appendChild(probe);
  const whole = probe.sheet!.cssRules.length;
  probe.remove();
  return {
    page: (document.querySelector('style') as HTMLStyleElement).sheet!.cssRules.length,
    whole,
    boxSizing: getComputedStyle(document.body).boxSizing,
    sectionSpace: getComputedStyle(document.documentElement).getPropertyValue('--space-section').trim(),
  };
}

/** How the font faces of a page stand once its fonts have settled. Runs in the page. */
async function fontsOfPage(): Promise<{ faces: number; loaded: number; failed: number }> {
  await document.fonts.ready;
  const faces = [...document.fonts].map((face) => face.status);
  return { faces: faces.length, loaded: faces.filter((status) => status === 'loaded').length, failed: faces.filter((status) => status === 'error').length };
}

/**
 * What the audit reports of a page: every rule that found something, a violation or an incomplete result, as
 * "rule: how many nodes: the elements". Text at 1:1 with its background is an incomplete result for axe, and it is invisible.
 */
async function foundOf(page: import('@playwright/test').Page): Promise<string[]> {
  const scan = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return [...scan.violations, ...scan.incomplete].map((v) => `${v.id}: ${v.nodes.length} nodes: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`);
}

/** What a page hides until a script shows it, and how much of it is seen: the items of reveal at full opacity. Runs in the page. */
function itemsSeen(): { scripts: number; items: number; seen: number } {
  const items = [...document.querySelectorAll('[data-reveal]')];
  return { scripts: document.querySelectorAll('script').length, items: items.length, seen: items.filter((el) => getComputedStyle(el).opacity === '1').length };
}

// K.3's `layoutDocument` writes the styles of the preview into one <style>. `buildPreviewStyles()` is a list, and a
// list written with `${...}` is joined with a comma. A comma before a rule goes into that rule's selector, and the
// browser drops the rule: the page then has no token of its theme, no box model and no grid rule for its layout.
for (const key of LAYOUTS.keys()) {
  test(`${key}: its page keeps every rule of the styles it is given`, async ({ page }) => {
    await serveGallery(page);
    await page.goto(pageOf(key));
    const kept = await page.evaluate(rulesKept, STYLES);
    expect(kept.page, `${key}: the page keeps ${kept.page} rules of ${kept.whole}`).toBe(kept.whole);
    expect(kept.boxSizing, `${key}: the rule that gives the page its box model is not kept`).toBe('border-box');
    expect(kept.sectionSpace, `${key}: the tokens of the theme are not kept`).not.toBe('');
  });
}

test('the reading of the rules reports a page that writes its styles as a list, as K.3 first did', async ({ page }) => {
  await serveGallery(page, (html) => html.replace(STYLES, () => buildPreviewStyles().join(',')));
  await page.goto(pageOf(firstLayout));
  const kept = await page.evaluate(rulesKept, STYLES);
  // One rule is lost after each comma, and there is a comma between each two parts.
  expect(kept.whole - kept.page).toBe(buildPreviewStyles().length - 1);
  expect(kept.boxSizing).not.toBe('border-box');
});

// K.3's `serveGallery` answers a file of public/ as a file. The fonts of a theme are such files, and their path has
// three parts, like the path of a layout page.
for (const theme of THEMES) {
  test(`${theme.id}: a layout page is given the fonts of its theme as files`, async ({ page }) => {
    const answered: string[] = [];
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/fonts/')) answered.push(`${path}: ${response.status()} ${response.headers()['content-type']}`);
    });
    await serveGallery(page);
    await page.goto(pageOf(firstLayout, theme.id));
    const fonts = await page.evaluate(fontsOfPage);
    expect(answered.length, `${theme.id}: the page did not ask for the fonts of its theme`).toBeGreaterThan(0);
    for (const one of answered) expect(one).toMatch(/^\/fonts\/[\w.-]+\/[\w.-]+\.woff2: 200 font\/woff2$/);
    expect(fonts.loaded, `${theme.id}: ${fonts.loaded} of ${fonts.faces} font faces loaded`).toBeGreaterThan(0);
    expect(fonts.failed, `${theme.id}: ${fonts.failed} font faces failed`).toBe(0);
  });
}

test('the reading of the fonts reports a page whose fonts are answered with something else, as K.3 first did', async ({ page }) => {
  await serveGallery(page);
  // A route taken later answers first. The fonts get a page, as they did when a path of three parts was always a layout page.
  await page.route('http://site.test/fonts/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Not a font</title>' }));
  await page.goto(pageOf(firstLayout));
  const fonts = await page.evaluate(fontsOfPage);
  expect(fonts.failed, `${fonts.failed} font faces failed`).toBeGreaterThan(0);
});

test('the gallery answers 404 for a path that is no layout page, no sheet and no file', async ({ page }) => {
  await serveGallery(page);
  const missingTheme = `${firstLayout}/no-such-theme`;
  for (const path of ['nothing/here.txt', 'fonts/inter/no-such-file.woff2', `${missingTheme}/default.html`, 'no-such-layout/sunlit/default.html']) {
    const answer = await page.goto(`http://site.test/${path}`);
    expect(answer?.status(), path).toBe(404);
  }
});

test('the sweep names what sticks out', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div class="s-known-bad" style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  const result = await page.evaluate(measure);
  expect(result.overflow).toBeGreaterThan(0);
  expect(result.offenders).toContain('div.s-known-bad');
});

test('the sweep does not count what a box that scrolls on its own clips', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div style="width:100%;overflow-x:auto"><div style="width:3000px">wide, inside a box that scrolls</div></div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await page.evaluate(measure)).toEqual({ overflow: 0, offenders: [] });
});

// K.3's `layoutDocument` writes a page that carries no script, and says so: the body has no class "js". With that class
// and no script, what reveal hides until a script shows it was never shown: faq-1 and faq-2 drew their heading alone.
const REVEALING = [...LAYOUTS].filter(([, mod]) => mod.meta.behaviours.includes('reveal'));
expect(REVEALING.length, 'no layout uses reveal, so the reading below reads nothing').toBeGreaterThan(0);
for (const [key, mod] of REVEALING) {
  test(`${key}: a page with no script shows what reveal would reveal, on the gallery page and on a sheet`, async ({ page }) => {
    await serveGallery(page);
    await page.goto(pageOf(key));
    const shown = await page.evaluate(itemsSeen);
    expect(shown.scripts).toBe(0);
    expect(shown.items).toBeGreaterThan(0);
    expect(shown.seen, `${key}: ${shown.seen} of ${shown.items} items seen`).toBe(shown.items);
    await page.goto(`http://site.test/__sheet/${firstTheme.id}/${mod.meta.type}`);
    const frame = await (await page.locator(`iframe[title="${key}"]`).elementHandle()).contentFrame();
    await frame!.waitForSelector('[data-reveal]');
    const inSheet = await frame!.evaluate(itemsSeen);
    expect(inSheet.seen, `${key} in a sheet: ${inSheet.seen} of ${inSheet.items} items seen`).toBe(inSheet.items);
  });
}

test('the reading of what is hidden reports the page with the class "js" put back, as K.3 first wrote it', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('<body>', '<body class="js">'));
  await page.goto(pageOf(REVEALING[0]![0]));
  const shown = await page.evaluate(itemsSeen);
  expect(shown.items).toBeGreaterThan(0);
  expect(shown.scripts).toBe(0);
  expect(shown.seen, `${shown.seen} of ${shown.items} items seen with the class "js" and no script`).toBe(0);
});

/** A page known to be reported by the audit under each tag: what is put at the top of a layout page's body, and what the audit says of it. */
const KNOWN_BAD: [tag: string, what: string, reported: string, html: string][] = [
  ['wcag2a', 'a violation', 'image-alt: 1 nodes', '<img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2740%27 height=%2740%27%3E%3Crect width=%2740%27 height=%2740%27/%3E%3C/svg%3E" />'],
  ['wcag2aa', 'a violation, a sentence at 2.85:1', 'color-contrast: 1 nodes', '<p style="margin:0;padding:16px;color:#999999;background:#ffffff">A sentence known to be too pale on its background</p>'],
  ['wcag21a', 'a violation', 'label-content-name-mismatch: 1 nodes', '<button type="button" aria-label="Another name">Known bad</button>'],
  ['wcag21aa', 'a violation', 'autocomplete-valid: 1 nodes', '<p style="margin:0"><label>Known bad <input autocomplete="emal" /></label></p>'],
  // Two small targets side by side: one alone passes, for the space around it.
  ['wcag22aa', 'a violation', 'target-size: 2 nodes', '<p style="margin:0"><button type="button" aria-label="Known bad" style="display:inline-block;width:12px;height:12px;background:#000;border:0"></button><button type="button" aria-label="Known bad too" style="display:inline-block;width:12px;height:12px;background:#000;border:0"></button></p>'],
  // Axe cannot tell it from text hidden on purpose, so it is an incomplete result; the audit reports it as it does a violation.
  ['wcag2aa', 'an incomplete result, a sentence at 1:1 with its background', 'color-contrast: 1 nodes', '<p style="margin:0;padding:16px;color:#767676;background:#767676">A sentence known to be invisible on its background</p>'],
];
for (const [tag, what, reported, html] of KNOWN_BAD) {
  test(`the audit reports a page known to give ${what} under ${tag}`, async ({ page }) => {
    await serveGallery(page, (served) => served.replace('<body>', `<body>${html}`));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(pageOf(firstLayout));
    expect(await foundOf(page)).toEqual([expect.stringMatching(new RegExp(`^${reported}: `))]);
  });
}
