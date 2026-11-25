// Probe for Task 1.3. Not committed.
// Runs known-bad content through validateContent, one case per line, and expects the issue code and its place.
// With mutate.mjs it also shows that every place in validate.ts that reports an issue is proven able to fail.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  CtaContent, Content, FaqContent, HeroContent, OffersContent, PhotoRef, Price, PricingContent, ReviewsContent, TrustContent,
} from '@spec/content';
import type { Design } from '@spec/design';
import { sampleMarks } from '@spec/samples';
import { isBlocking, validateContent, type IssueCode } from '@spec/validate';
import { SECTION_RULES } from '@spec/schema';

const out = process.env.PROBE_OUT!;
const x = (n: number) => 'x'.repeat(n);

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
    { id: 'cta', type: 'cta', layout: 1 },
    { id: 'contact', type: 'contact', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};
const plan = (name: string, price?: Price): PricingContent['plans'][number] => (price ? { name, price, features: ['One visit'] } : { name, features: ['One visit'] });
const base = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Done right', primaryButton: { label: 'Get a quote', target: '#contact' }, facts: [{ value: '20', label: 'Years in business' }] },
    trust: {
      figures: [{ value: '15', label: 'Years in business' }],
      badges: [{ icon: 'badge-check', text: 'Family run' }],
      logos: [{ photoId: 'logo-1', alt: 'The Northside logo' }],
    },
    offers: {
      heading: 'What we do',
      items: [
        { name: 'One', price: { kind: 'fixed', amount: '45' }, tags: ['Local'] },
        { name: 'Two', price: { kind: 'range', low: '125', high: '175' } },
        { name: 'Three', price: { kind: 'from', amount: '75' } },
        { name: 'Four', price: { kind: 'quote' } },
      ],
    },
    pricing: { heading: 'Simple prices', plans: [plan('Basic', { kind: 'fixed', amount: '45' }), plan('Full', { kind: 'quote' })] },
    reviews: {
      source: { platform: 'Trustpilot', rating: '4.8' },
      reviews: [{ quote: 'Great work.', name: 'Sam', date: 'June 2026' }, { quote: 'Came on time.', name: 'Jo' }],
    },
    cta: { heading: 'Ready when you are.', button: { label: 'Get a quote', target: '#contact' } },
    contact: { heading: 'Get in touch', fields: { message: true } },
    faq: { heading: 'Questions', items: [{ question: 'a?', answer: 'Yes.' }, { question: 'b?', answer: 'Yes.' }, { question: 'c?', answer: 'Yes.' }] },
    footer: {},
  },
});
const hero = (c: Content) => c.sections['hero'] as HeroContent;
const trust = (c: Content) => c.sections['trust'] as TrustContent;
const offers = (c: Content) => c.sections['offers'] as OffersContent;
const pricing = (c: Content) => c.sections['pricing'] as PricingContent;
const reviews = (c: Content) => c.sections['reviews'] as ReviewsContent;
const cta = (c: Content) => c.sections['cta'] as CtaContent;
const faq = (c: Content) => c.sections['faq'] as FaqContent;
const questions = (...list: string[]) => list.map((question) => ({ question, answer: 'Yes.' }));

