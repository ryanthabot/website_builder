import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { h } from 'preact';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { lintLayoutCss } from '../../src/site/contract/lint';
import type { LayoutComponent, LayoutMeta, LayoutProps } from '../../src/site/contract/section';
import { renderBody, renderSection } from '../../src/site/generator/render';
import { SECTION_TYPES } from '../../src/site/spec/design';
import type { Design } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';

const ctx = { mode: 'export' as const, href: (target: string) => target, photoSrc: (id: string, s: string, w: number) => `${id}-${s}-${w}.webp`, placeholderSrc: (s: string, w: number) => `placeholder-${s}-${w}.webp` };
const design: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [{ id: 'faq', type: 'faq', layout: 1 }] };

describe('renderSection', () => {
  it('renders a layout with its content', () => {
    const content = buildFixtureContent(design, 'default');
    const html = renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
    expect(html).toMatch(/^<section id="faq" class="s-faq-1 /);
    expect(html).toContain('data-band="page"');
    expect((html.match(/<details/g) ?? []).length).toBe(3);
  });

  it('throws for a layout that does not exist, instead of skipping it', () => {
    const content = buildFixtureContent(design, 'default');
    // No layout has this number: Appendix L gives each type ten, and faq-9 is one of them since Task 2.2.
    expect(() => renderSection({ design, content, mode: 'export', ctx }, { id: 'faq', type: 'faq', layout: 11 })).toThrow(/faq-11/);
  });

  it('marks a marketing line that still shows its example', () => {
    const examples = buildFixtureContent(design, 'default');
    const html = renderSection({ design, content: examples, mode: 'export', ctx, examples }, design.sections[0]!);
    expect(html).toMatch(/<h2 id="faq-heading"[^>]* data-sample/);
  });

  it('marks nothing once the line is the client’s own', () => {
    const examples = buildFixtureContent(design, 'default');
    const content = buildFixtureContent(design, 'default');
    (content.sections['faq'] as { heading: string }).heading = 'Our own heading';
    const html = renderSection({ design, content, mode: 'export', ctx, examples }, design.sections[0]!);
    expect(html).not.toContain('data-sample');
  });
});

describe('renderBody', () => {
  it('writes the header, then the other sections in order, then the footer', () => {
    // The catalog is asked for this layout, and not counted: Task 1.9 adds five layouts to it.
    expect(LAYOUTS.has('faq-1')).toBe(true);
    const content = buildFixtureContent(design, 'default');
    const html = renderBody({ design, content, mode: 'export', ctx });
    expect(html).toContain('<main id="main">');
    expect(html.indexOf('id="main"')).toBeLessThan(html.indexOf('id="faq"'));
  });
});

describe('what a visitor typed', () => {
  it('is written as text, never as markup', () => {
    // The special size holds, in every text, the characters that end a tag and an attribute.
    const html = renderSection({ design, content: buildFixtureContent(design, 'special'), mode: 'export', ctx }, design.sections[0]!);
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('</script>');
    expect(html).toContain('&lt;b>');
  });
});

describe('the stylesheet of faq-1', () => {
  it('uses tokens only, as the stylesheet check reads it', () => {
    expect(lintLayoutCss(LAYOUTS.get('faq-1')!.css, 'faq', 1)).toEqual([]);
  });
});

describe('the fixture content', () => {
  // Every section type once, so that every rule is reached.
  const whole: Design = { ...design, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })) };
  it('has nothing wrong with it in each of its five sizes', () => {
    for (const size of ['default', 'long', 'min', 'many', 'special'] as const) {
      expect(validateContent(buildFixtureContent(whole, size), whole), size).toEqual([]);
    }
  });
});

