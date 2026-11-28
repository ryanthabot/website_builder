import { Button, Chip, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Features7({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-7">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <ul class="s-features-7-row">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            // The icon the client chose, or a tick where there is none: the list is of what is included.
            const icon = item.icon !== undefined && item.icon.trim() !== '' ? item.icon : 'check';
            return (
              <li key={index}>
                <Chip class="s-features-7-chip">
                  <Icon name={icon} class="s-features-7-icon" />
                  {title}
                </Chip>
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-7-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