type Change = (c: Content) => void;
const bad: [IssueCode, string, Change, string[]][] = [
  ['REQUIRED', 'no business name', (c) => { c.site.businessName = ''; }, ['REQUIRED@site:businessName']],
  ['REQUIRED', 'a heading left blank', (c) => { faq(c).heading = ''; }, ['REQUIRED@faq:heading']],
  ['REQUIRED', 'no main button on the hero', (c) => { delete hero(c).primaryButton; }, ['REQUIRED@hero:primaryButton']],
  ['REQUIRED', 'a button with no words on it', (c) => { cta(c).button = { label: ' ', target: '#contact' }; }, ['REQUIRED@cta:button']],
  ['REQUIRED', 'a photo with no description', (c) => { offers(c).items[0]!.photo = { photoId: 'p1', alt: ' ' }; }, ['REQUIRED@offers:items.0.photo']],
  ['REQUIRED', 'a photo with no picture behind it', (c) => { offers(c).items[0]!.photo = { photoId: '', alt: 'A pie' }; }, ['REQUIRED@offers:items.0.photo']],
  ['REQUIRED', 'an empty place in a list of logos', (c) => { trust(c).logos = [null as unknown as PhotoRef]; }, ['REQUIRED@trust:logos.0']],
  ['REQUIRED', 'a figure with no number', (c) => { hero(c).facts = [{ value: '', label: 'Years' }]; }, ['REQUIRED@hero:facts.0.value']],
  ['REQUIRED', 'an address with no town', (c) => { c.site.address = { line1: '1 Main St', city: '' }; }, ['REQUIRED@site:address.city']],
  ['REQUIRED', 'a plan with no price', (c) => { pricing(c).plans = [plan('Basic'), plan('Full', { kind: 'quote' })]; }, ['REQUIRED@pricing:plans.0.price']],
  ['TOO_FEW', 'one question', (c) => { faq(c).items = questions('a?'); }, ['TOO_FEW@faq:items']],
  ['TOO_FEW', 'two questions', (c) => { faq(c).items = questions('a?', 'b?'); }, ['TOO_FEW@faq:items']],
  ['TOO_FEW', 'nothing for sale', (c) => { offers(c).items = []; }, ['TOO_FEW@offers:items']],
  ['TOO_LONG', 'a question of 121 characters', (c) => { faq(c).items = questions(x(121), 'b?', 'c?'); }, ['TOO_LONG@faq:items.0.question']],
  ['TOO_LONG', '25 characters on a button', (c) => { cta(c).button.label = x(25); }, ['TOO_LONG@cta:button']],
  ['TOO_LONG', 'a business name of 61 characters', (c) => { c.site.businessName = x(61); }, ['TOO_LONG@site:businessName']],
  ['TOO_MANY', '13 questions', (c) => { faq(c).items = questions(...Array.from({ length: 13 }, (_, i) => `q${i}?`)); }, ['TOO_MANY@faq:items']],
  ['BAD_FORMAT', 'a button that points nowhere', (c) => { cta(c).button.target = 'nope'; }, ['BAD_FORMAT@cta:button']],
  ['BAD_FORMAT', 'a phone number too short to be one', (c) => { hero(c).primaryButton.target = 'tel:1'; }, ['BAD_FORMAT@hero:primaryButton']],
  ['BAD_FORMAT', 'a price that is not a number', (c) => { offers(c).items[0]!.price = { kind: 'fixed', amount: 'abc' }; }, ['BAD_FORMAT@offers:items.0.price']],
  ['BAD_FORMAT', 'a price with one decimal', (c) => { offers(c).items[0]!.price = { kind: 'fixed', amount: '45.5' }; }, ['BAD_FORMAT@offers:items.0.price']],
  ['BAD_FORMAT', 'a price of seven digits', (c) => { offers(c).items[0]!.price = { kind: 'fixed', amount: '1234567' }; }, ['BAD_FORMAT@offers:items.0.price']],
  ['BAD_FORMAT', 'a price of an unknown kind', (c) => { offers(c).items[0]!.price = { kind: 'hourly' } as unknown as Price; }, ['BAD_FORMAT@offers:items.0.price']],
  ['BAD_FORMAT', 'an icon that is a number', (c) => { trust(c).badges[0]!.icon = 5 as unknown as string; }, ['BAD_FORMAT@trust:badges.0.icon']],
  ['BAD_FORMAT', 'an answer that is not text', (c) => { faq(c).items[1]!.answer = 42 as unknown as string; }, ['BAD_FORMAT@faq:items.1.answer']],
  ['EXAMPLE_FACT', 'the phone hint left in the field as its value', (c) => { c.site.phone = '555-0100'; }, ['EXAMPLE_FACT@site:phone']],
  ['EXAMPLE_FACT', 'the email hint left in the field as its value', (c) => { c.site.email = 'you@yourbusiness.com'; }, ['EXAMPLE_FACT@site:email']],
];
const good: [string, Change][] = [
  ['a question of 120 characters', (c) => { faq(c).items = questions(x(120), 'b?', 'c?'); }],
  ['24 characters on a button', (c) => { cta(c).button.label = x(24); }],
  ['a business name of 60 characters', (c) => { c.site.businessName = x(60); }],
  ['12 questions', (c) => { faq(c).items = questions(...Array.from({ length: 12 }, (_, i) => `q${i}?`)); }],
  ['a price of 45.00', (c) => { offers(c).items[0]!.price = { kind: 'fixed', amount: '45.00' }; }],
  ['a price of 123456', (c) => { offers(c).items[0]!.price = { kind: 'fixed', amount: '123456' }; }],
  ['a button that dials a number', (c) => { cta(c).button.target = 'tel:+1 416 555 0134'; }],
  ['a button that opens an email', (c) => { cta(c).button.target = 'mailto:sam@example.com'; }],
  ['a button that opens a web address', (c) => { cta(c).button.target = 'https://example.com/menu'; }],
  ['a button that points to a section id of 24 characters', (c) => { cta(c).button.target = '#a-0123456789012345678901'; }],
  ['a photo with a description and a focus point', (c) => { offers(c).items[0]!.photo = { photoId: 'p1', alt: 'A pie', focus: { x: 50, y: 50 } }; }],
  ['a phone number the visitor typed, which is not the hint', (c) => { c.site.phone = '416 555 0134'; }],
  ['a heading with a space at each end', (c) => { faq(c).heading = ' Questions '; }],
];

