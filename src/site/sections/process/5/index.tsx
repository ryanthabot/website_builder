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

/**
 * The hour a title begins with, as the client wrote it, and the words that follow it: "09:00 The flowers arrive" gives
 * "09:00" and "The flowers arrive". The hour may carry its morning or its afternoon, and a mark may stand in place of
 * the space between the two.
 */
const HOUR = /^(\d{1,2}):(\d{2})((?:\s?(?:am|pm|a\.m\.|p\.m\.))?)\s*[·•—–-]?\s+(.+)$/i;

/**
 * The hour a title begins with: as the client wrote it (`shown`), as a machine reads it (`machine`, "09:00" or "21:30"),
 * and the words that follow (`words`). `undefined` when the title begins with no hour: it is a title whole then, and
 * its row keeps the number of its step.
 */
function hourOf(title: string): { shown: string; machine: string; words: string } | undefined {
  const found = HOUR.exec(title);
  if (!found) return undefined;
  let hour = Number(found[1]);
  const part = found[3]!.toLowerCase();
  // An hour of twelve before noon is the first of the morning; one before "pm" is one of the afternoon.
  if (part.startsWith('p') && hour < 12) hour += 12;
  if (part.startsWith('a') && hour === 12) hour = 0;
  const shown = title.slice(0, title.length - found[4]!.length).trim();
  return { shown, machine: `${String(hour).padStart(2, '0')}:${found[2]}`, words: found[4]! };
}

/** The number of a step, as "01". */
const number = (at: number): string => String(at).padStart(2, '0');

export default function Process5({ section, content, ctx }: LayoutProps) {
  const process = content as ContentOf<'process'>;
  const steps = process.steps ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-process-5">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={process.heading} intro={process.intro} />
        {steps.length > 0 ? (
          <ol class="s-process-5-rows">
            {steps.map((step, index) => {
              // A text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
              const title = shown(step.title);
              const text = shown(step.text);
              const at = title ? hourOf(title) : undefined;
              return (
                <li class="s-process-5-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                  {/*
                    * A row of the ledger has three cells: the hour in the column of the hours, the words of the title after it,
                    * and the line of the step. The hour is the one the title began with. A title that begins with no hour
                    * stands whole in the second cell, and the number of its step is drawn in the first: it is drawn, and says
                    * nothing. The element that holds the words of a title carries the mark of a line that still shows its
                    * example, as every such element holds its text directly (E.4).
                    */}
                  {title ? (
                    at ? (
                      <time class="s-process-5-when" datetime={at.machine}>
                        {at.shown}
                      </time>
                    ) : (
                      <span class="s-process-5-when" aria-hidden="true">
                        {number(index + 1)}
                      </span>
                    )
                  ) : null}
                  {title ? (
                    <h3 class="s-process-5-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                      {at ? at.words : title}
                    </h3>
                  ) : null}
                  {text ? (
                    <p class="s-process-5-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                      {text}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
        {process.cta ? (
          <div class="s-process-5-actions">
            <Button href={address(ctx, process.cta.target)}>{process.cta.label}</Button>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
