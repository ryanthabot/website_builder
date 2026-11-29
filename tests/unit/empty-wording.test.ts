import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { h } from 'preact';
import { newItem } from '../../src/builder/content/ListEditor';
import { WORDS, builderMarks } from '../../src/builder/marks';
import { LAYOUTS } from '../../src/site/contract/catalog';
import type { LayoutComponent, LayoutMeta, RenderContext } from '../../src/site/contract/section';
import { renderBody, renderSection, type RenderInput } from '../../src/site/generator/render';
import { generateProject } from '../../src/site/generator/project';
import type { Content } from '../../src/site/spec/content';
import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, SITE_LISTS } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { projectInput } from '../fixtures/input';

/**
 * Issue #328. A section whose wording is missing, `{}`, or has its lists emptied is drawn without throwing: a draft's
 * private link drew a blank frame for one, because `renderSection` gave the layout what was there and nothing else.
 *
 * The readings run over the 150 layouts, each alone on its page, as a download writes it and as the builder's own frame
 * writes it (with the marks of what is empty). A layout that threw is named, so a reading says which ones still cannot
 * hold what they are given. On `main` (0e8e7b1) the first four wordings were red in 203 of 1,200 readings, and each
 * piece missing on its own in 31 of 1,440.
 */

const ctx: RenderContext = { mode: 'export', href: (target) => target, photoSrc: (id, s, w) => `${id}-${s}-${w}.webp`, placeholderSrc: (s, w) => `placeholder-${s}-${w}.webp` };

/** Every layout there is, as "<type>-<n>", in the order of the catalog. */
const KEYS: string[] = [...LAYOUTS.keys()];
const TYPES = ['header', 'hero', 'trust', 'offers', 'about', 'process', 'features', 'gallery', 'pricing', 'reviews', 'location', 'faq', 'cta', 'contact', 'footer'] as const satisfies readonly SectionType[];

const pageOf = (key: string): Design => {
  const [type, layout] = key.split('-') as [SectionType, string];
  const section: SectionInstance = { id: type, type, layout: Number(layout) };
  return { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [section] };
};

type Wording = (design: Design) => Content;

/** The page with its one section holding `wording` and nothing else of its own; the site is the fixture's. */
const withSection = (design: Design, wording: Record<string, unknown> | undefined): Content => ({ ...buildFixtureContent(design, 'default'), sections: wording === undefined ? {} : { [design.sections[0]!.id]: wording as Content['sections'][string] } });

/** Every list the rules name, on the section and on the site, emptied; every other piece as the fixture gives it. */
const listsEmptied: Wording = (design) => {
  const content = buildFixtureContent(design, 'default');
  for (const key of Object.keys(SITE_LISTS)) delete (content.site as unknown as Record<string, unknown>)[key];
  const section = design.sections[0]!;
  const wording = { ...(content.sections[section.id] as unknown as Record<string, unknown>) };
  for (const key of Object.keys(SECTION_RULES[section.type].lists)) if (!key.includes('.*.')) wording[key] = [];
  content.sections[section.id] = wording as Content['sections'][string];
  return content;
};

/**
 * The wording a visitor leaves in the builder when every field of the section is cleared: a text the rules need is an
 * empty text, an optional piece is taken away, and every list is empty (`FieldEditor.setText`, `ListEditor`).
 */
const cleared: Wording = (design) => {
  const section = design.sections[0]!;
  const root: Record<string, unknown> = {};
  for (const key of Object.keys(SECTION_RULES[section.type].lists)) if (!key.includes('.*.')) root[key] = [];
  for (const rule of SECTION_RULES[section.type].fields) {
    if (rule.path.includes('*') || !rule.required || (rule.type !== 'text' && rule.type !== 'long')) continue;
    const [head, ...rest] = rule.path.split('.');
    if (rest.length === 0) root[head!] = '';
    else root[head!] = { [rest.join('.')]: '' };
  }
  return withSection(design, root);
};

