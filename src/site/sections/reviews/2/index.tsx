import { Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

/** How many cards stand in the row. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

export default function Reviews2({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const rest = list.slice(OPEN);
  const words = (review: ReviewsContent['reviews'][number], index: number) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <p class="s-reviews-2-who" key={index}>
        <span class="s-reviews-2-name">{review.name}</span>
        {context ? <span class="s-reviews-2-context">{context}</span> : null}
        {date ? <span class="s-reviews-2-date">{date}</span> : null}
      </p>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-2-inner">
        {/* The row and its arrows are one carousel, as the shared interaction reads it (F.2). With no script the row scrolls by itself. */}
        <div class="s-reviews-2-carousel" data-carousel="">
          <div class="s-reviews-2-head">
            {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
            <div class="s-reviews-2-arrows">
              <button type="button" class="s-reviews-2-arrow" data-carousel-prev="" aria-label="Previous reviews">
                <Icon name="chevron-left" class="s-reviews-2-arrow-icon" />
              </button>
              <button type="button" class="s-reviews-2-arrow" data-carousel-next="" aria-label="Next reviews">
                <Icon name="chevron-right" class="s-reviews-2-arrow-icon" />
              </button>
            </div>
          </div>
          <ul class="s-reviews-2-track" data-carousel-track="" role="list" tabindex={0} aria-label="Reviews">
            {list.slice(0, OPEN).map((review, index) => (
              <li class="s-reviews-2-item" data-carousel-item="" key={index}>
                <div class="s-reviews-2-card">
                  <Icon name="quote" class="s-reviews-2-mark" />
                  <blockquote class="s-reviews-2-quote">
                    <p>{review.quote}</p>
                  </blockquote>
                  {words(review, index)}
                </div>
              </li>
            ))}
          </ul>
        </div>
        {rest.length > 0 ? (
          <details class="s-reviews-2-more">
            <summary class="s-reviews-2-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-reviews-2-more-icon" />
            </summary>
            <ul class="s-reviews-2-rest">
              {rest.map((review, at) => (
                <li key={at}>
                  <blockquote class="s-reviews-2-rest-quote">
                    <p>{review.quote}</p>
                  </blockquote>
                  {words(review, at)}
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
