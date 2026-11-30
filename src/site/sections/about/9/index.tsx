import { Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About9({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
  const team = about.team ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  // The name the owner signs with (issue #356): asked for in the same way, and drawn only where the wording holds one.
  const owner = shown(about.ownerName);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-9-inner">
        <div class="s-about-9-story" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-9-paragraphs">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-9-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
          {/* The story is signed under its last paragraph with the name the owner signs with, where the wording holds one. */}
          {owner ? <p class="s-about-9-signature">{owner}</p> : null}
          {figures.length > 0 ? (
            <ul class="s-about-9-figures">
              {figures.map((figure, index) => (
                <li class="ui-figure" key={index}>
                  <span class="ui-figure-value">{figure.value}</span>
                  <span class="ui-figure-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                    {figure.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {/* One line from a client, at the end of the story. */}
          {quote ? (
            <blockquote class="s-about-9-quote">
              <Icon name="quote" class="s-about-9-quote-mark" />
              <p class="s-about-9-quote-text" {...isSample(ctx, section.id, 'pullQuote.text', quote)}>
                {quote}
              </p>
              {source ? <footer class="s-about-9-quote-source">{source}</footer> : null}
            </blockquote>
          ) : null}
        </div>
        <div class="s-about-9-media" data-reveal="">
          {/* The frame is an element of its own around the portrait: nothing is drawn over the photograph. */}
          <div class="s-about-9-frame">
            <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} />
          </div>
        </div>
        {/* The people, each with the number of the place they take. */}
        {team.length > 0 ? (
          <ol class="s-about-9-team" data-reveal="">
            {team.map((person, index) => {
              const role = shown(person.role);
              const bio = shown(person.bio);
              return (
                <li class="s-about-9-person" key={index}>
                  {/* The number is drawn, and says nothing: the list gives the order. */}
                  <span class="s-about-9-number" aria-hidden="true">{index + 1}</span>
                  <h3 class="s-about-9-name">{person.name}</h3>
                  {role ? <p class="s-about-9-role">{role}</p> : null}
                  {bio ? (
                    <p class="s-about-9-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
                      {bio}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
