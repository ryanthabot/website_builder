import { Button, Container, Icon, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Hero9({ section, content, site, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-hero-9-inner">
        {/* A narrow column of words, with room around it. */}
        <div class="s-hero-9-text">
          {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
          <h1 id={section.id + '-heading'} class="s-hero-9-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-9-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
          {primary || secondary ? (
            <div class="s-hero-9-actions" data-action-watch="button">
              {primary ? (
                <Button variant="ghost" href={address(ctx, primary.target)}>
                  {primary.label}
                  <Icon name="arrow-right" class="s-hero-9-arrow" />
                </Button>
              ) : null}
              {secondary ? (
                <Button variant="ghost" href={address(ctx, secondary.target)}>
                  {secondary.label}
                  <Icon name="arrow-right" class="s-hero-9-arrow" />
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {/* The line under the column: a small portrait, and the name of the business. A hero carries no name of its own, so the line is signed with the business. */}
        <div class="s-hero-9-byline">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} class="s-hero-9-portrait" />
          <p class="s-hero-9-name">{site.businessName}</p>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
