import { Container, Photo, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About6({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  return (
    <Section section={section} meta={meta}>
      {/* The photo runs from one edge of the page to the other. No word stands on it: the card below is solid, and it
          overlaps the lower corner of the photo. */}
      <div class="s-about-6-band">
        <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} class="s-about-6-photo" />
        <Container class="s-about-6-over">
          <div class="ui-card s-about-6-card" data-reveal="">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
            <div class="s-about-6-story">
              {paragraphs.map((paragraph, index) => (
                <p class="s-about-6-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </Container>
      </div>
    </Section>
  );
}

export { meta };
