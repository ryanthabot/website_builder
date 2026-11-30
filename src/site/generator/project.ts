import notice from '../icons/LICENSE?raw';
import { FONTS } from '../fonts';
import { LAYOUTS } from '../contract/catalog';
import { PHOTO_SHAPES, type RenderContext } from '../contract/section';
import type { Behaviour } from '../contract/section'; // (Task 1.15)
import { sampleMarks } from '../spec/samples';
import type { Content, OffersContent, SiteContent } from '../spec/content';
import { isBlank, type Design } from '../spec/design';
import { resolveColourSet } from '../tokens/presets';
import { getTheme } from '../themes';
import { consentBanner, heldScripts, type ActiveTool } from '../consent/banner'; // (Task 1.15)
import { CONSENT_TOOLS } from '../consent/tools'; // (Task 1.15)
import { legalPages } from './legal'; // (Task 1.15)
import { prioritiseHero, relativeTo } from './head'; // (Task 1.15)
import { renderBody, renderDocument } from './render';
import { buildClientScript, INLINE_CLASS_SCRIPT } from './scripts';
import { buildExportStyles } from './styles';
import { fillHandoff } from './guides';
// The templates, each as text.
import checkSite from './check-site.mjs?raw';
import siteConfig from './config/site.config.js.template?raw';
import readme from './guides/README.md?raw';
import setupGuide from './guides/SETUP-GUIDE.md?raw';
import handoffGuide from './guides/HANDOFF.md?raw';
import workerIndex from './worker/index.js.template?raw';
import workerInquiry from './worker/inquiry.js?raw';
import headers from './worker/_headers?raw';
import robots from './worker/robots.txt?raw';
import sitemap from './worker/sitemap.xml?raw';
import wrangler from './worker/wrangler.jsonc?raw';
import gitignore from './worker/gitignore?raw';
import { emails } from '../emails/emails';

export interface ProjectFile {
  path: string;
  data: string | Uint8Array;
}

export interface PhotoRendition {
  photoId: string;
  shapeId: string;
  width: number;
  data: Uint8Array;
}

export interface HandoffData {
  libraryVersion: string;
  createdAt: string;
  version: number;
  approvedAt: string | null;
  contact: { name: string; email: string; phone?: string; businessName?: string; town?: string; about?: string };
  conversation: { author: 'client' | 'admin'; body: string; createdAt: string }[];
}

export interface GenerateInput {
  design: Design;
  content: Content;
  /** The starter's example wording. Without it, nothing is marked as an example. */
  examples?: Content;
  /** Letters, digits and dashes. It names the Worker and the folder. */
  slug: string;
  /** The site's final address, with https:// */
  domain: string;
  /** An IANA zone, such as "America/Toronto". Left out to mark it as not set. */
  timeZone?: string;
  renditions: PhotoRendition[];
  handoff: HandoffData;
  ogImage?: Uint8Array;
  /** The four legal pages. On, unless this is `false`. */ // (Task 1.15)
  legal?: boolean; // (Task 1.15)
  /** The statistics tools the owner chose for this site. Each one waits for the visitor's yes. */ // (Task 1.15)
  tools?: { id: string; account: string }[]; // (Task 1.15)
  /** Reads a binary file of the builder, by its path from the repository root. */
  assets: { read(path: string): Promise<Uint8Array> };
  /**
   * The photographs of the download that are the library's sample set (issue #350), by the id the wording knows each,
   * its name in the set and what it shows. A sample photograph is a photograph of the design: it is written like any
   * other, `HANDOFF.md` lists it under one line, and `check-site.mjs` does not list it. Left out or empty: none.
   */
  samples?: { photoId: string; name: string; alt: string }[];
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const escapeXml = (text: string): string => text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/** A stable number from the slug, so each site has its own rate-limit counter. */
function namespaceOf(slug: string): string {
  let hash = 0x811c9dc5;
  for (const char of slug) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return String(1_000_000_000 + (hash % 9_000_000_000));
}

const replaceAll = (text: string, values: Record<string, string>): string =>
  text.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => (key in values ? values[key]! : whole));

/** A marker in `site.config.js`: nothing when the value is set, and the `SAMPLE` comment when it is not. */
const marker = (set: boolean, what: string): string => (set ? '' : `// SAMPLE: not set. ${what}`);

/**
 * Fills the template of `site.config.js` (G.3). Each typed value is made a string of JavaScript with `JSON.stringify`,
 * which escapes a double quote, a backslash and a line break inside it and adds the quotes of its own, and it stands
 * in place of the template's quotes. `replaceAll` alone would put a value in as the visitor typed it: then
 * `We sell 24" pizzas` makes the file no script, so the Worker does not load, and a value written to be code runs
 * when the Worker loads. A value the client did not give is left empty, and its line above carries the `SAMPLE` marker.
 */
