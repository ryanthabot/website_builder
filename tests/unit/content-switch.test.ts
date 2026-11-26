import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50, the reproduction. A required switch that is not set is never reported.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'contact', type: 'contact', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

/** Wording that has nothing wrong with it, except for what a test changes. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#contact' } },
    contact: { heading: 'Get in touch', fields: { phone: true } },
    footer: {},
  },
});

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a required switch that is not set', () => {
  it('is reported as needed at its path, and that blocks sending', () => {
    const content = full();
    expect(reported(content)).toEqual(['REQUIRED contact:fields.message']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});
