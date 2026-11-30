import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { block, readPlan } from './plan-read';

/**
 * Issue #302. `scripts/lighthouse.mjs` runs Lighthouse on three public pages and fails under the scores the vision sets
 * ("Search and speed": on a phone, performance 95 or higher, and 100 for accessibility, best practices and search engine
 * optimisation). Lighthouse itself does not run in a test: it needs a browser and a built site, and the plan has it run by
 * hand before a release (plan.md O.9, Stage 5.2). So the script is run as a tool is run (`plan-tool.test.ts`), because a
 * test cannot import plain JavaScript from `scripts/`, and what is held is what it reads and how it judges:
 * - the pages: the home page, the first blog post the site's sitemap lists, and a legal page;
 * - the four floors, which this test holds on its own, from the vision;
 * - a score under a floor is reported, and the script ends with 1; on the floors themselves nothing is reported, and it ends with 0;
 * - the script is the block of O.9 of plan.md, line for line.
 *
 * Issue #316 (items 40, 42 and 43 of #245), each read with Lighthouse's answer replaced:
 * - the "by design" sentence for `is-crawlable` is printed only while the page itself asks not to be listed (`noindex`), which
 *   is while `launchReady` is false; once it no longer does, the same audit is a fault like any other;
 * - the time to first byte is printed beside the scores, in milliseconds;
 * - when nothing answers, the script names the address and the port it looked at, and says to start `npm run preview` first.
 */

const SCRIPT = 'scripts/lighthouse.mjs';
type Category = 'performance' | 'accessibility' | 'best-practices' | 'seo';

/** The lines of a block of the plan, as the file it gives holds them. */
const text = (lines: string[]): string => `${lines.join('\n')}\n`;

/** One page as a run read it: its four scores, the time to first byte, and for each category the audits that fail in it. */
interface Read {
  path: string;
  scores: Record<Category, number>;
  failed?: Partial<Record<Category, string[]>>;
  /** Whether the page itself asks not to be listed, read from its own `noindex`. Left out when the page could not be read for it. */
  noindex?: boolean;
  /** The time to first byte of the page's own document, in milliseconds. Left out when Lighthouse gave no number. */
  firstByteMs?: number;
}

/** The script, run once with these arguments and this on its input: what it printed, and how it ended. */
function run(args: string[], input = ''): { status: number | null; out: string; err: string } {
  const ran = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', input });
  return { status: ran.status, out: ran.stdout, err: ran.stderr };
}

/** The floors the vision sets. The script is read against them, not they from the script. */
const FLOORS: Record<Category, number> = { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 };

/** A page read on every floor. */
const onTheFloors = (path: string): Read => ({ path, scores: { ...FLOORS } });

