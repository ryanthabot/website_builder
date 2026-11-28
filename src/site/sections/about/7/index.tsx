import { Container, Photo, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many people rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 8;

export default function About7({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const team = about.team ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-7">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        {team.length > 0 ? (
          <ul class="s-about-7-grid">
            {team.map((person, index) => (
              <li class="s-about-7-person" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* A person with no photo keeps the marked placeholder, for the owner to fill. */}
                <Photo ctx={ctx} photo={person.photo} slot={meta.slots[0]} class="s-about-7-photo" />
                <h3 class="s-about-7-name">{person.name}</h3>
                <p class="s-about-7-role">{person.role}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
