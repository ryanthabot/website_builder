import type { Content, SiteContent } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { FieldRule, ListRule } from '../../site/spec/schema';
import { validateContent } from '../../site/spec/validate';
import { SECTION_NAMES } from '../../site/contract/section';
import { FieldEditor, FormContext, readAt, type FieldFault } from './FieldEditor';
import { ListEditor } from './ListEditor';

export interface SectionProgress {
  /** "site", or the section's id. */
  id: string;
  name: string;
  /** Nothing in its wording is missing or wrong. */
  finished: boolean;
  /** What it still needs, each as a sentence a visitor reads. */
  needed: string[];
}

/** For the business, then for each section of the page in order: whether its wording is finished, and if not, what it still needs. */
export function sectionProgress(content: Content, design: Design): SectionProgress[] {
  const issues = validateContent(content, design);
  const rows = [{ id: 'site', name: 'Your business' }, ...design.sections.map((section) => ({ id: section.id, name: SECTION_NAMES[section.type] }))];
  return rows.map((row) => {
    const needed = issues.filter((issue) => issue.sectionId === row.id).map((issue) => issue.message);
    return { ...row, finished: needed.length === 0, needed };
  });
}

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
export function SectionForm({ id, name, fields, lists, value, examples, design, site, faults = {}, onPatch }: SectionFormProps) {
  return (
    <FormContext.Provider value={{ onPatch: (path, changed) => onPatch(rootedPath(id, path), changed), examples, design, site, key: id, faults }}>
      <fieldset class="b-section-form" id={`form-${id}`}>
        <legend>{name}</legend>
        {fields
          .filter((rule) => !rule.path.includes('*'))
          .map((rule) => (
            <FieldEditor key={rule.path} rule={rule} path={rule.path} value={readAt(value, rule.path)} />
          ))}
        {Object.entries(lists)
          .filter(([key]) => !key.includes('.*.'))
          .map(([key, rule]) => (
            <ListEditor key={key} rulePath={key} rule={rule} fields={fields} lists={lists} path={key} value={readAt(value, key)} />
          ))}
      </fieldset>
    </FormContext.Provider>
  );
}
