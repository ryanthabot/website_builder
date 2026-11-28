import { Container, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** How many photos make a group. A photo carries no group of its own in the content, so the groups are made six by six, in the order they were given. */
const GROUP = 6;

/** The groups of a list, six by six. The last may hold fewer. */
const groupsOf = (list: PhotoRef[]): PhotoRef[][] => list.flatMap((_, at) => (at % GROUP === 0 ? [list.slice(at, at + GROUP)] : []));

/** The number of a group, as "01". */
const number = (at: number): string => String(at).padStart(2, '0');

export default function Gallery9({ section, content, ctx }: LayoutProps) {
  const gallery = content as ContentOf<'gallery'>;
  const photos = gallery.photos ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(gallery.heading);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-gallery-9-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        <ul class="s-gallery-9-groups" role="list">
          {groupsOf(photos).map((group, at) => (
            <li class="s-gallery-9-group" key={at}>
              {/* The small heading of the group is its number alone: the content has no words for it, so it is kept from assistive technology. */}
              <p class="s-gallery-9-label" aria-hidden="true">{number(at + 1)}</p>
              <ul class="s-gallery-9-photos" role="list">
                {group.map((photo, index) => (
                  <li key={index}>
                    <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
