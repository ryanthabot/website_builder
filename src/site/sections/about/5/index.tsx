import { Container, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many moments rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function About5({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-5">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        {paragraphs.length > 0 ? (
          <ol class="s-about-5-line">
            {paragraphs.map((paragraph, index) => (
              <li class="s-about-5-moment" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The dot on the line. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-about-5-dot" aria-hidden="true"></span>
                <p class="s-about-5-text" {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                  {paragraph}
                </p>
              </li>
            ))}
          </ol>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
