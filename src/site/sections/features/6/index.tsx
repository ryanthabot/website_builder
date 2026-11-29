import { Button, Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many groups the items stand in where none of them names one: the first half and the rest. */
const GROUPS = 2;

/** An item under its title, as a group lists it. */
type Placed = { title: string; text: string | undefined };

/** One group of items: the name the client gave it, or none for one the layout makes and marks with its number alone. */
type Group = { name: string | undefined; items: Placed[] };

/**
 * How many groups the items stand in. Where an item names a group (issue #217), it stands under that name, with every
 * other item that names it, and the groups come in the order their names are first given. An item that names no group
 * stands in a group of its own at the start, which the layout marks with its number alone: it writes no wording of a
 * business. Where no item names a group, the layout makes two from the order of the list, the first half and the rest.
 */
function groupsOf(items: ContentOf<'features'>['items']): Group[] {
  const named = new Map<string, Placed[]>();
  const loose: Placed[] = [];
  for (const item of items) {
    // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
    const placed: Placed = { title: shown(item.title) ?? '', text: shown(item.text) };
    const name = shown(item.group);
    if (name) named.set(name, [...(named.get(name) ?? []), placed]);
    else loose.push(placed);
  }
  if (named.size === 0) {
    const half = Math.ceil(loose.length / GROUPS);
    return [loose.slice(0, half), loose.slice(half)].filter((list) => list.length > 0).map((list): Group => ({ name: undefined, items: list }));
  }
  return [...(loose.length > 0 ? [{ name: undefined, items: loose }] : []), ...[...named].map(([name, list]): Group => ({ name, items: list }))];
}

export default function Features6({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const groups = groupsOf(features.items ?? []);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-6">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} intro={features.intro} />
        <div class="s-features-6-groups">
          {groups.map((group, at) =>
            group.items.length > 0 ? (
              <div class="s-features-6-group" key={at}>
                {group.name ? (
                  // The small heading of the group: the name the client gave it. The titles under it are one level lower.
                  <h3 class="s-features-6-heading">{group.name}</h3>
                ) : (
                  // The number of the group. It is drawn, and says nothing.
                  <p class="s-features-6-label" aria-hidden="true">{String(at + 1).padStart(2, '0')}</p>
                )}
                <ul class="s-features-6-list">
                  {group.items.map((item, index) => (
                    <li class="s-features-6-item" key={index}>
                      {item.title ? (group.name ? <h4 class="s-features-6-title">{item.title}</h4> : <h3 class="s-features-6-title">{item.title}</h3>) : null}
                      {item.text ? <p class="s-features-6-text">{item.text}</p> : null}
                    </li>
                  ))}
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
