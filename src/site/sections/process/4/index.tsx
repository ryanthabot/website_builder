import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Process4({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-4">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <div class="s-process-4-timeline">
          {/* The line down the middle, which the rows alternate around. It is drawn, and says nothing. */}
          <span class="s-process-4-line" aria-hidden="true"></span>
          <ol class="s-process-4-list">
            {steps.map((step, index) => {
              // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
              const title = shown(step.title);
              const text = shown(step.text);
              return (
                <li class="s-process-4-step" key={index} data-reveal={index < 6 ? '' : undefined}>
                  <span class="s-process-4-number" aria-hidden="true">{index + 1}</span>
                  <div class="s-process-4-body">
                    {title ? (
                      <h3 class="s-process-4-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                        {title}
                      </h3>
                    ) : null}
                    {text ? (
                      <p class="s-process-4-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                        {text}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        {process.cta ? (
          <div class="s-process-4-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
