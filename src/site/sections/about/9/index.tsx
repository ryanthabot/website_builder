import { Container, Photo, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About9({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-9-grid">
        <div class="s-about-9-story" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-9-paragraphs">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-9-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
        </div>
        <div class="s-about-9-media" data-reveal="">
          {/* The frame is an element of its own around the portrait: nothing is drawn over the photograph. */}
          <div class="s-about-9-frame">
            <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} />
          </div>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
