import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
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
import { dayWord as dayWordOfHome } from './home';
import { postUrl, readPosts, type Post } from './blog';
import { renderFeed } from './feed';
import { checkLegalPages, legalBody, legalInOrder } from './legal';
import { need, readFolder, readMarkdownFile, type MarkdownFile, type NavLink } from './read';
import { esc, prose, renderPage, shown } from './render';
import { appShell } from './shell';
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
  /** The links of the header, and of the footer's "Site" list: every page that says `nav`, in the order of its folder, then the blog when it has a post. */
  nav: NavLink[];
  /** The links of the footer's "Legal" list, in the order of `LEGAL_POINTS` (Task 3.11). */
  legalLinks: NavLink[];
  /** The posts of content/blog: every published one, and the drafts too when BLOG_DRAFTS is 1, as the tests set it. */
  posts: Post[];
}

/** The posts of content/blog. A draft is built only when BLOG_DRAFTS is 1: to publish is to change `draft` to false, in the owner's inbox. */
export const postsOf = (): Post[] => readPosts('content/blog', { drafts: process.env.BLOG_DRAFTS === '1' });

export function content(): Content {
  const pages = readFolder('content/pages');
  const legal = readFolder('content/legal');
  checkLegalPages(legal);
  const home = readMarkdownFile('content/home.md');
  const posts = postsOf();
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
    // The blog follows the pages that say `nav`, as O.4 says, whether or not a post is published yet: so no tracked file depends on which posts are built.
    nav: [...named([...pages, ...legal], 'nav').map(link), { label: 'Blog', target: 'blog/' }],
    legalLinks: legalInOrder(legal).filter((page) => page.meta.footer === 'legal').map(link),
    posts,
  };
}

/** public/pages.css: the library's own base with the owner's page styles on top. */
export function pagesCss(site: Site): string {
  const theme = themeOf(site);
  const alpha = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
  return [fontFaces(theme, 'fonts'), theme.css, alpha, base, partsCss, ownStyles].join('\n');
}

/** The title band of a page of words: the page's title as its h1. A legal page wears it too (Task 3.11): it is one of the owner's pages with longer text. */
function openingOf(page: MarkdownFile, title: string): string {
  return [
    '  <section class="pg-opening pg-opening-page" aria-labelledby="pg-title">',
    '    <div class="ui-container">',
    '      <div class="pg-opening-inner">',
    `        ${page.meta.nav ? `<p class="ui-eyebrow">${esc(page.meta.nav)}</p>` : ''}`,
    `        <h1 id="pg-title">${esc(title)}</h1>`,
    '      </div>',
    '    </div>',
    '  </section>',
  ].join('\n');
}

/** A page of content/pages/: its title as the page's h1, then its Markdown. */
export function pageOf(site: Site, page: MarkdownFile, nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  const title = need(page, 'title');
  const body = [openingOf(page, title), `  <div class="ui-container pg-page pg-prose">${prose(page.body)}</div>`].join('\n');
  return renderPage({ site, path: `${page.name}/`, title, description: need(page, 'description'), body, nav, legal, tools });
}

/**
 * A legal page of content/legal/: the same page, with its text made by `legalBody` (src/pages/legal.ts). A tool that is
 * on puts the banner on it, open on the Cookie policy page, as `renderPage` does for every page (O.5).
 */
