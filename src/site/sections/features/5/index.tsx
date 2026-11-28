import { Button, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many rows rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 8;

export default function Features5({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-5">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <ul class="s-features-5-rows">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            const text = shown(item.text);
            // The icon the client chose, or a tick where there is none: the list is of what is included.
            const icon = item.icon !== undefined && item.icon.trim() !== '' ? item.icon : 'check';
            return (
              <li class="s-features-5-row" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <span class="s-features-5-disc" aria-hidden="true">
                  <Icon name={icon} />
                </span>
                <div class="s-features-5-body">
                  {title ? <h3 class="s-features-5-title">{title}</h3> : null}
                  {text ? <p class="s-features-5-text">{text}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-5-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
