import { describe, expect, it } from 'vitest';
import type { Content, FooterContent, LocationContent, ReviewsContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #18. The four address fields (a social link, the link to a business's reviews, the link for directions and a
// typed legal link) were checked as plain text. So a design could be sent with `javascript:alert(1)` in one of them,
// and such an address is written into a link as it is: a browser would run the script.
//
// The first block holds the known-bad examples of the refusal, one for each of the four fields with each of the five
// addresses named in the issue. Each must be reported as BAD_FORMAT at its own path, and must stop the design from
// being sent. The second block holds other addresses that are not web addresses, in all four fields at once.
// The last block makes sure that the refusal stops there: a web address is accepted, every other rule for these
// fields is as it was, and a field that holds text is not touched.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'reviews', type: 'reviews', layout: 1 },
    { id: 'location', type: 'location', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const GOOD = 'https://example.com/x';
const SPACES = '   ';

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside', social: [{ label: 'Instagram', url: GOOD }] },
  sections: {
    header: {},
    reviews: {
      source: { platform: 'Trustpilot', url: GOOD },
      reviews: [{ quote: 'Good work.', name: 'Jo' }, { quote: 'Came on time.', name: 'Sam' }],
    },
    location: { directionsUrl: GOOD },
    footer: { legalLinks: [{ label: 'Privacy', url: GOOD }] },
  },
});

/** One address field: what it is, what the form calls it, where an issue about it is reported, and how a value is put into it. */
interface AddressField {
  name: string;
  sectionId: string;
  path: string;
  said: string;
  required: boolean;
  put: (content: Content, url: string) => void;
}

const FIELDS: AddressField[] = [
  {
    name: 'a social link', sectionId: 'site', path: 'social.0.url', said: 'Link', required: true,
    put: (content, url) => { content.site.social![0]!.url = url; },
  },
  {
    name: 'the link to the reviews', sectionId: 'reviews', path: 'source.url', said: 'Link to them', required: false,
    put: (content, url) => { (content.sections['reviews'] as ReviewsContent).source!.url = url; },
  },
  {
    name: 'the link for directions', sectionId: 'location', path: 'directionsUrl', said: 'Link for directions', required: false,
    put: (content, url) => { (content.sections['location'] as LocationContent).directionsUrl = url; },
  },
  {
    name: 'a typed legal link', sectionId: 'footer', path: 'legalLinks.0.url', said: 'Where the link goes', required: true,
    put: (content, url) => { (content.sections['footer'] as FooterContent).legalLinks![0]!.url = url; },
  },
];

/** The five addresses named in the issue, with what each one is. */
const NAMED: [what: string, address: string][] = [
  ['a script address', 'javascript:alert(1)'],
  ['a data address', 'data:text/html,x'],
  ['a script address in another scheme', 'vbscript:x'],
  ['an address with no scheme', '//example.com'],
  ['a bare word', 'example.com'],
];

/** The complete wording with one address changed. */
const withAddress = (field: AddressField, url: string): Content => {
  const content = full();
  field.put(content, url);
  return content;
};

