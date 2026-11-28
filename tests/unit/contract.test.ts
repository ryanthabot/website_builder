import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import { lintLayoutCss } from '../../src/site/contract/lint';
import { renderSection } from '../../src/site/generator/render';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { sampleMarks } from '../../src/site/spec/samples';
import { iconSymbols } from '../../src/site/icons';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';
import type { Content } from '../../src/site/spec/content';
import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';
import type { RenderContext } from '../../src/site/contract/section';

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const count = (html: string, tag: string) => (html.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;
const render1 = (type: SectionType, layout: number, size: 'default' | 'long' | 'min' | 'many', withExamples = false) => {
  const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: type, type, layout }] };
  const content = buildFixtureContent(design, size);
  const examples = buildFixtureContent(design, 'default');
  return renderSection({ design, content, mode: 'export', ctx, examples: withExamples ? examples : undefined }, design.sections[0]!);
};

/** A rule for one text that nothing requires: what a visitor may leave empty. */
const isAnOptionalText = (rule: FieldRule): boolean => !rule.required && ['text', 'long', 'url', 'target', 'email'].includes(rule.type);

/**
 * The default wording of a page with every optional text of a layout set to `text`: in its section and in the site,
 * each one where its rule reaches it, inside the items of a list too. `undefined` takes each one out altogether.
 * `validateContent` counts the two as the same thing (B.3): an optional text that is blank is missing.
 */
function withOptionalTexts(design: Design, text: string | undefined): Content {
  const content = buildFixtureContent(design, 'default');
  const set = (root: unknown, rules: readonly FieldRule[]): void => {
    for (const rule of rules.filter(isAnOptionalText)) {
      for (const { where } of expand(root, rule.path)) {
        const keys = where.split('.');
        const holder = keys.slice(0, -1).reduce((at: Record<string, unknown>, key) => at[key] as Record<string, unknown>, root as Record<string, unknown>);
        if (text === undefined) delete holder[keys.at(-1)!];
        else holder[keys.at(-1)!] = text;
      }
    }
  };
  set(content.site, SITE_RULES);
  set(content.sections[design.sections[0]!.id], SECTION_RULES[design.sections[0]!.type].fields);
  return content;
}

/** The six layouts of Task 1.9, which every later test is built on. */
const REFERENCE_LAYOUTS = ['contact-1', 'faq-1', 'faq-2', 'footer-1', 'header-1', 'hero-1'];

/**
 * Every layout folder on the disk, as the catalog keys it: `src/site/sections/<type>/<n>/index.tsx` is "<type>-<n>". It is
 * read from the disk again, not from the catalog, so that the catalog can be held to it.
 */
const layoutsOnDisk = (): string[] =>
  SECTION_TYPES.flatMap((type) => {
    const folder = `src/site/sections/${type}`;
    return existsSync(folder) ? readdirSync(folder).filter((n) => /^\d+$/.test(n) && existsSync(`${folder}/${n}/index.tsx`)).map((n) => `${type}-${n}`) : [];
  });

/**
 * What is wrong with the keys of the catalog against the layout folders on the disk. The catalog is held to what exists,
 * in both directions, and to the six reference layouts: nothing else is typed by hand, so Task 2.2 adds its 144 layouts
 * without touching this. Nothing wrong gives an empty list.
 */
function catalogFaults(keys: readonly string[], folders: readonly string[]): string[] {
  const wrong: string[] = [];
  const noKey = folders.filter((key) => !keys.includes(key));
  if (noKey.length > 0) wrong.push(`layout folders on the disk that the catalog does not list: ${noKey.join(', ')}`);
  const noFolder = keys.filter((key) => !folders.includes(key));
  if (noFolder.length > 0) wrong.push(`layouts the catalog lists with no folder on the disk: ${noFolder.join(', ')}`);
  const missing = REFERENCE_LAYOUTS.filter((key) => !keys.includes(key));
  if (missing.length > 0) wrong.push(`reference layouts that the catalog does not list: ${missing.join(', ')}`);
  return wrong;
}

