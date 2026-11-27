import { Button, Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Hero1({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  const facts = (hero.facts ?? []).slice(0, 3);
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-hero-1-grid">
        <div class="s-hero-1-text">
          {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
          <h1 id={section.id + '-heading'} class="s-hero-1-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-1-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
          {hero.primaryButton ? (
            <div class="s-hero-1-actions" data-action-watch="button">
              <Button href={address(ctx, hero.primaryButton.target)}>{hero.primaryButton.label}</Button>
              {hero.secondaryButton ? (
                <Button variant="secondary" href={address(ctx, hero.secondaryButton.target)}>{hero.secondaryButton.label}</Button>
              ) : null}
            </div>
          ) : null}
          {facts.length > 0 ? (
            <ul class="s-hero-1-facts">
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
        </div>
        <div class="s-hero-1-media">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} />
        </div>
      </Container>
    </Section>
  );
}

export { meta };
