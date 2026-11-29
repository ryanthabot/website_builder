import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';

// The library and the helpers that need it come through Vite, because Playwright cannot import them (K.3). The types
// are named with `typeof import(...)`, which TypeScript erases.
const { renderBody } = await library<typeof import('../../src/site/generator/render')>('/src/site/generator/render.tsx');
const { blankDesign, ruleExamples } = await library<typeof import('../../src/builder/blank')>('/src/builder/blank.ts');
const { builderMarks } = await library<typeof import('../../src/builder/marks')>('/src/builder/marks.ts');
const { previewContext } = await library<typeof import('../../src/shared/preview/context')>('/src/shared/preview/context.ts');
const { bringSection, openBuilder, previewHtml } = await library<typeof import('../helpers/builder')>('/tests/helpers/builder.ts');

/** Two writings of the same markup differ only in these, which a browser rewrites when it reads markup: an attribute written with no value comes back as `name=""`, a tag closed with a slash comes back without it, and the four attributes below are filled in. */
const normalise = (html: string): string =>
  html
    .replaceAll('/>', '>')
    .replace(/ (src|srcset|sizes|style)="[^"]*"/g, '')
    .replace(/ ([a-z][a-z0-9-]*)(?=[ >])/g, ' $1=""');

test('the preview writes the page a download would write', async ({ page }) => {
  await openBuilder(page);
  const design = blankDesign();
  const content = ruleExamples(design);
  const exported = renderBody({
    design, content, mode: 'export', examples: content,
    ctx: { mode: 'export', href: (target) => target, photoSrc: () => 'x', placeholderSrc: (shape, width) => `images/placeholder-${shape}-${width}.webp` },
  });
  // What `renderBody` wrote inside <main>: the header stands before it and the footer after it.
  const open = '<main id="main">';
  const inside = (body: string): string => body.slice(body.indexOf(open) + open.length, body.lastIndexOf('</main>'));
  // The builder marks what the design leaves empty, and a download leaves the marks out (issue #235). The frame shows the page the renderer writes with the marks of the builder…
  const context = previewContext({ design, content, examples: content, marks: builderMarks(design) });
  const marked = renderBody({ design, content, mode: 'preview', examples: content, ctx: context });
  expect(normalise(await previewHtml(page))).toBe(normalise(inside(marked)));
  // …and the same page without the marks is the page a download writes.
  const unmarked = renderBody({ design, content, mode: 'preview', examples: content, ctx: { ...context, marks: undefined } });
  expect(normalise(inside(unmarked))).toBe(normalise(inside(exported)));
  // So the marks are what the frame shows beside the page a download writes, and nothing else is.
  expect(marked).toContain('data-sample=""');
  expect(inside(exported)).not.toContain('data-sample=""');
});

test('a link in the preview does not leave the preview', async ({ page, context }) => {
  await openBuilder(page);
  const frame = page.frameLocator('iframe[name="preview"]');
  // The blank design has no phone number and no link to a social network. Two are typed for it, as the wording step types them (Task 3.4).
  await page.evaluate(async () => {
    const path = '/src/builder/state/index.ts';
    const { content } = (await import(path)) as typeof import('../../src/builder/state/index');
    content.value = { ...content.value, site: { ...content.value.site, phone: '+1 555 0100', social: [{ label: 'Example', url: 'https://example.com/' }] } };
  });
  await expect(frame.getByRole('link', { name: 'Example', exact: true })).toBeAttached();
  // A mark on the document of the frame: a document that was left and loaded again would not have it.
  await frame.locator('html').evaluate((html) => { html.dataset.preview = 'first'; });
  const opened: Page[] = [];
  context.on('page', (other) => opened.push(other));
  // What a click or a form must never cause: the frame asking for another document, or asking for one of the addresses below.
  const left: string[] = [];
  page.on('request', (request) => {
    if (request.frame() === page.mainFrame()) return;
    if (request.isNavigationRequest() || /\/privacy\/|example\.com|\/api\/inquiry|tel:|mailto:/.test(request.url())) left.push(request.url());
  });
  const still = async (what: string): Promise<void> => {
    await expect(frame.locator('html'), what).toHaveAttribute('data-preview', 'first');
    expect(await frame.locator('html').evaluate((html) => html.ownerDocument.location.href), what).toMatch(/^about:srcdoc/);
    await expect(frame.locator('main > section'), what).toHaveCount(3);
  };
  await frame.getByRole('link', { name: 'Privacy', exact: true }).click();
  await still('after the Privacy link of the footer');
  await frame.getByRole('link', { name: '+1 555 0100' }).first().click();
  await still('after the phone number');
  await frame.getByRole('link', { name: 'Example', exact: true }).click();
  await still('after the link to a social network');
  await frame.getByRole('link', { name: 'Get a quote' }).first().click();
  await still('after the main button');
  await frame.locator('form').evaluate((form) => (form as HTMLFormElement).requestSubmit());
  await still('after the contact form was sent');
  expect(opened, 'pages opened').toHaveLength(0);
  expect(left, 'requests the frame made for another address').toEqual([]);
});

