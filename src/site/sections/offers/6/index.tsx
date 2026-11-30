import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many items stand open: the one in the large plate and five rows. The rest sit behind "Show more" (Appendix L). */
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

/** An item of the list with its number in the whole list, so that a line of its own is marked at its own place. */
interface Row {
  item: OfferItem;
  at: number;
}

export default function Offers6({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // The item on the large plate: the first the client asked to highlight, or the first when none is.
  const asked = items.findIndex((item) => item.highlighted);
  const at = asked === -1 ? 0 : asked;
  const featured = items[at];
  const rest: Row[] = items.map((item, index): Row => ({ item, at: index })).filter((row) => row.at !== at);
  // A row of the list: the name, a line under it in the client's own words, and the price at the end.
  const row = ({ item, at: index }: Row) => {
    const price = item.price ? priceText(item.price) : undefined;
    const line = shown(item.description);
    return (
      <li class="s-offers-6-row" data-reveal="" key={index}>
        <div class="s-offers-6-row-body">
          <h3 class="s-offers-6-row-name">{item.name}</h3>
          {line ? (
            <p class="s-offers-6-row-line" {...isSample(ctx, section.id, `items.${index}.description`, line)}>
              {line}
            </p>
          ) : null}
        </div>
        {price ? <p class="s-offers-6-row-price">{price}</p> : null}
      </li>
    );
  };
  const more = rest.slice(OPEN - 1);
  const line = shown(featured?.description);
  const tags = featured?.tags ?? [];
  const price = featured?.price ? priceText(featured.price) : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-6-inner">
        <div class="s-offers-6-main">
          <div class="s-offers-6-side">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
            {featured ? (
              // The plate: the photograph with no frame around it, and the name, a line and the price under it. When the client asked for
              // this item, a short rule over the name says so: the switch is read for every item.
              <div class={`s-offers-6-card${asked !== -1 ? ' s-offers-6-asked' : ''}`} data-reveal="">
                <Photo ctx={ctx} photo={featured.photo} slot={meta.slots[0]} class="s-offers-6-photo" />
                {/* The name of the plate and its price on one line, as a row of the list: the price is set as every price of the layout is, and a short rule under it is the one thing the highlight colour marks (issue #356). */}
                <div class="s-offers-6-head">
                  <h3 class="s-offers-6-name">{featured.name}</h3>
                  {price ? <p class="s-offers-6-price">{price}</p> : null}
                </div>
                {line ? (
                  <p class="s-offers-6-line" {...isSample(ctx, section.id, `items.${at}.description`, line)}>
                    {line}
                  </p>
                ) : null}
                {tags.length > 0 ? (
                  <ul class="s-offers-6-tags">
                    {tags.map((tag, index) => (
                      <li key={index}>{tag}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
          {rest.length > 0 ? <ul class="s-offers-6-list">{rest.slice(0, OPEN - 1).map(row)}</ul> : null}
        </div>
        {more.length > 0 ? (
          <details class="s-offers-6-more">
            <summary class="s-offers-6-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-6-icon" />
            </summary>
            <ul class="s-offers-6-list s-offers-6-rest">{more.map(row)}</ul>
          </details>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-6-foot">
            {footnote ? (
              <p class="s-offers-6-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
