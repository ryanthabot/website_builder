import { Container, Icon, Photo, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About3({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  const badges = about.badges ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-3-grid">
        <div class="s-about-3-media" data-reveal="">
          <Photo ctx={ctx} photo={about.photo} slot={meta.slots[0]} />
        </div>
        <div class="s-about-3-head" data-reveal="">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        </div>
        <div class="s-about-3-story" data-reveal="">
          {paragraphs.map((paragraph, index) => (
            <p class="s-about-3-para" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
              {paragraph}
            </p>
          ))}
        </div>
        {badges.length > 0 ? (
          <ul class="s-about-3-badges" data-reveal="">
            {badges.map((badge, index) => (
              <li class="s-about-3-badge" key={index}>
                <Icon name="badge-check" />
                <span>{badge}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
