import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, OfferItem, Price } from '../../../spec/content';
import { meta } from './meta';

/** How many lines stand open. The rest sit behind "Show more", in a box a visitor opens and closes (Appendix L). */
const OPEN = 6;

/**
 * The icon of every line. An offer carries no icon of its own, so each line draws the same one: a tick says the
 * business does this, and nothing more. It is decoration, and is hidden from assistive technology.
 */
const ICON = 'check';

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

export default function Offers4({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // The large line is the item the client asked to highlight, the first of them; the first item when none is.
  const large = items.findIndex((item) => item.highlighted);
  const line = (item: OfferItem, index: number) => {
    const description = shown(item.description);
    const price = item.price ? priceText(item.price) : undefined;
    const isLarge = index === large;
    return (
      <li
        class={`s-offers-4-tile${isLarge ? ' s-offers-4-marked' : ''}${isLarge ? ' s-offers-4-large' : ''}`}
        key={index}
      >
        <span class="s-offers-4-icon">
          <Icon name={ICON} />
        </span>
        <div class="s-offers-4-text">
          <h3 class="s-offers-4-name">{item.name}</h3>
          {description ? (
            <p class="s-offers-4-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
              {description}
            </p>
          ) : null}
        </div>
        {price ? <p class="s-offers-4-price">{price}</p> : null}
      </li>
    );
  };
  const rest = items.slice(OPEN);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-4-inner">
        <div class="s-offers-4-top">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
          {footnote || offers.cta ? (
            <div class="s-offers-4-aside">
              {footnote ? (
                <p class="s-offers-4-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
                  {footnote}
                </p>
              ) : null}
              {offers.cta ? <Button href={address(ctx, offers.cta.target)}>{offers.cta.label}</Button> : null}
            </div>
          ) : null}
        </div>
        <ul class="s-offers-4-grid">{items.slice(0, OPEN).map(line)}</ul>
        {rest.length > 0 ? (
          <details class="s-offers-4-more">
            <summary class="s-offers-4-toggle">
              <span>Show more</span>
              <Icon name="plus" class="s-offers-4-plus" />
            </summary>
            <ul class="s-offers-4-grid s-offers-4-rest">{rest.map((item, at) => line(item, at + OPEN))}</ul>
          </details>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
