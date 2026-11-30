import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The most people who stand side by side. More follow in rows of as many. */
const ACROSS = 4;

export default function About3({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const team = about.team ?? [];
  // Optional texts that are blank count as missing (E.4), so each is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const attribution = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-3-grid">
        <div class="s-about-3-head" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          {/* The photograph of the section, where the wording holds one: the place itself, under the heading. */}
          {about.photo ? <Photo ctx={ctx} photo={about.photo} slot={meta.slots[1]} class="s-about-3-photo" /> : null}
        </div>
        <div class="s-about-3-story" data-reveal="">
          {paragraphs.map((paragraph, index) => (
            <p class="s-about-3-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
              {paragraph}
            </p>
          ))}
        </div>
        {quote ? (
          <blockquote class="s-about-3-quote" data-reveal="">
            <p {...isSample(ctx, section.id, 'pullQuote.text', quote)}>{quote}</p>
            {attribution ? <footer class="s-about-3-cite">{attribution}</footer> : null}
          </blockquote>
        ) : null}
        {/* The people: a photograph of each, then the name, the role and a line. The row closes around their number. */}
        {team.length > 0 ? (
          <ul class={`s-about-3-team s-about-3-count-${Math.min(team.length, ACROSS)}`}>
            {team.map((person, index) => {
              const name = shown(person.name);
              const role = shown(person.role);
              const bio = shown(person.bio);
              return (
                <li class="s-about-3-person" data-reveal="" key={index}>
                  <Photo ctx={ctx} photo={person.photo} slot={meta.slots[0]} class="s-about-3-portrait" />
                  {name ? <h3 class="s-about-3-name">{name}</h3> : null}
                  {role ? <p class="s-about-3-role">{role}</p> : null}
                  {bio ? (
                    <p class="s-about-3-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
                      {bio}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
