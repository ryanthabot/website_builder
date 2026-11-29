import { Button, Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Cta4({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  return (
    <Section section={section} meta={meta}>
      <Photo ctx={ctx} photo={cta.photo} slot={meta.slots[0]} class="s-cta-4-photo" />
      <div class="s-cta-4-veil">
        <Container>
          <div class="s-cta-4-plate">
            <h2 id={`${section.id}-heading`} class="ui-heading s-cta-4-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
              {cta.heading}
            </h2>
            {text ? (
              <p class="s-cta-4-text" {...isSample(ctx, section.id, 'text', text)}>
                {text}
              </p>
            ) : null}
            <div class="s-cta-4-actions">
              {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
              {cta.button ? <Button href={address(ctx, cta.button.target)}>{cta.button.label}</Button> : null}
              {cta.secondaryButton ? (
                <Button variant="secondary" href={address(ctx, cta.secondaryButton.target)}>
                  {cta.secondaryButton.label}
                </Button>
              ) : null}
            </div>
          </div>
        </Container>
      </div>
    </Section>
  );
}

export { meta };
