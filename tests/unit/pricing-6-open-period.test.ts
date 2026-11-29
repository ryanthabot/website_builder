import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { layoutDocument } from '../sweep/sweep';
import { previewDocument } from '../../src/shared/preview/context';
import { generateProject, type GenerateInput } from '../../src/site/generator/project';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { THEMES } from '../../src/site/themes';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';

/**
 * Issue #299, item 8: on pricing-6 the plan the client marked is in the period that is open when the page loads.
 *
 * pricing-6 puts each period in a `<details>` of its own, all under one name, so that a browser opens one period at a time:
 * its row in Appendix L says "two buttons switch the prices between two periods". The layout wrote every period open and
 * left it to the browser to keep one. Chromium 159, the browser the sweep uses, keeps the first member of a group and takes
 * the `open` attribute off every other. So when the marked plan stood in any period but the first, a visitor did not see it:
 * with the fixture's wording the plan in the middle is the marked one, and its period was the second.
 *
 * So the page says which period is open: the one that holds the marked plan, and the first when the marked plan has no
 * period. The name stays, and the switch with it. This file reads it in Chromium on the sweep's page, in the preview and in a
 * download: one period is open when the page loads, and the marked plan is in it. The reading is given the page as main wrote
 * it, with every period open, which it must report.
 *
 * With the marked plan seen, one fault more showed under playful: the mark of its price reached over its name. The last block
 * reads that the mark reaches over nothing beside it.
 */

const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'pricing', type: 'pricing', layout: 6 }] };
type Plan = { period?: string; highlighted?: boolean };

const inputOf = (content: Content): GenerateInput => ({
  design,
  content,
  slug: 'northside-home-services',
  domain: 'https://northside.example',
  renditions: [],
  handoff: {
    libraryVersion: 'test',
    createdAt: '2026-11-24T12:00:00.000Z',
    version: 3,
    approvedAt: null,
    contact: { name: 'Jo Smith', email: 'jo@example.com' },
    conversation: [],
  },
  assets: { read: async (path) => new Uint8Array(readFileSync(path)) },
});

/** The default wording with periods given to its three plans, as a site has them: Monthly, Monthly and One-time. `askedFor` is the plan the client asked to highlight, or none. */
function site(askedFor?: number, periods = ['Monthly', 'Monthly', 'One-time']): Content {
  const content = buildFixtureContent(design, 'default');
  (content.sections.pricing as { plans: Plan[] }).plans.forEach((plan, at) => {
    plan.period = periods[at];
    plan.highlighted = at === askedFor;
  });
  return content;
}

/**
 * The pages pricing-6 is read on: the preview and the home page of a download. With a `size`, the sweep's page of the
 * fixture at that size as well: that page is written from the fixture and from nothing else.
 */
async function pagesOf(content: Content, size?: FixtureSize): Promise<Record<string, string>> {
  const files = await generateProject(inputOf(content));
  const pages: Record<string, string> = { 'the preview': previewDocument({ design, content }), 'a download': files[0]!.data as string };
  if (size) pages['the sweep\'s page'] = layoutDocument('pricing-6', 'sunlit', size);
  return pages;
}

let browser: Browser | undefined;
let page: Page | undefined;
let notStarted: string | undefined;

beforeAll(async () => {
  try {
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.setContent('<!doctype html><title>pricing-6</title>');
  } catch (error) {
    notStarted = error instanceof Error ? error.message : String(error);
  }
});

afterAll(async () => {
  await browser?.close();
});

/** What a page says once the browser opened it: its periods as the browser holds them, the name of the marked plan, and what is wrong. */
interface Opened {
  faults: string[];
  periods: { label: string; open: boolean; marked: boolean }[];
  marked: string;
}

/**
 * A page written into the browser in place of the one there, with no navigation, and read. Runs in the page. Empty `faults`
 * when one period is open and the marked plan is in it; a page with no period has nothing to open, and nothing to report.
 */
