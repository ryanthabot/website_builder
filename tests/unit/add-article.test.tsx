import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { blankDesign, ruleExamples } from '../../src/builder/blank';
import { ContentStep, patchContent } from '../../src/builder/pages/ContentStep';
import { content, design, examples } from '../../src/builder/state';
import { named, parse, roles, type Markup } from './builder-markup';

/**
 * Every "Add a ..." button of the wording step reads its article (issue #258, item 12). The features list said "Add a
 * item", its items being "Item"; the same slip was in "Add a area" and in "Add a included". The article is read from what
 * the step draws, for a design with every section type, so a list the schema gains later is read here too.
 */

/** What is wrong with the words of a button that adds an item, when nothing is: the article is "an" before a vowel letter and "a" before all else. That is right for every name a list has (`itemLabel` in the schema): none begins with a letter that is not sounded, or with a "u" said as "you". */
export function articleFaults(words: string): string[] {
  const found = /^Add (a|an) (\S+)$/.exec(words.trim());
  if (!found) return [];
  const wanted = /^[aeiou]/i.test(found[2]!) ? 'an' : 'a';
  return found[1] === wanted ? [] : [`"${words.trim()}": the article is "${wanted}" before "${found[2]!}"`];
}

const addButtonNames = (): string[] => {
  const root: Markup = parse(render(<ContentStep />));
  return roles(root, 'button').map((one) => named(one)).filter((one) => /^Add (a|an) \S+$/.test(one));
};

beforeEach(() => {
  design.value = { ...blankDesign(), sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })) };
  content.value = ruleExamples(design.value);
  // The list inside an item (what a plan includes) is drawn under each plan, and a plan is a fact: one is put there.
  content.value = patchContent(content.value, 'pricing.plans', [{ features: [] }]);
  examples.value = content.value;
});

describe('the "Add a ..." buttons of the wording step', () => {
  it('each one reads its article', () => {
    const names = addButtonNames();
    // Every list of every section type is drawn for this design, so every such button is read.
    expect(names.length).toBeGreaterThan(8);
    for (const one of names) expect(articleFaults(one), one).toEqual([]);
  });

  it('the features list says "Add an item", and the areas and what a plan includes read the same way', () => {
    const names = addButtonNames();
    // "Add a photo" is the photos step's, and is not drawn here.
    for (const one of ['Add an item', 'Add an area', 'Add an included', 'Add a question', 'Add a row']) expect(names, one).toContain(one);
    for (const one of ['Add a item', 'Add a area', 'Add a included']) expect(names, one).not.toContain(one);
  });

  it('the reader reports a wrong article, and nothing else', () => {
    expect(articleFaults('Add a item')).toEqual(['"Add a item": the article is "an" before "item"']);
    expect(articleFaults('Add a area')).toEqual(['"Add a area": the article is "an" before "area"']);
    expect(articleFaults('Add an question')).toEqual(['"Add an question": the article is "a" before "question"']);
    expect(articleFaults('Add a question')).toEqual([]);
    expect(articleFaults('Add an item')).toEqual([]);
    expect(articleFaults('Add a section')).toEqual([]);
  });
});
