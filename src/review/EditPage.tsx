import { useState } from 'preact/hooks';
import { saveDesign, uploadPhoto } from '../shared/api';
import { THUMB_SIDE, targetSize } from '../builder/photos/process';
import { photo, photosIn } from '../builder/photos/store';
import { ContentStep } from '../builder/pages/ContentStep';
import { DesignStep } from '../builder/pages/DesignStep';
import { refusalOf, sentenceFor } from '../builder/pages/SendStep';
import { StepShell } from '../builder/pages/StepShell';
import { content, design, examples, refuse, saveFault, selectedSectionId, step } from '../builder/state';

/**
 * "Change the design" on the review page (Task 3.7): the builder's own two steps, the design and the wording, on the
 * version that is current. Saving there is one `PUT /api/designs/:token` (J.1), which makes the next version of a sent
 * design, by the client, and changes version 1 in place on a draft. The step after the wording offers that save and
 * no send: the design was sent already. A save the server refused is shown as the builder shows it (Task 3.6): each
 * error and issue at its own control, everything typed kept, and nothing sent again by itself.
 *
 * The page owns the token of the private link and gives it to the plan's client: this file writes it nowhere else,
 * and no local draft is kept on the review page.
 */

/** What becomes of "Save as a new version". */
export type SaveOutcome = { ok: true; version: number } | { ok: false; refused: true } | { ok: false; sentence: string };

/** The photos of this visit the server was already given, by id, so that each is sent once. It holds no token. */
const given = new Set<string>();

/** Puts the version that is current into the builder's steps, as the builder would hold it. The token is not put into the builder's state. */
export function startEditing(state: { current: { design: typeof design.value; content: typeof content.value } }): void {
  design.value = structuredClone(state.current.design);
  content.value = structuredClone(state.current.content);
  // The examples a saved design started from are not on the server's answer, so no line is marked as one here.
  examples.value = undefined;
  selectedSectionId.value = undefined;
  saveFault.value = undefined;
  step.value = 'design';
}

/**
 * Saves the design and the wording as they are now, as a new version. Each photo the browser holds and the wording
 * uses goes first, under the same private link: a save refused after them leaves no version naming a photo the
 * server does not have.
 */
export async function saveVersion(token: string): Promise<SaveOutcome> {
  try {
    for (const { photoId } of photosIn(content.value)) {
      const kept = photo(photoId);
      if (!kept || given.has(photoId)) continue;
      await uploadPhoto(token, photoId, 'master', kept.blob, kept.width, kept.height);
      const thumb = targetSize(kept.width, kept.height, THUMB_SIDE);
      await uploadPhoto(token, photoId, 'thumb', kept.thumb, thumb.width, thumb.height);
      given.add(photoId);
    }
    const answer = await saveDesign(token, { design: design.value, content: content.value });
    return { ok: true, version: answer.version };
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) {
      refuse(refusal);
      return { ok: false, refused: true };
    }
    return { ok: false, sentence: sentenceFor(error, 'save') };
  }
}

const EDIT_CSS = `
.r-editing{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem var(--space-gap);margin:0 0 var(--space-gap);padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink)}
.r-save{display:grid;gap:var(--space-gap);max-width:36rem;justify-items:start}
.r-save p{margin:0}
`;

export function EditPage({ token, current, draft, onDone }: {
  token: string;
  /** The version that is current on the server. */
  current: number;
  /** Whether the design is a draft, which a save changes in place. */
  draft: boolean;
  /** The visitor saved, or goes back to the review without saving. */
  onDone(how: 'saved' | 'back'): void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const next = draft ? current : current + 1;

  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const outcome = await saveVersion(token);
      if (outcome.ok) onDone('saved');
      else if ('sentence' in outcome) setNotice(outcome.sentence);
    } finally {
      setBusy(false);
    }
  };

  const at = step.value;
  return (
    <>
      <style>{EDIT_CSS}</style>
      <p class="r-editing" role="status">
        <span>You are changing version {current}. {draft ? `Saving keeps it as version ${next}.` : `Saving makes version ${next}.`}</span>
        <button type="button" class="ui-btn ui-btn-ghost" onClick={() => onDone('back')}>Back to the review</button>
      </p>
      {notice ? (
        <p class="r-notice" role="alert">{notice}</p>
      ) : null}
      {at === 'design' ? (
        <StepShell title="Design"><DesignStep /></StepShell>
      ) : at === 'wording' ? (
        <StepShell title="Your wording"><ContentStep /></StepShell>
      ) : (
        <StepShell title="Save your changes">
          <div class="r-save">
            <p>Your changes are not saved yet. Save them, and the new version is shown on the review page.</p>
            <button type="button" class="ui-btn ui-btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save as a new version'}</button>
            <nav class="b-step-nav" aria-label="Steps">
              <button type="button" class="ui-btn ui-btn-secondary" onClick={() => (step.value = 'wording')}>Back to the wording</button>
            </nav>
          </div>
        </StepShell>
      )}
    </>
  );
}
