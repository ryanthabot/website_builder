import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many cells stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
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

export default function Offers7({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One cell at most is marked, the first the client asked to highlight.
  const marked = items.findIndex((item) => item.highlighted);
  // The first item stands large: the rest are small cells under it. A short line of each is drawn where it is given.
  const [first, ...others] = items;
  const shownItems = others.slice(0, OPEN - 1);
  const rest = others.slice(OPEN - 1);
  const price = (item: OfferItem, index: number, large: boolean) => {
    const text = item.price ? priceText(item.price) : undefined;
    if (!text) return null;
    return (
      <p class={`s-offers-7-price${large ? ' s-offers-7-price-large' : ''}`}>
        {/* The one thing the highlight colour marks in this layout: the price of the item the client asked to highlight. */}
        <span class={`s-offers-7-amount${index === marked ? ' s-offers-7-marked' : ''}`}>{text}</span>
      </p>
    );
  };
  const cell = (item: OfferItem, index: number) => {
    const line = shown(item.description);
    return (
      <li class="s-offers-7-cell" data-reveal="" key={index}>
        <Photo ctx={ctx} photo={item.photo} slot={meta.slots[0]} class="s-offers-7-photo" />
        <div class="s-offers-7-body">
          <h3 class="s-offers-7-name">{item.name}</h3>
          {line ? (
            <p class="s-offers-7-line" {...isSample(ctx, section.id, `items.${index}.description`, line)}>
              {line}
            </p>
          ) : null}
          {price(item, index, false)}
        </div>
      </li>
    );
  };
  const line = first ? shown(first.description) : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-7-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        {first ? (
          <>
            {/* The large cell: its photograph at the start and its words beside it, from 640px. On a phone the photograph stands over the words. */}
            <div class="s-offers-7-lead" data-reveal="">
              <Photo ctx={ctx} photo={first.photo} slot={meta.slots[0]} class="s-offers-7-photo s-offers-7-photo-large" />
              <div class="s-offers-7-lead-body">
                <h3 class="s-offers-7-name s-offers-7-name-large">{first.name}</h3>
                {line ? (
                  <p class="s-offers-7-line s-offers-7-line-large" {...isSample(ctx, section.id, 'items.0.description', line)}>
                    {line}
                  </p>
                ) : null}
                {price(first, 0, true)}
              </div>
            </div>
            {shownItems.length > 0 ? <ul class="s-offers-7-grid">{shownItems.map((item, at) => cell(item, at + 1))}</ul> : null}
            {rest.length > 0 ? (
              <details class="s-offers-7-more">
                <summary class="s-offers-7-toggle">
                  <span>Show more</span>
                  <Icon name="plus" class="s-offers-7-icon" />
                </summary>
                <ul class="s-offers-7-grid s-offers-7-rest">{rest.map((item, at) => cell(item, at + OPEN))}</ul>
              </details>
            ) : null}
          </>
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
