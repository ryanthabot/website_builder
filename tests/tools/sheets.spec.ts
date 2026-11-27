import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Design = typeof import('../../src/site/spec/design');
type Serve = typeof import('../helpers/serve');

const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { SECTION_TYPES } = await library<Design>('/src/site/spec/design.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');

for (const theme of THEMES) {
  for (const type of SECTION_TYPES) {
    test(`sheet: ${theme.id} ${type}`, async ({ page }) => {
      test.skip(process.env.THEME !== undefined && process.env.THEME !== theme.id);
      test.skip(process.env.LAYOUT !== undefined && !process.env.LAYOUT.startsWith(`${type}-`));
      test.skip(![...LAYOUTS.keys()].some((key) => key.startsWith(`${type}-`)), `no layout of the type ${type} is built yet`);
      await serveGallery(page);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/__sheet/${theme.id}/${type}`);
        await expect(page.locator('iframe').first()).toBeVisible();
        mkdirSync(`artifacts/sheets/${theme.id}`, { recursive: true });
        await page.screenshot({ path: `artifacts/sheets/${theme.id}/${type}-${width}.png`, fullPage: true });
      }
    });
  }
}
