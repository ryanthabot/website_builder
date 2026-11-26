/**
 * `renderDocument`, written by hand from the skeleton of Appendix F.4 of plan.md, the way F.4 tells a builder to
 * write it, for typed-text-in-the-head.test.ts to run.
 *
 * F.1 gives the code of `renderSection` and `renderBody`, and F.4 gives the shape of a page. For `renderDocument` it
 * gives nothing more, so a builder writes it from the skeleton. This is that file as F.4 says to finish it: the code
 * of F.1 and the `PageSpec` of F.4, which the test reads from the plan, and then the function below. A builder
 * writes the real one into the file Task 1.8 makes. This one exists so that the rule of F.4 for typed text is run
 * before that, and so that the reading of a page is shown to fail on the head of issue #94.
 *
 * What a visitor typed reaches the head in the six places of F.4's note, and nowhere else: each is written through
 * `written`. The fonts, the icons and the notice of the licence are left out, because no value a visitor typed
 * reaches them.
 *
 * It is kept as text and not as a file, because the file it stands for is one that Task 1.8 makes. No template
 * literal is written inside it, so nothing here needs an escape.
 */

export const RENDER_DOCUMENT = String.raw`
/**
 * The one escape of Appendix F.4, for a value a visitor typed in the head: in <title> and in the content of an
 * attribute, "&", "<", ">" and a double quote are written as entities. The same four the builder's own pages escape.
 */
const written = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** One tag of the head, as F.4 writes them: "<meta name=… content=… />". */
const tag = (attribute: string, value: string): string => '  <meta ' + attribute + ' content="' + value + '" />';

/** A complete page, as Appendix F.4 gives its shape. */
export function renderDocument(input: RenderInput, page: PageSpec): string {
  // The name of the site is in the head of every page (F.4), and PageSpec has no field for it.
  const name = input.content.site.businessName;
  // The block of JSON is written only when there is one. What a visitor typed in it is escaped, so that "</script>"
  // cannot end it (F.4).
  const json = page.structuredData
    ? '  <script type="application/ld+json">' + JSON.stringify(page.structuredData).replace(/</g, '\\u003c') + '</script>'
    : '';
  return [
    '<!doctype html>',
    '<html lang="en" data-theme="' + input.design.theme + '">',
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1" />',
    '  <title>' + written(page.title) + '</title>',
    page.description ? tag('name="description"', written(page.description)) : '',
    '  <meta name="theme-color" content="' + page.themeColor + '" />',
    page.icon ? '  <link rel="icon" href="' + page.icon + '" type="image/svg+xml" />' : '',
    '  <link rel="canonical" href="' + page.url + '" />',
    tag('property="og:type"', 'website'),
    tag('property="og:site_name"', written(name)),
    tag('property="og:title"', written(page.title)),
    page.description ? tag('property="og:description"', written(page.description)) : '',
    tag('property="og:url"', page.url),
    page.og ? tag('property="og:image"', page.og.url) : '',
    page.og ? tag('property="og:image:width"', String(page.og.width)) : '',
    page.og ? tag('property="og:image:height"', String(page.og.height)) : '',
    page.og ? tag('property="og:image:alt"', written(page.og.alt)) : '',
    page.og ? '  <meta name="twitter:card" content="summary_large_image" />' : '',
    ...page.styles.map((href) => '  <link rel="stylesheet" href="' + href + '" />'),
    '  <script>' + page.inlineScript + '</script>',
    json,
    '</head>',
    '<body>',
    renderBody(input),
    page.script ? '  <script type="module" src="' + page.script + '"></script>' : '',
    page.heldScripts ?? '',
    '</body>',
    '</html>',
  ].filter(Boolean).join('\n');
}
`;
