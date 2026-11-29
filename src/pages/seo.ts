import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export interface SeoIssue {
  path: string;
  rule: string;
  detail: string;
}

/** The address a page lives at: "" for index.html and "privacy/" for privacy/index.html. */
export const addressOf = (file: string): string => file.replace(/index\.html$/, '');

const decode = (text: string): string =>
  text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attr = (element: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(element)?.[1];
const elsewhere = /^[a-z][a-z0-9+.-]*:/i;

/** Every file under a folder, as its path from the root of the folder, with "/" between names: "prices/index.html". */
function filesUnder(folder: string, prefix = ''): string[] {
  return readdirSync(folder).flatMap((name) => {
    const full = join(folder, name);
    const path = `${prefix}${name}`;
    return statSync(full).isDirectory() ? filesUnder(full, `${path}/`) : [path];
  });
}

export function checkSeo(folder: string, site: { launchReady: boolean }): SeoIssue[] {
  const issues: SeoIssue[] = [];
  const add = (path: string, rule: string, detail: string) => issues.push({ path, rule, detail });
  const files = filesUnder(folder);
  const onDisk = new Set(files);
  // Every .html file is a public page but two: the not-found page, and the shell of the private links and of the admin
  // pages (issue #298), which the Worker answers at /d/* and at /admin/* and which is no page of the site. Both are
  // known by their names: any other .html file is read as a page, whatever it holds.
  const pages = files.filter((file) => file.endsWith('.html') && file !== '404.html' && file !== 'app.html');
  const addresses = new Set(pages.map(addressOf));
  const text = (file: string): string => readFileSync(join(folder, file), 'utf8');

  // The site's own address comes from the sitemap.
  const listed = new Set([...text('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!));
  const origin = listed.size ? new URL([...listed][0]!).origin : 'http://unknown.test';
  const expected = (address: string): string => `${origin}/${address}`;

  /**
   * Where a link or a picture leads on this site, as the path of its file from the root of the folder: "" for the home
   * page and "prices/" for a folder. Null for another site, and a throw for an address that cannot be read.
   */
  const sitePath = (target: string, from: string): string | null => {
    const url = new URL(target, expected(from));
    if (url.origin !== origin) return null;
    return decodeURIComponent(url.pathname === '/' ? '' : url.pathname.slice(1));
  };

  const titled = new Map<string, string>();
  const described = new Map<string, string>();

  for (const file of pages) {
    const path = addressOf(file);
    const html = text(file);

    const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
    if (!title) add(file, 'title', 'The page has no title.');
    else if (title.length < 30 || title.length > 60) add(file, 'title-length', `"${title}" is ${title.length} characters. A title is 30 to 60.`);
    const otherTitle = titled.get(title);
    if (title && otherTitle) add(file, 'title-used', `"${title}" is also the title of ${otherTitle}.`);
    titled.set(title, file);

    const description = decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '');
    if (!description) add(file, 'description', 'The page has no description.');
    else if (description.length < 70 || description.length > 160) add(file, 'description', `The description is ${description.length} characters. It is 70 to 160.`);
    const otherDescription = described.get(description);
    if (description && otherDescription) add(file, 'description', `The description is also the one of ${otherDescription}.`);
    described.set(description, file);

    const h1s = html.match(/<h1\b/g) ?? [];
    if (h1s.length !== 1) add(file, 'one-h1', `The page has ${h1s.length} headings at the first level. It has exactly one.`);
    let level = 1;
    for (const [, heading] of html.matchAll(/<(h[1-6])\b[^>]*>/g)) {
      const next = Number(heading!.charAt(1));
      if (next > level + 1) add(file, 'heading-order', `An h${next} follows an h${level}. A heading goes down one level at a time.`);
      level = next;
    }

    const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
    if (!canonical) add(file, 'canonical', 'The page has no canonical address.');
    else if (canonical !== expected(path)) add(file, 'canonical', `"${canonical}" is not the page's own address, "${expected(path)}".`);

    for (const name of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt']) {
      if (!html.includes(`<meta property="${name}"`)) add(file, 'share-tags', `The tag ${name} for link previews is missing.`);
    }
    if (!html.includes('<meta name="twitter:card"')) add(file, 'share-tags', 'The tag twitter:card for link previews is missing.');

    for (const [, block] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        JSON.parse(block!);
      } catch {
        add(file, 'structured-data', 'A block of structured data is not valid JSON.');
      }
    }

    if (!/<html\s[^>]*lang="[a-z]{2}(-[A-Za-z]{2})?"/.test(html)) add(file, 'language', 'The page does not say which language it is written in.');

    for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
      const target = decode(href!);
      if (target === '#') { add(file, 'internal-link', 'A link goes nowhere: href="#".'); continue; }
      if (elsewhere.test(target) || target.startsWith('//')) continue;
      // A link with an anchor is followed to the page it leads to, which may be another page of this site: the header
      // of every page links to the designer's place on the home page.
      let leads: string | null;
      try {
        leads = sitePath(target, path);
      } catch {
        add(file, 'internal-link', `The link "${target}" is not an address.`);
        continue;
      }
      if (leads === null) continue;
      if (!addresses.has(leads)) { add(file, 'internal-link', `The link "${target}" leads to no page.`); continue; }
      const hash = new URL(target, expected(path)).hash;
      if (hash && !text(`${leads}index.html`).includes(`id="${hash.slice(1)}"`)) add(file, 'internal-link', `The link "${target}" has no target on the page it leads to.`);
    }

    for (const [image] of html.matchAll(/<img\b[^>]*>/g)) {
      if (attr(image!, 'alt') === undefined) add(file, 'image', 'A picture has no description.');
      if (!attr(image!, 'width') || !attr(image!, 'height')) add(file, 'image', 'A picture has no width and height, so the page moves while it loads.');
      // Every file the picture names, in its src and in each step of its srcset, is on the site.
      const sources = [attr(image!, 'src') ?? '', ...(attr(image!, 'srcset') ?? '').split(',').map((step) => step.trim().split(/\s+/)[0]!)];
      for (const source of sources) {
        if (!source || elsewhere.test(source) || source.startsWith('//') || source.startsWith('#')) continue;
        let leads: string | null;
        try {
          leads = sitePath(source, path);
        } catch {
          leads = '';
        }
        if (leads !== null && !onDisk.has(leads)) add(file, 'image', `The picture "${source}" leads to no file.`);
      }
    }

    const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? '';
    const words = main.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((word) => /[a-z0-9]/i.test(word)).length;
    if (path !== 'blog/' && words < 300) add(file, 'words', `The page has ${words} words. It needs 300, so a search engine has something to read.`);

    // A post (O.8): its author and its two dates are on the page, as data- attributes, and in its structured data, and the two say the same.
    if (/^blog\/[^/]+\/$/.test(path)) {
      const shown = { author: attr(html, 'data-author'), published: attr(html, 'data-published'), updated: attr(html, 'data-updated') };
      const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, block]) => {
        try {
          const parsed = JSON.parse(block!) as { '@graph'?: unknown } | { '@type'?: string };
          return (Array.isArray((parsed as { '@graph'?: unknown })['@graph']) ? ((parsed as { '@graph': unknown[] })['@graph']) : [parsed]) as { '@type'?: string; author?: { name?: string }; datePublished?: string; dateModified?: string }[];
        } catch {
          return [];
        }
      });
      const posting = nodes.find((node) => node['@type'] === 'BlogPosting');
      const same =
        shown.author && shown.published && shown.updated && posting?.author?.name === decode(shown.author) && posting.datePublished === shown.published && posting.dateModified === shown.updated;
      if (!same) add(file, 'post', 'The author or a date of the post is missing from the page or from its structured data, or the two do not say the same.');
    }
  }

  for (const address of addresses) if (!listed.has(expected(address))) add(address || 'index.html', 'sitemap', 'The page is missing from the sitemap.');
  for (const address of listed) {
    if (!addresses.has(address.slice(origin.length + 1))) add('sitemap.xml', 'sitemap', `The sitemap lists ${address}, and there is no such page.`);
  }

  // Before launch nothing is offered to a search engine, and after it nothing still asks not to be listed.
  for (const file of pages) {
    const asks = text(file).includes('name="robots" content="noindex"');
    if (site.launchReady && asks) add(file, 'noindex', 'The site is ready to be listed, but this page asks not to be.');
    if (!site.launchReady && !asks) add(file, 'noindex', 'The site is not ready to be listed, and this page does not ask not to be.');
  }
  // "Allows nothing" is one line that is exactly "Disallow: /": after launch the same file also carries a line such as
  // "Disallow: /d/", which lets the rest of the site be read.
  const allowsNothing = text('robots.txt').split(/\r?\n/).some((line) => line.trim() === 'Disallow: /');
  if (site.launchReady && allowsNothing) add('robots.txt', 'robots', 'The site is ready to be listed, but robots.txt allows nothing.');
  if (!site.launchReady && !allowsNothing) add('robots.txt', 'robots', 'The site is not ready to be listed, and robots.txt does not say "Disallow: /".');
  return issues;
}
