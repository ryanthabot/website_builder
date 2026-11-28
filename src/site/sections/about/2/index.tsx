import { Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About2({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  // The first paragraph opens the story. The rest run on, in columns from 880px.
  const lead = paragraphs[0];
  const rest = paragraphs.slice(1);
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
        {quote ? (
          <figure class="s-about-2-quote" data-reveal="">
            <Icon name="quote" class="s-about-2-mark" />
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
