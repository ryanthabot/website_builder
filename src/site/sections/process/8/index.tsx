import { Button, Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many steps rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

/** The number of a step, as "01": two digits, as a text of one character is one an audit cannot read over a texture. */
const number = (at: number): string => String(at + 1).padStart(2, '0');

export default function Process8({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-8">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        {/* The steps as a numbered line: each a row with its number at the left, and a hairline over it. The list gives the order. */}
        <ol class="s-process-8-list">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            // The icon the client chose, or a tick where there is none.
            const icon = step.icon !== undefined && step.icon.trim() !== '' ? step.icon : 'check';
            return (
              <li class="s-process-8-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The number of the step. It is drawn, and says nothing: the list gives the order. */}
                <span class="s-process-8-number" aria-hidden="true">{number(index)}</span>
                <div class="s-process-8-body">
                  {title ? (
                    <h3 class="s-process-8-title">
                      <span class="s-process-8-icon" aria-hidden="true">
                        <Icon name={icon} />
                      </span>
                      {/* The mark on the words alone, so the example opens its own element (B.4). */}
                      <span {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>{title}</span>
                    </h3>
                  ) : null}
                  {text ? (
                    <p class="s-process-8-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                      {text}
                    </p>
                  ) : null}
                </div>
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
