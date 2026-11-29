import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many cards stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Gallery8({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  // The caption of a card is what the photo shows, as the client described it. The image says it once to assistive technology, so the caption is kept from it.
  const cards = (list: PhotoRef[]) => (
    <ul class="s-gallery-8-cards" role="list">
      {list.map((photo, index) => {
        // A slot the builder marks empty holds no photo (issue #235), as the three of an empty gallery do: there is no caption to read (issue #328).
        const caption = shown(photo?.alt);
        return (
          <li key={index}>
            <figure class="ui-card s-gallery-8-card">
              <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
              {caption ? <figcaption class="s-gallery-8-caption" aria-hidden="true">{caption}</figcaption> : null}
            </figure>
          </li>
        );
      })}
    </ul>
  );
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-8-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {cards(photos.slice(0, OPEN))}
        {rest.length > 0 ? (
          // The rest of the cards, behind a box a visitor opens and closes. It works with no script.
          <details class="s-gallery-8-more">
            <summary class="s-gallery-8-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-8-more-icon" />
            </summary>
            {cards(rest)}
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
