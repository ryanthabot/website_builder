import type { ContentIssue } from '../../site/spec/validate';
import type { Design } from '../../site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '../../site/spec/schema';

/**
 * Which step of the builder a field belongs to (issue #234). The wording step holds every field that is not a photo,
 * and the photos step holds the photo fields: the same rules draw both, and no form is written by hand.
 */

/** The rules of one form: its fields and its lists. */
export interface Rules {
  fields: FieldRule[];
  lists: Record<string, ListRule>;
}

/** A step of the wording: the words, or the photos. */
export type Part = 'words' | 'photos';

/** A path as a rule writes it: each place in a list is `*`, so "items.0.question" is "items.*.question". */
export const patternOf = (path: string): string => path.replace(/\.\d+(?=\.|$)/g, '.*');

const isPhoto = (rule: FieldRule | undefined): boolean => rule?.type === 'photo';

/** The fields inside one item of a list that holds objects: for "items", "items.*.name" and the like, lists inside left out. */
const itemFields = (rules: Rules, key: string): FieldRule[] =>
  rules.fields.filter((one) => one.path.startsWith(`${key}.*.`) && !one.path.slice(key.length + 3).includes('.'));

/** Whether a list holds a photo: each item is a photo, or an item has a photo among its fields. */
export function listHasPhotos(rules: Rules, key: string): boolean {
  return isPhoto(rules.fields.find((one) => one.path === `${key}.*`)) || itemFields(rules, key).some(isPhoto);
}

/** Whether a list holds something that is not a photo: an item that is not a photo, or a field of an item that is not one. */
export function listHasWords(rules: Rules, key: string): boolean {
  const item = rules.fields.find((one) => one.path === `${key}.*`);
  if (item) return !isPhoto(item);
  return itemFields(rules, key).some((one) => !isPhoto(one));
}

/** The rules one step draws of a form: the fields and the lists of its part. */
export function splitRules(rules: Rules, part: Part): Rules {
  const photos = part === 'photos';
  return {
    fields: rules.fields.filter((one) => isPhoto(one) === photos),
    lists: Object.fromEntries(Object.entries(rules.lists).filter(([key]) => (photos ? listHasPhotos(rules, key) : listHasWords(rules, key)))),
  };
}

/** Whether a form has anything for a step to show. */
export function hasPart(rules: Rules, part: Part): boolean {
  const { fields, lists } = splitRules(rules, part);
  return fields.length > 0 || Object.keys(lists).length > 0;
}

/** The rules of the form of the business, or of one section of the page. Nothing for a section the page does not hold. */
export function rulesOf(sectionId: string, design: Design): Rules | undefined {
  if (sectionId === 'site') return { fields: SITE_RULES, lists: SITE_LISTS };
  const type = design.sections.find((section) => section.id === sectionId)?.type;
  return type ? SECTION_RULES[type] : undefined;
}

/** The step an issue of the wording's own check belongs to: the photos when the rule at its place is a photo, and the wording for everything else. */
export function stepOfIssue(issue: Pick<ContentIssue, 'path'>, rules: Rules): Part {
  const pattern = patternOf(issue.path);
  const field = rules.fields.find((one) => one.path === pattern);
  if (field) return isPhoto(field) ? 'photos' : 'words';
  // An issue of a list as a whole (too few, too many): the photos only where the list holds nothing else.
  return pattern in rules.lists && listHasPhotos(rules, pattern) && !listHasWords(rules, pattern) ? 'photos' : 'words';
}
