import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Serve = typeof import('../helpers/serve');
type Themes = typeof import('../../src/site/themes');
type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
type Look = typeof import('./look');
type Catalog = typeof import('../../src/site/contract/catalog');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { serveGallery, serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { THEMES, getTheme } = await library<Themes>('/src/site/themes/index.ts');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
// The readings of the look of the header and hero layouts (issue #263), of the location and contact layouts (issue #268), of the gallery, pricing and reviews layouts (issue #264), of the trust, offers and features layouts (issue #266), of the rows that close by a count (issue #283, the review of the carry of PR #280), of the about, process, FAQ and call to action layouts (issue #269), of the footer layouts (issue #267), of hero-1's crop (issue #287) and of the small holes the look issues left (issue #314), each inside the root of its layout alone, and for issue #314 on the page its note names: a built page, or the sheet's look.
const { PROBES, read, settle, targetSize, narrowOnes, targetFaults, KNOWN_BAD_TARGETS, KNOWN_BAD_PRESS_AWAY, KNOWN_BAD_PRESS_ON, pressAtMenu, pressFaults } = await library<Look>('/tests/sweep/look.ts');
const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { openBuilder, bringSection } = await library<typeof import('../helpers/builder')>('/tests/helpers/builder.ts');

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
 * action; issue #267: the footers; issue #287: the crop of hero-1's photo; issue #314: the small holes the look issues left (the bar of a header on
 * a BUILT page, the groups of features-6, the plans of pricing-9, the fields of contact-8, the lines of location-9 and location-10, and the
 * empty half of hero-4 on the sheet's look of its page), last of all. Each reading is taken on the gallery's page (K.3), at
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
      // Issue #330: an edited copy of the page, which the reading must report by name, so that a check is seen to fail.
      const edited = probe.edited;
      if (edited) {
        const copy = `${place} under ${theme.name}, the edited copy (${edited.name})`;
        const style = await page.addStyleTag({ content: edited.css });
        const found = probe.faults((await page.evaluate(probe.probe, probe.layout)) as import('./look').Reading['numbers']);
        await style.evaluate((node) => node.parentNode?.removeChild(node));
        expect(found, `${copy}: the reading let it pass`).toHaveLength(edited.faults.length);
        found.forEach((one, at) => expect(one, `${copy}: fault ${at + 1}`).toMatch(edited.faults[at]!));
      }
    });
  }
}

/*
 * Issue #314, item 27 of #245: every button and link of the library is a target of 44px in width and in height at 390px, where a finger
 * finds it. One reading across every layout, in a test of its own for each theme: the page of each layout as it stands, a menu shut.
 * A link that a shut menu holds has no box until the menu opens, and is not read here. On main the reading was red under every theme for
 * header-8 (its link of the logo, 32px square), under Luxury & Elegant for every footer ("Terms", 43px wide) and for contact-1 and
 * footer-1 (their links to write, 25px to 33px tall). The test runs in the group `rest` of the sweep: its title names no layout.
 */
for (const theme of THEMES) {
  test(`every button and link of every layout is a target of 44px in width and in height at 390px, under ${theme.name} (issue #314)`, async ({ page }) => {
    // One page for each layout of the library: the limit grows with their number, as the audit of the page band does (K.3), and hides no layout.
    test.setTimeout(1_500 * LAYOUTS.size);
    // The reading reports the fault it was written for, from the numbers measured before the fix.
    const planted = targetFaults(KNOWN_BAD_TARGETS);
    expect(planted, 'the reading does not report the numbers measured before the fix').toHaveLength(2);
    for (const one of planted) expect(one, 'a fault is said with its numbers').toMatch(/\d/);

    await serveGallery(page);
    await page.setViewportSize({ width: 390, height: 800 });
    const faults: string[] = [];
    let read = 0;
    for (const layout of LAYOUTS.keys()) {
      await page.goto(`http://site.test/${layout}/${theme.id}/default.html`);
      await page.evaluate(settle);
      const numbers = (await page.evaluate(targetSize)) as Record<string, number>;
      read += numbers.targets!;
      // A fault names what is under the size, as the page shows it.
      const found = targetFaults(numbers);
      if (found.length > 0) {
        const ones = await page.evaluate(narrowOnes);
        faults.push(...found.map((one) => `${layout}: ${one} [${ones.join('; ')}]`));
      }
    }
    // What was read is said, so that a report can quote it.
    console.log(`every layout at 390px, under ${theme.id}, read ${read} buttons and links; faults: ${faults.length}`);
    expect(read, `under ${theme.name}: the reading read almost nothing`).toBeGreaterThan(LAYOUTS.size);
    expect(faults, `under ${theme.name}:\n${faults.join('\n')}`).toEqual([]);
  });
}

