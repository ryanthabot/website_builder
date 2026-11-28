import { Button, Container, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Hero8({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  const facts = hero.facts ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      {/* The photo first, from edge to edge at the very top of the section. */}
      <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-8-photo" />
      <Container class="s-hero-8-inner">
        {/* Then the words, one under the other. */}
        <div class="s-hero-8-text">
          {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
          <h1 id={section.id + '-heading'} class="s-hero-8-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-8-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
        </div>
        {primary || secondary ? (
          <div class="s-hero-8-actions" data-action-watch="button">
            {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
            {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
          </div>
        ) : null}
        {facts.length > 0 ? (
          <ul class="s-hero-8-facts">
            {facts.map((fact, index) => (
              <li class="ui-figure" key={index}>
                <span class="ui-figure-value">{fact.value}</span>
                <span class="ui-figure-label" {...isSample(ctx, section.id, 'facts.' + index + '.label', fact.label)}>
                  {fact.label}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
