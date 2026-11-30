import { Container, Figure, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many things rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

/** The initials of a name, as a badge prints them: the first letter of each of its first two words. */
function monogram(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');
}

export default function About6({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
  const team = about.team ?? [];
  // Optional texts that are blank count as missing (E.4), so each is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      {/* The photograph runs from one edge of the page to the other, and the card stands over it: no word stands on the photograph itself. */}
      <div class="s-about-6-band">
        <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} class="s-about-6-photo" />
        <Container class="s-about-6-over">
          <div class="ui-card s-about-6-card" data-reveal="">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
            {paragraphs.length > 0 ? (
              <div class="s-about-6-story">
                {paragraphs.map((paragraph, index) => (
                  <p class="s-about-6-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : null}
            {/* The figures on one row under a hairline, at the foot of the card. The label of a figure is a marketing line, so the mark of an
                example goes on it alone: the figure itself is a fact. */}
            {figures.length > 0 ? (
              <ul class="s-about-6-figures">
                {figures.map((figure, index) => (
                  <li key={index}>
                    <Figure value={figure.value} label={figure.label} {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Container>
      </div>
      {team.length > 0 || quote ? (
        <Container class="s-about-6-rest">
          {/* The team as name badges: a badge a person, with the initials of their name, what they do, their name and a line about them. */}
          {team.length > 0 ? (
            <ul class="s-about-6-team">
              {team.map((person, index) => {
                // A name and a role are facts: drawn as they were typed, and never marked. A line about the person is a marketing line.
                const name = shown(person.name);
                const role = shown(person.role);
                const bio = shown(person.bio);
                return (
                  <li class="s-about-6-badge" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                    {name ? (
                      <span class="s-about-6-monogram" aria-hidden="true">
                        {monogram(name)}
                      </span>
                    ) : null}
                    <div class="s-about-6-who">
                      {role ? <p class="s-about-6-role">{role}</p> : null}
                      {name ? <h3 class="s-about-6-name">{name}</h3> : null}
                    </div>
                    {bio ? (
                      <p class="s-about-6-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
                        {bio}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {/* One sentence from a client, to close: set large, under the mark of a quotation (the library's own icon, which says nothing), with who
              said it under it in small capitals. */}
          {quote ? (
            <figure class="s-about-6-quote" data-reveal="">
              <Icon name="quote" class="s-about-6-mark" />
              <blockquote class="s-about-6-quote-text">
                <p {...isSample(ctx, section.id, 'pullQuote.text', quote)}>{quote}</p>
              </blockquote>
              {source ? <figcaption class="s-about-6-source">{source}</figcaption> : null}
            </figure>
          ) : null}
        </Container>
      ) : null}
    </Section>
  );
}

export { meta };
