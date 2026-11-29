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

export default function Cta7({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  const second = ready(cta.secondaryButton) ? cta.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-cta-7-inner">
        <h2 id={`${section.id}-heading`} class="ui-heading s-cta-7-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
          {cta.heading}
        </h2>
        {text ? (
          <p class="s-cta-7-text" {...isSample(ctx, section.id, 'text', text)}>
            {text}
          </p>
        ) : null}
        {/* The two ways to go, a list of two: each button as wide as the other and as tall, across the block. With one button it takes one item and no more. */}
        <ul class={second ? 's-cta-7-pair' : 's-cta-7-pair s-cta-7-one'}>
          <li>
            {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
            {cta.button ? <Button href={address(ctx, cta.button.target)}>{cta.button.label}</Button> : null}
          </li>
          {second ? (
            <li>
              <Button variant="secondary" href={address(ctx, second.target)}>{second.label}</Button>
            </li>
          ) : null}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
