import { Container, Photo, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About8({ section, content, ctx, site }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-8">
        <div class="s-about-8-note" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
          <div class="s-about-8-story">
            {paragraphs.map((paragraph, index) => (
              <p class="s-about-8-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                {paragraph}
              </p>
            ))}
          </div>
          {/* The line under a note is signed with the one name every site has: the business name. The content holds no
              name of an owner of its own, and a layout never guesses one. */}
          <div class="s-about-8-sign">
            <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} class="s-about-8-portrait" />
            <p class="s-about-8-name">{site.businessName}</p>
          </div>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
