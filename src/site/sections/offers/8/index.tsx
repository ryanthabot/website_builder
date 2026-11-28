import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many rows stand open (Appendix L: "up to five items"). The rest sit behind "Show more", in a box a visitor opens and closes. */
const OPEN = 5;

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

export default function Offers8({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One row at most is marked, the first the client asked to highlight.
  const marked = items.findIndex((item) => item.highlighted);
  const row = (item: OfferItem, index: number) => {
    const description = shown(item.description);
    const tags = item.tags ?? [];
    const price = item.price ? priceText(item.price) : undefined;
    return (
      <li class={`s-offers-8-row${index === marked ? ' s-offers-8-marked' : ''}`} data-reveal={index < OPEN ? '' : undefined} key={index}>
        <Photo ctx={ctx} photo={item.photo} slot={meta.slots[0]} class="s-offers-8-photo" />
        <div class="s-offers-8-text">
          {/* The one thing the highlight colour marks in this layout: the name of the item the client asked to highlight. */}
          <h3 class="s-offers-8-name">
            <span class="s-offers-8-word">{item.name}</span>
          </h3>
          {description ? (
            <p class="s-offers-8-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
              {description}
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul class="s-offers-8-tags">
              {tags.map((tag, at) => (
                <li key={at}>{tag}</li>
              ))}
            </ul>
          ) : null}
          {price ? <p class="s-offers-8-price">{price}</p> : null}
        </div>
      </li>
    );
  };
  const rest = items.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-8-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <ul class="s-offers-8-list">{items.slice(0, OPEN).map(row)}</ul>
        {rest.length > 0 ? (
          <details class="s-offers-8-more">
            <summary class="s-offers-8-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-8-icon" />
            </summary>
            <ul class="s-offers-8-list s-offers-8-rest">{rest.map((item, at) => row(item, at + OPEN))}</ul>
          </details>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-8-foot">
            {footnote ? (
              <p class="s-offers-8-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