/** A sitemap as the build writes it, for these paths. */
const sitemap = (...paths: string[]): string => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((path) => `  <url><loc>https://example.com${path}</loc></url>`).join('\n')}\n</urlset>\n`;

/** What `judge` makes of three pages read as given: the script's report and its exit. */
const judge = (...read: unknown[]): { status: number | null; out: string } => run(['judge'], JSON.stringify(read));

/** The home page with SEO under its floor for one audit, `is-crawlable`, the state of every public page before the launch. */
const notCrawlable = (path = '/'): Read => ({ ...onTheFloors(path), scores: { ...FLOORS, seo: 69 }, failed: { seo: ['is-crawlable'] } });

describe('scripts/lighthouse.mjs', () => {
  it('is the block of O.9 of plan.md, line for line', () => {
    expect(readFileSync(SCRIPT, 'utf8')).toBe(text(block(readPlan(), /^### O\.9 /, /^`scripts\/lighthouse\.mjs`:/).body));
  });

  it('reads the home page, a blog post and a legal page: the first post the site\'s sitemap lists', () => {
    const found = JSON.parse(run(['pages'], sitemap('/', '/prices/', '/blog/', '/blog/first-post/', '/blog/second-post/', '/privacy/', '/terms/')).out);
    expect(found).toEqual({ pages: ['/', '/blog/first-post/', '/privacy/'], notRun: [] });
  });

  it('with no post in the sitemap, reads the other two, and says that the blog post was not read', () => {
    const found = JSON.parse(run(['pages'], sitemap('/', '/blog/', '/privacy/')).out) as { pages: string[]; notRun: string[] };
    expect(found.pages).toEqual(['/', '/privacy/']);
    expect(found.notRun).toHaveLength(1);
    expect(found.notRun[0]).toMatch(/blog post/);
  });

  it('holds the four floors the vision sets', () => {
    expect(JSON.parse(run(['floors']).out)).toEqual(FLOORS);
  });

  it('on the floors themselves, reports nothing and ends with 0', () => {
    const ran = judge(onTheFloors('/'), onTheFloors('/blog/first-post/'), onTheFloors('/privacy/'));
    expect(ran.out).not.toMatch(/under its floor|NOT RUN/);
    expect(ran.status).toBe(0);
  });

  // Known-bad for each floor: the vision's floors are 95 and 100, so the score one under each is what must be reported.
  it.each<[string, Category, number]>([
    ['performance 94', 'performance', 94],
    ['accessibility 99', 'accessibility', 99],
    ['best practices 99', 'best-practices', 99],
    ['SEO 69', 'seo', 69],
  ])('reports %s under its floor, and ends with 1', (_name, category, score) => {
    const scores = { ...FLOORS, [category]: score };
    const home: Read = { path: '/', scores };
    const ran = judge(home, onTheFloors('/blog/first-post/'), onTheFloors('/privacy/'));
    expect(ran.out).toContain(`/: performance ${scores.performance}, accessibility ${scores.accessibility}, best-practices ${scores['best-practices']}, seo ${scores.seo}`);
    expect(ran.out).toMatch(new RegExp(`^ {2}/: ${category} ${score} is under its floor of ${FLOORS[category]}`, 'm'));
    // Only the home page is under a floor: the other two are not reported.
    expect(ran.out.match(/^ {2}/gm)).toHaveLength(1);
    expect(ran.status).toBe(1);
  });

  it('names the audits that keep a score under its floor, and nothing when none was read', () => {
    const home: Read = { ...onTheFloors('/'), scores: { ...FLOORS, seo: 66 }, failed: { seo: ['is-crawlable'] } };
    expect(judge(home).out).toMatch(/^ {2}\/: seo 66 is under its floor of 100: the audit that fails is is-crawlable\./m);
    const other: Read = { ...onTheFloors('/'), scores: { ...FLOORS, accessibility: 98 }, failed: { accessibility: ['heading-order', 'color-contrast'] } };
    expect(judge(other).out).toMatch(/^ {2}\/: accessibility 98 is under its floor of 100: the audits that fail are heading-order, color-contrast\./m);
    expect(judge({ ...onTheFloors('/'), scores: { ...FLOORS, performance: 90 } }).out).toMatch(/^ {2}\/: performance 90 is under its floor of 95\./m);
  });

  it('says that is-crawlable on its own is by design while launchReady is false, so it is not taken for a fault', () => {
    // Before the launch every public page asks not to be listed, which the run reads from the page itself.
    const home: Read = { ...notCrawlable(), noindex: true };
    const out = judge(home).out;
    expect(out).toMatch(/the audit that fails is is-crawlable\. That is by design while launchReady is false/);
    // With another audit failing too, it is not said: something else is the matter.
    const both: Read = { ...home, failed: { seo: ['is-crawlable', 'document-title'] } };
    expect(judge(both).out).not.toMatch(/by design/);
  });

  it('after the launch, the page no longer asks not to be listed: the same audit is a fault like any other, and nothing says by design', () => {
    const ran = judge({ ...notCrawlable(), noindex: false }, { ...notCrawlable('/privacy/'), noindex: false });
    expect(ran.out).toMatch(/^ {2}\/: seo 69 is under its floor of 100: the audit that fails is is-crawlable\.$/m);
    expect(ran.out).toMatch(/^ {2}\/privacy\/: seo 69 is under its floor of 100: the audit that fails is is-crawlable\.$/m);
    expect(ran.out).not.toMatch(/by design/);
    expect(ran.status).toBe(1);
  });

  it('a page that was not read for noindex is not called by design either: the fault is never waved away on a guess', () => {
    const ran = judge(notCrawlable());
    expect(ran.out).toMatch(/^ {2}\/: seo 69 is under its floor of 100: the audit that fails is is-crawlable\.$/m);
    expect(ran.out).not.toMatch(/by design/);
    expect(ran.status).toBe(1);
  });

  it('prints the time to first byte beside the scores, in whole milliseconds, and it changes no verdict', () => {
    // 2450 ms is a slow answer: the floors are the floors, and a slow first byte is not a floor.
    const ran = judge({ ...onTheFloors('/'), firstByteMs: 118.4 }, { ...onTheFloors('/privacy/'), firstByteMs: 2450 });
    expect(ran.out).toMatch(/^\/: performance 95, accessibility 100, best-practices 100, seo 100, time to first byte 118 ms$/m);
    expect(ran.out).toMatch(/^\/privacy\/: performance 95, accessibility 100, best-practices 100, seo 100, time to first byte 2450 ms$/m);
    expect(ran.out).not.toMatch(/under its floor|NOT RUN/);
    expect(ran.status).toBe(0);
  });

  it('with no number for the time to first byte, says so, and never leaves the line as if it had been read', () => {
    const ran = judge(onTheFloors('/'));
    expect(ran.out).toMatch(/^\/: performance 95, accessibility 100, best-practices 100, seo 100, time to first byte not read$/m);
    expect(ran.status).toBe(0);
  });

  it('when nothing answers, names the address and the port it looked at, and says to start the preview first', async () => {
    // A port that answered a moment ago and answers no longer, so nothing is listening where the script looks.
    const server = createServer();
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const port = (server.address() as AddressInfo).port;
    await new Promise<void>((done, failed) => server.close((error) => (error ? failed(error) : done())));
    const ran = run([`http://127.0.0.1:${port}`]);
    expect(ran.out).toBe('');
    expect(ran.err).toMatch(new RegExp(`^Nothing answered at http://127\\.0\\.0\\.1:${port} \\(port ${port}\\): start \`npm run preview\` first, or give a live address\\. \\([A-Z_]+\\)\\r?\\n$`));
    expect(ran.status).toBe(1);
  });

  it('a page that was not read is reported as not run, never as passed, and ends with 1', () => {
    const ran = judge(onTheFloors('/'), { path: '/blog/', notRun: 'the sitemap lists no post' });
    expect(ran.out).toContain('/blog/: NOT RUN: the sitemap lists no post');
    expect(ran.status).toBe(1);
  });
});
