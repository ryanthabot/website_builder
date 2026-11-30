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

export default function Hero7({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      {/*
        The slideshow: a hero carries one photograph, so the two layers that cross-fade are two framings of it, the
        second closer. The second says nothing the first does not, and is kept from assistive technology.
      */}
      <div class="s-hero-7-stage">
        <div class="s-hero-7-layer">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} />
        </div>
        <div class="s-hero-7-layer s-hero-7-closer" aria-hidden="true">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} />
        </div>
      </div>
      {/*
        The bar: opaque, under the photo. It does not move while the photos change, and every word stands on it. Its
        four things are laid out by their areas, so the order can change with the width: on a phone the first button
        comes before the sentence, so it stands inside the first screen (issue #360); from 880px the sentence stands
        under the headline, at the left, and the buttons at the right.
      */}
      <div class="s-hero-7-bar">
        <Container class="s-hero-7-inner">
          {eyebrow ? <p class="ui-eyebrow s-hero-7-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
          <h1 id={section.id + '-heading'} class="s-hero-7-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-7-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
          {primary || secondary ? (
            <div class="s-hero-7-actions" data-action-watch="button">
              {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
              {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
            </div>
          ) : null}
        </Container>
      </div>
    </Section>
  );
}

export { meta };
