import { Button, Container, Figure, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { Button as ButtonContent, ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** A button is drawn only with its words and a target: one without either is left out. */
const ready = (button: ButtonContent | undefined): button is ButtonContent =>
  button !== undefined && shown(button.label) !== undefined && shown(button.target) !== undefined;

export default function Hero10({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  const facts = hero.facts ?? [];
  // The offer is the first figure; the rest stand beside the block.
  const [offer, ...rest] = facts;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-hero-10-inner">
        {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
        <div class="s-hero-10-grid">
          {/* The block in the highlight colour: the offer, the headline and the buttons. It is the one thing the highlight marks here. */}
          <div class="s-hero-10-block">
            {offer ? (
              <Figure value={offer.value} label={offer.label} {...isSample(ctx, section.id, 'facts.0.label', offer.label)} />
            ) : null}
            <h1 id={section.id + '-heading'} class="s-hero-10-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
              {hero.headline}
            </h1>
            {primary || secondary ? (
              <div class="s-hero-10-actions" data-action-watch="button">
                {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
                {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
              </div>
            ) : null}
          </div>
          {/* Beside the block, or under it on a phone: the sentence and the other figures. */}
          <div class="s-hero-10-aside">
            {subheadline ? (
              <p class="s-hero-10-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
            ) : null}
            {rest.length > 0 ? (
              <ul class="s-hero-10-facts">
                {rest.map((fact, index) => (
                  <li class="ui-figure" key={index}>
                    <span class="ui-figure-value">{fact.value}</span>
                    <span class="ui-figure-label" {...isSample(ctx, section.id, `facts.${index + 1}.label`, fact.label)}>
                      {fact.label}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
