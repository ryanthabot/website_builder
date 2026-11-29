import { Button, Container, Icon, Section, isSample, shown } from '../../../parts';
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

export default function Cta9({ section, content, ctx }: LayoutProps) {
  const cta = content as ContentOf<'cta'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const text = shown(cta.text);
  const second = ready(cta.secondaryButton) ? cta.secondaryButton : undefined;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-cta-9-inner">
        {/* The tile stands over the heading. Its arrow is the icon set's, and it is kept from assistive technology, as the Icon is. */}
        <span class="s-cta-9-tile">
          <Icon name="arrow-right" />
        </span>
        <h2 id={`${section.id}-heading`} class="ui-heading s-cta-9-heading" {...isSample(ctx, section.id, 'heading', cta.heading)}>
          {cta.heading}
        </h2>
        {text ? (
          <p class="s-cta-9-text" {...isSample(ctx, section.id, 'text', text)}>
            {text}
          </p>
        ) : null}
        <div class="s-cta-9-actions">
          {/* The builder's form takes the button away when nowhere is chosen for it to go and its words are cleared, so it is asked for (issue #328). */}
          {cta.button ? <Button href={address(ctx, cta.button.target)}>{cta.button.label}</Button> : null}
          {second ? <Button variant="secondary" href={address(ctx, second.target)}>{second.label}</Button> : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
