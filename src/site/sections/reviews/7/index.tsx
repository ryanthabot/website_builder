import { Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews7({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <figcaption class="s-reviews-7-who">
        <span class="s-reviews-7-name">{review.name}</span>
        {context ? <span class="s-reviews-7-context">{context}</span> : null}
        {date ? <span class="s-reviews-7-date">{date}</span> : null}
      </figcaption>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-7-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        <ul class="s-reviews-7-grid">
          {list.map((review, index) => (
            <li key={index}>
              <figure class="s-reviews-7-item">
                <Icon name="quote" class="s-reviews-7-mark" />
                <blockquote class="s-reviews-7-quote">
                  <p>{review.quote}</p>
                </blockquote>
                {who(review)}
              </figure>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
