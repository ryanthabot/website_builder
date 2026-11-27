import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { LEGAL_PAGES, legalTitle } from '../../src/site/generator/legal';
import { projectInput, TEST_WEBP } from '../fixtures/input';
import { bytesOf, textOf, writeProject } from '../helpers/project';

const paths = (files: ProjectFile[]) => files.map((f) => f.path).sort();
const text = (files: ProjectFile[], path: string) => textOf(files.find((f) => f.path === path)!.data);
const size = (files: ProjectFile[], path: string) => bytesOf(files.find((f) => f.path === path)!.data);
const files = await generateProject(projectInput());
let dir = '';
beforeAll(() => { dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-project-')), files); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('generateProject', () => {
  it('gives the same design the same files every time', async () => {
    const again = await generateProject(projectInput());
    expect(paths(again)).toEqual(paths(files));
    for (const a of again) expect(Buffer.from(a.data).equals(Buffer.from(files.find((b) => b.path === a.path)!.data))).toBe(true);
  });

  it('writes exactly the files of Appendix G.1', () => {
    expect(paths(files)).toEqual([
      '.gitignore', 'HANDOFF.md', 'README.md', 'SETUP-GUIDE.md', 'check-site.mjs', 'site.config.js', 'wrangler.jsonc',
      'public/_headers', 'public/accessibility/index.html', 'public/cookies/index.html', 'public/favicon.svg', 'public/fonts/fraunces/LICENSE',
      'public/fonts/fraunces/fraunces-latin-wght-normal.woff2', 'public/fonts/inter/LICENSE',
      'public/fonts/inter/inter-latin-wght-normal.woff2', 'public/images/p-logo-0-avatar-160.webp',
      'public/images/p-photo-0-hero-phone-640.webp',
      'public/images/p-photo-0-hero-phone-750.webp', 'public/images/p-photo-0-hero-phone-960.webp',
      'public/images/p-photo-0-hero-tall-640.webp', 'public/images/p-photo-0-hero-tall-960.webp',
      'public/images/p-photo-0-hero-tall-1280.webp', 'public/index.html', 'public/privacy/index.html', 'public/robots.txt', 'public/script.js',
      'public/styles.css', 'public/sitemap.xml', 'public/terms/index.html', 'src/emails.js', 'src/index.js', 'src/inquiry.js',
    ].sort());
  });

  it('names the link-preview picture in the page, and ships it, only when one was drawn', async () => {
    const tags = [
      '<meta property="og:image" content="https://northside.example/og.jpg" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta property="og:image:alt" content="Northside Home Services" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    ];
    // A few bytes stand in for the picture the owner's browser draws.
    const drawn = await generateProject({ ...projectInput(), ogImage: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    expect(paths(drawn)).toContain('public/og.jpg');
    for (const tag of tags) expect(text(drawn, 'public/index.html')).toContain(tag);
    // No picture drawn: no file, and none of the tags.
    const bare = await generateProject(projectInput());
    expect(paths(bare)).not.toContain('public/og.jpg');
    for (const tag of tags) expect(text(bare, 'public/index.html')).not.toContain(tag);
  });

  it('writes what the visitor typed into the head of a page as text, never as markup', async () => {
    // The special wording (B.5) holds a double quote, "<b>" and "</script>" in every text, and so in the business
    // name: the title, the name of the site and the alt of the picture. Written as it was typed, a quote ends the
    // content of an attribute and what follows is markup. Each is written as an entity. (Appendix F.4)
    const escaped = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    /** The value of the content of a tag of the head, between its quotes. */
    const content = (html: string, attribute: string): string => {
      const found = new RegExp(`\\s${attribute} content="([^"]*)"`).exec(html);
      if (!found) throw new Error(`The head of the page does not hold ${attribute} content="…".`);
      return found[1]!;
    };
    /** A page of the download, and the typed values its head holds. A page with no picture has no alt. */
    type Head = { path: string; title: string; description: string; alt?: string };
    const input = projectInput('special');
    const { site } = input.content;
    // The check looked: the name holds the characters that end an attribute and open a tag.
    for (const character of ['"', '<b>', '</script>']) expect(site.businessName, character).toContain(character);
    // G.2 on this wording: no offer is named, and the name with the tagline is over 60 characters, so the title is
    // the name. The description is the hero's sentence, the first line that is 70 to 160 characters.
    const hero = input.design.sections.find((section) => section.type === 'hero')!;
    const sentence = (input.content.sections[hero.id] as { subheadline?: string }).subheadline!;
    expect(`${site.businessName} — ${site.tagline}`.length).toBeGreaterThan(60);
    expect(sentence.length).toBeGreaterThanOrEqual(70);
    expect(sentence.length).toBeLessThanOrEqual(160);
    // Task 1.15 adds the four legal pages to this list.
    const pages: Head[] = [{ path: 'public/index.html', title: site.businessName, description: sentence, alt: site.businessName }];
    // The legal pages of Task 1.15. Each has the typed name in its title, cut to 60 characters, in the name of its site and in the alt of its picture.
    pages.push(...LEGAL_PAGES.map((page) => ({ path: `public/${page.slug}/index.html`, title: legalTitle(page.title, site.businessName), description: page.description, alt: site.businessName })));
    // A few bytes stand in for the picture the owner's browser draws, so the alt of the picture is written.
    const special = await generateProject({ ...input, ogImage: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    for (const { path, title, description, alt } of pages) {
      const html = text(special, path);
      expect(html, `${path}: a tag a visitor typed`).not.toContain('<b>');
      // A "</script>" a visitor typed ends a script unless it is an entity, so the page would hold one more.
      expect(html.match(/<\/script>/g), `${path}: the scripts the page holds`).toHaveLength(text(files, path).match(/<\/script>/g)!.length);
      // The title is text between tags: it holds no "<", and each "<" and each quote of the value is an entity.
      const shown = /<title>([\s\S]*?)<\/title>/.exec(html)![1]!;
      expect(shown, `${path}: the title`).not.toContain('<');
      expect(shown, `${path}: the title`).toBe(escaped(title));
      // Each typed value of the head, with the attribute that holds it.
      const typed: [attribute: string, value: string][] = [
        ['name="description"', description],
        ['property="og:site_name"', site.businessName],
        ['property="og:title"', title],
        ['property="og:description"', description],
      ];
      if (alt) typed.push(['property="og:image:alt"', alt]);
      for (const [attribute, value] of typed) expect(content(html, attribute), `${path}: ${attribute}`).toBe(escaped(value));
      // Only a page that is given a picture names one.
      if (!alt) expect(html, `${path}: a picture`).not.toContain('og:image');
    }
  });

  it('uses a grey placeholder for a photo slot the client left empty', async () => {
    const bare = await generateProject({ ...projectInput('min'), renditions: [] });
    const images = paths(bare).filter((p) => p.startsWith('public/images/'));
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((p) => p.includes('placeholder-'))).toBe(true);
    for (const path of images) expect(bytesOf(bare.find((f) => f.path === path)!.data)).toBeGreaterThan(TEST_WEBP.byteLength);
  });

  it('names the Worker after the slug', () => {
    expect(text(files, 'wrangler.jsonc')).toContain('"name": "northside-home-services"');
  });

  it('sets the theme and the colours on the page', () => {
    const html = text(files, 'public/index.html');
    expect(html).toMatch(/<html lang="en" data-theme="sunlit" style="--bg:#[0-9a-f]{6}/);
    expect(text(files, 'public/styles.css')).toContain('[data-theme="sunlit"]');
  });

  it('ships only the layouts and interactions the design uses', () => {
    const css = text(files, 'public/styles.css');
    for (const id of ['s-header-1', 's-hero-1', 's-faq-1', 's-contact-1', 's-footer-1']) expect(css).toContain(`.${id}`);
    expect(css).not.toContain('.s-faq-2');
    const js = text(files, 'public/script.js');
    expect(js).toContain('[data-nav]');
    expect(js).toContain('[data-inquiry]');
    expect(js).not.toContain('[data-carousel]');
  });

  it('ships the theme’s two fonts with their licences', () => {
    const css = text(files, 'public/styles.css');
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('fonts/fraunces/fraunces-latin-wght-normal.woff2');
  });

  it('has one h1, working in-page links, alt text on every image and a label on every field', () => {
    const html = text(files, 'public/index.html');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).not.toMatch(/<img(?![^>]*\balt=)[^>]*>/);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) expect(ids.has(target!), target).toBe(true);
    for (const [, id] of html.matchAll(/<input[^>]*\sid="([^"]+)"/g)) expect(html).toContain(`for="${id}"`);
  });

  it('adds the js class with one inline script, and allows exactly that script in its security header', () => {
    const html = text(files, 'public/index.html');
    const inline = /<script>([^<]+)<\/script>/.exec(html)?.[1];
    expect(inline).toContain("classList.add('js')");
    expect(html.match(/<script>/g)).toHaveLength(1);
    const hash = createHash('sha256').update(inline!).digest('base64');
    expect(text(files, 'public/_headers')).toContain(`'sha256-${hash}'`);
  });

  it('leaves no blank of a template in any text file of the download', () => {
    // A blank nothing filled is a template shown to the world. Left in the security policy, "{{toolScriptOrigins}}" made
    // the one inline script the policy allows no source a browser can read. Every file is read but the fonts and the
    // photos, which are not text. The name between the braces may hold capitals: the kit's check reads lower case only.
    const textFiles = files.filter((f) => !/\.(webp|woff2|jpe?g|png)$/.test(f.path));
    // The reading looks at the two files that hold the security policy.
    expect(textFiles.map((f) => f.path)).toEqual(expect.arrayContaining(['public/_headers', 'src/index.js']));
    for (const file of textFiles) expect(textOf(file.data), file.path).not.toMatch(/\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/);
  });

  it('marks marketing lines that still show their example', async () => {
    expect(text(files, 'public/index.html')).toContain('data-sample');
    const own = await generateProject({ ...projectInput(), examples: undefined });
    expect(text(own, 'public/index.html')).not.toContain('data-sample');
  });

  it('puts the business details in site.config.js and marks the ones the client did not give', async () => {
    expect(text(files, 'site.config.js')).toContain('name: "Northside Home Services"');
    expect(text(files, 'site.config.js')).not.toContain('SAMPLE');
    expect(text(await generateProject(projectInput('min')), 'site.config.js')).toContain('SAMPLE');
  });

  it('writes what the visitor typed into site.config.js as text and never as code', async () => {
    // The special wording (B.5) holds, in each of its three text values, a double quote, a backslash, a line break,
    // a backtick and "${". The check looked:
    const { site } = projectInput('special').content;
    for (const value of [site.businessName, site.tagline, site.phone]) {
      for (const character of ['"', '\\', '\n', '`', '${']) expect(value, character).toContain(character);
    }
    // The email address is one address since #85, so the special wording leaves it alone. It is read back as typed too.
    const special = await generateProject(projectInput('special'));
    const config = text(special, 'site.config.js');
    expect(config).not.toContain('{{');
    // Loaded as the Worker loads it, the file gives back each value as it was typed.
    const folder = mkdtempSync(join(tmpdir(), 'wc-config-'));
    writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
    writeFileSync(join(folder, 'site.config.js'), config);
    const read = execFileSync(process.execPath, ['--input-type=module', '-e', 'const { default: config } = await import(process.argv[1]); console.log(JSON.stringify(config.business));', pathToFileURL(join(folder, 'site.config.js')).href], { encoding: 'utf8' });
    rmSync(folder, { recursive: true, force: true });
    expect(JSON.parse(read)).toMatchObject({ name: site.businessName, tagline: site.tagline, phone: site.phone, email: site.email });
  });

  it('names no bot check in any file, and writes no settings block into the home page', () => {
    // Every text file of the download, not only the Worker: the page, the policy, the guides and the settings.
    const textFiles = files.filter((f) => /\.(html|css|js|mjs|jsonc|md|txt|xml)$/.test(f.path) || f.path === 'public/_headers');
    expect(textFiles.length).toBeGreaterThanOrEqual(15);
    for (const file of textFiles) expect(textOf(file.data), file.path).not.toMatch(/turnstile|challenges\.cloudflare\.com/i);
    expect(text(files, 'public/index.html')).not.toContain('site-config');
  });

  it('writes the three guides from the handover details', () => {
    expect(text(files, 'HANDOFF.md')).toContain('Version 3');
    expect(text(files, 'HANDOFF.md')).toContain('Can the hero photo be on the left?');
    expect(text(files, 'README.md')).toContain('RESEND_API_KEY');
    expect(text(files, 'SETUP-GUIDE.md')).toContain('Cloudflare');
  });

  it('keeps the first screen of a phone within 300 KB and 15 requests', () => {
    const first = [
      'public/index.html', 'public/styles.css', 'public/script.js',
      'public/fonts/fraunces/fraunces-latin-wght-normal.woff2', 'public/fonts/inter/inter-latin-wght-normal.woff2',
      'public/images/p-photo-0-hero-phone-640.webp',
    ];
    expect(first.length).toBeLessThanOrEqual(15);
    expect(first.reduce((sum, path) => sum + size(files, path), 0)).toBeLessThanOrEqual(300 * 1024);
  });

  it('passes a syntax check on every script it ships, on the ordinary wording and on the special one', async () => {
    const modules = mkdtempSync(join(tmpdir(), 'wc-syntax-'));
    writeFileSync(join(modules, 'package.json'), '{"type":"module"}');
    // The special wording (B.5) holds a double quote, a backslash, a line break, a backtick, "${", "<b>" and
    // "</script>" in every text. A typed value written as it was typed is no script there.
    for (const project of [files, await generateProject(projectInput('special'))]) {
      for (const path of ['site.config.js', 'src/emails.js', 'src/index.js', 'src/inquiry.js']) {
        mkdirSync(dirname(join(modules, path)), { recursive: true });
        writeFileSync(join(modules, path), project.find((f) => f.path === path)!.data);
        execFileSync(process.execPath, ['--check', join(modules, path)]);
      }
    }
    execFileSync(process.execPath, ['--check', join(dir, 'check-site.mjs')]);
    execFileSync(process.execPath, ['--check', join(dir, 'public/script.js')]);
    rmSync(modules, { recursive: true, force: true });
  });

  it('holds a tool until the visitor says yes, and only then shows the banner', async () => {
    const on = await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] });
    const home = text(on, 'public/index.html');
    expect(home).toContain('<script type="text/plain" data-consent-tool="cloudflare" src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(home).toContain('data-consent');
    expect(text(on, 'public/script.js')).toContain('data-consent-tool');
    expect(text(on, 'public/_headers')).toContain(' https://static.cloudflareinsights.com;');
    expect(text(on, 'public/_headers')).toContain(' https://cloudflareinsights.com;');
    expect(text(on, 'public/cookies/index.html')).toContain('data-consent-always');
    const off = await generateProject(projectInput());
    expect(text(off, 'public/index.html')).not.toContain('data-consent');
    expect(text(off, 'public/script.js')).not.toContain('data-consent-tool');
    expect(text(off, 'public/_headers')).not.toContain('cloudflareinsights');
    expect(text(off, 'public/cookies/index.html')).toContain('sets no cookies');
  });

  it('refuses a tool that is not on the list', async () => {
    await expect(generateProject({ ...projectInput(), tools: [{ id: 'ga4', account: 'G-XXXX' }] })).rejects.toThrow(/not a tool/);
  });
});
