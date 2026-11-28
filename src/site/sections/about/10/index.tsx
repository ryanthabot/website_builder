import { Container, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many figures rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function About10({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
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
        <div class="s-about-10-story" data-reveal="">
          {paragraphs.map((paragraph, index) => (
            <p class="s-about-10-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
              {paragraph}
            </p>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