function written(html: string): Opened {
  document.open();
  document.write(html);
  document.close();
  const root = document.querySelector('[class^="s-pricing-6 "]')!;
  const periods = [...root.querySelectorAll<HTMLDetailsElement>('details.s-pricing-6-view')].map((one) => ({
    label: one.querySelector('.s-pricing-6-label')?.textContent?.trim() ?? '',
    open: one.open,
    marked: one.querySelector('.s-pricing-6-marked') !== null,
  }));
  const marked = root.querySelector('.s-pricing-6-marked .s-pricing-6-name')?.textContent?.trim() ?? '';
  const faults: string[] = [];
  const open = periods.filter((one) => one.open);
  // The layout is a switch: one period is open at a time, whichever browser reads the name.
  if (periods.length > 0 && open.length !== 1) faults.push(`${periods.length} periods stand on the page and ${open.length} are open when it loads; the layout opens one at a time`);
  for (const one of periods) {
    if (one.marked && !one.open) faults.push(`the marked plan is in the period "${one.label}", which is closed when the page loads`);
  }
  return { faults, periods, marked };
}

/** A page read in Chromium. A check that was not run is never a pass. */
async function read(html: string): Promise<Opened> {
  if (!page) throw new Error(`Not run: Chromium could not be started, so this check was not run. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim());
  return page.evaluate(written, html);
}

/** Every line of the reading for the pages given, each with the page it came from. */
async function faultsOn(pages: Record<string, string>): Promise<string[]> {
  const faults: string[] = [];
  for (const [where, html] of Object.entries(pages)) for (const line of (await read(html)).faults) faults.push(`${where}: ${line}`);
  return faults;
}

/** What a page says, in a line, so that a failure and a report can quote it. */
const said = (read: Opened): string =>
  `the plan "${read.marked}" is marked; the periods are ${read.periods.map((one) => `"${one.label}" ${one.open ? 'open' : 'closed'}${one.marked ? ', with the marked plan' : ''}`).join(', ')}`;

/** The periods of a page as it is written, before any browser reads it: the shared name and whether it is written open. */
const writtenControls = (html: string): { name: string; open: boolean }[] =>
  [...html.matchAll(/<details class="s-pricing-6-view" name="([^"]+)"( open)?>/g)].map((found) => ({ name: found[1]!, open: found[2] !== undefined }));

describe('pricing-6: the plan the client marked is in the period that is open when the page loads', () => {
  it('with the fixture at four sizes, on the sweep\'s page, in the preview and in a download', async () => {
    for (const size of ['default', 'long', 'many', 'min'] as FixtureSize[]) {
      const pages = await pagesOf(buildFixtureContent(design, size), size);
      expect(await faultsOn(pages), `${size}: on the sweep's page, ${said(await read(pages['the sweep\'s page']!))}`).toEqual([]);
    }
  });

  it('with two periods shared, as a site has them, and the client asking for the plan in the second period', async () => {
    const pages = await pagesOf(site(2));
    expect(said(await read(pages['a download']!))).toBe('the plan "Test plan name 2" is marked; the periods are "Monthly" closed, "One-time" open, with the marked plan');
    expect(await faultsOn(pages)).toEqual([]);
  });

  it('with the client asking for a plan in the first period', async () => {
    const pages = await pagesOf(site(0));
    expect(said(await read(pages['the preview']!))).toBe('the plan "Test plan name 0" is marked; the periods are "Monthly" open, with the marked plan, "One-time" closed');
    expect(await faultsOn(pages)).toEqual([]);
  });

  it('with no plan asked for: the plan in the middle is the marked one, and its period is open', async () => {
    const pages = await pagesOf(site());
    expect(said(await read(pages['the preview']!))).toBe('the plan "Test plan name 1" is marked; the periods are "Monthly" open, with the marked plan, "One-time" closed');
    expect(await faultsOn(pages)).toEqual([]);
  });

  it('with the marked plan having a period that is blank: it stands in the list, and the first period is the one open', async () => {
    for (const [where, html] of Object.entries(await pagesOf(site(1, ['Monthly', '   ', 'One-time'])))) {
      const opened = await read(html);
      expect(opened.faults, `${where}: ${said(opened)}`).toEqual([]);
      expect([opened.periods.map((one) => [one.label, one.open]), opened.marked], where).toEqual([[['Monthly', true], ['One-time', false]], 'Test plan name 1']);
    }
  });

  it('the page says which period is open: every period carries the shared name, and one of them the open attribute', async () => {
    // The page of the minimum has no period, and so no control; every other page has its periods. The sweep's page is read
    // with the fixture's wording only, as it is written from the fixture.
    const wordings: [Content, FixtureSize | undefined, boolean][] = [
      [buildFixtureContent(design, 'default'), 'default', true],
      [buildFixtureContent(design, 'min'), 'min', false],
      [site(2), undefined, true],
      [site(0), undefined, true],
      [site(1, ['Monthly', '   ', 'One-time']), undefined, true],
    ];
    for (const [content, size, hasPeriods] of wordings) {
      for (const [where, html] of Object.entries(await pagesOf(content, size))) {
        const controls = writtenControls(html);
        expect(controls.length > 0, where).toBe(hasPeriods);
        if (!hasPeriods) continue;
        expect(new Set(controls.map((one) => one.name)).size, where).toBe(1);
        expect(controls.filter((one) => one.open).length, where).toBe(1);
      }
    }
  });
});

describe('the reading says a page where the marked plan is not seen', () => {
  it('reports the page as main wrote it, with every period open: Chromium keeps the first and shuts the others', async () => {
    const download = (await pagesOf(site(2)))['a download']!;
    expect((await read(download)).faults).toEqual([]);
    expect(writtenControls(download).map((one) => one.open)).toEqual([false, true]);
    // The page as main wrote it: the open attribute on every period of the group.
    const before = download.replace(/<details class="s-pricing-6-view" name="([^"]+)">/g, '<details class="s-pricing-6-view" name="$1" open>');
    expect(before).not.toBe(download);
    expect(writtenControls(before).map((one) => one.open)).toEqual([true, true]);
    const opened = await read(before);
    expect([opened.periods.map((one) => [one.label, one.open]), opened.marked]).toEqual([[['Monthly', true], ['One-time', false]], 'Test plan name 2']);
    expect(opened.faults).toEqual(['the marked plan is in the period "One-time", which is closed when the page loads']);
  });

  it('reports a page where no period is open, and one where two are', async () => {
    const download = (await pagesOf(site(2)))['a download']!;
    const shut = download.replace(/<details class="s-pricing-6-view" name="([^"]+)" open>/g, '<details class="s-pricing-6-view" name="$1">');
    expect(writtenControls(shut).map((one) => one.open)).toEqual([false, false]);
    const readShut = await read(shut);
    expect(new Set(readShut.faults)).toEqual(
      new Set(['2 periods stand on the page and 0 are open when it loads; the layout opens one at a time', 'the marked plan is in the period "One-time", which is closed when the page loads']),
    );
    // Each period under a name of its own is no group: the browser opens every period the page says is open, and two stand open.
    let at = 0;
    const both = download.replace(/<details class="s-pricing-6-view" name="[^"]+"( open)?>/g, (found) => found.replace(/ name="[^"]+"( open)?>$/, ` name="period-${at++}" open>`));
    expect(writtenControls(both).map((one) => [one.name, one.open])).toEqual([['period-0', true], ['period-1', true]]);
    const readBoth = await read(both);
    expect(readBoth.periods.map((one) => one.open)).toEqual([true, true]);
    expect(readBoth.faults).toEqual(['2 periods stand on the page and 2 are open when it loads; the layout opens one at a time']);
  });
});

/**
 * The mark of the marked price reaches over nothing beside it.
 *
 * With the marked plan in the period that is open, the sweep reads it, and under playful at 1280px it found the name of the
 * plan covered: the mark was an inline mark, which is drawn over the taller stand of a display font's words (Baloo 2 stands
 * 1.59em for a line of 1.1) and over the room beside it, and so 10px over the name above it and 9px over the line under
 * it. The mark is now a box of its own, the line of the words and the room. This is read on the sweep's page, with the
 * theme's fonts, under every theme at 390px and at 1280px. `before` stands in for the stylesheet as main had it.
 */
const MIME: Record<string, string> = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', webp: 'image/webp' };
let before: ((html: string) => string) | undefined;

/** What the mark of the marked price reaches over. Runs in the page. Empty when it reaches over nothing. */
function reached(): string[] {
  const plan = document.querySelector('.s-pricing-6-marked');
  if (!plan) return ['no plan is marked on the page'];
  const mark = plan.querySelector('.s-pricing-6-amount')!.getBoundingClientRect();
  const out: string[] = [];
  const beside: [string, string][] = [['.s-pricing-6-name', 'the name of the plan'], ['.s-pricing-6-line', 'the line under it'], ['.s-pricing-6-list', 'what the plan includes'], ['.s-pricing-6-btn', 'its button']];
  for (const [selector, what] of beside) {
    const el = plan.querySelector(selector);
    if (!el) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const over = mark.bottom > box.top + 0.5 && mark.top < box.bottom - 0.5 && mark.right > box.left + 0.5 && mark.left < box.right - 0.5;
    if (over) out.push(`the mark of the price (${Math.round(mark.top)}px to ${Math.round(mark.bottom)}px) reaches over ${what} (${Math.round(box.top)}px to ${Math.round(box.bottom)}px)`);
  }
  return out;
}

/** The sweep's page of pricing-6 under a theme, served as the sweep serves it, with the theme's fonts, and read. */
async function reachOf(theme: string, width: number): Promise<string[]> {
  if (!page) throw new Error(`Not run: Chromium could not be started, so this check was not run. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim());
  await page.setViewportSize({ width, height: 2600 });
  await page.goto(`http://site.test/pricing-6/${theme}/default.html`);
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(reached);
}

