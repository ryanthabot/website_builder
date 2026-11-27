import { expect, test } from '@playwright/test';
import { renderBody } from '../../src/site/generator/render';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { openBuilder, previewHtml } from '../helpers/builder';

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
