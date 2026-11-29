import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SITE } from '../../content/site';
import { DESIGNER_SCRIPT, ROUTE_SCRIPT, homePlugin, served } from '../../scripts/home-plugin';
import { activeTools } from '../../src/pages/build';
import { homePage } from '../../src/pages/home';
import { need, readMarkdownFile } from '../../src/pages/read';
import { appShell } from '../../src/pages/shell';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';

/**
 * Issue #298. The home page is a page `renderPage` writes, like every public page since PR #270: a statistics tool
 * switched on in content/site.ts puts the banner on it, and nothing of the tool loads before a choice. And the shell
 * of the private links and of the admin pages is a file of its own, which carries no tool and no banner ever.
 *
 * No tool is on in content/site.ts. One is switched on here on a copy of SITE, as `npm run pages` would read it.
 */

const NAV = [{ label: 'Prices', target: 'prices/' }];
const LEGAL = [{ label: 'Privacy policy', target: 'privacy/' }];
const HOME = readMarkdownFile('content/home.md');
/** A statistics tool that is switched on. */
const TOOL = { id: 'plausible', account: 'example.com' };
const WITH_TOOL = { ...SITE, tools: [TOOL] };

const home = (site = SITE): string => homePage(site, HOME, [], [], NAV, LEGAL, activeTools(site));
const count = (text: string, part: string): number => text.split(part).length - 1;
const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('the home page, with a statistics tool switched on', () => {
  const page = home(WITH_TOOL);
  const src = CONSENT_TOOLS.plausible!.script.src;

  it('carries the banner first in its body, before anything of the page is loaded', () => {
    // The banner is the first thing in the body, as on every page `renderPage` writes: before the skip link, the header
    // and the main text, and before any script.
    expect(page).toContain('<body class="pg"><div class="ui-consent" data-consent role="region" aria-label="Cookies on this website"');
    const order = ['<div class="ui-consent"', 'class="ui-skip-link"', 'class="pg-header"', '<main id="main">', '<footer class="pg-footer">'].map((mark) => page.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Its link to the policy is written from the root, as every link of this page is.
    expect(page).toContain('<a href="/cookies/">Cookie policy</a>');
  });

  it('holds the tool, and loads nothing of it: the script is text until "Accept", and the consent script is the only one deferred', () => {
    expect(page).toContain(`<script type="text/plain" data-consent-tool="plausible" src="${src}"`);
    // The tool's address is named once, in the held script: there is no real script of the tool on the page.
    expect(count(page, src)).toBe(1);
    expect(page).not.toMatch(new RegExp(`<script (?:defer )?src="${src.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"`));
    expect(page).toContain('<script defer src="/consent.js"></script>');
    // At the end of the body, after the footer: the tool held, then the consent script, and nothing else.
    expect(page).toMatch(/<script type="text\/plain" data-consent-tool="plausible"[^\n]*<\/script><script defer src="\/consent\.js"><\/script><\/body>\n<\/html>$/);
  });

  it('would be red: the same page with no tool switched on carries no banner, no held script and no consent script', () => {
    const bare = home();
    for (const mark of ['ui-consent', 'data-consent', 'consent.js', 'type="text/plain"']) {
      expect(bare, mark).not.toContain(mark);
      expect(page, mark).toContain(mark);
    }
  });
});

describe('the shell of the private links and of the admin pages', () => {
  const shell = appShell(SITE);

  it('is the same page whatever is switched on, and carries no tool and no banner', () => {
    expect(appShell(WITH_TOOL)).toBe(shell);
    for (const mark of ['ui-consent', 'data-consent', 'consent.js', 'type="text/plain"', '<script']) {
      expect(shell, mark).not.toContain(mark);
    }
  });

  it('holds none of the home page: no header, no footer, no designer’s place, and nothing marked as the home page’s content', () => {
    for (const mark of ['pg-header', 'pg-footer', 'pg-designer', 'designer-fallback', 'data-route="home"', '<main', 'pg-opening']) {
      expect(shell, mark).not.toContain(mark);
    }
    expect(shell).toContain('<body class="pg">\n<div id="app"></div>\n</body>');
  });

  it('is a page of the builder in the theme and the colours of content/site.ts, and asks not to be listed', () => {
    expect(shell).toContain('<html lang="en" data-theme="sunlit" style="--bg:#fbfaf7;');
    expect(shell).toContain('<meta name="robots" content="noindex" />');
    expect(shell).toContain(`<title>${SITE.name}</title>`);
  });
});

describe('what Vite serves', () => {
  it('has the line that says which page this is right after the title, and the designer’s code at the end, once each, on the home page and on the shell', () => {
    for (const [name, page] of [
      ['the home page', served(home(WITH_TOOL))],
      ['the shell', served(appShell(SITE))],
    ] as const) {
      expect(count(page, `<script>${ROUTE_SCRIPT}</script>`), name).toBe(1);
      expect(count(page, DESIGNER_SCRIPT), name).toBe(1);
      expect(page, name).toMatch(/<\/title>\n<script>document\.documentElement\.dataset\.route=[^\n]*<\/script>\n/);
      expect(page, name).toMatch(/<script type="module" src="\/src\/builder\/boot\.tsx"><\/script>\n<\/body>\n<\/html>$/);
    }
    // On the home page the banner still comes first: the line is in the head, and the code is a module, which runs after the page is parsed.
    expect(served(home(WITH_TOOL))).toContain('<body class="pg"><div class="ui-consent"');
    // The shell served is still the shell: no tool, no banner.
    expect(served(appShell(WITH_TOOL))).not.toContain('data-consent');
  });

  it('keeps the line as the security policy knows it: its hash is the one public/_headers allows', () => {
    // src/pages/build.ts hashes this very text for the policy, and tests/pages/written.test.ts holds the tracked file to it.
    expect(`'sha256-${createHash('sha256').update(ROUTE_SCRIPT).digest('base64')}'`).toBe("'sha256-HKmiFGGnRqNicei73NwoOrmUzigf6zGmbJzE02X+zqE='");
  });

  it("stops, and says to run `npm run pages`, when the page it stands for was not written", () => {
    // The plugin reads the file from the folder it runs in: an empty one stands for a checkout with no build.
    const dir = mkdtempSync(join(tmpdir(), 'wc-home-plugin-'));
    made.push(dir);
    const before = process.cwd();
    process.chdir(dir);
    try {
      const hook = homePlugin().transformIndexHtml as { handler: (html: string, ctx: { filename: string; path: string }) => string };
      const entry = (name: 'index.html' | 'app.html'): string => hook.handler('<!doctype html>', { filename: join(dir, name), path: name === 'index.html' ? '/' : '/app.html' });
      for (const name of ['index.html', 'app.html'] as const) expect(() => entry(name), name).toThrow('Run `npm run pages` first.');
      // Once the build has written them, each entry is the file it stands for, with the line and the code.
      mkdirSync(join(dir, 'dist-pages'));
      const written = (name: string): string => `<!doctype html>\n<html lang="en">\n  <head>\n    <title>${name}</title>\n  </head>\n  <body>\n  </body>\n</html>\n`;
      writeFileSync(join(dir, 'dist-pages', 'home.html'), written('Home'));
      writeFileSync(join(dir, 'dist-pages', 'app.html'), written('App'));
      expect(entry('index.html')).toContain('<title>Home</title>');
      expect(entry('app.html')).toContain('<title>App</title>');
      expect(entry('app.html')).not.toContain('<title>Home</title>');
    } finally {
      process.chdir(before);
    }
  });
});

describe('the home page as a built page', () => {
  const page = home();

  it('is written from the root, as its designer’s code asks for its own files, and says where it lives', () => {
    expect(page).toContain('<link rel="stylesheet" href="/pages.css" />');
    expect(page).toContain('href="/fonts/fraunces/');
    expect(page).toContain(`<link rel="canonical" href="${SITE.url}/" />`);
    expect(page).toContain('<a class="pg-wordmark" href="/">Website Creator</a>');
    expect(page).toContain('<a href="/prices/">Prices</a>');
    expect(page).toContain('<a class="ui-btn ui-btn-primary" href="#designer">Start designing</a>');
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).toContain(`<title>${need(HOME, 'title')}</title>`);
  });

  it('has one main, which holds the opening, the designer’s place and the rest, and nothing marked as hidden on another page', () => {
    expect(count(page, '<main')).toBe(1);
    expect(page).toContain('<a class="ui-skip-link" href="#main">Skip to content</a>');
    const main = /<main id="main">([\s\S]*?)<\/main>/.exec(page)![1]!;
    for (const mark of ['<section class="pg-opening"', '<section class="pg-designer" id="designer"', 'id="designer-fallback"', '<div id="app"></div>', 'class="pg-after"']) expect(main, mark).toContain(mark);
    // The designer's pictures are asked for from the root, and the note for a browser with no script is there.
    expect(page).toContain('srcset="/designer-phone.webp"');
    expect(page).toContain('<img src="/designer.webp"');
    expect(page).toContain('<noscript><p class="pg-noscript">The designer needs JavaScript. Everything else on this page can be read without it.</p></noscript>');
    // The shell of the private links is a file of its own now: nothing on the home page is marked to be hidden elsewhere.
    expect(page).not.toContain('data-route="home"');
    expect(count(page, 'id="app"')).toBe(1);
  });

  it('opens and closes every element of the page inside it', () => {
    const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(page)![1]!;
    for (const tag of ['div', 'section', 'main', 'header', 'footer', 'picture', 'a', 'p', 'h1', 'ul', 'li', 'nav', 'button']) {
      const opens = (body.match(new RegExp(`<${tag}\\b`, 'g')) ?? []).length;
      expect(opens, `<${tag}`).toBe(count(body, `</${tag}>`));
    }
  });
});
