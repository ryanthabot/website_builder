import { Button, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many cells rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 9;

export default function Features8({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-8">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        {/* A ruled cell an item: its title set large and tabular, as a date or a figure is written, and its line under it. */}
        <ul class="s-features-8-grid">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            const text = shown(item.text);
            return (
              <li class="s-features-8-cell" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {title ? <h3 class="s-features-8-title">{title}</h3> : null}
                {text ? <p class="s-features-8-text">{text}</p> : null}
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-8-actions">
            {/* A quiet button, with an arrow so that it is read as a way onwards and not as a line of bold text: the list is the thing here. */}
            <Button variant="secondary" href={address(ctx, features.cta.target)}>
              <Icon name="arrow-right" class="s-features-8-arrow" />
              {features.cta.label}
            </Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
