import { describe, expect, it } from 'vitest';
import type { Content, ContactContent, HeaderContent, OffersContent } from '../../src/site/spec/content';
import type { Design } from '../../src/site/spec/design';
import { SECTION_RULES } from '../../src/site/spec/schema';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #50. A switch (a yes-or-no field, a `boolean` rule) was never checked: `case 'boolean': break;`. So a
// required switch that was not set was never reported, and a switch of another kind passed.
//
// `contact.fields.message` is the one switch that is required. The reference contact form shows its message box only
// when it is true. With `fields` there and `message` left out, the form had no message box and nothing was reported.
// The project manager chose the way (#50, 2026-11-26): a required switch that is not set is REQUIRED at its path,
// and it blocks sending. A draft may still keep it, as a draft may keep anything that is only missing.
//
// A switch is set only when it is `true` or `false`. Anything else that is there is not a switch: it is BAD_FORMAT,
// which the server refuses, because the form only makes true or false.
//
// The first two blocks hold the known-bad examples. Each must be reported once: one code, at one path, with a message
// that names the field. The last block is what is known good beside them: a switch that is false, a switch that is not
// required and is not set, and the rule as it was.

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [
    { id: 'header', type: 'header', layout: 1 },
    { id: 'hero', type: 'hero', layout: 1 },
    { id: 'contact', type: 'contact', layout: 1 },
    { id: 'offers', type: 'offers', layout: 1 },
    { id: 'footer', type: 'footer', layout: 1 },
  ],
};

/** What the issue about the required switch says: that it is not set, and that what is there is not a switch. */
const NEEDED = { sectionId: 'contact', path: 'fields.message', code: 'REQUIRED', message: 'Ask for a message is needed.' };
const NOT_A_SWITCH = { sectionId: 'contact', path: 'fields.message', code: 'BAD_FORMAT', message: 'Ask for a message is yes or no.' };

/** A value that does not fit its field. The types describe content that is right, and a test has to hand the validator content that is wrong. */
const wrong = <T>(value: unknown): T => value as T;

/** Wording that has nothing wrong with it. The header shows the phone number, and one offer is highlighted. */
const full = (): Content => ({
  site: { businessName: 'Northside' },
  sections: {
    header: { showPhone: true },
    hero: { headline: 'Done right, the first time.', primaryButton: { label: 'Get a quote', target: '#contact' } },
    contact: { heading: 'Get in touch', fields: { message: true } },
    offers: {
      heading: 'What we do',
      items: [{ name: 'One', price: { kind: 'quote' } }, { name: 'Two', price: { kind: 'fixed', amount: '45' }, highlighted: false }],
    },
    footer: {},
  },
});

const contactOf = (content: Content): ContactContent => content.sections['contact'] as ContactContent;

/** The complete wording with `fields` in the contact section. `undefined` leaves `fields` out altogether. */
const withFields = (fields: unknown): Content => {
  const content = full();
  if (fields === undefined) delete (contactOf(content) as { fields?: unknown }).fields;
  else (contactOf(content) as { fields: unknown }).fields = fields;
  return content;
};

/** Every issue, as "CODE section:path", in a steady order. */
const reported = (content: Content): string[] =>
  validateContent(content, design)
    .map((i) => `${i.code} ${i.sectionId}:${i.path}`)
    .sort();

