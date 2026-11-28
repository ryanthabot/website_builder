import { Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, ReviewsContent } from '../../../spec/content';
import { meta } from './meta';

export default function Reviews5({ section, content, ctx }: LayoutProps) {
  const reviews = content as ContentOf<'reviews'>;
  const list = reviews.reviews ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(reviews.heading);
  const platform = shown(reviews.source?.platform);
  const url = shown(reviews.source?.url);
  const rating = shown(reviews.source?.rating);
  const who = (review: ReviewsContent['reviews'][number]) => {
    const context = shown(review.context);
    const date = shown(review.date);
    return (
      // A short review carries who wrote it inside the quotation, as its footer.
      <footer class="s-reviews-5-who">
        <span class="s-reviews-5-name">{review.name}</span>
        {context ? <span class="s-reviews-5-context">{context}</span> : null}
        {date ? <span class="s-reviews-5-date">{date}</span> : null}
      </footer>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-reviews-5-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {/* The source stands over the list: the rating with a star, and the platform as a link when the client gave one. */}
        {rating || platform ? (
          <p class="s-reviews-5-source">
            {rating ? (
              <span class="s-reviews-5-score">
                <Icon name="star" class="s-reviews-5-star" />
                <span class="s-reviews-5-rating">{rating}</span>
              </span>
            ) : null}
            {platform ? (
              url ? (
                <a class="s-reviews-5-platform" href={url}>
                  {platform}
                </a>
              ) : (
                <span class="s-reviews-5-platform">{platform}</span>
              )
            ) : null}
          </p>
        ) : null}
        <ul class="s-reviews-5-list">
          {list.map((review, index) => (
            <li class="s-reviews-5-item" key={index}>
              <blockquote class="s-reviews-5-quote">
                <p>{review.quote}</p>
                {who(review)}
              </blockquote>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
