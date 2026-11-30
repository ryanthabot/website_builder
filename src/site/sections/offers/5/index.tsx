import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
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
    // The first tag of an item stands in the column at the left of its row, in tabular numerals: the hour of a class, the number of a session. The rest follow its line.
    const [when, ...tags] = item.tags ?? [];
    const price = item.price ? priceText(item.price) : undefined;
    return (
      <li class="s-offers-5-item" key={index}>
        {shown(when) ? <p class="s-offers-5-when">{when}</p> : null}
        <p class="s-offers-5-name">{item.name}</p>
        {price ? (
          <p class={`s-offers-5-price${index === marked ? ' s-offers-5-marked' : ''}`}>
            <span class="s-offers-5-amount">{price}</span>
          </p>
        ) : null}
        {description ? (
          <p class="s-offers-5-line" {...isSample(ctx, section.id, `items.${index}.description`, description)}>
            {description}
          </p>
        ) : null}
        {tags.length > 0 ? (
          <ul class="s-offers-5-tags">
            {tags.map((tag, at) => (
              <li key={at}>{tag}</li>
            ))}
          </ul>
        ) : null}
      </li>
    );
  };
  return (
    <Section section={section} meta={meta}>
      {/*
        Three parts: the heading and its sentence, the lists, and the foot with the note and the button. On a phone they stand in that
        order. From 880px the heading and the foot stand at the left, in view while the lists scroll, and the lists at the right: a
        timetable is read down, and the words that introduce it stay beside it (issue #360).
      */}
      <Container class="s-offers-5-inner">
        <div class="s-offers-5-side">
          <div class="s-offers-5-aside">
            <div class="s-offers-5-head">
              <SectionHeading id={section.id} section={section} ctx={ctx} heading={offers.heading} intro={offers.intro} />
            </div>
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
          </div>
        </div>
        <div class="s-offers-5-body">
          {/* The items with no category stand in a list that is always open, before the categories. */}
          {loose ? <ul class="s-offers-5-list s-offers-5-loose">{loose.entries.map(row)}</ul> : null}
          {/* Each category is a box a visitor opens and closes, and its control is the name of the category. The first
              stands open. It works with no script. */}
          {named.map((group, at) => (
            <details class="s-offers-5-group" open={at === 0 ? true : undefined} key={group.name}>
              <summary class="s-offers-5-toggle">
                <h3 class="s-offers-5-group-name">{group.name}</h3>
                <Icon name="plus" class="s-offers-5-icon" />
              </summary>
              <ul class="s-offers-5-list">{group.entries.map(row)}</ul>
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
