import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/site/spec/content';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type FieldType } from '../../src/site/spec/schema';
import { expand, validateContent } from '../../src/site/spec/validate';
import { blocks, readPlan, section } from './plan-read';

/**
 * Issue #138. The sweep, the gallery and the contract test each draw a layout with three wordings, and the long one
 * comes from `buildFixtureContent(design, 'long')`, the B.5 of plan.md. B.5 says of that size: "The `long` size fills
 * a rule up to its limit: every text field, every address and every list is as long as its rule allows, except the
 * business name". Two lines of its code did otherwise.
 *
 * - `words(n)` joined words of five characters with a space between them and cut the result to `n`. Ten words give 59
 *   characters and not 60, so every length that is a multiple of six, up to 60, came out one character short. From 61
 *   characters on the words have six, and 91 of the 700 lengths asked for here end with the space that was left over.
 *   The validation of B.3 trims a text before it measures it, so such a text is shorter than it looks to a layout.
 * - `case 'button'` gave the example of the rule at every size but `special`. So no sweep ever drew a button labelled
 *   with more than 11 characters, where a client may type 24 (B.3), and a hero has two buttons beside each other.
 *
 * Measured before the change, on `main` at d380a88, by the readings below, on the 120 rules of the schema. At `long`,
 * 34 of the 81 texts and all 9 buttons are not filled as B.5 says: 19 texts are one character short (3 of a limit of
 * 12, 1 of 24, 5 of 30 and 10 of 60), 6 texts of a limit of 200 end with a space, and the 9 buttons keep the example
 * of their rule. The issue counted the same 29 values by their length alone, the business name among them, which B.5
 * fills at no limit; it did not see the six that end with a space, because their length is the limit of their rule.
 * The validation of B.3 reports nothing at `long`, as the issue says.
 *
 * What B.5 does now: `words(n)` gives exactly n characters, with a letter where the cut falls on a space, and at
 * `long` a button's label is `words(24)`. What follows the readings proves that each can fail: the two lines of
 * before #138 are put back into a copy of B.5, one at a time and both together, and a `words` that gives one
 * character too many is put in for the third reading.
 *
 * The code is read as `client-site-search-rules.test.ts` reads the generator: from the file from the day the
 * repository has it (Task 1.8 makes `src/site/spec/fixtures.ts` from this block), and until then from its block of
 * the plan. The block is found by its heading and by the line above it that names the file, never by line number.
 * It runs as the plan writes it, with the schema of the repository standing in for the one file it reads.
 *
 * The rules are read from `schema.ts` and never from a list written by hand, so that a rule added later is held as
 * well, and a rule these readings cannot look at is said so, never passed over.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const FIXTURES = 'src/site/spec/fixtures.ts';

// ---------- The code of B.5, as the repository has it, run here ----------

/** B.5 as the repository has it: its file from the day Task 1.8 puts it there, and until then its block of the plan. */
function wordingOf(): string {
  if (existsSync(join(ROOT, FIXTURES))) return readFileSync(join(ROOT, FIXTURES), 'utf8').replaceAll('\r\n', '\n');
  const found = blocks(section(PLAN, /^### B\.5 /)).filter((one) => one.lang === 'ts' && one.before.includes(`\`${FIXTURES}\``));
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} TypeScript blocks under ### B.5 for ${FIXTURES}, and this reads one.`);
  return `${found[0]!.body.join('\n')}\n`;
}

const WORDING = wordingOf();

/** TypeScript as JavaScript, with nothing else changed. */
const transpile = (source: string): string =>
  ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

/** What B.5 exports that these readings call. */
type Builder = (design: Design, size: 'default' | 'long' | 'min' | 'many' | 'special') => Content;

/**
 * B.5 as it is written, run here. It reads one file when it runs, the rules of B.2, and those are whatever `rules`
 * holds: the schema of the repository, or a stand-in. Anything else it asks for stops the run.
 */
function builderFrom(source: string, rules: Record<string, unknown>): Builder {
  const module = { exports: {} as Record<string, unknown> };
  new Function('exports', 'require', transpile(source))(module.exports, (id: string) => {
    if (id !== './schema') throw new Error(`${FIXTURES} asks for "${id}", and this run has only the schema to give it.`);
    return rules;
  });
  const { buildFixtureContent } = module.exports;
  if (typeof buildFixtureContent !== 'function') throw new Error(`${FIXTURES} exports no function as buildFixtureContent.`);
  return buildFixtureContent as Builder;
}

/** The schema of the repository: what B.5 reads when it runs. */
const SCHEMA: Record<string, unknown> = { SECTION_RULES, SITE_LISTS, SITE_RULES };
/** B.5 on the schema of the repository. */
const builderOf = (source: string): Builder => builderFrom(source, SCHEMA);

/** A design with a section of every type, each named after its type. */
const EVERY_TYPE: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
};

