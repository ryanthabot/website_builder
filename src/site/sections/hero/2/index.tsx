import { Button, Card, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Hero2({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <div class="s-hero-2-stage">
        {/* The photo runs from edge to edge, and the veil lies over it. No text stands on either. */}
        <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-2-photo" />
        <div class="s-hero-2-veil" aria-hidden="true" />
        {/* The plate: the shared card, opaque in the surface colour, raised over the lower part of the photo. */}
        <Card class="s-hero-2-plate">
          <div class="s-hero-2-inner">
            {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
            <h1 id={section.id + '-heading'} class="s-hero-2-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
              {hero.headline}
            </h1>
            {subheadline ? (
              <p class="s-hero-2-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
            ) : null}
            {primary || secondary ? (
              <div class="s-hero-2-actions" data-action-watch="button">
                {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
                {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    </Section>
  );
}

export { meta };
