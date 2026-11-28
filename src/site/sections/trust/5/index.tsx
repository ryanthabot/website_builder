import { Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many figures rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 4;

export default function Trust5({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const figures = trust.figures ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-5-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading s-trust-5-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {figures.length > 0 ? (
          <dl class="s-trust-5-list">
            {figures.map((figure, index) => (
              <div class="s-trust-5-item" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The label comes first in the markup, as a definition list reads; the number is drawn over it. */}
                <dt class="s-trust-5-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                  {figure.label}
                </dt>
                <dd class="s-trust-5-value">{figure.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