/** A text as a report shows it: in quotes, with its middle left out when it is long. */
const quoted = (text: string): string =>
  text.length <= 60 ? JSON.stringify(text) : `${JSON.stringify(text.slice(0, 24))} … ${JSON.stringify(text.slice(-24))}`;

/** Numbers as a report gives them: all of them, or the first six and the last three when there are many. */
const listed = (numbers: number[]): string =>
  numbers.length <= 12 ? numbers.join(', ') : `${numbers.slice(0, 6).join(', ')}, …, ${numbers.slice(-3).join(', ')} (${numbers.length} numbers)`;

// ---------- words(n): a text of exactly n characters ----------

/** The lengths asked of `words(n)`, from one character up. No text of the schema may be longer than 600 characters. */
const LENGTHS = 700;
/** Lowercase letters, digits and single spaces, with no space first or last. */
const A_TEXT = /^[a-z0-9]+( [a-z0-9]+)*$/;

/**
 * A stand-in for the schema: one text rule for each length, on the site, and no list and no section. At the long size
 * a text rule gives `words(n)`, where n is the limit of the rule, so `words` is reached as the sweep reaches it:
 * through `buildFixtureContent`, with nothing of the module changed to reach it.
 */
const ONE_RULE_PER_LENGTH: Record<string, unknown> = {
  SECTION_RULES: {},
  SITE_LISTS: {},
  SITE_RULES: Array.from({ length: LENGTHS }, (_, at): FieldRule => ({ path: `t${at + 1}`, kind: 'marketing', type: 'text', label: 'Text', max: at + 1 })),
};
const NO_SECTION: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: [] };

/** What is wrong with a text of `words(n)`: nothing, or which of the three faults it has. */
const faultOf = (text: string, n: number): 'short' | 'long' | 'other' | null =>
  text.length < n ? 'short' : text.length > n ? 'long' : A_TEXT.test(text) ? null : 'other';

/** B.5: `words(n)` gives exactly n characters: lowercase letters, digits and single spaces, with no space first or last. */
function theWords(source: string): string[] {
  const { site } = builderFrom(source, ONE_RULE_PER_LENGTH)(NO_SECTION, 'long') as unknown as { site: Record<string, unknown> };
  const given = Array.from({ length: LENGTHS }, (_, at) => site[`t${at + 1}`]);
  // A check that measured nothing must not pass as a check that found nothing.
  if (given.some((value) => typeof value !== 'string')) {
    return [`B.5 gives no text for ${given.filter((value) => typeof value !== 'string').length} of the ${LENGTHS} lengths, so words(n) was not reached.`];
  }
  const texts = given as string[];
  const said: [fault: 'short' | 'long' | 'other', how: string][] = [
    ['short', 'fewer characters than n'],
    ['long', 'more characters than n'],
    ['other', 'a character that is not a lowercase letter, a digit or a single space, or a space first or last'],
  ];
  return said.flatMap(([fault, how]) => {
    const lengths = texts.flatMap((text, at): number[] => (faultOf(text, at + 1) === fault ? [at + 1] : []));
    // The longest length that is wrong is named whole: it is the most a client may type.
    const n = lengths.at(-1);
    if (n === undefined) return [];
    const text = texts[n - 1]!;
    return [
      `words(n) gives ${how} for ${lengths.length} of the ${LENGTHS} lengths, n = ${listed(lengths)}. words(${n}) is ${text.length} characters, ${quoted(text)}, where ${n} are allowed.`,
    ];
  });
}

// ---------- The long size, on every rule of the schema ----------

