import { Container, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many logos and how many figures rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 4;

export default function Trust7({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const logos = trust.logos ?? [];
  const figures = trust.figures ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-7-inner">
        {heading ? <SectionHeading id={section.id} section={section} ctx={ctx} heading={heading} /> : null}
        {logos.length > 0 || figures.length > 0 ? (
          <div class="s-trust-7-cols">
            {logos.length > 0 ? (
              <ul class="s-trust-7-logos">
                {logos.map((logo, index) => (
                  <li key={index} data-reveal={index < REVEALED ? '' : undefined}>
                    <Photo ctx={ctx} photo={logo} slot={meta.slots[0]} class="s-trust-7-logo" />
                  </li>
                ))}
              </ul>
            ) : null}
            {figures.length > 0 ? (
              <ul class="s-trust-7-figures">
                {figures.map((figure, index) => (
                  <li class="ui-figure s-trust-7-figure" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                    <span class="ui-figure-value s-trust-7-value">{figure.value}</span>
                    <span class="ui-figure-label s-trust-7-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                      {figure.label}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