function fillSiteConfig(template: string, site: SiteContent, input: GenerateInput): string {
  // Not given is what B.3 counts as nothing: missing, empty, or only characters a reader cannot see. Every value
  // comes out of here as a string, because `JSON.stringify(undefined)` is `undefined`, which replace would write as
  // the word "undefined".
  const typed = (value: string | undefined): string => (value !== undefined && !isBlank(value) ? value : '');
  const email = typed(site.email);
  const website = typed(input.domain);
  const timeZone = typed(input.timeZone);
  return replaceAll(template, {
    businessName: JSON.stringify(typed(site.businessName)),
    tagline: JSON.stringify(typed(site.tagline)),
    phone: JSON.stringify(typed(site.phone)),
    emailMarker: marker(email !== '', 'Type the email address enquiries should go to.'),
    email: JSON.stringify(email),
    websiteMarker: marker(website !== '', 'Type the site’s final address, starting with https://.'),
    website: JSON.stringify(website),
    timeZoneMarker: marker(timeZone !== '', 'Type the business’s time zone, such as America/Toronto.'),
    timeZone: JSON.stringify(timeZone),
  });
}

/**
 * The headers that the rule for every path of `_headers` sets, as the text that fills `{{securityHeaders}}` in the
 * Worker: JSON, written as the inside of the string that `JSON.parse` reads there. The Worker adds them to every
 * answer it builds. (Appendix H)
 */
function headersForTheWorker(policy: string): string {
  const lines = policy.split('\n');
  const start = lines.indexOf('/*');
  if (start === -1) throw new Error('_headers has no rule for every path.');
  const headers: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (!/^\s+\S/.test(line)) break;
    const colon = line.indexOf(':');
    headers[line.slice(0, colon)!.trim()] = line.slice(colon + 1).trim();
  }
  // Said twice as JSON gives the string that holds the JSON, quotes and all. The Worker's own quotes are kept, so they are cut off here.
  return JSON.stringify(JSON.stringify(headers)).slice(1, -1);
}

/**
 * The five colours of the page for an address that is not there, as the values of its blanks in `src/index.js`
 * (Appendix H, row 6): each colour the kit's page uses, from the role it is in the colour set. A colour is worked
 * out and never typed, so `replaceAll` may fill these.
 */
function notFoundColours(roles: Record<string, string>): Record<string, string> {
  return { bg: roles.bg!, ink: roles.ink!, body: roles.body!, action: roles.action!, onAction: roles['on-action']! };
}

/** SHA-256 as base64, the form a security header names a script by. */
async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

/** The servers the tools load from, or send to, as text for the security policy: " https://…" for each, or "". */
const originsOf = (tools: ActiveTool[], field: 'scriptOrigin' | 'connectOrigin'): string =>
  [...new Set(tools.map((tool) => tool[field]).filter(Boolean))].map((origin) => ` ${origin}`).join('');