export function legalPageOf(site: Site, page: MarkdownFile, nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  const title = need(page, 'title');
  const body = [openingOf(page, title), `  <div class="ui-container pg-page pg-prose">${legalBody(page, site, tools)}</div>`].join('\n');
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

/** A date as a person reads it, as the home page's list of posts reads it too. */
export const dayWord = dayWordOfHome;

/**
 * A picture of a post, as O.8 gives it: `![What it shows](images/name.webp)`, prepared once by `npm run blog:image`. The
 * page names its two widths in a srcset and holds its size, so the page never jumps. A picture without its small file
 * stops the build. `at` writes an address for the page the picture is on.
 */
export function pictureOf(alt: string, name: string, at: (target: string) => string, images = 'content/blog/images'): string {
  let size: { width: number; height: number };
  try {
    size = JSON.parse(readFileSync(join(images, `${name}.json`), 'utf8'));
  } catch {
    throw new Error(`A blog post shows "images/${name}.webp", and it was not prepared. Run: npm run blog:image -- <the picture>, and name it ${name}.`);
  }
  const narrow = at(`blog/images/${name}-800.webp`);
  return `<img src="${narrow}" srcset="${at(`blog/images/${name}-1600.webp`)} 1600w, ${narrow} 800w" sizes="(min-width: 48rem) 46rem, 100vw" width="${size.width}" height="${size.height}" alt="${esc(alt)}" loading="lazy" decoding="async" />`;
}

/** The Markdown of a post with each of its pictures as O.8 gives it. */
export const postText = (post: Post, at: (target: string) => string, images = 'content/blog/images'): string =>
  prose(post.body).replace(/<img src="images\/([a-z0-9-]+)\.webp" alt="([^"]*)"(?: title="[^"]*")? ?\/?>/g, (_found, name: string, alt: string) => pictureOf(alt, name, at, images));

/** The line under a post's title, or under a post in a list: who wrote it and when. */
function metaOf(post: Post, attributes = ''): string {
  // The author is the owner's, and is a blank until they fill it in: shown as a highlighted mark, as every blank is.
  const line = `By ${shown(post.author)}. Published <time datetime="${post.published}">${dayWord(post.published)}</time>. Updated <time datetime="${post.updated}">${dayWord(post.updated)}</time>.`;
  return attributes ? `<p class="pg-post-meta" data-author="${esc(post.author)}" data-published="${post.published}" data-updated="${post.updated}">${line}</p>` : `<p class="pg-post-meta">${line}</p>`;
}

/** The list of posts, /blog/: every published post, newest first, each as its title, its dates, its author and its description. `tools`: a tool that is on puts the banner on the page, as on every public page. */
export function blogListPage(site: Site, posts: Post[], nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  const entries = posts.map((post) =>
    ['      <li class="pg-post-item">', `        <h2 class="pg-post-title"><a href="${post.slug}/">${esc(post.title)}</a></h2>`, `        ${metaOf(post)}`, `        <p>${esc(post.description)}</p>`, '      </li>'].join('\n'),
  );
  const at = `${site.url}/blog/`;
  const body = [
    '  <section class="pg-opening pg-opening-page" aria-labelledby="pg-title">',
    '    <div class="ui-container">',
    '      <div class="pg-opening-inner">',
    '        <h1 id="pg-title">From the blog</h1>',
    '      </div>',
    '    </div>',
    '  </section>',
    posts.length ? `  <div class="ui-container pg-page"><ul class="pg-posts">\n${entries.join('\n')}\n  </ul></div>` : '  <div class="ui-container pg-page"><p class="pg-prose">No post has been published yet.</p></div>',
  ].join('\n');
  return renderPage({
    site,
    path: 'blog/',
    title: 'From the blog',
    description: 'Guides from Website Creator on what to have ready before someone builds your website, and how the process goes from a first look to a finished site.',
    body,
    structuredData: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'From the blog', url: at, hasPart: posts.map((post) => ({ '@id': `${site.url}/${postUrl(post)}` })) },
    nav,
    legal,
    tools,
  });
}

/**
 * A post's page: its title as the h1; one line with the author and the two dates, which also carries them as
 * `data-author`, `data-published` and `data-updated`; the cover, when there is one; the Markdown; the tags as plain words;
 * two other posts, and the button "Start designing". Its structured data repeats the author and the dates. `tools`: a tool that is on puts the banner on the page.
 */
