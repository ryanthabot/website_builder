import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, Price } from '../../../spec/content';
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

export default function Offers9({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One row at most is marked, the first the client asked to highlight.
  const marked = items.findIndex((item) => item.highlighted);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-9-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        {/* The table is wider than a phone, and the box it sits in scrolls sideways. The box takes the keyboard's
            focus, and is named by the heading of the section. */}
        <div class="s-offers-9-scroll" role="region" aria-labelledby={`${section.id}-heading`} tabindex={0}>
          <table class="s-offers-9-table">
            <tbody>
              {items.map((item, index) => {
                const description = shown(item.description);
                const price = item.price ? priceText(item.price) : undefined;
                return (
                  <tr class={`s-offers-9-row${index === marked ? ' s-offers-9-marked' : ''}`} key={index}>
                    <th scope="row" class="s-offers-9-name">
                      {item.name}
                    </th>
                    <td class="s-offers-9-line">
                      {description ? (
                        <p {...isSample(ctx, section.id, `items.${index}.description`, description)}>
                          {description}
                        </p>
                      ) : null}
                    </td>
                    <td class="s-offers-9-price">{price}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {footnote || offers.cta ? (
          <div class="s-offers-9-foot">
            {footnote ? (
              <p class="s-offers-9-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