export async function generateProject(input: GenerateInput): Promise<ProjectFile[]> {
  const { design, content, examples, renditions, handoff } = input;
  if (!SLUG_RE.test(input.slug)) throw new Error(`"${input.slug}" is not a valid Worker name.`);
  const theme = getTheme(design.theme);
  if (!theme) throw new Error(`"${design.theme}" is not a theme.`);
  const { roles } = resolveColourSet(design.colours, theme.base);

  const modules = design.sections.map((section) => {
    const mod = LAYOUTS.get(`${section.type}-${section.layout}`);
    if (!mod) throw new Error(`There is no layout ${section.type}-${section.layout}.`);
    return mod;
  });
  // The tools the owner chose. One that is not on the list stops the build. (Task 1.15)
  const tools: ActiveTool[] = (input.tools ?? []).map((setting) => ({ ...CONSENT_TOOLS[setting.id]!, account: setting.account })); // (Task 1.15)
  if (tools.some((tool) => !tool.id)) throw new Error('A tool was chosen that is not a tool on the list.'); // (Task 1.15)
  const behaviours = [...new Set([...modules.flatMap((mod) => mod.meta.behaviours), ...(tools.length ? (['consent'] as Behaviour[]) : [])])]; // (Task 1.15)

  // Photos. Before rendering, read every placeholder the shapes can need.
  const placeholders = new Map<string, Uint8Array>();
  for (const shape of Object.values(PHOTO_SHAPES)) {
    for (const width of shape.srcset) {
      const name = `placeholder-${shape.id}-${width}.webp`;
      placeholders.set(name, await input.assets.read(`public/placeholders/${name}`));
    }
  }

  // The page asks for image paths while it is written down. The bytes are attached afterwards.
  const imagePaths = new Set<string>();
  const remember = (path: string): string => {
    imagePaths.add(path);
    return path;
  };
  const hasRendition = (photoId: string, shapeId: string, width: number): boolean =>
    renditions.some((r) => r.photoId === photoId && r.shapeId === shapeId && r.width === width);
  // Addresses are relative, so each page has its own context: from the home page, and, from Task 1.15, from a legal page.
  const contextFrom = (from: string): RenderContext => ({
    mode: 'export',
    href: (target) => relativeTo(from, target), // (Task 1.15)
    photoSrc: (photoId, shapeId, width) =>
      from + (hasRendition(photoId, shapeId, width)
        ? remember(`images/${photoId}-${shapeId}-${width}.webp`)
        : remember(`images/placeholder-${shapeId}-${width}.webp`)),
    placeholderSrc: (shapeId, width) => from + remember(`images/placeholder-${shapeId}-${width}.webp`),
  });
  const ctx = contextFrom('');

  const site = content.site;
  const samples = examples ? sampleMarks(content, examples, design) : [];
  const marked = (sectionId: string, path: string): boolean => samples.some((sample) => sample.sectionId === sectionId && sample.path === path);

  // The title, in the kit's form when the client gave the parts for it. Never over 60 characters. Task 1.11 writes it,
  // because its own test of the head reads it. Task 1.15 holds every page to the same rules.
  const area = site.areas?.[0] ?? site.address?.city ?? '';
  const offersSection = design.sections.find((section) => section.type === 'offers');
  const sold = offersSection ? (content.sections[offersSection.id] as OffersContent | undefined)?.items[0]?.name : undefined;
  const title =
    [sold && area ? `${site.businessName} — ${sold} in ${area}` : '', site.tagline && !marked('site', 'tagline') ? `${site.businessName} — ${site.tagline}` : '']
      .find((candidate) => candidate.length > 0 && candidate.length <= 60) ?? site.businessName;

  // The description: the first line of the right length that is the client's own. None, if there is not one. Task 1.11
  // writes it, for the same reason.
  const hero = design.sections.find((section) => section.type === 'hero');
  const heroText = hero ? (content.sections[hero.id] as { subheadline?: string } | undefined) : undefined;
  const heroLine = heroText?.subheadline && !(hero && marked(hero.id, 'subheadline')) ? heroText.subheadline : '';
  const description =
    [heroLine, site.tagline && !marked('site', 'tagline') ? site.tagline : ''].find((line) => line.length >= 70 && line.length <= 160) ?? '';

  const render = { design, content, mode: 'export' as const, ctx, examples };
  // The hero's photo is fetched first. (Task 1.15)
  const { body, preloadImage } = prioritiseHero(renderBody(render, input.legal !== false)); // (Task 1.15)
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  // Three linked descriptions, each saying only what the client typed.
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'LocalBusiness',
        '@id': `${input.domain}/#business`,
        name: site.businessName,
        ...(description ? { description } : {}),
        url: `${input.domain}/`,
        ...(site.phone ? { telephone: site.phone } : {}),
        ...(site.email ? { email: site.email } : {}),
        ...(site.address
          ? { address: { '@type': 'PostalAddress', streetAddress: [site.address.line1, site.address.line2].filter(Boolean).join(', '), addressLocality: site.address.city, ...(site.address.region ? { addressRegion: site.address.region } : {}), ...(site.address.postalCode ? { postalCode: site.address.postalCode } : {}) } }
          : {}),
      },
      { '@type': 'WebSite', '@id': `${input.domain}/#website`, url: `${input.domain}/`, name: site.businessName, publisher: { '@id': `${input.domain}/#business` } },
      { '@type': 'WebPage', '@id': `${input.domain}/#webpage`, url: `${input.domain}/`, name: title, ...(description ? { description } : {}) },
    ],
  };
  const og = input.ogImage ? { url: `${input.domain}/og.jpg`, width: 1200, height: 630, alt: site.businessName } : undefined;
  const page = renderDocument(render, {
    title,
    description,
    url: `${input.domain}/`,
    themeColor: roles.bg,
    styles: ['styles.css'],
    structuredData,
    iconNotice: notice,
    icons,
    inlineScript: INLINE_CLASS_SCRIPT,
    script: 'script.js',
    og,
    preloadImage, // (Task 1.15)
    // The body as `renderBody` wrote it above, with the hero's photo fetched first and the footer's legal links as
    // `legal` says. Left out, `renderDocument` would write the body again without either (Task 1.15).
    body, // (Task 1.15)
    bodyStart: tools.length ? consentBanner(tools, { policyUrl: 'cookies/' }) : undefined, // (Task 1.15)
    heldScripts: heldScripts(tools) || undefined, // (Task 1.15)
  });
  const inlineHash = await sha256Base64(INLINE_CLASS_SCRIPT);
  const lastmod = handoff.createdAt.slice(0, 10);
  const files: ProjectFile[] = [];
  files.push({ path: 'public/index.html', data: page });
  files.push({ path: 'public/styles.css', data: buildExportStyles(design, theme.id).join('\n') });
  files.push({ path: 'public/script.js', data: buildClientScript(behaviours) });
  // The legal pages, each with the site's own header and footer, and each given the picture the home page was given. (Task 1.15)
  const legal = input.legal === false ? [] : legalPages(input, { body, tools, today: lastmod, og }, remember); // (Task 1.15)
  files.push(...legal); // (Task 1.15)
  for (const path of [...imagePaths].sort()) {
    const cut = renditions.find((r) => path === `images/${r.photoId}-${r.shapeId}-${r.width}.webp`);
    const data = cut?.data ?? placeholders.get(path.replace(/^images\//, ''));
    if (!data) throw new Error(`No file was given for ${path}.`);
    files.push({ path: `public/${path}`, data });
  }
  for (const id of new Set([theme.fonts.display, theme.fonts.body])) {
    const font = FONTS[id]!;
    files.push({ path: `public/fonts/${id}/${font.file}`, data: await input.assets.read(`public/fonts/${id}/${font.file}`) });
    files.push({ path: `public/fonts/${id}/LICENSE`, data: new TextDecoder().decode(await input.assets.read(`public/fonts/${id}/LICENSE`)) });
  }
  const initial = escapeXml((site.businessName.trim()[0] ?? 'W').toUpperCase());
  files.push({ path: 'public/favicon.svg', data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${roles.action}"/><text x="32" y="44" font-family="${FONTS[theme.fonts.display]!.family}, Georgia, serif" font-size="36" font-weight="700" text-anchor="middle" fill="${roles['on-action']}">${initial}</text></svg>` });
  // The security policy allows the servers of the tools that are on, and no others. (Task 1.15)
  // It is written once: the same text goes into `_headers` and into the Worker's own answers. (Appendix H)
  // Task 1.11 fills both blanks of the tools with nothing, because no tool is on before Task 1.15, and Task 1.15 fills
  // them with the servers of its tools. A blank left in the policy is no source a browser can read: it takes the one
  // inline script down with it.
  const policy = replaceAll(headers, { inlineScriptHash: inlineHash, toolScriptOrigins: originsOf(tools, 'scriptOrigin'), toolConnectOrigins: originsOf(tools, 'connectOrigin') }); // (Task 1.15)
  files.push({ path: 'public/_headers', data: policy });
  files.push({ path: 'public/robots.txt', data: replaceAll(robots, { domain: input.domain }) });
  // Every page is in the sitemap: the home page and, from Task 1.15, each legal page.
  const urls = ['', ...legal.map((file) => file.path.replace(/^public\//, '').replace(/index\.html$/, ''))]; // (Task 1.15)
  files.push({ path: 'public/sitemap.xml', data: replaceAll(sitemap, { domain: input.domain, lastmod, urls: urls.map((path) => `  <url>\n    <loc>${input.domain}/${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>\n`).join('') }) }); // (Task 1.15)
  files.push({ path: '.gitignore', data: gitignore });
  files.push({ path: 'wrangler.jsonc', data: replaceAll(wrangler, { workerName: input.slug, rateLimitNamespace: namespaceOf(input.slug) }) });
  files.push({ path: 'check-site.mjs', data: checkSite });
  // The 404 page holds the business's name. It goes in as text, as Appendix H says: escaped for a page, then made a
  // string of JavaScript. A backtick or "${" in the name would end the page or run inside it. It holds the five colours
  // of the kit's page as blanks too (Appendix H, row 6): filled from the colour set, which no visitor typed.
  files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { securityHeaders: headersForTheWorker(policy), ...notFoundColours(roles), businessName: JSON.stringify(escapeXml(site.businessName)) }) });
  files.push({ path: 'src/inquiry.js', data: workerInquiry });
  files.push({ path: 'src/emails.js', data: emails({ roles, content, samples }) });
  files.push({ path: 'site.config.js', data: fillSiteConfig(siteConfig, site, input) });
  files.push({ path: 'README.md', data: replaceAll(readme, { businessName: site.businessName, workerName: input.slug, domain: input.domain }) });
  files.push({ path: 'SETUP-GUIDE.md', data: replaceAll(setupGuide, { businessName: site.businessName, workerName: input.slug, domain: input.domain }) });
  files.push({ path: 'HANDOFF.md', data: fillHandoff(handoffGuide, input, samples, [...imagePaths], modules, theme) });
  if (input.ogImage) files.push({ path: 'public/og.jpg', data: input.ogImage });
  return files;
}
