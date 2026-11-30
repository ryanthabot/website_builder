import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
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
const ready = (button: Plan['cta'] | undefined): button is Plan['cta'] =>
  button !== undefined && shown(button.label) !== undefined && shown(button.target) !== undefined;

export default function Pricing7({ section, content, ctx }: LayoutProps) {
  const pricing = content as ContentOf<'pricing'>;
  const plans = pricing.plans ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const note = shown(pricing.note);
  const mark = markedPlan(plans);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-pricing-7-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={pricing.heading} intro={pricing.intro} />
        {/*
          * A ledger: each plan is a term, and its definition holds its line, its price, what the price is for and its button. A
          * name, a price or a button a starting design leaves empty is left out: the row keeps its place, and nothing of it is
          * drawn empty (issue #366).
          */}
        <dl class="s-pricing-7-list">
          {plans.map((plan, index) => {
            const marked = index === mark;
            const name = shown(plan.name);
            const period = shown(plan.period);
            const text = shown(plan.text);
            const price = plan.price ? priceText(plan.price) : undefined;
            const button = ready(plan.cta) ? plan.cta : undefined;
            return (
              <div class={`s-pricing-7-row${marked ? ' s-pricing-7-marked' : ''}`} key={index}>
                <dt class="s-pricing-7-name">{name}</dt>
                <dd class="s-pricing-7-body">
                  {text ? (
                    <p class="s-pricing-7-text" {...isSample(ctx, section.id, `plans.${index}.text`, text)}>
                      {text}
                    </p>
                  ) : null}
                  {price || period || button ? (
                    <p class="s-pricing-7-price">
                      {/* The one thing the highlight colour marks in this layout: the price of the plan that is marked. */}
                      {price ? <span class="s-pricing-7-amount">{price}</span> : null}
                      {period ? <span class="s-pricing-7-period">{period}</span> : null}
                      {button ? (
                        <Button variant={marked ? 'primary' : 'secondary'} href={address(ctx, button.target)} class="s-pricing-7-btn">
                          {button.label}
                        </Button>
                      ) : null}
                    </p>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>
        {note ? (
          <p class="s-pricing-7-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
