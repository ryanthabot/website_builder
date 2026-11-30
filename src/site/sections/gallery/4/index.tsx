import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many photos stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

/** Two photos in a row make a pair. A last photo on its own makes a pair with nothing after it. */
const pairUp = (list: PhotoRef[]): [PhotoRef, PhotoRef | undefined][] =>
  list.flatMap((photo, index) => (index % 2 === 0 ? [[photo, list[index + 1]] as [PhotoRef, PhotoRef | undefined]] : []));

export default function Gallery4({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = pairUp(photos.slice(OPEN));
  // The first photo of a pair is "before" and the second is "after". The label stands under the photo, never on it.
  // A last photo on its own has no "after" to stand beside, so it takes no label: it is a photo, not half a pair.
  // It stands in the middle of the row, as wide as one photo of a pair, and a last pair alone on its row does the same,
  // so no half of a row stands empty (issue #264).
  const pairs = (list: [PhotoRef, PhotoRef | undefined][]) => (
    <ul class="s-gallery-4-pairs">
      {list.map(([before, after], at) => {
        const last = at === list.length - 1;
        const classes = ['s-gallery-4-pair'];
        if (after === undefined) classes.push('s-gallery-4-single');
        // A pair alone on its row stands in the middle: after the first pair, which takes the whole row, the pairs stand two to a row from the second (issue #355), so the last one is alone when its number is odd (issue #283).
        if (last && at % 2 === 1) classes.push('s-gallery-4-lone');
        return (
          <li class={classes.join(' ')} key={at}>
            <figure class="s-gallery-4-shot">
              <Photo ctx={ctx} photo={before} slot={meta.slots[0]} />
              {after ? <figcaption class="s-gallery-4-label">Before</figcaption> : null}
            </figure>
            {/* The arrow between the two stands over the seam of the pair, drawn and saying nothing. */}
            {after ? (
              <span class="s-gallery-4-arrow" aria-hidden="true">
                <Icon name="arrow-right" />
              </span>
            ) : null}
            {after ? (
              <figure class="s-gallery-4-shot">
                <Photo ctx={ctx} photo={after} slot={meta.slots[0]} />
                <figcaption class="s-gallery-4-label s-gallery-4-after">After</figcaption>
              </figure>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-4-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {pairs(pairUp(photos.slice(0, OPEN)))}
        {rest.length > 0 ? (
          <details class="s-gallery-4-more">
            <summary class="s-gallery-4-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-4-more-icon" />
            </summary>
            {pairs(rest)}
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
