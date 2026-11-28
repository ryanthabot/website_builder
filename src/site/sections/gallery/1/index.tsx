import { Container, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Gallery1({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-1-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        <ul class="s-gallery-1-grid">
          {photos.map((photo, index) => (
            <li class="s-gallery-1-item" key={index}>
              <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
