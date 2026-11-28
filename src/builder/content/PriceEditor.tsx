import type { Price } from '../../site/spec/content';
import type { FieldRule } from '../../site/spec/schema';
import { FaultNote, faultProps, type FieldFault } from './FieldEditor';

const CHOICES: [Price['kind'], string][] = [['fixed', 'A price'], ['range', 'A range'], ['from', 'From'], ['quote', 'Priced on request']];

/** The price a choice starts from: what was typed is kept where the choice can use it. */
export function priceOf(kind: Price['kind'], price: Price | undefined): Price {
  const amount = price && 'amount' in price ? price.amount : price && 'low' in price ? price.low : '';
  switch (kind) {
    case 'fixed':
    case 'from':
      return { kind, amount };
    case 'range':
      return { kind, low: amount, high: price && 'high' in price ? price.high : '' };
    default:
      return { kind: 'quote' };
  }
}

const MONEY = { type: 'text', inputmode: 'decimal', maxLength: 9 } as const;

/**
 * A price, as four choices: a price, a range, "from", and "priced on request", each with the inputs it needs. A price
 * that is not a number is said by `validateContent`, and stops the design from being sent.
 */
export function PriceEditor({ id, rule, value, path, fault, onPatch }: {
  id: string;
  rule: FieldRule;
  value: unknown;
  /** Where the field is, as the form knows it (Task 3.6). */
  path?: string;
  /** The message at this field, from a save or a send the server refused (Task 3.6). */
  fault?: FieldFault;
  onPatch(price: Price | undefined): void;
}) {
  const price = typeof value === 'object' && value !== null ? (value as Price) : undefined;
  const set = (next: Record<string, string>): void => onPatch({ ...(price ?? { kind: 'fixed', amount: '' }), ...next } as Price);
  // What was typed, wherever it was typed.
  const amount = price && 'amount' in price ? price.amount : price && 'low' in price ? price.low : '';
  const high = price && 'high' in price ? price.high : '';
  return (
    <fieldset class="b-price" id={id} data-field={path}>
      <legend>{rule.label}</legend>
      {CHOICES.map(([kind, label]) => (
        <div key={kind} class="b-price-choice">
          <label class="b-check">
            <input type="radio" name={id} checked={price?.kind === kind} onChange={() => onPatch(priceOf(kind, price))} />
            {label}
          </label>
          {price?.kind !== kind ? null : kind === 'fixed' || kind === 'from' ? (
            <span class="ui-field">
              <input {...MONEY} placeholder="0.00" aria-label={`${rule.label}: amount`} value={amount} {...faultProps(fault, undefined)} onInput={(event) => set({ amount: event.currentTarget.value })} />
            </span>
          ) : kind === 'range' ? (
            <>
              <span class="ui-field">
                <input {...MONEY} placeholder="From" aria-label={`${rule.label}: from`} value={amount} {...faultProps(fault, undefined)} onInput={(event) => set({ low: event.currentTarget.value })} />
              </span>
              <span class="ui-field">
                <input {...MONEY} placeholder="To" aria-label={`${rule.label}: to`} value={high} {...faultProps(fault, undefined)} onInput={(event) => set({ high: event.currentTarget.value })} />
              </span>
            </>
          ) : null}
        </div>
      ))}
      <FaultNote fault={fault} />
      {price && !rule.required ? (
        <button type="button" class="ui-btn ui-btn-ghost b-clear" aria-label={`Remove the ${rule.label.toLowerCase()}`} onClick={() => onPatch(undefined)}>
          Remove
        </button>
      ) : null}
    </fieldset>
  );
}
