import notice from '../../site/icons/LICENSE?raw';
import type { Marks, RenderContext } from '../../site/contract/section';
import { renderBody, renderDocument, type PageSpec } from '../../site/generator/render';
import { buildPreviewStyles } from '../../site/generator/styles';
import { MARKS_CSS } from '../../site/spec/marks';
import type { Content } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import { resolveColourSet } from '../../site/tokens/presets';
import { getTheme } from '../../site/themes';

/** What the preview shows: the design, its wording, the examples it is marked against, the marks of what it leaves empty, and where a photo is read from. */
export interface PreviewInput {
  design: Design;
  content: Content;
  examples?: Content;
  /** The marks of what the design leaves empty (issue #235), which the builder's own steps give and a demo or a review does not. */
  marks?: Marks;
  /** What a section with no wording says, by its type (issue #328). A page that gives no marks gives it here, as the client's review page does: a draft may hold such a section. */
  empty?: Marks['empty'];
  photoUrl?(photoId: string): string;
}

/**
 * The context of a preview (E.1). A link is written with its target as it is, as in a download: the page stops it from
 * going anywhere (PreviewFrame), because there is nowhere to go. A photo is read from the builder, a placeholder from
 * its own folder of them.
 */
export function previewContext(input: PreviewInput): RenderContext {
  return {
    mode: 'preview',
    href: (target) => target,
    photoSrc: (photoId) => (input.photoUrl ? input.photoUrl(photoId) : `/api/photos/${photoId}/master`),
    placeholderSrc: (shapeId, width) => `/placeholders/placeholder-${shapeId}-${width}.webp`,
    marks: input.marks,
    empty: input.marks?.empty ?? input.empty,
  };
}

let styles: string | undefined;

/** The styles of the preview (F.5): every theme, every layout. Worked out once, never again. */
export function previewStyles(): string {
  return (styles ??= buildPreviewStyles().join('\n'));
}

/**
 * The first document of the frame: the page a download would write, by `renderDocument` in preview mode (F.4), with the
 * preview styles of F.5 in its head as one `<style>`. The frame's document inherits the builder's security policy, which
 * allows its own styles inline and no other source, so they are not a link to a file. No script is written: a preview has
 * no interactions to run, and what the client site's script does at its start is done by the page (`asWithScript`,
 * updates.ts). So the one script element the renderer writes, empty, is taken out, and nothing in the frame waits to
 * be revealed (Task 3.8).
 */
export function previewDocument(input: PreviewInput): string {
  const theme = getTheme(input.design.theme);
  if (!theme) throw new Error(`"${input.design.theme}" is not a theme.`);
  const { roles } = resolveColourSet(input.design.colours, theme.base);
  const render = { design: input.design, content: input.content, examples: input.examples, mode: 'preview' as const, ctx: previewContext(input) };
  const body = renderBody(render);
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((match) => match[1]!))];
  const page: PageSpec = {
    title: input.content.site.businessName.trim() || 'Your website',
    description: '',
    url: 'about:srcdoc',
    themeColor: roles.bg ?? '',
    styles: [],
    fonts: '/fonts/',
    iconNotice: notice,
    icons,
    inlineScript: '',
    body,
  };
  const at = renderDocument(render, page).indexOf('</head>');
  const document = renderDocument(render, page);
  const head = document.slice(0, at) + `<style>${previewStyles()}\n${input.marks ? MARKS_CSS : ''}.js [data-reveal]{opacity:1;translate:none}</style>`;
  return (head + document.slice(at)).replace(/\n {2}<script><\/script>/, '');
}
