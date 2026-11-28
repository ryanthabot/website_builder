import { Card, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews1({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-1-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        <ul class="s-reviews-1-grid">
          {list.map((review, index) => {
            const context = shown(review.context);
            const date = shown(review.date);
            return (
              <li key={index}>
                <Card class="s-reviews-1-card">
                  <Icon name="quote" class="s-reviews-1-mark" />
                  <blockquote class="s-reviews-1-quote">
                    <p>{review.quote}</p>
                  </blockquote>
                  <p class="s-reviews-1-who">
                    <span class="s-reviews-1-name">{review.name}</span>
                    {context ? <span class="s-reviews-1-context">{context}</span> : null}
                    {date ? <span class="s-reviews-1-date">{date}</span> : null}
                  </p>
                </Card>
              </li>
            );
          })}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
