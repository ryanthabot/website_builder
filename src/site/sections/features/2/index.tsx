import { Button, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Features2({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  // An item whose title and line are both blank is a list item the builder holds for the client to fill: it is not drawn.
  const items = (features.items ?? []).filter((item) => shown(item.title) || shown(item.text));
  return (
    <Section section={section} meta={meta}>
      <Container class={items.length > 0 ? 's-features-2-grid' : 's-features-2-grid s-features-2-bare'}>
        <div class="s-features-2-copy">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
          {features.cta ? (
            <div class="s-features-2-actions">
              <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
            </div>
          ) : null}
        </div>
        {items.length > 0 ? (
          <div class="ui-card s-features-2-card" data-reveal="">
            <ul class="s-features-2-list">
              {items.map((item, index) => {
                // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
                const title = shown(item.title);
                const text = shown(item.text);
                return (
                  <li class="s-features-2-item" key={index}>
                    <span class="s-features-2-tick" aria-hidden="true">
                      <Icon name="check" />
                    </span>
                    <div class="s-features-2-body">
                      {title ? <h3 class="s-features-2-title">{title}</h3> : null}
                      {text ? <p class="s-features-2-text">{text}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