/** The most characters on a button: the rule of B.3, which a button rule of B.2 carries no limit for. */
const BUTTON_MAX = 24;
/** The one text B.5 fills at no limit: every size but `special` gives the business name as this, so that a test can name it. */
const BUSINESS_NAME = 'Northside Home Services';
/** The kinds of rule whose length these readings do not judge: issue #138 is not about them. A date is one since issue #217: it holds a form, not a length. */
const NOT_JUDGED: readonly FieldType[] = ['photo', 'boolean', 'price', 'icon', 'url', 'target', 'email', 'date'];

/**
 * Every rule of the site and of every section type, read from the schema and never from a list written by hand: the
 * section it belongs to ("site", or the type of the section), and the rule.
 */
const EVERY_RULE: [sectionId: string, rule: FieldRule][] = [
  ...SITE_RULES.map((rule): [string, FieldRule] => ['site', rule]),
  ...SECTION_TYPES.flatMap((type): [string, FieldRule][] => SECTION_RULES[type].fields.map((rule) => [type, rule])),
];

/**
 * How a text falls short of a limit at the long size: nothing, or what is wrong. The validation of B.3 trims a text
 * before it measures it, so a space at either end is no character to it.
 */
function fallsShort(value: unknown, limit: number): string | null {
  if (typeof value !== 'string') return `gives ${JSON.stringify(value)}, and not a text`;
  if (value.trim() !== value) return `starts or ends with a space, which the validation of B.3 trims away: ${quoted(value)}`;
  return value.length === limit ? null : `is ${value.length} characters, ${quoted(value)}, where ${limit} are allowed`;
}

/** Of how many values a rule has, when more than one is wrong. */
const inHowMany = (wrong: number, all: number): string => (wrong > 1 ? `, in ${wrong} of its ${all} values` : '');

/** How many rules of each kind a reading looked at. */
type Looked = { text: number; button: number; other: number };

/** What a reading looked at, for a report: the numbers go with every failure. */
const lookedAt = (looked: Looked): string =>
  `At size long, these readings looked at ${EVERY_RULE.length} rules of the schema: ${looked.text} texts, ${looked.button} buttons and `
  + `${looked.other} of a kind whose length they do not judge (${NOT_JUDGED.join(', ')}).`;

/**
 * B.5 at the long size, on every rule of the schema: a text is as long as its rule allows, the business name
 * excepted, and a button's label is 24 characters. What is wrong, as a report says it.
 */
function theLongSize(source: string): { wrong: string[]; looked: Looked } {
  const content = builderOf(source)(EVERY_TYPE, 'long');
  const wrong: string[] = [];
  const looked: Looked = { text: 0, button: 0, other: 0 };
  for (const [sectionId, rule] of EVERY_RULE) {
    const name = `${sectionId}:${rule.path}`;
    const values = expand(sectionId === 'site' ? content.site : content.sections[sectionId], rule.path);
    if (values.length === 0) {
      wrong.push(`${name} at size long reaches no value, so its length was not looked at.`);
    } else if (rule.type === 'text' || rule.type === 'long') {
      looked.text += 1;
      if (rule.path === 'businessName') {
        // B.5 fills no limit here: every size but `special` gives the business name as "Northside Home Services".
        const value = values[0]!.value;
        if (value !== BUSINESS_NAME) wrong.push(`${name} at size long is ${JSON.stringify(value)}, and B.5 gives it as ${JSON.stringify(BUSINESS_NAME)} at every size but special.`);
      } else if (rule.max === undefined) {
        wrong.push(`${name} is a text with no limit, so the long size cannot fill it up to one.`);
      } else {
        const short = values.filter(({ value }) => fallsShort(value, rule.max!) !== null);
        if (short.length > 0) wrong.push(`${name} at size long ${fallsShort(short[0]!.value, rule.max!)}${inHowMany(short.length, values.length)}.`);
      }
    } else if (rule.type === 'button') {
      looked.button += 1;
      const labels = values.map(({ value }): unknown =>
        typeof value === 'object' && value !== null ? (value as Record<string, unknown>).label : undefined,
      );
      // The label is not trimmed before it is measured, as the words on a button are drawn as they are.
      const short = labels.filter((label): label is unknown => typeof label !== 'string' || label.trim() !== label || label.length !== BUTTON_MAX);
      if (short.length > 0) {
        const label = short[0]!;
        const what =
          typeof label !== 'string'
            ? `not a button with a label, but ${JSON.stringify(label)}`
            : `a button labelled ${JSON.stringify(label)}, ${label.trim() === label ? `${label.length} characters, where a label may be ${BUTTON_MAX}` : 'with a space at one end'}`;
        wrong.push(`${name} at size long is ${what}${inHowMany(short.length, values.length)}.`);
      }
    } else if (NOT_JUDGED.includes(rule.type)) {
      looked.other += 1;
    } else {
      wrong.push(`${name} is of a kind these readings do not know, "${rule.type}", so its length was not looked at.`);
    }
  }
  return { wrong, looked };
}

