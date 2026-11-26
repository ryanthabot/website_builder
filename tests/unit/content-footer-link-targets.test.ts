import { describe, expect, it } from 'vitest';
import type { Content, FooterContent, HeroContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { SECTION_RULES } from '../../src/site/spec/schema';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #29. Where a typed footer link goes (footer.links.*.target) was a text rule, which checks only that a value
// is there, is not too long and is text. So a design could be sent with `javascript:alert(1)` as a footer link, and
// such an address is written into a link as it is: a browser would run the script. The same hole in the four address
// fields was closed by content-web-addresses.test.ts (#23), which lets through http and https only.
//
// The rule now has the allow-list a button's target has: a section of the page, a phone number, an email address or a
// web address. Anything else is reported as BAD_FORMAT at its own path, which stops the design from being sent.
//
// The first block holds the known-bad examples of the refusal: each must be reported once, at its own path. The
// second block puts a footer link and a button side by side, so that the two agree on where a link may go. The last
// block makes sure that the refusal stops there: every other rule for the field is as it was, and a field that holds
// text is not touched.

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

/** What the form calls the field. */
const SAID = 'Where the link goes can point to a section, a phone number, an email address or a web address.';
/** Where an issue about the first link is reported. */
const AT = 'footer:links.0.target';
const SPACES = '   ';

/** Wording that has nothing wrong with it: one link in the footer. The contact section says yes to its one required switch (#50). */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#contact' } },
    contact: { heading: 'Get in touch', fields: { message: true } },
    footer: { links: [{ label: 'Contact', target: '#contact' }] },
  },
});

const linksOf = (content: Content): NonNullable<FooterContent['links']> => (content.sections['footer'] as FooterContent).links!;

/** The complete wording with the first footer link pointing at `target`. */
const withTarget = (target: string): Content => {
  const content = full();
  linksOf(content)[0]!.target = target;
  return content;
};

/** Everything validateContent reports, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('where a footer link goes', () => {
  it('has nothing wrong with it in the wording every test here starts from', () => {
    expect(reported(full())).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  // A browser drops tabs and line breaks before it reads a scheme, so each of the script addresses with one inside
  // its scheme runs as a script.
  for (const [what, target] of [
    ['a script address', 'javascript:alert(1)'],
    ['a script address in capital letters', 'JavaScript:alert(1)'],
    ['a script address with spaces around it', '  javascript:alert(1)  '],
    ['a script address with a tab inside its scheme', 'java\tscript:alert(1)'],
    ['a script address with a line break inside its scheme', 'java\nscript:alert(1)'],
    ['a data address', 'data:text/html,<script>alert(1)</script>'],
    ['a script address in another scheme', 'vbscript:x'],
    ['a file on the visitor\'s computer', 'file:///C:/Windows/win.ini'],
    ['an address with no scheme', '//example.com'],
    ['a bare word', 'example.com'],
    ['a path with no site', '/about'],
    ['a section without its "#"', 'contact'],
    ['a section written in capital letters', '#Contact'],
    ['a section with a space in it', '#get in touch'],
    ['words that are not a target', 'Call us on Sunday'],
  ] as const) {
    it(`refuses ${what}, ${JSON.stringify(target)}: it is reported once, at its own path, and that blocks sending`, () => {
      const content = withTarget(target);
      expect(validateContent(content, design)).toEqual([
        { sectionId: 'footer', path: 'links.0.target', code: 'BAD_FORMAT', message: SAID },
      ]);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }
});

describe('a footer link goes where a button goes, and nowhere else', () => {
  /** The codes for the hero's button and for the first footer link, when both point at `target`. */
  const verdicts = (target: string): [button: string[], link: string[]] => {
    const content = withTarget(target);
    (content.sections['hero'] as HeroContent).primaryButton.target = target;
    const codes = (path: string): string[] => validateContent(content, design).filter((i) => i.path === path).map((i) => i.code);
    return [codes('primaryButton'), codes('links.0.target')];
  };

  for (const target of [
    '#contact',
    '#get-in-touch',
    'tel:+15550100',
    'tel:+1 (416) 555-0134',
    'mailto:jo@example.com',
    'http://example.com',
    'https://example.com/x',
  ]) {
    it(`accepts ${JSON.stringify(target)}, as a button does`, () => {
      expect(verdicts(target)).toEqual([[], []]);
    });
  }

  for (const target of ['javascript:alert(1)', 'data:text/html,x', 'vbscript:x', '//example.com', 'example.com', 'contact', '#Contact']) {
    it(`refuses ${JSON.stringify(target)}, as a button does`, () => {
      expect(verdicts(target)).toEqual([['BAD_FORMAT'], ['BAD_FORMAT']]);
    });
  }
});

describe('everything else is as it was', () => {
  it('a target that is empty, or holds only spaces, is still reported as needed, and that blocks sending', () => {
    for (const nothing of ['', SPACES]) {
      const content = withTarget(nothing);
      expect(reported(content), JSON.stringify(nothing)).toEqual([`REQUIRED ${AT}`]);
      expect(isBlocking(validateContent(content, design)), JSON.stringify(nothing)).toBe(true);
    }
  });

  it('a target as long as the limit allows is accepted, and one character more is still too long', () => {
    // "https://example.com/" is 20 characters. 120 is the limit.
    const atTheLimit = `https://example.com/${'a'.repeat(100)}`;
    expect(atTheLimit).toHaveLength(120);
    expect(reported(withTarget(atTheLimit))).toEqual([]);
    expect(reported(withTarget(`${atTheLimit}a`))).toEqual([`TOO_LONG ${AT}`]);
  });

  it('spaces around a target are trimmed, as they were for text', () => {
    expect(reported(withTarget(`  #contact${SPACES}`))).toEqual([]);
  });

  it('a value that is not text is still reported as not text', () => {
    expect(validateContent(withTarget(42 as unknown as string), design)).toEqual([
      { sectionId: 'footer', path: 'links.0.target', code: 'BAD_FORMAT', message: 'Where the link goes is text.' },
    ]);
  });

  it('reports each link at its own path, and only the ones that are refused', () => {
    const content = full();
    content.sections['footer'] = {
      links: [
        { label: 'Email us', target: 'javascript:alert(1)' },
        { label: 'Call us', target: 'tel:+15550100' },
        { label: 'Visit us', target: 'data:text/html,x' },
        { label: 'Find us', target: '#contact' },
      ],
    };
    expect(reported(content)).toEqual(['BAD_FORMAT footer:links.0.target', 'BAD_FORMAT footer:links.2.target']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('the text beside a link is not held to the allow-list', () => {
    const content = full();
    content.sections['footer'] = {
      tagline: 'Call us on Sunday',
      copyrightName: 'javascript:alert(1)',
      links: [{ label: 'javascript:alert(1)', target: '#contact' }],
    };
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
  });

  it('is still one rule, with the type that holds the allow-list and nothing else changed', () => {
    expect(SECTION_RULES.footer.fields.find((rule) => rule.path === 'links.*.target')).toEqual({
      path: 'links.*.target',
      kind: 'interface',
      type: 'target',
      label: 'Where the link goes',
      example: '#offers',
      required: true,
      max: 120,
    });
  });
});
