import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many photos stand in the slideshow. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Gallery7({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-7-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/*
          The slideshow and its arrows are one carousel, as the shared interaction reads it (F.2). With no script the
          track scrolls by itself, so every photo can still be reached.
        */}
        <div class="s-gallery-7-carousel" data-carousel="">
          <ul class="s-gallery-7-track" data-carousel-track="" role="list" tabindex={0} aria-label="Photos">
            {photos.slice(0, OPEN).map((photo, index) => (
              <li class="s-gallery-7-slide" data-carousel-item="" key={index}>
                <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
              </li>
            ))}
          </ul>
          {/* The arrows stand on the photo, each on an opaque button of its own. */}
          <div class="s-gallery-7-arrows">
            <button type="button" class="s-gallery-7-arrow" data-carousel-prev="" aria-label="Previous photos">
              <Icon name="chevron-left" class="s-gallery-7-arrow-icon" />
            </button>
            <button type="button" class="s-gallery-7-arrow" data-carousel-next="" aria-label="Next photos">
              <Icon name="chevron-right" class="s-gallery-7-arrow-icon" />
            </button>
          </div>
        </div>
        {rest.length > 0 ? (
          // The rest of the photos, behind a box a visitor opens and closes. It works with no script.
          <details class="s-gallery-7-more">
            <summary class="s-gallery-7-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-7-more-icon" />
            </summary>
            <ul class="s-gallery-7-rest" role="list">
              {rest.map((photo, index) => (
                <li key={index}>
                  <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