describe('every layout obeys the contract', () => {
  for (const [key, mod] of LAYOUTS) {
    const type = mod.meta.type;
    const n = mod.meta.layout;
    // Every marketing rule is read the way sampleMarks reads them (B.4): each item of a list by its own path, such as
    // "items.0.description", each nested field, and the rules of the site. Each one is asked for its own line.
    const designOf = (): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: type, type, layout: n }] });
    const marksOf = () => {
      const design = designOf();
      const content = buildFixtureContent(design, 'default');
      return sampleMarks(content, content, design);
    };
    /**
     * The lines of a page that show an example without the mark, each as "section.path: what is wrong", so that a
     * failure names every one. Every time the example opens a text of the page, that text is on an element that carries
     * the mark. A line of this section at a plain path is drawn: with content of the default size, a layout leaves none out.
     */
    const unmarked = (html: string, marks: ReturnType<typeof sampleMarks>): string[] => {
      const wrong: string[] = [];
      for (const { sectionId, path, text } of marks) {
        const shown = html.split(`>${text}`).length - 1;
        const marked = html.split(new RegExp(` data-sample[^>]*>${escapeRegExp(text)}`)).length - 1;
        if (marked !== shown) wrong.push(`${sectionId}.${path}: ${shown - marked} of ${shown} times on the page without the mark`);
        if (sectionId === type && !/[.*]/.test(path) && marked === 0) wrong.push(`${sectionId}.${path}: the line is not drawn with the mark`);
      }
      return wrong;
    };
    describe(`${key}: ${mod.meta.name}`, () => {
      it('has a meta that matches its folder, and a stylesheet that uses tokens only', () => {
        expect(key).toBe(`${type}-${n}`);
        expect(mod.meta.name.length).toBeLessThanOrEqual(40);
        expect(mod.meta.description.length).toBeLessThanOrEqual(90);
        expect(lintLayoutCss(mod.css, type, n)).toEqual([]);
        expect(layoutCss(type, n)).toBe(mod.css);
      });

      for (const size of ['default', 'long', 'min', 'many'] as const) {
        it(`renders with ${size} content`, () => {
          const html = render1(type, n, size);
          const root = type === 'header' ? 'header' : type === 'footer' ? 'footer' : 'section';
          expect(html.startsWith(`<${root} id="${type}" class="s-${type}-${n} `)).toBe(true);
          expect(html.endsWith(`</${root}>`)).toBe(true);
        });
      }

      it('writes the right number of headings', () => {
        const html = render1(type, n, 'default');
        const h1 = count(html, 'h1');
        const h2 = count(html, 'h2');
        if (type === 'hero') expect([h1, h2]).toEqual([1, 0]);
        else if (type === 'header' || type === 'footer') expect(h1 + h2).toBe(0);
        else expect([h1, h2]).toEqual([0, 1]);
      });

      it('marks every marketing line that still shows its example', () => {
        const html = render1(type, n, 'default', true);
        const marks = marksOf();
        // So that this does not pass by holding no line.
        expect(marks.length).toBeGreaterThan(0);
        expect(unmarked(html, marks)).toEqual([]);
      });

      it('reports a line of this layout that shows its example with the mark left out', () => {
        // The reading above, on the page of the layout with the mark taken off its first marked element. Before #184 this
        // was held only by a run of the plan's own contract test on a copy of a layout (plan-tasks-1-6-to-1-9.test.ts).
        const html = render1(type, n, 'default', true);
        const marks = marksOf();
        const without = html.replace(' data-sample', '');
        // The mark was on the page, so one was taken.
        expect(without).not.toBe(html);
        const reported = unmarked(without, marks);
        expect(reported.length).toBeGreaterThan(0);
        // Each line it reports is one of the layout's own, by its path.
        const paths = marks.map(({ sectionId, path }) => `${sectionId}.${path}:`);
        for (const line of reported) expect(paths.some((path) => line.startsWith(path)), line).toBe(true);
      });

      it('uses only icons that exist, and no emoji as an icon', () => {
        const html = render1(type, n, 'default');
        const used = [...html.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!);
        for (const name of used) expect(iconSymbols([name]), name).toContain(`id="i-${name}"`);
        expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      });
    });
  }
});

