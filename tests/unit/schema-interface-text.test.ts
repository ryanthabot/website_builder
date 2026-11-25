import { describe, expect, it } from 'vitest';
import { SECTION_RULES, SITE_RULES } from '../../src/site/spec/schema';
import type { FieldRule } from '../../src/site/spec/schema';

// Issue #27. Interface text is never marked as an example, because it belongs to the builder and is not the client's
// to confirm. So what it says is exported as it is. The example of contact.successText, the message a client site
// shows after a visitor sends the form, promised "a reply within one business day": a promise only the client can
// make, and one the client never made.

/** Every rule of B.2, for the site and for each section type. */
const RULES: FieldRule[] = [...SITE_RULES, ...Object.values(SECTION_RULES).flatMap((section) => section.fields)];

/** Every rule of interface text that has an example. */
const EXAMPLES: [string, string][] = RULES
  .filter((rule) => rule.kind === 'interface' && typeof rule.example === 'string')
  .map((rule) => [rule.path, rule.example!]);

/**
 * A promise of when something will happen: "within", a number of hours or days, "today", "tomorrow". "Soon" promises
 * no time in particular, and does not match.
 */
const A_TIME = /\b(?:within|today|tonight|tomorrow|same day|next day|(?:one|two|three|\d+)[\s-]*(?:business\s+|working\s+)?(?:hours?|days?|weeks?)\b)/i;

describe('interface text', () => {
  it('has examples, and contact.successText is one of them', () => {
    expect(EXAMPLES.map(([path]) => path)).toContain('successText');
  });

  it('promises no time, because it is exported as it is', () => {
    const promising = EXAMPLES.filter(([, example]) => A_TIME.test(example)).map(([path, example]) => `${path}: ${example}`);
    expect(promising).toEqual([]);
  });

  it('is still what contact.successText is: interface text, a long text with its limit', () => {
    const rule = SECTION_RULES.contact.fields.find((field) => field.path === 'successText');
    expect(rule).toMatchObject({ path: 'successText', kind: 'interface', type: 'long', max: 200 });
    expect(rule?.required).not.toBe(true);
    // What it says fits what it is.
    expect(rule?.example?.length ?? Infinity).toBeLessThanOrEqual(rule?.max ?? 0);
  });
});
