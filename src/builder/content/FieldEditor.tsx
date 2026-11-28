import { createContext, type ComponentType } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Button, PhotoRef, SiteContent } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { FieldRule } from '../../site/spec/schema';
import { ButtonEditor } from './ButtonEditor';
import { IconPicker } from './IconPicker';
import { PriceEditor } from './PriceEditor';

/** What every field of one form is given: how to write, the examples to know a line that still shows one, and the page. */
export interface FormScope {
  /** Writes one field: `path` as the form knows it, "items.0.question", from the root this form holds. */
  onPatch(path: string, value: unknown): void;
  /** The example wording at the root this form holds. */
  examples: unknown;
  design: Design;
  site: SiteContent;
  /** What tells the controls of this form from another's: "site", or a section's id. */
  key: string;
}

export const FormContext = createContext<FormScope | undefined>(undefined);

/** The value at a path, as the rules write one: "items.*.name" is read at "items.3.name". Nothing is there: `undefined`. */
export function readAt(root: unknown, path: string): unknown {
  let value = root;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/**
 * `root` with `path` set to `value`. Nothing of `root` is changed: every object and list on the way is a new one. A
 * value of `undefined` takes the key away, which is how an optional piece is left out.
 */
export function writeAt(root: unknown, path: string, value: unknown): unknown {
  const parts = path.split('.');
  const head = parts[0]!;
  const rest = parts.slice(1);
  if (Array.isArray(root)) {
    const copy = [...root];
    const at = Number(head);
    copy[at] = rest.length === 0 ? value : writeAt(copy[at], rest.join('.'), value);
    return copy;
  }
  const copy = { ...(root as Record<string, unknown> | null | undefined) };
  if (rest.length === 0) {
    if (value === undefined) delete copy[head];
    else copy[head] = value;
  } else {
    copy[head] = writeAt(copy[head], rest.join('.'), value);
  }
  return copy;
}

/** The id of a field's control, which its label points at: unique over the page, and the same each time. */
export const fieldId = (key: string, path: string): string => `f-${key}-${path.replaceAll('.', '-')}`;

/** What the photo picker of Task 3.5 (`PhotoPicker.tsx`, beside this file) takes. It is loaded only when it is there. */
export interface PhotoPickerProps {
  label: string;
  value: PhotoRef | undefined;
  onChange(photo: PhotoRef | undefined): void;
}

// The picker is Task 3.5's, which is built after this step: loaded only when the file is there, as the start page loads
// the starting designs of Task 2.3.
const pickers = import.meta.glob<{ default: ComponentType<PhotoPickerProps> }>('./PhotoPicker.tsx');

export interface FieldEditorProps {
  rule: FieldRule;
  /** Where the field is, as the form knows it: "items.0.question". */
  path: string;
  value: unknown;
}

/** What the three kinds of field say beside the control. A fact is never a value before the visitor types it. */
export const FACT_TAG = 'Your own answer';
export const EXAMPLE_TAG = 'Example. Edit it, or keep it and we will go over it with you.';

const TYPE_OF: Partial<Record<FieldRule['type'], string>> = { text: 'text', url: 'url', email: 'email' };

/**
 * One field, drawn from its rule. A fact starts empty, with its hint as the placeholder text and the tag "Your own
 * answer". A marketing line starts with the starter's example, with a tag that says so and a "Clear" action that takes
 * it away. Interface text starts with its default and has no tag. What a visitor types is a value, never markup.
 */
export function FieldEditor({ rule, path, value }: FieldEditorProps) {
  const scope = useContext(FormContext)!;
  const id = fieldId(scope.key, path);
  const example = readAt(scope.examples, path);
  const isExample = rule.kind === 'marketing' && value !== undefined && value !== '' && value === example;
  const note = `${id}-note`;

  /** A text as it was typed. One made empty is taken away, or left as an empty string where the rules need one. */
  const setText = (next: string): void => scope.onPatch(path, next === '' ? (rule.required ? '' : undefined) : next);

  const note_ = (
    <span class="b-field-note" id={note}>
      {rule.kind === 'fact' ? <span class="b-tag">{FACT_TAG}</span> : null}
      {isExample ? <span class="b-tag">{EXAMPLE_TAG}</span> : null}
      {rule.max !== undefined ? <span class="b-count">{String(value ?? '').length}/{rule.max}</span> : null}
    </span>
  );
  const text = (type: string, element: 'input' | 'textarea') => (
    <div class="b-field ui-field">
      <label for={id}>{rule.label}</label>
      {element === 'input' ? (
        <input id={id} type={type as 'text'} placeholder={rule.hint} maxlength={rule.max} value={String(value ?? '')} aria-describedby={note} onInput={(event) => setText(event.currentTarget.value)} />
      ) : (
        <textarea id={id} rows={4} placeholder={rule.hint} maxlength={rule.max} value={String(value ?? '')} aria-describedby={note} onInput={(event) => setText(event.currentTarget.value)} />
      )}
      {note_}
      {isExample ? (
        <button type="button" class="ui-btn ui-btn-ghost b-clear" aria-label={`Clear ${rule.label}`} onClick={() => scope.onPatch(path, rule.required ? '' : undefined)}>
          Clear
        </button>
      ) : null}
    </div>
  );

  switch (rule.type) {
    case 'long':
      return text('text', 'textarea');
    case 'text':
    case 'url':
    case 'email':
      return text(TYPE_OF[rule.type] ?? 'text', 'input');
    case 'boolean':
      return (
        // Not a `ui-field`: its rule for an input is for a field that is typed in, and would stretch a checkbox.
        <div class="b-field">
          <label for={id} class="b-check">
            <input id={id} type="checkbox" checked={value === true} onChange={(event) => scope.onPatch(path, event.currentTarget.checked)} />
            {rule.label}
          </label>
          {rule.kind === 'fact' || isExample ? note_ : null}
        </div>
      );
    case 'price':
      return <PriceEditor id={id} rule={rule} value={value} onPatch={(next) => scope.onPatch(path, next)} />;
    case 'button':
      return <ButtonEditor id={id} rule={rule} value={value as Button | undefined} design={scope.design} site={scope.site} onPatch={(next) => scope.onPatch(path, next)} />;
    case 'target':
      return <ButtonEditor id={id} rule={rule} value={value ? { label: '', target: String(value) } : undefined} design={scope.design} site={scope.site} targetOnly onPatch={(next) => scope.onPatch(path, (next as { target: string } | undefined)?.target)} />;
    case 'icon':
      return <IconPicker id={id} rule={rule} value={typeof value === 'string' ? value : undefined} onChoose={(icon) => scope.onPatch(path, icon)} />;
    case 'photo':
      return <PhotoField id={id} rule={rule} value={value as PhotoRef | undefined} onPatch={(next) => scope.onPatch(path, next)} />;
    default:
      return null;
  }
}

/** A photo: the picker of Task 3.5 when the library of the builder holds it, and a line that says so when it does not. */
function PhotoField({ id, rule, value, onPatch }: { id: string; rule: FieldRule; value: PhotoRef | undefined; onPatch(photo: PhotoRef | undefined): void }) {
  const [Picker, setPicker] = useState<ComponentType<PhotoPickerProps> | undefined>(undefined);
  useEffect(() => {
    const load = Object.values(pickers)[0];
    load?.().then((mod) => setPicker(() => mod.default), () => undefined);
  }, []);
  if (Picker) return <Picker label={rule.label} value={value} onChange={onPatch} />;
  return (
    <div class="b-field ui-field" id={id}>
      <p class="b-field-note">{rule.label}: photos cannot be added yet.</p>
    </div>
  );
}