/** Everything validateContent reports, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

for (const field of FIELDS) {
  describe(`the address in ${field.name}`, () => {
    for (const [what, address] of NAMED) {
      it(`refuses ${what}, ${JSON.stringify(address)}: it is reported at its own path, and that blocks sending`, () => {
        const content = withAddress(field, address);
        expect(validateContent(content, design)).toEqual([
          {
            sectionId: field.sectionId,
            path: field.path,
            code: 'BAD_FORMAT',
            message: `${field.said} is a full web address, starting with http:// or https://.`,
          },
        ]);
        expect(isBlocking(validateContent(content, design))).toBe(true);
      });
    }

    it('accepts https://example.com/x and http://example.com, so sending is not blocked', () => {
      for (const good of ['https://example.com/x', 'http://example.com']) {
        const content = withAddress(field, good);
        expect(reported(content), good).toEqual([]);
        expect(isBlocking(validateContent(content, design)), good).toBe(false);
      }
    });
  });
}

describe('other addresses that are not web addresses', () => {
  /** The complete wording with the same address in all four fields. */
  const everywhere = (address: string): Content => {
    const content = full();
    for (const field of FIELDS) field.put(content, address);
    return content;
  };
  const ALL_FOUR = FIELDS.map((field) => `BAD_FORMAT ${field.sectionId}:${field.path}`).sort();

  // A browser drops tabs and line breaks before it reads a scheme, so each of the two addresses with one inside
  // its scheme runs as a script.
  for (const [what, address] of [
    ['a scheme in capital letters', 'JavaScript:alert(1)'],
    ['a script address with spaces around it', '  javascript:alert(1)  '],
    ['a script address with a tab inside its scheme', 'java\tscript:alert(1)'],
    ['a script address with a line break inside its scheme', 'java\nscript:alert(1)'],
    ['a scheme with nothing after it', 'http://'],
    ['a scheme with no slashes', 'https:example.com'],
    ['an address with a space inside it', 'https://exa mple.com/x'],
    ['an address with a port that cannot exist', 'https://example.com:99999'],
    ['an email address', 'mailto:jo@example.com'],
    ['a phone number', 'tel:+15550100'],
    ['a section of the page', '#contact'],
    ['a path with no site', '/about'],
  ] as const) {
    it(`refuses ${what}, ${JSON.stringify(address)}, in each of the four fields`, () => {
      const content = everywhere(address);
      expect(reported(content)).toEqual(ALL_FOUR);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }
});

describe('everything else is as it was', () => {
  it('the hint is still reported as the hint, and as nothing else', () => {
    for (const field of FIELDS) {
      const content = withAddress(field, 'https://');
      expect(reported(content), field.name).toEqual([`EXAMPLE_FACT ${field.sectionId}:${field.path}`]);
      expect(isBlocking(validateContent(content, design)), field.name).toBe(true);
    }
  });

  it('a required address that is empty, or holds only spaces, is still reported as needed', () => {
    for (const field of FIELDS.filter((one) => one.required)) {
      for (const nothing of ['', SPACES]) {
        const content = withAddress(field, nothing);
        expect(reported(content), `${field.name} ${JSON.stringify(nothing)}`).toEqual([`REQUIRED ${field.sectionId}:${field.path}`]);
      }
    }
  });

  it('an optional address that is empty, or holds only spaces, is still left out, and does not block sending', () => {
    for (const field of FIELDS.filter((one) => !one.required)) {
      for (const nothing of ['', SPACES]) {
        const content = withAddress(field, nothing);
        expect(reported(content), field.name).toEqual([]);
        expect(isBlocking(validateContent(content, design)), field.name).toBe(false);
      }
    }
  });

  it('an address as long as the limit allows is accepted, and one character more is still too long', () => {
    const atTheLimit = `https://example.com/${'a'.repeat(280)}`;
    expect(atTheLimit).toHaveLength(300);
    for (const field of FIELDS) {
      expect(reported(withAddress(field, atTheLimit)), field.name).toEqual([]);
      expect(reported(withAddress(field, `${atTheLimit}a`)), field.name).toEqual([`TOO_LONG ${field.sectionId}:${field.path}`]);
    }
  });

  it('an address with spaces around it is trimmed, as text is', () => {
    for (const field of FIELDS) {
      expect(reported(withAddress(field, `  ${GOOD}  `)), field.name).toEqual([]);
    }
  });

  it('a value that is not text is still reported as not text', () => {
    for (const field of FIELDS) {
      const content = withAddress(field, 42 as unknown as string);
      expect(validateContent(content, design), field.name).toEqual([
        { sectionId: field.sectionId, path: field.path, code: 'BAD_FORMAT', message: `${field.said} is text.` },
      ]);
    }
  });

  it('a field that holds text, not an address, is not touched', () => {
    const content = full();
    content.site.phone = 'javascript:alert(1)';
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });
});
