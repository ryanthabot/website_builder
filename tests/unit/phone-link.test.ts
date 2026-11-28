import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { renderBody, renderDocument } from '../../src/site/generator/render';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_TYPES, type Design, type SectionType } from '../../src/site/spec/design';

/**
 * A phone number on a client site is always a link that dials it: `tel:` and the digits (issue #226, rule 7). No test
 * went red when the `tel:` was dropped from a phone link, so nothing held it. Every layout there is draws a page here
 * with a phone number typed, and every link that is the phone number must start with `tel:`.
 */

const PHONE = '+1 555 0100';
/** What a link that dials starts with. The digits may keep their spaces, as the number was typed. */
const DIALS = /^tel:/;
const ctx = { mode: 'export', href: (target: string) => target, photoSrc: () => 'x', placeholderSrc: (shape: string) => shape } as const;

/** Every layout of a type the library holds, by number. */
const layoutsOf = (type: SectionType): number[] =>
  [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`)).map((key) => Number(key.slice(type.length + 1))).sort((one, other) => one - other);

/** The page of one layout, with the header and the footer of the blank design around it, and the phone number typed. */
function pageWith(type: SectionType, layout: number): { body: string; design: Design; content: ReturnType<typeof buildFixtureContent> } {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: [
      ...(type === 'header' ? [] : [{ id: 'header', type: 'header' as const, layout: 1 }]),
      { id: type, type, layout },
      ...(type === 'footer' ? [] : [{ id: 'footer', type: 'footer' as const, layout: 1 }]),
    ],
  };
  const content = buildFixtureContent(design, 'default');
  content.site.phone = PHONE;
  return { body: renderBody({ design, content, mode: 'export', examples: content, ctx }), design, content };
}

/** Every link of a page: its address and its words. */
const linksOf = (html: string): { href: string; words: string }[] =>
  [...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].map((match) => ({ href: /href="([^"]*)"/.exec(match[1]!)?.[1] ?? '', words: match[2]! }));
/** Whether a link is the phone number: by its words, or by its address. */
const isThePhone = (link: { href: string; words: string }): boolean => link.words.includes('555 0100') || /555[\s-]?0100|15550100/.test(link.href) || DIALS.test(link.href);

describe('a phone number on a client site is a link that dials it', () => {
  const types = SECTION_TYPES.filter((type) => layoutsOf(type).length > 0);

  it('looks at every layout the library holds', () => {
    expect(types.length).toBeGreaterThanOrEqual(10);
    expect(types.reduce((sum, type) => sum + layoutsOf(type).length, 0)).toBe(LAYOUTS.size);
  });

  for (const type of types) {
    for (const layout of layoutsOf(type)) {
      it(`${type}-${layout}: every link that is the number starts with tel:`, () => {
        const { body } = pageWith(type, layout);
        for (const link of linksOf(body).filter(isThePhone)) {
          expect(link.href, `"${link.words}"`).toMatch(DIALS);
        }
      });
    }
  }

  it('and the layouts that show the number do link it', () => {
    let dialled = 0;
    for (const type of types) {
      for (const layout of layoutsOf(type)) {
        dialled += linksOf(pageWith(type, layout).body).filter((link) => DIALS.test(link.href)).length;
      }
    }
    expect(dialled).toBeGreaterThan(10);
    // Each layout of the contact section gives the number, and the footer that lists the business's details.
    for (const layout of layoutsOf('contact')) expect(linksOf(pageWith('contact', layout).body).filter((link) => DIALS.test(link.href)).length, `contact-${layout}`).toBeGreaterThan(0);
    expect(linksOf(pageWith('footer', 1).body).filter((link) => DIALS.test(link.href)).length).toBeGreaterThan(0);
    // A header's button goes to the phone when the page has no section to contact: here there is none but the one drawn.
    expect(linksOf(pageWith('header', 1).body).filter((link) => DIALS.test(link.href)).length).toBeGreaterThan(0);
  });

  it('and so does the bar for phones, which a download writes when the main button has left the screen', () => {
    const { design, content } = pageWith('hero', 1);
    const page = {
      title: 'A page', description: '', url: 'https://example.com/', themeColor: '#ffffff', styles: [], fonts: '/fonts/', iconNotice: '', icons: [], inlineScript: '', body: renderBody({ design, content, mode: 'export', examples: content, ctx }),
    };
    const document = renderDocument({ design, content, mode: 'export', examples: content, ctx }, page);
    const bar = /<div class="ui-action-bar"[\s\S]*?<\/div>/.exec(document)?.[0] ?? '';
    expect(bar).not.toBe('');
    for (const link of linksOf(bar)) expect(link.href).toMatch(DIALS);
  });
});
