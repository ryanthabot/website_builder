import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Starter } from '../../site/starters/types';
import { restorePhotos } from '../photos/store';
import { restore, startBlank, startFromStarter } from '../state';
import { loadLatestDraft, type LocalDraft } from '../state/draft';

interface Industry { id: string; name?: string; label?: string }
interface Starters { INDUSTRIES: Industry[]; STARTERS: Starter[] }
type Group = { id: string; name: string; starters: Starter[] };

/** The starting designs of Task 2.3, loaded only when there are any: the file is not there until that task is built. */
const loaders = import.meta.glob<Starters>('../../site/starters/index.ts');

async function startingDesigns(): Promise<Group[]> {
  const load = loaders['../../site/starters/index.ts'];
  if (!load) return [];
  const { INDUSTRIES, STARTERS } = await load();
  return INDUSTRIES.map((industry) => ({
    id: industry.id,
    name: industry.name ?? industry.label ?? industry.id,
    starters: STARTERS.filter((starter) => starter.industry === industry.id),
  })).filter((group) => group.starters.length > 0);
}

const begin = (start: () => void) => (event: MouseEvent) => {
  event.preventDefault();
  start();
};

/** Brings a kept draft back: its photos first, from the browser's own store, then the visit as it was (Task 3.5). */
const again = (draft: LocalDraft) => (): void => {
  void restorePhotos(draft.photos).then(() => restore(draft));
};

/**
 * The start page: the industries and their starting designs, when there are any, and always "Start from scratch".
 * When the browser holds a draft, the newest is offered back as a status line with a link.
 */
export function StartPage() {
  // The level of the headings depends on the route (Task 3.9), as it does for a step (StepShell): on the home page the
  // page's own h1 stands above the designer, so its title is an h2 and a group's is an h3.
  const level = document.documentElement.dataset.route === 'home' ? 'h2' : 'h1';
  // `undefined` while the browser is still being asked for a draft.
  const [draft, setDraft] = useState<LocalDraft | null | undefined>(undefined);
  const [groups, setGroups] = useState<Group[]>([]);
  useEffect(() => {
    loadLatestDraft().then((found) => setDraft(found ?? null), () => setDraft(null));
    startingDesigns().then(setGroups, () => undefined);
  }, []);
  return (
    <div class="b-start">
      {h(level, {}, 'Design your one-page website')}
      <p>Pick a starting design, or begin with a blank page. You can change everything later.</p>
      <a class="ui-btn ui-btn-primary" href="#design" onClick={begin(startBlank)}>Start from scratch</a>
      {draft ? (
        <p class="b-status" role="status">
          We brought back your last design.{' '}
          <a href="#design" onClick={begin(again(draft))}>Keep working on it</a>
        </p>
      ) : null}
      <ul class="b-industries">
        {groups.map((group) => (
          <li class="b-industry" key={group.id}>
            {h(level === 'h2' ? 'h3' : 'h2', {}, group.name)}
            <ul>
              {group.starters.map((starter) => (
                <li key={starter.id}>
                  <a class="ui-btn ui-btn-secondary" href="#design" onClick={begin(() => startFromStarter(starter))}>{starter.name}</a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