// What this test holds, and why (issue #195). The preview is brought up to date in place: the one section whose layout
// changed is drawn again and takes the place of the old one, in an effect of the preview's own that runs after a paint.
// - A read of the preview made at once after the click can come before that change (in 3 of 20 rounds it did), and a
//   scroll position read then says nothing. So the test waits until the preview holds the new layout.
// - The scroll number may move by the height the new layout adds: on a desk the FAQ on layout 2 is 2.5px taller, and the
//   browser keeps what is in view where it is by moving the scroll position 3px (1500 became 1503, read on 2026-11-28 at
//   1280px); on a phone the two layouts are as tall, and the number stays (1500 at 390px). So the test holds the view,
//   to the pixel, and not the number.
test('a layout change replaces that section and keeps the scroll position', async ({ page }) => {
  await openBuilder(page);
  const body = page.frameLocator('iframe[name="preview"]').locator('body');
  await body.evaluate((el) => { el.style.minHeight = '6000px'; });
  await body.evaluate(() => window.scrollTo(0, 1500));
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the FAQ first, as a visitor scrolls it there.
  await bringSection(page, 'faq');
  // Where the next section stands in the frame's viewport, to the pixel: what a visitor sees kept in place.
  const view = () => body.evaluate(() => Math.round(document.getElementById('contact')!.getBoundingClientRect().top));
  expect(await body.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const before = await view();
  await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: 'Next layout' }).click();
  await expect.poll(() => previewHtml(page)).toContain('class="s-faq-2 ');
  expect(await view()).toBe(before);
  expect(await previewHtml(page)).toContain('class="s-hero-1 ');
});

// What this test holds, and why (issue #286). A section's band is not its own: two neighbours never share one unless both
// use the page background, and the second gives way (`resolveBands`). The contact section of the blank design asks for the
// dark band, so the band it stands on turns on the band of the FAQ before it. A layout change leaves the outline alone, so
// the preview drew the FAQ again and no other section, and the contact kept the band it was first drawn with. The first
// test of this file compares the preview with a download after a whole draw only. This one compares the two after each
// change made in place, as a visitor makes them on the design step.
test('after a layout change every section has the band a download gives it', async ({ page }) => {
  await openBuilder(page);
  const frame = page.frameLocator('iframe[name="preview"]');
  // A mark on the document of the frame: a document that was left and loaded again would not have it.
  await frame.locator('html').evaluate((html) => { html.dataset.preview = 'first'; });
  // The band of every section's root, read from markup by one pattern for the preview and for a download alike: the test
  // runner has no document to parse with.
  const bandsOf = (html: string): string[] =>
    [...html.matchAll(/<(?:header|section|footer) id="([a-z0-9-]+)"[^>]*\bdata-section="[^"]*"[^>]*>/g)]
      .map(([tag, id]) => `${id} ${/\bdata-band="([a-z]+)"/.exec(tag)![1]} ${/\bui-band-[a-z]+/.exec(tag)![0]}`);
  // The page a download writes for the design and the wording as the builder holds them now.
  const download = async (): Promise<string> => {
    const { design, content, examples } = await page.evaluate(async () => {
      const path = '/src/builder/state/index.ts';
      const state = (await import(path)) as typeof import('../../src/builder/state/index');
      return { design: state.design.value, content: state.content.value, examples: state.examples.value };
    });
    return renderBody({
      design, content, examples, mode: 'export',
      ctx: { mode: 'export', href: (target) => target, photoSrc: () => 'x', placeholderSrc: (shape, width) => `images/placeholder-${shape}-${width}.webp` },
    });
  };
  const shown = (): Promise<string> => page.evaluate(() => document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!.contentDocument!.body.innerHTML);
  expect(bandsOf(await shown()), 'as the blank design starts').toEqual(bandsOf(await download()));
  // Six presses on "Next layout" bring the FAQ to layout 7, on the dark band the contact section asks for: a download
  // then stands the contact on the page band. One press on "Previous layout" brings the FAQ back to layout 6, on the page
  // band: a download then gives the contact the dark band.
  const presses: [string, number][] = [['Next layout', 2], ['Next layout', 3], ['Next layout', 4], ['Next layout', 5], ['Next layout', 6], ['Next layout', 7], ['Previous layout', 6]];
  for (const [press, layout] of presses) {
    // On a phone one bar stands, for the section nearest the top of the frame (issue #234).
    await bringSection(page, 'faq');
    await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: press }).click();
    await expect.poll(() => previewHtml(page)).toContain(`class="s-faq-${layout} `);
    expect(bandsOf(await shown()), `the FAQ on layout ${layout}`).toEqual(bandsOf(await download()));
    // The document of the frame stays: it is brought up to date in place and never loaded again.
    await expect(frame.locator('html'), `the FAQ on layout ${layout}`).toHaveAttribute('data-preview', 'first');
  }
});

