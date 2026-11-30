import { Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About4({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const values = about.values ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const quote = shown(about.pullQuote?.text);
  const source = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-4-grid">
        <div class="s-about-4-story" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-4-paragraphs">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-4-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
          {/* A client's line, as a quotation under the story: set in the display face, in a block of the tint colour, with who said it under it. */}
          {quote ? (
            <figure class="s-about-4-quote" data-reveal="">
              <blockquote class="s-about-4-said">
                <p class="s-about-4-quote-text" {...isSample(ctx, section.id, 'pullQuote.text', quote)}>
                  {quote}
                </p>
              </blockquote>
              {source ? <figcaption class="s-about-4-source">{source}</figcaption> : null}
            </figure>
          ) : null}
        </div>
        {values.length > 0 ? (
          <ul class="s-about-4-values">
            {values.map((value, index) => {
              // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
              const text = shown(value.text);
              return (
                <li class="s-about-4-value" key={index} data-reveal={index < 4 ? '' : undefined}>
                  <span class="s-about-4-tile">
                    <Icon name="check" />
                  </span>
                  <h3 class="s-about-4-title" {...isSample(ctx, section.id, 'values.' + index + '.title', value.title)}>
                    {value.title}
                  </h3>
                  {text ? (
                    <p class="s-about-4-text" {...isSample(ctx, section.id, 'values.' + index + '.text', text)}>
                      {text}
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
