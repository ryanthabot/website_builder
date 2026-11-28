import { Button, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Features10({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-10">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <ul class="s-features-10-list">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            const text = shown(item.text);
            // The icon the client chose, or a tick where there is none: the list is of what is included.
            const icon = item.icon !== undefined && item.icon.trim() !== '' ? item.icon : 'check';
            return (
              <li key={index}>
                {text ? (
                  // An item with a line is a native expand and collapse element, so it works with no script.
                  <details class="s-features-10-item">
                    <summary class="s-features-10-summary">
                      <Icon name={icon} class="s-features-10-icon" />
                      {title ? <h3 class="s-features-10-title">{title}</h3> : null}
                      <Icon name="chevron-right" class="s-features-10-mark" />
                    </summary>
                    <p class="s-features-10-text">{text}</p>
                  </details>
                ) : (
                  // An item with no line has nothing to open: it is a row, and no control.
                  <div class="s-features-10-row">
                    <Icon name={icon} class="s-features-10-icon" />
                    {title ? <h3 class="s-features-10-title">{title}</h3> : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-10-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
