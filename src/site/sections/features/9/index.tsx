import { Button, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many cards rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Features9({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-9">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <ul class="s-features-9-grid">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            const text = shown(item.text);
            // The icon the client chose, or a tick where there is none: the list is of what is included.
            const icon = item.icon !== undefined && item.icon.trim() !== '' ? item.icon : 'check';
            return (
              // A card is a piece of a page band set into the dark band: the shared parts give what it holds the colours of a page band.
              <li class="ui-card s-features-9-card" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <span class="s-features-9-tile" aria-hidden="true">
                  <Icon name={icon} />
                </span>
                {title ? <h3 class="s-features-9-title">{title}</h3> : null}
                {text ? <p class="s-features-9-text">{text}</p> : null}
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-9-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
