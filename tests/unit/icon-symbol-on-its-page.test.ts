import { readFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from '@playwright/test';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAYOUTS, layoutDocument } from '../sweep/sweep';
import { previewDocument } from '../../src/shared/preview/context';
import { generateProject, type GenerateInput } from '../../src/site/generator/project';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';
import { SECTION_RULES } from '../../src/site/spec/schema';
import { STARTERS } from '../../src/site/starters';
import { ICON_NAMES } from '../../src/site/icons';
import { Icon } from '../../src/site/parts';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';

/**
 * Issue #299, item 6: every icon a layout draws has its symbol on its page.
 *
 * A layout draws an icon as `<use href="#i-name">`, and the page holds each drawing once, as a `<symbol>` in the one
 * sprite it carries. The set a page carries is read from what the layout drew: in the preview (shared/preview/context.ts),
 * in a download (generator/project.ts and generator/legal/pages.ts) and on the sweep's page (sweep.ts). An icon whose symbol
 * is not in that set draws nothing: the card that holds it stands with an empty tile. The layouts that draw the icon the
 * client chose (features, process, trust) name what the content says, and `validateContent` asks of an icon only that it is
 * a string. So a name the library does not hold reached `<use>` as it was, and features-1, 4, 5, 7, 9 and 10 and process-8
 * drew nothing where the icon stands, in the preview and in a download alike.
 *
 * This file reads it in Chromium, the browser the sweep uses. For every layout it walks the names the layout can draw:
 * its own, with the fixture at three sizes; every icon there is where the client chooses one; and a name the library does
 * not hold. Each page is read twice over: every `<use>` names a `<symbol>` the page holds, and a copy of it, drawn where the
 * page shows it, has a box (a `<use>` that names nothing has an empty box).
 *
 * Each reading is given a page it must report: a symbol taken out of the set the page carries, and a `<use>` renamed to a
 * name the page does not hold.
 */

const SIZES: FixtureSize[] = ['default', 'min', 'many'];
/** Names that pass `validateContent` as an icon and that the library does not hold: one in another case, one in the shape of a name, and one with a space. */
const NOT_AN_ICON = ['Camera', 'camera-roll', 'star '];

