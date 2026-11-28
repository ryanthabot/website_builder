import { Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews9({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <figcaption class="s-reviews-9-who">
        <span class="s-reviews-9-name">{review.name}</span>
        {context ? <span class="s-reviews-9-context">{context}</span> : null}
        {date ? <span class="s-reviews-9-date">{date}</span> : null}
      </figcaption>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-9-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* Plain figures, no card and no mark: in two columns the second column (every other review) stands a little lower. */}
        <div class="s-reviews-9-cols">
          {list.map((review, index) => (
            <figure class={index % 2 === 1 ? 's-reviews-9-item s-reviews-9-low' : 's-reviews-9-item'} key={index}>
              <blockquote class="s-reviews-9-quote">
                <p>{review.quote}</p>
              </blockquote>
              {who(review)}
            </figure>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
