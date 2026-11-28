import { Button, Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/**
 * How many groups the items stand in. An item carries no group of its own in the content, so the layout makes its
 * groups from the order of the list, the first half and the rest, and marks each with its number alone: it writes no
 * wording of a business.
 */
const GROUPS = 2;

export default function Features6({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  const half = Math.ceil(items.length / GROUPS);
  const groups = [items.slice(0, half), items.slice(half)];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-6">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <div class="s-features-6-groups">
          {groups.map((group, at) =>
            group.length > 0 ? (
              <div class="s-features-6-group" key={at}>
                {/* The number of the group. It is drawn, and says nothing. */}
                <p class="s-features-6-label" aria-hidden="true">{String(at + 1).padStart(2, '0')}</p>
                <ul class="s-features-6-list">
                  {group.map((item, index) => {
                    // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
                    const title = shown(item.title);
                    const text = shown(item.text);
                    return (
                      <li class="s-features-6-item" key={index}>
                        {title ? <h3 class="s-features-6-title">{title}</h3> : null}
                        {text ? <p class="s-features-6-text">{text}</p> : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null,
          )}
        </div>
        {features.cta ? (
          <div class="s-features-6-actions">
            <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
