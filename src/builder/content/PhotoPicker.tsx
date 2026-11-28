import type { ComponentChildren, TargetedEvent, TargetedPointerEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { PHOTO_MESSAGES, PhotoError, isSmallPhoto, preparePhoto } from '../photos/process';
import { addressOf, dropPhoto, keepPhoto, photo, roomFor } from '../photos/store';
import { content } from '../state';
import { FaultNote, faultProps, type PhotoPickerProps } from './FieldEditor';

/**
 * The photo picker of Task 3.5: one way to add the photo, named after the field ("Add a photo", "Add a logo"); the
 * photo as the browser kept it, which the visitor drags to choose what stays in frame, or moves with two sliders,
 * which is the way to do it without dragging (WCAG 2.5.7); its description, which the wording needs before the
 * design can go on; and a way to remove it. A file that cannot be a photo is refused with one of the plan's
 * messages. The work is done in the browser (`photos/process.ts`) and nothing is sent.
 */

interface Focus {
  x: number;
  y: number;
}

let made = 0;

/**
 * How much of a photo is out of the frame on each side, in pixels. The photo fills the frame (it is enlarged until
 * it covers it), so a photo of the frame's shape hides nothing.
 */
export function hiddenBy(size: { width: number; height: number }, box: { width: number; height: number }): { x: number; y: number } {
  const scale = Math.max(box.width / size.width, box.height / size.height);
  return { x: Math.max(size.width * scale - box.width, 0), y: Math.max(size.height * scale - box.height, 0) };
}

/**
 * The point that stays in frame after the photo was dragged by `by` pixels, where `hidden` is what `hiddenBy` says:
 * the photo follows the pointer, and the point stays within the photo's edges. Nothing hidden on a side: that
 * coordinate does not move.
 */
export function draggedFocus(from: Focus, by: { x: number; y: number }, hidden: { x: number; y: number }): Focus {
  const within = (value: number): number => Math.min(Math.max(Math.round(value), 0), 100);
  return {
    x: hidden.x > 0 ? within(from.x - (by.x / hidden.x) * 100) : from.x,
    y: hidden.y > 0 ? within(from.y - (by.y / hidden.y) * 100) : from.y,
  };
}

export default function PhotoPicker({ label, value, onChange, path, fault }: PhotoPickerProps) {
  const lower = label.toLowerCase();
  const [ids] = useState(() => `b-photo-${++made}`);
  const [message, setMessage] = useState<{ kind: 'error' | 'warning'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; focus: Focus } | null>(null);

  const size = value ? photo(value.photoId) : undefined;
  // A photo of this visit is read from the browser. One of a design opened from the server (Task 3.7) is read from there.
  const url = value ? addressOf(value.photoId) : undefined;
  const focus: Focus = value?.focus ?? { x: 50, y: 50 };

  const chosen = async (event: TargetedEvent<HTMLInputElement, Event>): Promise<void> => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared, so that choosing the same file again is a change.
    input.value = '';
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      if (!roomFor(content.value)) {
        setMessage({ kind: 'error', text: PHOTO_MESSAGES.tooMany });
        return;
      }
      const prepared = await preparePhoto(file);
      const before = value?.photoId;
      onChange({ photoId: keepPhoto(prepared), alt: '' });
      if (before) dropPhoto(before);
      if (isSmallPhoto(prepared)) setMessage({ kind: 'warning', text: PHOTO_MESSAGES.small });
    } catch (error) {
      if (!(error instanceof PhotoError)) throw error;
      setMessage({ kind: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = (): void => {
    if (value?.photoId) dropPhoto(value.photoId);
    setMessage(null);
    onChange(undefined);
  };

  const dragStart = (event: TargetedPointerEvent<HTMLDivElement>): void => {
    if (!size || !value) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is gone already: the drag ends with it, and nothing moves.
      return;
    }
    drag.current = { x: event.clientX, y: event.clientY, focus };
    setDragging(true);
  };
  const dragMove = (event: TargetedPointerEvent<HTMLDivElement>): void => {
    const from = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!from || !box || !size || !value) return;
    const next = draggedFocus(from.focus, { x: event.clientX - from.x, y: event.clientY - from.y }, hiddenBy(size, box));
    // Only a point that moved is written, so a photo with nothing hidden is left as it is.
    if (next.x !== focus.x || next.y !== focus.y) onChange({ ...value, focus: next });
  };
  const dragEnd = (): void => {
    drag.current = null;
    setDragging(false);
  };

  const position = (axis: 'x' | 'y', name: string): ComponentChildren => (
    <>
      <label for={`${ids}-${axis}`}>{name}</label>
      <input
        id={`${ids}-${axis}`}
        type="range"
        min="0"
        max="100"
        step="1"
        value={String(focus[axis])}
        aria-valuetext={`${focus[axis]}%`}
        onInput={(event) => {
          if (value) onChange({ ...value, focus: { ...focus, [axis]: Number(event.currentTarget.value) } });
        }}
      />
    </>
  );

  return (
    <div class="b-field b-photo" data-field={path}>
      <span class="b-label">{label}</span>
      {value && url ? (
        <>
          <div
            class={`b-photo-frame${dragging ? ' is-dragging' : ''}`}
            ref={frame}
            onPointerDown={dragStart}
            onPointerMove={dragMove}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
          >
            <img src={url} alt="" draggable={false} style={value.focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined} />
          </div>
          <div class="b-photo-position">
            {position('x', 'Horizontal position')}
            {position('y', 'Vertical position')}
          </div>
          <div class="ui-field">
            <label for={`${ids}-alt`}>{label} description</label>
            <input id={`${ids}-alt`} type="text" value={value.alt} required {...faultProps(fault, `${ids}-alt-note`)} onInput={(event) => onChange({ ...value, alt: event.currentTarget.value })} />
            <span class="b-field-note" id={`${ids}-alt-note`}>Says what the photo shows, for people who cannot see it. It is needed before you can go on.</span>
            <FaultNote fault={fault} />
          </div>
        </>
      ) : null}
      <div class="b-photo-tools">
        <label class="ui-btn ui-btn-secondary b-photo-add">
          {busy ? 'Adding your photo…' : `Add a ${lower}`}
          <input type="file" accept="image/*" class="b-photo-file" disabled={busy} {...faultProps(value ? undefined : fault, undefined)} onChange={chosen} />
        </label>
        {value ? (
          <button type="button" class="ui-btn ui-btn-ghost" onClick={remove}>
            Remove {lower}
          </button>
        ) : null}
      </div>
      {value ? null : <FaultNote fault={fault} />}
      {message ? <p class="b-message" role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p> : null}
    </div>
  );
}
