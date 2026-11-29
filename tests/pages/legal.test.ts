import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BANNER_TEXT, heldScripts } from '../../src/site/consent/banner';
import { CONSENT_TOOLS } from '../../src/site/consent/tools';
import { type Post } from '../../src/pages/blog';
import { blogListPage, content, legalPageOf, pageOf, postPage } from '../../src/pages/build';
import { homePage } from '../../src/pages/home';
import { COOKIE_TEXT, cookieTable, cookieTableHtml } from '../../src/pages/cookies';
import { checkLegalPages, fillTokens, legalBody, legalInOrder, LEGAL_POINTS } from '../../src/pages/legal';
import { type PageInput, renderPage } from '../../src/pages/render';
import { type MarkdownFile, readMarkdownFile } from '../../src/pages/read';
import { appShell } from '../../src/pages/shell';
import { SERVER_COOKIES } from '../../src/shared/cookies';
import { SITE } from '../../content/site';

const PAGES = ['privacy', 'terms', 'service-agreement', 'cookies', 'accessibility'];
const legal = (name: string) => readFileSync(`content/legal/${name}.md`, 'utf8');
const cloudflare = { ...CONSENT_TOOLS.cloudflare!, account: 'abc123' };
const blanks = (folder: string) => spawnSync(process.execPath, ['scripts/check-blanks.mjs', folder], { encoding: 'utf8' });

describe("the owner's legal pages", () => {
  it('has the five pages, each with a title, a description and the day it was last changed', () => {
    for (const name of PAGES) {
      const text = legal(name);
      expect(text, name).toMatch(/^title: .{10,70}$/m);
      expect(text, name).toMatch(/^updated: \d{4}-\d{2}-\d{2}$/m);
      expect(text, name).toMatch(/^description: .{70,160}$/m);
    }
  });

  it('names every point of its checklist, and only those', () => {
    expect(Object.keys(LEGAL_POINTS).sort()).toEqual([...PAGES].sort());
    for (const name of PAGES) {
      const covered = /<!-- covers: ([\s\S]*?) -->/.exec(legal(name))?.[1]!.split(',').map((point) => point.trim()) ?? [];
      expect(covered, name).toEqual(LEGAL_POINTS[name as keyof typeof LEGAL_POINTS]);
    }
  });

  it('uses only details that content/site.ts has', () => {
    for (const name of PAGES) {
      for (const [, token] of legal(name).matchAll(/\{\{(\w+)\}\}/g)) expect(Object.keys(SITE), `${name}: ${token}`).toContain(token!);
    }
  });

  it('the blank check lists every blank, and fails while one remains', () => {
    expect(blanks('tests/fixtures/legal/clean').status).toBe(0);
    const dirty = blanks('tests/fixtures/legal/with-blanks');
    expect(dirty.status).toBe(1);
    expect(dirty.stdout).toContain('2 blanks');
  });

  it('writes the cookie table from the two lists, so it cannot drift', () => {
    const names = (tools: PageInput['tools']) => cookieTableHtml(cookieTable({ tools })).match(/<code>([^<]+)<\/code>/g)!.map((cell) => cell.slice(6, -7));
    expect(names([])).toEqual(['__Host-wc_session']);
    expect(names([cloudflare])).toEqual(['consent', '__Host-wc_session']);
    expect(SERVER_COOKIES.map((cookie) => cookie.name)).toEqual(['__Host-wc_session']);
  });

  it('puts the cookie banner on a page only when a tool is on, and keeps it open on the Cookie policy page', () => {
    const page = (path: string, tools: PageInput['tools']) =>
      renderPage({ site: SITE, path, title: 'Privacy policy', description: 'How this website handles what you type into it, who carries it, and how to ask for it to be removed.', body: '<p>Text.</p>', tools });
    expect(page('privacy/', [])).not.toContain('data-consent');
    expect(page('privacy/', [cloudflare])).toContain(' data-consent role="region"');
    expect(page('privacy/', [cloudflare])).toMatch(/tabindex="-1" hidden>/);
    expect(page('cookies/', [cloudflare])).toContain('data-consent-always');
  });
});

