import { Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews10({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const who = (review: ReviewsContent['reviews'][number], mark: string) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <>
        <span class={`${mark}-name`}>{review.name}</span>
        {context ? <span class={`${mark}-context`}>{context}</span> : null}
        {date ? <span class={`${mark}-date`}>{date}</span> : null}
      </>
    );
  };
  const first = list[0];
  const rest = list.slice(1);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-10-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* The first review is the feature: large, across the width, over a rule. */}
        {first ? (
          <figure class="s-reviews-10-lead">
            <blockquote class="s-reviews-10-quote">
              <p>{first.quote}</p>
            </blockquote>
            <figcaption class="s-reviews-10-who">{who(first, 's-reviews-10')}</figcaption>
          </figure>
        ) : null}
        {rest.length > 0 ? (
          <ul class="s-reviews-10-rest">
            {rest.map((review, index) => (
              <li class="s-reviews-10-item" key={index}>
                <blockquote class="s-reviews-10-small">
                  <p>{review.quote}</p>
                </blockquote>
                <p class="s-reviews-10-by">{who(review, 's-reviews-10-small')}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
