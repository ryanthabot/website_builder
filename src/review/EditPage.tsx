import { useState } from 'preact/hooks';
import { saveDesign, uploadPhoto } from '../shared/api';
import { THUMB_SIDE, targetSize } from '../builder/photos/process';
import { photo, photosIn } from '../builder/photos/store';
import { ContentStep } from '../builder/pages/ContentStep';
import { DesignStep } from '../builder/pages/DesignStep';
import { PhotosStep } from '../builder/pages/PhotosStep';
import { refusalOf, sentenceFor } from '../builder/pages/SendStep';
import { Main, StepView } from '../builder/shell/StepView';
import { ToolBar, useLayoutEffectBar, type StepAction } from '../builder/shell/ToolBar';
import { STEPS, type StepDef } from '../builder/shell/steps';
import { content, design, examples, refuse, saveFault, selectedSectionId, step, type Step } from '../builder/state';

/**
 * "Change the design" on the review page (Task 3.7): the builder's own steps, the design, the wording and the photos
 * (issue #234), on the version that is current, with the tool's bar over them. The step after the photos offers the
 * save and no send, since the design was sent already. Saving there is one `PUT /api/designs/:token` (J.1), which makes
 * the next version of a sent design, by the client, and changes version 1 in place on a draft. A save the server refused
 * is shown as the builder shows it (Task 3.6): each error and issue at its own control, everything typed kept, and
 * nothing sent again by itself.
 *
 * The page owns the token of the private link and gives it to the plan's client: this file writes it nowhere else,
 * and no local draft is kept on the review page.
 */

/** What becomes of "Save as a new version". */
export type SaveOutcome = { ok: true; version: number } | { ok: false; refused: true } | { ok: false; sentence: string };

/** The photos of this visit the server was already given, by id, so that each is sent once. It holds no token. */
const given = new Set<string>();

/** The last step here is the save, not the send: its name and its line of help. */
const SAVE: StepDef = { id: 'review', name: 'Save your changes', help: 'Save your changes as a new version. The review page then shows that version.' };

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
  // The page draws the bar of the steps itself: the shell around it draws none, and leaves it the whole width.
  useLayoutEffectBar();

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
  const go = (to: Step): void => void (step.value = to);
  // What the bar's action does on each step: the way to the next one, and on the last the save itself.
  const action: StepAction =
    at === 'design'
      ? { label: 'Next: your wording', run: () => go('wording') }
      : at === 'wording'
        ? { label: 'Next: your photos', run: () => go('photos') }
        : at === 'photos'
          ? { label: 'Next: save your changes', run: () => go('review') }
          : { label: busy ? 'Saving…' : 'Save as a new version', disabled: busy, run: () => void save() };

  return (
    <div class="b-tool b-tool-embed">
      <style>{EDIT_CSS}</style>
      <ToolBar steps={[...STEPS.slice(0, 3), SAVE]} current={at} onGo={(id) => go(id as Step)} action={action} />
      <Main landmark={false}>
        <p class="r-editing" role="status">
          <span>You are changing version {current}. {draft ? `Saving keeps it as version ${next}.` : `Saving makes version ${next}.`}</span>
          <button type="button" class="ui-btn ui-btn-ghost" onClick={() => onDone('back')}>Back to the review</button>
        </p>
        {notice ? (
          <p class="r-notice" role="alert">{notice}</p>
        ) : null}
        {at === 'design' ? (
          <DesignStep landmark={false} />
        ) : at === 'wording' ? (
          <ContentStep landmark={false} />
        ) : at === 'photos' ? (
          <PhotosStep landmark={false} />
        ) : (
          <>
            <StepView help={SAVE.help} />
            <div class="r-save">
              <p>Your changes are not saved yet. Save them, and the new version is shown on the review page.</p>
            </div>
          </>
        )}
      </Main>
    </div>
  );
}
