import { Button, Container, Figure, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Hero9({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  const facts = hero.facts ?? [];
  return (
    <Section section={section} meta={meta}>
      {/*
        The top of a plain page. In this order, so that a phone reads it as it stands: the small label, the headline, then the
        sentence and the two buttons beside the photograph, then the figures. From 880px the stylesheet stands the figures at the
        right of the headline, so nothing large is set over the photograph.
      */}
      <Container class="s-hero-9-inner">
        {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
        <h1 id={section.id + '-heading'} class="s-hero-9-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
          {hero.headline}
        </h1>
        <div class="s-hero-9-row">
          <div class="s-hero-9-text">
            {subheadline ? (
              <p class="s-hero-9-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
            ) : null}
            {primary || secondary ? (
              <div class="s-hero-9-actions" data-action-watch="button">
                {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
                {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
              </div>
            ) : null}
          </div>
          <div class="s-hero-9-figure">
            <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-9-photo" />
          </div>
        </div>
        {facts.some((fact) => shown(fact.value)) ? (
          // The figures, one to a ruled row: the figure at the left and its label beside it. The label is the marketing line, so the mark goes on it (E.4).
          // A figure that is blank takes no row: a label alone on the card of the picker reads as a line that lost its figure. In the builder the marks of an empty slot give each its words, so every row is drawn there.
          <ul class="s-hero-9-facts">
            {facts.map((fact, index) => {
              const value = shown(fact.value);
              return value ? (
                <li class="s-hero-9-fact" key={index}>
                  <Figure value={value} label={fact.label} {...isSample(ctx, section.id, 'facts.' + index + '.label', fact.label)} />
                </li>
              ) : null;
            })}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
