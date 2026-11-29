import type { SectionType } from './design';

/**
 * A "url" is a web address. It is written into a link as it is, so it may be nothing but http or https.
 * A "target" is where a link goes, as for a button: a section of the page, a phone number, an email address or a web
 * address. It too is written into a link as it is, so only these may pass.
 * An "email" is one email address. A client site sends every enquiry to one, so it must be an address that can be
 * sent to.
 * A "date" is when something happened, as the client types it: a year, a year and a month, or a full date
 * (`src/site/spec/date.ts`). It is shown as it was typed until it is one, and a page shows it as its locale does.
 */
export type FieldType = 'text' | 'long' | 'photo' | 'price' | 'button' | 'icon' | 'boolean' | 'url' | 'target' | 'email' | 'date';

export interface FieldRule {
  /** From the section's content, or from the site. "*" stands for every item of a list, as in "items.*.name". */
  path: string;
  kind: 'fact' | 'marketing' | 'interface';
  type: FieldType;
  /** What the form calls the field. */
  label: string;
  /** Placeholder text in the form. For a fact, the only place an example appears. */
  hint?: string;
  /** For a marketing line or interface text: what a blank design starts with. */
  example?: string;
  /** A field that must be filled before the design can be sent. */
  required?: boolean;
  /** The most characters. */
  max?: number;
  /**
   * The layouts of the section that draw this field: the photo of a contact section is drawn by contact-7 alone, and
   * the photo of a footer by footer-9 (issue #303). Left out, every layout may draw it. The photos step asks for such a
   * field where the section is on one of these layouts, or where the wording already holds a value for it.
   */
  layouts?: number[];
}

export interface ListRule {
  min: number;
  max: number;
  /** What one item is called in the form, for example "Question". */
  itemLabel?: string;
}

export interface SectionRules {
  fields: FieldRule[];
  lists: Record<string, ListRule>;
}

const f = (
  path: string,
  kind: FieldRule['kind'],
  type: FieldType,
  label: string,
  extra: Partial<FieldRule> = {},
): FieldRule => ({ path, kind, type, label, ...extra });

const heading = (example: string, required = true) =>
  f('heading', 'marketing', 'text', 'Heading', { example, required, max: 70 });
const intro = (example: string) => f('intro', 'marketing', 'long', 'Sentence under the heading', { example, max: 160 });
const second = () => f('secondaryButton', 'interface', 'button', 'Second button');

export const SITE_LISTS: Record<string, ListRule> = {
  areas: { min: 0, max: 16, itemLabel: 'Area' },
  hours: { min: 0, max: 7, itemLabel: 'Row' },
  social: { min: 0, max: 8, itemLabel: 'Link' },
};

export const SITE_RULES: FieldRule[] = [
  f('businessName', 'fact', 'text', 'Business name', { hint: 'Your business or trading name', required: true, max: 60 }),
  f('tagline', 'marketing', 'text', 'Tagline', { example: 'Done well, every time.', max: 80 }),
  f('logo', 'fact', 'photo', 'Logo'),
  f('phone', 'fact', 'text', 'Phone', { hint: 'Your phone number', max: 30 }),
  f('email', 'fact', 'email', 'Email', { hint: 'Your email address', max: 120 }),
  f('address.line1', 'fact', 'text', 'Street address', { max: 80 }),
  f('address.line2', 'fact', 'text', 'Second line of the address', { max: 80 }),
  f('address.city', 'fact', 'text', 'Town or city', { required: true, max: 60 }),
  f('address.region', 'fact', 'text', 'Province or state', { max: 60 }),
  f('address.postalCode', 'fact', 'text', 'Postal code', { max: 20 }),
  f('areas.*', 'fact', 'text', 'Area', { hint: 'One town or region', required: true, max: 40 }),
  f('hours.*.days', 'fact', 'text', 'Days', { hint: 'Your opening days', required: true, max: 40 }),
  f('hours.*.time', 'fact', 'text', 'Hours', { hint: 'Your opening hours', required: true, max: 40 }),
  f('social.*.label', 'interface', 'text', 'Name of the network', { example: 'Instagram', required: true, max: 30 }),
  f('social.*.url', 'fact', 'url', 'Link', { hint: 'https://', required: true, max: 300 }),
];

