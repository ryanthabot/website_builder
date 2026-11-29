import { Button, Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Cta1({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-cta-1-inner">
        <div class="s-cta-1-block">
          <h2 id={`${section.id}-heading`} class="ui-heading s-cta-1-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
            {cta.heading}
          </h2>
          {text ? (
            <p class="s-cta-1-text" {...isSample(ctx, section.id, 'text', text)}>
              {text}
            </p>
          ) : null}
          <div class="s-cta-1-actions">
            {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
            {cta.button ? <Button href={address(ctx, cta.button.target)}>{cta.button.label}</Button> : null}
            {/* The second way to go is a quiet link beside the first, inside the block: a button belongs to its block (issue #269, decision B). */}
            {cta.secondaryButton ? (
              <Button variant="ghost" href={address(ctx, cta.secondaryButton.target)}>
                {cta.secondaryButton.label}
              </Button>
            ) : null}
          </div>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
