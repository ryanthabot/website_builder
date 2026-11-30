import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Process2({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-2-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <ol class="s-process-2-list">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="s-process-2-step" key={index} data-reveal={index < 6 ? '' : undefined}>
                {/* The number of the step, two digits as a ledger writes them. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-process-2-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                {title ? (
                  <h3 class="s-process-2-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                    {title}
                  </h3>
                ) : null}
                {text ? (
                  <p class="s-process-2-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                    {text}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-2-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
