import { describe, expect, it } from 'vitest';
import type {
  Content, HeroContent, OffersContent, PricingContent, ReviewsContent, TrustContent,
} from '../../src/site/spec/content';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #22. validateContent refuses a fact with EXAMPLE_FACT when its value is the same as its hint. That is how it
// tells an example that was never replaced from wording. The hints were ready-made values, such as "9am to 5pm" or
// "4.9". So a visitor who typed one of them as their real answer could not send the design, and the message asked for
// the real one.
//
// A hint is now a description of what the field wants, such as "Your opening hours". Nobody types a description into
// a field. So a value that is the same as its hint is always an example that was never replaced, and the check itself
// is as it was.
//
// The first block holds the nine cases the report of pull request #13 measured. Each is wording a visitor would type.
// Each must pass validateContent with nothing reported, so that it does not block sending. The second block makes sure
// the check still does its work: for every fact that has a hint, a field that still shows the hint is reported as
// EXAMPLE_FACT, at its own path and as nothing else, and that blocks sending. The third block holds every hint to the
// descriptions agreed for the issue, so that a ready-made value cannot return unnoticed.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'trust', type: 'trust', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'pricing', type: 'pricing', layout: 1 },
    { id: 'reviews', type: 'reviews', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside', hours: [{ days: 'Weekdays', time: '8:30 to 4:30' }] },
  sections: {
    header: {},
    hero: {
      headline: 'Done right, the first time.',
      primaryButton: { label: 'Get a quote', target: '#contact' },
      facts: [{ value: '20 years', label: 'In the trade' }],
    },
    trust: {
      figures: [{ value: '25', label: 'Years in business' }],
      badges: [{ icon: 'badge-check', text: 'Licensed' }],
    },
    offers: { heading: 'What we do', items: [{ name: 'Fix a tap', price: { kind: 'fixed', amount: '45' }, tags: ['New'] }] },
    pricing: {
      heading: 'Simple prices',
      plans: [
        { name: 'Basic', price: { kind: 'fixed', amount: '45' }, features: ['One room'] },
        { name: 'Full', price: { kind: 'quote' }, period: '/ hour', features: ['Whole home'] },
      ],
    },
    reviews: {
      source: { platform: 'Trustpilot', rating: '4.8' },
      reviews: [
        { quote: 'Good work.', name: 'Jo', date: 'May 2026' },
        { quote: 'Came on time.', name: 'Sam' },
      ],
    },
    footer: {},
  },
});

/** What a path holds inside a value, or undefined when nothing is there. */
const at = (root: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | null | undefined)?.[key], root);

/** The site's own wording, or one section's. */
const rootOf = (content: Content, sectionId: string): unknown =>
  sectionId === 'site' ? content.site : content.sections[sectionId];

/** One case: what the visitor typed, each value with its own path, and how it is typed into the wording. */
interface Typed {
  /** What was typed, as the issue names it. */
  what: string;
  /** Each value, and where it went, as "section:path". */
  typed: [value: string, where: string][];
  put: (content: Content) => void;
}

const CASES: Typed[] = [
  {
    what: 'opening hours',
    typed: [
      ['Monday to Friday', 'site:hours.0.days'],
      ['9am to 5pm', 'site:hours.0.time'],
    ],
    put: (content) => { content.site.hours![0] = { days: 'Monday to Friday', time: '9am to 5pm' }; },
  },
  {
    what: 'a review from Google',
    typed: [['Google', 'reviews:source.platform']],
    put: (content) => { (content.sections['reviews'] as ReviewsContent).source!.platform = 'Google'; },
  },
  {
    what: 'a rating',
    typed: [['4.9', 'reviews:source.rating']],
    put: (content) => { (content.sections['reviews'] as ReviewsContent).source!.rating = '4.9'; },
  },
  {
    what: 'a date on a review',
    typed: [['March 2026', 'reviews:reviews.0.date']],
    put: (content) => { (content.sections['reviews'] as ReviewsContent).reviews[0]!.date = 'March 2026'; },
  },
  {
    what: 'a tag on an item',
    typed: [['Popular', 'offers:items.0.tags.0']],
    put: (content) => { (content.sections['offers'] as OffersContent).items[0]!.tags![0] = 'Popular'; },
  },
  {
    what: 'a figure',
    typed: [['12', 'trust:figures.0.value']],
    put: (content) => { (content.sections['trust'] as TrustContent).figures![0]!.value = '12'; },
  },
  {
    what: 'a badge',
    typed: [['Fully insured', 'trust:badges.0.text']],
    put: (content) => { (content.sections['trust'] as TrustContent).badges![0]!.text = 'Fully insured'; },
  },
  {
    what: 'what a price is per',
    typed: [['/ visit', 'pricing:plans.0.period']],
    put: (content) => { (content.sections['pricing'] as PricingContent).plans[0]!.period = '/ visit'; },
  },
  {
    what: 'a figure in the hero',
    typed: [['From $75', 'hero:facts.0.value']],
    put: (content) => { (content.sections['hero'] as HeroContent).facts![0]!.value = 'From $75'; },
  },
];

