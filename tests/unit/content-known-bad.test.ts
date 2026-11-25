import { describe, expect, it } from 'vitest';
import type {
  Button,
  Content,
  CtaContent,
  FaqContent,
  OfferItem,
  OffersContent,
  PhotoRef,
  PricingContent,
  TrustContent,
} from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #15. For 11 of the places in validateContent that report an issue, no test gave wrong content. When one of
// those places was changed to report another code, no test went red, so `npm run check` stayed green while a check
// was broken.
//
// The 11 tests here are the known-bad examples of the places the issue names, in the order it lists them. Each gives
// content that is complete except for one thing, and expects one issue: one code, at one path. Each must stop the
// design from being sent. The first test makes sure that the content they all start from has nothing wrong with it.
//
// One of the 11, text that is not text, is reached by content-only-spaces.test.ts (#20) and
// content-web-addresses.test.ts (#23) as well. The example here is a long text field inside a section.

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
    { id: 'cta', type: 'cta', layout: 1 },
    { id: 'faq', type: 'faq', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

const button: Button = { label: 'Get a quote', target: '#pricing' };
const logo: PhotoRef = { photoId: 'p1', alt: 'The Northside logo' };
const questions = ['When can you start?', 'Do you charge to travel?', 'Is your work guaranteed?'];
const ourAnswer = 'Ask us and we will say.';

/** A trust section with one badge and the given logos. */
const trust = (icon: string, logos: PhotoRef[]): TrustContent => ({ badges: [{ icon, text: 'Family run' }], logos });
/** An offers section whose first item is `first`, and then one more. */
const offers = (first: OfferItem): OffersContent => ({
  heading: 'Our services',
  items: [first, { name: 'Soup', price: { kind: 'quote' } }],
});
/** A pricing section whose first plan is `first`, and then one more. */
const pricing = (first: PricingContent['plans'][number]): PricingContent => ({
  heading: 'Our prices',
  plans: [first, { name: 'Standard', price: { kind: 'quote' }, features: ['Two visits'] }],
});
/** A call to action with the given button. */
const cta = (main: Button): CtaContent => ({ heading: 'Ready to start?', button: main });
/** A FAQ with the given questions. */
const faq = (items: FaqContent['items']): FaqContent => ({ heading: 'Questions', items });

/** Wording that has nothing wrong with it. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: {},
    hero: { headline: 'Work done properly.', primaryButton: button },
    trust: trust('badge-check', [logo]),
    offers: offers({ name: 'Pie', price: { kind: 'fixed', amount: '12.00' } }),
    pricing: pricing({ name: 'Basic', price: { kind: 'fixed', amount: '45.00' }, features: ['One visit'] }),
    cta: cta(button),
    faq: faq(questions.map((question) => ({ question, answer: ourAnswer }))),
    footer: {},
  },
});

/** A value that does not fit its field. The types describe content that is right, and a test has to hand the validator content that is wrong. */
const wrong = <T>(value: unknown): T => value as T;

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('validateContent on known-bad content', () => {
  it('finds nothing wrong with the content every test here starts from', () => {
    expect(reported(full())).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  it('reports a photo that is required and missing: REQUIRED at trust:logos.0', () => {
    const content = full();
    // The first place in the list of logos is empty.
    content.sections['trust'] = trust('badge-check', [wrong(null), logo]);
    expect(reported(content)).toEqual(['REQUIRED trust:logos.0']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a photo with no picture behind it: REQUIRED at offers:items.0.photo', () => {
    const content = full();
    content.sections['offers'] = offers({
      name: 'Pie',
      price: { kind: 'fixed', amount: '12.00' },
      photo: wrong({ alt: 'A slice of pie' }),
    });
    expect(reported(content)).toEqual(['REQUIRED offers:items.0.photo']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a button that is required and missing: REQUIRED at hero:primaryButton', () => {
    const content = full();
    content.sections['hero'] = wrong({ headline: 'Work done properly.' });
    expect(reported(content)).toEqual(['REQUIRED hero:primaryButton']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a button with no words on it: REQUIRED at cta:button', () => {
    const content = full();
    // Spaces only are no words either.
    content.sections['cta'] = cta({ label: '   ', target: '#pricing' });
    expect(reported(content)).toEqual(['REQUIRED cta:button']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports more than 24 characters on a button: TOO_LONG at cta:button', () => {
    const content = full();
    // "Book a visit with us soon" has 25 characters. 24 is allowed.
    content.sections['cta'] = cta({ label: 'Book a visit with us soon', target: '#pricing' });
    expect(reported(content)).toEqual(['TOO_LONG cta:button']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a button that points nowhere: BAD_FORMAT at cta:button', () => {
    const content = full();
    // Without the "#" this is not a section, a phone number, an email address or a web address.
    content.sections['cta'] = cta({ label: 'Get a quote', target: 'pricing' });
    expect(reported(content)).toEqual(['BAD_FORMAT cta:button']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a price that is required and missing: REQUIRED at pricing:plans.0.price', () => {
    const content = full();
    content.sections['pricing'] = pricing(wrong({ name: 'Basic', features: ['One visit'] }));
    expect(reported(content)).toEqual(['REQUIRED pricing:plans.0.price']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports a price that is not a number: BAD_FORMAT at offers:items.0.price', () => {
    const content = full();
    content.sections['offers'] = offers({ name: 'Pie', price: { kind: 'fixed', amount: 'twelve' } });
    expect(reported(content)).toEqual(['BAD_FORMAT offers:items.0.price']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports an icon that is not a name: BAD_FORMAT at trust:badges.0.icon', () => {
    const content = full();
    content.sections['trust'] = trust(wrong(7), [logo]);
    expect(reported(content)).toEqual(['BAD_FORMAT trust:badges.0.icon']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports text that is not text: BAD_FORMAT at faq:items.1.answer', () => {
    const content = full();
    content.sections['faq'] = faq([
      { question: 'When can you start?', answer: ourAnswer },
      { question: 'Do you charge to travel?', answer: wrong(['Yes.', 'On weekdays.']) },
      { question: 'Is your work guaranteed?', answer: ourAnswer },
    ]);
    expect(reported(content)).toEqual(['BAD_FORMAT faq:items.1.answer']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('reports too many items: TOO_MANY at faq:items', () => {
    const content = full();
    // 12 questions are allowed.
    content.sections['faq'] = faq(Array.from({ length: 13 }, (_, i) => ({ question: `Question ${i + 1}?`, answer: ourAnswer })));
    expect(reported(content)).toEqual(['TOO_MANY faq:items']);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });
});
