import { marked, type Tokens } from 'marked';
import { consentBanner, heldScripts, type ActiveTool } from '../site/consent/banner';
import { FONTS } from '../site/fonts';
import { rolesAsStyle } from '../site/generator/styles';
import { THEMES } from '../site/themes';
import { resolveColourSet } from '../site/tokens/presets';
import type { Site } from '../../content/site';
import type { NavLink } from './read';

marked.use({
  gfm: true,
  breaks: false,
  // HTML written in a Markdown file is shown as text, as a block or inside a line, and never becomes markup on the
  // page: these files are the owner's, but a page is built from them without a person reading every line.
  renderer: { html: (token: Tokens.Generic): string => esc(token.raw) },
});

export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Each blank, "[SAMPLE: …]", becomes a highlighted mark, so nobody mistakes it for finished text. */
const marks = (html: string): string => html.replace(/\[SAMPLE:[^\]]*\]/g, (blank) => `<mark class="pg-blank">${blank}</mark>`);

/** A text of the content as a page shows it outside its Markdown: escaped, and with each blank as a highlighted mark. */
export const shown = (text: string): string => marks(esc(text));

/**
 * Markdown to HTML. Headings in the source start at the second level: each page has one h1, and it is the page's title.
 * A blank is a highlighted mark, as it is everywhere.
 */
export const markdown = (text: string): string => marks(marked.parse(text, { async: false }));

/** The Markdown of a page's text. A table sits in a box that scrolls inside the column, so a wide table never widens the page. */
export const prose = (text: string): string =>
  markdown(text).replace(/(<table>[\s\S]*?<\/table>)/g, '<div class="pg-table" role="region" aria-label="Table" tabindex="0">$1</div>');

export interface PageInput {
  site: Site;
  /** "" for the home page, "privacy/" for a page in a folder. */
  path: string;
  /** The page's own title. The home page's <title> is this alone. Every other page adds the site's name. */
  title: string;
  description: string;
  /** What goes between the header and the footer. */
  body: string;
  structuredData?: object;
  /** The link-preview picture. The site's own, unless a post has a cover. */
  ogImage?: { path: string; alt: string };
  /** The links of the header and of the footer. */
  nav?: NavLink[];
  legal?: NavLink[];
  /** The tools switched on for the site. */
  tools?: ActiveTool[];
  /**
   * How the page writes its links and its files. `relative` (the default) to its own folder. `root` as paths from the
   * root: the home page is also the page of every private link and of every admin page, answered at another address,
   * so a relative file of its own would be asked for under that address. `absolute` for the not-found page, which the
   * Worker answers at any address and which has no canonical address of its own: `path` only says where its file lives.
   * A link to a place on the same page (`#designer`) stays a bare anchor under `root`.
   */
  address?: 'relative' | 'root' | 'absolute';
}

function lookOf(site: Site) {
  const theme = THEMES.find((candidate) => candidate.id === site.theme);
  if (!theme) throw new Error(`"${site.theme}" is not a theme.`);
  return { theme, roles: resolveColourSet(site.colours, theme.base).roles };
}

/**
 * An address relative to a page: "" for the home page, "prices/" for a page in a folder, "blog/<slug>/" for a post.
 * Each folder of the page's own address is one step up, so a post, two folders deep, asks for `../../pages.css`.
 */
function relativeToPage(path: string, target: string): string {
  const up = '../'.repeat(path.split('/').length - 1);
  return target.startsWith('#') ? `${up}${target}` : `${up}${target.replace(/^\//, '')}`;
}

/** An address as a page writes it: relative to the page, from the root, or from the root with its anchors too. */
function addressOfPage(input: Pick<PageInput, 'path' | 'address'>, target: string): string {
  if (input.address === 'absolute') return target.startsWith('#') ? `/${target}` : `/${target.replace(/^\//, '')}`;
  if (input.address === 'root') return target.startsWith('#') ? target : `/${target.replace(/^\//, '')}`;
  return relativeToPage(input.path, target);
}

const links = (items: NavLink[], at: (target: string) => string): string => items.map((item) => `<a href="${at(item.target)}">${esc(item.label)}</a>`).join('');

