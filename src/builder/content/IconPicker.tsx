import { ICON_NAMES } from '../../site/icons';
import { Icon } from '../../site/parts';
import type { FieldRule } from '../../site/spec/schema';
import { FaultNote, type FieldFault } from './FieldEditor';

/**
 * One of the library's icons: a grid of them, each with its name, and the chosen one marked. The drawings are held
 * once by the page (ContentStep), as symbols, and each icon here points at its own.
 */
export function IconPicker({ id, rule, value, path, fault, onChoose }: {
  /** The id of the field, which gives the radios their name. */
  id: string;
  rule: FieldRule;
  value: string | undefined;
  /** Where the field is, as the form knows it (Task 3.6). */
  path?: string;
  /** The message at this field, from a save or a send the server refused (Task 3.6). */
  fault?: FieldFault;
  onChoose(icon: string): void;
}) {
  const label = `${id}-label`;
  return (
    <div class="b-field" data-field={path}>
      <span class="b-label" id={label}>
        {rule.label}
      </span>
      <div class="b-icon-grid" role="radiogroup" aria-labelledby={label} aria-describedby={fault?.id} aria-invalid={fault ? 'true' : undefined}>
        {ICON_NAMES.map((icon) => (
          <label key={icon} class="b-icon-option" title={icon}>
            <input type="radio" name={id} value={icon} checked={icon === value} onChange={() => onChoose(icon)} />
            <Icon name={icon} />
            <span>{icon}</span>
          </label>
        ))}
      </div>
      <FaultNote fault={fault} />
    </div>
  );
}
