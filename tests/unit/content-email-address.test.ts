import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/site/spec/content';
import { isBlank, type Design } from '../../src/site/spec/design';
import { SITE_RULES, type FieldType } from '../../src/site/spec/schema';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #76. `site.email` is the address every enquiry of a client site is sent to. It is one of the three things a
// client site needs to go live, and the only one of them a visitor types (vision.md, line 69). The rule for it was
// the rule for text: the value is trimmed and measured, and nothing else looks. So a typo passed validateContent,
// was written into `site.config.js`, and the form of the finished site failed every enquiry until someone found it.
//
// The first two blocks hold the known-bad examples: each typo the issue names in its table, then one value for each
// thing the rule asks of an address. Each must be reported once, as BAD_FORMAT at site:email, with one message, and
// must stop the design from being sent. The last block makes sure the rule stops there: the field stays optional, a
// real address passes, and every other rule for the field is as it was.
//
// The rule, as the issue words it: an email field holds no whitespace; one `@`; a dot after it; and none of a double
// quote, `<`, `>`, a backtick, a backslash, a comma and a semicolon. That is one address, and no more.
//
// One thing more is in the rule than the issue words in its four conditions. The issue's own table holds
// `hello@northside..com` as a typo, and those four let it through: there is a dot after the `@`. So a dot also never
// stands next to another dot, next to `@`, or at either end. An address has no empty part.
//
// Issue #93 found two more things that pass all of that and are not an address. A `mailto:` in front of it, because
// `:` is an allowed character. And a character a reader cannot see, the set `INVISIBLE_RE` of design.ts names (a
// zero-width space, a soft hyphen, a right-to-left mark), because `\s` is not one of them: it can stand before the
// address, inside it or after it. `trim()` removes none of them, and `isBlank` does not count them as nothing when
// something a reader can see is left. So the rule itself must refuse them, under the same message. One test asks every
// code point of that set, in each of the three places, so that the rule is held to the set and not to three examples.

/** The type of a field has "email". This line is not compiled until it does. */
const EMAIL: FieldType = 'email';

const design: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [{ id: 'header', type: 'header', layout: 1 }],
};

/** The wording the issue ran: the site with the given address, and one header section. */
const withEmail = (email: string): Content => ({ site: { businessName: 'Northside', email }, sections: { header: {} } });

const SAID = 'Email is one email address.';
const REFUSED = { sectionId: 'site', path: 'email', code: 'BAD_FORMAT', message: SAID };

/** What the issue's own run found, each with what is wrong with it. */
const NAMED: [what: string, address: string][] = [
  ['no dot after the @', 'jo@example'],
  ['a dot typed twice', 'hello@northside..com'],
  ['a space where the @ is', 'hello at northside.com'],
  ['two addresses', 'a@b.com, c@d.com'],
  ['no @ at all', 'northside.example'],
  ['the crafted value of #70', '" + (globalThis.x = 1, "") + "'],
];

/** One value for each thing the rule asks. */
const ASKED: [what: string, address: string][] = [
  ['no whitespace: a space inside', 'hello@north side.example'],
  ['no whitespace: a tab inside', 'hello@northside\t.example'],
  ['no whitespace: a line break inside', 'hello@northside\n.example'],
  ['one @: two in a row', 'jo@@northside.example'],
  ['one @: one on each side', 'jo@northside@com'],
  ['a dot after the @', 'jo@northside'],
  ['no double quote', 'jo"@northside.example'],
  ['no <', 'jo<@northside.example'],
  ['no >', 'jo>@northside.example'],
  ['no backtick', 'jo`@northside.example'],
  ['no backslash', 'jo\\@northside.example'],
  ['no comma', 'a@b.com,c@d.com'],
  ['no semicolon', 'a@b.com;c@d.com'],
  ['no empty part: a dot right after the @', 'jo@.northside.example'],
  ['no empty part: a dot at the end', 'jo@northside.'],
  ['no empty part: a dot right before the @', 'jo.@northside.example'],
  ['no empty part: two dots in a row', 'jo..smith@northside.example'],
  ['no colon, in the local part', 'jo:smith@northside.example'],
  ['no colon, in the domain', 'jo@north:side.example'],
];

