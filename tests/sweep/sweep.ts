import { iconSymbols } from '../../src/site/icons';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { buildPreviewStyles, rolesAsStyle } from '../../src/site/generator/styles';
import { renderBody } from '../../src/site/generator/render';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { SECTION_NAMES } from '../../src/site/contract/section';
import { getTheme, THEMES } from '../../src/site/themes';

export { type ProjectFile } from '../../src/site/generator/project';

export const WIDTHS = [320, 340, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
export { LAYOUTS, THEMES, SECTION_NAMES, type FixtureSize };

/** A stand-in photo the browser can draw, so a sweep needs no photo file. */
const STAND_IN = (width: number): string =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

export function layoutDocument(layout: string, themeId: string, size: FixtureSize): string {
  const mod = LAYOUTS.get(layout)!;
  const theme = getTheme(themeId)!;
  const design = {
    v: 1 as const,
    theme: themeId,
    colours: { preset: theme.colours.preset } as const,
    sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }],
  };
  const body = renderBody({
    design,
    content: buildFixtureContent(design, size),
    mode: 'preview',
    ctx: { mode: 'preview', href: (target: string) => target, photoSrc: (_id, shape, width) => STAND_IN(width), placeholderSrc: (shape, width) => STAND_IN(width) },
  });
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  const roles = rolesAsStyle(resolveColourSet(design.colours, theme.base).roles);
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId}" style="${roles}">`,
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${layout} on ${themeId}</title><style>${buildPreviewStyles().join('\n')}</style></head>`,
    `<body class="js"><svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${iconSymbols(icons)}</svg>`,
    body,
    '</body></html>',
  ].join('\n');
}

/** One page that stacks every layout of a section type, with its name above it. */
export function sheetDocument(themeId: string, type: string): string {
  const layouts = [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`));
  const blocks = layouts.map((key) => {
    const page = layoutDocument(key, themeId, 'default').replace(/"/g, '&quot;');
    return `<section style="padding:24px 0"><h2 style="font:600 18px system-ui;padding:0 16px 8px">${key}: ${LAYOUTS.get(key)!.meta.name}</h2><iframe title="${key}" srcdoc="${page}" style="width:100%;height:1400px;border:1px solid #ccc"></iframe></section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${themeId} ${type}</title></head><body style="margin:0;background:#fff">${blocks.join('\n')}</body></html>`;
}

/** How far the page scrolls sideways, and what sticks out. Runs in the page. */
export function measure(): { overflow: number; offenders: string[] } {
  const width = document.documentElement.clientWidth;
  const clipped = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };
  const offenders: string[] = [];
  for (const el of document.querySelectorAll('body *')) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.right > width + 0.5 && !clipped(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
  }
  return { overflow: document.documentElement.scrollWidth - width, offenders: [...new Set(offenders)].slice(0, 5) };
}
