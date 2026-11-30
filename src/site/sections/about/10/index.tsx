import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many things rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function About10({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
  const team = about.team ?? [];
  // Optional texts that are blank count as missing (E.4), so each is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-10">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        {figures.length > 0 ? (
          <ul class="s-about-10-figures">
            {figures.map((figure, index) => (
              <li class="ui-figure s-about-10-figure" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <span class="ui-figure-value s-about-10-value">{figure.value}</span>
                <span class="ui-figure-label s-about-10-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                  {figure.label}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {paragraphs.length > 0 || quote ? (
          <div class="s-about-10-body" data-reveal="">
            {paragraphs.length > 0 ? (
              <div class="s-about-10-story">
                {paragraphs.map((paragraph, index) => (
                  <p class="s-about-10-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : null}
            {quote ? (
              <figure class="s-about-10-quote">
                <blockquote class="s-about-10-quote-text">
                  <p {...isSample(ctx, section.id, 'pullQuote.text', quote)}>{quote}</p>
                </blockquote>
                {source ? <figcaption class="s-about-10-source">{source}</figcaption> : null}
              </figure>
            ) : null}
          </div>
        ) : null}
        {/* The people: a row each, ruled off from the next, with the portrait the client chose and one line. */}
        {team.length > 0 ? (
          <ul class="s-about-10-team">
            {team.map((person, index) => {
              // Optional texts that are blank count as missing (E.4), so each is asked for before it is drawn.
              const name = shown(person.name);
              const role = shown(person.role);
              const bio = shown(person.bio);
              return (
                <li class="s-about-10-person" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                  {person.photo ? <Photo ctx={ctx} photo={person.photo} slot={meta.slots[0]} class="s-about-10-portrait" /> : null}
                  <div class="s-about-10-who">
                    {role ? <p class="s-about-10-role">{role}</p> : null}
                    {name ? <h3 class="s-about-10-name">{name}</h3> : null}
                  </div>
                  {bio ? (
                    <p class="s-about-10-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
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
