// The edit page (Task 4.10): `/admin/designs/:id/edit`, the builder's design step (Task 3.3) working on this design
// for an administrator. The step is the builder's own component, mounted on the version that is current as the
// review page mounts it (Task 3.7, `startEditing`): its arrows, its theme menu, its colours, its sizes and its way to
// add, move and remove a section are the builder's, not a copy of them. Its way to the wording step is hidden: the
// client's wording is the client's.
//
// "Save as a new version" is one `PUT /api/admin/designs/:id/content` (J.2), with the note as text, and it returns to
// the page of the design. A refusal is one sentence of the page's own: what a server wrote is never shown.
import { useEffect, useState } from 'preact/hooks';
import { ApiError } from '../../shared/api';
import { DesignStep } from '../../builder/pages/DesignStep';
import { content, design, selectedSectionId } from '../../builder/state';
import { startEditing } from '../../review/EditPage';
import { getAdminDesign, saveAdminContent, type AdminDesign } from '../api';
import { designPage } from '../InboxTable';
import { nameOf } from '../SummaryPanel';
import { signInAgain, TOOL_CSS } from './DashboardPage';
import { panelFailure } from './DesignPage';

/** The most characters a note has (J.2: 1 to 500). */
export const NOTE_MAX = 500;

/** Sends the design as it is on the page, and its note, to be stored as a new version by the administrator. */
export const saveChange = (id: string, note: string): Promise<{ ok: true; version: number }> => saveAdminContent(id, { design: design.value, content: content.value, note });

/** One sentence, which a person understands, for a way the server refused a change other than well (J.3). The code decides the words. */
export function saveFailure(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return 'This design is no longer here, so nothing was saved.';
  if (error instanceof ApiError && error.code === 'too-many') return 'This design holds as many versions as it can, so this change could not be saved.';
  return 'We could not save this change, and nothing is lost: your choices are still on this page. Check the design and try again.';
}

type Status = 'loading' | 'ready' | 'missing' | 'failed';

export function EditDesignPage({ id, section }: { id: string; section?: string }) {
  const [state, setState] = useState<AdminDesign | undefined>(undefined);
  const [status, setStatus] = useState<Status>('loading');
  const [notice, setNotice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const open = async (): Promise<void> => {
    setStatus('loading');
    try {
      const answer = await getAdminDesign(id);
      // The version that is current goes into the builder's own state BEFORE the step is drawn: the step reads the
      // design and the wording from there, and a step drawn on the builder's blank state has no wording to show.
      // A section named in the address is brought to the top, as the "Change" of that section asks.
      startEditing(answer);
      if (section) selectedSectionId.value = section;
      setState(answer);
      setStatus('ready');
    } catch (error) {
      if (signInAgain(error)) return;
      setNotice(panelFailure(error, 'this design'));
      setStatus(error instanceof ApiError && error.status === 404 ? 'missing' : 'failed');
    }
  };
  useEffect(() => {
    void open();
  }, [id]);

  const save = async (): Promise<void> => {
    if (busy || !state) return;
    const text = note.trim();
    if (!text) {
      setNotice('Write a note for the client first: it says what you changed.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await saveChange(id, text);
      location.assign(designPage(id));
    } catch (error) {
      setBusy(false);
      if (!signInAgain(error)) setNotice(saveFailure(error));
    }
  };

  const waiting = status === 'loading' ? 'We are opening this design…' : status === 'missing' ? 'This design is not here. It may have been deleted.' : notice;
  return (
    <div class="a-page a-edit">
      <style>{`${TOOL_CSS}${EDIT_CSS}`}</style>
      <header class="a-edit-bar">
        <a class="a-back" href={designPage(id)}>
          Back to the design
        </a>
        <h1 class="a-title">{state ? `Change the design for ${nameOf(state)}` : 'Change the design'}</h1>
        {state ? (
          <div class="a-save">
            <div class="ui-field a-note">
              <label for="a-note">Note for the client</label>
              <input id="a-note" type="text" maxlength={NOTE_MAX} autocomplete="off" placeholder="What did you change?" value={note} onInput={(event) => setNote((event.currentTarget as HTMLInputElement).value)} />
            </div>
            <button type="button" class="ui-btn ui-btn-primary" disabled={busy} onClick={() => void save()}>
              Save as a new version
            </button>
          </div>
        ) : null}
      </header>
      {notice && state ? (
        <p class="a-alert" role="alert">
          {notice}
        </p>
      ) : null}
      {status === 'ready' && state ? (
        // The step is mounted as the review page mounts it since the builder's own look (issue #234): inside the tool's
        // root (`b-tool b-tool-embed`), as a plain container, since this page already has its main region. It draws the
        // toolbar row, the help line and the canvas itself. Its action for the bar ("Next: your wording") is published,
        // and this page draws no bar of the tool: there is no wording step here.
        <div class="a-edit-stage b-tool b-tool-embed">
          <DesignStep landmark={false} />
        </div>
      ) : (
        <div class="a-edit-wait">
          <p class="a-lede" role={status === 'loading' ? 'status' : undefined}>
            {waiting}
          </p>
          {status === 'failed' ? (
            <p>
              <button type="button" class="ui-btn ui-btn-secondary" onClick={() => void open()}>
                Try again
              </button>
            </p>
          ) : null}
          {status !== 'loading' ? (
            <p>
              <a class="ui-btn ui-btn-secondary" href="/admin">
                Back to the inbox
              </a>
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The styles of the edit page. Tokens only, as everywhere; the step's own styles are the builder's. From 64rem the step fills the height of the window, and the preview scrolls inside. */
const EDIT_CSS = `
.a-edit{display:grid;grid-template-rows:auto auto minmax(0,1fr);gap:.6rem;align-content:start;min-height:0}
.a-edit-stage{grid-row:3}
.a-edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem}
.a-edit .a-title{margin:0;margin-inline-end:auto;font-size:var(--text-lg)}
.a-back{display:inline-flex;align-items:center;min-height:var(--tap-min);margin-inline-start:calc(-1 * .5rem);padding-inline:.5rem;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em;white-space:nowrap}
.a-save{display:flex;flex-wrap:wrap;align-items:end;justify-content:flex-end;gap:.6rem;flex:1 1 24rem}
.a-note{flex:1 1 13rem}
.a-save .ui-btn:disabled{opacity:.6;cursor:default}
.a-alert{margin:0;padding:.7rem 1rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink)}
.a-edit-stage{display:flex;flex-direction:column;min-height:0}
.a-edit-wait{display:grid;gap:.6rem;justify-items:start}
.a-edit-wait p{margin:0}
/* From 64rem the page is as high as the window, and no shorter than 42rem: in a window that is not tall the page scrolls, and the step keeps its canvas (tool.css gives it its least). Below that the step's own height stands, for a step inside another page. */
@media (min-width:64rem){
#app:has(.a-edit){display:flex;flex-direction:column;height:100dvh;min-height:42rem}
main:has(> .a-edit){flex:1 1 auto;display:grid;grid-template-rows:minmax(0,1fr);max-width:none;min-height:0;padding-block:var(--space-gap)}
.a-edit .b-main > .b-canvas{flex:1 1 auto;height:auto}
}
`;
