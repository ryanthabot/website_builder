import { describe, expect, it } from 'vitest';
import { ICON_NAMES } from '../../src/site/icons';
import { INDUSTRIES, STARTERS, type Starter } from '../../src/site/starters';
import type { ContentOf } from '../../src/site/spec/content';
import type { SectionType } from '../../src/site/spec/design';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { expand } from '../../src/site/spec/validate';

/**
 * What the brief of issue #236 asks of the twenty starting designs beyond the plan's own test
 * (tests/unit/starters.test.ts). They are the shop window, so each is held to be a site of its own and to carry no
 * fact: at least seven section types each; sixty different layouts together; the two of one industry in different
 * themes and layouts; no two with the same header, hero and footer; every fact empty; no sentence in more than two
 * designs; no placeholder word; every icon and every link of its own design.
 *
 * Each reading is given a known-bad: a copy of the twenty with the fault put back in memory, which it must report.
 */

type Examples = Starter['examples'];

/** The wording of one section of a design's examples, as the type of that section holds it. */
const sectionOf = <T extends SectionType>(examples: Examples, id: string): ContentOf<T> => examples.sections[id] as ContentOf<T>;

/** The starting design whose id is given. */
const one = (id: string): Starter => STARTERS.find((starter) => starter.id === id)!;

/** A copy of a starting design whose examples are changed by `change`. Nothing on disk is touched. */
const withExamples = (starter: Starter, change: (examples: Examples) => void): Starter => {
  const examples = structuredClone(starter.examples);
  change(examples);
  return { ...starter, examples };
};

/** A copy of a starting design whose design is changed by `change`. */
const withDesign = (starter: Starter, change: (design: Starter['design']) => void): Starter => {
  const design = structuredClone(starter.design);
  change(design);
  return { ...starter, design };
};

/** The twenty, with each of `changed` in the place of the design with its id. */
const instead = (...changed: Starter[]): Starter[] => STARTERS.map((starter) => changed.find((newOne) => newOne.id === starter.id) ?? starter);

/** The twenty, with the design `id` replaced by what `change` gives back. */
const changed = (id: string, change: (starter: Starter) => Starter): Starter[] => STARTERS.map((starter) => (starter.id === id ? change(starter) : starter));

/** A copy of a design whose sections are given the layouts of the first design's sections of the same type. */
const laidOutLike = (starter: Starter, model: Starter): Starter =>
  withDesign(starter, (design) => {
    design.sections.forEach((section) => {
      const other = model.design.sections.find((candidate) => candidate.type === section.type);
      if (other) section.layout = other.layout;
    });
  });

/** The layout of the first section of a type on a design, or nothing when the design has none. */
const layoutOf = (starter: Starter, type: string): number | undefined => starter.design.sections.find((section) => section.type === type)?.layout;

// ---------- the readings: what is wrong, as a report says it. Nothing wrong gives an empty list ----------

const counted = (starters: Starter[]): string[] => {
  const problems: string[] = [];
  if (starters.length !== 20) problems.push(`there are ${starters.length} starting designs, not twenty`);
  for (const { id } of INDUSTRIES) {
    const here = starters.filter((starter) => starter.industry === id).length;
    if (here !== 2) problems.push(`${id} has ${here} starting designs, not two`);
  }
  const named = new Map<string, string>();
  for (const starter of starters) {
    if (!starter.name.trim()) problems.push(`${starter.id} has no name`);
    const other = named.get(starter.name);
    if (other) problems.push(`${starter.id} and ${other} are both called "${starter.name}"`);
    named.set(starter.name, starter.id);
    if (!/^[a-z-]+\/\d+$/.test(starter.id) || !starter.id.startsWith(`${starter.industry}/`)) problems.push(`"${starter.id}" is not "<industry>/<n>" for the industry "${starter.industry}"`);
  }
  return problems;
};

const fewTypes = (starters: Starter[]): string[] =>
  starters
    .map((starter) => ({ starter, types: new Set(starter.design.sections.map((section) => section.type)).size }))
    .filter((here) => here.types < 7)
    .map((here) => `${here.starter.id} uses ${here.types} section types, fewer than seven`);

/** Every layout the designs use, as "hero-3". */
const layoutsUsed = (starters: Starter[]): Set<string> => new Set(starters.flatMap((starter) => starter.design.sections.map((section) => `${section.type}-${section.layout}`)));

