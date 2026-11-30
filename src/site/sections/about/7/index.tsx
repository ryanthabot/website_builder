import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many people rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 8;

export default function About7({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const team = about.team ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const attribution = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-7">
        {/* The story and the photograph: one under the other on a phone, beside one another from 880px. */}
        <div class="s-about-7-top">
          <div class="s-about-7-story">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
            {about.paragraphs.map((paragraph, index) => (
              <p class="s-about-7-paragraph" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
          <div class="s-about-7-figure">
            <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} class="s-about-7-photo" />
          </div>
        </div>
        {team.length > 0 ? (
          // One ruled row a person. The list gives the order; the number is drawn, and says nothing.
          <ol class="s-about-7-list">
            {team.map((person, index) => {
              const bio = shown(person.bio);
              return (
                <li class="s-about-7-person" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                  <span class="s-about-7-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <div class="s-about-7-who">
                    <h3 class="s-about-7-name">{person.name}</h3>
                    {shown(person.role) ? <p class="s-about-7-role">{person.role}</p> : null}
                  </div>
                  {bio ? (
                    <p class="s-about-7-bio" {...isSample(ctx, section.id, 'team.' + index + '.bio', bio)}>
                      {bio}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
        {quote ? (
          // A client's sentence. Who said it is a fact, so it is asked for before it is drawn.
          <figure class="s-about-7-quote">
            <blockquote class="s-about-7-quote-text" {...isSample(ctx, section.id, 'pullQuote.text', quote)}>
              {quote}
            </blockquote>
            {attribution ? <figcaption class="s-about-7-quote-attribution">{attribution}</figcaption> : null}
          </figure>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
