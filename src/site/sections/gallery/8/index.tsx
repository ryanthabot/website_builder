import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many plates stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

/** The number of a plate, as "01". */
const number = (at: number): string => String(at).padStart(2, '0');

export default function Gallery8({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  /*
   * The plates of one list, numbered from `from`. The caption of a plate is what the photo shows, as the client described
   * it: a place and a number, when they write one. The image says it once to assistive technology, so the caption is kept
   * from it.
   */
  const plates = (list: PhotoRef[], from: number) => (
    <ul class="s-gallery-8-plates" role="list">
      {list.map((photo, index) => {
        // A slot the builder marks empty holds no photo (issue #235), as the two of an empty gallery do: there is no caption to read (issue #328).
        const caption = shown(photo?.alt);
        return (
          <li class="s-gallery-8-plate" key={index}>
            <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
            {caption ? (
              <p class="s-gallery-8-caption" aria-hidden="true">
                <span class="s-gallery-8-number">{number(from + index)}</span>
                <span class="s-gallery-8-says">{caption}</span>
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-8-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {plates(photos.slice(0, OPEN), 1)}
        {rest.length > 0 ? (
          // The rest of the plates, behind a box a visitor opens and closes. It works with no script.
          <details class="s-gallery-8-more">
            <summary class="s-gallery-8-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-8-more-icon" />
            </summary>
            {plates(rest, OPEN + 1)}
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
