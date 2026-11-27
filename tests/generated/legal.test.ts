import { describe, expect, it } from 'vitest';
import { checkStructure } from '../../src/site/check/structure';
import { LEGAL_PAGES } from '../../src/site/generator/legal';
import { generateProject, type GenerateInput, type ProjectFile } from '../../src/site/generator/project';
import { projectInput, projectInputWithFittingWording } from '../fixtures/input';
import { textOf } from '../helpers/project';

const heroId = (input: GenerateInput) => input.design.sections.find((section) => section.type === 'hero')!.id;
/** A hero sentence of a known length, so the description can be checked exactly. */
const SENTENCE = 'A sentence of a known length between seventy and one hundred and sixty characters.';
/** A business name of 60 characters, the most the content step takes. A title has to stay within 60 with it. */
const LONGEST_NAME = 'Northside Home Services and Repairs for Houses and Flats Ltd';
/**
 * A business name of 48 characters. On the Terms of use, "Maintenance" fills the room exactly when each space between
 * two words is counted once. It is kept, and it would be left out if a space were counted twice.
 */
const EXACT_NAME = 'Green Acre Landscaping and Garden Maintenance Co';
const FOLDERS = ['', ...LEGAL_PAGES.map((page) => `${page.slug}/`)];
const files = await generateProject(projectInputWithFittingWording());
const text = (path: string) => textOf(files.find((f) => f.path === path)!.data);
/** The entities the head writes, as a browser reads them. The ampersand is read last, so that "&amp;lt;" stays "&lt;". */
const unescape = (text: string): string => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** The title of one page of a download, as a search engine reads it: its entities read as their characters. `folder` is "" for the home page. */
const titleOf = (made: ProjectFile[], folder: string): string =>
  unescape(/<title>([^<]*)<\/title>/.exec(textOf(made.find((f) => f.path === `public/${folder}index.html`)!.data))![1]!);

