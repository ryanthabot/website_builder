import { Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many figures rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Trust1({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const figures = trust.figures ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-1-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {figures.length > 0 ? (
          <ul class="s-trust-1-row">
            {figures.map((figure, index) => (
              <li class="ui-figure s-trust-1-figure" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <span class="ui-figure-value s-trust-1-value">{figure.value}</span>
                <span class="ui-figure-label s-trust-1-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                  {figure.label}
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
