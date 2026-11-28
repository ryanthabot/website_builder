import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import { SECTION_NAMES, type LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many cards stand in the row. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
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

/** What a row of the section is called, in the words a screen reader gives its arrows: "Previous offers". */
const items = SECTION_NAMES.offers.toLowerCase();

export default function Offers10({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const list = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One card at most is marked, the first the client asked to highlight.
  const marked = list.findIndex((item) => item.highlighted);
  const card = (item: OfferItem, index: number) => {
    const description = shown(item.description);
    const price = item.price ? priceText(item.price) : undefined;
    return (
      <li class={`s-offers-10-card${index === marked ? ' s-offers-10-marked' : ''}`} data-carousel-item="" key={index}>
        <Photo ctx={ctx} photo={item.photo} slot={meta.slots[0]} class="s-offers-10-photo" />
        <div class="s-offers-10-body">
          <h3 class="s-offers-10-name">{item.name}</h3>
          {description ? (
            <p class="s-offers-10-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
              {description}
            </p>
          ) : null}
          {/* The one thing the highlight colour marks in this layout: the price of the item the client asked to highlight. */}
          {price ? (
            <p class="s-offers-10-price">
              <span class="s-offers-10-amount">{price}</span>
            </p>
          ) : null}
        </div>
      </li>
    );
  };
  const rest = list.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-10-inner">
        {/* The row and its arrows are one carousel, as the shared interaction reads it (F.2). With no script the row
            scrolls by itself, so every card can be reached. */}
        <div class="s-offers-10-carousel" data-carousel="">
          <div class="s-offers-10-head">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
            <div class="s-offers-10-arrows">
              <button type="button" class="s-offers-10-arrow" data-carousel-prev="" aria-label={`Previous ${items}`}>
                <Icon name="chevron-left" class="s-offers-10-arrow-icon" />
              </button>
              <button type="button" class="s-offers-10-arrow" data-carousel-next="" aria-label={`Next ${items}`}>
                <Icon name="chevron-right" class="s-offers-10-arrow-icon" />
              </button>
            </div>
          </div>
          <ul class="s-offers-10-track" data-carousel-track="" role="list" tabindex={0} aria-label={SECTION_NAMES.offers}>
            {list.slice(0, OPEN).map(card)}
          </ul>
        </div>
        {rest.length > 0 ? (
          <details class="s-offers-10-more">
            <summary class="s-offers-10-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-10-icon" />
            </summary>
            <ul class="s-offers-10-rest">{rest.map((item, at) => card(item, at + OPEN))}</ul>
          </details>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-10-foot">
            {footnote ? (
              <p class="s-offers-10-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
