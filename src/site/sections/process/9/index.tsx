import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many rows rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Process9({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-9-inner">
        {/* The heading and the button stand in a column of their own, so that from 900px they can stay in view while
            the steps scroll beside them. Nothing here is revealed: a box that moves cannot stay in view. */}
        <div class="s-process-9-aside">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
          {process.cta ? (
            <div class="s-process-9-actions">
              <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
            </div>
          ) : null}
        </div>
        <ol class="s-process-9-list">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="s-process-9-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The number of the step. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-process-9-number" aria-hidden="true">{index + 1}</span>
                <div class="s-process-9-body">
                  {title ? (
                    <h3 class="s-process-9-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                      {title}
                    </h3>
                  ) : null}
                  {text ? (
                    <p class="s-process-9-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                      {text}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Container>
    </Section>
  );
}

export { meta };
