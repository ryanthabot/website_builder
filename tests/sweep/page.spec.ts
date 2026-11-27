import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Themes = typeof import('../../src/site/themes');
type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
const { serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');

for (const theme of THEMES) {
  test(`${theme.id}: the reference layouts together do not scroll sideways`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design }));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/index.html');
      expect((await page.evaluate(measure)).overflow, `${theme.id} at ${width}px`).toBe(0);
    }
  });
}
