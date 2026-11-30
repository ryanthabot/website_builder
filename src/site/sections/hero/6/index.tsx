import { Button, Card, Container, Figure, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { Button as ButtonContent, ContentOf } from '../../../spec/content';
import { isBlank } from '../../../spec/design';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** A button is drawn only with its words and a target: one without either is left out. */
const ready = (button: ButtonContent | undefined): button is ButtonContent =>
  button !== undefined && shown(button.label) !== undefined && shown(button.target) !== undefined;

export default function Hero6({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  // The figures are drawn when at least one holds a value: a strip of labels alone, as a starting design holds them, says nothing (issue #359).
  // In the builder the marks of what is empty give every figure its wording, so each one is drawn there and can be filled in.
  const facts = hero.facts ?? [];
  const figures = facts.some((figure) => !isBlank(figure.value ?? '')) ? facts : [];
  return (
    <Section section={section} meta={meta}>
      {/* The photograph runs from edge to edge. No word stands on it: every word is on the card, which is opaque. */}
      <div class="s-hero-6-stage">
        <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-6-photo" />
        {/* The card: the shared one, opaque in the surface colour, standing over the photograph at the left. */}
        <Container class="s-hero-6-wrap">
          <Card class="s-hero-6-card">
            {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
            <h1 id={section.id + '-heading'} class="s-hero-6-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
              {hero.headline}
            </h1>
            {subheadline ? (
              <p class="s-hero-6-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
            ) : null}
            {primary || secondary ? (
              <div class="s-hero-6-actions" data-action-watch="button">
                {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
                {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
              </div>
            ) : null}
            {/* The figures, on one row under a hairline: the numbers a visitor compares before booking (issue #359). The label of a figure is a
                marketing line, so the mark of an example goes on it and nowhere else: the figure itself is a fact. */}
            {figures.length > 0 ? (
              <ul class="s-hero-6-facts">
                {figures.map((figure, index) => (
                  <li key={index}>
                    <Figure value={figure.value} label={figure.label} class="s-hero-6-figure" {...isSample(ctx, section.id, `facts.${index}.label`, figure.label)} />
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        </Container>
      </div>
    </Section>
  );
}

export { meta };
