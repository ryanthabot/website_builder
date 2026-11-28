// The versions of one design (Task 4.10): every version, the newest first, each with who made it, when, the note it
// came with, whether the client approved it, and the way to download it. Choosing one shows it in the demo.
//
// A download is warned about beside any version that is not the one the client approved, and beside it as long as
// photos remain unopened (PhotosPanel): the owner looks at each photo before a download. The owner's one question,
// "Statistics", is asked once above the list, and each button builds the zip of its version in this browser (Task 4.11).
import { useState } from 'preact/hooks';
import type { AdminDesign } from './api';
import { DownloadButton, NO_STATISTICS, StatisticsQuestion, type StatisticsAnswer } from './DownloadButton';
import { arrived } from './InboxTable';

/** Said by a version the client did not approve. */
export const NOT_APPROVED = 'This is not the version the client approved.';

export function VersionList({ state, shown, onChoose, toLookAt, client, id, name, onDownloaded }: {
  state: AdminDesign;
  /** The version shown in the demo. */
  shown: number;
  onChoose?(number: number): void;
  /** How many photos were not opened yet. */
  toLookAt: number;
  /** The client's name, for a version they made. */
  client?: string;
  /** The design's id: with it, each version can be downloaded and the download counted. */
  id?: string;
  /** The name the design goes by, which the folder and the file of a download take. */
  name?: string;
  /** Called once a download is counted. */
  onDownloaded?(): void;
}) {
  const { currentVersion, approvedVersion, approvedAt } = state.design;
  const versions = [...state.versions].sort((one, other) => other.number - one.number);
  // The one question of a download, kept for the page: every button answers it.
  const [answer, setAnswer] = useState<StatisticsAnswer>(NO_STATISTICS);
  return (
    <>
      <style>{VERSIONS_CSS}</style>
      <fieldset class="a-versions">
        <legend>Versions</legend>
        <StatisticsQuestion answer={answer} onChange={setAnswer} />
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
                <DownloadButton id={id} state={state} version={version} name={name ?? ''} answer={answer} onDownloaded={onDownloaded} toLookAt={toLookAt} />
              </li>
            );
          })}
        </ol>
      </fieldset>
    </>
  );
}

/** The styles of the versions. Tokens only, as everywhere. */
const VERSIONS_CSS = `
.a-versions{display:grid;gap:.5rem;margin:0;padding:0;border:0;min-inline-size:0}
.a-versions legend{padding:0;font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
/* The one question of a download: the tool, and under it the box of its Site ID. The list stands in a column of its own on a desk and in the page on a phone, and both are narrow: the two are stacked, so a tool's whole name is read. */
.a-stats{display:grid;gap:.5rem;padding-block:.15rem .65rem;margin-block-end:.1rem;border-block-end:var(--border-w) var(--border-style) var(--line)}
.a-stats .a-select,.a-stats .a-site-id{max-width:18rem}
.a-stats .a-hint{max-width:36rem}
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
.a-download{display:grid;gap:.2rem;margin-block-start:.2rem}
.a-download > button{justify-self:start}
/* A download that is being built is drawn as one that cannot be pressed again: quieter, and with the usual sign of a control that is off. */
.a-versions .ui-btn:disabled{opacity:.55;cursor:not-allowed}
.a-btn-note,.a-said{margin:0;font-size:var(--text-xs);color:var(--muted);overflow-wrap:anywhere}
.a-said{font-size:var(--text-sm);color:var(--ink)}
.a-download .a-alert{margin:0}
.a-hint{margin:0;font-size:var(--text-sm);color:var(--muted)}
`;
