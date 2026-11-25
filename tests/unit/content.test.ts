import { describe, expect, it } from 'vitest';
import type { Design } from '../../src/site/spec/design';
import { type Content, type FaqContent, type OffersContent } from '../../src/site/spec/content';
import { isBlocking, validateContent } from '../../src/site/spec/validate';
import { sampleMarks } from '../../src/site/spec/samples';

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};
const faq = (items: FaqContent['items'], heading = 'Questions'): FaqContent => ({ heading, items });
const offers = (names: string[]): OffersContent => ({
  heading: 'What we do',
  items: names.map((name, i) => ({ name, price: i % 2 ? { kind: 'fixed', amount: '45' } : { kind: 'quote' } })),
});
const withSections = (sections: Content['sections'], site: Content['site'] = { businessName: 'Northside' }): Content => ({
  site,
  sections,
});
const full = () =>
  withSections({
    header: {},
    faq: faq(['a', 'b', 'c'].map((q) => ({ question: `${q}?`, answer: 'Yes.' }))),
    offers: offers(['One', 'Two']),
    footer: {},
  });
const where = (content: Content, code: string) =>
  validateContent(content, design)
    .filter((i) => i.code === code)
    .map((i) => `${i.sectionId}:${i.path}`)
    .sort();

describe('validateContent', () => {
  it('finds nothing wrong with complete content', () => {
    const issues = validateContent(full(), design);
    expect(issues).toEqual([]);
    expect(isBlocking(issues)).toBe(false);
  });

  it('flags a required field that is empty, and that blocks sending', () => {
    const content = full();
    content.sections['faq'] = faq([], '');
    expect(where(content, 'REQUIRED')).toEqual(['faq:heading']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('flags a list that is shorter than its minimum', () => {
    const content = full();
    content.sections['faq'] = faq([{ question: 'a?', answer: 'b' }]);
    expect(where(content, 'TOO_FEW')).toEqual(['faq:items']);
  });

  it('flags text that is too long', () => {
    const content = full();
    content.sections['faq'] = faq([{ question: 'x'.repeat(200), answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'e?',
      answer: 'f',
    }]);
    expect(where(content, 'TOO_LONG')).toEqual(['faq:items.0.question']);
  });

  it('never treats an example of a fact as content', () => {
    const content = full();
    content.site.phone = 'Your phone number'; // the hint shown for the phone field
    const issues = validateContent(content, design);
    expect(issues.filter((i) => i.code === 'EXAMPLE_FACT').map((i) => `${i.sectionId}:${i.path}`)).toEqual(['site:phone']);
    expect(isBlocking(issues)).toBe(true);
  });

  it('needs a description on every photo', () => {
    const content = full();
    content.sections['offers'] = { heading: 'Menu', items: [{ name: 'Pie', photo: { photoId: 'p1', alt: '' } }] };
    expect(where(content, 'REQUIRED')).toEqual(['offers:items.0.photo']);
  });

  it('checks a section it has no rules for as empty', () => {
    const content = full();
    (content.sections as Record<string, unknown>)['reviews'] = { nonsense: true };
    expect(validateContent(content, design).map((i) => i.code)).toEqual([]);
  });
});

describe('sampleMarks', () => {
  it('lists marketing lines that still hold their example, and nothing else', () => {
    const content = full();
    const examples = full();
    examples.sections['faq'] = faq([{ question: 'a?', answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'e?',
      answer: 'f',
    }], 'Questions');
    examples.sections['offers'] = { heading: 'Our services', items: [] };
    content.sections['offers'] = { heading: 'Our services', items: [] };
    content.sections['faq'] = faq([{ question: 'a?', answer: 'b' }, { question: 'c?', answer: 'd' }, {
      question: 'g?',
      answer: 'h',
    }], 'Changed');
    expect(sampleMarks(content, examples, design)).toEqual([{ sectionId: 'offers', path: 'heading', text: 'Our services' }]);
  });

  it('lists nothing for facts and interface text', () => {
    const examples = full();
    const content = full();
    content.sections['faq'] = faq((full().sections['faq'] as FaqContent).items, 'Our own heading');
    content.sections['offers'] = { heading: 'Our own list', items: [] };
    content.sections['header'] = { button: { label: 'Get a quote', target: '#offers' } };
    examples.sections['header'] = { button: { label: 'Get a quote', target: '#offers' } };
    content.site.phone = '416 555 0134';
    examples.site.phone = '416 555 0134';
    expect(sampleMarks(content, examples, design)).toEqual([]);
  });
});
