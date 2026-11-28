import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

type Plan = ContentOf<'pricing'>['plans'][number];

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
function priceText(plan: Plan): string {
  const { price } = plan;
  if (price.kind === 'fixed') return price.amount;
  if (price.kind === 'range') return `${price.low} to ${price.high}`;
  if (price.kind === 'from') return `From ${price.amount}`;
  return 'Free quote';
}

export default function Pricing2({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  // One row for each thing a plan includes: every one, in the order they first appear.
  const features = [...new Set(plans.flatMap((plan) => plan.features ?? []))];
  const hasButton = plans.some((plan) => plan.cta);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-2-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        <div class="s-pricing-2-scroll" role="region" aria-labelledby={`${section.id}-heading`} tabindex={0}>
          <table class="s-pricing-2-table" data-count={String(plans.length)}>
            <thead>
              <tr>
                <td class="s-pricing-2-corner"></td>
                {plans.map((plan, index) => (
                  <th scope="col" class={`s-pricing-2-plan${index === mark ? ' s-pricing-2-marked' : ''}`} key={index}>
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" class="s-pricing-2-feature">Price</th>
                {plans.map((plan, index) => {
                  const period = shown(plan.period);
                  return (
                    <td class={`s-pricing-2-cell${index === mark ? ' s-pricing-2-in-marked' : ''}`} key={index}>
                      <span class="s-pricing-2-price">
                        <span class="s-pricing-2-amount">{priceText(plan)}</span>
                        {period ? <span class="s-pricing-2-period">{period}</span> : null}
                      </span>
                    </td>
                  );
                })}
              </tr>
              {features.map((feature, at) => (
                <tr key={at}>
                  <th scope="row" class="s-pricing-2-feature">{feature}</th>
                  {plans.map((plan, index) => {
                    const included = (plan.features ?? []).includes(feature);
                    return (
                      <td class={`s-pricing-2-cell${index === mark ? ' s-pricing-2-in-marked' : ''}`} key={index}>
                        <Icon name={included ? 'check' : 'minus'} class={included ? 's-pricing-2-yes' : 's-pricing-2-no'} />
                        <span class="s-pricing-2-hidden">{included ? 'Included' : 'Not included'}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            {hasButton ? (
              <tfoot>
                <tr>
                  <td class="s-pricing-2-corner"></td>
                  {plans.map((plan, index) => (
                    <td class={`s-pricing-2-cell s-pricing-2-foot${index === mark ? ' s-pricing-2-in-marked' : ''}`} key={index}>
                      {plan.cta ? (
                        <Button variant={index === mark ? 'primary' : 'secondary'} href={address(ctx, plan.cta.target)}>
                          {plan.cta.label}
                        </Button>
                      ) : null}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        {note ? (
          <p class="s-pricing-2-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
