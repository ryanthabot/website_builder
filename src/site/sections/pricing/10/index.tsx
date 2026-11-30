import { Button, Card, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, Price } from '../../../spec/content';
import { meta } from './meta';

type Plan = ContentOf<'pricing'>['plans'][number];

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/**
 * A price as the kit writes it (01-design-system.md, "The estimate panel"): a range runs from the lowest to the highest
 * with "to", a starting price says "From", and one priced by quote shows the kit's own line, never a number. A plan
 * whose price the client has not typed yet has none: nothing is written for it, and the layout still stands.
 */
function priceText(price: Price | undefined): string | undefined {
  if (!price) return undefined;
  if (price.kind === 'fixed') return price.amount;
  if (price.kind === 'range') return `${price.low} to ${price.high}`;
  if (price.kind === 'from') return `From ${price.amount}`;
  return 'Free quote';
}

/** The one plan in the spotlight: the first the client asked for, or the one in the middle when none is. */
function markedPlan(plans: Plan[]): number {
  const asked = plans.findIndex((plan) => plan.highlighted);
  return asked === -1 ? Math.floor((plans.length - 1) / 2) : asked;
}

export default function Pricing10({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  const spotlight = plans[mark];
  const others = plans.map((plan, index) => ({ plan, index })).filter((entry) => entry.index !== mark);
  const line = shown(spotlight?.text);
  const period = shown(spotlight?.period);
  const amount = priceText(spotlight?.price);
  const includes = spotlight?.features ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-10-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        {spotlight ? (
          <Card class="s-pricing-10-spot">
            <div class="s-pricing-10-main">
              <h3 class="s-pricing-10-name">{spotlight.name}</h3>
              <p class="s-pricing-10-price">
                {/* The one thing the highlight colour marks in this layout: the price of the plan in the spotlight. */}
                {amount ? <span class="s-pricing-10-amount">{amount}</span> : null}
                {period ? <span class="s-pricing-10-period">{period}</span> : null}
              </p>
              {line ? (
                <p class="s-pricing-10-line" {...isSample(ctx, section.id, `plans.${mark}.text`, line)}>
                  {line}
                </p>
              ) : null}
              {spotlight.cta ? (
                <Button href={address(ctx, spotlight.cta.target)} class="s-pricing-10-btn">
                  {spotlight.cta.label}
                </Button>
              ) : null}
            </div>
            {includes.length > 0 ? (
              <ul class="s-pricing-10-includes">
                {includes.map((feature, at) => (
                  <li key={at}>
                    <Icon name="check" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ) : null}
        {others.length > 0 ? (
          <ul class="s-pricing-10-rest">
            {others.map(({ plan, index }) => {
              const period = shown(plan.period);
              return (
                <li class="s-pricing-10-other" key={index}>
                  <h3 class="s-pricing-10-other-name">{plan.name}</h3>
                  <p class="s-pricing-10-other-price">
                    {plan.price ? <span class="s-pricing-10-other-amount">{priceText(plan.price)}</span> : null}
                    {period ? <span class="s-pricing-10-other-period">{period}</span> : null}
                  </p>
                  {plan.cta ? (
                    <Button variant="secondary" href={address(ctx, plan.cta.target)} class="s-pricing-10-other-btn">
                      {plan.cta.label}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {note ? (
          <p class="s-pricing-10-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
