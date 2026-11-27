import base from '../themes/styles/base.css?raw';
import partsCss from '../parts/parts.css?raw';
import { ALL_LAYOUT_CSS, LAYOUTS, layoutCss } from '../contract/catalog';
import { alphaSteps } from '../tokens/roles';
import { THEMES, fontFaces } from '../themes';
import type { Design, SectionType } from '../spec/design';

/** The see-through steps. They name the roles, so they are the same for every colour set. */
const ALPHA_CSS = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;

/** Everything the builder's preview may need: every theme, every layout. Written once, never rewritten. */
export function buildPreviewStyles(): string[] {
  return [
    THEMES.map((theme) => fontFaces(theme, '/fonts')).join('\n'),
    ...THEMES.map((theme) => theme.css),
    ALPHA_CSS,
    base,
    partsCss,
    ...ALL_LAYOUT_CSS,
  ];
}

/** The styles of a downloaded site: its theme, and only the layouts it uses. */
export function buildExportStyles(design: Design, themeId: string): string[] {
  const theme = THEMES.find((t) => t.id === themeId)!;
  const used = [...new Set(design.sections.map((s) => `${s.type}-${s.layout}`))].filter((key) => LAYOUTS.has(key));
  const layouts = used.map((key) => {
    const cut = key.lastIndexOf('-');
    return layoutCss(key.slice(0, cut) as SectionType, Number(key.slice(cut + 1)));
  });
  return [fontFaces(theme, 'fonts'), theme.css, ALPHA_CSS, base, partsCss, ...layouts];
}

/** The colour roles as inline custom properties, for the <html> element. */
export const rolesAsStyle = (roles: Record<string, string>): string =>
  Object.entries(roles).map(([role, hex]) => `--${role}:${hex}`).join(';');