const WORDINGS: [string, Wording][] = [
  ['its wording missing', (design) => withSection(design, undefined)],
  ['{}', (design) => withSection(design, {})],
  ['its lists emptied', listsEmptied],
  ['every field cleared', cleared],
];

/** The two ways a page is written: a download gives no marks, and the builder gives its own. */
const MODES: [string, (design: Design) => Pick<RenderInput, 'mode' | 'ctx'>][] = [
  ['a download', () => ({ mode: 'export', ctx })],
  ['the builder', (design) => ({ mode: 'preview', ctx: { ...ctx, marks: builderMarks(design) } })],
];

/** Renders the page and gives what was thrown, if anything. */
function thrownBy(input: RenderInput): string | undefined {
  try {
    renderBody(input);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

describe.each(MODES)('a section with no wording, as %s writes it', (_mode, context) => {
  for (const [name, wording] of WORDINGS) {
    it(`is drawn by each of the 150 layouts with ${name}, without throwing`, () => {
      const threw: string[] = [];
      for (const key of KEYS) {
        const design = pageOf(key);
        const error = thrownBy({ design, content: wording(design), ...context(design) });
        if (error) threw.push(`${key}: ${error}`);
      }
      expect(threw, `${threw.length} of 150 layouts threw with ${name}`).toEqual([]);
    });
  }

  it('is the quiet block where the section holds nothing, and never for a type the rules require nothing of', () => {
    for (const key of KEYS) {
      const design = pageOf(key);
      const [type] = key.split('-') as [SectionType, string];
      // The footer is given its legal links before it is drawn, and the site's details are the fixture's, so it holds something.
      const nothingRequired = type === 'header' || type === 'trust' || type === 'location' || type === 'footer';
      const page = renderBody({ design, content: withSection(design, {}), ...context(design) });
      expect(page.includes('data-empty-section'), key).toBe(!nothingRequired);
    }
  });
});

describe('each piece of a section’s wording missing on its own', () => {
  // A visitor takes a button away in the builder when its words and its target are both empty (ButtonEditor), and a
  // link's target when nothing is chosen for it, where the rules require them or not. A save stores the rest.
  for (const [mode, context] of MODES) {
    it(`is drawn by each of the 150 layouts as ${mode} writes it: nothing is thrown, and neither the quiet block nor its last line stands in for the layout`, () => {
      const faults: string[] = [];
      let read = 0;
      for (const key of KEYS) {
        const design = pageOf(key);
        const section = design.sections[0]!;
        const held = buildFixtureContent(design, 'default').sections[section.id] as unknown as Record<string, unknown>;
        for (const piece of Object.keys(held)) {
          const wording = { ...held };
          delete wording[piece];
          read += 1;
          const input = { design, content: withSection(design, wording), ...context(design) };
          const error = thrownBy(input);
          if (error) faults.push(`${key} without ${piece}: ${error}`);
          else if (renderBody(input).includes('data-empty-section')) faults.push(`${key} without ${piece}: drawn as the quiet block`);
        }
      }
      expect(faults, `${faults.length} of ${read} readings were wrong`).toEqual([]);
    });
  }
});

describe('an item the form adds', () => {
  // "Add a question" in the builder puts in what `newItem` makes: a fact starts empty and a marketing line starts
  // with its example, so a new question holds nothing at all and a new plan has no price. In the builder the marks give
  // each empty field of an item its example or its hint, as they do for a new plan's price. A download is not read
  // here: a plan with no price is refused by a send, and the pricing layouts are left to a reading of their own.
  it('is drawn by each of the 150 layouts in the builder, without throwing and as the layout', async () => {
    const faults: string[] = [];
    let read = 0;
    for (const key of KEYS) {
      const design = pageOf(key);
      const section = design.sections[0]!;
      const held = buildFixtureContent(design, 'default').sections[section.id] as unknown as Record<string, unknown>;
      for (const [list, rule] of Object.entries(SECTION_RULES[section.type].lists)) {
        if (list.includes('.*.') || rule.max < 2) continue;
        read += 1;
        const wording = { ...held, [list]: [newItem(SECTION_RULES[section.type].fields, list, design), {}] };
        const input = { design, content: withSection(design, wording), mode: 'preview' as const, ctx: { ...ctx, marks: builderMarks(design) } };
        const error = thrownBy(input);
        if (error) faults.push(`${key} with a new item in ${list}: ${error}`);
        else if (renderBody(input).includes('data-empty-section')) faults.push(`${key} with a new item in ${list}: drawn as the quiet block`);
      }
    }
    expect(faults, `${faults.length} of ${read} readings were wrong`).toEqual([]);
  });
});

describe('a design that was sent never meets the quiet block in a download', () => {
  // A send is refused while `validateContent` reports anything (wording-incomplete). So a wording with no issue is
  // what a download is made of, and none of its sections may be drawn as the block or as its last line.
  it('holds, for every layout and every size of the fixture wording that has no issue', () => {
    const whole: Design = { ...pageOf('faq-1'), sections: TYPES.map((type) => ({ id: type, type, layout: 1 })) };
    for (const size of ['default', 'long', 'min', 'many', 'special'] as const) {
      const content = buildFixtureContent(whole, size);
      expect(validateContent(content, whole), size).toEqual([]);
    }
    for (const key of KEYS) {
      for (const size of ['default', 'long', 'min', 'many', 'special'] as const) {
        const design = pageOf(key);
        const content = buildFixtureContent(design, size);
        expect(validateContent(content, design), `${key} ${size}`).toEqual([]);
        const page = renderBody({ design, content, mode: 'export', ctx });
        expect(page, `${key} ${size}`).not.toContain('data-empty-section');
        for (const words of Object.values(WORDS.empty)) expect(page, `${key} ${size}`).not.toContain(words);
      }
    }
  });

  it('holds of a whole project: no word of the block and no block in its files', async () => {
    const whole: Design = { ...pageOf('faq-1'), sections: TYPES.map((type) => ({ id: type, type, layout: 1 })) };
    const content = buildFixtureContent(whole, 'default');
    const files = await generateProject({ ...projectInput(), design: whole, content, examples: content, renditions: [] });
    for (const file of files) {
      if (typeof file.data !== 'string') continue;
      expect(file.data, file.path).not.toContain('data-empty-section');
      for (const words of Object.values(WORDS.empty)) expect(file.data, file.path).not.toContain(words);
    }
    // The rules of the block travel with the shared parts, in tokens, as every download's stylesheet does.
    const styles = files.find((file) => file.path === 'public/styles.css')!.data as string;
    expect(styles).toContain('.ui-empty-section {');
    expect(styles).not.toContain('ui-photo-placeholder');
  });
});

describe('the quiet block itself', () => {
  const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'cta', type: 'cta', layout: 1 }] };
  const missing = withSection(design, undefined);
  const section = design.sections[0]!;

  it('is a root with the section’s id, its band and the mark, and holds the words the builder gives for its type', () => {
    const html = renderSection({ design, content: missing, mode: 'preview', ctx: { ...ctx, marks: builderMarks(design) } }, section, 'tint');
    expect(html).toBe(`<section id="cta" class="ui-empty-section ui-band-tint" data-band="tint" data-section="cta" data-empty-section><div class="ui-container"><p class="ui-empty-section-note">${WORDS.empty.cta}</p></div></section>`);
  });

  it('says the same where no marks are given, as on a draft’s private link, and says nothing where no words are', () => {
    const link = renderSection({ design, content: missing, mode: 'preview', ctx: { ...ctx, empty: WORDS.empty } }, section);
    expect(link).toContain(`<p class="ui-empty-section-note">${WORDS.empty.cta}</p>`);
    expect(renderSection({ design, content: missing, mode: 'preview', ctx: { ...ctx } }, section)).not.toContain('ui-empty-section-note');
  });

  it('is written by a download without the words, and with them in the wording a visitor typed written as text', () => {
    const download = renderSection({ design, content: missing, mode: 'export', ctx }, section);
    expect(download).toBe('<section id="cta" class="ui-empty-section ui-band-page" data-band="page" data-section="cta" data-empty-section></section>');
    const said = { cta: '<b>Nothing</b>' };
    expect(renderSection({ design, content: missing, mode: 'preview', ctx: { ...ctx, empty: said } }, section)).not.toContain('<b>');
    expect(renderSection({ design, content: missing, mode: 'preview', ctx: { ...ctx, empty: said } }, section)).toContain('&lt;b&gt;');
  });

  it('is drawn for a wording that holds nothing but blank texts, empty items and switches', () => {
    for (const wording of [{ heading: '  ', button: undefined }, { heading: '\u200B', text: '' }, { items: [{}, { question: '' }] }, { fields: { message: true }, heading: '' }, { heading: '', price: { kind: 'quote' } }]) {
      expect(renderSection({ design, content: withSection(design, wording), mode: 'export', ctx }, section), JSON.stringify(wording)).toContain('data-empty-section');
    }
    // A date, a photo or a figure is something.
    for (const wording of [{ photo: { photoId: 'p', alt: 'A kitchen' } }, { facts: [{ value: '12' }] }, { dates: ['2012'] }]) {
      expect(renderSection({ design, content: withSection(design, wording), mode: 'export', ctx }, section), JSON.stringify(wording)).not.toContain('data-empty-section');
    }
  });

  it('has its rules in the stylesheet of the shared parts, in tokens alone', () => {
    const parts = readFileSync(join(process.cwd(), 'src/site/parts/parts.css'), 'utf8');
    for (const rule of ['.ui-empty-section { box-shadow: inset 0 0 0 var(--border-w) var(--line); color: var(--muted); }', '.ui-empty-section-note { margin: 0; font-size: var(--text-sm); text-align: center; text-wrap: balance; }', '.ui-band-dark.ui-empty-section { box-shadow-color: var(--on-dark-15); color: var(--on-dark-soft); }']) {
      expect(parts).toContain(rule);
    }
    expect(parts).toMatch(/\/\* A section with no wording \(issue #328\)/);
  });
});

describe('the last line: a layout that throws', () => {
  // The catalog is lent a layout that reads what it is given without asking, as faq-1 did before this issue.
  const key = 'cta-1';
  const before = LAYOUTS.get(key);
  const meta: LayoutMeta = { ...before!.meta };
  const careless: LayoutComponent = ({ content }) => h('p', {}, (content as { button: { label: string } }).button.label);
  beforeAll(() => LAYOUTS.set(key, { default: careless, meta, css: '' }));
  afterAll(() => {
    if (before) LAYOUTS.set(key, before);
  });

  const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'cta', type: 'cta', layout: 1 }] };
  const section = design.sections[0]!;
  const holds: Content = withSection(design, { heading: 'Ready when you are.' });

  it('is drawn over in a preview by the quiet block with no words and a mark of its own', () => {
    const html = renderSection({ design, content: holds, mode: 'preview', ctx: { ...ctx, marks: builderMarks(design) } }, section);
    expect(html).toBe('<section id="cta" class="ui-empty-section ui-band-page" data-band="page" data-section="cta" data-empty-section data-undrawn=""></section>');
  });

  it('still stops a download, which is never written quietly without a section', () => {
    expect(() => renderSection({ design, content: holds, mode: 'export', ctx }, section)).toThrow(/label/);
  });

  it('is a line that was needed: the same layout draws where it can read what it is given', () => {
    const read = withSection(design, { heading: 'Ready when you are.', button: { label: 'Go', target: '#cta' } });
    expect(renderSection({ design, content: read, mode: 'preview', ctx }, section)).toBe('<p>Go</p>');
  });
});

describe('the reading itself', () => {
  it('runs over 150 layouts, ten for each of the 15 types', () => {
    expect(KEYS).toHaveLength(150);
    for (const type of TYPES) expect(KEYS.filter((key) => key.startsWith(`${type}-`)), type).toHaveLength(10);
  });
});