describe('a link whose target a visitor typed', () => {
  // faq-1 writes no link, so the catalog is lent a layout that does, for this group alone. It writes the links of
  // the site's social networks inside an address block, each with its words as a title before its address, and goes
  // to a section through the context, as every layout does (E.1).
  const key = 'footer-9';
  const before = LAYOUTS.get(key);
  const meta: LayoutMeta = { type: 'footer', layout: 9, name: 'Links of a test', description: 'Writes the links of the site as a link each.', band: 'dark', behaviours: [], slots: [], density: 'many' };
  const links = ({ site, ctx: context }: LayoutProps) =>
    h('address', {}, h('ul', {}, site.social?.map((link) => h('li', { key: link.label }, h('a', { title: link.label, href: link.url.startsWith('#') ? context.href(link.url) : link.url }, link.label)))));
  beforeAll(() => LAYOUTS.set(key, { default: links, meta, css: '' }));
  afterAll(() => {
    if (before) LAYOUTS.set(key, before);
    else LAYOUTS.delete(key);
  });

  const page: Design = { ...design, sections: [{ id: 'footer', type: 'footer', layout: 9 }] };
  /** The footer with these links, each the address of its link and its words, as one context writes it. */
  const written = (urls: string[], context = ctx): string => {
    const content = buildFixtureContent(page, 'default');
    content.site.social = urls.map((url) => ({ label: url, url }));
    return renderSection({ design: page, content, mode: 'export', ctx: context }, page.sections[0]!);
  };
  /** What the list of these links is when each is a link, and when each is only its words. */
  const list = (urls: string[], linked: boolean): string => `<ul>${urls.map((url) => `<li>${linked ? `<a title="${url}" href="${url}">${url}</a>` : url}</li>`).join('')}</ul>`;
  /** Every link the HTML opens. "<address>" is no link. */
  const linksIn = (html: string): string[] => html.match(/<a[\s/>]/g) ?? [];
  /** Runs `body` with another layout in the place of the lent one, and puts the lent one back, whatever comes of it. */
  const instead = (layout: LayoutComponent, body: () => void): void => {
    const lent = LAYOUTS.get(key)!;
    try {
      LAYOUTS.set(key, { ...lent, default: layout });
      body();
    } finally {
      LAYOUTS.set(key, lent);
    }
  };

  it('is written as text, and not as a link, unless it is one of the four places a link may go, or an address the context gives', () => {
    const refused = ['javascript:alert(1)', '../admin', ' javascript:alert(1) ', 'java\tscript:alert(1)', 'data:text/html,x', '//evil.example/', 'JAVAscript:alert(1)'];
    const html = written(refused);
    expect(html).toContain(list(refused, false));
    expect(linksIn(html)).toEqual([]);
    // A double quote inside the target is an entity in the HTML, and the target is still refused. A ">" is written
    // as it is, and does not end the tag: the address after it is still read.
    const marked = written(['javascript:alert("x")', 'javascript:alert(<x>)']);
    expect(marked).toContain('<ul><li>javascript:alert(&quot;x&quot;)</li><li>javascript:alert(&lt;x>)</li></ul>');
    expect(linksIn(marked)).toEqual([]);

    // A section of the page, a phone number, an email address and a web address stay links: trimmed, and in capitals.
    const kept = ['#contact', 'tel:+1 (555) 010-2030', 'mailto:hello@northside.example', 'https://example.com/', ' https://example.com/ ', 'HTTPS://EXAMPLE.COM/x'];
    expect(written(kept)).toContain(list(kept, true));

    // So does the address the context gives, for a section of the page and for a page of the site. A legal page sits
    // one folder down (Task 1.15): there the context's address for a section is "../#footer".
    const folder = { ...ctx, href: (target: string) => `../${target.replace(/^\//, '')}` };
    expect(written(['#footer', '../privacy/'], folder)).toContain('<ul><li><a title="#footer" href="../#footer">#footer</a></li><li><a title="../privacy/" href="../privacy/">../privacy/</a></li></ul>');
    // An address the context gives for neither is still not a link.
    expect(written(['#contact'], folder)).toContain('<li>#contact</li>');
    expect(linksIn(written(['#contact'], folder))).toEqual([]);

    // A link inside a link is taken out alone, and the link around it stays.
    const around = ({ site }: LayoutProps) => h('a', { href: 'https://example.com/' }, site.social?.map((link) => h('a', { href: link.url }, link.label)));
    instead(around, () => expect(written(['javascript:alert(1)'])).toContain('<a href="https://example.com/">javascript:alert(1)</a>'));
    // An anchor with no address is left alone, and an element whose name starts with "a" is no link and hides none.
    const mixed = ({ site }: LayoutProps) =>
      h('p', {}, h('a', { id: 'top' }, 'no address'), site.social?.map((link) => h('a', { href: link.url }, 'before', h('abbr', { title: 'A' }, link.label), 'after')));
    instead(mixed, () => expect(written(['javascript:alert(1)'])).toContain('<p><a id="top">no address</a>before<abbr title="A">javascript:alert(1)</abbr>after</p>'));
  });
});