describe('the reference set', () => {
  it('lists the layouts that are on the disk, and the six reference layouts among them', () => {
    expect(catalogFaults([...LAYOUTS.keys()], layoutsOnDisk())).toEqual([]);
  });

  it('and the reading says each fault it is given', () => {
    // A layout put into the catalog by hand, with no folder. A folder the catalog leaves out. A reference layout gone.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], REFERENCE_LAYOUTS)).toEqual(['layouts the catalog lists with no folder on the disk: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS, [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual(['layout folders on the disk that the catalog does not list: offers-1']);
    expect(catalogFaults(REFERENCE_LAYOUTS.slice(0, -1), REFERENCE_LAYOUTS.slice(0, -1))).toEqual(['reference layouts that the catalog does not list: hero-1']);
    // With one layout more on both sides, nothing is wrong: six layouts or 150.
    expect(catalogFaults([...REFERENCE_LAYOUTS, 'offers-1'], [...REFERENCE_LAYOUTS, 'offers-1'])).toEqual([]);
  });

  it('gives a layout the whole design: the header lists the sections that have a navigation label, and its button goes to the first contact section', () => {
    const header: SectionInstance = { id: 'header', type: 'header', layout: 1 };
    const design: Design = {
      v: 1,
      theme: 'sunlit',
      colours: { preset: 'teal-sun' },
      sections: [
        header,
        { id: 'hero', type: 'hero', layout: 1 },
        { id: 'offers', type: 'offers', layout: 1 },
        { id: 'faq', type: 'faq', layout: 2 },
        { id: 'ask', type: 'contact', layout: 1 },
        { id: 'footer', type: 'footer', layout: 1 },
      ],
    };
    const html = renderSection({ design, content: buildFixtureContent(design), mode: 'export', ctx }, header);
    // The menu is written twice, in the bar and in the panel. The hero and the footer have no navigation label.
    expect([...new Set([...html.matchAll(/<li><a href="#([\w-]+)">/g)].map((m) => m[1]!))]).toEqual(['offers', 'faq', 'ask']);
    expect(html).toMatch(/<a class="ui-btn ui-btn-primary[^"]*" href="#ask">Get a quote<\/a>/);
    expect(html).toMatch(/^<header[^>]*\sdata-nav[\s>]/);
  });

  it('writes no link to a section by hand: for a page in a folder, every layout goes through the context', () => {
    // A legal page sits one folder down (Task 1.15). There a link to a section of the home page is "../#contact",
    // and a bare "#contact" goes nowhere. This context answers differently from its target, so a link that a layout
    // writes by hand is seen. The page holds a section of every type that has a layout, so a header and a footer
    // have sections to list.
    const folder: RenderContext = { ...ctx, href: (target) => `../${target.replace(/^\//, '')}` };
    const types = SECTION_TYPES.filter((type) => [...LAYOUTS.values()].some((mod) => mod.meta.type === type));
    const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: types.map((type) => ({ id: type, type, layout: 1 })) };
    const written = (page: Design, type: SectionType, size: 'default' | 'long' | 'min' | 'many' | 'special'): string =>
      renderSection({ design: page, content: buildFixtureContent(page, size), mode: 'export', ctx: folder }, page.sections.find((section) => section.type === type)!);
    // Every layout with every wording it can have, and with the least: a footer with links of its own does not list the sections.
    const bare = [...LAYOUTS.values()].flatMap((mod) =>
      (['default', 'long', 'min', 'many', 'special'] as const).flatMap((size) => {
        const page: Design = { ...design, sections: design.sections.map((section) => (section.type === mod.meta.type ? { ...section, layout: mod.meta.layout } : section)) };
        return [...written(page, mod.meta.type, size).matchAll(/<a\b[^>]*\shref="(#[^"]*)"/g)].map((m) => `${mod.meta.type}-${mod.meta.layout}, ${size}: href="${m[1]}"`);
      }),
    );
    // The first one on its own, so that a failure says at once which layout wrote a link by hand.
    expect(bare[0]).toBeUndefined();
    expect(bare).toEqual([]);
    // So that this does not pass by finding no link: the header and the footer list the sections, and each link goes to the home page.
    for (const type of ['header', 'footer'] as const) {
      const listed = [...written(design, type, 'min').matchAll(/<li><a href="([^"]*)">/g)].map((m) => m[1]!);
      expect(listed.length, type).toBeGreaterThan(0);
      expect(listed.filter((href) => !/^\.\.\/#[\w-]+$/.test(href)), type).toEqual([]);
    }
  });

  it('leaves out an optional text that is blank, as one that is not there', () => {
    // Issue #67. Nothing requires an optional text, so one that is blank passes the validator, and it counts as
    // missing (B.3). Blank is empty, only spaces, or made only of characters a reader cannot see. A layout asks
    // `shown` from the parts wherever it decides to draw an optional text (E.4), so the page is the same for a blank
    // text as for one that was never typed. Every optional text of every layout is asked for: in its section and in
    // the site, and inside the items of a list.
    const held: string[] = [];
    const drawn: string[] = [];
    for (const [key, mod] of LAYOUTS) {
      const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
      const page = (text: string | undefined): string =>
        renderSection({ design, content: withOptionalTexts(design, text), mode: 'export', ctx }, design.sections[0]!);
      const notThere = page(undefined);
      // With its wording, a layout draws at least one of those texts. One that draws none has nothing to be held to here.
      if (render1(mod.meta.type, mod.meta.layout, 'default') === notThere) continue;
      held.push(key);
      for (const blank of ['', '   ', '\u200B']) if (page(blank) !== notThere) drawn.push(`${key}, blank as ${JSON.stringify(blank)}`);
    }
    // Every layout that draws one, each said, so that a failure reports all of them.
    expect(drawn, 'layouts that draw an optional text which is blank').toEqual([]);
    // So that this does not pass by holding no layout.
    expect(held.length).toBeGreaterThan(0);
  });
});
