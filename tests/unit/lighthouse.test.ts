import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
 */

const SCRIPT = 'scripts/lighthouse.mjs';
type Category = 'performance' | 'accessibility' | 'best-practices' | 'seo';

/** The lines of a block of the plan, as the file it gives holds them. */
const text = (lines: string[]): string => `${lines.join('\n')}\n`;

/** One page as a run read it: its four scores, and for each category the audits that fail in it. */
interface Read {
  path: string;
  scores: Record<Category, number>;
  failed?: Partial<Record<Category, string[]>>;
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
    const home: Read = { ...onTheFloors('/'), scores: { ...FLOORS, seo: 69 }, failed: { seo: ['is-crawlable'] } };
    const out = judge(home).out;
    expect(out).toMatch(/the audit that fails is is-crawlable\. That is by design while launchReady is false/);
    // With another audit failing too, it is not said: something else is the matter.
    const both: Read = { ...home, failed: { seo: ['is-crawlable', 'document-title'] } };
    expect(judge(both).out).not.toMatch(/by design/);
  });

  it('a page that was not read is reported as not run, never as passed, and ends with 1', () => {
    const ran = judge(onTheFloors('/'), { path: '/blog/', notRun: 'the sitemap lists no post' });
    expect(ran.out).toContain('/blog/: NOT RUN: the sitemap lists no post');
    expect(ran.status).toBe(1);
  });
});
