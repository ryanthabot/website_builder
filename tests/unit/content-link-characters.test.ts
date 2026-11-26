import { describe, expect, it } from 'vitest';
import type { Content, FooterContent, HeroContent, LocationContent, ReviewsContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50. A link is written with its target as it is. The two branches of the allow-list that take a web address or
// an email address, and the check of the four address fields, kept out whitespace only. So `https://x.test/a"b` passed
// as a button's target, as a footer link and as a web address, and the server ran the same check.
//
// A link holds none of four characters now, in an email address and in a web address: a double quote, an angle
// bracket, a backtick and a backslash. Where a link is written they would end an attribute, open a tag or start an
// escape. No target a business needs holds one of them. Nothing else changes: an apostrophe passes, as it always did.
//
// The first two blocks hold the known-bad examples: each of the four characters, in every place a link goes, and in
// an email address. Each must be reported once, as BAD_FORMAT at its own path, and must stop the design from being
// sent. The last block is what is known good beside it.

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
/** What the issue says of a web address, and of a target. */
const IS_AN_ADDRESS = 'is a full web address, starting with http:// or https://.';
const CAN_POINT = 'can point to a section, a phone number, an email address or a web address.';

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

/** One place a link goes: what it is, where an issue about it is reported, what the issue says, and how a test writes in it. */
interface Place {
  /** What the field is, for the name of a test. */
  name: string;
  sectionId: string;
  path: string;
  /** What the form calls the field. */
  said: string;
  /** Whether the field takes a web address only, or a target: a section, a phone number, an email address or a web address. */
  takes: 'address' | 'target';
  put: (content: Content, link: string) => void;
}

const PLACES: Place[] = [
  {
    name: 'a social link', sectionId: 'site', path: 'social.0.url', said: 'Link', takes: 'address',
    put: (content, link) => { content.site.social![0]!.url = link; },
  },
  {
    name: 'the link to the reviews', sectionId: 'reviews', path: 'source.url', said: 'Link to them', takes: 'address',
    put: (content, link) => { (content.sections['reviews'] as ReviewsContent).source!.url = link; },
  },
  {
    name: 'the link for directions', sectionId: 'location', path: 'directionsUrl', said: 'Link for directions', takes: 'address',
    put: (content, link) => { (content.sections['location'] as LocationContent).directionsUrl = link; },
  },
  {
    name: 'a typed legal link', sectionId: 'footer', path: 'legalLinks.0.url', said: 'Where the link goes', takes: 'address',
    put: (content, link) => { (content.sections['footer'] as FooterContent).legalLinks![0]!.url = link; },
  },
  {
    name: "a button's target", sectionId: 'hero', path: 'primaryButton', said: 'Main button', takes: 'target',
    put: (content, link) => { (content.sections['hero'] as HeroContent).primaryButton.target = link; },
  },
  {
    name: 'a footer link', sectionId: 'footer', path: 'links.0.target', said: 'Where the link goes', takes: 'target',
    put: (content, link) => { (content.sections['footer'] as FooterContent).links![0]!.target = link; },
  },
];

/** The four characters, each with what it is. */
const REFUSED: [kind: string, character: string][] = [
  ['a double quote', '"'],
  ['an opening angle bracket', '<'],
  ['a closing angle bracket', '>'],
  ['a backtick', '`'],
  ['a backslash', '\\'],
];

/** The complete wording with `link` in `place`, and nothing else changed. */
const withLink = (place: Place, link: string): Content => {
  const content = full();
  place.put(content, link);
  return content;
};

/** The one issue a place reports about its link: BAD_FORMAT at its path, with what the form says of that field. */
const badFormatIn = (place: Place) => ({
  sectionId: place.sectionId,
  path: place.path,
  code: 'BAD_FORMAT',
  message: place.takes === 'address' ? `${place.said} ${IS_AN_ADDRESS}` : `${place.said} ${CAN_POINT}`,
});

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a link that holds a character no link can hold', () => {
  it('finds nothing wrong with the wording every test here starts from', () => {
    expect(reported(full())).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  // One test for each character, so that a character which stops being refused is named.
  for (const [kind, character] of REFUSED) {
    it(`refuses a web address with ${kind} in it, wherever the link goes, and that blocks sending`, () => {
      for (const place of PLACES) {
        const content = withLink(place, `https://x.test/a${character}b`);
        expect(validateContent(content, design), place.name).toEqual([badFormatIn(place)]);
        expect(isBlocking(validateContent(content, design)), place.name).toBe(true);
      }
    });

    it(`refuses an email address with ${kind} in it, wherever a link goes to it, and that blocks sending`, () => {
      for (const place of PLACES.filter((one) => one.takes === 'target')) {
        const content = withLink(place, `mailto:jo${character}doe@example.com`);
        expect(validateContent(content, design), place.name).toEqual([badFormatIn(place)]);
        expect(isBlocking(validateContent(content, design)), place.name).toBe(true);
      }
    });
  }

  it('refuses the same address in every place at once, each at its own path', () => {
    const content = full();
    for (const place of PLACES) place.put(content, 'https://x.test/a\\b');
    expect(reported(content)).toEqual(
      PLACES.map((place) => `BAD_FORMAT ${place.sectionId}:${place.path}`).sort(),
    );
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});

describe('what is known good beside it', () => {
  it('accepts a web address with an apostrophe in it, wherever the link goes', () => {
    for (const place of PLACES) {
      for (const address of ["https://example.com/it's-here", "https://example.com/search?name=O'Brien&sort=price"]) {
        const content = withLink(place, address);
        expect(reported(content), `${place.name}: ${address}`).toEqual([]);
        expect(isBlocking(validateContent(content, design)), `${place.name}: ${address}`).toBe(false);
      }
    }
  });

  it('accepts the other characters a web address is made of', () => {
    // Letters outside a to z, a query, a fragment, and the marks a path may hold.
    const addresses = [
      'https://example.com',
      'http://example.com',
      'https://example.com/a-b_c.d~e%f,g;h=i?j&k#top',
      'https://例え.jp/道',
      'https://example.com/(tickets)',
      'https://example.com/[about]',
    ];
    for (const place of PLACES) {
      for (const address of addresses) {
        expect(reported(withLink(place, address)), `${place.name}: ${address}`).toEqual([]);
      }
    }
  });

  it('accepts a section, a phone number and an email address as a target, as before', () => {
    for (const place of PLACES.filter((one) => one.takes === 'target')) {
      for (const target of ['#footer', 'tel:+1 (416) 555-0134', 'mailto:jo@example.com', "mailto:jo.o'brien@example.com"]) {
        expect(reported(withLink(place, target)), `${place.name}: ${target}`).toEqual([]);
      }
    }
  });

  it('still refuses a web address with a space inside it, and one with no scheme', () => {
    for (const place of PLACES) {
      expect(reported(withLink(place, 'https://exa mple.com/x')), place.name).toEqual([`BAD_FORMAT ${place.sectionId}:${place.path}`]);
      expect(reported(withLink(place, 'javascript:alert(1)')), place.name).toEqual([`BAD_FORMAT ${place.sectionId}:${place.path}`]);
    }
  });

  it('does not hold a field that holds text to the rule, whatever characters the text has', () => {
    const content = full();
    content.site.businessName = 'The "Best" Café <est. 2012>';
    content.site.tagline = "Don't `wait` \\ today";
    content.site.phone = 'Call "now" <or later>';
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });
});
