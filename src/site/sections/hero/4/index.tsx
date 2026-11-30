import { Button, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Hero4({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <div class="s-hero-4-split">
        {/* One half: the dark block, holding the words. A short ruled line opens it, drawn and saying nothing. */}
        <div class="s-hero-4-text">
          <div class="s-hero-4-inner">
            <span class="s-hero-4-mark" aria-hidden="true"></span>
            {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
            <h1 id={section.id + '-heading'} class="s-hero-4-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
              {hero.headline}
            </h1>
            {subheadline ? (
              <p class="s-hero-4-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
            ) : null}
            {primary || secondary ? (
              <div class="s-hero-4-actions" data-action-watch="button">
                {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
                {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
              </div>
            ) : null}
          </div>
        </div>
        {/* The other half: the photo, set into the block with the theme's large corners, from edge to edge. */}
        <div class="s-hero-4-media">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-4-photo" />
        </div>
      </div>
    </Section>
  );
}

export { meta };
