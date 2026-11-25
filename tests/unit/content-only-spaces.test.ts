import { describe, expect, it } from 'vitest';
import type { Content, FaqContent, HeroContent, OffersContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #14. A required text field that holds only spaces was let through: only the label of a button and the
// description of a photo were trimmed before they were checked, and other text was not. So a site could be sent with
// a heading or a business name that looks empty.
//
// The first four tests are the known-bad examples of that refusal. They are the four cases the report of pull request
// #13 measured: the business name, a section heading, a required answer and the hero headline. Each must be reported
// as REQUIRED at its own path, and must stop the design from being sent. The last four make sure that the refusal
// stops there: wording that says something is still accepted and measured without the spaces, the length rule is as
// it was, something that is not text is still refused as before, and an optional field left empty is still left out.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const SPACES = '   ';
const faq = (items: FaqContent['items'], heading = 'Questions'): FaqContent => ({ heading, items });
const hero = (headline = 'Done right, the first time.'): HeroContent => ({ headline, primaryButton: { label: 'Get a quote', target: '#offers' } });
const offers = (names: string[]): OffersContent => ({
  heading: 'What we do',
  items: names.map((name, i) => ({ name, price: i % 2 ? { kind: 'fixed', amount: '45' } : { kind: 'quote' } })),
});
const answers: FaqContent['items'] = ['Yes.', 'No.', 'On Sundays.'].map((answer) => ({ question: 'Is it so?', answer }));

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: { header: {}, hero: hero(), faq: faq(answers), offers: offers(['One', 'Two']), footer: {} },
});

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a required text field that holds only spaces', () => {
  it('is the business name: it is reported as needed, and that blocks sending', () => {
    const content = full();
    content.site.businessName = SPACES;
    expect(reported(content)).toEqual(['REQUIRED site:businessName']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('is a section heading: it is reported as needed, and that blocks sending', () => {
    const content = full();
    content.sections['faq'] = faq(answers, SPACES);
    expect(reported(content)).toEqual(['REQUIRED faq:heading']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('is a required answer: it is reported as needed, and that blocks sending', () => {
    const content = full();
    content.sections['faq'] = faq([{ question: 'Is it so?', answer: SPACES }, ...answers.slice(1)]);
    expect(reported(content)).toEqual(['REQUIRED faq:items.0.answer']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('is the hero headline: it is reported as needed, and that blocks sending', () => {
    const content = full();
    content.sections['hero'] = hero(SPACES);
    expect(reported(content)).toEqual(['REQUIRED hero:headline']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});

describe('everything else is as it was', () => {
  it('a required field with words and spaces around them is accepted, and measured without the spaces', () => {
    const content = full();
    // The most characters a business name allows, with spaces around them.
    content.site.businessName = `  ${'x'.repeat(60)}  `;
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });

  it('one character too many is still too long', () => {
    const content = full();
    content.site.businessName = 'x'.repeat(61);
    expect(reported(content)).toEqual(['TOO_LONG site:businessName']);
  });

  it('a field that is not text is still reported as not text', () => {
    const content = full();
    content.site.businessName = 42 as unknown as string;
    expect(reported(content)).toEqual(['BAD_FORMAT site:businessName']);
  });

  it('an optional field of only spaces is still not reported, and does not block sending', () => {
    const content = full();
    content.site.tagline = SPACES;
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });
});
