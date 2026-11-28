// The versions of one design (Task 4.10): every version, the newest first, each with who made it, when, the note it
// came with, whether the client approved it, and the way to download it. Choosing one shows it in the demo.
//
// A download is warned about beside any version that is not the one the client approved, and beside it as long as
// photos remain unopened (PhotosPanel): the owner looks at each photo before a download. The zip itself is built by
// Task 4.11, so the button is here and not active until that day, and the page says so.
import type { AdminDesign } from './api';
import { arrived } from './InboxTable';

/** Said by a version the client did not approve. */
export const NOT_APPROVED = 'This is not the version the client approved.';
/** Said under the list while the download is not built: the owner's words, not the plan's. */
export const DOWNLOAD_COMING = 'Downloading a version is not built yet.';

/** What is said under a download button while photos remain to look at: "1 photo to look at first". */
export const toLookFirst = (count: number): string => (count > 0 ? `${count} ${count === 1 ? 'photo' : 'photos'} to look at first` : '');

export function VersionList({ state, shown, onChoose, toLookAt, client }: {
  state: AdminDesign;
  /** The version shown in the demo. */
  shown: number;
  onChoose?(number: number): void;
  /** How many photos were not opened yet. */
  toLookAt: number;
  /** The client's name, for a version they made. */
  client?: string;
}) {
  const { currentVersion, approvedVersion, approvedAt } = state.design;
  const versions = [...state.versions].sort((one, other) => other.number - one.number);
  const look = toLookFirst(toLookAt);
  return (
    <>
      <style>{VERSIONS_CSS}</style>
      <fieldset class="a-versions">
        <legend>Versions</legend>
        <ol class="a-version-list">
          {versions.map((version) => {
            const approved = version.number === approvedVersion;
            const when = approved && approvedAt ? arrived(approvedAt) : '';
            return (
              <li class="a-version" key={version.number}>
                <label class="a-version-pick">
                  <input type="radio" name="a-version" value={version.number} checked={shown === version.number} onChange={() => onChoose?.(version.number)} />
                  <span class="a-version-name">Version {version.number}</span>
                  {version.number === currentVersion ? <span class="a-mark" data-mark="current">Current</span> : null}
                  {approved ? <span class="a-mark" data-mark="approved">Approved</span> : null}
                  <span class="a-version-meta">
                    {version.authorRole === 'admin' ? 'by you' : `by ${client || 'the client'}`}, <time datetime={version.createdAt}>{arrived(version.createdAt)}</time>
                  </span>
                </label>
                {version.note ? <p class="a-version-note">{version.note}</p> : null}
                {approved ? <p class="a-version-ok">Approved by the client{when ? `, ${when}` : ''}.</p> : <p class="a-version-warn">{NOT_APPROVED}</p>}
                <div class="a-download">
                  <button type="button" class="ui-btn ui-btn-secondary" disabled aria-describedby="a-download-coming">
                    Download version {version.number}
                  </button>
                  {look ? <p class="a-btn-note">{look}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
        <p class="a-hint" id="a-download-coming">
          {DOWNLOAD_COMING}
        </p>
      </fieldset>
    </>
  );
}

/** The styles of the versions. Tokens only, as everywhere. */
const VERSIONS_CSS = `
.a-versions{display:grid;gap:.5rem;margin:0;padding:0;border:0;min-inline-size:0}
.a-versions legend{padding:0;font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.a-version-list{display:grid;gap:.5rem;margin:0;padding:0;list-style:none}
.a-version{display:grid;gap:.25rem;padding:.6rem .75rem;border:var(--border-w) var(--border-style) var(--line);border-radius:8px}
.a-version-pick{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem .5rem;min-height:var(--tap-min);cursor:pointer;color:var(--ink)}
.a-version-pick input{flex:none;width:1.1rem;height:1.1rem;margin:0;accent-color:var(--ink)}
.a-version-name{font-weight:var(--weight-medium)}
.a-version-meta,.a-version-note,.a-version-warn,.a-version-ok,.a-download{margin:0;padding-inline-start:1.6rem;font-size:var(--text-sm)}
.a-version-meta{color:var(--muted)}
.a-version-note{color:var(--ink);overflow-wrap:anywhere}
.a-mark{padding:.05rem .5rem;border-radius:var(--radius-pill);background:var(--tint);color:var(--ink);font-size:var(--text-xs);font-weight:var(--weight-bold)}
.a-mark[data-mark="approved"]{background:var(--dark);color:var(--on-dark)}
.a-version-warn{color:var(--ink)}
.a-version-warn::before{content:"";display:inline-block;width:.5rem;height:.5rem;margin-inline-end:.45rem;border-radius:50%;background:var(--error);vertical-align:middle}
.a-version-ok{color:var(--ink)}
.a-version-ok::before{content:"";display:inline-block;width:.5rem;height:.5rem;margin-inline-end:.45rem;border-radius:50%;background:var(--action-text);vertical-align:middle}
.a-download{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem .7rem;margin-block-start:.2rem}
/* A download that waits is drawn as one that cannot be pressed yet: quieter, and with the usual sign of a control that is off. */
.a-versions .ui-btn:disabled{opacity:.55;cursor:not-allowed}
.a-btn-note{margin:0;font-size:var(--text-xs);color:var(--muted)}
.a-hint{margin:0;font-size:var(--text-sm);color:var(--muted)}
`;