// A value a business might really type, which happens to be the hint of its field.
const sameAsHint: [string, Change, string[]][] = [
  ['hours: Monday to Friday, 9am to 5pm', (c) => { c.site.hours = [{ days: 'Monday to Friday', time: '9am to 5pm' }]; }, ['EXAMPLE_FACT@site:hours.0.days', 'EXAMPLE_FACT@site:hours.0.time']],
  ['reviews from Google', (c) => { reviews(c).source!.platform = 'Google'; }, ['EXAMPLE_FACT@reviews:source.platform']],
  ['a rating of 4.9', (c) => { reviews(c).source!.rating = '4.9'; }, ['EXAMPLE_FACT@reviews:source.rating']],
  ['a review dated March 2026', (c) => { reviews(c).reviews[0]!.date = 'March 2026'; }, ['EXAMPLE_FACT@reviews:reviews.0.date']],
  ['an item tagged Popular', (c) => { offers(c).items[0]!.tags = ['Popular']; }, ['EXAMPLE_FACT@offers:items.0.tags.0']],
  ['a figure of 12', (c) => { trust(c).figures[0]!.value = '12'; }, ['EXAMPLE_FACT@trust:figures.0.value']],
  ['a badge that says Fully insured', (c) => { trust(c).badges[0]!.text = 'Fully insured'; }, ['EXAMPLE_FACT@trust:badges.0.text']],
  ['a price per visit', (c) => { pricing(c).plans[0]!.period = '/ visit'; }, ['EXAMPLE_FACT@pricing:plans.0.period']],
  ['a hero figure that says From $75', (c) => { hero(c).facts![0]!.value = 'From $75'; }, ['EXAMPLE_FACT@hero:facts.0.value']],
];

// What the plan's code does with a required field that holds only spaces. These are not known-bad
// cases: the validator accepts the first four, which the report gives as a finding about the plan.
const spacesOnly: [string, Change, string[]][] = [
  ['the business name is three spaces', (c) => { c.site.businessName = '   '; }, []],
  ['the FAQ heading is three spaces', (c) => { faq(c).heading = '   '; }, []],
  ['a required answer is a line break and a tab', (c) => { faq(c).items[1]!.answer = '\n\t'; }, []],
  ['the hero headline is three spaces', (c) => { hero(c).headline = '   '; }, []],
  ['the label of a required button is three spaces', (c) => { cta(c).button.label = '   '; }, ['REQUIRED@cta:button']],
  ['the description of a logo is three spaces', (c) => { trust(c).logos = [{ photoId: 'logo-1', alt: '   ' }]; }, ['REQUIRED@trust:logos.0']],
];

const where = (content: Content) => validateContent(content, design).map((i) => `${i.code}@${i.sectionId}:${i.path}`).sort();

// The plan's own examples for a field, by path, so a value can be set to exactly its example.
const exampleOf = (type: string, path: string): string => SECTION_RULES[type as keyof typeof SECTION_RULES].fields.find((r) => r.path === path)!.example!;
// sampleMarks lists a marketing line that still shows its example. It never lists interface text.
const unchanged: [string, string, string, string[]][] = [
  ['marketing', 'contact', 'intro', ['contact:intro']],
  ['marketing', 'contact', 'steps.0.text', ['contact:steps.0.text']],
  ['interface', 'contact', 'successText', []],
  ['interface', 'header', 'button', []],
];
const setExample = (type: string, path: string, text: string): Content => {
  const content = base();
  const section = content.sections[type] as unknown as Record<string, unknown>;
  if (type === 'header') section.button = { label: text, target: '#contact' };
  else if (path === 'steps.0.text') section.steps = [{ title: 'Write to us', text }];
  else section[path] = text;
  return content;
};

