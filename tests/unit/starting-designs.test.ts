import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
 * And what issue #297 asks of them as the cards of the picker (src/builder/starters/StarterPicker.tsx): no two
 * designs of one row of the picker show the same shape of hero.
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

/** A copy of a design whose hero is given a layout. */
const withHero = (starter: Starter, layout: number): Starter =>
  withDesign(starter, (design) => {
    design.sections.find((section) => section.type === 'hero')!.layout = layout;
  });

/**
 * The shape of a hero's first screen as the picture on the card of the picker shows it. Read from pictures of the ten
 * under the default theme (issue #297), when no starting design carried a photograph and an empty slot was a quiet tinted
 * panel (issue #235); from issue #350 the panel is a photograph wherever the design has one, and the shape is the same:
 * it says where the photograph stands beside the words, which is what tells two cards apart in a row. Two layouts that
 * put the same things in slightly different places are one shape: hero-2 and hero-6 are both a card on a dark field,
 * and hero-7 and hero-8 both a panel over the words.
 */
const SHAPE_OF: Record<number, string> = {
  1: 'words at the left and a panel at the right',
  2: 'a card on a dark field',
  3: 'giant words and no panel',
  4: 'a tinted half with the words and a panel half',
  5: 'words in the middle and a wide panel under',
  6: 'a card on a dark field',
  7: 'a panel over the words',
  8: 'a panel over the words',
  9: 'a narrow column of words',
  10: 'a block in the highlight colour at the left',
};
const shapeOf = (starter: Starter): string | undefined => SHAPE_OF[layoutOf(starter, 'hero')!];

/**
 * How many cards stand in a row of the picker at each of its layouts, from the widest window to the narrowest, as its
 * stylesheet says them (src/builder/starters/starters.css): three on a desk (issue #350), two on a phone. Nothing is
 * read when the stylesheet no longer says.
 */
