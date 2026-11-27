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

type Entry = { item: OfferItem; index: number };

/** The items under each category heading, in the order the client listed them. Items with no category come first, under no heading. */
function groupsOf(items: OfferItem[]): { name: string | undefined; entries: Entry[] }[] {
  const loose: Entry[] = [];
  const named = new Map<string, Entry[]>();
  items.forEach((item, index) => {
    // A category that is blank counts as none (E.4).
    const name = shown(item.group);
    if (name === undefined) loose.push({ item, index });
    else named.set(name, [...(named.get(name) ?? []), { item, index }]);
  });
  return [
    ...(loose.length > 0 ? [{ name: undefined, entries: loose }] : []),
    ...[...named].map(([name, entries]): { name: string; entries: Entry[] } => ({ name, entries })),
  ];
}

export default function Offers3({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  // One row at most is marked, the first the client asked for.
  const marked = items.findIndex((item) => item.highlighted);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-3-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        <div class="s-offers-3-menu">
          {groupsOf(items).map((group, at) => (
            <div class="s-offers-3-group" key={group.name ?? ''}>
              {group.name ? <h3 class="s-offers-3-group-name">{group.name}</h3> : null}
              <dl class="s-offers-3-list">
                {group.entries.map(({ item, index }) => {
                  const description = shown(item.description);
                  const tags = item.tags ?? [];
                  const price = item.price ? priceText(item.price) : undefined;
                  return (
                    <div class={`s-offers-3-row${index === marked ? ' s-offers-3-marked' : ''}`} key={index}>
                      <dt class="s-offers-3-name">
                        <span class="s-offers-3-word">{item.name}</span>
                        {price ? <span class="s-offers-3-leader" aria-hidden="true"></span> : null}
                        {price ? <span class="s-offers-3-price">{price}</span> : null}
                      </dt>
                  {description ? (
                    <dd class="s-offers-3-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
                      {description}
                    </dd>
                  ) : null}
                  {tags.length > 0 ? (
                    <dd class="s-offers-3-tags">
                      {tags.map((tag, which) => (
                        <span class="s-offers-3-tag" key={which}>{tag}</span>
                      ))}
                    </dd>
                  ) : null}
                    </div>
                  );
                })}
              </dl>
            </div>
          ))}
        </div>
        {footnote || offers.cta ? (
          <div class="s-offers-3-foot">
            {footnote ? (
              <p class="s-offers-3-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