describe('the legal pages of a client site', () => {
  it('has the four pages, each with one h1, its own title of at most 60 characters, its own description, its own address and the picture', async () => {
    // A few bytes stand in for the picture the owner's browser draws.
    const drawn = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    // The five tags the head of a page writes for the picture (F.4). The alt is the business name.
    const tagsOf = (businessName: string): string[] => [
      '<meta property="og:image" content="https://northside.example/og.jpg" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      `<meta property="og:image:alt" content="${businessName}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
    ];
    // The second name is 60 characters. After a page's name come as many whole words of the business's name as fit
    // in 60 characters, and a word that only joins two others is left off. So the Accessibility statement keeps
    // "Northside Home Services": the next word would be "and", and nothing after it fits. The third name shows that
    // every word that fits is kept: on the Terms of use, "Maintenance" fills the room exactly.
    const names = [
      { businessName: 'Northside Home Services', after: {} as Record<string, string> },
      { businessName: LONGEST_NAME, after: { privacy: 'Northside Home Services and Repairs', terms: 'Northside Home Services and Repairs', cookies: 'Northside Home Services and Repairs', accessibility: 'Northside Home Services' } },
      { businessName: EXACT_NAME, after: { privacy: 'Green Acre Landscaping and Garden', terms: 'Green Acre Landscaping and Garden Maintenance', cookies: 'Green Acre Landscaping and Garden', accessibility: 'Green Acre Landscaping and Garden' } },
    ];
    for (const { businessName, after } of names) {
      const input = projectInputWithFittingWording();
      input.content.site.businessName = businessName;
      const made = await generateProject({ ...input, ogImage: drawn });
      const tags = tagsOf(businessName);
      // No page's title is over 60 characters, and no two pages share one.
      const titles = FOLDERS.map((folder) => titleOf(made, folder));
      for (const title of titles) expect(title.length, title).toBeLessThanOrEqual(60);
      expect(new Set(titles).size).toBe(5);
      for (const page of LEGAL_PAGES) {
        const html = textOf(made.find((f) => f.path === `public/${page.slug}/index.html`)!.data);
        expect(html.match(/<h1[ >]/g), page.slug).toHaveLength(1);
        expect(html, businessName).toContain(`<title>${page.title} | ${after[page.slug] ?? businessName}</title>`);
        expect(html).toContain(`<meta name="description" content="${page.description}" />`);
        expect(html).toContain(`<link rel="canonical" href="https://northside.example/${page.slug}/" />`);
        // Every legal page names the picture, with the five tags the home page has.
        for (const tag of tags) expect(html, `${businessName}: ${page.slug}`).toContain(tag);
      }
    }
    // No picture drawn: no legal page names one.
    const bare = await generateProject(projectInputWithFittingWording());
    for (const page of LEGAL_PAGES) {
      const html = textOf(bare.find((f) => f.path === `public/${page.slug}/index.html`)!.data);
      for (const tag of tagsOf('Northside Home Services')) expect(html, page.slug).not.toContain(tag);
    }
  });

  it('measures a title as a visitor reads it: a name with a quote and an ampersand gives no TITLE_TOO_LONG on any page', async () => {
    // The head writes the name as entities, and the title is cut to 60 characters as typed. Northside "Homes" &
    // Gardens is 27 characters to a reader and 41 on the page, so measured raw the Accessibility statement's title
    // would be 67. The structure check reads it as a reader does.
    const input = projectInputWithFittingWording();
    input.content.site.businessName = 'Northside "Homes" & Gardens';
    const made = await generateProject(input);
    expect(checkStructure(made).errors).toEqual([]);
    expect(textOf(made.find((f) => f.path === 'public/accessibility/index.html')!.data)).toContain('<title>Accessibility statement | Northside &quot;Homes&quot; &amp; Gardens</title>');
    for (const folder of FOLDERS) expect(titleOf(made, folder).length, folder).toBeLessThanOrEqual(60);
    expect(titleOf(made, 'accessibility/')).toBe('Accessibility statement | Northside "Homes" & Gardens');
  });

  it('gives every legal page a description a search engine can show', () => {
    for (const page of LEGAL_PAGES) {
      expect(page.description.length, page.slug).toBeGreaterThanOrEqual(70);
      expect(page.description.length, page.slug).toBeLessThanOrEqual(160);
    }
  });

  it('links all four pages from the footer of every page, with relative addresses', () => {
    for (const from of FOLDERS) {
      // Only the footer counts, so four links drawn in a header's menu do not pass this (the `LegalLinks` part, D.3).
      const footer = /<footer\b[\s\S]*?<\/footer>/.exec(text(`public/${from}index.html`))![0]!;
      for (const page of LEGAL_PAGES) expect(footer, `${from} to ${page.slug}`).toContain(`href="${from ? '../' : ''}${page.slug}/"`);
    }
    for (const page of LEGAL_PAGES) {
      const html = text(`public/${page.slug}/index.html`);
      expect(html).toContain('href="../styles.css"');
      // The two fonts are preloaded from the folder above too (F.4): no preload names "fonts/…" from the page's own folder.
      const fonts = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map((m) => m[1]!);
      expect(fonts.length, page.slug).toBeGreaterThan(0);
      for (const font of fonts) expect(font, page.slug).toMatch(/^\.\.\/fonts\/[\w.-]+\/[\w.-]+\.woff2$/);
      // The skip link to "#main" is the one in-page link a legal page may have.
      // Only an <a> is a link: an icon is used through its own address, "#i-phone", and is no link.
      expect([...html.matchAll(/<a\b[^>]*\shref="(#[a-z][^"]*)"/g)].map((m) => m[1])).toEqual(['#main']);
    }
  });

  it('points every link to a section on a legal page at the home page, and keeps it inside the home page', async () => {
    // A footer with no links of its own lists the sections, as the header does.
    const input = projectInputWithFittingWording();
    input.content.sections.footer = { ...input.content.sections.footer, links: [] };
    const own = await generateProject(input);
    const linksToASection = (path: string): string[] => {
      const html = textOf(own.find((f) => f.path === path)!.data);
      return ['header', 'footer'].flatMap((tag) => {
        const part = new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(html)![0]!;
        // Only a link counts. An icon is used through its own address, "#i-phone", and is no link.
        return [...part.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]!);
      }).filter((href) => /^(\.\.\/)?#[a-z0-9-]+$/.test(href));
    };
    // The header writes its menu twice, in the bar and in the panel.
    expect([...new Set(linksToASection('public/privacy/index.html'))]).toEqual(['../#faq', '../#contact']);
    expect([...new Set(linksToASection('public/index.html'))]).toEqual(['#faq', '#contact']);
  });

  it('says what the form really asks for, read from the page itself', () => {
    const home = text('public/index.html');
    const privacy = text('public/privacy/index.html');
    const asked = [...home.matchAll(/<(?:input|select|textarea)\b[^>]*\sname="([^"]+)"/g)].map((m) => m[1]!).filter((name) => name !== 'website');
    expect(asked).toContain('name');
    expect(asked).toContain('email');
    const listed = [...privacy.matchAll(/<li data-field="([^"]+)">([^<]*)<\/li>/g)].map((m) => [m[1]!, m[2]!] as const);
    expect(listed.map(([name]) => name)).toEqual(asked);
    expect(listed[0]).toEqual(['name', 'your name']);
    expect(privacy).toContain('Northside Home Services');
  });

  it('marks what only the client can know, and the check lists every mark', () => {
    const { errors, mustFix } = checkStructure(files);
    expect(errors).toEqual([]);
    expect(mustFix.filter((m) => m.kind === 'legal').map((m) => `${m.path}: ${m.detail}`).sort()).toEqual([
      'public/accessibility/index.html: checked',
      'public/accessibility/index.html: response',
      'public/privacy/index.html: address',
      'public/privacy/index.html: region',
      'public/privacy/index.html: response',
      'public/privacy/index.html: retention',
      'public/terms/index.html: address',
      'public/terms/index.html: region',
    ]);
  });

  it('can be switched off, and then there are no legal pages and no legal links', async () => {
    const bare = await generateProject({ ...projectInputWithFittingWording(), legal: false });
    expect(bare.map((f) => f.path).filter((p) => p.endsWith('/index.html'))).toEqual(['public/index.html']);
    expect(textOf(bare.find((f) => f.path === 'public/index.html')!.data)).not.toContain('href="privacy/"');
  });

  it('fetches the hero photo first and never late', () => {
    const html = text('public/index.html');
    // The root is written class="s-hero-1 ui-band-page" (D.3, `Section`), so the class is found by its own edges and not by a space before it.
    const hero = /<section\b[^>]*\bs-hero-\d+\b[^>]*>/.exec(html);
    expect(hero).not.toBeNull();
    const image = /<img\b[^>]*>/.exec(html.slice(hero!.index))![0];
    expect(image).toContain('fetchpriority="high"');
    expect(image).toContain('loading="eager"');
    expect(html).toMatch(/<link rel="preload" as="image" imagesrcset="[^"]+" imagesizes="[^"]+" fetchpriority="high" \/>/);
  });

  it('keeps the title within 60 characters, and finds a description of 70 to 160', () => {
    const html = text('public/index.html');
    const title = /<title>([^<]*)<\/title>/.exec(html)![1]!;
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title).toContain('Northside Home Services');
    expect(/<meta name="description" content="([^"]*)" \/>/.exec(html)![1]).toBe(SENTENCE);
    expect(html).toMatch(/<meta name="theme-color" content="#[0-9a-f]{6}" \/>/);
    expect(html.indexOf('name="theme-color"')).toBeLessThan(html.indexOf('rel="canonical"'));
  });

  it('leaves the description out rather than use one that is too long, and says so', async () => {
    const long = projectInput();
    const id = heroId(long);
    long.content.sections[id] = { ...long.content.sections[id], subheadline: 'x'.repeat(200) } as (typeof long.content.sections)[string];
    long.content.site.tagline = 'x'.repeat(200);
    const made = await generateProject(long);
    expect(textOf(made.find((f) => f.path === 'public/index.html')!.data)).not.toContain('name="description"');
    expect(checkStructure(made).mustFix.map((m) => m.kind)).toContain('description');
  });

  it('lists every page in the sitemap, once', () => {
    const listed = [...text('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!).sort();
    expect(listed).toEqual(['https://northside.example/', ...LEGAL_PAGES.map((page) => `https://northside.example/${page.slug}/`)].sort());
  });
});
