import { useEffect, useRef } from 'preact/hooks';

/** The question, which also names the dialog for a reader of the page. */
export const DELETE_QUESTION = 'Delete this design?';
export const KEEP_IT = 'Keep it';
export const DELETE = 'Delete';

/**
 * The question a page asks before it deletes a design (Task 4.13): a modal `<dialog>` of the page's own, never the
 * browser's `confirm()`. Nothing behind it can be reached while it is open, and it holds nothing at all until the page
 * asks. "Delete" in it is the second, named click after "Delete this design": a design is not deleted by accident.
 *
 * The dialog takes the focus when it opens, so the key or the click that opened it presses nothing, and a reader of the
 * page hears the question first. "Keep it" and Escape close it and give the focus back to what opened it, and both
 * delete nothing: the page sends the delete from `onConfirm` alone, and only the page names the design.
 */
export function DeleteDialog({ open, what, busy, notice, atEnd = false, onClose, onConfirm }: {
  /** Whether the page is asking. */
  open: boolean;
  /** One sentence, in the page's own words, on what will be gone. */
  what: string;
  /** Whether the server is being asked: then neither control can be pressed, and Escape does nothing. */
  busy: boolean;
  /** A sentence of the page's own for a way the server answered, shown in the dialog. */
  notice: string;
  /** Whether the two controls stand at the end of the line, as the panel's other question puts them. */
  atEnd?: boolean;
  /** The question was closed and nothing is deleted. */
  onClose(): void;
  /** "Delete" was pressed: the page sends the delete. */
  onConfirm(): void;
}) {
  const element = useRef<HTMLDialogElement>(null);
  /** What had the focus when the dialog opened. It is given back when the dialog is closed by hand. */
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = element.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.focus();
    } else if (!open && dialog.open) {
      // The page closed it itself, as it does once the design is gone: where the focus goes then is the page's to say.
      dialog.close();
    }
  }, [open]);

  // "Keep it" and Escape close the dialog here and now, so that the focus goes straight back to what opened it.
  const shut = (): void => {
    const dialog = element.current;
    if (dialog?.open) dialog.close();
    if (opener.current?.isConnected) opener.current.focus();
    onClose();
  };

  return (
    <>
      <style>{DIALOG_CSS}</style>
      <dialog
        ref={element}
        class="x-dialog"
        tabIndex={-1}
        aria-labelledby="x-delete-title"
        // Escape closes it as "Keep it" does. The default is stopped, so the page decides when the dialog goes.
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) shut();
        }}
      >
        {open ? (
          <>
            <h2 id="x-delete-title">{DELETE_QUESTION}</h2>
            <p>{what}</p>
            {notice ? (
              <p class="x-dialog-notice" role="alert">
                {notice}
              </p>
            ) : null}
            <div class={atEnd ? 'x-dialog-actions x-dialog-actions-end' : 'x-dialog-actions'}>
              <button type="button" class="ui-btn ui-btn-secondary" disabled={busy} onClick={shut}>
                {KEEP_IT}
              </button>
              <button type="button" class="ui-btn ui-btn-primary" disabled={busy} onClick={onConfirm}>
                {busy ? 'Deleting…' : DELETE}
              </button>
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}

/** The styles of the question. Tokens only, as the page's other dialog and the panel's are drawn; each control keeps 44px. */
const DIALOG_CSS = `
.x-dialog{width:min(30rem,calc(100vw - 2rem));max-height:calc(100vh - 2rem);overflow:auto;margin:auto;padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink);box-shadow:var(--shadow-md)}
.x-dialog::backdrop{background:var(--scrim)}
.x-dialog:focus{outline:none}
.x-dialog h2{margin:0 0 .5rem;font-family:var(--font-body);font-size:var(--text-lg);line-height:var(--leading-snug);overflow-wrap:anywhere}
.x-dialog p{margin:0;color:var(--body)}
.x-dialog-notice{margin-block-start:.6rem;padding:.7rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
.x-dialog-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-block-start:var(--space-gap)}
.x-dialog-actions-end{justify-content:flex-end}
.x-dialog-actions .ui-btn{min-height:var(--tap-min);min-width:var(--tap-min);border-radius:8px;font-family:var(--font-body);text-decoration:none;text-transform:none}
/* "Keep it" keeps an edge on every page: a theme may draw the secondary button with no border at all, and a control is visibly a control. */
.x-dialog-actions .ui-btn-secondary{border:var(--border-w) var(--border-style) var(--input-border);background:var(--surface)}
.x-dialog-actions .ui-btn-secondary:hover{background:var(--tint)}
`;
