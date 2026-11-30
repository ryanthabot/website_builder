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

export default function Hero10({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  // Up to three figures, and only those that stand with their value: a label alone says nothing. Each keeps its own
  // number, so the label is marked at the path the rules know it by.
  const facts = (hero.facts ?? [])
    .map((fact, at) => ({ fact, at }))
    .filter(({ fact }) => shown(fact.value))
    .slice(0, 3);
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  const primary = ready(hero.primaryButton) ? hero.primaryButton : undefined;
  const secondary = ready(hero.secondaryButton) ? hero.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <div class="s-hero-10-split">
        {/*
          * The photograph runs in from the left edge of the page. The small label stands on its corner in the highlight
          * colour: it is the one thing the highlight marks in this layout.
          */}
        <div class="s-hero-10-media">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} />
          {eyebrow ? (
            <p class="ui-eyebrow s-hero-10-label" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>
              {eyebrow}
            </p>
          ) : null}
        </div>
        {/* The words at the right: the headline, the sentence, the buttons and the figures. */}
        <Container class="s-hero-10-words">
          <h1 id={section.id + '-heading'} class="s-hero-10-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-10-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
          {primary || secondary ? (
            <div class="s-hero-10-actions" data-action-watch="button">
              {primary ? <Button href={address(ctx, primary.target)}>{primary.label}</Button> : null}
              {secondary ? <Button variant="secondary" href={address(ctx, secondary.target)}>{secondary.label}</Button> : null}
            </div>
          ) : null}
          {facts.length > 0 ? (
            <ul class="s-hero-10-facts">
              {facts.map(({ fact, at }) => (
                <li class="ui-figure" key={at}>
                  <span class="ui-figure-value">{fact.value}</span>
                  <span class="ui-figure-label" {...isSample(ctx, section.id, `facts.${at}.label`, fact.label)}>
                    {fact.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Container>
      </div>
    </Section>
  );
}

export { meta };
