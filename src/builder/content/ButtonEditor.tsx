import { SECTION_NAMES } from '../../site/contract/section';
import type { Button, SiteContent } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { FieldRule } from '../../site/spec/schema';
import { FaultNote, faultProps, isAtLimit, type FieldFault } from './FieldEditor';

/** The most characters on a button, as `validateContent` holds a label to. */
export const BUTTON_LABEL_MAX = 24;

export interface TargetOption {
  value: string;
  label: string;
}

/**
 * Where a link may go, chosen for the visitor: every section of the page, by its name, then the phone number and the
 * email address when the visitor has typed them. A section type that is on the page more than once is numbered.
 */
export function targetOptions(design: Design, site: SiteContent): TargetOption[] {
  const counts = new Map<string, number>();
  for (const section of design.sections) counts.set(section.type, (counts.get(section.type) ?? 0) + 1);
  const seen = new Map<string, number>();
  const sections = design.sections.map((section) => {
    const at = (seen.get(section.type) ?? 0) + 1;
    seen.set(section.type, at);
    return { value: '#' + section.id, label: SECTION_NAMES[section.type] + ((counts.get(section.type) ?? 0) > 1 ? ` (${at})` : '') };
  });
  const phone = site.phone?.trim();
  const email = site.email?.trim();
  return [
    ...sections,
    ...(phone ? [{ value: 'tel:' + phone, label: 'Phone number' }] : []),
    ...(email ? [{ value: 'mailto:' + email, label: 'Email address' }] : []),
  ];
}

export interface ButtonEditorProps {
  /** The id of the field, which gives its controls theirs. */
  id: string;
  rule: FieldRule;
  value: Button | undefined;
  design: Design;
  site: SiteContent;
  /** Only where the link goes: the rule is a `target`. */
  targetOnly?: boolean;
  /** Where the field is, as the form knows it (Task 3.6). */
  path?: string;
  /** The message at this field, from a save or a send the server refused (Task 3.6). */
  fault?: FieldFault;
  onPatch(button: Button | undefined): void;
}

/**
 * A button: the words on it, and where it goes, chosen from the sections on the page, the phone number and the email
 * address. A target that is none of these (a web address a starting design gave) stays as it is until another is
 * chosen, so nothing is lost. The target is written as it is into a link, and only these shapes may pass (B.3).
 */
export function ButtonEditor({ id, rule, value, design, site, targetOnly = false, path, fault, onPatch }: ButtonEditorProps) {
  const label = value?.label ?? '';
  const target = value?.target ?? '';
  const options = targetOptions(design, site);
  const known = options.some((one) => one.value === target);
  const atLimit = isAtLimit({ ...rule, max: BUTTON_LABEL_MAX }, label);
  /** Writes the button with what changed. A button with no words and nowhere to go is taken away. */
  const write = (changed: { label?: string; target?: string }): void => {
    const words = changed.label ?? label;
    const to = changed.target ?? target ?? options[0]?.value ?? '';
    if (words === '' && to === '') onPatch(undefined);
    else onPatch({ label: words, target: to });
  };

  return (
    <div class="b-field b-button" data-field={path}>
      {targetOnly ? null : (
        <>
          <label for={`${id}-label`}>{rule.label}: words on it</label>
          <input
            id={`${id}-label`}
            type="text"
            maxlength={BUTTON_LABEL_MAX}
            value={label}
            {...faultProps(fault, atLimit ? `${id}-count` : undefined)}
            onInput={(event) => write({ label: event.currentTarget.value })}
          />
          {/* The count of the characters, only once the words reach the most. */}
          {atLimit ? (
            <span class="b-count" id={`${id}-count`}>
              {label.length}/{BUTTON_LABEL_MAX}
            </span>
          ) : null}
        </>
      )}
      <label for={`${id}-target`}>{rule.label}: where it goes</label>
      <select id={`${id}-target`} value={target} {...faultProps(fault, undefined)} onChange={(event) => write({ target: event.currentTarget.value })}>
        {known || target === '' ? null : (
          <option value={target}>{target}</option>
        )}
        <option value="">Choose</option>
        {options.map((one) => (
          <option key={one.value} value={one.value}>
            {one.label}
          </option>
        ))}
      </select>
      <FaultNote fault={fault} />
    </div>
  );
}