const designOf = (key: string): Design => {
  const mod = LAYOUTS.get(key)!;
  return { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
};

const inputOf = (design: Design, content: Content, examples?: Content): GenerateInput => ({
  design,
  content,
  examples,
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

/** Whether a layout of this section type draws the icon the client chose. */
const takesTheClientsIcon = (type: string): boolean => SECTION_RULES[type as keyof typeof SECTION_RULES].fields.some((rule) => rule.type === 'icon');

/** The content with every icon the client chose set to `name`, in every list the type has. The rest is as the fixture wrote it. */
function withIcons(design: Design, size: FixtureSize, name: string): Content {
  const content = buildFixtureContent(design, size);
  for (const section of Object.values(content.sections) as Record<string, unknown>[]) {
    for (const list of ['items', 'steps', 'badges']) {
      for (const item of (section[list] as Record<string, unknown>[] | undefined) ?? []) if ('icon' in item) item.icon = name;
    }
  }
  return content;
}

/**
 * The pages a layout is read on: the sweep's page and the preview. With a download, the home page of one as well, and
 * (for `all`) its Cookie policy, which stands a folder down and draws the header and the footer of the design.
 */
async function pagesOf(key: string, content: Content, size: FixtureSize, download: 'none' | 'home' | 'all' = 'all'): Promise<Record<string, string>> {
  const design = designOf(key);
  const pages: Record<string, string> = { sweep: layoutDocument(key, 'sunlit', size), preview: previewDocument({ design, content }) };
  if (download === 'none') return pages;
  for (const file of await generateProject(inputOf(design, content))) {
    if (file.path === 'public/index.html' || (download === 'all' && file.path === 'public/cookies/index.html')) pages[`download ${file.path}`] = file.data as string;
  }
  return pages;
}

let browser: Browser | undefined;
let page: Page | undefined;
let notStarted: string | undefined;

beforeAll(async () => {
  try {
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.setContent('<!doctype html><title>Icons</title>');
  } catch (error) {
    notStarted = error instanceof Error ? error.message : String(error);
  }
});

afterAll(async () => {
  await browser?.close();
});

/**
 * A page written into the browser in place of the one there, with no navigation, and read: one line per `<use>` that does
 * not name a symbol the page holds and draw it. Empty when every icon is drawn. Runs in the page. A `<use>` is drawn in a
 * copy, on an `<svg>` the page shows (off screen): an icon inside a shut menu has no box of its own on the page, and a
 * `<use>` that names nothing has an empty box wherever it stands.
 */
function written(html: string): string[] {
  document.open();
  document.write(html);
  document.close();
  const ns = 'http://www.w3.org/2000/svg';
  const probe = document.createElementNS(ns, 'svg');
  probe.setAttribute('viewBox', '0 0 24 24');
  probe.style.cssText = 'position:fixed;left:-1000px;top:0;width:24px;height:24px';
  document.body.appendChild(probe);
  const out: string[] = [];
  for (const use of document.querySelectorAll('use')) {
    const href = use.getAttribute('href') ?? '';
    const symbol = document.getElementById(href.slice(1));
    const where = use.parentElement?.getAttribute('class') || use.parentElement?.tagName.toLowerCase() || 'use';
    const copy = document.createElementNS(ns, 'use');
    copy.setAttribute('href', href);
    probe.appendChild(copy);
    const box = copy.getBBox();
    copy.remove();
    if (!symbol || symbol.tagName.toLowerCase() !== 'symbol' || symbol.childElementCount === 0) out.push(`${where} points at "${href}", which the page does not hold`);
    else if (box.width === 0 && box.height === 0) out.push(`${where} points at "${href}", and nothing is drawn`);
  }
  probe.remove();
  return out;
}

/** A page read in Chromium. A check that was not run is never a pass. */
async function read(html: string): Promise<string[]> {
  if (!page) throw new Error(`Not run: Chromium could not be started, so this check was not run. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim());
  return page.evaluate(written, html);
}

/** Every line of the reading for the pages given, each with the page it came from, so that a failure names the page. */
async function faultsOn(pages: Record<string, string>): Promise<string[]> {
  const faults: string[] = [];
  for (const [where, html] of Object.entries(pages)) for (const line of await read(html)) faults.push(`${where}: ${line}`);
  return faults;
}

describe('every icon a layout draws has its symbol on its page', () => {
  for (const key of LAYOUTS.keys()) {
    const mod = LAYOUTS.get(key)!;
    describe(`${key}: ${mod.meta.name}`, () => {
      it('with the fixture at three sizes, on the sweep\'s page and in the preview, and in a download', async () => {
        for (const size of SIZES) {
          const faults = await faultsOn(await pagesOf(key, buildFixtureContent(designOf(key), size), size, size === 'default' ? 'all' : 'none'));
          expect(faults, `${key} with the ${size} wording`).toEqual([]);
        }
      });

      if (takesTheClientsIcon(mod.meta.type)) {
        it('with every icon there is as the one the client chose, in the preview and in a download', async () => {
          for (const name of ICON_NAMES) {
            const pages = await pagesOf(key, withIcons(designOf(key), 'default', name), 'default', 'home');
            const faults = await faultsOn(Object.fromEntries(Object.entries(pages).filter(([where]) => where !== 'sweep')));
            expect(faults, `${key} with "${name}"`).toEqual([]);
          }
        });

        it('with a name the library does not hold, which the validator lets through: the icon is one the page carries', async () => {
          for (const name of NOT_AN_ICON) {
            const content = withIcons(designOf(key), 'default', name);
            // So that this does not pass because the name was refused before the page: the content is valid as it is.
            expect(validateContent(content, designOf(key)).some((issue) => issue.path.endsWith('.icon')), name).toBe(false);
            const faults = await faultsOn(await pagesOf(key, content, 'default'));
            expect(faults, `${key} with "${name}"`).toEqual([]);
          }
        });
      }
    });
  }

  it('with the example wording of every starting design, in the preview and in a download', async () => {
    // The twenty starting designs are the shop window: what a visitor sees first is drawn with their example wording.
    expect(STARTERS.length).toBeGreaterThan(0);
    for (const starter of STARTERS) {
      const examples = starter.examples as unknown as Content;
      const pages: Record<string, string> = { preview: previewDocument({ design: starter.design, content: examples, examples }) };
      for (const file of await generateProject(inputOf(starter.design, examples, examples))) if (file.path.endsWith('.html')) pages[`download ${file.path}`] = file.data as string;
      expect(await faultsOn(pages), starter.id).toEqual([]);
    }
  });
});

describe('the Icon part names an icon the library holds', () => {
  const use = (name: string): string => /<use href="([^"]*)"><\/use>/.exec(render(h(Icon, { name })))![1]!;

  it('writes the name of an icon the library holds, as it was typed', () => {
    for (const name of ICON_NAMES) expect(use(name), name).toBe(`#i-${name}`);
  });

  it('writes a name with spaces around it as the icon it names', () => {
    expect(use(' star ')).toBe('#i-star');
  });

  it('writes the tick for a name the library does not hold, as a layout does where the client chose no icon', () => {
    for (const name of ['Camera', 'camera-roll', '', '   ', 'check.svg', '✓']) expect(use(name), JSON.stringify(name)).toBe('#i-check');
  });
});

describe('the reading says a page whose icon has no symbol', () => {
  it('reports a symbol taken out of the set the page carries, and nothing else', async () => {
    const design = designOf('features-9');
    const html = previewDocument({ design, content: buildFixtureContent(design, 'default') });
    expect(await read(html)).toEqual([]);
    // The page carries one symbol for each icon it draws. With "star" taken out, each card that chose a star points at nothing.
    expect(html).toContain('<symbol id="i-star"');
    const without = html.replace(/<symbol id="i-star"[\s\S]*?<\/symbol>/, '');
    expect(without).not.toBe(html);
    const lines = await read(without);
    // So that this does not pass by reading nothing: every card of the star is reported, and nothing else is.
    const stars = [...html.matchAll(/<use href="#i-star"><\/use>/g)].length;
    expect(stars).toBeGreaterThan(0);
    for (const line of lines) expect(line).toBe('ui-icon points at "#i-star", which the page does not hold');
    expect(lines).toHaveLength(stars);
  });

  it('reports a card that points at a name the page does not hold', async () => {
    const design = designOf('features-9');
    const html = previewDocument({ design, content: buildFixtureContent(design, 'default') });
    const renamed = html.replaceAll('href="#i-check"', 'href="#i-Camera"');
    expect(renamed).not.toBe(html);
    const lines = await read(renamed);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toBe('ui-icon points at "#i-Camera", which the page does not hold');
  });
});