/**
 * What the build makes of the five pages (Task 3.11, after the plan's block): the service that carries what the builder
 * stores, named as issue #256 asks; a token content/site.ts does not have; the covers comment taken off; each point a
 * heading to jump to; the table written in place; and the banner on every page the build writes.
 */
describe('what the build makes of them', () => {
  const { pages, legal: onDisk, nav, legalLinks } = content();
  const file = (name: string) => onDisk.find((page) => page.name === name)!;
  const made = (name: string, tools: PageInput['tools'] = []) => legalPageOf(SITE, file(name), nav, legalLinks, tools);
  /** A page of content/ as the build writes it: a legal page through `legalPageOf`, and any other through `pageOf`. */
  const htmlOf = (page: MarkdownFile, tools: PageInput['tools'] = []): string =>
    page.name in LEGAL_POINTS ? legalPageOf(SITE, page, nav, legalLinks, tools) : pageOf(SITE, page, nav, legalLinks, tools);
  /** A post, for the pages the blog makes of one. */
  const post: Post = { slug: 'a-post', title: 'A post', description: '', published: '2026-01-05', updated: '2026-01-05', author: 'A', tags: [], draft: false, body: '', folder: '' };
  const cookieNames = (html: string): string[] => [...html.matchAll(/<code>([^<]+)<\/code>/g)].map((match) => match[1]!);
  const headings = (html: string): string[] => [...html.matchAll(/<h2 id="([^"]+)">/g)].map((match) => match[1]!);

  it('names Cloudflare and Resend as the two that carry what the builder stores, and no other service', () => {
    const carried = legal('privacy').split('## Who carries it')[1]!.split('\n## ')[0]!;
    expect(carried.match(/\*\*[^*]+\.\*\*/g)).toEqual(['**Cloudflare.**', '**Resend.**']);
    expect(carried).toContain('D1');
    expect(carried).toContain('R2');
  });

  it('stops on a token that content/site.ts does not have, and fills the ones it has', () => {
    expect(fillTokens('Run by {{businessName}}. Write to {{contactEmail}}.', SITE)).toBe('Run by [SAMPLE: the name of the business]. Write to [SAMPLE: the email address].');
    expect(() => fillTokens('Run by {{legalName}}.', SITE)).toThrow('"{{legalName}}"');
    const privacy = file('privacy');
    expect(() => legalBody({ ...privacy, body: privacy.body.replace('{{businessName}}', '{{legalName}}') }, SITE)).toThrow('content/legal/privacy.md asks for "{{legalName}}"');
    expect(() => legalBody({ ...privacy, body: privacy.body.replace('{{businessName}}', '{{launchReady}}') }, SITE)).toThrow('content/legal/privacy.md asks for "{{launchReady}}"');
  });

  it('takes the covers comment off, gives each point a heading of its own to jump to, and says when the page was last changed', () => {
    for (const name of PAGES) {
      const html = made(name);
      expect(html, name).not.toContain('covers:');
      expect(headings(html), name).toEqual(LEGAL_POINTS[name as keyof typeof LEGAL_POINTS]);
      expect(html, name).toMatch(/<p class="pg-updated">Last updated on <time datetime="\d{4}-\d{2}-\d{2}">[^<]+<\/time>\.<\/p>/);
    }
    // A blank is a highlighted mark, as it is everywhere.
    expect(made('privacy')).toContain('<mark class="pg-blank">[SAMPLE: for how long, and until what event]</mark>');
  });

  it('stops when a page does not open with its points, has a heading for no point, or has a point with no heading', () => {
    const privacy = file('privacy');
    const wrong = (body: string) => (): string => legalBody({ ...privacy, body }, SITE);
    expect(wrong(privacy.body.replace('<!-- covers: who-we-are,', '<!-- covers: who-are,'))).toThrow('content/legal/privacy.md must open with <!-- covers: who-we-are,');
    expect(wrong(`${privacy.body}\n\n## One heading too many\n\nText.`)).toThrow('a heading with no point of its list: "One heading too many"');
    expect(wrong(privacy.body.replace('## Contact', 'Contact'))).toThrow('names 12 points in its first line and has 11 second-level headings');
  });

  it('stops when one of the five pages is not there, when a day is not a day, and when the table has no place', () => {
    expect(() => checkLegalPages(onDisk)).not.toThrow();
    expect(() => checkLegalPages(onDisk.filter((page) => page.name !== 'accessibility'))).toThrow('content/legal/accessibility.md is not there');
    const cookies = file('cookies');
    expect(() => legalBody({ ...cookies, meta: { ...cookies.meta, updated: 'yesterday' } }, SITE)).toThrow('"updated" must be a day');
    expect(() => legalBody({ ...cookies, body: cookies.body.replace('<!-- cookies:table -->', '') }, SITE)).toThrow('must hold <!-- cookies:table --> once');
    expect(() => legalBody({ ...cookies, body: cookies.body.replace('## Every cookie', '<!-- cookies:table -->\n\n## Every cookie') }, SITE)).toThrow('must hold <!-- cookies:table --> once');
    expect(() => legalBody({ ...file('privacy'), body: `${file('privacy').body}\n\n<!-- cookies:table -->` }, SITE)).toThrow('Only content/legal/cookies.md does');
  });

  it('lists the five in the footer in the order of LEGAL_POINTS, each by name', () => {
    expect(legalInOrder(onDisk).map((page) => page.name)).toEqual(Object.keys(LEGAL_POINTS));
    expect(legalLinks).toEqual([
      { label: 'Privacy policy', target: 'privacy/' },
      { label: 'Terms of use', target: 'terms/' },
      { label: 'Service agreement', target: 'service-agreement/' },
      { label: 'Cookie policy', target: 'cookies/' },
      { label: 'Accessibility statement', target: 'accessibility/' },
    ]);
    for (const page of [...pages, ...onDisk]) {
      for (const link of legalLinks) expect(htmlOf(page), `${page.name}: ${link.label}`).toContain(`<a href="../${link.target}">${link.label}</a>`);
    }
  });

  it("with no tool on, the Cookie policy holds only the administrator's cookie and says a visitor gets none", () => {
    const off = made('cookies');
    expect(cookieNames(off)).toEqual(['__Host-wc_session']);
    expect(off).toContain(COOKIE_TEXT.none);
    expect(off).not.toContain('cookies:table');
    expect(off).not.toContain('data-consent');
    // The table sits in the box that scrolls inside the column and takes the keyboard, under the same caption and four columns as a client site's.
    expect(off).toMatch(/<p>No statistics tool is switched on[^<]*<\/p>\n<div class="pg-table" role="region" aria-label="Table" tabindex="0">\n<table class="pg-table-stacked" role="table">\n {2}<caption>Cookies this website sets<\/caption>/);
    for (const heading of ['Cookie', 'What it is for', 'Kind', 'How long it lasts']) expect(off).toContain(`<th scope="col" role="columnheader">${heading}</th>`);
    // Each cell carries the name of its column, which a phone shows above its value.
    expect(off).toMatch(
      new RegExp(
        `<tr role="row"><td role="cell"><span class="pg-cell-name">Cookie</span><code>__Host-wc_session</code></td><td role="cell"><span class="pg-cell-name">What it is for</span>[^<]+</td><td role="cell"><span class="pg-cell-name">Kind</span>[^<]+</td><td role="cell"><span class="pg-cell-name">How long it lasts</span>${SERVER_COOKIES[0]!.lasts}</td></tr>`,
      ),
    );
  });

  it('with a tool on, the Cookie policy names the consent cookie and the tool, and the banner stands open at the end', () => {
    const on = made('cookies', [cloudflare]);
    expect(cookieNames(on)).toEqual(['consent', '__Host-wc_session']);
    expect(on).toContain('<span class="pg-cell-name">Cookie</span>none (Cloudflare Web Analytics)</td>');
    expect(on).toContain(BANNER_TEXT.sentence(['Cloudflare Web Analytics']));
    expect(on).not.toContain(COOKIE_TEXT.none);
    expect(on).not.toMatch(/<div class="ui-consent[^>]*tabindex="-1" hidden>/);
    expect(on.indexOf('data-consent-always')).toBeGreaterThan(on.indexOf('id="contact"'));
    expect(on).toContain('<script defer src="../consent.js"></script>');
  });

  it('puts the banner on every page the build writes when a tool is on, and on none when no tool is', () => {
    const every = (tools: PageInput['tools']): string[] => [
      ...[...pages, ...onDisk].map((page) => htmlOf(page, tools)),
      blogListPage(SITE, [], nav, legalLinks, tools),
      postPage(SITE, post, [], nav, legalLinks, tools),
    ];
    expect(every([]).every((html) => !html.includes('data-consent'))).toBe(true);
    for (const html of every([cloudflare])) {
      expect(html).toMatch(/ data-consent(?: data-consent-always)? role="region"/);
      expect(html).toMatch(/consent\.js"><\/script>/);
    }
    expect(postPage(SITE, post, [], nav, legalLinks, [cloudflare])).toContain('<a href="../../cookies/">Cookie policy</a>');
  });

  it("holds each tool in every page that asks for it, by the library's own path, and never in the shell of the app's pages", () => {
    // The library's script loads a tool only from a held script (M.3): the page holds what `heldScripts` writes, and no copy of it.
    expect(made('privacy', [cloudflare])).toContain(heldScripts([cloudflare]));
    expect(heldScripts([cloudflare])).toContain('type="text/plain" data-consent-tool="cloudflare" src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(heldScripts([cloudflare])).toContain('data-cf-beacon="{&quot;token&quot;: &quot;abc123&quot;}"');
    for (const html of [pageOf(SITE, pages[0]!, nav, legalLinks, [cloudflare]), blogListPage(SITE, [], nav, legalLinks, [cloudflare]), postPage(SITE, post, [], nav, legalLinks, [cloudflare])]) {
      expect(html).toContain(heldScripts([cloudflare]));
    }
    // Held last in the body, after the footer and before the consent script, as a client site's generator puts it (F.4).
    expect(made('privacy', [cloudflare])).toMatch(new RegExp(`</footer>${heldScripts([cloudflare])}<script defer src="\\.\\./consent\\.js"></script></body>`));
    // With no tool on, nothing is held.
    expect(made('privacy')).not.toContain('data-consent-tool');
    // The home page is a page like the others (issue #298): with a tool on it holds it too, from the root, and with none it holds nothing.
    const home = readMarkdownFile('content/home.md');
    const homeWithTool = homePage({ ...SITE, tools: [{ id: 'cloudflare', account: 'abc123' }] }, home, [], [], nav, legalLinks, [cloudflare]);
    expect(homeWithTool).toContain(heldScripts([cloudflare]));
    expect(homeWithTool).toMatch(new RegExp(`</footer>${heldScripts([cloudflare])}<script defer src="/consent\\.js"></script></body>`));
    expect(homePage(SITE, home, [], [], nav, legalLinks)).not.toContain('data-consent-tool');
    // The shell of the private links and of the admin pages takes no tools: it holds none, whatever content/site.ts switches on.
    const shell = appShell({ ...SITE, tools: [{ id: 'cloudflare', account: 'abc123' }] });
    expect(shell).toBe(appShell(SITE));
    for (const mark of ['data-consent-tool', 'data-consent', 'consent.js']) expect(shell).not.toContain(mark);
  });
});
