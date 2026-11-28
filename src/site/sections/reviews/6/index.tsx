import { Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews6({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const platform = shown(reviews.source?.platform);
  const url = shown(reviews.source?.url);
  const rating = shown(reviews.source?.rating);
  const source = rating || platform;
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      <figcaption class="s-reviews-6-who">
        <span class="s-reviews-6-name">{review.name}</span>
        {context ? <span class="s-reviews-6-context">{context}</span> : null}
        {date ? <span class="s-reviews-6-date">{date}</span> : null}
      </figcaption>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-6-inner">
        {/* The side holds the heading and the source. With neither there is no side, and the list takes the whole width. */}
        {heading || source ? (
          <div class="s-reviews-6-side">
            {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
            {source ? (
              <p class="s-reviews-6-source">
                {rating ? (
                  <span class="s-reviews-6-score">
                    <Icon name="star" class="s-reviews-6-star" />
                    <span class="s-reviews-6-rating">{rating}</span>
                  </span>
                ) : null}
                {platform ? (
                  url ? (
                    <a class="s-reviews-6-platform" href={url}>
                      {platform}
                    </a>
                  ) : (
                    <span class="s-reviews-6-platform">{platform}</span>
                  )
                ) : null}
              </p>
            ) : null}
          </div>
        ) : null}
        {/* A list: each review stands behind a rule of its own at the start side. */}
        <ul class="s-reviews-6-list">
          {list.map((review, index) => (
            <li key={index}>
              <figure class="s-reviews-6-item">
                <blockquote class="s-reviews-6-quote">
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
