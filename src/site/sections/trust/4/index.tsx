import { Container, Icon, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { ICON_NAMES } from '../../../icons';
import { meta } from './meta';

/** The icon the client chose. One the library does not hold would stop the page, so the badge mark stands in. */
const iconOf = (name: string | undefined): string => (name !== undefined && ICON_NAMES.includes(name) ? name : 'badge-check');

export default function Trust4({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const figures = trust.figures ?? [];
  const badges = trust.badges ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-4-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {figures.length > 0 ? (
          <ul class="s-trust-4-figures">
            {figures.map((figure, index) => (
              <li class="ui-card s-trust-4-card" key={index}>
                <span class="ui-figure-value s-trust-4-value">{figure.value}</span>
                <span class="ui-figure-label s-trust-4-label" {...isSample(ctx, section.id, `figures.${index}.label`, figure.label)}>
                  {figure.label}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {badges.length > 0 ? (
          <ul class="s-trust-4-badges">
            {badges.map((badge, index) => (
              <li key={index}>
                <span class="ui-chip s-trust-4-chip">
                  <Icon name={iconOf(badge.icon)} class="s-trust-4-icon" />
                  {badge.text}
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
