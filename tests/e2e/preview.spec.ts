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
// - Since issue #235 the blank design's FAQ shows the marks of its empty list, and the two layouts are no longer as tall
//   on a desk: the single column stacks the heading over the list, and the two columns stand the heading beside it. So
//   the section under the FAQ stands higher by exactly what the FAQ lost, by the height the new layout took away and by
//   nothing else: the scroll is where it was.
test('a layout change replaces that section and keeps the scroll position', async ({ page }) => {
  await openBuilder(page);
  const body = page.frameLocator('iframe[name="preview"]').locator('body');
  await body.evaluate((el) => { el.style.minHeight = '6000px'; });
  await body.evaluate(() => window.scrollTo(0, 1500));
  // On a phone one bar stands, for the section nearest the top of the frame (issue #234): the preview is brought to the FAQ first, as a visitor scrolls it there.
  await bringSection(page, 'faq');
  // Where the next section stands in the frame's viewport: what a visitor sees kept in place; and how tall the FAQ is.
  const view = () => body.evaluate(() => document.getElementById('contact')!.getBoundingClientRect().top);
  const tall = () => body.evaluate(() => document.getElementById('faq')!.getBoundingClientRect().height);
  expect(await body.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const before = await view();
  const beforeTall = await tall();
  await page.getByRole('group', { name: 'FAQ section' }).getByRole('button', { name: 'Next layout' }).click();
  await expect.poll(() => previewHtml(page)).toContain('class="s-faq-2 ');
  // To a pixel: each layout rounds its own heights.
  expect(Math.abs((await view()) - (before - (beforeTall - (await tall()))))).toBeLessThanOrEqual(1);
  expect(await previewHtml(page)).toContain('class="s-hero-1 ');
});