/** Everything that goes into <head> after the title, in the kit's order. */
export function headOf(input: PageInput): string {
  const { site, path } = input;
  const { theme, roles } = lookOf(site);
  const at = (target: string): string => addressOfPage(input, target);
  const picture = input.ogImage ?? { path: 'og.jpg', alt: site.name };
  const fonts = [...new Set([theme.fonts.display, theme.fonts.body])].map((id) => at(`fonts/${id}/${FONTS[id]!.file}`));
  const json = input.structuredData ? JSON.stringify(input.structuredData).replace(/</g, '\\u003c') : '';
  return [
    `<meta name="description" content="${esc(input.description)}" />`,
    site.launchReady ? '' : '<meta name="robots" content="noindex" />',
    `<meta name="theme-color" content="${roles.bg}" />`,
    `<link rel="icon" href="${at('favicon.svg')}" type="image/svg+xml" />`,
    // A page answered at any address has no address of its own to be the one true copy.
    input.address === 'absolute' ? '' : `<link rel="canonical" href="${site.url}/${path}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${esc(site.name)}" />`,
    `<meta property="og:title" content="${esc(input.title)}" />`,
    `<meta property="og:description" content="${esc(input.description)}" />`,
    `<meta property="og:url" content="${site.url}/${input.address === 'absolute' ? '' : path}" />`,
    `<meta property="og:image" content="${site.url}/${picture.path}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(picture.alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...fonts.map((href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin />`),
    `<link rel="stylesheet" href="${at('pages.css')}" />`,
    json ? `<script type="application/ld+json">${json}</script>` : '',
  ].filter(Boolean).join('\n');
}

export function headerOf(site: Site, path: string, nav: NavLink[], address: 'relative' | 'root' | 'absolute' = 'relative'): string {
  const at = (target: string): string => addressOfPage({ path, address }, target);
  return [
    '<header class="pg-header">',
    `  <div class="ui-container pg-header-inner">`,
    `    <a class="pg-wordmark" href="${at('')}">${esc(site.name)}</a>`,
    `    <nav class="pg-nav" aria-label="Main">${links(nav, at)}</nav>`,
    `    <a class="ui-btn ui-btn-primary pg-start" href="${at('#designer')}">Start designing</a>`,
    '  </div>',
    '</header>',
  ].join('\n');
}

export function footerOf(site: Site, path: string, nav: NavLink[], legal: NavLink[], address: 'relative' | 'root' | 'absolute' = 'relative'): string {
  const at = (target: string): string => addressOfPage({ path, address }, target);
  return [
    '<footer class="pg-footer">',
    '  <div class="ui-container pg-footer-inner">',
    `    <p class="pg-footer-name">${esc(site.name)}</p>`,
    // Where enquiries go, and where the business is: what the home page's structured data says of the organization is shown here.
    `    <p class="pg-footer-contact">${shown(site.address)} <span class="pg-sep" aria-hidden="true">&middot;&nbsp;</span><a href="mailto:${esc(site.contactEmail)}">${shown(site.contactEmail)}</a></p>`,
    // A list with nothing in it is no list: a site with no legal page writes none. The builder's five came with Task 3.11.
    nav.length ? `    <nav class="pg-footer-nav" aria-label="Site">${links(nav, at)}</nav>` : '',
    legal.length ? `    <nav class="pg-footer-legal" aria-label="Legal">${links(legal, at)}</nav>` : '',
    '  </div>',
    '</footer>',
  ].join('\n');
}

/** A whole public page. */
export function renderPage(input: PageInput): string {
  const { site, path, tools = [], nav = [], legal = [] } = input;
  const { theme, roles } = lookOf(site);
  const at = (target: string): string => addressOfPage(input, target);
  const title = path === '' ? input.title : `${input.title} | ${site.name}`;
  const isPolicy = path === 'cookies/';
  // The banner waits on every page but the Cookie policy page. There it is part of the text, and open.
  const waiting = tools.length && !isPolicy ? consentBanner(tools, { policyUrl: at('cookies/') }) : '';
  const open = tools.length && isPolicy ? consentBanner(tools, { open: true }) : '';
  const script = tools.length ? `<script defer src="${at('consent.js')}"></script>` : '';
  // Each tool, held: a script the browser will not run until "Accept" turns it into a real one (M.3). Without it
  // "Accept" writes the choice and nothing is ever loaded. It is the library's own path, the one a client site takes
  // (N.2), so the tool's script and its account are written as the generator writes them. It goes at the end of the
  // body, where the generator puts it (F.4), and only on a page this function writes: the home page's shell, which is
  // also the page of every private link and of every admin page, is made by scripts/home-plugin.ts and gets none.
  const held = tools.length ? heldScripts(tools) : '';
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${theme.id}" style="${rolesAsStyle(roles)}">`,
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${esc(title)}</title>`,
    headOf(input),
    '</head>',
    `<body class="pg">${waiting}<a class="ui-skip-link" href="#main">Skip to content</a>${headerOf(site, path, nav, input.address)}<main id="main">${input.body}${open}</main>${footerOf(site, path, nav, legal, input.address)}${held}${script}</body>`,
    '</html>',
  ].join('\n');
}
