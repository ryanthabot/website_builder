import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SITE } from '../../content/site';
import { need, readFolder, readMarkdownFile, type MarkdownFile } from '../../src/pages/read';
import { homePage } from '../../src/pages/home';
import { footerOf, headOf, headerOf, markdown, prose, renderPage, shown } from '../../src/pages/render';

/**
 * What Task 3.9 makes a page with (O.3 and O.5), as its end-to-end spec cannot read it: HTML written in a Markdown file
 * is shown as text and never becomes markup (issue #231, rule 6), a blank is a highlighted mark, the first lines of a
 * file are its details, and a page says what it is and where it lives.
 */

const NAV = [{ label: 'Prices', target: 'prices/' }];
const LEGAL = [{ label: 'Privacy policy', target: 'privacy/' }];
const AT = 'https://website-creator.example.workers.dev';
const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('markdown', () => {
  it('keeps the levels the source gives, which start at the second level, and its links', () => {
    const html = markdown('## A part\n\nA [link](prices/) and **strong** words.');
    expect(html).toContain('<h2>A part</h2>');
    expect(html).toContain('<a href="prices/">link</a>');
    expect(html).toContain('<strong>strong</strong>');
  });

  it('shows HTML written in the file as text, as a block and inside a line, and never as markup', () => {
    const html = markdown('<script>alert(1)</script>\n\nA <b>bold</b> word, an <img src=x onerror=alert(1)> and a [link](javascript:alert(1)).');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;bold&lt;/b&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toMatch(/<(script|b|img)\b/);
  });

  it('shows a blank as a highlighted mark, so nobody mistakes it for finished text', () => {
    expect(markdown('It costs [SAMPLE: the price] today.')).toBe('<p>It costs <mark class="pg-blank">[SAMPLE: the price]</mark> today.</p>\n');
  });

  it('sets a table in a box that scrolls and takes the keyboard', () => {
    const html = prose('| One | Two |\n| --- | --- |\n| a | b |');
    expect(html).toContain('<div class="pg-table" role="region" aria-label="Table" tabindex="0"><table>');
    expect(html).toContain('</table></div>');
  });
});

describe('the Markdown files of content/', () => {
  it('read the first lines as details and the rest as the body; a folder that is not there is empty; a file that starts with an underscore is skipped', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wc-read-'));
    made.push(dir);
    writeFileSync(join(dir, 'a.md'), '---\r\ntitle: "A page"\r\nnav: A\r\n---\r\n\r\n## One\r\n\r\nText.\r\n');
    writeFileSync(join(dir, '_template.md'), '---\r\ntitle: Template\r\n---\r\n');
    writeFileSync(join(dir, 'notes.txt'), 'not a page');
    expect(readMarkdownFile(join(dir, 'a.md'))).toEqual({ name: 'a', meta: { title: 'A page', nav: 'A' }, body: '## One\n\nText.' });
    expect(readFolder(dir).map((one) => one.name)).toEqual(['a']);
    expect(readFolder(join(dir, 'gone'))).toEqual([]);
    expect(() => readMarkdownFile(join(dir, 'notes.txt'))).toThrow('does not start with its details');
    const a: MarkdownFile = readMarkdownFile(join(dir, 'a.md'));
    expect(need(a, 'title')).toBe('A page');
    expect(() => need(a, 'description')).toThrow('a.md has no "description".');
  });
});

