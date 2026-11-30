import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page (E.1). */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Process3({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-3">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <ol class="s-process-3-list">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="s-process-3-step" key={index} data-reveal={index < 6 ? '' : undefined}>
                {/* From this node to the next: the line. It is drawn, and says nothing. */}
                {index < steps.length - 1 ? <span class="s-process-3-join" aria-hidden="true"></span> : null}
                {/* The node of the step: the icon the client chose for it, or its number when they chose none. The list says the number to a screen reader. */}
                <span class="s-process-3-dot" aria-hidden="true">
                  {shown(step.icon) ? <Icon name={step.icon!} /> : index + 1}
                </span>
                {title ? (
                  <h3 class="s-process-3-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                    {title}
                  </h3>
                ) : null}
                {text ? (
                  <p class="s-process-3-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                    {text}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-3-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