const alike = (starters: Starter[]): string[] => {
  const problems: string[] = [];
  for (const { id } of INDUSTRIES) {
    const [first, second] = starters.filter((starter) => starter.industry === id);
    if (!first || !second) continue;
    if (first.design.theme === second.design.theme) problems.push(`${id}: both are in the theme ${first.design.theme}`);
    const types = new Set([...first.design.sections, ...second.design.sections].map((section) => section.type));
    const differ = [...types].filter((type) => layoutOf(first, type) !== layoutOf(second, type)).length;
    if (differ < 4) problems.push(`${id}: the two differ in ${differ} layouts, fewer than four`);
  }
  return problems;
};

const sharing = (starters: Starter[]): string[] => {
  const seen = new Map<string, string>();
  const problems: string[] = [];
  for (const starter of starters) {
    const key = `header-${layoutOf(starter, 'header')}, hero-${layoutOf(starter, 'hero')} and footer-${layoutOf(starter, 'footer')}`;
    const other = seen.get(key);
    if (other) problems.push(`${starter.id} and ${other} share ${key}`);
    else seen.set(key, starter.id);
  }
  return problems;
};

const empty = (value: unknown): boolean => value === undefined || value === null || value === '';

/** Every place a rule says a fact is, where something is written. An item in a list of only facts is one. */
const filledFacts = (starters: Starter[]): string[] => {
  const problems: string[] = [];
  const read = (starter: Starter, where: string, root: unknown, rules: FieldRule[]): void => {
    for (const field of rules) {
      if (field.kind !== 'fact') continue;
      for (const place of expand(root, field.path)) {
        if (!empty(place.value)) problems.push(`${starter.id} ${where}:${place.where || field.path} holds ${JSON.stringify(place.value)}`);
      }
    }
  };
  for (const starter of starters) {
    read(starter, 'site', starter.examples.site, SITE_RULES);
    for (const section of starter.design.sections) read(starter, section.id, starter.examples.sections[section.id], SECTION_RULES[section.type].fields);
  }
  return problems;
};

type Word = { text: string; field: FieldRule };

/**
 * Every piece of wording of a starting design, with the rule it answers to: its marketing lines and the words on its
 * buttons, inside its lists too. An icon, a target, a switch and a fact are not words.
 */
function wordsOf(starter: Starter): Word[] {
  const out: Word[] = [];
  const read = (root: unknown, rules: FieldRule[]): void => {
    for (const field of rules) {
      if (field.kind === 'fact' || ['icon', 'target', 'boolean', 'photo', 'price', 'url', 'email'].includes(field.type)) continue;
      for (const { value } of expand(root, field.path)) {
        if (typeof value === 'string' && value !== '') out.push({ text: value, field });
        else if (field.type === 'button' && typeof value === 'object' && value !== null && typeof (value as { label?: unknown }).label === 'string') {
          out.push({ text: (value as { label: string }).label, field });
        }
      }
    }
  };
  read(starter.examples.site, SITE_RULES);
  for (const section of starter.design.sections) read(starter.examples.sections[section.id], SECTION_RULES[section.type].fields);
  return out;
}

/** The sentences of a text, as one writing: in lowercase, one space between words. */
const sentencesOf = (text: string): string[] => text.toLowerCase().replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((each) => each.trim()).filter((each) => each !== '');

/** Sentences that are verbatim in more than two designs, and words on a button that are on more than three. */
const repeated = (starters: Starter[]): string[] => {
  const designs = new Map<string, Set<string>>();
  const buttons = new Map<string, Set<string>>();
  for (const starter of starters) {
    for (const { text, field } of wordsOf(starter)) {
      // The words on a button are not a sentence: they have their own bound below.
      if (field.type === 'button') buttons.set(text, new Set([...(buttons.get(text) ?? []), starter.id]));
      else for (const sentence of sentencesOf(text)) designs.set(sentence, new Set([...(designs.get(sentence) ?? []), starter.id]));
    }
  }
  return [
    ...[...designs].filter(([, ids]) => ids.size > 2).map(([sentence, ids]) => `"${sentence}" is verbatim in ${ids.size} designs: ${[...ids].join(', ')}`),
    ...[...buttons].filter(([, ids]) => ids.size > 3).map(([label, ids]) => `"${label}" is on a button in ${ids.size} designs: ${[...ids].join(', ')}`),
  ];
};

