import { Button, Container, Icon, Photo, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many steps rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Process10({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-10">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <ol class="s-process-10-grid">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            // The icon the client chose, or a tick where there is none.
            const icon = step.icon !== undefined && step.icon.trim() !== '' ? step.icon : 'check';
            return (
              <li class="s-process-10-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/*
                  The frame of the step holds the photograph the client chose, filling it (issue #217); where there is none the frame is
                  a short tile and holds the icon of the step, where a picture would stand. The first step's photograph comes at the
                  portrait shape, as the largest one on a wide page; the others at the card shape.
                */}
                <div class={`s-process-10-frame${step.photo ? '' : ' s-process-10-tile'}`}>
                  {step.photo ? (
                    <Photo ctx={ctx} photo={step.photo} slot={meta.slots[index === 0 ? 0 : 1]} class="s-process-10-photo" />
                  ) : (
                    <Icon name={icon} class="s-process-10-icon" />
                  )}
                </div>
                <div class="s-process-10-body">
                  {/* The number of the step. It is drawn, and says nothing: the list gives the order. */}
                  <p class="s-process-10-number" aria-hidden="true">{index + 1}</p>
                  {title ? (
                    <h3 class="s-process-10-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                      {title}
                    </h3>
                  ) : null}
                  {text ? (
                    <p class="s-process-10-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                      {text}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-10-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
