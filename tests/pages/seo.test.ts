import { cpSync, existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSeo } from '../../src/pages/seo';
import { SITE } from '../../content/site';

const BAD = 'tests/fixtures/bad/seo';
const AS_BUILT = { launchReady: false };
const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A copy of the good pages, so one file can be given a fault. */
function copyOfGood(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wc-seo-'));
  cpSync(join(BAD, 'good'), dir, { recursive: true });
  made.push(dir);
  return dir;
}

/** The good pages with their home page replaced by one bad example. */
function withPage(file: string): string {
  const dir = copyOfGood();
  cpSync(join(BAD, file), join(dir, 'index.html'));
  return dir;
}

/** The good pages with their prices page replaced by one bad example. */
function withPricesPage(file: string): string {
  const dir = copyOfGood();
  cpSync(join(BAD, file), join(dir, 'prices', 'index.html'));
  return dir;
}

const rules = (dir: string, site: { launchReady: boolean } = AS_BUILT): string[] => checkSeo(dir, site).map((issue) => issue.rule);

describe('the search check', () => {
  it('passes a good set of pages', () => {
    expect(checkSeo(join(BAD, 'good'), AS_BUILT)).toEqual([]);
  });

  // Issue #298: the built site holds the shell of the private links and of the admin pages beside its pages, as app.html.
  // It is answered at /d/* and at /admin/*, never cached and never indexed, and it is no page of the site: a sitemap
  // lists it nowhere, and it has no title, description or heading of a page. The good set holds it, and nothing is
  // reported of it above. It is known by its name alone: the same file under another name is a page with every fault.
  it('reads app.html, the shell of the app’s pages, as no page, and any other .html file as a page', () => {
    expect(existsSync(join(BAD, 'good', 'app.html'))).toBe(true);
    const dir = copyOfGood();
    renameSync(join(dir, 'app.html'), join(dir, 'shell.html'));
    const found = rules(dir);
    for (const rule of ['title-length', 'description', 'one-h1', 'canonical', 'share-tags', 'sitemap']) expect(found, rule).toContain(rule);
  });

  // Each file is the good home page with one fault, so one rule speaks and no other does.
  it.each([
    ['two-h1.html', 'one-h1'],
    ['skipped-heading.html', 'heading-order'],
    ['long-title.html', 'title-length'],
    ['no-title.html', 'title'],
    ['no-description.html', 'description'],
    ['no-canonical.html', 'canonical'],
    ['no-share-image.html', 'share-tags'],
    ['bad-json.html', 'structured-data'],
    ['dead-link.html', 'internal-link'],
    ['link-no-anchor.html', 'internal-link'],
    ['image-without-size.html', 'image'],
    ['image-no-alt.html', 'image'],
    ['image-no-file.html', 'image'],
    ['no-words.html', 'words'],
    ['no-language.html', 'language'],
    ['no-noindex.html', 'noindex'],
  ])('reports %s, and nothing else', (file, rule) => {
    expect(rules(withPage(file))).toEqual([rule]);
  });

  it('reports a title and a description another page uses, and a link whose anchor is not on the page it leads to', () => {
    // The good prices page links to the designer's place on the home page, as the header of every page does: that link is followed to the home page.
    expect(rules(join(BAD, 'good'))).toEqual([]);
    for (const [file, rule] of [['duplicate-title.html', 'title-used'], ['used-description.html', 'description'], ['no-anchor-on-home.html', 'internal-link']] as const) {
      expect(rules(withPricesPage(file)), file).toContain(rule);
    }
  });

  it('reports a page the sitemap leaves out, and a sitemap address with no page', () => {
    const dir = copyOfGood();
    cpSync(join(BAD, 'sitemap-missing-page.xml'), join(dir, 'sitemap.xml'));
    expect(rules(dir)).toEqual(['sitemap']);
    cpSync(join(BAD, 'sitemap-extra-page.xml'), join(dir, 'sitemap.xml'));
    expect(rules(dir)).toEqual(['sitemap']);
  });

  it('before launch, reports a page that does not ask not to be listed, and a robots.txt that lets a search engine in', () => {
    // The good pages ask not to be listed and their robots.txt allows nothing: nothing is reported.
    expect(rules(join(BAD, 'good'), { launchReady: false })).toEqual([]);
    const dir = copyOfGood();
    cpSync(join(BAD, 'robots-allows.txt'), join(dir, 'robots.txt'));
    expect(rules(dir)).toEqual(['robots']);
  });

  it('after launch, reports every page that still asks not to be listed, and a robots.txt that allows nothing', () => {
    const found = checkSeo(join(BAD, 'good'), { launchReady: true });
    expect(found.map((issue) => `${issue.path} ${issue.rule}`).sort()).toEqual(['index.html noindex', 'prices/index.html noindex', 'privacy/index.html noindex', 'robots.txt robots']);
    // The robots.txt the build writes after launch keeps only the private pages out. After launch it is right, and
    // before launch it lets a search engine in.
    const dir = copyOfGood();
    cpSync(join(BAD, 'robots-after-launch.txt'), join(dir, 'robots.txt'));
    expect(rules(dir, { launchReady: true })).toEqual(['noindex', 'noindex', 'noindex']);
    expect(rules(dir, { launchReady: false })).toEqual(['robots']);
  });

  const built = 'dist/client';
  it.skipIf(!existsSync(join(built, 'index.html')))('passes the built builder site, or says NOT RUN', () => {
    // SITE is what the build read, so `launchReady` here is the same as in the pages.
    const issues = checkSeo(built, SITE);
    if (issues.length) console.warn(issues.map((i) => `${i.path}: ${i.rule}: ${i.detail}`).join('\n'));
    expect(issues).toEqual([]);
  });

  it.runIf(!existsSync(join(built, 'index.html')))('NOT RUN: the builder was not built', () => {
    console.warn('NOT RUN: the search check on the builder itself, because dist/client is missing. Run `npm run build` first.');
  });
});
