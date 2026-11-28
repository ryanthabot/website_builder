import { Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

/** How many quotations stand in the row. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Reviews3({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const rest = list.slice(OPEN);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <>
        <span class="s-reviews-3-name">{review.name}</span>
        {context ? <span class="s-reviews-3-context">{context}</span> : null}
        {date ? <span class="s-reviews-3-date">{date}</span> : null}
      </>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-3-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* The quotations and their arrows are one carousel, as the shared interaction reads it (F.2). With no script the row scrolls by itself. */}
        <div class="s-reviews-3-carousel" data-carousel="">
          <button type="button" class="s-reviews-3-arrow" data-carousel-prev="" aria-label="Previous review">
            <Icon name="chevron-left" class="s-reviews-3-arrow-icon" />
          </button>
          <div class="s-reviews-3-track" data-carousel-track="" role="group" tabindex={0} aria-label="Reviews">
            {list.slice(0, OPEN).map((review, index) => (
              <figure class="s-reviews-3-slide" data-carousel-item="" key={index}>
                <Icon name="quote" class="s-reviews-3-mark" />
                <blockquote class="s-reviews-3-quote">
                  <p>{review.quote}</p>
                </blockquote>
                <figcaption class="s-reviews-3-who">{who(review)}</figcaption>
              </figure>
            ))}
          </div>
          <button type="button" class="s-reviews-3-arrow" data-carousel-next="" aria-label="Next review">
            <Icon name="chevron-right" class="s-reviews-3-arrow-icon" />
          </button>
        </div>
        {rest.length > 0 ? (
          <details class="s-reviews-3-more">
            <summary class="s-reviews-3-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-reviews-3-more-icon" />
            </summary>
            <ul class="s-reviews-3-rest">
              {rest.map((review, at) => (
                <li key={at}>
                  <blockquote class="s-reviews-3-rest-quote">
                    <p>{review.quote}</p>
                  </blockquote>
                  <p class="s-reviews-3-who">{who(review)}</p>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
