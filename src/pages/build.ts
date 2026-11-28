import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE, type Site } from '../../content/site';
import { ROUTE_SCRIPT } from '../../scripts/home-plugin';
import type { ActiveTool } from '../site/consent/banner';
import { CONSENT_TOOLS } from '../site/consent/tools';
import { buildClientScript } from '../site/generator/scripts';
import { alphaSteps } from '../site/tokens/roles';
import { fontFaces } from '../site/themes';
import base from '../site/themes/styles/base.css?raw';
import partsCss from '../site/parts/parts.css?raw';
import { homePage, themeOf, type Faq } from './home';
import { need, readFolder, readMarkdownFile, type MarkdownFile, type NavLink } from './read';
import { esc, prose, renderPage } from './render';
import headersTemplate from './templates/_headers?raw';
import ownStyles from './styles.css?raw';

/**
 * The entry of `npm run pages` (O.4). It reads content/ and SITE, and writes the owner's pages: every page of
 * content/pages/ and content/legal/, the home page around the designer, the not-found page, the files for search
 * engines, the stylesheet and the security policy. Two of them are tracked and written here all the same, public/404.html
 * and public/_headers, so that a fresh checkout holds them: tests/pages/written.test.ts holds them equal to these
 * functions.
 *
 * Every text is made by a function of what it was given, and the writing is done at the end, so a test can read what
 * the build would write without writing anything.
 */

/** The day of the build, for a page that has no `updated` of its own. */
const today = (): string => new Date().toISOString().slice(0, 10);

/** The builder's address as SITE gives it. It stops the build when it is not a well-formed address that starts with https://. */
export function checkedUrl(site: Site): string {
  let url: URL;
  try {
    url = new URL(site.url);
  } catch {
    throw new Error(`content/site.ts: "url" is "${site.url}", which is not a well-formed address.`);
  }
  if (url.protocol !== 'https:') throw new Error(`content/site.ts: "url" must start with https://. It is "${site.url}".`);
  if (site.url.endsWith('/')) throw new Error(`content/site.ts: "url" has a trailing slash. It is "${site.url}".`);
  return site.url;
}

/** The tools that are switched on for the builder, each one this site knows. A tool that is not on CONSENT_TOOLS stops the build. */
export function activeTools(site: Site): ActiveTool[] {
  return site.tools.map((tool) => {
    const known = CONSENT_TOOLS[tool.id];
    if (!known) throw new Error(`content/site.ts: "${tool.id}" is not a tool this site can switch on. The tools are ${Object.keys(CONSENT_TOOLS).join(' and ')}.`);
    if (!tool.account.trim()) throw new Error(`content/site.ts: the tool "${tool.id}" has no account or site ID.`);
    return { ...known, account: tool.account.trim() };
  });
}

/** The servers the tools load from, or send to, as text for the security policy: " https://…" for each, or "". */
const origins = (tools: ActiveTool[], field: 'scriptOrigin' | 'connectOrigin'): string =>
  [...new Set(tools.map((tool) => tool[field]).filter(Boolean))].map((origin) => ` ${origin}`).join('');

/**
 * The hash of the one line of script the home page is allowed to run, as a Content-Security-Policy names it after its
 * "sha256-": the template writes that word in front of the blank. It is the hash of the very text
 * `scripts/home-plugin.ts` writes, so the policy and the page cannot disagree.
 */
export const inlineScriptHash = (): string => createHash('sha256').update(ROUTE_SCRIPT).digest('base64');

/** public/_headers: the builder's security policy, from the template with its blanks filled. `src/server/security.ts` carries the same policy. */
export function headersOf(site: Site): string {
  const tools = activeTools(site);
  return headersTemplate
    .replaceAll('{{inlineScriptHash}}', inlineScriptHash())
    .replaceAll('{{toolScriptOrigins}}', origins(tools, 'scriptOrigin'))
    .replaceAll('{{toolConnectOrigins}}', origins(tools, 'connectOrigin'));
}

/** What the build reads from content/. It stops when a page lacks something it needs. Paths are from the root of the project. */
export interface Content {
  pages: MarkdownFile[];
  legal: MarkdownFile[];
  home: MarkdownFile;
  faq: Faq[];
  /** The links of the header, and of the footer's "Site" list: every page that says `nav`, in the order of its folder. */
  nav: NavLink[];
  /** The links of the footer's "Legal" list. */
  legalLinks: NavLink[];
}

export function content(): Content {
  const pages = readFolder('content/pages');
  const legal = readFolder('content/legal');
  const home = readMarkdownFile('content/home.md');
  const faq = JSON.parse(readFileSync('content/faq.json', 'utf8')) as Faq[];
  for (const one of faq) {
    if (typeof one.question !== 'string' || typeof one.answer !== 'string' || !one.question.trim() || !one.answer.trim()) {
      throw new Error('content/faq.json: every question needs a question and an answer.');
    }
  }
  // A link is named as the page says in `nav`, and by its title when it says nothing there. `footer` says only where it goes.
  const link = (page: MarkdownFile): NavLink => ({ label: page.meta.nav ?? page.meta.title ?? page.name, target: `${page.name}/` });
  const named = (pages: MarkdownFile[], key: 'nav' | 'footer'): MarkdownFile[] => pages.filter((page) => page.meta[key]);
  return {
    pages,
    legal,
    home,
    faq,
    nav: named([...pages, ...legal], 'nav').map(link),
    legalLinks: legal.filter((page) => page.meta.footer === 'legal').map(link),
  };
}

