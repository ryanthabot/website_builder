import { Button, Chip, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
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

/** A button is drawn only with its words and a target: one without either is left out. */
const ready = (button: Plan['cta']): boolean => button !== undefined && shown(button.label) !== undefined && shown(button.target) !== undefined;

export default function Pricing4({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-4-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        {/* A ledger: one row per plan, a hairline between rows, and the price first. The plan that is marked is the one large thing: its price is set large, and what it includes stands as a list. In the others the price is quiet and what they include are chips. A name, a price or a line a starting design leaves empty is left out: the row keeps its place, and nothing of it is drawn empty (issue #366). */}
        <ul class="s-pricing-4-list">
          {plans.map((plan, index) => {
            const marked = index === mark;
            const name = shown(plan.name);
            const text = shown(plan.text);
            const period = shown(plan.period);
            const features = (plan.features ?? []).filter((feature) => shown(feature) !== undefined);
            return (
              <li class={`s-pricing-4-row${marked ? ' s-pricing-4-marked' : ''}`} key={index}>
                {plan.price ? (
                  <p class="s-pricing-4-price">
                    {/* One text, never set in pieces: the price is a fact the client typed (issue #264). */}
                    <span class="s-pricing-4-amount">{priceText(plan.price)}</span>
                    {period ? <span class="s-pricing-4-period">{period}</span> : null}
                  </p>
                ) : (
                  <div class="s-pricing-4-price" aria-hidden="true" />
                )}
                <div class="s-pricing-4-text">
                  {name ? <h3 class="s-pricing-4-name">{name}</h3> : null}
                  {text ? (
                    <p class="s-pricing-4-line" {...isSample(ctx, section.id, `plans.${index}.text`, text)}>
                      {text}
                    </p>
                  ) : null}
                  {features.length > 0 ? (
                    marked ? (
                      <ul class="s-pricing-4-includes">
                        {features.map((feature, at) => (
                          <li key={at}>
                            <Icon name="check" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <ul class="s-pricing-4-includes">
                        {features.map((feature, at) => (
                          <li key={at}>
                            <Chip>{feature}</Chip>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : null}
                  {ready(plan.cta) ? (
                    <Button variant={marked ? 'primary' : 'secondary'} href={address(ctx, plan.cta!.target)} class="s-pricing-4-btn">
                      {plan.cta!.label}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {note ? (
          <p class="s-pricing-4-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