describe('wording a visitor would type', () => {
  it('has nothing else wrong with it, before any of it is typed', () => {
    expect(validateContent(full(), design)).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  for (const { what, typed, put } of CASES) {
    const said = typed.map(([value]) => `"${value}"`).join(' and ');

    it(`accepts ${what}, ${said}: nothing is reported, so sending is not blocked`, () => {
      const content = full();
      put(content);
      // Each value is where its case says, so what follows is about it.
      for (const [value, where] of typed) {
        const [sectionId, path] = where.split(':') as [string, string];
        expect(at(rootOf(content, sectionId), path)).toBe(value);
      }
      expect(validateContent(content, design)).toEqual([]);
      expect(isBlocking(validateContent(content, design))).toBe(false);
    });
  }
});

/** A rule of a fact that has a hint. */
type Hinted = FieldRule & { hint: string };
const hasHint = (rule: FieldRule): rule is Hinted => rule.kind === 'fact' && typeof rule.hint === 'string';

/** Every fact that has a hint, in the order of the schema: the site's own first, then each section's. */
const HINTS: { sectionId: string; rule: Hinted }[] = [
  ...SITE_RULES.filter(hasHint).map((rule) => ({ sectionId: 'site' as const, rule })),
  ...Object.entries(SECTION_RULES).flatMap(([type, { fields }]) =>
    fields.filter(hasHint).map((rule) => ({ sectionId: type, rule })),
  ),
];

/** A design with one section of every type, so that every rule of the schema can be reached. */
const everySection: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
};

/** Puts a value where a path says, making the lists and the objects on the way: "hours.0.time" is the time of the first row of the hours. */
function put(root: unknown, path: string, value: string): void {
  const holder = root as Record<string, unknown>;
  const [head, ...rest] = path.split('.');
  if (rest.length === 0) {
    holder[head!] = value;
    return;
  }
  // A number comes next, so what is here is a list. Anything else is an object.
  const child = (holder[head!] ??= /^\d+$/.test(rest[0]!) ? [] : {}) as Record<string, unknown>;
  put(child, rest.join('.'), value);
}

for (const { sectionId, rule } of HINTS) {
  // The first item of every list: "items.*.tags.*" is "items.0.tags.0".
  const path = rule.path.replaceAll('*', '0');
  /** Wording with nothing typed, and the hint left in this one field. */
  const content = (): Content => {
    const out: Content = { site: { businessName: 'Northside' }, sections: Object.fromEntries(SECTION_TYPES.map((type) => [type, {}])) };
    put(rootOf(out, sectionId), path, rule.hint);
    return out;
  };

  describe(`a field that still shows its hint: ${sectionId} ${rule.path}`, () => {
    it('is reported as EXAMPLE_FACT, at its own path and as nothing else, and that blocks sending', () => {
      const made = content();
      expect(at(rootOf(made, sectionId), path)).toBe(rule.hint);
      const issues = validateContent(made, everySection);
      expect(issues.filter((i) => i.sectionId === sectionId && i.path === path)).toEqual([
        {
          sectionId,
          path,
          code: 'EXAMPLE_FACT',
          message: `${rule.label} still shows the hint. Type the real one, or leave it empty.`,
        },
      ]);
      expect(isBlocking(issues)).toBe(true);
    });
  });
}

describe('the hint of every fact', () => {
  it('is a description of what the field wants, and one of these', () => {
    // The four addresses keep "https://". It is how every web address starts, and no link is only that, so it is
    // never an answer a visitor types.
    expect(HINTS.map(({ sectionId, rule }) => `${sectionId} ${rule.path}: ${rule.hint}`)).toEqual([
      'site businessName: Your business or trading name',
      'site phone: Your phone number',
      'site email: Your email address',
      'site areas.*: One town or region',
      'site hours.*.days: Your opening days',
      'site hours.*.time: Your opening hours',
      'site social.*.url: https://',
      'hero facts.*.value: Your figure',
      'trust figures.*.value: Your figure',
      'trust badges.*.text: One thing people can trust you for',
      'offers items.*.name: Name of the service or dish',
      'offers items.*.tags.*: A label for this item',
      'offers items.*.group: Category, such as Starters',
      // The optional names of issue #217: each a description of what the field wants, as the others are.
      'about dates.*: Year, month and day',
      'about ownerName: Your name, as the owner signs it',
      'about pullQuote.attribution: Name',
      'about figures.*.value: Your figure',
      'about team.*.name: Full name',
      'about team.*.role: Job title',
      'about badges.*: One thing people can trust you for',
      'features items.*.title: One thing that is included',
      'features items.*.text: A line about it',
      'features items.*.group: Such as "At your home"',
      'pricing plans.*.name: Name of the plan',
      'pricing plans.*.period: What a price is for',
      'pricing plans.*.features.*: One thing the plan includes',
      'reviews source.platform: The site your reviews are on',
      'reviews source.url: https://',
      'reviews source.rating: A rating',
      'reviews reviews.*.quote: What the customer wrote',
      'reviews reviews.*.name: First name',
      'reviews reviews.*.context: Their situation or the job, in a few words',
      'reviews reviews.*.date: Month and year',
      'location areas.*: One town or region',
      'location directionsUrl: https://',
      'location places.*.name: Town or branch, such as "Bakertown"',
      'location places.*.address: Street, town and postal code',
      'location places.*.hours.*.days: Your opening days',
      'location places.*.hours.*.time: Your opening hours',
      'location places.*.directionsUrl: https://',
      'faq items.*.question: A question customers often ask',
      'faq items.*.answer: Your answer',
      'footer copyrightName: Trading name, if different',
      'footer legalLinks.*.url: https://',
    ]);
  });
});