// ---------- B.3 on the long size ----------

/** B.5: what it builds has nothing wrong with it in the validation of B.3. Here at the long size, on a design with a section of every type. */
function theValidation(source: string): string[] {
  const content = builderOf(source)(EVERY_TYPE, 'long');
  return validateContent(content, EVERY_TYPE).map((issue) => `${issue.sectionId}:${issue.path} ${issue.code}: ${issue.message}`);
}

describe('the long size of buildFixtureContent', () => {
  it('gives words(n) exactly n characters for every n from 1 to 700: lowercase letters, digits and single spaces, with no space first or last', () => {
    expect(theWords(WORDING)).toEqual([]);
  });

  it('fills every text up to the limit of its rule, on every rule of the schema, and gives every button 24 characters', () => {
    const { wrong, looked } = theLongSize(WORDING);
    console.log(lookedAt(looked));
    expect(wrong, lookedAt(looked)).toEqual([]);
  });

  it('has nothing wrong with it in the validation of B.3, for a design with a section of every type', () => {
    expect(theValidation(WORDING)).toEqual([]);
  });
});

describe('the 24 characters of a button', () => {
  it('are the limit of B.3: a label of 24 characters passes, and one of 25 is reported', () => {
    const content = builderOf(WORDING)(EVERY_TYPE, 'long') as unknown as { sections: Record<string, Record<string, unknown>> };
    const reported = (length: number): unknown[] => {
      content.sections['header']!['button'] = { label: 'x'.repeat(length), target: '#contact' };
      return validateContent(content as unknown as Content, EVERY_TYPE).filter((issue) => issue.sectionId === 'header' && issue.path === 'button');
    };
    expect(reported(BUTTON_MAX)).toEqual([]);
    expect(reported(BUTTON_MAX + 1)).toEqual([{ sectionId: 'header', path: 'button', code: 'TOO_LONG', message: `Button is at most ${BUTTON_MAX} characters.` }]);
  });
});

// ---------- The same readings on copies of B.5 with the lines of before #138 ----------

/** The two lines of B.5 as they were before #138, at d380a88. */
const WORDS_BEFORE =
  "const words = (chars: number): string => Array.from({ length: Math.ceil(chars / 6) }, (_, i) => `word${i}`).join(' ').slice(0, chars);";
const BUTTON_BEFORE =
  "return skip ? undefined : { label: size === 'special' ? special(24) : (rule.example ?? 'Go'), target: '#contact' };";
/** The same two lines as B.5 has them since #138. */
const WORDS_SINCE =
  "const words = (chars: number): string => Array.from({ length: Math.ceil(chars / 5) }, (_, i) => `word${i}`).join(' ').slice(0, chars).replace(/ $/, 'x');";
const BUTTON_SINCE =
  "return skip ? undefined : { label: size === 'special' ? special(24) : size === 'long' ? long(24) : (rule.example ?? 'Go'), target: '#contact' };";

/**
 * A copy of B.5 with the lines of before #138 put back in the place of those it has now, as `put` says. It stops
 * when a line of now is not there to be replaced, so a fault that was not planted is reported, never passed over.
 * The faults are in the copy, and nowhere else.
 */
function asBefore(put: { words?: boolean; button?: boolean }): string {
  let copy = WORDING;
  for (const [since, before, putBack] of [
    [WORDS_SINCE, WORDS_BEFORE, put.words],
    [BUTTON_SINCE, BUTTON_BEFORE, put.button],
  ] as const) {
    if (!copy.includes(since)) throw new Error(`B.5 no longer has the line "${since}", so the line of before #138 cannot be put in its place.`);
    if (putBack) copy = copy.replace(since, before);
  }
  return copy;
}

