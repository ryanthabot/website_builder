import type { Content, SiteContent } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { FieldRule, ListRule } from '../../site/spec/schema';
import { validateContent, type ContentIssue } from '../../site/spec/validate';
import { SECTION_NAMES } from '../../site/contract/section';
import { rulesOf, splitRules, stepOfIssue, type Part, type Rules } from './rules';
import { FieldEditor, FormContext, readAt, type FieldFault } from './FieldEditor';
import { ListEditor, besideOf, isBeside } from './ListEditor';

export interface SectionProgress {
  /** "site", or the section's id. */
  id: string;
  name: string;
  /** Nothing in its wording is missing or wrong. */
  finished: boolean;
  /** What it still needs, each as a sentence a visitor reads. */
  needed: string[];
}

/** The rules of the form of the business, or of one section of the page: nothing for a section the page does not hold. With the wording of the form, the rules are those its section draws on its layout (issue #303). */
export const formRules = (id: string, design: Design, wording?: unknown): Rules => rulesOf(id, design, wording) ?? { fields: [], lists: {} };

/**
 * For the business, then for each section of the page in order: whether its wording is finished, and if not, what it
 * still needs. For one step only (`part`): what the wording step or the photos step is responsible for (issue #234),
 * among the fields its section draws on its layout, or already holds.
 */
export function sectionProgress(content: Content, design: Design, part?: Part): SectionProgress[] {
  const issues = validateContent(content, design);
  const rows = [{ id: 'site', name: 'Your business' }, ...design.sections.map((section) => ({ id: section.id, name: SECTION_NAMES[section.type] }))];
  return rows.map((row) => {
    const mine = issues.filter((issue) => issue.sectionId === row.id && (!part || stepOfIssue(issue, formRules(row.id, design, row.id === 'site' ? content.site : content.sections[row.id])) === part));
    const needed = mine.map((issue) => issue.message);
    return { ...row, finished: needed.length === 0, needed };
  });
}

/** The issues of the wording's own check that one step is responsible for. `wording` is the wording of the section, as `sectionProgress` gives it. */
export const issuesOfPart = (issues: ContentIssue[], sectionId: string, design: Design, part: Part, wording?: unknown): ContentIssue[] =>
  issues.filter((issue) => issue.sectionId === sectionId && stepOfIssue(issue, formRules(sectionId, design, wording)) === part);

export interface SectionFormProps {
  /** "site", or the section's id. */
  id: string;
  /** How the form is named to a visitor and to a reader of the page: "FAQ". */
  name: string;
  fields: FieldRule[];
  lists: Record<string, ListRule>;
  /** The wording this form changes. */
  value: unknown;
  /** The example wording at the same place, to know a marketing line that still shows its example. */
  examples: unknown;
  /** Which step draws the form: the words (every field that is not a photo) or the photos. The words, left out. */
  only?: Part;
  design: Design;
  site: SiteContent;
  /** The message at each field, by path as the form knows it, from a save or a send the server refused (Task 3.6). */
  faults?: Record<string, FieldFault>;
  onPatch(path: string, value: unknown): void;
}

/** Where a field of a form stands in the whole wording: a field of the business under "site", a field of a section under the section's id. */
export const rootedPath = (id: string, path: string): string => (id === 'site' ? `site.${path}` : `${id}.${path}`);

/**
 * The form of the business, or of one section: every field from its rules, in the order of the rules, and every list
 * of it. No form is written by hand: the rules of B.2 are the form. Each field is written where it stands in the whole
 * wording (`rootedPath`), so the step's one writer is asked for "hero.headline" and never for "headline".
 */
export function SectionForm({ id, name, fields, lists, value, examples, only, design, site, faults = {}, onPatch }: SectionFormProps) {
  // The part of the rules this step draws: the lists and the fields inside them follow it too.
  const part = only ? splitRules({ fields, lists }, only) : { fields, lists };
  return (
    <FormContext.Provider value={{ onPatch: (path, changed) => onPatch(rootedPath(id, path), changed), examples, design, site, key: id, faults }}>
      <fieldset class="b-section-form" id={`form-${id}`}>
        <legend>{name}</legend>
        {part.fields
          .filter((rule) => !rule.path.includes('*'))
          .map((rule) => (
            <FieldEditor key={rule.path} rule={rule} path={rule.path} value={readAt(value, rule.path)} />
          ))}
        {/* A list that stands beside another (the dates of the paragraphs) is drawn under the items of that one, never alone. */}
        {Object.entries(part.lists)
          .filter(([key]) => !key.includes('.*.') && !isBeside(key))
          .map(([key, rule]) => (
            <ListEditor key={key} rulePath={key} rule={rule} fields={part.fields} lists={part.lists} path={key} value={readAt(value, key)} beside={besideOf(key, part.lists, value)} />
          ))}
      </fieldset>
    </FormContext.Provider>
  );
}
