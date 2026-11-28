import { Container, Icon, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many photos stand in the strip. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Gallery5({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  const rest = photos.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      {heading ? (
        <Container class="s-gallery-5-head">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} />
        </Container>
      ) : null}
      {/* The strip: wide photos, flush, from edge to edge. It scrolls by itself and snaps each one, so every photo can be reached with no script. */}
      <ul class="s-gallery-5-strip" role="list" tabindex={0} aria-label="Photos">
        {photos.slice(0, OPEN).map((photo, index) => (
          <li class="s-gallery-5-item" key={index}>
            <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
          </li>
        ))}
      </ul>
      {rest.length > 0 ? (
        <Container class="s-gallery-5-foot">
          {/* The rest of the photos, behind a box a visitor opens and closes. It works with no script. */}
          <details class="s-gallery-5-more">
            <summary class="s-gallery-5-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-gallery-5-more-icon" />
            </summary>
            <ul class="s-gallery-5-rest" role="list">
              {rest.map((photo, index) => (
                <li key={index}>
                  <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
                </li>
              ))}
            </ul>
          </details>
        </Container>
      ) : null}
    </Section>
  );
}

export { meta };
