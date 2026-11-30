import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function About9({ section, content, site, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  // The story is signed with the name the owner signs with; where the wording holds none, with the one name every site has (issue #356).
  const signed = shown(about.ownerName) ?? site.businessName;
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
          {/* The signature under the story: an optional text that is blank counts as missing (E.4), so the name of the owner is asked for before it is drawn. */}
          {signed ? <p class="s-about-9-name">{signed}</p> : null}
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
