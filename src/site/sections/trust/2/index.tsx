import { Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Trust2({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const logos = trust.logos ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-2-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="s-trust-2-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {logos.length > 0 ? (
          <ul class="s-trust-2-strip">
            {logos.map((logo, index) => (
              <li key={index}>
                <Photo ctx={ctx} photo={logo} slot={meta.slots[0]} class="s-trust-2-logo" />
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
