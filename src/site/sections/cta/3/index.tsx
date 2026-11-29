import { Button, Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Cta3({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-cta-3-row">
        <div class="s-cta-3-text">
          <h2 id={`${section.id}-heading`} class="ui-heading s-cta-3-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
            {cta.heading}
          </h2>
          {text ? (
            <p class="s-cta-3-line" {...isSample(ctx, section.id, 'text', text)}>
              {text}
            </p>
          ) : null}
        </div>
        <div class="s-cta-3-actions">
          {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
          {cta.button ? <Button href={address(ctx, cta.button.target)}>{cta.button.label}</Button> : null}
          {cta.secondaryButton ? (
            <Button variant="secondary" href={address(ctx, cta.secondaryButton.target)}>
              {cta.secondaryButton.label}
            </Button>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
