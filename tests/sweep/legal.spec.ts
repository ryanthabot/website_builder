import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The library and its helpers come through Vite, because Playwright cannot import them (K.3). The types are named
// with `typeof import(...)`, which TypeScript erases.
const { THEMES } = await library<typeof import('../../src/site/themes')>('/src/site/themes/index.ts');
const { LEGAL_PAGES } = await library<typeof import('../../src/site/generator/legal')>('/src/site/generator/legal/index.ts');
const { generateProject } = await library<typeof import('../../src/site/generator/project')>('/src/site/generator/project.ts');
const { projectInput } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { serveProject } = await library<typeof import('../helpers/serve')>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<typeof import('./sweep')>('/tests/sweep/sweep.ts');

const FOLDERS = ['', ...LEGAL_PAGES.map((page) => `${page.slug}/`)];

for (const theme of THEMES) {
  test(`${theme.id}: the legal pages do not scroll sideways, and their links work`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design }));
    for (const path of FOLDERS) {
      await page.goto(`http://site.test/${path}`);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        expect((await page.evaluate(measure)).overflow, `${path} at ${width}px`).toBe(0);
      }
    }
    await page.goto('http://site.test/');
    // The default wording gives the footer three legal links of its own, and all three say "Privacy" (B.5: the label's
    // example). The link to the Accessibility statement is the one that is on the page once.
    await page.getByRole('contentinfo').getByRole('link', { name: 'Accessibility', exact: true }).click();
    await expect(page).toHaveURL('http://site.test/accessibility/');
    await page.getByRole('banner').getByRole('link', { name: 'Contact', exact: true }).click();
    await expect(page).toHaveURL('http://site.test/#contact');
  });
}

test('the legal pages have no accessibility violations', async ({ page }) => {
  await serveProject(page, await generateProject(projectInput()));
  await page.setViewportSize({ width: 390, height: 800 });
  for (const path of FOLDERS.slice(1)) {
    await page.goto(`http://site.test/${path}`);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.map((v) => `${path} ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});
