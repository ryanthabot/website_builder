import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many tiles rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Process8({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-8">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <ol class="s-process-8-grid">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            // The icon the client chose, or a tick where there is none.
            const icon = step.icon !== undefined && step.icon.trim() !== '' ? step.icon : 'check';
            return (
              <li class="s-process-8-tile" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <div class="s-process-8-top">
                  <span class="s-process-8-icon" aria-hidden="true">
                    <Icon name={icon} />
                  </span>
                  {/* The number of the step. It is drawn, and says nothing: the list gives the order. */}
                  <span class="s-process-8-number" aria-hidden="true">{index + 1}</span>
                </div>
                {title ? (
                  <h3 class="s-process-8-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                    {title}
                  </h3>
                ) : null}
                {text ? (
                  <p class="s-process-8-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                    {text}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-8-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
