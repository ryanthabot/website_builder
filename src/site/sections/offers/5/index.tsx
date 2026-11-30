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

/** The items under each category, in the order the client listed them. Items with no category come first, under no heading. */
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

export default function Offers5({ section, content, ctx }: LayoutProps) {
  const offers = content as ContentOf<'offers'>;
  const items = offers.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const footnote = shown(offers.footnote);
  const groups = groupsOf(items);
  const loose = groups.find((group) => group.name === undefined);
  const named = groups.filter((group) => group.name !== undefined);
  // One row at most is marked, the first the client asked to highlight.
  const marked = items.findIndex((item) => item.highlighted);
  const row = ({ item, index }: Entry) => {
    const description = shown(item.description);
    // The first tag of an item stands first, in tabular numerals: the hour of a class, the number of a session. The rest follow the name.
    const [when, ...tags] = item.tags ?? [];
    const price = item.price ? priceText(item.price) : undefined;
    const first = shown(when);
    return (
      <li class="s-offers-5-item" key={index}>
        {first ? <p class="s-offers-5-when">{first}</p> : null}
        <p class="s-offers-5-name">{item.name}</p>
        {price ? (
          <p class={`s-offers-5-price${index === marked ? ' s-offers-5-marked' : ''}`}>
            <span class="s-offers-5-amount">{price}</span>
          </p>
        ) : null}
        {tags.length > 0 ? (
          <ul class="s-offers-5-tags">
            {tags.map((tag, at) => (
              <li key={at}>{tag}</li>
            ))}
          </ul>
        ) : null}
        {description ? (
          <p class="s-offers-5-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
            {description}
          </p>
        ) : null}
      </li>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-offers-5-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
        {/* The items with no category stand in a list, in the order the client listed them. */}
        {loose ? <ul class="s-offers-5-list s-offers-5-loose">{loose.entries.map(row)}</ul> : null}
        {/*
          The categories side by side, one column each, in the order the client listed them: the days of a week, each with its
          rows under its name. From 880px the columns share the width of the page. On a phone they stand in a row that
          scrolls sideways inside itself, one day at a time, so the page itself stays short and never scrolls sideways.
        */}
        {named.length > 0 ? (
          <div class="s-offers-5-week" tabindex="0" role="region" aria-label={offers.heading}>
            {named.map((group) => (
              <div class="s-offers-5-day" key={group.name}>
                <h3 class="s-offers-5-day-name">{group.name}</h3>
                <ul class="s-offers-5-list">{group.entries.map(row)}</ul>
              </div>
            ))}
          </div>
        ) : null}
        {footnote || offers.cta ? (
          <div class="s-offers-5-foot">
            {footnote ? (
              <p class="s-offers-5-note" {...isSample(ctx, section.id, 'footnote', footnote)}>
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