export function postPage(site: Site, post: Post, allOthers: Post[], nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  // Two other posts, the newest first.
  const others = allOthers.slice(0, 2);
  const path = postUrl(post);
  const up = '../'.repeat(path.split('/').length - 1);
  const at = (target: string): string => `${up}${target.replace(/^\//, '')}`;
  const at_ = `${site.url}/${path}`;
  const cover = post.cover
    ? `        <div class="pg-post-cover">${pictureOf(post.coverAlt ?? post.title, post.cover, at)}</div>\n`
    : '';
  const body = [
    '  <article class="pg-post">',
    '    <section class="pg-opening pg-opening-page" aria-labelledby="pg-title">',
    '      <div class="ui-container">',
    '      <div class="pg-opening-inner">',
    `        <p class="ui-eyebrow"><a href="${at('blog/')}">From the blog</a></p>`,
    `        <h1 id="pg-title">${esc(post.title)}</h1>`,
    `        ${metaOf(post, 'shown')}\n${cover}      </div>`,
    '    </div>',
    '  </section>',
    `    <div class="ui-container pg-page pg-prose">${postText(post, at)}${post.tags.length ? `\n<p class="pg-post-tags">Tags: ${post.tags.map(esc).join(', ')}</p>` : ''}</div>`,
    others.length
      ? [
          `    <nav class="ui-container pg-post-more" aria-labelledby="pg-more-heading">`,
          '      <div class="pg-section-heading">',
          '        <h2 id="pg-more-heading" class="pg-post-more-heading">Read next</h2>',
          '      </div>',
          '      <ul class="pg-posts">',
          ...others.map((one) =>
            [`        <li class="pg-post-item">`, `          <h3 class="pg-post-title"><a href="../${one.slug}/">${esc(one.title)}</a></h3>`, `          <p class="pg-post-meta"><time datetime="${one.published}">${dayWord(one.published)}</time></p>`, `        </li>`].join('\n'),
          ),
          '      </ul>',
          `      <p class="pg-post-start"><a class="ui-btn ui-btn-primary" href="${up}#designer">Start designing</a></p>`,
          '    </nav>',
        ].join('\n')
      : `    <div class="ui-container pg-post-more"><p class="pg-post-start"><a class="ui-btn ui-btn-primary" href="${up}#designer">Start designing</a></p></div>`,
    '  </article>',
  ].join('\n');
  return renderPage({
    site,
    path,
    title: post.title,
    description: post.description,
    body,
    structuredData: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          '@id': `${at_}#article`,
          headline: post.title,
          description: post.description,
          datePublished: post.published,
          dateModified: post.updated,
          author: { '@type': 'Person', name: post.author },
          mainEntityOfPage: { '@id': at_ },
          ...(post.cover ? { image: `${site.url}/blog/images/${post.cover}-1600.webp` } : {}),
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${at_}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${site.url}/` },
            { '@type': 'ListItem', position: 2, name: 'From the blog', item: `${site.url}/blog/` },
            { '@type': 'ListItem', position: 3, name: post.title, item: at_ },
          ],
        },
      ],
    },
    ogImage: post.cover ? { path: `blog/images/${post.cover}-1600.webp`, alt: post.coverAlt ?? post.title } : undefined,
    nav,
    legal,
    tools,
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

/** Where the build remembers what it wrote: a cache folder nothing tracks, which a fresh checkout does not have. */
const REMEMBERED = join('node_modules', '.cache', 'website-creator-pages.json');
/** The two files the build writes that are tracked, and are never taken away. */
const TRACKED = ['public/_headers', 'public/404.html'];

function rememberedBefore(): string[] {
  try {
    const list = JSON.parse(readFileSync(REMEMBERED, 'utf8'));
    return Array.isArray(list) ? list.filter((path): path is string => typeof path === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Takes away what an earlier build wrote and this one does not: a page that is gone (a post made a draft again, or
 * deleted) must not stay in the tree to be served and listed. Only a file under public/ is touched, and never one of the two tracked files.
 */
export function forget(paths: string[]): void {
  for (const path of paths) {
    if (!path.startsWith('public/') || TRACKED.includes(path)) continue;
    rmSync(path, { force: true, recursive: true });
    // Its folder goes too when nothing else is in it: rmdirSync refuses one that is not empty, where other pages live.
    try {
      rmdirSync(join(path, '..'));
    } catch {
      // Not empty: a folder that holds other pages.
    }
  }
}

/** Runs the build from the root of the project. It gives back every path it wrote, in the order it wrote them. */
export function build(): string[] {
  // What an earlier build wrote, read before anything is written.
  const earlier = rememberedBefore();
  // 1. SITE, and its address.
  const site = SITE;
  checkedUrl(site);
  // 2. The tools.
  const tools = activeTools(site);
  // 3. content/.
  const { pages, legal, home, faq, nav, legalLinks, posts } = content();
  const everything = [...pages, ...legal];
  for (const page of everything) {
    need(page, 'title');
    need(page, 'description');
  }
  // 4. The links: read above, with the content.
  // 5. Everything is written.
  const written: string[] = [];
  const day = today();
  for (const page of pages) written.push(write(`public/${page.name}/index.html`, pageOf(site, page, nav, legalLinks, tools)));
  // The legal pages (Task 3.11): filled from content/site.ts, each point a heading, the Cookie policy's table written in.
  for (const page of legal) written.push(write(`public/${page.name}/index.html`, legalPageOf(site, page, nav, legalLinks, tools)));
  // The blog (Task 3.10): the list, each post, the feed, and the pictures.
  written.push(write('public/blog/index.html', blogListPage(site, posts, nav, legalLinks, tools)));
  for (const post of posts) written.push(write(`public/${postUrl(post)}index.html`, postPage(site, post, posts.filter((one) => one !== post), nav, legalLinks, tools)));
  written.push(write('public/feed.xml', renderFeed(posts, site)));
  if (existsSync('content/blog/images')) {
    cpSync('content/blog/images', 'public/blog/images', { recursive: true });
    written.push('public/blog/images/');
  }
  // The home page (issue #298): a page `renderPage` writes, with the banner and the consent behaviour when a tool is on,
  // and the designer's place in its main. The shell of the private links and of the admin pages is a file of its own,
  // which takes no tools. `scripts/home-plugin.ts` serves each as its HTML entry.
  written.push(write('dist-pages/home.html', `${homePage(site, home, faq, posts.slice(0, 3), nav, legalLinks, tools)}\n`));
  written.push(write('dist-pages/app.html', `${appShell(site)}\n`));
  written.push(write('dist-pages/site.json', `${JSON.stringify({ launchReady: site.launchReady })}\n`));
  written.push(write('public/404.html', notFoundPage(site, nav, legalLinks)));
  written.push(write('public/robots.txt', robotsOf(site)));
  // The home page, the blog's list and a page with no `updated` carry the day of the build; a post carries the day it was last changed.
  const entries: [string, string][] = [['', day], ...everything.map((page): [string, string] => [`${page.name}/`, page.meta.updated ?? day]), ['blog/', day], ...posts.map((post): [string, string] => [postUrl(post), post.updated])];
  written.push(write('public/sitemap.xml', sitemapOf(site, entries)));
  written.push(write('public/pages.css', `${pagesCss(site)}\n`));
  written.push(write('public/_headers', headersOf(site)));
  copy('content/og.jpg', 'public/og.jpg');
  written.push('public/og.jpg');
  copy('content/designer.webp', 'public/designer.webp');
  written.push('public/designer.webp');
  // The same picture at the width of a phone, sharp there (home.ts chooses it on one).
  copy('content/designer-phone.webp', 'public/designer-phone.webp');
  written.push('public/designer-phone.webp');
  // Only when a tool is on: the consent script the banner waits for.
  if (tools.length) written.push(write('public/consent.js', buildClientScript(['consent'])));
  // What this build did not write, and an earlier one did, is taken away; then what was written is remembered.
  forget(earlier.filter((path) => !written.includes(path)));
  mkdirSync(join(REMEMBERED, '..'), { recursive: true });
  writeFileSync(REMEMBERED, `${JSON.stringify(written)}\n`);
  return written;
}

// The build runs when Node runs this file, and not when a test imports it.
const run = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
const here = import.meta.url;
if (run && (process.platform === 'win32' ? run.toLowerCase() === here.toLowerCase() : run === here)) {
  for (const path of build()) console.log(`wrote ${path}`);
}
