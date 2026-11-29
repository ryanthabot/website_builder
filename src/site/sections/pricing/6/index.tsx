import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, Price } from '../../../spec/content';
import { meta } from './meta';

type Plan = ContentOf<'pricing'>['plans'][number];
type Entry = { plan: Plan; index: number };

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** The one plan the highlight colour marks: the first the client asked for, or the one in the middle when none is. */
function markedPlan(plans: Plan[]): number {
  const asked = plans.findIndex((plan) => plan.highlighted);
  return asked === -1 ? Math.floor((plans.length - 1) / 2) : asked;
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

export default function Pricing6({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  // The plans under each period, in the order the client listed them. A plan whose period is blank stands in a list of
  // its own after the periods, as a plan with no period does.
  const loose: Entry[] = [];
  const periods = new Map<string, Entry[]>();
  plans.forEach((plan, index) => {
    const period = shown(plan.period);
    if (period === undefined) loose.push({ plan, index });
    else periods.set(period, [...(periods.get(period) ?? []), { plan, index }]);
  });
  // The period that is open when the page loads: the one that holds the marked plan, so the plan the client asked to
  // highlight is seen at once; the first when the marked plan has no period of its own (issue #299). Every period used to
  // be written open, and a browser that reads the shared name kept the first of them only: the marked plan then sat in a
  // closed period whenever it was not in the first. The page now says which one is open, and a browser that reads no name
  // opens that one too.
  const openPeriod = [...periods].find(([, entries]) => entries.some(({ index }) => index === mark))?.[0] ?? periods.keys().next().value;
  const card = ({ plan, index }: Entry) => {
    const marked = index === mark;
    const text = shown(plan.text);
    const features = plan.features ?? [];
    return (
      <li class={`s-pricing-6-plan${marked ? ' s-pricing-6-marked' : ''}`} key={index}>
        <h3 class="s-pricing-6-name">{plan.name}</h3>
        {/* The one thing the highlight colour marks in this layout: the price of the plan the client asked to highlight. */}
        <p class="s-pricing-6-price">
          <span class="s-pricing-6-amount">{priceText(plan.price)}</span>
        </p>
        {text ? (
          <p class="s-pricing-6-line" {...isSample(ctx, section.id, `plans.${index}.text`, text)}>
            {text}
          </p>
        ) : null}
        {features.length > 0 ? (
          <ul class="s-pricing-6-list">
            {features.map((feature, at) => (
              <li key={at}>
                <Icon name="check" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {plan.cta ? (
          <Button variant={marked ? 'primary' : 'secondary'} href={address(ctx, plan.cta.target)} class="s-pricing-6-btn">
            {plan.cta.label}
          </Button>
        ) : null}
      </li>
    );
  };
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-6-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        <div class="s-pricing-6-views">
          {/* Each period is a control that opens and closes its prices. Every period shares one name, so a browser that
              reads it keeps a single period open at a time: pressing the control of another period shows that one and closes
              the first, with no script. One period is written open, the one that holds the marked plan, and a browser that
              reads no name opens that one and leaves the others as they stand. What a closed period holds waits behind its
              control, which needs no script. */}
          {[...periods].map(([period, entries]) => (
            <details class="s-pricing-6-view" name={`${section.id}-period`} open={period === openPeriod} key={period}>
              <summary class="s-pricing-6-toggle">
                <span class="s-pricing-6-label">{period}</span>
                <Icon name="plus" class="s-pricing-6-icon" />
              </summary>
              {/* A period with one plan: the plan takes the whole width of the panel, so no half of it stands empty (issue #264). */}
              <ul class={`s-pricing-6-plans${entries.length === 1 ? ' s-pricing-6-one' : ''}`}>{entries.map(card)}</ul>
            </details>
          ))}
          {loose.length > 0 ? <ul class={`s-pricing-6-plans s-pricing-6-loose${loose.length === 1 ? ' s-pricing-6-one' : ''}`}>{loose.map(card)}</ul> : null}
        </div>
        {note ? (
          <p class="s-pricing-6-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