/** How many findings of the long size are of each kind: a text that is short, a text that ends with a space, and a button. */
const ofEachKind = (wrong: string[]): number[] => [
  wrong.filter((one) => / at size long is \d+ characters, /.test(one)).length,
  wrong.filter((one) => /starts or ends with a space/.test(one)).length,
  wrong.filter((one) => /is a button labelled/.test(one)).length,
];

describe('the same readings on copies of B.5 with the lines of before #138', () => {
  it('with the words() of before: report a text of 59 characters where 60 are allowed, and one that ends with a space', () => {
    const copy = asBefore({ words: true });
    expect(copy).not.toBe(WORDING);
    expect(theWords(copy)).toEqual([
      'words(n) gives fewer characters than n for 10 of the 700 lengths, n = 6, 12, 18, 24, 30, 36, 42, 48, 54, 60. '
        + 'words(60) is 59 characters, "word0 word1 word2 word3 word4 word5 word6 word7 word8 word9", where 60 are allowed.',
      expect.stringMatching(/^words\(n\) gives a character that is not .* for 91 of the 700 lengths, n = 67, 74, 81, 88, 95, 102, …, 683, 690, 698 \(91 numbers\)\. /),
    ]);
    const { wrong } = theLongSize(copy);
    // 21 texts are one character short and 6 end with a space: the 19 of the issue, and since issue #217 the owner's
    // name and the name of a place, two texts of 60 characters. A button is words(24) at this size, so each has 23.
    expect(ofEachKind(wrong)).toEqual([21, 6, 9]);
    expect(wrong).toContain('site:address.city at size long is 59 characters, "word0 word1 word2 word3 word4 word5 word6 word7 word8 word9", where 60 are allowed.');
    expect(wrong).toContain('header:button at size long is a button labelled "word0 word1 word2 word3", 23 characters, where a label may be 24.');
  });

  it("with the case 'button' of before: report a button labelled \"Get a quote\", and nothing else", () => {
    const copy = asBefore({ button: true });
    expect(theWords(copy)).toEqual([]);
    expect(theLongSize(copy).wrong).toEqual([
      'header:button at size long is a button labelled "Get a quote", 11 characters, where a label may be 24.',
      'hero:primaryButton at size long is a button labelled "Get a quote", 11 characters, where a label may be 24.',
      'hero:secondaryButton at size long is a button labelled "Go", 2 characters, where a label may be 24.',
      'offers:cta at size long is a button labelled "Ask us", 6 characters, where a label may be 24.',
      'process:cta at size long is a button labelled "Get a quote", 11 characters, where a label may be 24.',
      'features:cta at size long is a button labelled "Ask us", 6 characters, where a label may be 24.',
      'pricing:plans.*.cta at size long is a button labelled "Choose", 6 characters, where a label may be 24, in 4 of its 4 values.',
      'cta:button at size long is a button labelled "Get a quote", 11 characters, where a label may be 24.',
      'cta:secondaryButton at size long is a button labelled "Go", 2 characters, where a label may be 24.',
    ]);
  });

  it('with both: report the 34 rules of the issue at once, and the validation of B.3 still reports nothing', () => {
    const copy = asBefore({ words: true, button: true });
    const { wrong } = theLongSize(copy);
    // The 34 rules of the issue, and the two texts of 60 characters that issue #217 added.
    expect(wrong).toHaveLength(36);
    expect(ofEachKind(wrong)).toEqual([21, 6, 9]);
    // The wording of before was valid. The issue is not one that the validation of B.3 can see.
    expect(theValidation(copy)).toEqual([]);
  });

  it('with a words() that gives one character too many: the validation of B.3 reports texts as too long', () => {
    const copy = WORDING.replace(WORDS_SINCE, "const words = (chars: number): string => 'x'.repeat(chars + 1);");
    if (copy === WORDING) throw new Error(`B.5 no longer has the line "${WORDS_SINCE}", so a words() that is too long cannot be put in its place.`);
    const reported = theValidation(copy);
    expect(reported.length).toBeGreaterThan(0);
    expect(reported.filter((one) => !/ TOO_LONG: /.test(one))).toEqual([]);
    expect(reported).toContain('site:tagline TOO_LONG: Tagline is at most 80 characters.');
  });
});
