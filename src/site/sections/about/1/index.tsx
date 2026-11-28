import { Container, Photo, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About1({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const figures = about.figures ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-1-grid">
        <div class="s-about-1-media" data-reveal="">
          <div class="s-about-1-frame">
            <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} />
          </div>
        </div>
        <div class="s-about-1-text" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-1-story">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-1-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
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
