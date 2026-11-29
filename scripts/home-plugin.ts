import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * The one line of script the home page and the shell run before anything is drawn. It says which page this is, so the
 * stylesheet and the designer can tell the home page from a private link or an admin page. `src/pages/build.ts` hashes
 * this very text for the Content-Security-Policy of `public/_headers`, which lets this line run and no other.
 */
export const ROUTE_SCRIPT = "document.documentElement.dataset.route=location.pathname==='/'?'home':'app'";

/** The designer's code, as a module: Vite bundles it, on the home page and on the shell alike. */
export const DESIGNER_SCRIPT = '<script type="module" src="/src/builder/boot.tsx"></script>';

/**
 * Each HTML entry of Vite stands for a page `npm run pages` wrote (issue #298): `index.html` for the home page, a page
 * `renderPage` writes with the banner and the consent behaviour when a tool is on (`homePage`, src/pages/home.ts), and
 * `app.html` for the shell of the private links and of the admin pages, which carries no tool and no banner ever
 * (`appShell`, src/pages/shell.ts). The Worker answers /d/* and /admin/* with that shell (`appPage`).
 */
const PAGES = { 'index.html': 'dist-pages/home.html', 'app.html': 'dist-pages/app.html' } as const;

/** `html` with `from` changed to `to`. It stops when `from` is not there once, so a page is never served half-made. */
function swap(html: string, from: string, to: string, what: string): string {
  if (html.split(from).length !== 2) throw new Error(`The page holds ${from} ${html.split(from).length - 1} times, not once, so ${what} cannot be put on it.`);
  // A replacement is passed as a function, so that nothing in the home page's own text is read as a special pattern.
  return html.replace(from, () => to);
}

/**
 * A page as Vite serves it: the page `npm run pages` wrote, with the line that says which page this is right after the
 * title (before the stylesheet, so before anything is drawn), and the designer's code at the end of the body.
 */
export function served(page: string): string {
  return swap(
    swap(page, '</title>', `</title>\n<script>${ROUTE_SCRIPT}</script>`, 'the line that says which page this is'),
    '</body>',
    `${DESIGNER_SCRIPT}\n</body>`,
    "the designer's code",
  );
}

/**
 * Puts each page where Vite looks for it. The home page around the designer, and the shell of the app's own pages,
 * come from `npm run pages`.
 */
export function homePlugin(): Plugin {
  return {
    name: 'website-creator:home',
    transformIndexHtml: {
      order: 'pre',
      handler(_html, ctx) {
        // The entry is known by its name on disk, and the path separators of neither Windows nor POSIX are assumed.
        const entry = Object.keys(PAGES).find((name) => ctx.filename.replaceAll('\\', '/').endsWith(`/${name}`));
        const path = entry ? PAGES[entry as keyof typeof PAGES] : PAGES['index.html'];
        const what = entry === 'app.html' ? 'The shell of the app pages' : 'The home page';
        try {
          return served(readFileSync(path, 'utf8'));
        } catch {
          throw new Error(`${what} is missing. Run \`npm run pages\` first.`);
        }
      },
    },
  };
}
