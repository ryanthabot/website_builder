import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Features3({ section, content, ctx }: LayoutProps) {
  const features = content as ContentOf<'features'>;
  const items = features.items ?? [];
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn. Without it the
  // list stands alone, across the whole width.
  const intro = shown(features.intro);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-features-3">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={features.heading} />
        <div class={intro ? 's-features-3-grid' : 's-features-3-grid s-features-3-alone'}>
          {intro || features.cta ? (
            <div class="s-features-3-copy" data-reveal="">
              {intro ? (
                <p class="s-features-3-lede" {...isSample(ctx, section.id, 'intro', intro)}>
                  {intro}
                </p>
              ) : null}
              {features.cta ? (
                <div class="s-features-3-actions">
                  <Button href={address(ctx, features.cta.target)}>{features.cta.label}</Button>
                </div>
              ) : null}
            </div>
          ) : null}
          <ul class="s-features-3-list" data-reveal="">
            {items.map((item, index) => {
              // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
              const title = shown(item.title);
              const text = shown(item.text);
              return (
                <li class="s-features-3-item" key={index}>
                  <Icon name="check" class="s-features-3-tick" />
                  <div class="s-features-3-body">
                    {title ? <h3 class="s-features-3-title">{title}</h3> : null}
                    {text ? <p class="s-features-3-text">{text}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
