import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/**
 * A price as the kit writes it (01-design-system.md, "The estimate panel"): a range runs from the lowest to the highest
 * with "to", a starting price says "From", and one priced by quote shows the kit's own line, never a number.
 */
function priceText(price: Price): string {
  if (price.kind === 'fixed') return price.amount;
  if (price.kind === 'range') return `${price.low} to ${price.high}`;
  if (price.kind === 'from') return `From ${price.amount}`;
  return 'Free quote';
}

export default function Offers2({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One row at most is marked, the first the client asked for.
  const marked = items.findIndex((item) => item.highlighted);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-2-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <ol class="s-offers-2-list">
          {items.map((item: OfferItem, index) => {
            const description = shown(item.description);
            const tags = item.tags ?? [];
            const price = item.price ? priceText(item.price) : undefined;
            return (
              <li class={`s-offers-2-row${index === marked ? ' s-offers-2-marked' : ''}`} key={index}>
                <span class="s-offers-2-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div class="s-offers-2-text">
                  <h3 class="s-offers-2-name">{item.name}</h3>
                  {description ? (
                    <p class="s-offers-2-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
                      {description}
                    </p>
                  ) : null}
                  {tags.length > 0 ? (
                    <ul class="s-offers-2-tags">
                      {tags.map((tag, at) => (
                        <li key={at}>{tag}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {price ? <p class="s-offers-2-price">{price}</p> : null}
              </li>
            );
          })}
        </ol>
        {footnote || offers.cta ? (
          <div class="s-offers-2-foot">
            {footnote ? (
              <p class="s-offers-2-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
                {footnote}
              </p>
            ) : null}
            {offers.cta ? <Button href={address(ctx, offers.cta.target)}>{offers.cta.label}</Button> : null}
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
