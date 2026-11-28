import { Card, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews4({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <p class="s-reviews-4-who">
        <span class="s-reviews-4-name">{review.name}</span>
        {context ? <span class="s-reviews-4-context">{context}</span> : null}
        {date ? <span class="s-reviews-4-date">{date}</span> : null}
      </p>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-4-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* The cards flow down the columns, a tall one and a short one by turns. */}
        <div class="s-reviews-4-cols">
          {list.map((review, index) => (
            <Card class={index % 2 === 0 ? 's-reviews-4-card s-reviews-4-tall' : 's-reviews-4-card s-reviews-4-short'} key={index}>
              <Icon name="quote" class="s-reviews-4-mark" />
              <blockquote class="s-reviews-4-quote">
                <p>{review.quote}</p>
              </blockquote>
              {who(review)}
            </Card>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
