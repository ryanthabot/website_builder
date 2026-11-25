import { describe, expect, it } from 'vitest';
import type { SectionContent } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { isBlocking, validateContent } from '../../src/site/spec/validate';

// Issue #27. The message of TOO_FEW gave the least number a list needs, not the number still missing. With one
// question of three it said "Add at least 3 more questions", where two more are enough. The reproduction found a
// second fault in the same message: with no question at all it said "Add at least 3 question." The word for one item
// was used for any number. Both come right when the message is built from the number still missing.
//
// The first tests are the known-bad examples of that: every list of B.2 that has a minimum, with every number of
// items from none up to one under the minimum. Each must be reported as TOO_FEW at its own path, with a message that
// says how many more are needed, and must stop the design from being sent. The last test of each list makes sure the
// refusal stops there: a list with its minimum is not reported at all.

/** A design with only a section of the given type. */
const designOf = (type: SectionType): Design => ({
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [{ id: type, type, layout: 1 }],
});

/** Wording with only that section, built by `section` around a given number of items. */
const contentWith = (type: SectionType, section: (count: number) => SectionContent, count: number) => ({
  site: { businessName: 'Northside' },
  sections: { [type]: section(count) },
});

const items = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

/**
 * Each list of B.2 that has a minimum: the type of its section, how its section is built around a number of items,
 * where the list is, and the message for each number of items from none up to one under the minimum.
 */
const LISTS: [SectionType, (count: number) => SectionContent, string, string[]][] = [
  ['offers', (count) => ({ heading: 'What we do', items: items(count, (i) => ({ name: `Thing ${i + 1}` })) }), 'items', ['Add at least 1 item.']],
  ['about', (count) => ({ heading: 'Who we are', paragraphs: items(count, String) }), 'paragraphs', ['Add at least 1 paragraph.']],
  ['process',
    (count) => ({ heading: 'How it works', steps: items(count, () => ({ title: 'Write to us', text: 'Tell us what you need.' })) }),
    'steps',
    ['Add at least 2 steps.', 'Add at least 1 more step.']],
  ['features',
    (count) => ({ heading: 'What you get', items: items(count, (i) => ({ icon: 'check', title: `Thing ${i + 1}` })) }),
    'items',
    ['Add at least 3 items.', 'Add at least 2 more items.', 'Add at least 1 more item.']],
  ['gallery',
    (count) => ({ heading: 'Our work', photos: items(count, (i) => ({ photoId: `p${i + 1}`, alt: 'A test photo' })) }),
    'photos',
    ['Add at least 2 photos.', 'Add at least 1 more photo.']],
  ['pricing',
    (count) => ({ heading: 'Simple prices', plans: items(count, (i) => ({ name: `Plan ${i + 1}`, price: { kind: 'quote' }, features: [] })) }),
    'plans',
    ['Add at least 2 plans.', 'Add at least 1 more plan.']],
  ['reviews',
    (count) => ({ heading: 'What customers say', reviews: items(count, () => ({ quote: 'Well done.', name: 'Alex' })) }),
    'reviews',
    ['Add at least 2 reviews.', 'Add at least 1 more review.']],
  ['faq',
    (count) => ({ heading: 'Questions', items: items(count, () => ({ question: 'Is it so?', answer: 'Yes.' })) }),
    'items',
    ['Add at least 3 questions.', 'Add at least 2 more questions.', 'Add at least 1 more question.']],
];

describe('a list that is shorter than its minimum', () => {
  for (const [type, section, list, messages] of LISTS) {
    messages.forEach((message, count) => {
      it(`is told how many it still needs: ${count} in ${type}.${list} gives "${message}"`, () => {
        const issues = validateContent(contentWith(type, section, count), designOf(type));
        expect(issues).toEqual([{ sectionId: type, path: list, code: 'TOO_FEW', message }]);
        expect(isBlocking(issues)).toBe(true);
      });
    });

    it(`is not reported once ${type}.${list} has its minimum`, () => {
      const issues = validateContent(contentWith(type, section, messages.length), designOf(type));
      expect(issues).toEqual([]);
      expect(isBlocking(issues)).toBe(false);
    });
  }
});
