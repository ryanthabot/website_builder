import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many items stand open: the one shown large and five rows. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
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
  // One item at most is marked, the first the client asked for. It is the one shown large; with none marked, the first is.
  const marked = items.findIndex((item) => item.highlighted);
  const leadAt = items.length > 0 ? (marked >= 0 ? marked : 0) : -1;
  const lead = leadAt >= 0 ? items[leadAt] : undefined;
  const rest = items.filter((_, at) => at !== leadAt);
  const tagsOf = (item: OfferItem, at: number, classOf: string) => {
    const tags = item.tags ?? [];
    return tags.length > 0 ? (
      <ul class={classOf}>
        {tags.map((tag, index) => (
          <li key={index}>{tag}</li>
        ))}
      </ul>
    ) : null;
  };
  // A row of the list: the name, a line and the price, with a hairline over each. A row without a price still stands.
  const row = (item: OfferItem, at: number) => {
    const description = shown(item.description);
    const price = item.price ? priceText(item.price) : undefined;
    // The list is read by its place in the wording, which is the item's own: the large one left a gap in the rows.
    const index = items.indexOf(item);
    return (
      <li class="s-offers-1-row" key={at}>
        <div class="s-offers-1-row-text">
          <h3 class="s-offers-1-row-name">{item.name}</h3>
          {description ? (
            <p class="s-offers-1-row-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
              {description}
            </p>
          ) : null}
          {tagsOf(item, index, 's-offers-1-row-tags')}
        </div>
        {price ? <p class="s-offers-1-row-price">{price}</p> : null}
      </li>
    );
  };
  const shownItems = rest.slice(0, OPEN - 1);
  const more = rest.slice(OPEN - 1);
  const leadDescription = lead ? shown(lead.description) : undefined;
  const leadPrice = lead && lead.price ? priceText(lead.price) : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-1-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <div class={`s-offers-1-board${lead ? '' : ' s-offers-1-no-lead'}`}>
          {lead ? (
            <div class="s-offers-1-lead" data-reveal="">
              <Photo ctx={ctx} photo={lead.photo} slot={meta.slots[0]} class="s-offers-1-photo" />
              <div class="s-offers-1-body">
                <h3 class="s-offers-1-name">{lead.name}</h3>
                {leadDescription ? (
                  <p class="s-offers-1-text" {...isSample(ctx, section.id, `items.${leadAt}.description`, leadDescription)}>
                    {leadDescription}
                  </p>
                ) : null}
                {tagsOf(lead, leadAt, 's-offers-1-tags')}
                {leadPrice ? (
                  <p class="s-offers-1-price">
                    {/* The one thing the highlight colour marks in this layout: the price of the item the client asked to highlight. */}
                    {marked === leadAt ? <span class="s-offers-1-marked">{leadPrice}</span> : <span class="s-offers-1-amount">{leadPrice}</span>}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          {shownItems.length > 0 ? (
            <ul class={`s-offers-1-rows${lead ? '' : ' s-offers-1-rows-alone'}`}>
              {shownItems.map(row)}
            </ul>
          ) : null}
        </div>
        {more.length > 0 ? (
          <details class="s-offers-1-more">
            <summary class="s-offers-1-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-1-icon" />
            </summary>
            <ul class="s-offers-1-rows s-offers-1-rest">{more.map(row)}</ul>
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
