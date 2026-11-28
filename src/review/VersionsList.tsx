import type { DesignState } from '../shared/api';
import { dayMonth } from './ReviewPage';

/**
 * Every version of the design (Task 3.7), oldest first: its number, whether it is the current one and whether it is
 * the one the client approved, who made it and when, and the note that came with it. Choosing one shows it in the
 * demo. A note is a value of Preact, so whatever the owner or the client wrote is text and never markup.
 */

/** What a version is called in the list: its number, and what it is to the design. */
export function versionLabel(number: number, current: number, approved: number | null): string {
  const marks = [number === current ? 'current' : '', number === approved ? 'approved' : ''].filter(Boolean);
  return `Version ${number}${marks.length ? ` (${marks.join(', ')})` : ''}`;
}

export function VersionsList({ state, shown, onChoose }: { state: DesignState; shown: number; onChoose(number: number): void }) {
  const current = state.design.currentVersion;
  const approved = state.design.approvedVersion;
  const versions = [...state.versions].sort((one, other) => one.number - other.number);
  return (
    <fieldset class="r-versions">
      <legend>Versions</legend>
      <ul>
        {versions.map((version) => (
          <li class="r-version" key={version.number}>
            <label class="r-version-pick">
              <input type="radio" name="r-version" value={version.number} checked={shown === version.number} onChange={() => onChoose(version.number)} />
              <span>{versionLabel(version.number, current, approved)}</span>
            </label>
            <p class="r-version-meta">
              {version.authorRole === 'client' ? 'by you' : 'by Website Creator'}, <time datetime={version.createdAt}>{dayMonth(version.createdAt)}</time>
            </p>
            {version.note ? <p class="r-version-note">{version.note}</p> : null}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