/**
 * The values of issue #93, which the rule let through: a `mailto:` in front of the address, and each of the three
 * characters the issue names before the address, inside its domain and after it. Five of the ten are the five the issue
 * ran. Each passes every thing the rule asks above.
 */
const LET_THROUGH: [what: string, address: string][] = [
  ['a `mailto:` before the address', 'mailto:hello@northside.example'],
  ['a zero-width space before the address', '\u200bhello@northside.example'],
  ['a zero-width space inside the domain', 'hello@northside\u200b.example'],
  ['a zero-width space after the address', 'hello@northside.example\u200b'],
  ['a soft hyphen before the address', '\u00adhello@northside.example'],
  ['a soft hyphen inside the domain', 'hello@northside\u00adexample.com'],
  ['a soft hyphen after the address', 'hello@northside.example\u00ad'],
  ['a right-to-left mark before the address', '\u200fhello@northside.example'],
  ['a right-to-left mark inside the domain', 'hello@northside\u200f.example'],
  ['a right-to-left mark after the address', 'hello@northside.example\u200f'],
  // Issue #117. The twelve characters the rule still let through after #93: four C0 controls, two C1 controls, the
  // combining grapheme joiner, three Hangul fillers and the blank Braille pattern. The same twelve are typed by hand
  // into `site.config.js` for the check of K.2, in tests/generated/checks.test.ts. None is whitespace (`\s`), none is in
  // the set `INVISIBLE_RE` of design.ts names, and `isBlank` counts none of them as nothing. So each one passed the
  // builder and the check of the download, and every enquiry then failed, as in #85.
  ['a C0 control before the address: U+0000', '\u0000hello@northside.example'],
  ['a C0 control inside the local part: U+0001', 'hello\u0001@northside.example'],
  ['a C0 control inside the domain: U+001B', 'hello@northside\u001b.example'],
  ['a C0 control after the address: U+007F', 'hello@northside.example\u007f'],
  ['a C1 control before the address: U+0085', '\u0085hello@northside.example'],
  ['a C1 control inside the domain: U+009F', 'hello@northside\u009f.example'],
  ['the combining grapheme joiner, U+034F, after the address', 'hello@northside.example\u034f'],
  ['a Hangul choseong filler, U+115F, before the address', '\u115fhello@northside.example'],
  ['a Hangul jungseong filler, U+1160, inside the domain', 'hello@northside\u1160.example'],
  ['a Hangul filler, U+3164, after the address', 'hello@northside.example\u3164'],
  ['a halfwidth Hangul filler, U+FFA0, inside the local part', 'hello\uffa0@northside.example'],
  ['the blank Braille pattern, U+2800, after the address', 'hello@northside.example\u2800'],
];

/** Every code point of the two ranges of control characters of issue #117: the 32 C0 controls and the 33 C1 controls. */
const CONTROLS: number[] = [...Array.from({ length: 0x20 }, (_, point) => point), ...Array.from({ length: 0x21 }, (_, point) => 0x7f + point)];

