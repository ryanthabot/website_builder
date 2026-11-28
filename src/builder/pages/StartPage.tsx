import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Starter } from '../../site/starters/types';
import { restorePhotos } from '../photos/store';
import { restore, startBlank, startFromStarter } from '../state';
import { loadLatestDraft, type LocalDraft } from '../state/draft';
import { Icon, Sprite } from '../shell/Icon';
import { STEPS } from '../shell/steps';
import { Main } from '../shell/StepView';

/** The icon of each of the three steps on the start screen, and one line on what the step is. */
const START_NAMES: string[] = ['Design', 'Wording', 'Photos'];
const START_ICONS: string[] = ['paintbrush', 'quote', 'camera'];
const START_LINES: string[] = ['Choose a theme, its colours and a layout for each section.', 'Type your own words, or start from ours.', 'Add your photos and choose what stays in frame.'];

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
 * The start screen (its look is issue #234's): a heading, one sentence and one primary button, and under them the three
 * steps in one row, each with a small icon. The block is centred in the window and is at most 60rem wide. The starting
 * designs are listed when there are any (Task 2.3), and always "Start from scratch". When the browser holds a draft, the
 * newest is offered back as a status line with a link.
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
    // The root is the step's own (`Main`): the page's `main` where the tool is the page, and a plain container on the home page.
    <Main>
      <div class="b-start-wrap">
        <div class="b-start">
          <Sprite names={START_ICONS} />
          {/* The heading wraps as a whole: "one-page" is never broken at its hyphen. */}
          {h(level, null, 'Design your ', h('span', { class: 'b-nowrap' }, 'one-page'), ' website')}
          <p class="b-start-lede">Pick a starting design, or begin with a blank page. You can change everything later.</p>
          <a class="b-btn b-btn-primary" href="#design" onClick={begin(startBlank)}>
            Start from scratch
          </a>
          {draft ? (
            <p class="b-status" role="status">
              We brought back your last design.{' '}
              <a href="#design" onClick={begin(again(draft))}>Keep working on it</a>
            </p>
          ) : null}
          <ul class="b-start-steps">
            {STEPS.slice(0, 3).map((one, at) => (
              <li class="b-start-step" key={one.id}>
                <span class="b-start-icon" aria-hidden="true">
                  <Icon name={START_ICONS[at]!} />
                </span>
                <b>{START_NAMES[at]}</b>
                <span class="b-start-line">{START_LINES[at]}</span>
              </li>
            ))}
          </ul>
          <ul class="b-industries">
            {groups.map((group) => (
              <li class="b-industry" key={group.id}>
                {h(level === 'h2' ? 'h3' : 'h2', null, group.name)}
                <ul>
                  {group.starters.map((starter) => (
                    <li key={starter.id}>
                      <a class="b-btn" href="#design" onClick={begin(() => startFromStarter(starter))}>{starter.name}</a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Main>
  );
}
