import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { StarterPicker } from '../../src/builder/starters/StarterPicker';
import { INDUSTRIES, STARTERS } from '../../src/site/starters';

/**
 * The picker of the starting designs (issue #236), as its markup holds it. What only a browser shows (the grid, the
 * size of a target, the choice that starts a design) is read by tests/e2e/picker.spec.ts.
 */

const ROOT = process.cwd();
const PICTURES = join(ROOT, 'src', 'builder', 'starters', 'pictures');

const groups = INDUSTRIES.map((industry) => ({ id: industry.id, name: industry.name, starters: STARTERS.filter((starter) => starter.industry === industry.id) }));
const page = (): string => render(<StarterPicker groups={groups} onChoose={() => undefined} />);
/** Every card of a page, from its list item to the end of it. */
const cards = (html: string): string[] => [...html.matchAll(/<li class="b-pick-card">([\s\S]*?)<\/li>/g)].map((one) => one[1]!);
/** How many times a page holds what a regular expression finds. */
const times = (html: string, what: RegExp): number => [...html.matchAll(what)].length;

afterEach(() => vi.unstubAllGlobals());

describe('the picker of the starting designs', () => {
  it('draws one card for each starting design, and each card is one link that starts that design', () => {
    const html = page();
    const found = cards(html);
    expect(found).toHaveLength(STARTERS.length);
    expect(times(html, /<a /g)).toBe(STARTERS.length);
    for (const [at, starter] of STARTERS.entries()) {
      const card = found[at]!;
      expect(card, starter.id).toContain(`<a class="b-pick-link" href="#design" data-starter="${starter.id}">`);
    }
    // Known-bad: a page with no designs draws nothing, not an empty grid.
    expect(render(<StarterPicker groups={[]} onChoose={() => undefined} />)).toBe('');
    expect(render(<StarterPicker groups={[{ id: 'none', name: 'Nowhere', starters: [] }]} onChoose={() => undefined} />)).toBe('');
  });

  it('says on each card the business it is for and the group it belongs to', () => {
    for (const [at, starter] of STARTERS.entries()) {
      const group = INDUSTRIES.find((industry) => industry.id === starter.industry)!;
      expect(cards(page())[at], starter.id).toContain(`<span class="b-pick-name">${starter.name}</span><span class="b-pick-kind">${group.name}</span>`);
    }
  });

  it('shows on each card a picture of its design, with its size, that the page asks for only as it comes into view', () => {
    /** A file name as a regular expression finds it. */
    const asPattern = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const [at, starter] of STARTERS.entries()) {
      const file = `${starter.id.replace('/', '-')}.webp`;
      // An empty attribute is written bare (`alt` for `alt=""`): the picture is decoration, since the link's words say what it is.
      // (Issue #350.) The picture is 640 by 550: the header and the whole hero of the design, with its photographs.
      expect(cards(page())[at], starter.id).toMatch(new RegExp(`<img class="b-pick-img" src="[^"]*/${asPattern(file)}" width="640" height="550" alt(?:="")? loading="lazy" decoding="async"`));
    }
  });

  it('has a picture on disk for each design, and none for a design that is not there', () => {
    const wanted = STARTERS.map((starter) => `${starter.id.replace('/', '-')}.webp`).sort();
    expect(readdirSync(PICTURES).sort()).toEqual(wanted);
    // Each is a WebP, and small enough that twenty of them are no burden on a phone.
    let total = 0;
    for (const name of wanted) {
      const bytes = readFileSync(join(PICTURES, name));
      expect(bytes.subarray(0, 4).toString('ascii'), name).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii'), name).toBe('WEBP');
      expect(bytes.byteLength, name).toBeLessThanOrEqual(40 * 1024);
      total += bytes.byteLength;
    }
    expect(total).toBeLessThanOrEqual(500 * 1024);
  });

  it('has its title at the second level on every page: on the home page under the page\'s h1, and anywhere else under the start screen\'s h1', () => {
    // Issue #302. On the home page the start screen's own title is `display: none` (src/pages/styles.css), so a screen reader meets the
    // page's h1 and then the picker's title: as an h3 there, it skipped a level, and Lighthouse's audit `heading-order` put accessibility
    // under its floor. On any other page the start screen's title is the h1, and the picker's stands under it. What a browser reads once the
    // designer has loaded is held by tests/e2e/look.spec.ts.
    for (const route of ['home', 'app', undefined]) {
      vi.stubGlobal('document', { documentElement: { dataset: route ? { route } : {} } });
      expect(page(), String(route)).toMatch(/^<div class="b-pick"><h2 class="b-pick-title">Or start from one of these<\/h2>/);
    }
  });

  it('is mounted by the start screen, which hands it the designs and the way a design is started', () => {
    const startPage = readFileSync(join(ROOT, 'src', 'builder', 'pages', 'StartPage.tsx'), 'utf8');
    expect(startPage).toContain("import { StarterPicker } from '../starters/StarterPicker';");
    expect(startPage).toContain('<StarterPicker groups={groups} onChoose={startFromStarter} />');
    // The list of buttons it replaced is gone from the tool, with its rules.
    expect(startPage).not.toContain('b-industr');
    expect(readFileSync(join(ROOT, 'src', 'builder', 'tool', 'tool.css'), 'utf8')).not.toContain('b-industr');
  });
});