describe('the mark of the marked price reaches over nothing beside it', () => {
  beforeAll(async () => {
    await page?.route('http://site.test/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\//, '');
      // The fonts, the placeholders and the favicon of the sweep's page, from the folder a download ships them from.
      if (existsSync(join('public', path))) return route.fulfill({ status: 200, contentType: MIME[path.split('.').pop() ?? ''] ?? 'application/octet-stream', body: readFileSync(join('public', path)) });
      const asked = /^pricing-6\/([a-z-]+)\/default\.html$/.exec(path);
      if (asked) return route.fulfill({ contentType: MIME.html!, body: (before ?? ((html: string) => html))(layoutDocument('pricing-6', asked[1]!, 'default')) });
      return route.fulfill({ status: 404, body: 'Not found' });
    });
  });

  it('under every theme, at 390px and at 1280px, on the sweep\'s page', async () => {
    for (const theme of THEMES) {
      for (const width of [390, 1280]) expect(await reachOf(theme.id, width), `${theme.id} at ${width}px`).toEqual([]);
    }
  });

  it('reports the stylesheet as main had it: under playful the mark reached over the name of the plan and the line under it', async () => {
    expect(await reachOf('playful', 1280)).toEqual([]);
    // The mark as an inline mark: the box of its own taken out of the rule.
    before = (html) => html.replace(/(\.s-pricing-6-marked \.s-pricing-6-amount \{\r?\n) {2}display: inline-block;\r?\n/, '$1');
    try {
      expect(before(layoutDocument('pricing-6', 'playful', 'default'))).not.toBe(layoutDocument('pricing-6', 'playful', 'default'));
      const faults = await reachOf('playful', 1280);
      expect(faults.length).toBeGreaterThan(0);
      for (const line of faults) expect(line).toMatch(/^the mark of the price \(\d+px to \d+px\) reaches over (the name of the plan|the line under it) \(\d+px to \d+px\)$/);
      // The name and the line were each reported.
      expect(faults.some((line) => line.includes('the name of the plan'))).toBe(true);
      expect(faults.some((line) => line.includes('the line under it'))).toBe(true);
    } finally {
      before = undefined;
    }
  });
});
