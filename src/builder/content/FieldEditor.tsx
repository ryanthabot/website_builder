import { createContext, type ComponentType } from 'preact';
import type { VNode } from 'preact';
import { signal } from '@preact/signals';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Button, PhotoRef, SiteContent } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { FieldRule } from '../../site/spec/schema';
import { ButtonEditor } from './ButtonEditor';
import { IconPicker } from './IconPicker';
import { PriceEditor } from './PriceEditor';

/** A message at a field, from a save or a send the server refused (Task 3.6): its words, and the id of the element that holds them. */
export interface FieldFault {
  id: string;
  text: string;
}

/** What a control of a field with a message carries: it is marked as not valid, and described by what it was described by and by the message. */
export const faultProps = (fault: FieldFault | undefined, describedBy: string | undefined): Record<string, string | undefined> => ({
  'aria-describedby': [describedBy, fault?.id].filter(Boolean).join(' ') || undefined,
  'aria-invalid': fault ? 'true' : undefined,
});

/** The message itself, once for its field, which each of its controls points at. */
export const FaultNote = ({ fault }: { fault: FieldFault | undefined }): VNode | null => (fault ? <span class="b-fault" id={fault.id}>{fault.text}</span> : null);

/** What every field of one form is given: how to write, the examples to know a line that still shows one, the page, and a message at a field. */
export interface FormScope {
  /** Writes one field: `path` as the form knows it, "items.0.question", from the root this form holds. */
  onPatch(path: string, value: unknown): void;
  /** The example wording at the root this form holds. */
  examples: unknown;
  design: Design;
  site: SiteContent;
  /** What tells the controls of this form from another's: "site", or a section's id. */
  key: string;
  /** The message at each field of this form, by path as the form knows it, from a save the server refused. */
  faults: Record<string, FieldFault>;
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

/** What the photo picker of Task 3.5 (`PhotoPicker.tsx`, beside this file) takes. */
export interface PhotoPickerProps {
  label: string;
  value: PhotoRef | undefined;
  onChange(photo: PhotoRef | undefined): void;
  /** Where the field is, as the form knows it (Task 3.6): the message of a refused save is found by it. */
  path?: string;
  /** The message at this field, from a save or a send the server refused (Task 3.6). */
  fault?: FieldFault;
}

// The picker is Task 3.5's, which is built after this step: loaded only when the file is there, as the start page loads
// the starting designs of Task 2.3.
const pickers = import.meta.glob<{ default: ComponentType<PhotoPickerProps> }>('./PhotoPicker.tsx');

/** The picker, once it has been loaded in this page: a photo field drawn again starts with it, and not with the stand-in. */
let loadedPicker: ComponentType<PhotoPickerProps> | undefined;

/**
 * Whether the photo picker is loaded. It changes once, when the first photo field has loaded the picker. Until then a
 * photo field is a stand-in without a control, so a refusal that lands on a step before that finds nothing to give the
 * focus to: its landing is made again when this changes (FormsStep.tsx; issue #315).
 */
export const pickerLoaded = signal(false);

export interface FieldEditorProps {
  rule: FieldRule;
  /** Where the field is, as the form knows it: "items.0.question". */
  path: string;
  value: unknown;
}

/** What a line that still shows its example says: the word on its tag, and the sentence a reader of the page is given for it. A fact says nothing: its hint sits in the field while it is empty, and it is never a value before the visitor types it (issue #234). */
export const EXAMPLE_WORD = 'Example';
export const EXAMPLE_TAG = 'Example. Edit it, or keep it and we will go over it with you.';

/** Whether a value has reached the most characters its rule allows: only then is its counter drawn. */
export function isAtLimit(rule: Pick<FieldRule, 'max'>, value: unknown): boolean {
  return rule.max !== undefined && String(value ?? '').length >= rule.max;
}

const TYPE_OF: Partial<Record<FieldRule['type'], string>> = { text: 'text', url: 'url', email: 'email', date: 'text' };

/**
 * One field, drawn from its rule. A fact starts empty, with its hint as the placeholder text. A marketing line starts
 * with the starter's example, with one quiet line under the field: the tag "Example" and a "Clear" action that takes
 * the example away, in the same line. Interface text starts with its default and has no tag. A counter is drawn only
 * once a value is at its limit. What a visitor types is a value, never markup.
 */
export function FieldEditor({ rule, path, value }: FieldEditorProps) {
  const scope = useContext(FormContext)!;
  const id = fieldId(scope.key, path);
  const example = readAt(scope.examples, path);
  const isExample = rule.kind === 'marketing' && value !== undefined && value !== '' && value === example;
  const note = `${id}-note`;
  const exampleId = `${id}-example`;
  const atLimit = isAtLimit(rule, value);
  const fault = scope.faults[path];

  /** A text as it was typed. One made empty is taken away, or left as an empty string where the rules need one. */
  const setText = (next: string): void => scope.onPatch(path, next === '' ? (rule.required ? '' : undefined) : next);

  const note_ = (
    <span class="b-field-note" id={isExample || atLimit ? note : undefined}>
      {atLimit ? <span class="b-count">{String(value ?? '').length}/{rule.max}</span> : null}
      {isExample ? <span class="b-tag" title={EXAMPLE_TAG}>{EXAMPLE_WORD}</span> : null}
      {isExample ? (
        <button type="button" class="b-btn b-btn-quiet b-clear" aria-label={`Clear ${rule.label}`} onClick={() => scope.onPatch(path, rule.required ? '' : undefined)}>
          Clear
        </button>
      ) : null}
    </span>
  );
  const text = (type: string, element: 'input' | 'textarea') => (
    <div class="b-field" data-field={path}>
      <label for={id}>{rule.label}</label>
      {element === 'input' ? (
        <input id={id} type={type as 'text'} placeholder={rule.hint} maxlength={rule.max} value={String(value ?? '')} {...faultProps(fault, isExample ? exampleId : undefined)} onInput={(event) => setText(event.currentTarget.value)} />
      ) : (
        <textarea id={id} rows={4} placeholder={rule.hint} maxlength={rule.max} value={String(value ?? '')} {...faultProps(fault, isExample ? exampleId : undefined)} onInput={(event) => setText(event.currentTarget.value)} />
      )}
      {/* One quiet line under the field, only when there is something to say in it. */}
      {isExample || atLimit ? note_ : null}
      {/* The sentence a reader of the page is given for a line that still shows its example: the field's description. */}
      {isExample ? (
        <span class="b-vh" id={exampleId}>
          {EXAMPLE_TAG}
        </span>
      ) : null}
      <FaultNote fault={fault} />
    </div>
  );

  switch (rule.type) {
    case 'long':
      return text('text', 'textarea');
    // A date is typed as text and shown as it was typed, until it is one: the wording's own check then says so
    // (`validateContent`, B.3), as it does for a wrong address. It is never corrected or re-formatted in the field.
    case 'date':
    case 'text':
    case 'url':
    case 'email':
      return text(TYPE_OF[rule.type] ?? 'text', 'input');
    case 'boolean':
      return (
        // Not a `b-field`: its rule for an input is for a field that is typed in, and would stretch a checkbox.
        <div class="b-field" data-field={path}>
          <label for={id} class="b-check">
            <input id={id} type="checkbox" checked={value === true} {...faultProps(fault, undefined)} onChange={(event) => scope.onPatch(path, event.currentTarget.checked)} />
            {rule.label}
          </label>
          <FaultNote fault={fault} />
        </div>
      );
    case 'price':
      return <PriceEditor id={id} rule={rule} value={value} path={path} fault={fault} onPatch={(next) => scope.onPatch(path, next)} />;
    case 'button':
      return <ButtonEditor id={id} rule={rule} value={value as Button | undefined} design={scope.design} site={scope.site} path={path} fault={fault} onPatch={(next) => scope.onPatch(path, next)} />;
    case 'target':
      return <ButtonEditor id={id} rule={rule} value={value ? { label: '', target: String(value) } : undefined} design={scope.design} site={scope.site} targetOnly path={path} fault={fault} onPatch={(next) => scope.onPatch(path, (next as { target: string } | undefined)?.target)} />;
    case 'icon':
      return <IconPicker id={id} rule={rule} value={typeof value === 'string' ? value : undefined} path={path} fault={fault} onChoose={(icon) => scope.onPatch(path, icon)} />;
    case 'photo':
      return <PhotoField id={id} rule={rule} value={value as PhotoRef | undefined} path={path} fault={fault} onPatch={(next) => scope.onPatch(path, next)} />;
    default:
      return null;
  }
}

/** A photo: the picker of Task 3.5 when the library of the builder holds it, and a line that says so when it does not. */
function PhotoField({ id, rule, value, path, fault, onPatch }: { id: string; rule: FieldRule; value: PhotoRef | undefined; path: string; fault: FieldFault | undefined; onPatch(photo: PhotoRef | undefined): void }) {
  // The picker of this page, once it has been loaded: the state starts with it, and not with the stand-in.
  const [Picker, setPicker] = useState<ComponentType<PhotoPickerProps> | undefined>(() => loadedPicker);
  useEffect(() => {
    if (Picker) return;
    Object.values(pickers)[0]?.().then(
      (mod) => {
        loadedPicker = mod.default;
        setPicker(() => mod.default);
        pickerLoaded.value = true;
      },
      () => undefined,
    );
  }, []);
  if (Picker) return <Picker label={rule.label} value={value} onChange={onPatch} path={path} fault={fault} />;
  return (
    <div class="b-field" id={id} data-field={path}>
      <p class="b-field-note">{rule.label}: photos cannot be added yet.</p>
      <FaultNote fault={fault} />
    </div>
  );
}
