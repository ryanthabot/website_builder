import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Serve = typeof import('../helpers/serve');
type Themes = typeof import('../../src/site/themes');
type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
type Look = typeof import('./look');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { serveGallery, serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { THEMES, getTheme } = await library<Themes>('/src/site/themes/index.ts');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
// The readings of the look of the header and hero layouts (issue #263), of the location and contact layouts (issue #268), of the gallery, pricing and reviews layouts (issue #264), of the trust, offers and features layouts (issue #266), of the rows that close by a count (issue #283, the review of the carry of PR #280), of the about, process, FAQ and call to action layouts (issue #269), of the footer layouts (issue #267) and of hero-1's crop (issue #287), each inside the root of its layout alone.
const { PROBES, read, settle } = await library<Look>('/tests/sweep/look.ts');

/**
 * The built page of a reading that needs one (issue #314): the project of the fixture, with the layout of the probe in the place
 * of its type and under the theme, served from memory and opened. Header, hero, FAQ, contact and footer, as the fixture has them.
 */
const built: import('./look').Built = async (page, layout, theme) => {
  const input = projectInput();
  const found = getTheme(theme)!;
  const type = layout.slice(0, layout.lastIndexOf('-'));
  input.design = {
    ...input.design,
    theme,
    colours: { preset: found.colours.preset },
    sections: input.design.sections.map((section) => (section.type === type ? { ...section, layout: Number(layout.slice(type.length + 1)) } : section)),
  };
  await serveProject(page, await generateProject(input));
  await page.goto('http://site.test/index.html');
};

/*
 * Issue #263: the look of the library, the header and the hero; issue #268: the location and the contact; issue #264: the
 * gallery, the pricing and the reviews; issue #266: the trust, the offers and the features; issue #283: the rows of the gallery
 * and the pricing that close by a count, read with one or two items; issue #269: the about, the process, the FAQ and the call to
 * action; issue #267: the footers; issue #287: the crop of hero-1's photo, last of all. Each reading is taken on the gallery's page (K.3), at
 * the width its note names, under the default theme or under the one its note names, with the default wording or with the one its note
 * names. Each is given first the numbers it gave on main before the fix, and must report its fault: so a reading that reads nothing cannot
 * pass. Then the page as it is must stand right.
 * A test runs in the group of its layout's section type: its title names the layout (scripts/sweep-groups.mjs).
 * Issue #304: taken under one theme alone, a reading held nothing under the other nine, which change the type scale, the fonts, the borders and
 * the room. So every reading is taken under each of the ten themes, in a test of its own, and the title names the theme. What a theme itself
 * draws is let through where the reading says so.
 */
for (const probe of PROBES) {
  for (const theme of THEMES) {
    const place = `${probe.layout} at ${probe.width}px${probe.size ? ` with the ${probe.size} wording` : ''}`;
    test(`${place}, under ${theme.name}: ${probe.title} (issue #${probe.issue ?? 263})`, async ({ page }) => {
      // The reading reports the fault it was written for, from the numbers measured before the fix, under the theme each was read in.
      const planted = [probe.knownBad].flat().flatMap((bad) => {
        const faults = probe.faults(bad.numbers);
        expect(faults, `${probe.layout}${bad.theme ? ` under ${bad.theme}` : ''}: the reading does not report the numbers measured before the fix`).toHaveLength(bad.faults);
        return faults;
      });
      for (const one of planted) expect(one, `${probe.layout}: a fault is said with its numbers`).toMatch(/\d/);

      if (!probe.built) await serveGallery(page);
      const { numbers, faults } = await read(page, probe, theme.id, built);
      // What was read is said, so that a report can quote it.
      console.log(`${place}, under ${theme.id}, read: ${JSON.stringify(numbers)}`);
      expect(faults, `${place} under ${theme.name}: ${faults.join('; ')}`).toEqual([]);
      // And the reading read something: every number is a number.
      for (const value of Object.values(numbers)) for (const one of typeof value === 'number' ? [value] : value) expect(Number.isFinite(one), `${place} under ${theme.name}: read ${JSON.stringify(numbers)}`).toBe(true);
    });
  }
}

test('the gallery\u2019s page runs no script, as the readings of the menu suppose (issue #263)', async ({ page }) => {
  await serveGallery(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://site.test/header-2/${THEMES[0]!.id}/default.html`);
  await page.evaluate(settle);
  expect(await page.evaluate(() => [document.scripts.length, document.documentElement.classList.contains('js')])).toEqual([0, false]);
});
