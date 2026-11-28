import { Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Trust6({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const figures = trust.figures ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-6-inner">
        {/* With nothing to hold, the bar between its two lines is drawn for nobody. */}
        {heading || figures.length > 0 ? (
          <div class="s-trust-6-bar">
            {heading ? (
              <h2 id={`${section.id}-heading`} class="ui-heading s-trust-6-heading" {...isSample(ctx, section.id, 'heading', heading)}>
                {heading}
              </h2>
            ) : null}
            {figures.length > 0 ? (
              <p class="s-trust-6-figures">
                {figures.map((figure, index) => (
                  <span class="s-trust-6-figure" key={index}>
                    <span class="s-trust-6-value">{figure.value}</span>
                    <span class="s-trust-6-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                      {figure.label}
                    </span>
                  </span>
                ))}
              </p>
            ) : null}
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
