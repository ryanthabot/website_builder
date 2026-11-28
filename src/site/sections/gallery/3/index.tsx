import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many photos stand in the row. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Gallery3({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  const shot = (photo: PhotoRef, index: number) => (
    <li key={index}>
      <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
    </li>
  );
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-3-inner">
        {/* The row and its arrows are one carousel, as the shared interaction reads it (F.2). With no script the row scrolls by itself. */}
        <div class="s-gallery-3-carousel" data-carousel="">
          <div class="s-gallery-3-head">
            {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
            <div class="s-gallery-3-arrows">
              <button type="button" class="s-gallery-3-arrow" data-carousel-prev="" aria-label="Previous photos">
                <Icon name="chevron-left" class="s-gallery-3-arrow-icon" />
              </button>
              <button type="button" class="s-gallery-3-arrow" data-carousel-next="" aria-label="Next photos">
                <Icon name="chevron-right" class="s-gallery-3-arrow-icon" />
              </button>
            </div>
          </div>
          <ul class="s-gallery-3-track" data-carousel-track="" role="list" tabindex={0} aria-label="Photos">
            {photos.slice(0, OPEN).map((photo, index) => (
              <li class="s-gallery-3-item" data-carousel-item="" key={index}>
                <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
              </li>
            ))}
          </ul>
        </div>
        {rest.length > 0 ? (
          <details class="s-gallery-3-more">
            <summary class="s-gallery-3-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-3-more-icon" />
            </summary>
            <ul class="s-gallery-3-rest">{rest.map((photo, at) => shot(photo, at))}</ul>
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
