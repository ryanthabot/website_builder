import { Button, Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { Button as ButtonContent, ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where a button goes. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** A button is drawn only with its words and a target: one without either is left out. */
const ready = (button: ButtonContent | undefined): button is ButtonContent =>
  button !== undefined && shown(button.label) !== undefined && shown(button.target) !== undefined;

export default function Cta6({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  const second = ready(cta.secondaryButton) ? cta.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-cta-6-inner">
        {/* The largest type the theme has, and one button to match. The second way to go is a quiet link beside it, or under it on a phone. */}
        <h2 id={`${section.id}-heading`} class="ui-heading s-cta-6-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
          {cta.heading}
        </h2>
        {text ? (
          <p class="s-cta-6-text" {...isSample(ctx, section.id, 'text', text)}>
            {text}
          </p>
        ) : null}
        <div class="s-cta-6-action">
          {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
          {cta.button ? (
            <Button class="s-cta-6-big" href={address(ctx, cta.button.target)}>
              {cta.button.label}
            </Button>
          ) : null}
          {/* The second way to go is a quiet link beside the large button, or under it on a phone, where the button is as wide as the page. */}
          {second ? (
            <Button variant="ghost" href={address(ctx, second.target)}>
              {second.label}
            </Button>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
