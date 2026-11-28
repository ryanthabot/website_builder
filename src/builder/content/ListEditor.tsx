import { useContext } from 'preact/hooks';
import type { Design } from '../../site/spec/design';
import type { FieldRule, ListRule } from '../../site/spec/schema';
import { exampleValue } from '../blank';
import { FieldEditor, FormContext, readAt } from './FieldEditor';
/** The fields that are the items of a list written as one value: `areas.*` is one rule. */
const itemRuleOf = (fields: FieldRule[], rulePath: string): FieldRule | undefined => fields.find((rule) => rule.path === `${rulePath}.*`);

/** The fields of one item of a list that holds objects: for "items", the rules "items.*.name" and the like, lists inside left out. */
export const itemFieldsOf = (fields: FieldRule[], rulePath: string): FieldRule[] =>
  fields.filter((rule) => rule.path.startsWith(`${rulePath}.*.`) && !rule.path.slice(rulePath.length + 3).includes('.'));

/** The lists inside the items of a list: for "items", "items.*.tags". */
export const innerListsOf = (lists: Record<string, ListRule>, rulePath: string): [string, ListRule][] =>
  Object.entries(lists).filter(([key]) => key.startsWith(`${rulePath}.*.`));

/** The part of a rule's path that is inside one item: "name" for "items.*.name". */
const inside = (rulePath: string, path: string): string => path.slice(rulePath.length + 3);

/**
 * A new item of a list, from the rules: a fact starts empty, and a marketing line or interface text starts with its
 * example. A button or a target starts with its default, the example's words and the first section inside the page
 * (`exampleValue`, as a blank design starts): an item added with a target missing is one the page's own check refuses,
 * and what was typed around it is at risk on a refusal (Task 3.6). A list that holds one value starts that value
 * empty, unless it is a line with an example.
 */
export function newItem(fields: FieldRule[], rulePath: string, design: Design): Record<string, unknown> | string {
  const itemRule = itemRuleOf(fields, rulePath);
  if (itemRule) return itemRule.kind !== 'fact' && itemRule.example !== undefined ? itemRule.example : '';
  const item: Record<string, unknown> = {};
  for (const rule of itemFieldsOf(fields, rulePath)) {
    if (rule.kind === 'fact' || rule.example === undefined) continue;
    if (rule.type === 'text' || rule.type === 'long' || rule.type === 'icon' || rule.type === 'button' || rule.type === 'target') {
      item[inside(rulePath, rule.path)] = exampleValue(rule, design);
    }
  }
  return item;
}

export interface ListEditorProps {
  /** The list, as the rules name it: "items", or "items.*.tags". */
  rulePath: string;
  rule: ListRule;
  /** Every field of the form, to find the ones of an item. */
  fields: FieldRule[];
  /** Every list of the form, to find the ones inside an item. */
  lists: Record<string, ListRule>;
  /** Where the list is, as the form knows it: "items", or "items.0.tags". */
  path: string;
  value: unknown;
}

/** The list with the item at `at` swapped with the one `step` places away (-1 up, 1 down), as the page moves one place at a time. The list itself when either place is not one. The list given is never changed. */
export function moveItem(items: unknown[], at: number, step: number): unknown[] {
  const to = at + step;
  if (!Number.isInteger(at) || at < 0 || at >= items.length || to < 0 || to >= items.length) return items;
  const copy = [...items];
  [copy[at], copy[to]] = [copy[to]!, copy[at]!];
  return copy;
}

/** The list without the item at `at`. The list itself when `at` is not a place in it. */
export function removeItem(items: unknown[], at: number): unknown[] {
  if (!Number.isInteger(at) || at < 0 || at >= items.length) return items;
  return items.filter((_, other) => other !== at);
}

/**
 * Whether an item may be removed from a list of `count` items whose least is `least`: above the least, yes. At the
 * least, no: a list that is at its least keeps what it has. Below it, yes again: a list that starts under its least,
 * as one of facts does, may lose what was added, since what is still needed is said by the progress of the step.
 */
export const removeAllowed = (count: number, least: number): boolean => count > least || count < least;

/**
 * A list: add, remove and move items, and never more than `max`. Never fewer than `min`, either: a list that is at its
 * least keeps what it has. A list that starts under its least, as one of facts does, may lose what was added, since
 * what is still needed is said by the progress of the step.
 */
export function ListEditor({ rulePath, rule, fields, lists, path, value }: ListEditorProps) {
  const scope = useContext(FormContext)!;
  const items: unknown[] = Array.isArray(value) ? value : [];
  const itemRule = itemRuleOf(fields, rulePath);
  const name = rule.itemLabel ?? 'Item';
  const lower = name.toLowerCase();
  const set = (next: unknown[]): void => scope.onPatch(path, next);
  const mayRemove = (): boolean => removeAllowed(items.length, rule.min);
  const move = (at: number, step: number): void => set(moveItem(items, at, step));
  const item = (one: unknown, at: number) => (
    <li key={at} class="b-item">
      {itemRule ? <FieldEditor rule={itemRule} path={`${path}.${at}`} value={one} /> : null}
      {itemFieldsOf(fields, rulePath).map((rule_) => (
        <FieldEditor key={rule_.path} rule={rule_} path={`${path}.${at}.${inside(rulePath, rule_.path)}`} value={readAt(one, inside(rulePath, rule_.path))} />
      ))}
      {innerListsOf(lists, rulePath).map(([key, inner]) => (
        <ListEditor
          key={key}
          rulePath={key}
          rule={inner}
          fields={fields}
          lists={lists}
          path={`${path}.${at}.${inside(rulePath, key)}`}
          value={readAt(one, inside(rulePath, key))}
        />
      ))}
      {/* Not named after the item: a name with "question" in it is found by `getByLabel('Question')`, which looks at a label of any element. */}
      <div class="b-item-tools">
        <button type="button" class="ui-btn ui-btn-ghost" aria-label="Move this one up" disabled={at === 0} onClick={() => move(at, -1)}>
          Up
        </button>
        <button type="button" class="ui-btn ui-btn-ghost" aria-label="Move this one down" disabled={at === items.length - 1} onClick={() => move(at, 1)}>
          Down
        </button>
        <button
          type="button"
          class="ui-btn ui-btn-ghost"
          aria-label="Remove this one"
          disabled={!mayRemove()}
          onClick={() => set(removeItem(items, at))}
        >
          Remove
        </button>
      </div>
    </li>
  );

  // No role and no name of its own: a name would be read by `getByLabel` for the item's fields, as "Questions" is for
  // "Question". The section's form is the group, and its legend says which.
  return (
    <div class="b-list">
      {items.length > 0 ? <ul class="b-list-items">{items.map(item)}</ul> : null}
      <button type="button" class="ui-btn ui-btn-secondary b-add" disabled={items.length >= rule.max} onClick={() => set([...items, newItem(fields, rulePath, scope.design)])}>
        Add a {lower}
      </button>
    </div>
  );
}
