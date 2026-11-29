import type { Site } from '../../content/site';
import { rolesAsStyle } from '../site/generator/styles';
import { resolveColourSet } from '../site/tokens/presets';
import { themeOf } from './home';
import { esc } from './render';

/**
 * The shell of the app's own pages: a private link (`/d/<token>`) and every admin page (`/admin/*`). The Worker answers
 * those addresses with this file, never cached and never indexed (`appPage` in src/server/security.ts), and the designer
 * draws the rest. It asks not to be listed itself.
 *
 * It carries no tool and no banner, whatever is switched on in content/site.ts: it takes no tools, and nothing of the
 * owner's home page is in it (issue #298). The home page is a page of its own, `homePage` beside it.
 *
 * `scripts/home-plugin.ts` adds the line that says which page this is and the designer's code, as it does on the home page.
 */
export function appShell(site: Site): string {
  const theme = themeOf(site);
  return [
    '<!doctype html>',
    // The theme's tokens are declared under its [data-theme], and the colour roles on <html>, as on every page: before any script runs.
    `<html lang="en" data-theme="${theme.id}" style="${rolesAsStyle(resolveColourSet(site.colours, theme.base).roles)}">`,
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="robots" content="noindex" />',
    `<title>${esc(site.name)}</title>`,
    '</head>',
    '<body class="pg">',
    '<div id="app"></div>',
    '</body>',
    '</html>',
  ].join('\n');
}
