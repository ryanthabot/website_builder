import { ICON_NAMES } from '../../site/icons';
import { Icon } from '../../site/parts';
import type { FieldRule } from '../../site/spec/schema';

/**
 * One of the library's icons: a grid of them, each with its name, and the chosen one marked. The drawings are held
 * once by the page (ContentStep), as symbols, and each icon here points at its own.
 */
export function IconPicker({ id, rule, value, onChoose }: {
  /** The id of the field, which gives the radios their name. */
  id: string;
  rule: FieldRule;
  value: string | undefined;
  onChoose(icon: string): void;
}) {
  const label = `${id}-label`;
  return (
    <div class="b-field">
      <span class="b-label" id={label}>
        {rule.label}
      </span>
      <div class="b-icon-grid" role="radiogroup" aria-labelledby={label}>
        {ICON_NAMES.map((icon) => (
          <label key={icon} class="b-icon-option" title={icon}>
            <input type="radio" name={id} value={icon} checked={icon === value} onChange={() => onChoose(icon)} />
            <Icon name={icon} />
            <span>{icon}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
