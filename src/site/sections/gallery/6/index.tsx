import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many photos stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

/** Three photos make a set. A last set may hold one photo or two. */
const setsOf = (list: PhotoRef[]): PhotoRef[][] => list.flatMap((_, at) => (at % 3 === 0 ? [list.slice(at, at + 3)] : []));

export default function Gallery6({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  // The first photo of a set is the large one; the two after it are the small ones.
  const sets = (list: PhotoRef[]) => (
    <div class="s-gallery-6-sets">
      {setsOf(list).map((set, at) => (
        <ul class="s-gallery-6-set" role="list" key={at}>
          {set.map((photo, index) => (
            <li class={index === 0 ? 's-gallery-6-large' : 's-gallery-6-small'} key={index}>
              <Photo ctx={ctx} photo={photo} slot={meta.slots[index === 0 ? 0 : 1]} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
  return (
    <Section section={section} meta={meta}>
      {/* The heading stands in the column of the page. The photographs do not: the large one of a set runs off the left edge of the window, and the two small ones end at the right edge of the column. */}
      {heading ? (
        <Container class="s-gallery-6-inner">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} />
        </Container>
      ) : null}
      {sets(photos.slice(0, OPEN))}
      {rest.length > 0 ? (
        // The rest of the sets, behind a box a visitor opens and closes. It works with no script.
        <details class="s-gallery-6-more">
          <summary class="s-gallery-6-toggle">
            <span>Show more</span>
            <Icon name="plus" class="s-gallery-6-more-icon" />
          </summary>
          {sets(rest)}
        </details>
      ) : null}
    </Section>
  );
}

export { meta };