/*
 * Issue #330, items 22 and 23 of #245: the bar's press, read on the tool's own page as a run of Playwright builds it. The title names no layout, so the
 * test runs in the group `rest` of the sweep. `pressAtMenu` and `pressFaults` are in look.ts, with the note of the reading.
 */
test('the bar of a section takes the pointer only while it is shown: on the tool\u2019s page, with the pointer away a press at the centre of the menu button reaches the button, and with the pointer on the header the bar takes it (issue #330)', async ({ page }) => {
  // The reading reports the fault it was written for, from numbers planted: the rule taken away, on either side.
  for (const [where, bad, faults] of [['away from the frame', KNOWN_BAD_PRESS_AWAY, 2], ['resting on the header', KNOWN_BAD_PRESS_ON, 1]] as const) {
    const planted = pressFaults(where)(bad);
    expect(planted, `the reading does not report the numbers of a bar that fails with the pointer ${where}`).toHaveLength(faults);
    for (const one of planted) expect(one, 'a fault is said with its numbers').toMatch(/\d/);
  }
  await openBuilder(page);
  await page.getByRole('radio', { name: 'Phone' }).check();
  const frame = page.frameLocator('iframe[name="preview"]');
  const toggle = frame.locator('header [data-nav-toggle], header details > summary');
  await expect(toggle).toBeVisible();
  // With the pointer away from the frame: the bar of the header is not shown, and a press at the centre of the menu button reaches the button.
  await page.mouse.move(2, 2);
  const away = (await page.evaluate(pressAtMenu)) as import('./look').Reading['numbers'];
  // What was read is said, so that a report can quote it.
  console.log(`the bar\u2019s press on the tool\u2019s page, the pointer away, read: ${JSON.stringify(away)}`);
  expect(pressFaults('away from the frame')(away), 'with the pointer away from the frame').toEqual([]);
  // And the press opens the menu, as a visitor's does.
  await page.mouse.click(away.x as number, away.y as number);
  expect(await toggle.evaluate((el) => el.closest('details')?.hasAttribute('open') ?? el.getAttribute('aria-expanded') === 'true'), 'with the pointer away: the press at the centre of the menu button did not open the menu').toBe(true);
  // The menu is shut again, and the pointer rests on the header: its bar is shown, and takes a press at the centre of the menu button.
  await toggle.press('Escape');
  await bringSection(page, 'header');
  const on = (await page.evaluate(pressAtMenu)) as import('./look').Reading['numbers'];
  console.log(`the bar\u2019s press on the tool\u2019s page, the pointer on the header, read: ${JSON.stringify(on)}`);
  expect(pressFaults('resting on the header')(on), 'with the pointer resting on the header').toEqual([]);
  // The known-bads, as edited copies of the page: the rule taken away on either side, read back from the page. No press is sent into a bar that is
  // shown but not looked at: its buttons would take it.
  for (const [where, css] of [
    ['away from the frame', '.b-sec-float { pointer-events: auto !important; }'],
    ['resting on the header', '.b-sec-float.is-hover, .b-sec-float:focus-within { pointer-events: none !important; }'],
  ] as const) {
    if (where === 'away from the frame') await page.mouse.move(2, 2);
    else await bringSection(page, 'header');
    const style = await page.addStyleTag({ content: css });
    const found = pressFaults(where)((await page.evaluate(pressAtMenu)) as import('./look').Reading['numbers']);
    await style.evaluate((node) => node.parentNode?.removeChild(node));
    if (where === 'away from the frame') {
      // The bar takes a press at its own centre; whether it also stands over the centre of the menu button is the page's geometry (the width of the bar), and is not held.
      expect(found, 'the edited copy, a bar that is not shown takes the pointer: the reading let it pass').toContainEqual(expect.stringMatching(/^with the pointer away from the frame, a press at the centre of the bar of the header would hit it \(0 is the frame\): the bar takes the pointer while it is not shown$/));
      expect(found).toHaveLength(found.filter((one) => /^with the pointer away from the frame, a press at the centre of the (bar of the header|menu button)/.test(one)).length);
    } else {
      expect(found, 'the edited copy, a bar that is shown takes no pointer: the reading let it pass').toEqual([expect.stringMatching(/^with the pointer resting on the header, a press at the centre of the bar of the header would reach the frame under it \(1 is the bar\): the bar takes no pointer while it is shown$/)]);
    }
  }
});

test('the gallery\u2019s page runs no script, as the readings of the menu suppose (issue #263)', async ({ page }) => {
  await serveGallery(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://site.test/header-2/${THEMES[0]!.id}/default.html`);
  await page.evaluate(settle);
  expect(await page.evaluate(() => [document.scripts.length, document.documentElement.classList.contains('js')])).toEqual([0, false]);
});
