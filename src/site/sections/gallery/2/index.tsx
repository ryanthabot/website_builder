import { Container, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Gallery2({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-2-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* The photos flow down the columns, a tall one and a wide one by turns. The class tells the row how many columns to close around. */}
        <div class={`s-gallery-2-cols${photos.length > 0 && photos.length < 4 ? ` s-gallery-2-few-${photos.length}` : ''}`}>
          {photos.map((photo, index) => (
            <Photo ctx={ctx} photo={photo} slot={meta.slots[index % 2]} class="s-gallery-2-photo" key={index} />
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