// What this test holds, and why. A change made in place draws again only some of what the frame shows, so what is drawn
// again must lose nothing a whole draw has. A footer drawn again keeps its four legal links, which `renderBody` appends
// to its wording before it draws it. The bar for phones shows the main button and the phone number, so it follows a
// change of the hero's wording and of the site's. The title of the frame is the name of the business, so it follows a
// change of the site's wording. And through all of it the document of the frame stays.
test('a change made in place keeps the legal links of the footer, the bar for phones and the title', async ({ page }) => {
  await openBuilder(page);
  const frame = page.frameLocator('iframe[name="preview"]');
  await frame.locator('html').evaluate((html) => { html.dataset.preview = 'first'; });
  /** The words of every link of the bar for phones, and the address of every link of the footer. */
  const bar = (): Promise<string[]> => frame.locator('[data-action-bar] a').evaluateAll((links) => links.map((link) => link.textContent?.trim() ?? ''));
  const footerLinks = (): Promise<(string | null)[]> => frame.locator('footer a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  const title = (): Promise<string> => frame.locator('html').evaluate((html) => html.ownerDocument.title);
  const stays = async (what: string): Promise<void> => {
    await expect(frame.locator('html'), what).toHaveAttribute('data-preview', 'first');
    expect(await frame.locator('html').evaluate((html) => html.ownerDocument.location.href), what).toMatch(/^about:srcdoc/);
  };
  const legal = ['/privacy/', '/terms/', '/cookies/', '/accessibility/'];
  expect(await footerLinks()).toEqual(expect.arrayContaining(legal));
  expect(await title()).toBe('Your website');
  // The footer is drawn again for a change of its own layout, on the design step.
  await bringSection(page, 'footer');
  await page.getByRole('group', { name: 'Footer section' }).getByRole('button', { name: 'Next layout' }).click();
  await expect(frame.locator('footer')).toHaveClass(/s-footer-2 /);
  expect(await footerLinks(), 'after the footer was drawn again').toEqual(expect.arrayContaining(legal));
  await stays('after the footer was drawn again');
  // The main button of the hero, typed as the wording step types it: the bar for phones shows it.
  await page.evaluate(async () => {
    const path = '/src/builder/state/index.ts';
    const { content } = (await import(path)) as typeof import('../../src/builder/state/index');
    const hero = { ...content.value.sections.hero, primaryButton: { label: 'See the menu', target: '#contact' } };
    content.value = { ...content.value, sections: { ...content.value.sections, hero: hero as typeof content.value.sections[string] } };
  });
  await expect.poll(bar, 'after the wording of the hero changed').toContain('See the menu');
  await stays('after the wording of the hero changed');
  // The name of the business and the phone number, typed as the wording step types them: the title and the bar follow.
  await page.evaluate(async () => {
    const path = '/src/builder/state/index.ts';
    const { content } = (await import(path)) as typeof import('../../src/builder/state/index');
    content.value = { ...content.value, site: { ...content.value.site, businessName: 'Northside Café', phone: '+1 555 0100' } };
  });
  await expect.poll(title, 'after the wording of the site changed').toBe('Northside Café');
  await expect.poll(bar, 'after the wording of the site changed').toContain('+1 555 0100');
  await expect.poll(bar, 'the main button after the wording of the site changed').toContain('See the menu');
  await stays('after the wording of the site changed');
});
