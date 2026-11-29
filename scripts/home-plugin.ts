import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * The one line of script the home page runs before anything is drawn. It says which page this is, so the stylesheet
 * can hide the home page's content on a private link or an admin page. `src/pages/build.ts` hashes this very text for
 * the Content-Security-Policy of `public/_headers`, which lets this line run and no other.
 */
export const ROUTE_SCRIPT = "document.documentElement.dataset.route=location.pathname==='/'?'home':'app'";

interface Home {
  title: string;
  noindex: boolean;
  theme: string;
  roles: string;
  head: string;
  before: string;
  after: string;
}

/** `html` with `from` changed to `to`. It stops when `from` is not there once, so a page is never served half-made. */
function swap(html: string, from: string, to: string, what: string): string {
  if (html.split(from).length !== 2) throw new Error(`index.html no longer holds ${from} exactly once, so ${what} cannot be put on the home page.`);
  // A replacement is passed as a function, so that nothing in the home page's own text is read as a special pattern.
  return html.replace(from, () => to);
}

/** The home page's body: the page around the designer. Each half comes from `npm run pages`, and each is whole in itself. */
function bodyOf(home: Home): string {
  return [
    // One wrapper, opened in the first half and closed in the second, with the designer's balanced section in between:
    // so the page's <main>, opened in the first half, holds the opening, the designer's place and the rest of the page.
    home.before,
    // The designer's place. Until its code arrives, the visitor sees a picture of it: one for a desk, and on a phone its own,
    // the designer at the width of a phone, whose writing can be read there.
    '<section class="pg-designer" id="designer" aria-label="The designer">',
    '  <div class="pg-designer-fallback" id="designer-fallback" data-route="home">',
    '    <picture>',
    // The pictures are asked for from the root: this page is also the page of every private link.
    '      <source media="(max-width: 48rem)" srcset="/designer-phone.webp" width="780" height="1040" />',
    '      <img src="/designer.webp" alt="A website being designed: a page with arrows beside each section to change its look" width="1280" height="800" decoding="async" />',
    '    </picture>',
    '    <noscript><p class="pg-noscript">The designer needs JavaScript. Everything else on this page can be read without it.</p></noscript>',
    '  </div>',
    '  <div id="app"></div>',
    '</section>',
    home.after,
  ].join('\n');
}

/** Puts the owner's home page around the designer. Its content comes from `npm run pages`. */
export function homePlugin(): Plugin {
  return {
    name: 'website-creator:home',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        let home: Home;
        try {
          home = JSON.parse(readFileSync('dist-pages/home.json', 'utf8')) as Home;
        } catch {
          throw new Error('The home page content is missing. Run `npm run pages` first.');
        }
        return swap(
          swap(
            swap(
              swap(
                html,
                '<title>Website Creator</title>',
                `<title>${home.title}</title>\n${home.noindex ? '<meta name="robots" content="noindex" />\n' : ''}<script>${ROUTE_SCRIPT}</script>\n${home.head}`,
                'the title, the head and the line that says which page this is',
              ),
              '<html lang="en">',
              // The theme's tokens are declared under its [data-theme], and the home page has no head of the library's own.
              `<html lang="en" data-theme="${home.theme}" style="${home.roles}">`,
              'the theme and the colours',
            ),
            '<body>',
            '<body class="pg">',
            'the class of a public page',
          ),
          '<div id="app"></div>',
          bodyOf(home),
          'the home page around the designer',
        );
      },
    },
  };
}
