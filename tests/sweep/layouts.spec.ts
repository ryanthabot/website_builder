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
        expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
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
