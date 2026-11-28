import { Button, Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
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
        <ul class="s-features-8-grid">
          {items.map((item, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(item.title);
            const text = shown(item.text);
            return (
              <li class="s-features-8-cell" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The number of the item. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-features-8-number" aria-hidden="true">{index + 1}</span>
                {title ? <h3 class="s-features-8-title">{title}</h3> : null}
                {text ? <p class="s-features-8-text">{text}</p> : null}
              </li>
            );
          })}
        </ul>
        {features.cta ? (
          <div class="s-features-8-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
