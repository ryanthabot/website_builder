import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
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

export default function Pricing1({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-1-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        <ul class="s-pricing-1-grid">
          {plans.map((plan, index) => {
            const marked = index === mark;
            const text = shown(plan.text);
            const period = shown(plan.period);
            const features = plan.features ?? [];
            return (
              <li class={`s-pricing-1-card${marked ? ' s-pricing-1-marked' : ''}`} key={index}>
                <div class="s-pricing-1-band">
                  <h3 class="s-pricing-1-name">{plan.name}</h3>
                </div>
                <div class="s-pricing-1-body">
                  <p class="s-pricing-1-price">
                    <span class="s-pricing-1-amount">{priceText(plan.price)}</span>
                    {period ? <span class="s-pricing-1-period">{period}</span> : null}
                  </p>
                  {text ? (
                    <p class="s-pricing-1-text" {...isSample(ctx, section.id, `plans.${index}.text`, text)}>
                      {text}
                    </p>
                  ) : null}
                  {features.length > 0 ? (
                    <ul class="s-pricing-1-list">
                      {features.map((feature, at) => (
                        <li key={at}>
                          <Icon name="check" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {plan.cta ? (
                    <Button variant={marked ? 'primary' : 'secondary'} href={address(ctx, plan.cta.target)} class="s-pricing-1-btn">
                      {plan.cta.label}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {note ? (
          <p class="s-pricing-1-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
