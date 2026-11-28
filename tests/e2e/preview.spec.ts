import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';

// The library and the helpers that need it come through Vite, because Playwright cannot import them (K.3). The types
// are named with `typeof import(...)`, which TypeScript erases.
const { renderBody } = await library<typeof import('../../src/site/generator/render')>('/src/site/generator/render.tsx');
const { blankDesign, ruleExamples } = await library<typeof import('../../src/builder/blank')>('/src/builder/blank.ts');
const { openBuilder, previewHtml } = await library<typeof import('../helpers/builder')>('/tests/helpers/builder.ts');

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
  const inside = exported.slice(exported.indexOf(open) + open.length, exported.lastIndexOf('</main>'));
  expect(normalise(await previewHtml(page))).toBe(normalise(inside));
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
