import type { Starter } from '../../site/starters/types';
import './starters.css';

/**
 * One picture per starting design, as `scripts/make-starter-pictures.mjs` takes it from the builder's own frame
 * (issue #350): "<industry>-<n>.webp", the top of the design as a visitor of the finished site sees it, 640 by 550.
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
 * The picker of the starting designs (issue #236): the shop window of the start screen. Every design is one card in a
 * single grid, three in a row on a desk (issue #350: four in a row left each card too small to show a design with its
 * photographs), and two on a phone, and the whole card is one link that starts its design: a picture of the top of the
 * design, the business it is for, and the group it belongs to. The cards of a row end level, where a name wraps. Nothing
 * is drawn until there are designs to show, so the start screen is the same as before the library had any.
 *
 * The picker takes only the tool's own tokens (src/builder/tool/tokens.css): no colour of a site and no font of a
 * theme, because a control must never be mistaken for the site it edits. Its title stands at the second level on every
 * page (issue #302): where the tool is the page, under the start screen's title, which is the h1; on the home page
 * under the page's own h1, because the start screen's title is not shown there (`src/pages/styles.css`), so a screen
 * reader meets the page's h1 and then this title. As an h3 there it skipped a level, and Lighthouse's audit
 * `heading-order` put accessibility under its floor.
 */
export function StarterPicker({ groups, onChoose }: { groups: PickerGroup[]; onChoose: (starter: Starter) => void }) {
  const designs = groups.flatMap((group) => group.starters.map((starter) => ({ group, starter })));
  if (designs.length === 0) return null;
  const choose = (starter: Starter) => (event: MouseEvent) => {
    event.preventDefault();
    onChoose(starter);
  };
  return (
    <div class="b-pick">
      <h2 class="b-pick-title">Or start from one of these</h2>
      <ul class="b-pick-grid" aria-label="Starting designs">
        {designs.map(({ group, starter }) => {
          const picture = pictureOf(starter);
          return (
            <li class="b-pick-card" key={starter.id}>
              <a class="b-pick-link" href="#design" data-starter={starter.id} onClick={choose(starter)}>
                {picture ? <img class="b-pick-img" src={picture} width={640} height={550} alt="" loading="lazy" decoding="async" /> : null}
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