export const SECTION_RULES: Record<SectionType, SectionRules> = {
  header: {
    lists: {},
    fields: [
      f('announcement', 'marketing', 'text', 'Announcement', { example: 'Open this Sunday', max: 80 }),
      f('button', 'interface', 'button', 'Button', { example: 'Get a quote' }),
      f('showPhone', 'interface', 'boolean', 'Show the phone number', { example: 'true' }),
    ],
  },
  hero: {
    lists: { facts: { min: 0, max: 3, itemLabel: 'Fact' } },
    fields: [
      f('eyebrow', 'marketing', 'text', 'Small label above the headline', { example: 'Family run since 2012', max: 40 }),
      f('headline', 'marketing', 'text', 'Headline', { example: 'Done right, the first time.', required: true, max: 90 }),
      f('subheadline', 'marketing', 'long', 'Sentence under the headline', {
        example: 'Tell us what you need. We will tell you what it costs, before we start.', max: 180,
      }),
      f('primaryButton', 'interface', 'button', 'Main button', { example: 'Get a quote', required: true }),
      second(),
      f('photo', 'fact', 'photo', 'Photo'),
      f('facts.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('facts.*.label', 'marketing', 'text', 'Figure label', { example: 'Starting price', required: true, max: 40 }),
    ],
  },
  trust: {
    lists: { figures: { min: 0, max: 4, itemLabel: 'Figure' }, badges: { min: 0, max: 6, itemLabel: 'Badge' }, logos: { min: 0, max: 8, itemLabel: 'Logo' } },
    fields: [
      heading('Why people choose us', false),
      f('figures.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('figures.*.label', 'marketing', 'text', 'Figure label', { example: 'Years in business', required: true, max: 40 }),
      f('badges.*.icon', 'interface', 'icon', 'Icon', { example: 'badge-check' }),
      f('badges.*.text', 'fact', 'text', 'Badge', { hint: 'One thing people can trust you for', required: true, max: 60 }),
      f('logos.*', 'fact', 'photo', 'Logo', { required: true }),
    ],
  },
  offers: {
    lists: { items: { min: 1, max: 40, itemLabel: 'Item' }, 'items.*.tags': { min: 0, max: 3, itemLabel: 'Tag' } },
    fields: [
      heading('What we offer'),
      intro('Everything we do, with prices.'),
      f('items.*.name', 'fact', 'text', 'Name', { hint: 'Name of the service or dish', required: true, max: 60 }),
      f('items.*.description', 'marketing', 'long', 'Short line about it', { example: 'A short line about it.', max: 140 }),
      f('items.*.price', 'fact', 'price', 'Price'),
      f('items.*.photo', 'fact', 'photo', 'Photo'),
      f('items.*.tags.*', 'fact', 'text', 'Tag', { hint: 'A label for this item', required: true, max: 24 }),
      f('items.*.group', 'fact', 'text', 'Group', { hint: 'Category, such as Starters', max: 40 }),
      f('items.*.highlighted', 'interface', 'boolean', 'Highlight this item', { example: 'false' }),
      f('footnote', 'marketing', 'text', 'Footnote', { example: 'Prices include tax.', max: 140 }),
      f('cta', 'interface', 'button', 'Button', { example: 'Ask us' }),
    ],
  },
  about: {
    lists: {
      paragraphs: { min: 1, max: 3, itemLabel: 'Paragraph' },
      // One date for each paragraph that has one, by the paragraph's number (issue #217). The wording step draws it under its paragraph.
      dates: { min: 0, max: 3, itemLabel: 'Date' },
      figures: { min: 0, max: 4, itemLabel: 'Figure' },
      values: { min: 0, max: 4, itemLabel: 'Value' },
      team: { min: 0, max: 8, itemLabel: 'Person' },
      badges: { min: 0, max: 6, itemLabel: 'Badge' },
    },
    fields: [
      heading('Who we are'),
      f('paragraphs.*', 'marketing', 'long', 'Paragraph', { example: 'We started with one van and a promise.', required: true, max: 400 }),
      f('dates.*', 'fact', 'date', 'Date', { hint: 'Year, month and day', max: 20 }),
      f('ownerName', 'fact', 'text', "Owner's name", { hint: 'Your name, as the owner signs it', max: 60 }),
      f('photo', 'fact', 'photo', 'Photo'),
      f('pullQuote.text', 'marketing', 'long', 'Quotation', { example: 'We treat every home as if it were our own.', max: 200 }),
      f('pullQuote.attribution', 'fact', 'text', 'Who said it', { hint: 'Name', max: 60 }),
      f('figures.*.value', 'fact', 'text', 'Figure', { hint: 'Your figure', required: true, max: 12 }),
      f('figures.*.label', 'marketing', 'text', 'Figure label', { example: 'Years in business', required: true, max: 40 }),
      f('values.*.title', 'marketing', 'text', 'Value', { example: 'On time, every time', required: true, max: 40 }),
      f('values.*.text', 'marketing', 'long', 'About the value', { example: 'We say when we will arrive, and we arrive then.', max: 140 }),
      f('team.*.name', 'fact', 'text', 'Name', { hint: 'Full name', required: true, max: 60 }),
      f('team.*.role', 'fact', 'text', 'Role', { hint: 'Job title', required: true, max: 40 }),
      f('team.*.photo', 'fact', 'photo', 'Photo'),
      f('team.*.bio', 'marketing', 'long', 'A line about the person', { example: 'A line about the person.', max: 200 }),
      f('badges.*', 'fact', 'text', 'Badge', { hint: 'One thing people can trust you for', required: true, max: 40 }),
    ],
  },
  process: {
    lists: { steps: { min: 2, max: 6, itemLabel: 'Step' } },
    fields: [
      heading('How it works'),
      intro('Three steps, and it is done.'),
      f('steps.*.title', 'marketing', 'text', 'Step title', { example: 'Tell us what you need', required: true, max: 50 }),
      f('steps.*.text', 'marketing', 'long', 'About the step', { example: 'Send a message or call. We answer the same day.', required: true, max: 200 }),
      f('steps.*.icon', 'interface', 'icon', 'Icon', { example: 'phone' }),
      f('steps.*.photo', 'fact', 'photo', 'Photo'),
      f('cta', 'interface', 'button', 'Button', { example: 'Get a quote' }),
    ],
  },
  features: {
    lists: { items: { min: 3, max: 12, itemLabel: 'Item' } },
    fields: [
      heading('What you get'),
      intro('Every job includes all of this.'),
      f('items.*.icon', 'interface', 'icon', 'Icon', { example: 'check' }),
      f('items.*.title', 'fact', 'text', 'Title', { hint: 'One thing that is included', required: true, max: 60 }),
      f('items.*.text', 'fact', 'long', 'About it', { hint: 'A line about it', max: 180 }),
      f('items.*.group', 'fact', 'text', 'Group', { hint: 'Such as "At your home"', max: 40 }),
      f('cta', 'interface', 'button', 'Button', { example: 'Ask us' }),
    ],
  },
  gallery: {
    lists: { photos: { min: 2, max: 24, itemLabel: 'Photo' } },
    fields: [heading('Our work', false), f('photos.*', 'fact', 'photo', 'Photo', { required: true })],
  },
  pricing: {
    lists: { plans: { min: 2, max: 4, itemLabel: 'Plan' }, 'plans.*.features': { min: 0, max: 10, itemLabel: 'Included' } },
    fields: [
      heading('Simple prices'),
      intro('Pick what suits you. Every price is confirmed before we start.'),
      f('note', 'marketing', 'long', 'Note under the prices', { example: 'Every price is confirmed before we start.', max: 200 }),
      f('plans.*.name', 'fact', 'text', 'Plan name', { hint: 'Name of the plan', required: true, max: 40 }),
      f('plans.*.price', 'fact', 'price', 'Price', { required: true }),
      f('plans.*.period', 'fact', 'text', 'Per', { hint: 'What a price is for', max: 20 }),
      f('plans.*.text', 'marketing', 'long', 'About the plan', { example: 'A line about the plan.', max: 140 }),
      f('plans.*.features.*', 'fact', 'text', 'Included', { hint: 'One thing the plan includes', required: true, max: 80 }),
      f('plans.*.highlighted', 'interface', 'boolean', 'Highlight this plan', { example: 'false' }),
      f('plans.*.cta', 'interface', 'button', 'Button', { example: 'Choose' }),
    ],
  },
  reviews: {
    lists: { reviews: { min: 2, max: 24, itemLabel: 'Review' } },
    fields: [
      heading('What customers say', false),
      f('source.platform', 'fact', 'text', 'Where the reviews are from', { hint: 'The site your reviews are on', max: 30 }),
      f('source.url', 'fact', 'url', 'Link to them', { hint: 'https://', max: 300 }),
      f('source.rating', 'fact', 'text', 'Rating', { hint: 'A rating', max: 8 }),
      f('reviews.*.quote', 'fact', 'long', 'Review', { hint: 'What the customer wrote', required: true, max: 600 }),
      f('reviews.*.name', 'fact', 'text', 'Name', { hint: 'First name', required: true, max: 60 }),
      f('reviews.*.context', 'fact', 'text', 'A few words about the customer', { hint: 'Their situation or the job, in a few words', max: 60 }),
      f('reviews.*.date', 'fact', 'text', 'When', { hint: 'Month and year', max: 16 }),
    ],
  },
  location: {
    // Several places in one section (issue #217): each place, and the rows of its hours.
    lists: { areas: { min: 0, max: 16, itemLabel: 'Area' }, places: { min: 0, max: 6, itemLabel: 'Place' }, 'places.*.hours': { min: 0, max: 7, itemLabel: 'Row' } },
    fields: [
      heading('Find us', false),
      f('showAddress', 'interface', 'boolean', 'Show the address', { example: 'true' }),
      f('showHours', 'interface', 'boolean', 'Show the hours', { example: 'true' }),
      f('areas.*', 'fact', 'text', 'Area', { hint: 'One town or region', required: true, max: 40 }),
      f('note', 'marketing', 'long', 'Note', { example: 'Free parking behind the building.', max: 160 }),
      f('directionsUrl', 'fact', 'url', 'Link for directions', { hint: 'https://', max: 300 }),
      f('photo', 'fact', 'photo', 'Photo'),
      f('places.*.name', 'fact', 'text', 'Place name', { hint: 'Town or branch, such as "Bakertown"', max: 60 }),
      f('places.*.address', 'fact', 'text', 'Place address', { hint: 'Street, town and postal code', max: 160 }),
      f('places.*.hours.*.days', 'fact', 'text', 'Days', { hint: 'Your opening days', required: true, max: 40 }),
      f('places.*.hours.*.time', 'fact', 'text', 'Hours', { hint: 'Your opening hours', required: true, max: 40 }),
      f('places.*.directionsUrl', 'fact', 'url', 'Directions link', { hint: 'https://', max: 300 }),
    ],
  },
  faq: {
    lists: { items: { min: 3, max: 12, itemLabel: 'Question' } },
    fields: [
      heading('Questions people ask us'),
      f('items.*.question', 'fact', 'text', 'Question', { hint: 'A question customers often ask', required: true, max: 120 }),
      f('items.*.answer', 'fact', 'long', 'Answer', { hint: 'Your answer', required: true, max: 600 }),
    ],
  },
  cta: {
    lists: {},
    fields: [
      f('heading', 'marketing', 'text', 'Heading', { example: 'Ready when you are.', required: true, max: 90 }),
      f('text', 'marketing', 'long', 'Sentence under the heading', { example: 'Tell us what you need today.', max: 160 }),
      f('button', 'interface', 'button', 'Button', { example: 'Get a quote', required: true }),
      second(),
      f('photo', 'fact', 'photo', 'Photo'),
    ],
  },
  contact: {
    lists: { steps: { min: 0, max: 3, itemLabel: 'Step' } },
    fields: [
      heading('Get in touch'),
      intro('Tell us what you need. We reply within one business day.'),
      f('fields.phone', 'interface', 'boolean', 'Ask for a phone number', { example: 'true' }),
      f('fields.service', 'interface', 'boolean', 'Ask which service they want', { example: 'true' }),
      f('fields.date', 'interface', 'boolean', 'Ask for a date', { example: 'false' }),
      f('fields.time', 'interface', 'boolean', 'Ask for a time', { example: 'false' }),
      f('fields.partySize', 'interface', 'boolean', 'Ask how many people', { example: 'false' }),
      f('fields.message', 'interface', 'boolean', 'Ask for a message', { example: 'true', required: true }),
      f('steps.*.title', 'marketing', 'text', 'Step title', { example: 'Write to us', max: 50 }),
      f('steps.*.text', 'marketing', 'long', 'About the step', { example: 'Tell us what you need.', max: 200 }),
      f('successText', 'interface', 'long', 'Message after sending', {
        example: "Thanks. We'll be in touch soon.", max: 200,
      }),
      // The photograph behind the form, drawn by contact-7 alone (issue #303).
      f('photo', 'fact', 'photo', 'Photo', { layouts: [7] }),
    ],
  },
  footer: {
    lists: { links: { min: 0, max: 12, itemLabel: 'Link' }, legalLinks: { min: 0, max: 3, itemLabel: 'Link' } },
    fields: [
      f('tagline', 'marketing', 'text', 'Tagline', { example: 'Done well, every time.', max: 80 }),
      f('links.*.label', 'interface', 'text', 'Link text', { example: 'Services', required: true, max: 30 }),
      f('links.*.target', 'interface', 'target', 'Where the link goes', { example: '#offers', required: true, max: 120 }),
      f('copyrightName', 'fact', 'text', 'Name in the copyright line', { hint: 'Trading name, if different', max: 60 }),
      f('legalLinks.*.label', 'interface', 'text', 'Link text', { example: 'Privacy', required: true, max: 30 }),
      f('legalLinks.*.url', 'fact', 'url', 'Where the link goes', { hint: 'https://', required: true, max: 300 }),
      // The photograph of the strip, drawn by footer-9 alone (issue #303).
      f('photo', 'fact', 'photo', 'Photo', { layouts: [9] }),
    ],
  },
};
