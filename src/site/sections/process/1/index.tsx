import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Process1({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-1">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        {/* The steps as a staircase: from 640px each card rises past the one before it, and all stand on one line. The list gives the order. */}
        <ol class="s-process-1-cards">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="ui-card s-process-1-card" key={index} data-reveal={index < 6 ? '' : undefined}>
                {/* The number of the step, two digits, at the top of the step. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-process-1-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div class="s-process-1-body">
                  {title ? (
                    <h3 class="s-process-1-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                      {title}
                    </h3>
                  ) : null}
                  {text ? (
                    <p class="s-process-1-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                      {text}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-1-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