/** public/pages.css: the library's own base with the owner's page styles on top. */
export function pagesCss(site: Site): string {
  const theme = themeOf(site);
  const alpha = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
  return [fontFaces(theme, 'fonts'), theme.css, alpha, base, partsCss, ownStyles].join('\n');
}

/** A page of content/pages/ or content/legal/: its title as the page's h1, then its Markdown. */
export function pageOf(site: Site, page: MarkdownFile, nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  const title = need(page, 'title');
  const body = [
    '  <section class="pg-opening pg-opening-page" aria-labelledby="pg-title">',
    '    <div class="ui-container">',
    '      <div class="pg-opening-inner">',
    `        ${page.meta.nav ? `<p class="ui-eyebrow">${esc(page.meta.nav)}</p>` : ''}`,
    `        <h1 id="pg-title">${esc(title)}</h1>`,
    '      </div>',
    '    </div>',
    '  </section>',
    `  <div class="ui-container pg-page pg-prose">${prose(page.body)}</div>`,
  ].join('\n');
  return renderPage({ site, path: `${page.name}/`, title, description: need(page, 'description'), body, nav, legal, tools });
}

/**
 * public/404.html, the "Page not found" page. The Worker answers it at any address, so its links and its files are
 * paths from the root and it has no canonical address. It always carries noindex, whatever `launchReady` says.
 */
export function notFoundPage(site: Site, nav: NavLink[], legal: NavLink[]): string {
  return renderPage({
    site: { ...site, launchReady: false },
    path: '404.html',
    address: 'absolute',
    title: 'Page not found',
    description: `That page is not on ${site.name}, or its link is no longer valid. Start again from the home page.`,
    body: [
      '  <section class="pg-opening pg-opening-page" aria-labelledby="pg-title">',
      '    <div class="ui-container">',
      '      <div class="pg-opening-inner">',
      '        <h1 id="pg-title">Page not found</h1>',
      '        <div class="pg-lede"><p>The page you asked for is not here, or its link is no longer valid.</p></div>',
      '        <div class="pg-opening-actions"><a class="ui-btn ui-btn-primary" href="/">Go to the home page</a></div>',
      '      </div>',
      '    </div>',
      '  </section>',
    ].join('\n'),
    nav,
    legal,
  });
}

/** robots.txt. While `launchReady` is false nothing is allowed; after it, only the private pages are kept out. */
export function robotsOf(site: Site): string {
  return ['User-agent: *', ...(site.launchReady ? ['Allow: /', 'Disallow: /d/', 'Disallow: /admin/'] : ['Disallow: /']), '', `Sitemap: ${site.url}/sitemap.xml`, ''].join('\n');
}

/** sitemap.xml: every public page and nothing else, each with the day it was last changed. */
export function sitemapOf(site: Site, entries: readonly (readonly [string, string])[]): string {
  const urls = entries.map(([path, lastmod]) => `  <url>\n    <loc>${site.url}/${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}

/** A file that is copied from content/ into public/, so the pages can name it. It stops the build when it is not there. */
function copy(from: string, to: string): void {
  try {
    copyFileSync(from, to);
  } catch {
    throw new Error(`${from} is not there. It is made once by scripts/make-pictures.mjs.`);
  }
}

const write = (path: string, text: string): string => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
  return path;
};

/** Runs the build from the root of the project. It gives back every path it wrote, in the order it wrote them. */
export function build(): string[] {
  // 1. SITE, and its address.
  const site = SITE;
  checkedUrl(site);
  // 2. The tools.
  const tools = activeTools(site);
  // 3. content/.
  const { pages, legal, home, faq, nav, legalLinks } = content();
  const everything = [...pages, ...legal];
  for (const page of everything) {
    need(page, 'title');
    need(page, 'description');
  }
  // 4. The links: read above, with the content.
  // 5. Everything is written.
  const written: string[] = [];
  const day = today();
  for (const page of everything) written.push(write(`public/${page.name}/index.html`, pageOf(site, page, nav, legalLinks, tools)));
  const home_ = homePage(site, home, faq, nav, legalLinks);
  written.push(write('dist-pages/home.json', `${JSON.stringify(home_)}\n`));
  written.push(write('dist-pages/site.json', `${JSON.stringify({ launchReady: site.launchReady })}\n`));
  written.push(write('public/404.html', notFoundPage(site, nav, legalLinks)));
  written.push(write('public/robots.txt', robotsOf(site)));
  // The home page and a page with no `updated` carry the day of the build.
  const entries: [string, string][] = [['', day], ...everything.map((page): [string, string] => [`${page.name}/`, page.meta.updated ?? day])];
  written.push(write('public/sitemap.xml', sitemapOf(site, entries)));
  written.push(write('public/pages.css', `${pagesCss(site)}\n`));
  written.push(write('public/_headers', headersOf(site)));
  copy('content/og.jpg', 'public/og.jpg');
  written.push('public/og.jpg');
  copy('content/designer.webp', 'public/designer.webp');
  written.push('public/designer.webp');
  // Only when a tool is on: the consent script the banner waits for.
  if (tools.length) written.push(write('public/consent.js', buildClientScript(['consent'])));
  return written;
}

// The build runs when Node runs this file, and not when a test imports it.
const run = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
const here = import.meta.url;
if (run && (process.platform === 'win32' ? run.toLowerCase() === here.toLowerCase() : run === here)) {
  for (const path of build()) console.log(`wrote ${path}`);
}
