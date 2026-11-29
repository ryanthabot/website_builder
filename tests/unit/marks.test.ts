import { describe, expect, it } from 'vitest';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { WORDS, builderMarks, markWording } from '../../src/builder/marks';
import type { RenderContext } from '../../src/site/contract/section';
import { generateProject, type GenerateInput } from '../../src/site/generator/project';
import { renderBody } from '../../src/site/generator/render';
import { MARK_ON, markInHtml, marked, quietPlaceholders, withMarks } from '../../src/site/spec/marks';
import type { Content, ContentOf } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { projectInput } from '../fixtures/input';

/**
 * Issue #235, decisions A, B and C. The builder shows a marked wording for what a visitor left empty, and a download
 * leaves it out.
 *
 * The words are the builder's (`src/builder/marks.ts`), and a layout never holds one: the builder gives them to the
 * renderer as its marks, and the renderer puts each in its slot where the visitor's own wording is empty. The marks
 * are read from the real renderer, with the reference page of a blank design.
 */

const ctx: RenderContext = { mode: 'preview', href: (target) => target, photoSrc: () => 'x', placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp` };
const download: RenderContext = { ...ctx, mode: 'export' };

/** The reference page of a blank design, as the builder's steps show it. */
const shown = (design: Design, content: Content, examples?: Content): string => renderBody({ design, content, examples, mode: 'preview', ctx: { ...ctx, marks: builderMarks(design) } });
/** The same page as a download writes it. */
const downloaded = (design: Design, content: Content, examples?: Content): string => renderBody({ design, content, examples, mode: 'export', ctx: download });

/** The page of a blank design, as the builder holds it once the visitor has typed nothing. */
function blank(): { design: Design; content: Content } {
  const design = blankDesign();
  return { design, content: ruleExamples(design) };
}

/** A design with every type of section that holds a list, in the layout the builder gives a new section. */
function withLists(): Design {
  const blank = blankDesign();
  return {
    ...blank,
    sections: [
      ...blank.sections.slice(0, 2),
      { id: 'trust', type: 'trust', layout: 1 }, { id: 'offers', type: 'offers', layout: 1 }, { id: 'about', type: 'about', layout: 1 },
      { id: 'process', type: 'process', layout: 1 }, { id: 'features', type: 'features', layout: 1 }, { id: 'gallery', type: 'gallery', layout: 1 },
      { id: 'pricing', type: 'pricing', layout: 1 }, { id: 'reviews', type: 'reviews', layout: 1 }, { id: 'location', type: 'location', layout: 1 },
      blank.sections[2]!, { id: 'cta', type: 'cta', layout: 1 }, blank.sections[3]!, blank.sections[4]!,
    ],
  };
}

/** Every word the builder shows for what is empty. "Price" is left out: a page may say it on its own, as a heading does, and the page is read for the element of a price instead. */
const MARK_WORDS: string[] = [WORDS.businessName, WORDS.photo, 'Your phone number', 'Your email address', 'Your answer', 'A question customers often ask', 'Name of the service or dish', 'One thing that is included', 'What the customer wrote', 'Name of the plan', MARK_ON];

/** What a design with every list still empty and only its name typed holds. */
function nothingTyped(): { design: Design; content: Content } {
  const design = withLists();
  const content = ruleExamples(design);
  return { design, content: { ...content, site: { ...content.site, businessName: 'Northside Café' } } };
}

describe('the marks of what is empty', () => {
  it('hold the builder’s words for the facts, and the plan’s example items for a list the rules require', () => {
    const { design } = blank();
    const marks = markWording(design);
    expect(marks.site.businessName).toBe(marked(WORDS.businessName));
    expect(marks.site.hours).toEqual([{ days: marked('Days'), time: marked('Hours') }]);
    // A question and its answer are facts: the plan gives them a hint and no example, and the hint is what is shown.
    expect(marks.sections.faq).toEqual({ items: Array.from({ length: 3 }, () => ({ question: marked('A question customers often ask'), answer: marked('Your answer') })) });
    // The steps of a contact section are marketing lines: their examples, three of them.
    expect(marks.sections.contact).toEqual({ steps: Array.from({ length: 3 }, () => ({ title: marked('Write to us'), text: marked('Tell us what you need.') })) });
    // The hero, the header and the footer hold no list the marks show.
    expect(marks.sections.hero).toEqual({});
    expect(marks.sections.header).toEqual({});
    expect(marks.sections.footer).toEqual({});
    // The marks of every section are made for a design with every type of section, and a list of photographs is three empty slots.
    const all = markWording(withLists());
    expect(Object.keys(all.sections).sort()).toEqual(withLists().sections.map((section) => section.id).sort());
    expect(all.sections.gallery).toEqual({ photos: [undefined, undefined, undefined] });
    expect((all.sections.offers as ContentOf<'offers'>).items).toHaveLength(3);
    expect((all.sections.offers as ContentOf<'offers'>).items[0]).toEqual({ name: marked('Name of the service or dish'), description: marked('A short line about it.'), price: { kind: 'fixed', amount: marked(WORDS.price) }, highlighted: false });
    expect((all.sections.pricing as ContentOf<'pricing'>).plans![0]).toMatchObject({ name: marked('Name of the plan'), features: Array.from({ length: 3 }, () => marked('One thing the plan includes')) });
    expect(builderMarks(design)).toEqual({ photo: WORDS.photo, wording: marks });
  });

  it('show an empty list as its examples, each marked as an example on the element that holds it', () => {
    const { design, content } = blank();
    const page = shown(design, content, content);
    const faq = page.slice(page.indexOf('id="faq"'), page.indexOf('</main>'));
    expect(faq.match(/<details class="s-faq-1-item"/g)).toHaveLength(3);
    expect(faq.match(/<span data-sample="">A question customers often ask<\/span>/g)).toHaveLength(3);
    expect(faq.match(/<p data-sample="">Your answer<\/p>/g)).toHaveLength(3);
    // Nothing a reader cannot see is left on the page.
    expect(page).not.toContain(MARK_ON);
    expect(page).not.toContain('\uE001');
  });

  it('show an empty fact where the layout draws it, and say nothing where it draws nothing', () => {
    const { design, content } = blank();
    const page = shown(design, content, content);
    // The wordmark of the header and of the footer, and the name in the copyright line.
    expect(page.match(/<p class="s-header-1-brand" data-sample="">Your business name<\/p>/g)).toHaveLength(1);
    expect(page.match(/<p class="s-footer-1-name" data-sample="">Your business name<\/p>/g)).toHaveLength(1);
    expect(page).toContain('<p class="s-footer-1-copy" data-sample="">© 2026 Your business name</p>');
    // The hours the contact section lists: each field of the row is marked where the layout writes it.
    expect(page).toContain('<span data-sample="">Days: Hours</span>');
    // The download of the same page leaves every one of them out: the list of details stands empty, and the name is not there.
    const download = downloaded(design, content, content);
    expect(download).toContain('<p class="s-header-1-brand"></p>');
    expect(download).toContain('<p class="s-footer-1-copy">© 2026 </p>');
    expect(download).toContain('<ul class="s-footer-1-details"></ul>');
    expect(download).not.toContain('data-sample="">Your');
  });

  it('change nothing where nothing is empty: a page whose slots are filled is written the same with the marks and without them', () => {
    const design = withLists();
    const content = buildFixtureContent(design, 'default');
    expect(shown(design, content, content)).toBe(downloaded(design, content, content));
  });

  it('keep what the visitor typed, and fill only what was left empty', () => {
    const design = withLists();
    const typed = ruleExamples(design);
    // One offer with a name and no price, and the hours of the site.
    const offers = { ...typed.sections.offers, items: [{ name: 'Gutter cleaning' }] } as ContentOf<'offers'>;
    const content: Content = { ...typed, site: { ...typed.site, businessName: 'Northside Café' }, sections: { ...typed.sections, offers } };
    const page = withMarks(content, design, markWording(design));
    expect(page.site.businessName).toBe('Northside Café');
    expect(page.site.phone).toBe(marked('Your phone number'));
    // The item keeps its name, takes the mark of a price, and the example of the line it left empty, marked.
    expect((page.sections.offers as ContentOf<'offers'>).items).toEqual([{ name: 'Gutter cleaning', description: marked('A short line about it.'), price: { kind: 'fixed', amount: marked(WORDS.price) } }]);
    // A list that is not empty keeps its own length: the questions of the blank design are filled by the marks, and the one offer stays one.
    expect((page.sections.faq as ContentOf<'faq'>).items).toHaveLength(3);
    expect((page.sections.offers as ContentOf<'offers'>).items).toHaveLength(1);
    // The wording the visitor holds is not changed.
    expect((content.sections.offers as ContentOf<'offers'>).items).toEqual([{ name: 'Gutter cleaning' }]);
  });
});

describe('a photo slot left empty', () => {
  it('is drawn quiet in the builder, with its shape and one line of words, and as the kit’s grey photo in a download', () => {
    const { design, content } = blank();
    const page = shown(design, content, content);
    // The wrapper takes the class of the photo, so the layout's rules give the slot its place and its shape.
    expect(page).toContain('<span class="ui-photo ui-photo-placeholder" data-ph-word="Photo: add yours" role="img" aria-label="Photo: add yours"><picture class="ui-photo">');
    // The grey photo is there, and gives the slot its shape.
    expect(page).toContain('src="placeholder-hero-tall-1280.webp"');
    const download = downloaded(design, content, content);
    expect(download).not.toContain('ui-photo-placeholder');
    expect(download).not.toContain(WORDS.photo);
    expect(download).toContain('<picture class="ui-photo">');
  });
});

describe('a download of a design with empty facts and empty lists', () => {
  it('holds no word of the marks and no example item of an empty list', async () => {
    const { design, content } = nothingTyped();
    const input: GenerateInput = { ...projectInput(), design, content, examples: content, renditions: [] };
    const files = await generateProject(input);
    const text = (path: string): string => {
      const file = files.find((one) => one.path === path);
      if (!file || typeof file.data !== 'string') throw new Error(`${path} is not a text file of the download.`);
      return file.data;
    };
    for (const path of ['public/index.html', 'README.md', 'HANDOFF.md', 'site.config.js', 'check-site.mjs']) {
      for (const word of MARK_WORDS) expect(text(path), `${path} holds "${word}"`).not.toContain(word);
    }
    // The page holds no item of a list that was empty: every list is drawn empty, and the price of an offer is not there to draw.
    const html = text('public/index.html');
    for (const empty of ['<ul class="s-offers-1-grid"></ul>', '<ul class="s-features-1-grid"></ul>', '<ul class="s-gallery-1-grid"></ul>', '<ul class="s-pricing-1-grid"></ul>', '<ul class="s-reviews-1-grid"></ul>', '<div class="s-faq-1-list"></div>', '<ul class="s-contact-1-details"></ul>', '<ul class="s-footer-1-details"></ul>']) {
      expect(html, empty).toContain(empty);
    }
    expect(html).not.toContain('s-offers-1-price');
    // The quiet slot of the builder is nowhere in a download: not its elements, and not its rules.
    expect(text('public/styles.css')).not.toContain('ui-photo-placeholder');
    expect(html).not.toContain('data-ph-word');
    expect(html).not.toContain('role="img"');
  });
});

describe('quietPlaceholders', () => {
  it('wraps a slot that shows a placeholder photo in the quiet slot, and leaves a photo of the client and an image that is no slot as they are', () => {
    const grey = (file: string): boolean => file.startsWith('placeholder-');
    const picture = '<picture class="ui-photo s-x"><source media="(max-width: 879px)" srcset="placeholder-p-640.webp 640w"/><img src="placeholder-t-1280.webp" width="1280" height="1600" alt/></picture>';
    const quiet = (class_: string): string => `<span class="${class_} ui-photo-placeholder" data-ph-word="Photo: add yours" role="img" aria-label="Photo: add yours">`;
    expect(quietPlaceholders(picture, grey, WORDS.photo)).toBe(quiet('ui-photo s-x') + picture + '</span>');
    const image = '<img class="ui-photo s-y" src="placeholder-card-720.webp" alt/>';
    expect(quietPlaceholders(image, grey, WORDS.photo)).toBe(quiet('ui-photo s-y') + image + '</span>');
    const real = '<picture class="ui-photo"><img src="p1-hero-tall-1280.webp" alt="A kitchen"/></picture><img class="i-slot" src="placeholder-a.webp"/>';
    expect(quietPlaceholders(real, grey, WORDS.photo)).toBe(real);
  });
});

describe('markInHtml', () => {
  it('marks the element that holds a marked text, and takes the two characters out', () => {
    expect(markInHtml('<p>' + marked('Price') + '</p>')).toBe('<p data-sample="">Price</p>');
    expect(markInHtml('<span>From ' + marked('Price') + ' a month</span>')).toBe('<span data-sample="">From Price a month</span>');
    // Two marked texts in one element mark it once.
    expect(markInHtml('<li>' + marked('Days') + ': ' + marked('Hours') + '</li>')).toBe('<li data-sample="">Days: Hours</li>');
    // A text after a child of its element: the element is found past the child that closes.
    expect(markInHtml('<p><strong>Open</strong> ' + marked('Days') + '</p>')).toBe('<p data-sample=""><strong>Open</strong> Days</p>');
    expect(markInHtml('<p><b><i>x</i>y</b><br>' + marked('Days') + '</p>')).toBe('<p data-sample=""><b><i>x</i>y</b><br>Days</p>');
  });

  it('unmarks a text that no one element holds alone, and a text in an attribute, and marks nothing there', () => {
    expect(markInHtml(marked('Days'))).toBe('Days');
    expect(markInHtml('<a href="' + marked('#x') + '">' + marked('Services') + '</a>')).toBe('<a href="#x" data-sample="">Services</a>');
  });

  it('gives back a page with nothing marked as it was', () => {
    expect(markInHtml('<p>Price</p><p data-sample>Days</p>')).toBe('<p>Price</p><p data-sample>Days</p>');
  });
});
