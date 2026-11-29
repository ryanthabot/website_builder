import { Container, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { formatDate, isoDate, parseDate } from '../../../spec/date';
import { meta } from './meta';

/** How many moments rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

/**
 * The date of a moment, as the page shows it, or `undefined` when the moment has none: its date is left out, blank, or
 * not a date (date.ts), which the wording's own check reports before a design can be sent.
 */
function momentDate(dates: string[] | undefined, index: number): { machine: string; shown: string } | undefined {
  // A draft may hold a value of another kind where a date should be: the page draws none, whatever it is.
  const typed = dates?.[index];
  const date = typeof typed === 'string' ? parseDate(typed) : undefined;
  return date ? { machine: isoDate(date), shown: formatDate(date) } : undefined;
}

export default function About5({ section, content, ctx }: LayoutProps) {
  const about = content as ContentOf<'about'>;
  const paragraphs = about.paragraphs ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-5">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
        {paragraphs.length > 0 ? (
          <ol class="s-about-5-line">
            {paragraphs.map((paragraph, index) => {
              const date = momentDate(about.dates, index);
              return (
                <li class="s-about-5-moment" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                  {/* The dot on the line. It is drawn, and says nothing: the list gives the order. */}
                  <span class="s-about-5-dot" aria-hidden="true"></span>
                  {/* When the moment happened, as the client typed it: in a form a machine reads, and in words. */}
                  {date ? (
                    <p class="s-about-5-date">
                      <time datetime={date.machine}>{date.shown}</time>
                    </p>
                  ) : null}
                  <p class="s-about-5-text" {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                    {paragraph}
                  </p>
                </li>
              );
            })}
          </ol>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
