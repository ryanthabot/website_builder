import { Button, Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

/** How many steps rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Process6({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-6">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        <ol class="s-process-6-path">
          {steps.map((step, index) => {
            // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
            const title = shown(step.title);
            const text = shown(step.text);
            return (
              <li class="s-process-6-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                {/* The two triangles that make the chevron, each of borders. They are drawn, and say nothing. */}
                <span class="s-process-6-notch" aria-hidden="true"></span>
                <span class="s-process-6-point" aria-hidden="true"></span>
                <span class="s-process-6-number" aria-hidden="true">{index + 1}</span>
                {title ? (
                  <h3 class="s-process-6-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                    {title}
                  </h3>
                ) : null}
                {text ? (
                  <p class="s-process-6-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                    {text}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {process.cta ? (
          <div class="s-process-6-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
