import { Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About1({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
  const team = about.team ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-1-grid">
        {/*
          Over the tinted block stands what the section is given: the portraits of the team, each over the column of its name, its role and
          its line, which stand in a row under the block (the block is drawn behind a box that holds no text, as the audit of the sweep
          reads it); or, where there is no team, the one portrait of the section. A person with no photo keeps the marked placeholder, for
          the owner to fill.
        */}
        <div class="s-about-1-media" data-reveal="">
          <div class="s-about-1-frame">
            {team.length > 0 ? (
              <ul class="s-about-1-team">
                {team.map((person, index) => (
                  <li class="s-about-1-person" key={index}>
                    <Photo ctx={ctx} photo={person.photo} slot={meta.slots[0]} class="s-about-1-portrait" />
                  </li>
                ))}
              </ul>
            ) : (
              <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} />
            )}
          </div>
          {team.length > 0 ? (
            <ul class="s-about-1-people">
              {team.map((person, index) => {
                const role = shown(person.role);
                const bio = shown(person.bio);
                return (
                  <li class="s-about-1-person" key={index}>
                    <h3 class="s-about-1-name">{person.name}</h3>
                    {role ? <p class="s-about-1-role">{role}</p> : null}
                    {bio ? (
                      <p class="s-about-1-bio" {...isSample(ctx, section.id, `team.${index}.bio`, bio)}>
                        {bio}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        <div class="s-about-1-text" data-reveal="">
          {/* With a team, the portrait of the section is a small round mark over the heading, so every photograph the section holds is drawn. */}
          {team.length > 0 ? <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} class="s-about-1-seal" /> : null}
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-1-story">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-1-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
          {/* The one line a client said, pulled out of the story and set large. Who said it stands under it, when the client wrote it. */}
          {quote ? (
            <figure class="s-about-1-quote">
              <Icon name="quote" class="s-about-1-mark" />
              <blockquote class="s-about-1-said">
                <p class="s-about-1-quote-text" {...isSample(ctx, section.id, 'pullQuote.text', quote)}>
                  {quote}
                </p>
              </blockquote>
              {source ? <figcaption class="s-about-1-source">{source}</figcaption> : null}
            </figure>
          ) : null}
          {figures.length > 0 ? (
            <ul class="s-about-1-figures">
              {figures.map((figure, index) => (
                <li class="ui-figure" key={index}>
                  <span class="ui-figure-value">{figure.value}</span>
                  <span class="ui-figure-label" {...isSample(ctx, section.id, 'figures.' + index + '.label', figure.label)}>
                    {figure.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