/** A word that says a place is waiting for text. */
const PLACEHOLDER = /\b(lorem|ipsum|example|sample|business name|placeholder|todo|fixme)\b/i;

const everyString = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(everyString)
      : value !== null && typeof value === 'object'
        ? Object.values(value).flatMap(everyString)
        : [];

const placeholders = (starters: Starter[]): string[] =>
  starters.flatMap((starter) => [starter.name, ...everyString(starter.examples)].filter((text) => PLACEHOLDER.test(text)).map((text) => `${starter.id}: "${text}"`));

/** Every value that stands under a key, at any depth. */
function valuesUnder(key: string, value: unknown, out: unknown[] = []): unknown[] {
  if (Array.isArray(value)) value.forEach((item) => valuesUnder(key, item, out));
  else if (value !== null && typeof value === 'object') {
    for (const [name, inner] of Object.entries(value)) {
      if (name === key) out.push(inner);
      valuesUnder(key, inner, out);
    }
  }
  return out;
}

/** Icons that are not icons, and links to a section that is not on that page. */
const wrongParts = (starters: Starter[]): string[] => {
  const problems: string[] = [];
  for (const starter of starters) {
    const ids = new Set(starter.design.sections.map((section) => section.id));
    for (const icon of valuesUnder('icon', starter.examples)) {
      if (typeof icon !== 'string' || !ICON_NAMES.includes(icon)) problems.push(`${starter.id}: there is no icon named ${JSON.stringify(icon)}`);
    }
    for (const target of valuesUnder('target', starter.examples)) {
      if (typeof target === 'string' && target.startsWith('#') && !ids.has(target.slice(1))) problems.push(`${starter.id}: "${target}" is no section of that page`);
    }
  }
  return problems;
};

// ---------- the checks ----------

