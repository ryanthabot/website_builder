import type { Starter } from '../../site/starters/types';
import './starters.css';

/**
 * One picture per starting design, as `scripts/make-starter-pictures.mjs` takes it from the builder's own frame:
 * "<industry>-<n>.webp", the top of the design, 640 by 480.
 */
const pictures = import.meta.glob<string>('./pictures/*.webp', { eager: true, import: 'default' });
const pictureOf = (starter: Starter): string | undefined => pictures[`./pictures/${starter.id.replace('/', '-')}.webp`];

/** A group of the picker: an industry and its starting designs. */
export interface PickerGroup {
  id: string;
  /** What a visitor reads for the industry, for example "Restaurants, cafés and food". */
  name: string;
  starters: Starter[];
}

/**
 * Whether this is the owner's home page, where the tool is one part of the page under its own heading (Task 3.9, the
 * route that `scripts/home-plugin.ts` writes). The start screen's title is an h2 there, under the page's h1.
 */
const onHomePage = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.route === 'home';

/**
 * The picker of the starting designs (issue #236): the shop window of the start screen. Every design is one card in a
 * single grid, four in a row on a desk, three where the window narrows and two on a phone, and the whole card is one
 * link that starts its design: a picture of the top of the design, the business it is for, and the group it belongs
 * to. The cards of a row end level, where a name wraps. Nothing is drawn until there are designs to show, so the
 * start screen is the same as before the library had any.
 *
 * The picker takes only the tool's own tokens (src/builder/tool/tokens.css): no colour of a site and no font of a
 * theme, because a control must never be mistaken for the site it edits. Its heading stands under the start screen's
 * title: an h2 where the tool is the page, and an h3 on the home page.
 */
export function StarterPicker({ groups, onChoose }: { groups: PickerGroup[]; onChoose: (starter: Starter) => void }) {
  const designs = groups.flatMap((group) => group.starters.map((starter) => ({ group, starter })));
  if (designs.length === 0) return null;
  const Title: 'h2' | 'h3' = onHomePage() ? 'h3' : 'h2';
  const choose = (starter: Starter) => (event: MouseEvent) => {
    event.preventDefault();
    onChoose(starter);
  };
  return (
    <div class="b-pick">
      <Title class="b-pick-title">Or start from one of these</Title>
      <ul class="b-pick-grid" aria-label="Starting designs">
        {designs.map(({ group, starter }) => {
          const picture = pictureOf(starter);
          return (
            <li class="b-pick-card" key={starter.id}>
              <a class="b-pick-link" href="#design" data-starter={starter.id} onClick={choose(starter)}>
                {picture ? <img class="b-pick-img" src={picture} width={640} height={480} alt="" loading="lazy" decoding="async" /> : null}
                <span class="b-pick-body">
                  <span class="b-pick-name">{starter.name}</span>
                  <span class="b-pick-kind">{group.name}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
