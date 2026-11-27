import { describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { Button, Card, Chip, Eyebrow, Figure, Icon, isSample, Photo, Section, SectionHeading } from '../../src/site/parts';
import { ICON_NAMES, iconSymbols } from '../../src/site/icons';
import type { Content } from '../../src/site/spec/content';
import type { LayoutMeta, RenderContext, SlotSpec } from '../../src/site/contract/section';

const meta: LayoutMeta = { type: 'faq', layout: 1, name: 'x', description: 'x', band: 'tint', behaviours: [], slots: [], density: 'many' };
const section = { id: 'faq', type: 'faq' as const, layout: 1 };
const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (photoId, shape, width) => `/images/${photoId}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `/placeholders/placeholder-${shape}-${width}.webp`,
};
// The photo slot of hero-1 in Appendix E.5: a phone shape below 880px, and a tall one from 880px.
const photoSlot: SlotSpec = {
  name: 'photo',
  shapes: [
    { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
    { shape: 'hero-tall', sizes: '(min-width: 880px) 45vw' },
  ],
};
/** The example wording of a hero, as the context of a page holds it: what `isSample` compares a line with. */
const examples = { site: {}, sections: { hero: { eyebrow: 'Family run since 2012', facts: [{ label: 'Starting price' }] } } } as unknown as Content;
/** The mark of a line of the hero, when the line still shows its example. */
const marked = (path: string, value: string) => isSample({ ...ctx, examples }, 'hero', path, value);

describe('parts', () => {
  it('Section writes the root every layout must have', () => {
    const html = render(<Section section={section} meta={meta}><p>Body</p></Section>);
    expect(html).toBe('<section id="faq" class="s-faq-1 ui-band-tint" data-band="tint" data-section="faq" aria-labelledby="faq-heading"><p>Body</p></section>');
  });

  it('Section uses header and footer elements for those two types', () => {
    expect(render(<Section section={{ id: 'header', type: 'header', layout: 1 }} meta={{ ...meta, type: 'header' }}>A</Section>)).toMatch(/^<header /);
    expect(render(<Section section={{ id: 'footer', type: 'footer', layout: 1 }} meta={{ ...meta, type: 'footer' }}>A</Section>)).toMatch(/^<footer /);
  });

  it('Section puts what else a layout gives it on the root, so a header can carry data-nav', () => {
    const html = render(<Section section={section} meta={meta} data-nav="" data-reveal="x">A</Section>);
    expect(html).toMatch(/^<section[^>]*\sdata-nav[\s>]/);
    expect(html).toContain('data-reveal="x"');
    // The root keeps its own id and its own class.
    expect(html).toContain('id="faq"');
    expect(html).toContain('class="s-faq-1 ui-band-tint"');
  });

  it('SectionHeading writes one h2 with the id the root points at', () => {
    const html = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow="Good to know" heading="Questions" intro="Ask us." />);
    expect(html).toContain('<h2 id="faq-heading"');
    expect(html.match(/<h2/g)).toHaveLength(1);
  });

  it('SectionHeading leaves out an eyebrow and an intro that are blank, and draws words as they were typed', () => {
    // Issue #67. The validator counts a text made only of characters a reader cannot see as empty (`isBlank`, the rule
    // of issue #50), so an optional text like that passes it. The part asked only whether the text was truthy, and
    // drew a paragraph with no words in it, with the margins of its class.
    const blank = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow={'\u200B'} heading="Questions" intro="   " />);
    expect(blank).not.toContain('ui-eyebrow');
    expect(blank).not.toContain('ui-intro');
    expect(blank).toContain('<h2 id="faq-heading"');
    // A text with words is drawn as it was typed: nothing trims it.
    const words = render(<SectionHeading id="faq" section={section} ctx={ctx} eyebrow={'  Good to know\u200B '} heading="Questions" intro={'  Ask us.  '} />);
    expect(words).toContain('<p class="ui-eyebrow">  Good to know\u200B </p>');
    expect(words).toContain('<p class="ui-intro">  Ask us.  </p>');
  });

  it('Button renders a link or a button, with one variant class', () => {
    expect(render(<Button variant="primary" href="#contact">Go</Button>)).toContain('class="ui-btn ui-btn-primary"');
    expect(render(<Button variant="secondary" type="submit">Send</Button>)).toContain('<button');
  });

  it('Photo writes srcset, sizes, width, height, the description and the focus point', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen', focus: { x: 30, y: 40 } }} shape="card" sizes="(min-width: 640px) 33vw, 100vw" />);
    expect(html).toContain('srcset="/images/p1-card-480.webp 480w, /images/p1-card-720.webp 720w"');
    expect(html).toContain('sizes="(min-width: 640px) 33vw, 100vw"');
    expect(html).toContain('alt="A bright kitchen"');
    expect(html).toContain('object-position:30% 40%');
    expect(html).toContain('width="720"');
    expect(html).toContain('height="540"');
  });

  it('at two shapes, the img carries the description and how it loads, and the source does not', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen' }} slot={photoSlot} />);
    const source = /<source\b[^>]*>/.exec(html)![0];
    const img = /<img\b[^>]*>/.exec(html)![0];
    // Each shape brings its own files.
    expect(source).toContain('srcset="/images/p1-hero-phone-640.webp 640w, /images/p1-hero-phone-750.webp 750w, /images/p1-hero-phone-960.webp 960w"');
    expect(img).toContain('srcset="/images/p1-hero-tall-640.webp 640w, /images/p1-hero-tall-960.webp 960w, /images/p1-hero-tall-1280.webp 1280w"');
    // On a <source> the description and how the image loads mean nothing. They belong to the <img>, and an <img>
    // without alt breaks the kit's baseline: a description on every image.
    for (const [name, value] of Object.entries({ alt: '"A bright kitchen"', loading: '"lazy"', decoding: '"async"' })) {
      expect(img).toContain(` ${name}=${value}`);
      expect(source).not.toContain(` ${name}=`);
    }
  });

  it('at two shapes, the source says which files to use and when, and nothing else', () => {
    const html = render(<Photo ctx={ctx} photo={{ photoId: 'p1', alt: 'A bright kitchen', focus: { x: 30, y: 40 } }} slot={photoSlot} />);
    // A <source> inside a <picture> takes no src, which the HTML standard forbids there. Style does nothing on it:
    // the focus point belongs to the <img>.
    expect(/<source\b[^>]*>/.exec(html)![0]).toBe(
      '<source media="(max-width: 879px)" srcset="/images/p1-hero-phone-640.webp 640w, /images/p1-hero-phone-750.webp 750w, /images/p1-hero-phone-960.webp 960w" sizes="100vw" width="960" height="720"/>',
    );
    expect(/<img\b[^>]*>/.exec(html)![0]).toContain('object-position:30% 40%');
  });

  it('at two shapes, a missing photo names the placeholder of the narrow shape on the source', () => {
    // A browser skips a <source> that names no file. If the narrow one named none, a phone would draw the
    // placeholder of the wide shape, which the <img> names.
    const html = render(<Photo ctx={ctx} photo={undefined} slot={photoSlot} />);
    expect(/<source\b[^>]*>/.exec(html)![0]).toBe(
      '<source media="(max-width: 879px)" srcset="/placeholders/placeholder-hero-phone-640.webp 640w, /placeholders/placeholder-hero-phone-750.webp 750w, /placeholders/placeholder-hero-phone-960.webp 960w" sizes="100vw" width="960" height="720"/>',
    );
    expect(/<img\b[^>]*>/.exec(html)![0]).toContain('src="/placeholders/placeholder-hero-tall-1280.webp"');
  });

  it('a missing photo shows the placeholder for the shape', () => {
    const html = render(<Photo ctx={ctx} photo={undefined} shape="card" sizes="100vw" />);
    expect(html).toContain('src="/placeholders/placeholder-card-720.webp"');
    // preact-render-to-string writes an attribute whose value is empty as a bare word: `alt`, and not `alt=""`.
    // Either one says the picture has no description, which is right for a placeholder.
    expect(html).toMatch(/\salt(?:=""|(?=[\s/>]))/);
  });

  it('Icon is decorative and uses the symbol', () => {
    const html = render(<Icon name="phone" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<use href="#i-phone"></use>');
  });

  it('iconSymbols gives one symbol for each icon named, and stops at a name that is not an icon', () => {
    expect(ICON_NAMES).toContain('phone');
    const symbols = iconSymbols(['phone', 'mail', 'phone']);
    expect(symbols.match(/<symbol /g)).toHaveLength(2);
    expect(symbols).toContain('<symbol id="i-phone" viewBox="0 0 24 24">');
    expect(() => iconSymbols(['nope'])).toThrow('There is no icon named "nope".');
  });

  it('Figure and Card render their content', () => {
    expect(render(<Figure value="12" label="Years" />)).toContain('12');
    expect(render(<Card><p>In</p></Card>)).toContain('class="ui-card"');
  });

  // E.4: a layout that writes a marketing line spreads isSample(ctx, section.id, path, value) onto the element that
  // holds the text. A line drawn through a part is exported too, and check-site.mjs finds a line that is still an
  // example by its mark alone, so the mark must come out on the part's own element (issue #71).
  it('Eyebrow and Chip put a mark given to them on the element that holds the text, and nowhere else', () => {
    const mark = marked('eyebrow', 'Family run since 2012');
    expect(mark).toEqual({ 'data-sample': '' });
    const eyebrow = render(<Eyebrow {...mark}>Family run since 2012</Eyebrow>);
    const chip = render(<Chip {...marked('facts.0.label', 'Starting price')}>Starting price</Chip>);
    expect(eyebrow).toBe('<p class="ui-eyebrow" data-sample>Family run since 2012</p>');
    expect(chip).toBe('<span class="ui-chip" data-sample>Starting price</span>');
    expect(eyebrow.match(/data-sample/g)).toHaveLength(1);
    expect(chip.match(/data-sample/g)).toHaveLength(1);
  });

  it('Figure puts a mark on its label, which is the marketing line, and never on the figure, which is a fact', () => {
    const html = render(<Figure value="£100" label="Starting price" {...marked('facts.0.label', 'Starting price')} />);
    expect(html).toBe('<div class="ui-figure"><span class="ui-figure-value">£100</span><span class="ui-figure-label" data-sample>Starting price</span></div>');
    expect(html.match(/data-sample/g)).toHaveLength(1);
  });

  it('a class given to the three parts is added to the class of the element that holds their text', () => {
    expect(render(<Eyebrow class="s-faq-1-eyebrow">Good to know</Eyebrow>)).toContain('class="ui-eyebrow s-faq-1-eyebrow"');
    expect(render(<Chip class="s-faq-1-chip">Since 2012</Chip>)).toContain('class="ui-chip s-faq-1-chip"');
    expect(render(<Figure value="12" label="Years" class="s-faq-1-figure" />)).toContain('class="ui-figure-label s-faq-1-figure"');
  });
});