describe('the twenty starting designs are a shop window (issue #236)', () => {
  it('are twenty: two for each industry, each with a name of its own and an id of "<industry>/<n>"', () => {
    expect(counted(STARTERS)).toEqual([]);
    // Known-bad: a design under the wrong industry, two with one name, and an id that is no "<industry>/<n>".
    expect(counted(instead({ ...one('food/1'), industry: 'retail' }))).toEqual([
      'food has 1 starting designs, not two',
      'retail has 3 starting designs, not two',
      '"food/1" is not "<industry>/<n>" for the industry "retail"',
    ]);
    expect(counted(instead({ ...one('food/2'), name: one('food/1').name }))).toEqual([`food/2 and food/1 are both called "${one('food/1').name}"`]);
    expect(counted(changed('food/1', (starter) => ({ ...starter, id: 'food' })))).toEqual(['"food" is not "<industry>/<n>" for the industry "food"']);
  });

  it('each use at least seven section types', () => {
    expect(fewTypes(STARTERS)).toEqual([]);
    // Known-bad: a design cut down to four types.
    const thin = withDesign(one('food/1'), (design) => {
      design.sections = design.sections.filter((section) => ['header', 'hero', 'contact', 'footer'].includes(section.type));
    });
    expect(fewTypes(instead(thin))).toEqual(['food/1 uses 4 section types, fewer than seven']);
  });

  it('together use at least sixty different layouts', () => {
    const used = layoutsUsed(STARTERS);
    console.log(`The twenty starting designs use ${used.size} different layouts.`);
    expect(used.size).toBeGreaterThanOrEqual(60);
    // Known-bad: every section on its first layout leaves one layout for each type the twenty use.
    const flat = STARTERS.map((starter) => withDesign(starter, (design) => design.sections.forEach((section) => (section.layout = 1))));
    expect([...layoutsUsed(flat)].sort()).toEqual(['contact-1', 'cta-1', 'footer-1', 'header-1', 'hero-1', 'about-1', 'process-1'].sort());
  });

  it('the two of one industry differ in theme and in at least four layouts', () => {
    expect(alike(STARTERS)).toEqual([]);
    // Known-bad: the café with the restaurant's layouts and theme.
    const twin: Starter = { ...laidOutLike(one('food/1'), one('food/2')), design: { ...laidOutLike(one('food/1'), one('food/2')).design, theme: one('food/2').design.theme } };
    expect(alike(instead(twin))).toEqual([`food: both are in the theme ${one('food/2').design.theme}`, 'food: the two differ in 0 layouts, fewer than four']);
    // And with the layouts alone: one problem, not two.
    expect(alike(instead(laidOutLike(one('food/1'), one('food/2'))))).toEqual(['food: the two differ in 0 layouts, fewer than four']);
  });

  it('no two designs share their header, hero and footer', () => {
    expect(sharing(STARTERS)).toEqual([]);
    // Known-bad: the gardener given the plumber's layouts.
    const plumber = one('home-services/1');
    expect(sharing(instead(laidOutLike(one('home-services/2'), plumber)))).toEqual([`home-services/2 and home-services/1 share header-${layoutOf(plumber, 'header')}, hero-${layoutOf(plumber, 'hero')} and footer-${layoutOf(plumber, 'footer')}`]);
  });

  it('every fact is empty: nothing is written where a rule says a fact goes', () => {
    expect(filledFacts(STARTERS)).toEqual([]);
    // Known-bad: a business name, and a figure in the hero.
    const named = withExamples(one('home-services/1'), (examples) => {
      examples.site.businessName = 'Anytime Plumbing';
    });
    expect(filledFacts(instead(named))).toEqual(['home-services/1 site:businessName holds "Anytime Plumbing"']);
    const figured = withExamples(one('home-services/1'), (examples) => {
      sectionOf<'hero'>(examples, 'hero').facts = [{ value: '12', label: 'Years in business' }];
    });
    expect(filledFacts(instead(figured))).toEqual(['home-services/1 hero:facts.0.value holds "12"']);
  });

  it('no sentence is verbatim in more than two designs, and no words on a button in more than three', () => {
    expect(repeated(STARTERS)).toEqual([]);
    // Known-bad: the café's tagline on three other footers.
    const tagline = sectionOf<'footer'>(one('food/1').examples, 'footer').tagline!;
    const withTagline = (id: string): Starter =>
      withExamples(one(id), (examples) => {
        sectionOf<'footer'>(examples, 'footer').tagline = tagline;
      });
    expect(repeated(instead(withTagline('food/2'), withTagline('retail/1'), withTagline('retail/2')))).toEqual([`"${tagline.toLowerCase()}" is verbatim in 4 designs: food/1, food/2, retail/1, retail/2`]);
    // On one other design it is allowed: two in all. On two others it is three, as above.
    expect(repeated(instead(withTagline('food/2')))).toEqual([]);
    // Known-bad: the same words on a button in four designs. In three they are allowed.
    const withLabel = (id: string): Starter =>
      withExamples(one(id), (examples) => {
        sectionOf<'header'>(examples, 'header').button = { label: 'Book now', target: '#contact' };
      });
    expect(repeated(instead(withLabel('food/1'), withLabel('food/2'), withLabel('retail/1'), withLabel('retail/2')))).toEqual(['"Book now" is on a button in 4 designs: food/1, food/2, retail/1, retail/2']);
    expect(repeated(instead(withLabel('food/1'), withLabel('food/2'), withLabel('retail/1')))).toEqual([]);
  });

  it('no placeholder word is in the wording', () => {
    expect(placeholders(STARTERS)).toEqual([]);
    // Known-bad: a heading that says it is an example.
    const said = withExamples(one('food/1'), (examples) => {
      sectionOf<'hero'>(examples, 'hero').headline = 'Example headline for your business';
    });
    expect(placeholders(instead(said))).toEqual(['food/1: "Example headline for your business"']);
  });

  it('every icon is one the library holds, and every link goes to a section of its own design', () => {
    expect(wrongParts(STARTERS)).toEqual([]);
    // Known-bad: an icon that is not one, and a link to nowhere on that page.
    const lost = withExamples(one('food/1'), (examples) => {
      sectionOf<'hero'>(examples, 'hero').primaryButton.target = '#nope';
      sectionOf<'process'>(examples, 'process').steps[0]!.icon = 'not-an-icon';
    });
    expect(wrongParts(instead(lost))).toEqual(['food/1: there is no icon named "not-an-icon"', 'food/1: "#nope" is no section of that page']);
  });
});