/** A text as a report shows it: as JSON, with each character a reader cannot see written as its code. */
const shown = (text: string): string =>
  JSON.stringify(text).replace(/[\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu, (unseen) => `\\u{${unseen.codePointAt(0)!.toString(16).toUpperCase()}}`);

describe('site.email that is not an address', () => {
  for (const [what, address] of NAMED) {
    it(`refuses ${what}, ${JSON.stringify(address)}: it is reported at site:email, and that blocks sending`, () => {
      const content = withEmail(address);
      expect(validateContent(content, design)).toEqual([REFUSED]);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }
});

describe('one value for each thing the rule asks of an address', () => {
  for (const [what, address] of ASKED) {
    it(`refuses ${what}, ${JSON.stringify(address)}: it is reported at site:email, and that blocks sending`, () => {
      const content = withEmail(address);
      expect(validateContent(content, design)).toEqual([REFUSED]);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }
});

// Issue #93. The five values the issue ran were passed through validateContent and each came back with nothing wrong:
// the rule let it through, so it was written into `site.config.js`, and every enquiry of the client site then fails.
describe('what the rule let through: a `mailto:`, and a character a reader cannot see', () => {
  for (const [what, address] of LET_THROUGH) {
    it(`refuses ${what}, ${shown(address)}: it is reported at site:email, and that blocks sending`, () => {
      const content = withEmail(address);
      expect(validateContent(content, design)).toEqual([REFUSED]);
      expect(isBlocking(validateContent(content, design))).toBe(true);
    });
  }

  it('refuses every character a reader cannot see, before the address, inside it and after it: the set INVISIBLE_RE of design.ts names', () => {
    // Every code point that is a character of its own. One belongs to the set when isBlank counts it alone as nothing
    // and it is no whitespace: the set is the one design.ts holds, and is not written here again. Whitespace was
    // refused from the start, by `\s`.
    let asked = 0;
    for (let point = 0; point <= 0x10ffff; point += 1) {
      if (point >= 0xd800 && point <= 0xdfff) continue;
      const unseen = String.fromCodePoint(point);
      if (!isBlank(unseen) || /\s/u.test(unseen)) continue;
      for (const address of [`${unseen}hello@northside.example`, `hello@northside${unseen}.example`, `hello@northside.example${unseen}`]) {
        asked += 1;
        expect(validateContent(withEmail(address), design), shown(address)).toEqual([REFUSED]);
      }
    }
    // The variation selectors alone are 256 code points. A sweep that asked nothing would pass as one that found nothing wrong.
    expect(asked).toBeGreaterThanOrEqual(3 * 256);
  });

  // Issue #117. The rule said "no character a reader cannot see" and `\s` is not enough for that: it names five of
  // the thirty-two C0 controls and none of the C1 controls. The rule is held to the two ranges, and not to four examples.
  it('refuses every C0 and C1 control, before the address, inside it and after it: U+0000 to U+001F and U+007F to U+009F', () => {
    let asked = 0;
    for (const point of CONTROLS) {
      const control = String.fromCodePoint(point);
      // The five that are whitespace (tab, line break, vertical tab, form feed, carriage return) are trimmed before
      // the address and after it, as a space is. Every other one is refused wherever it stands, and those five inside it.
      const places = /\s/u.test(control)
        ? [`hello@northside${control}.example`]
        : [`${control}hello@northside.example`, `hello@northside${control}.example`, `hello@northside.example${control}`];
      for (const address of places) {
        asked += 1;
        expect(validateContent(withEmail(address), design), shown(address)).toEqual([REFUSED]);
      }
    }
    expect(asked).toBe(65 * 3 - 5 * 2);
  });

  it('still refuses the Hangul fillers when they are the whole address with a visible letter: isBlank is not what refuses them', () => {
    // isBlank counts none of the Hangul fillers as nothing, so the rule is asked. Another held follow-up is about
    // isBlank itself: this holds the rule to refuse them whatever isBlank decides.
    for (const filler of ['\u115f', '\u1160', '\u3164', '\uffa0']) {
      const address = `${filler}jo@northside.example`;
      expect(isBlank(address), shown(address)).toBe(false);
      expect(validateContent(withEmail(address), design), shown(address)).toEqual([REFUSED]);
    }
  });
});

describe('the rule stops there', () => {
  it('the rule of B.2 makes the address an email field: a fact that stays optional, with its hint and its limit', () => {
    expect(SITE_RULES.find((rule) => rule.path === 'email')).toEqual({
      path: 'email',
      kind: 'fact',
      type: EMAIL,
      label: 'Email',
      hint: 'Your email address',
      max: 120,
    });
  });

  it('accepts a real address, so sending is not blocked', () => {
    // Capitals, digits, an underscore, a plus, a hyphen and an apostrophe are all part of real addresses. A name with an
    // accented letter is accepted in both of its forms, composed and decomposed: #117 named it next to the twelve.
    const real = [
      'hello@northside.example',
      'jo+tag@example.co.uk',
      'Jo.Smith@Northside.Example',
      'jo2@northside.example',
      'jo_smith@northside.example',
      'jo.smith+enquiries@northside-home.example',
      "o'brien@northside.example",
      'j\u00e9@northside.example',
      'je\u0301@northside.example',
    ];
    for (const good of real) {
      const content = withEmail(good);
      expect(validateContent(content, design), good).toEqual([]);
      expect(isBlocking(validateContent(content, design)), good).toBe(false);
    }
  });

  it('accepts an address as long as the limit allows, and one character more is still too long', () => {
    const atTheLimit = `${'a'.repeat(102)}@northside.example`;
    expect(atTheLimit).toHaveLength(120);
    expect(validateContent(withEmail(atTheLimit), design)).toEqual([]);
    expect(validateContent(withEmail(`${atTheLimit}a`), design)).toEqual([
      { sectionId: 'site', path: 'email', code: 'TOO_LONG', message: 'Email is at most 120 characters.' },
    ]);
  });

  it('an address with spaces around it is trimmed, as text is', () => {
    expect(validateContent(withEmail('  hello@northside.example  '), design)).toEqual([]);
  });

  it('an empty address, or one of only spaces, is still left out, and does not block sending', () => {
    for (const nothing of ['', '   ']) {
      const content = withEmail(nothing);
      expect(validateContent(content, design), JSON.stringify(nothing)).toEqual([]);
      expect(isBlocking(validateContent(content, design)), JSON.stringify(nothing)).toBe(false);
    }
  });

  it('an address made only of characters a reader cannot see counts as nothing, as every text does, and is not reported', () => {
    // A zero-width space, a soft hyphen, a byte order mark and a variation selector. isBlank decides that nothing a
    // reader can see is left, and that comes before the rule for an address.
    for (const unseen of ['\u200b', '\u00ad', '\ufeff', '\u200b\ufeff', '\u{FE0F}']) {
      const content = withEmail(unseen);
      expect(validateContent(content, design), JSON.stringify(unseen)).toEqual([]);
      expect(isBlocking(validateContent(content, design)), JSON.stringify(unseen)).toBe(false);
    }
  });

  it('the hint is still reported as the hint, and as nothing else', () => {
    // "Your email address" is not an address either, but it is the hint, and it has its own message.
    const content = withEmail('Your email address');
    expect(validateContent(content, design)).toEqual([
      {
        sectionId: 'site',
        path: 'email',
        code: 'EXAMPLE_FACT',
        message: 'Email still shows the hint. Type the real one, or leave it empty.',
      },
    ]);
  });

  it('a value that is not text is still reported as not text', () => {
    const content = withEmail(42 as unknown as string);
    expect(validateContent(content, design)).toEqual([
      { sectionId: 'site', path: 'email', code: 'BAD_FORMAT', message: 'Email is text.' },
    ]);
  });

  it('the phone number, which is free text, is not touched', () => {
    for (const phone of ['javascript:alert(1)', '416 555 0134', 'northside.example']) {
      const content = withEmail('hello@northside.example');
      content.site.phone = phone;
      expect(validateContent(content, design), phone).toEqual([]);
    }
  });

  it('the same text in a web address keeps its own message', () => {
    const content = withEmail('hello@northside.example');
    content.site.social = [{ label: 'Instagram', url: 'jo@example' }];
    expect(validateContent(content, design)).toEqual([
      {
        sectionId: 'site',
        path: 'social.0.url',
        code: 'BAD_FORMAT',
        message: 'Link is a full web address, starting with http:// or https://.',
      },
    ]);
  });
});
