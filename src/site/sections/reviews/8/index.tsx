import { Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews8({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <p class="s-reviews-8-who">
        <span class="s-reviews-8-name">{review.name}</span>
        {context ? <span class="s-reviews-8-context">{context}</span> : null}
        {date ? <span class="s-reviews-8-date">{date}</span> : null}
      </p>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-8-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* A rule over the first row, and one under each: a hairline between two reviews and never two together. */}
        <ul class="s-reviews-8-rows">
          {list.map((review, index) => (
            <li class="s-reviews-8-row" key={index}>
              <blockquote class="s-reviews-8-quote">
                <p>{review.quote}</p>
              </blockquote>
              {who(review)}
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
