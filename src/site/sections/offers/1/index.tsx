import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many cards stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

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

export default function Offers1({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One card at most is marked, the first the client asked for.
  const marked = items.findIndex((item) => item.highlighted);
  const card = (item: OfferItem, index: number) => {
    const description = shown(item.description);
    const tags = item.tags ?? [];
    const price = item.price ? priceText(item.price) : undefined;
    return (
      <li class="s-offers-1-card" data-reveal={index < OPEN ? '' : undefined} key={index}>
        <Photo ctx={ctx} photo={item.photo} slot={meta.slots[0]} class="s-offers-1-photo" />
        <div class="s-offers-1-body">
          <h3 class="s-offers-1-name">{item.name}</h3>
          {description ? (
            <p class="s-offers-1-text" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
              {description}
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul class="s-offers-1-tags">
              {tags.map((tag, at) => (
                <li key={at}>{tag}</li>
              ))}
            </ul>
          ) : null}
          {price ? (
            <p class={`s-offers-1-price${index === marked ? ' s-offers-1-marked' : ''}`}>
              <span class="s-offers-1-amount">{price}</span>
            </p>
          ) : null}
        </div>
      </li>
    );
  };
  const rest = items.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-1-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <ul class="s-offers-1-grid">{items.slice(0, OPEN).map(card)}</ul>
        {rest.length > 0 ? (
          <details class="s-offers-1-more">
            <summary class="s-offers-1-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-1-icon" />
            </summary>
            <ul class="s-offers-1-grid s-offers-1-rest">{rest.map((item, at) => card(item, at + OPEN))}</ul>
          </details>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-1-foot">
            {footnote ? (
              <p class="s-offers-1-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
