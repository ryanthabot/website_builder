// The download of one version (Task 4.11): the owner's one question, "Statistics", and the button that builds the zip.
//
// Everything happens in this browser: the masters are read from the builder's own server (`api.ts`), cut, the files of
// the project are written, and the zip is saved as `<slug>-website-<date>.zip`. Then, and only then, the server is told
// the version was taken (J.2: `POST …/downloads`).
//
// The question is asked once for a page, above the list of versions, and every button answers it. A Site ID is checked
// against one strict shape before anything is written, and what the owner typed is never repeated in a message.
import { useState } from 'preact/hooks';
import { ruleExamples } from '../builder/blank';
import { ApiError, type DesignVersion } from '../shared/api';
import { buildDownload, downloadFileName, handoffOf, neededMasters, SITE_ID_RULE, slugOf, toolsOf, DownloadRefused, type MasterPhoto } from './download/build';
import { libraryVersion, masterPhoto, recordDownload, type AdminDesign } from './api';
import { signInAgain } from './pages/DashboardPage';

/** Said under a download button while photos remain to look at: "1 photo to look at first". The owner looks at each photo before a download. */
export const toLookFirst = (count: number): string => (count > 0 ? `${count} ${count === 1 ? 'photo' : 'photos'} to look at first` : '');

/** The tools the owner may choose, with the name the banner and the Cookie policy give each (M.1). */
export const STATISTICS: [string, string][] = [
  ['none', 'None'],
  ['cloudflare', 'Cloudflare Web Analytics'],
  ['plausible', 'Plausible'],
];

/** What the owner answered: a tool, and the Site ID the service gave. Off until they choose. */
export interface StatisticsAnswer {
  tool: string;
  siteId: string;
}
export const NO_STATISTICS: StatisticsAnswer = { tool: 'none', siteId: '' };

/** The one question of a download, with the box for the tool's Site ID when one is chosen. */
export function StatisticsQuestion({ answer, onChange, disabled }: {
  answer: StatisticsAnswer;
  onChange(next: StatisticsAnswer): void;
  disabled?: boolean;
}) {
  return (
    <div class="a-stats">
      <div class="ui-field a-select">
        <label for="a-stats">Statistics</label>
        <select id="a-stats" value={answer.tool} disabled={disabled} onChange={(event) => onChange({ tool: event.currentTarget.value, siteId: answer.siteId })}>
          {STATISTICS.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {answer.tool !== 'none' ? (
        <div class="ui-field a-site-id">
          <label for="a-site-id">Site ID</label>
          <input id="a-site-id" value={answer.siteId} autocomplete="off" spellcheck={false} disabled={disabled} aria-describedby="a-stats-hint" onInput={(event) => onChange({ tool: answer.tool, siteId: event.currentTarget.value })} />
        </div>
      ) : null}
      <p class="a-hint" id="a-stats-hint">
        {answer.tool === 'none'
          ? 'Off. A site with no tool sets no cookie and shows no banner. Choose one to count visits: the site then asks each visitor first.'
          : `The site will ask each visitor before it counts a visit. ${SITE_ID_RULE}`}
      </p>
    </div>
  );
}

/** Saves the zip under its name, the way a browser saves a link that has `download`. */
function save(bytes: Uint8Array, name: string): void {
  // A copy with a buffer of its own: a view the page was handed may look at a buffer a worker shares.
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // The file is read from the address a moment after the click: the address lives until then.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** One sentence, which a person understands, for why a download did not happen. The code decides the words. */
export function downloadFailure(error: unknown): string {
  if (error instanceof DownloadRefused) {
    if (error.code === 'site-id') return `That Site ID cannot go into the site. ${SITE_ID_RULE}`;
    if (error.code === 'unknown-tool') return 'That statistics tool is not one this library has.';
    return 'A file of this site cannot go where it was asked, so nothing was downloaded.';
  }
  if (error instanceof ApiError) {
    if (error.status === 404) return 'A photo of this design is no longer on the server, so nothing was downloaded.';
    if (error.code === 'too-many') return 'We asked the server for too much in a minute, so wait a moment and try again.';
    return 'We could not get everything from the server just now. Check your connection and try again.';
  }
  return 'We could not build the download in this browser. Try a current browser, or try again.';
}

/** The button "Download version N", which builds the zip of that version in this browser. */
export function DownloadButton({ id, state, version, name, answer, onDownloaded, toLookAt }: {
  /** The design's id, for the route that records a download. */
  id?: string;
  state: AdminDesign;
  version: DesignVersion;
  /** The name the design goes by: the folder and the file are named after it. */
  name: string;
  answer: StatisticsAnswer;
  /** Called once the server has counted the download. */
  onDownloaded?(): void;
  /** How many photos were not opened yet. */
  toLookAt: number;
}) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [notice, setNotice] = useState('');

  const press = async (): Promise<void> => {
    if (busy || !id) return;
    setBusy(true);
    setSaid('');
    setNotice('');
    try {
      // The answer is checked here, before a single byte is written.
      const tools = toolsOf(answer.tool === 'none' ? [] : [{ id: answer.tool, account: answer.siteId.trim() }]);
      const photos: MasterPhoto[] = [];
      for (const photoId of neededMasters(state, version.content)) photos.push({ id: photoId, data: await masterPhoto(photoId) });
      const slug = slugOf(name);
      // The name is worked out once: a build that crosses midnight is still one file with one name.
      const fileName = downloadFileName(slug, new Date());
      const bytes = await buildDownload({
        design: version.design,
        content: version.content,
        examples: ruleExamples(version.design),
        photos,
        slug,
        domain: '',
        handoff: handoffOf(state, version, await libraryVersion()),
        tools,
      });
      save(bytes, fileName);
      setSaid(`Downloaded as ${fileName}. Check the folder your browser saves to.`);
      try {
        await recordDownload(id, version.number);
        onDownloaded?.();
      } catch (error) {
        if (!signInAgain(error)) setNotice('The file is saved, but the server was not told you took it, so the count here may be one behind.');
      }
    } catch (error) {
      if (!signInAgain(error)) setNotice(downloadFailure(error));
    } finally {
      setBusy(false);
    }
  };

  const look = toLookFirst(toLookAt);
  const lookId = `a-look-first-${version.number}`;
  return (
    <div class="a-download">
      <button type="button" class="ui-btn ui-btn-secondary" disabled={busy || !id} aria-describedby={look ? lookId : undefined} onClick={() => void press()}>
        {busy ? `Building version ${version.number}…` : `Download version ${version.number}`}
      </button>
      {look ? <p class="a-btn-note" id={lookId}>{look}</p> : null}
      {busy ? (
        <p class="a-said" role="status">
          Building the download in this browser…
        </p>
      ) : null}
      {said ? (
        <p class="a-said" role="status">
          {said}
        </p>
      ) : null}
      {notice ? (
        <p class="a-alert" role="alert">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
