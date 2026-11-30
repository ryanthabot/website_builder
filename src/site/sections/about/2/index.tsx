import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many people rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function About2({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  // The first paragraph opens the story. The rest run on, in columns from 880px.
  const lead = paragraphs[0];
  const rest = paragraphs.slice(1);
  // A person with no photograph, no name, no role and no line is a list item the builder holds for the client to fill: it is not drawn.
  const team = (about.team ?? []).filter((person) => person.photo || shown(person.name) || shown(person.role) || shown(person.bio));
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-2">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        {lead !== undefined ? (
          <p class="s-about-2-lead" {...isSample(ctx, section.id, 'paragraphs.0', lead)}>
            {lead}
          </p>
        ) : null}
        {team.length > 0 ? (
          // The people, each with a portrait, a name, a role and a line. The order of the list is the order of the page.
          <ul class="s-about-2-team">
            {team.map((person, index) => {
              const name = shown(person.name);
              const role = shown(person.role);
              const bio = shown(person.bio);
              return (
                <li class="s-about-2-person" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                  {/* A person with no photo keeps the marked placeholder, for the owner to fill. */}
                  <Photo ctx={ctx} photo={person.photo} slot={meta.slots[0]} class="s-about-2-photo" />
                  <div class="s-about-2-who">
                    {name ? <h3 class="s-about-2-name">{name}</h3> : null}
                    {role ? <p class="s-about-2-role">{role}</p> : null}
                    {bio ? (
                      <p class="s-about-2-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
                        {bio}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {quote ? (
          // One sentence, set large between two rules. Who said it is a fact, so it is asked for before it is drawn.
          <figure class="s-about-2-quote" data-reveal="">
            <blockquote class="s-about-2-said">
              <p class="s-about-2-quote-text" {...isSample(ctx, section.id, 'pullQuote.text', quote)}>
                {quote}
              </p>
            </blockquote>
            {source ? <figcaption class="s-about-2-source">{source}</figcaption> : null}
          </figure>
        ) : null}
        {rest.length > 0 ? (
          <div class="s-about-2-story" data-reveal="">
            {rest.map((paragraph, index) => (
              <p class="s-about-2-para" key={index + 1} {...isSample(ctx, section.id, 'paragraphs.' + (index + 1), paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
