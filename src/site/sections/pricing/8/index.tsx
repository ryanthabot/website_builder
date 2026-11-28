import { Button, Card, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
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
 * with "to", a starting price says "From", and one priced by quote shows the kit's own line, never a number.
 */
function priceText(price: Price): string {
  if (price.kind === 'fixed') return price.amount;
  if (price.kind === 'range') return `${price.low} to ${price.high}`;
  if (price.kind === 'from') return `From ${price.amount}`;
  return 'Free quote';
}

/** The one plan the highlight colour marks: the first the client asked for, or the one in the middle when none is. */
function markedPlan(plans: Plan[]): number {
  const asked = plans.findIndex((plan) => plan.highlighted);
  return asked === -1 ? Math.floor((plans.length - 1) / 2) : asked;
}

export default function Pricing8({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-8-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        <ul class="s-pricing-8-grid">
          {plans.map((plan, index) => {
            const marked = index === mark;
            const text = shown(plan.text);
            const period = shown(plan.period);
            const features = plan.features ?? [];
            return (
              // The card is the shared one: on the dark band the shared parts give what it holds the colours of a page band.
              <li class={`s-pricing-8-plan${marked ? ' s-pricing-8-marked' : ''}`} data-reveal="" key={index}>
                <Card class="s-pricing-8-card">
                  <p class="s-pricing-8-price">
                    {/* The one thing the highlight colour marks in this layout: the price of the plan that is marked. */}
                    <span class="s-pricing-8-amount">{priceText(plan.price)}</span>
                    {period ? <span class="s-pricing-8-period">{period}</span> : null}
                  </p>
                  <h3 class="s-pricing-8-name">{plan.name}</h3>
                  {text ? (
                    <p class="s-pricing-8-line" {...isSample(ctx, section.id, `plans.${index}.text`, text)}>
                      {text}
                    </p>
                  ) : null}
                  {features.length > 0 ? (
                    <ul class="s-pricing-8-list">
                      {features.map((feature, at) => (
                        <li key={at}>{feature}</li>
                      ))}
                    </ul>
                  ) : null}
                  {plan.cta ? (
                    <Button variant={marked ? 'primary' : 'secondary'} href={address(ctx, plan.cta.target)} class="s-pricing-8-btn">
                      {plan.cta.label}
                    </Button>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
        {note ? (
          <p class="s-pricing-8-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