describe('a required switch that is not set', () => {
  it('finds nothing wrong with the wording every test here starts from', () => {
    expect(reported(full())).toEqual([]);
    expect(isBlocking(validateContent(full(), design))).toBe(false);
  });

  it('is reported as needed at its path when it is left out, and that blocks sending', () => {
    const content = withFields({ phone: true });
    expect(validateContent(content, design)).toEqual([NEEDED]);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('is reported the same way when the object that should hold it is not there at all', () => {
    const content = withFields(undefined);
    expect(validateContent(content, design)).toEqual([NEEDED]);
    expect(isBlocking(validateContent(content, design))).toBe(true);
  });

  it('is reported the same way when it is null, or when the object that should hold it is null', () => {
    for (const fields of [{ message: null }, null]) {
      const content = withFields(fields);
      expect(validateContent(content, design), JSON.stringify(fields)).toEqual([NEEDED]);
    }
  });
});

describe('a switch that is neither true nor false', () => {
  it('is reported at its path as yes or no, when it is the required one, and that blocks sending', () => {
    for (const value of ['yes', 'true', 'false', '1', 1, 0, '']) {
      const content = withFields({ message: value });
      expect(validateContent(content, design), JSON.stringify(value)).toEqual([NOT_A_SWITCH]);
      expect(isBlocking(validateContent(content, design)), JSON.stringify(value)).toBe(true);
    }
  });

  it('is reported the same way when it is not required', () => {
    const content = full();
    (content.sections['header'] as HeaderContent).showPhone = wrong('yes');
    expect(validateContent(content, design)).toEqual([
      { sectionId: 'header', path: 'showPhone', code: 'BAD_FORMAT', message: 'Show the phone number is yes or no.' },
    ]);
    const other = full();
    (other.sections['offers'] as OffersContent).items[1]!.highlighted = wrong('no');
    expect(validateContent(other, design)).toEqual([
      { sectionId: 'offers', path: 'items.1.highlighted', code: 'BAD_FORMAT', message: 'Highlight this item is yes or no.' },
    ]);
  });

  it('is reported at each switch that is wrong, and at no other', () => {
    const content = full();
    contactOf(content).fields = wrong<ContactContent['fields']>({ message: 'yes', phone: true, service: 'false' });
    expect(reported(content)).toEqual(['BAD_FORMAT contact:fields.message', 'BAD_FORMAT contact:fields.service']);
  });
});

describe('what is known good beside it', () => {
  it('a switch that is false passes, as one that is true does', () => {
    const content = withFields({ message: false, phone: false, service: false, date: false, time: false, partySize: false });
    expect(reported(content)).toEqual([]);
    expect(isBlocking(validateContent(content, design))).toBe(false);
    expect(reported(withFields({ message: true }))).toEqual([]);
  });

  it('a switch that is not required and is not set gives nothing', () => {
    // fields.phone and the other four are left out, and so are showPhone, showAddress and showHours.
    expect(reported(withFields({ message: true }))).toEqual([]);
    const content = withFields({ message: true });
    (content.sections['header'] as HeaderContent).showPhone = undefined;
    expect(reported(content)).toEqual([]);
  });

  it('a switch inside the items of a list gives nothing when there are no items', () => {
    // The list itself is too short, which is reported where it belongs. The switch inside each item is not.
    const content = full();
    content.sections['offers'] = { heading: 'What we do', items: [] };
    expect(reported(content)).toEqual(['TOO_FEW offers:items']);
  });

  it('the rule is still what it was: no field, type or rule is renamed or removed', () => {
    expect(SECTION_RULES.contact.fields.find((rule) => rule.path === 'fields.message')).toEqual({
      path: 'fields.message',
      kind: 'interface',
      type: 'boolean',
      label: 'Ask for a message',
      example: 'true',
      required: true,
    });
    // Every switch the rules have, each with the section it belongs to. `fields.message` is the only one that is required.
    const switches = Object.entries(SECTION_RULES).flatMap(([type, rules]) =>
      rules.fields.filter((rule) => rule.type === 'boolean').map((rule) => `${type}.${rule.path}${rule.required ? ' (required)' : ''}`),
    );
    expect(switches).toEqual([
      'header.showPhone',
      'offers.items.*.highlighted',
      'pricing.plans.*.highlighted',
      'location.showAddress',
      'location.showHours',
      'contact.fields.phone',
      'contact.fields.service',
      'contact.fields.date',
      'contact.fields.time',
      'contact.fields.partySize',
      'contact.fields.message (required)',
    ]);
  });
});
