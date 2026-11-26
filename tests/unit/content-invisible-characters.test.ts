import { describe, expect, it } from 'vitest';
import type { Content, FaqContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50, the reproduction. A required text made only of invisible characters passes validateContent.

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

const faq = (items: FaqContent['items'], heading = 'Questions'): FaqContent => ({ heading, items });
const answers: FaqContent['items'] = ['Yes.', 'No.', 'On Sundays.'].map((answer) => ({ question: 'Is it so?', answer }));

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#offers' } },
    faq: faq(answers),
    offers: { heading: 'What we do', items: [{ name: 'One', price: { kind: 'quote' } }, { name: 'Two', price: { kind: 'fixed', amount: '45' } }] },
    footer: {},
  },
});

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a required text that holds only characters a reader cannot see', () => {
  it('is a section heading: it is reported as needed, and that blocks sending', () => {
    const content = full();
    content.sections['faq'] = faq(answers, '\u200B');
    expect(reported(content)).toEqual(['REQUIRED faq:heading']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});