describe('the home page around the designer', () => {
  // Issue #298: the home page is one whole page that `renderPage` writes, with the designer's place in its main.
  const home = homePage(SITE, readMarkdownFile('content/home.md'), [], [], NAV, LEGAL);

  it('lists the newest posts where its Markdown says {{posts}}, each as a link with its date, under their own h2', () => {
    const posts = [
      { slug: 'a-post', title: 'A post', description: '', published: '2026-01-05', updated: '2026-01-05', author: 'A', tags: [], draft: false, body: '', folder: '' },
    ];
    const withPosts = homePage(SITE, readMarkdownFile('content/home.md'), [], posts, NAV, LEGAL);
    expect(withPosts).toContain('<h2 id="pg-posts-heading">From the blog</h2>');
    expect(withPosts).toContain('<h3 class="pg-post-title"><a href="blog/a-post/">A post</a></h3>');
    expect(withPosts).toContain('<time datetime="2026-01-05">5 January 2026</time>');
    expect(home).not.toContain('pg-posts-heading');
  });

  it('writes its files and its links from the root, as the designer’s code on this page asks for its own files', () => {
    expect(home).toContain('<link rel="stylesheet" href="/pages.css" />');
    expect(home).toContain('href="/fonts/fraunces/');
    expect(home).toContain(`<link rel="canonical" href="${AT}/" />`);
    expect(home).toContain('<a class="pg-wordmark" href="/">Website Creator</a>');
    expect(home).toContain('<a href="/prices/">Prices</a>');
    expect(home).toContain('<a class="ui-btn ui-btn-primary" href="#designer">Start designing</a>');
  });

  it('is one whole page: the skip link, the header, then one main that holds the opening, the designer’s place and the rest, then the footer, and every element closed', () => {
    expect(home.startsWith('<!doctype html>\n<html lang="en" data-theme="sunlit"')).toBe(true);
    expect(home.endsWith('</html>')).toBe(true);
    const order = ['class="ui-skip-link"', 'class="pg-header"', '<main id="main">', '<section class="pg-opening"', '<section class="pg-designer" id="designer"', '<div id="app"></div>', 'class="pg-after"', '</main>', 'class="pg-footer"'].map((mark) => home.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const opens = (text: string, tag: string): number => (text.match(new RegExp(`<${tag}\\b`, 'g')) ?? []).length;
    for (const tag of ['html', 'head', 'body', 'main', 'header', 'footer', 'section', 'div']) {
      expect(opens(home, tag), `<${tag}`).toBe(home.split(`</${tag}>`).length - 1);
    }
  });
});

describe('a page', () => {
  const input = { site: SITE, path: 'prices/', title: 'Prices', description: 'What a page costs.', body: '<p>The body.</p>', nav: NAV, legal: LEGAL };
  const html = renderPage(input);

  it('asks not to be listed before the owner launches, and stops after it', () => {
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(renderPage({ ...input, site: { ...SITE, launchReady: true } })).not.toContain('name="robots"');
  });

  it('says where it lives, what it is called and how to share it, in the theme and the colours of content/site.ts', () => {
    expect(html).toContain('<html lang="en" data-theme="sunlit" style="--bg:#fbfaf7;');
    expect(html).toContain('<title>Prices | Website Creator</title>');
    // The home page's title is its own alone.
    expect(renderPage({ ...input, path: '' })).toContain('<title>Prices</title>');
    expect(html).toContain(`<link rel="canonical" href="${AT}/prices/" />`);
    expect(html).toContain(`<meta property="og:url" content="${AT}/prices/" />`);
    expect(html).toContain(`<meta property="og:image" content="${AT}/og.jpg" />`);
    expect(headOf(input)).toContain('<meta name="description" content="What a page costs." />');
  });

  it('shows a blank as a highlighted mark wherever the content shows one outside its Markdown, as every blank in the Markdown is', () => {
    expect(shown('By [SAMPLE: the name] & co')).toBe('By <mark class="pg-blank">[SAMPLE: the name]</mark> &amp; co');
    expect(footerOf(SITE, '', NAV, LEGAL)).toContain('<mark class="pg-blank">[SAMPLE: the postal address, or the region]</mark>');
    expect(footerOf(SITE, '', NAV, LEGAL)).toContain('<mark class="pg-blank">[SAMPLE: the email address]</mark></a>');
  });

  it('writes its links relative to its own folder, and carries no banner when no tool is on', () => {
    expect(html).toContain('<link rel="stylesheet" href="../pages.css" />');
    expect(html).toContain('<a class="pg-wordmark" href="../">Website Creator</a>');
    expect(html).toContain('<a href="../prices/">Prices</a>');
    expect(html).toContain('<a href="../privacy/">Privacy policy</a>');
    expect(html).toContain('href="../#designer">Start designing</a>');
    expect(headerOf(SITE, 'prices/', NAV)).toContain('aria-label="Main"');
    expect(footerOf(SITE, '', NAV, LEGAL)).toContain('href="privacy/"');
    expect(html).not.toContain('ui-consent');
  });

  it('is put together in the kit\'s order: the skip link, the header, the main text, the footer', () => {
    const order = ['class="ui-skip-link"', 'class="pg-header"', '<main id="main"><p>The body.</p></main>', 'class="pg-footer"'].map((mark) => html.indexOf(mark));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
