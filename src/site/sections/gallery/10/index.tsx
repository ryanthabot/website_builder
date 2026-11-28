import { Container, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Gallery10({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-10-inner">
        {heading ? (
          <div class="s-gallery-10-head">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} />
          </div>
        ) : null}
        {/* Every photo, as a small square. */}
        <ul class="s-gallery-10-grid" role="list">
          {photos.map((photo, index) => (
            <li key={index}>
              <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
