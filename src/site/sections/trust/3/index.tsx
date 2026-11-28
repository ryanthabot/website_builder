import { Container, Icon, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { ICON_NAMES } from '../../../icons';
import { meta } from './meta';

/** The icon the client chose. One the library does not hold would stop the page, so the badge mark stands in. */
const iconOf = (name: string | undefined): string => (name !== undefined && ICON_NAMES.includes(name) ? name : 'badge-check');

/** How many badges rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Trust3({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  const badges = trust.badges ?? [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-3-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {badges.length > 0 ? (
          <ul class="s-trust-3-grid">
            {badges.map((badge, index) => (
              <li class="s-trust-3-badge" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <span class="s-trust-3-tile">
                  <Icon name={iconOf(badge.icon)} />
                </span>
                <span class="s-trust-3-text">{badge.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
