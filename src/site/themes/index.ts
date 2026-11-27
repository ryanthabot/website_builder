import { FONTS } from '../fonts';
import { getPreset } from '../tokens/presets';
import { COLOUR_ROLES } from '../tokens/roles';
import { STYLE_TOKENS } from './tokens';
import type { Theme } from './types';

const ORDER = ['sunlit', 'warm', 'clean-modern', 'luxury', 'bold', 'playful', 'nature', 'retro', 'corporate', 'creative'];

const files = import.meta.glob(['./*.ts', '!./index.ts', '!./types.ts', '!./tokens.ts'], { eager: true }) as Record<
  string,
  { default: Theme }
>;

export const THEMES: Theme[] = Object.values(files)
  .map((mod) => mod.default)
  .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id) || a.id.localeCompare(b.id));

export const getTheme = (id: string): Theme | undefined => THEMES.find((t) => t.id === id);

/** What is wrong with a theme, as sentences. Empty when it is fine. */
export function validateTheme(theme: Theme): string[] {
  const problems: string[] = [];
  if (!/^[a-z]+(-[a-z0-9]+)*$/.test(theme.id)) problems.push(`The id "${theme.id}" is not kebab-case.`);
  if (!theme.name.trim()) problems.push('The theme has no name.');
  if (!['light', 'dark'].includes(theme.base)) problems.push(`"${theme.base}" is not a base.`);
  for (const id of [theme.fonts.display, theme.fonts.body]) {
    if (!FONTS[id]) problems.push(`The font "${id}" is not registered.`);
  }
  if (!getPreset(theme.colours.preset)) problems.push(`"${theme.colours.preset}" is not a colour set.`);
  if (!theme.css.includes(`[data-theme="${theme.id}"]`)) problems.push('The stylesheet has no block for the theme.');
  const declared = new Set([...theme.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
  for (const token of STYLE_TOKENS) {
    if (!declared.has(`--${token}`)) problems.push(`The stylesheet does not set --${token}.`);
  }
  for (const role of COLOUR_ROLES) {
    if (new RegExp(`--${role}\\s*:`).test(theme.css)) problems.push(`The stylesheet sets --${role}. Colours come from the colour set.`);
  }
  return problems;
}

/** The @font-face rules for a theme's two fonts, pointing into the given folder. */
export function fontFaces(theme: Theme, folder: string): string {
  const at = folder.replace(/\/$/, '');
  return [...new Set([theme.fonts.display, theme.fonts.body])]
    .map((id) => {
      const font = FONTS[id]!;
      return [
        '@font-face {',
        `  font-family: "${font.family}";`,
        '  font-style: normal;',
        `  font-weight: ${font.weight};`,
        '  font-display: swap;',
        `  src: url("${at}/${id}/${font.file}") format("woff2");`,
        '}',
      ].join('\n');
    })
    .join('\n');
}
