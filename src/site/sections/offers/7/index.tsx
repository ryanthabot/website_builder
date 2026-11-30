import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many cells stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

/** How the large cell's photograph is sized, from the width where it takes two columns of three: the browser chooses its file by it. */
const LARGE_SIZES = '(min-width: 640px) 62vw, 92vw';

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

export default function Offers7({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One cell at most is marked, the first the client asked to highlight.
  const marked = items.findIndex((item) => item.highlighted);
  // The marked cell is the large one where enough items stand to close around it: three at least, and the marked one the first or the second.
  const large = (index: number): boolean => index === marked && index < 2 && items.length >= 3;
  const cell = (item: OfferItem, index: number) => {
    const price = item.price ? priceText(item.price) : undefined;
    return (
      <li class={`s-offers-7-cell${index === marked ? ' s-offers-7-marked' : ''}`} data-reveal="" key={index}>
        {/* The photograph of the large cell is asked for at the width it is drawn, from 640px: the square of the kit's shape, at its widest file. */}
        <Photo ctx={ctx} photo={item.photo} slot={meta.slots[0]} sizes={large(index) ? LARGE_SIZES : undefined} class="s-offers-7-photo" />
        <h3 class="s-offers-7-name">{item.name}</h3>
        {/* The one thing the highlight colour marks in this layout: the price of the item the client asked to highlight. */}
        {price ? (
          <p class="s-offers-7-price">
            <span class="s-offers-7-amount">{price}</span>
          </p>
        ) : null}
      </li>
    );
  };
  const rest = items.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-7-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <ul class="s-offers-7-grid">{items.slice(0, OPEN).map(cell)}</ul>
        {rest.length > 0 ? (
          <details class="s-offers-7-more">
            <summary class="s-offers-7-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-7-icon" />
            </summary>
            <ul class="s-offers-7-grid s-offers-7-rest">{rest.map((item, at) => cell(item, at + OPEN))}</ul>
          </details>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-7-foot">
            {footnote ? (
              <p class="s-offers-7-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