describe('known-bad content', () => {
  it('starts from content with nothing wrong', () => {
    expect(where(base())).toEqual([]);
    expect(isBlocking(validateContent(base(), design))).toBe(false);
  });

  for (const [code, name, change, expected] of bad) {
    it(`${code}: ${name}`, () => {
      const content = base();
      change(content);
      expect(where(content)).toEqual(expected);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }

  for (const [name, change] of good) {
    it(`accepted: ${name}`, () => {
      const content = base();
      change(content);
      expect(where(content)).toEqual([]);
      expect(isBlocking(validateContent(content, design))).toBe(false);
    });
  }
});

describe('a real value that equals its hint', () => {
  for (const [name, change, expected] of sameAsHint) {
    it(`is refused: ${name}`, () => {
      const content = base();
      change(content);
      expect(where(content)).toEqual(expected);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }
});

describe('a required field that holds only spaces', () => {
  for (const [name, change, expected] of spacesOnly) {
    it(`returns what the plan's code returns: ${name}`, () => {
      const content = base();
      change(content);
      expect(where(content)).toEqual(expected);
    });
  }
});

describe('a field that still shows the plan\'s own example', () => {
  for (const [kind, type, path, expected] of unchanged) {
    it(`sampleMarks ${expected.length ? 'lists' : 'does not list'} a ${kind} field: ${type}:${path}`, () => {
      const text = exampleOf(type, path.replace(/\.\d+\./g, '.*.'));
      const content = setExample(type, path, text);
      const marks = sampleMarks(content, structuredClone(content), design).map((m) => `${m.sectionId}:${m.path}`);
      expect(marks.filter((m) => m === `${type}:${path}`)).toEqual(expected);
    });
  }

  it('writes the table', () => {
    const examples = SECTION_RULES.contact.fields;
    const success = examples.find((r) => r.path === 'successText')!.example!;
    const intro = examples.find((r) => r.path === 'intro')!.example!;
    const step = examples.find((r) => r.path === 'steps.*.text')!.example!;
    const text = [
      '# A field that still shows the plan\'s own example',
      '',
      '`sampleMarks` lists a marketing line that still shows its example. It never lists interface text (plan line 7298).',
      '',
      '| Kind | Field | The plan\'s example | Listed by `sampleMarks` |',
      '|---|---|---|---|',
      `| marketing | \`contact:intro\` | ${intro} | yes |`,
      `| marketing | \`contact:steps.0.text\` | ${step} | yes |`,
      `| interface | \`contact:successText\` | ${success} | no |`,
      `| interface | \`header:button\` | Get a quote | no |`,
      '',
    ];
    writeFileSync(join(out, 'examples.md'), text.join('\n'), 'utf8');
  });
});

describe('the tables for the report', () => {
  it('writes them', () => {
    const run = (change: Change) => {
      const content = base();
      change(content);
      const issues = validateContent(content, design);
      return { returned: issues.map((i) => `\`${i.code}\` at \`${i.sectionId}:${i.path}\``).join(', '), blocked: isBlocking(issues), message: issues[0]?.message ?? '' };
    };
    const codes = [...new Set(bad.map(([code]) => code))];
    const text = [
      '# Known-bad content, and what validateContent returned',
      '',
      'Each case changes one thing in content that otherwise has nothing wrong. The place is written as `code` at `section:path`.',
      '',
      `| Code | Known-bad content | Returned | Blocked |`,
      '|---|---|---|---|',
      ...bad.map(([code, name, change]) => {
        const r = run(change);
        return `| \`${code}\` | ${name} | ${r.returned} | ${r.blocked} |`;
      }),
      '',
      `| Code | Cases | Message |`,
      '|---|---|---|',
      ...codes.map((code) => `| \`${code}\` | ${bad.filter((b) => b[0] === code).length} | ${run(bad.find((b) => b[0] === code)![2]).message} |`),
      '',
      '## Accepted at the limit',
      '',
      `Content changed in these ways returns no issue at all, and does not block. ${good.length} cases.`,
      '',
      ...good.map(([name]) => `- ${name}`),
      '',
      '## A value a business might really type, which happens to be the hint of its field',
      '',
      'The wording step shows a hint as placeholder text (plan line 4002), so these are values the visitor typed. Each one is refused as an example of a fact, and blocks sending.',
      '',
      `| Typed | Returned | Blocked |`,
      '|---|---|---|',
      ...sameAsHint.map(([name, change]) => {
        const r = run(change);
        return `| ${name} | ${r.returned} | ${r.blocked} |`;
      }),
      '',
      '## A required field that holds only spaces',
      '',
      'The validator trims a button label and a photo description before it asks whether they are empty. It does not trim any other text field, so the first four pass and are not blocked.',
      '',
      `| Content | Returned | Blocked |`,
      '|---|---|---|',
      ...spacesOnly.map(([name, change]) => {
        const r = run(change);
        return `| ${name} | ${r.returned || 'nothing'} | ${r.blocked} |`;
      }),
      '',
    ];
    writeFileSync(join(out, 'known-bad.md'), text.join('\n'), 'utf8');
    console.log(`${bad.length} known-bad cases over ${codes.length} codes, ${good.length} accepted at the limit, ${sameAsHint.length} values equal to a hint, ${spacesOnly.length} with spaces only.`);
  });
});
