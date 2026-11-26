import { describe, expect, it } from 'vitest';
import type { Content, FooterContent, LocationContent, ReviewsContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50, the reproduction. A typed target and a web address take a double quote, an angle bracket, a backtick
// and a backslash.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'reviews', type: 'reviews', layout: 1 },
    { id: 'location', type: 'location', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const GOOD = 'https://example.com/x';

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside', social: [{ label: 'Instagram', url: GOOD }] },
  sections: {
    header: {},
    hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#footer' } },
    reviews: {
      source: { platform: 'Trustpilot', url: GOOD },
      reviews: [{ quote: 'Good work.', name: 'Jo' }, { quote: 'Came on time.', name: 'Sam' }],
    },
    location: { directionsUrl: GOOD },
    footer: { links: [{ label: 'Contact', target: '#hero' }], legalLinks: [{ label: 'Privacy', url: GOOD }] },
  },
});

/** The complete wording with the same address in every place a link goes. */
const everywhere = (address: string): Content => {
  const content = full();
  content.site.social![0]!.url = address;
  (content.sections['hero'] as { primaryButton: { target: string } }).primaryButton.target = address;
  (content.sections['reviews'] as ReviewsContent).source!.url = address;
  (content.sections['location'] as LocationContent).directionsUrl = address;
  const footer = content.sections['footer'] as FooterContent;
  footer.links![0]!.target = address;
  footer.legalLinks![0]!.url = address;
  return content;
};

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a link with a double quote in it', () => {
  it('is refused wherever it goes, and that blocks sending', () => {
    const content = everywhere('https://x.test/a"b');
    expect(reported(content)).toEqual([
      'BAD_FORMAT footer:legalLinks.0.url',
      'BAD_FORMAT footer:links.0.target',
      'BAD_FORMAT hero:primaryButton',
      'BAD_FORMAT location:directionsUrl',
      'BAD_FORMAT reviews:source.url',
      'BAD_FORMAT site:social.0.url',
    ]);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});
