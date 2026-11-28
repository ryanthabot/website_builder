import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError } from '../shared/api';

/** Said in the dialog when "Approve" is pressed without both boxes: a reader of the page hears it as an alert. */
export const NEED_BOTH = 'Tick both boxes before you approve: one for your details, one for the photos.';

/** What the dialog holds of the two boxes, and whether it has said that both are needed. */
export interface Confirmations {
  facts: boolean;
  photos: boolean;
  needBoth: boolean;
}

export type ConfirmationMove = 'facts' | 'photos' | 'approve' | 'reset';

/**
 * What the dialog holds after a move: a box is ticked or cleared, "Approve" is pressed, or the dialog opens again.
 * Nothing is ticked in advance, and a press without both boxes says so; once both are ticked, that is no longer said.
 */
export function nextConfirmations(now: Confirmations, move: ConfirmationMove): Confirmations {
  if (move === 'reset') return { facts: false, photos: false, needBoth: false };
  if (move === 'approve') return { ...now, needBoth: !(now.facts && now.photos) };
  const facts = move === 'facts' ? !now.facts : now.facts;
  const photos = move === 'photos' ? !now.photos : now.photos;
  return { facts, photos, needBoth: now.needBoth && !(facts && photos) };
}

/**
 * One sentence, which a client understands, for a way the server answered other than well (J.1, J.3). The code
 * decides the words: what a server wrote is never shown, and no token is in them.
 */
export function approveFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'We could not reach the server, so nothing was approved: check your connection and try again.';
  switch (error.code) {
    case 'not-current':
      return 'That version is no longer the current one, so it was not approved. Look at the version that is current now, and approve that one.';
    case 'not-confirmed':
      return 'Both boxes have to be ticked before a version can be approved.';
    case 'too-many':
      return 'We received too many requests from this address in a minute, so please wait a minute and try again.';
    case 'not-found':
      return 'This design is no longer on our server, so nothing was approved.';
    default:
      return 'We could not approve the design just now: please try again.';
  }
}

/**
 * The dialog of the approve step (Task 3.7): a modal `<dialog>`, so nothing behind it can be reached while it is
 * open. It takes the focus when it opens (the first box has it) and gives it back when it closes. "Approve" in it is
 * the second, named click after "I approve version N": the step cannot happen by accident. Nothing is ticked for the
 * client, and the page sends the approval only from here, after both boxes were ticked.
 *
 * The page owns the token of the private link and sends the approval (`onApprove`): this file never names the token.
 */
export function ApproveDialog({ open, version, busy, notice, onClose, onApprove }: {
  open: boolean;
  version: number;
  busy: boolean;
  /** A sentence of the page's own for a way the server answered, shown in the dialog. */
  notice: string;
  onClose(): void;
  onApprove(): void;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [boxes, setBoxes] = useState<Confirmations>({ facts: false, photos: false, needBoth: false });

  useEffect(() => {
    const dialog = element.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // Each time it opens, nothing is ticked and nothing is said.
      setBoxes(nextConfirmations(boxes, 'reset'));
      dialog.showModal();
      first.current?.focus();
    } else if (!open && dialog.open) {
      // A closed dialog gives the focus back to what had it before it opened.
      dialog.close();
    }
  }, [open]);

  const press = (): void => {
    if (busy) return;
    const next = nextConfirmations(boxes, 'approve');
    setBoxes(next);
    if (!next.needBoth) onApprove();
  };

  // "Cancel" and Escape close the dialog here and now, so that the page can give the focus straight back to the button.
  const shut = (): void => {
    element.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={element}
      class="r-dialog"
      aria-labelledby="r-approve-title"
      // Escape closes it as "Cancel" does. The default is stopped, so the page decides when the dialog goes.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) shut();
      }}
    >
      <h2 id="r-approve-title">Approve version {version}</h2>
      <p>Look through the website once more. Approving says that what is on it is right, and that we may build the site from it.</p>
      {boxes.needBoth ? (
        <p class="r-notice" role="alert">{NEED_BOTH}</p>
      ) : null}
      {notice ? (
        <p class="r-notice" role="alert">{notice}</p>
      ) : null}
      <label class="r-check">
        <input ref={first} type="checkbox" checked={boxes.facts} onChange={() => setBoxes(nextConfirmations(boxes, 'facts'))} />
        <span>The prices, hours and details are correct.</span>
      </label>
      <label class="r-check">
        <input type="checkbox" checked={boxes.photos} onChange={() => setBoxes(nextConfirmations(boxes, 'photos'))} />
        <span>I may use these photos.</span>
      </label>
      <div class="r-dialog-actions">
        <button type="button" class="ui-btn ui-btn-primary" disabled={busy} onClick={press}>{busy ? 'Approving…' : 'Approve'}</button>
        <button type="button" class="ui-btn ui-btn-secondary" disabled={busy} onClick={shut}>Cancel</button>
      </div>
    </dialog>
  );
}