const PICKER_COLUMNS: number[] = [
  ...readFileSync(join(process.cwd(), 'src', 'builder', 'starters', 'starters.css'), 'utf8').matchAll(/\.b-pick-grid\s*\{[^}]*?grid-template-columns:\s*repeat\((\d+),/g),
].map((found) => Number(found[1]));
/** A number as a report says it. */
const IN_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/**
 * Designs that stand in one row of the picker and show the same shape of hero, at every layout of the picker. The
 * picker shows the designs in the order of `starters` (its industries in order, then by number), so a row is that
 * many of them in a row. Nothing wrong gives an empty list.
 */
const twins = (starters: Starter[]): string[] => {
  if (PICKER_COLUMNS.length === 0 || starters.some((starter) => shapeOf(starter) === undefined)) return ['the rows of the picker, or the shape of a hero, were not read'];
  const problems: string[] = [];
  for (const count of PICKER_COLUMNS) {
    for (let at = 0; at < starters.length; at += count) {
      const row = starters.slice(at, at + count);
      row.forEach((one, here) => {
        for (const other of row.slice(here + 1)) {
          if (shapeOf(one) === shapeOf(other)) {
            problems.push(`${one.id} and ${other.id} stand in one row of the picker, ${IN_WORDS[count] ?? count} in a row, and both show ${shapeOf(one)} (hero-${layoutOf(one, 'hero')} and hero-${layoutOf(other, 'hero')})`);
          }
        }
      });
    }
  }
  return problems;
};

const empty = (value: unknown): boolean => value === undefined || value === null || value === '';

/** A sample photograph of the library's set (`SampleRef`, issue #350): the library's own, which the builder keeps as a photo the visitor may replace. It is no fact of the client's. */
const isSample = (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as { sample?: unknown }).sample === 'string';

/** Every place a rule says a fact is, where something is written. An item in a list of only facts is one. A sample photograph of the library is not written there: it is not the client's. */
const filledFacts = (starters: Starter[]): string[] => {
  const problems: string[] = [];
  const read = (starter: Starter, where: string, root: unknown, rules: FieldRule[]): void => {
    for (const field of rules) {
      if (field.kind !== 'fact') continue;
      for (const place of expand(root, field.path)) {
        // A sample photograph stands in a photo slot alone (issue #353): in a slot of any other kind it is something written where a fact goes.
        if (!empty(place.value) && !(field.type === 'photo' && isSample(place.value))) problems.push(`${starter.id} ${where}:${place.where || field.path} holds ${JSON.stringify(place.value)}`);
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
    // Known-bad: every section on its first layout leaves one layout for each type the twenty use. Since the redesign of beauty/1 (issue #353) the hair salon also carries an offers, a gallery and a FAQ section, so their first layouts stand here too.
    const flat = STARTERS.map((starter) => withDesign(starter, (design) => design.sections.forEach((section) => (section.layout = 1))));
    expect([...layoutsUsed(flat)].sort()).toEqual(['contact-1', 'cta-1', 'faq-1', 'footer-1', 'gallery-1', 'header-1', 'hero-1', 'about-1', 'offers-1', 'process-1'].sort());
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

  it('no two designs of one row of the picker show the same shape of hero, at every layout of the picker', () => {
    // The rows are read from the picker's own stylesheet, so that the reading follows it: three and two in a row (issue #350: three on a desk, where it was four).
    expect(PICKER_COLUMNS).toEqual([3, 2]);
    // Twenty designs make seven rows of three and ten of two: the reading looks at each.
    const rows = PICKER_COLUMNS.reduce((sum, count) => sum + Math.ceil(STARTERS.length / count), 0);
    expect(rows).toBe(17);
    expect(twins(STARTERS)).toEqual([]);
    // Known-bad: the bike shop given the restaurant's hero. They stand in one row of three only (the restaurant, the florist and the bike shop), and in no row of two.
    expect(twins(instead(withHero(one('retail/2'), layoutOf(one('food/2'), 'hero')!)))).toEqual([
      'food/2 and retail/2 stand in one row of the picker, three in a row, and both show a card on a dark field (hero-6 and hero-6)',
    ]);
    // Known-bad: the event planner given the photographer's shape under another number. The two stand in one row of two, and in one row of three with the dog groomer.
    expect(twins(instead(withHero(one('creative-events/2'), 6)))).toEqual([
      'creative-events/1 and creative-events/2 stand in one row of the picker, three in a row, and both show a card on a dark field (hero-2 and hero-6)',
      'creative-events/1 and creative-events/2 stand in one row of the picker, two in a row, and both show a card on a dark field (hero-2 and hero-6)',
    ]);
    // Known-bad: the hair salon and the barber in one row of three with the physiotherapy clinic: the salon given the clinic's hero.
    expect(twins(instead(withHero(one('beauty/1'), layoutOf(one('health/1'), 'hero')!)))).toEqual([
      'beauty/1 and health/1 stand in one row of the picker, three in a row, and both show a card on a dark field (hero-6 and hero-6)',
    ]);
    // Known-bad for the reading itself: a hero whose shape is not known is said so, and is never passed over.
    const unknown = withDesign(one('beauty/2'), (design) => {
      design.sections.find((section) => section.type === 'hero')!.layout = 11;
    });
    expect(twins(instead(unknown))).toEqual(['the rows of the picker, or the shape of a hero, were not read']);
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
    // Known-bad (issue #350): a photograph of a visitor's own, by its id, is a fact the design invents; a sample of the library's set is not.
    const photographed = withExamples(one('home-services/2'), (examples) => {
      (sectionOf<'hero'>(examples, 'hero') as unknown as Record<string, unknown>).photo = { photoId: 'p-1', alt: 'A garden' };
    });
    expect(filledFacts(instead(photographed))).toEqual(['home-services/2 hero:photo holds {"photoId":"p-1","alt":"A garden"}']);
    // A sample photograph of the set stands in a photo slot and is no fact (issues #350 and #353): the hair salon names sixteen, and nothing is said of them.
    expect(filledFacts(instead(one('beauty/1')))).toEqual([]);
    // Known-bad: a photograph the client added, in a photo slot; and a sample photograph written where a text is a fact.
    const added = withExamples(one('beauty/1'), (examples) => {
      sectionOf<'hero'>(examples, 'hero').photo = { photoId: 'p-1', alt: 'A photograph the client added' };
    });
    expect(filledFacts(instead(added))).toEqual(['beauty/1 hero:photo holds {"photoId":"p-1","alt":"A photograph the client added"}']);
    const misplaced = withExamples(one('beauty/1'), (examples) => {
      examples.site.phone = { sample: 'beauty-1', alt: 'Not a number' } as unknown as string;
    });
    expect(filledFacts(instead(misplaced))).toEqual(['beauty/1 site:phone holds {"sample":"beauty-1","alt":"Not a number"}']);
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
