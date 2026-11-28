import { Card, Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many cards rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 4;

export default function Trust9({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const figures = trust.figures ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-9-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {figures.length > 0 ? (
          <ul class="s-trust-9-grid">
            {figures.map((figure, index) => (
              <li key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <Card class="s-trust-9-card">
                  <span class="ui-figure-value s-trust-9-value">{figure.value}</span>
                  <span class="ui-figure-label s-trust-9-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                    {figure.label}
                  </span>
                </Card>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
