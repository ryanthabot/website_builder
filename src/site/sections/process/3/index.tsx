import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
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
        {/* The bar as a phone sees it: the circles joined by a line, with the steps as a list under it. It repeats the
            numbers of the list, so it is hidden from a screen reader, which has the list. */}
        <div class="s-process-3-bar" aria-hidden="true">
          {steps.map((_step, index) => (
            <span class="s-process-3-bar-item" key={index}>
              {index < steps.length - 1 ? <span class="s-process-3-join"></span> : null}
              <span class="s-process-3-dot">{index + 1}</span>
            </span>
          ))}
        </div>
        <ol class="s-process-3-list">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="s-process-3-step" key={index} data-reveal={index < 6 ? '' : undefined}>
                {/* From 1024px the line from this circle to the next. It is drawn, and says nothing. */}
                {index < steps.length - 1 ? <span class="s-process-3-join" aria-hidden="true"></span> : null}
                <span class="s-process-3-dot" aria-hidden="true">{index + 1}</span>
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
