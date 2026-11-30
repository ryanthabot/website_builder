import { Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { formatDate, isoDate, parseDate } from '../../../spec/date';
import { meta } from './meta';

/** How many steps rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

/** The number of a step, as "01". */
const number = (at: number): string => String(at).padStart(2, '0');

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
  // A value stands on the line only with its title.
  const values = (about.values ?? []).filter((value) => shown(value.title));
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const quotation = shown(about.pullQuote?.text);
  const attribution = shown(about.pullQuote?.attribution);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-about-5">
        <div class="s-about-5-grid">
          {/* The heading, and with it the story when the line holds the steps. */}
          <div class="s-about-5-side">
            <SectionHeading id={section.id} section={section} ctx={ctx} heading={about.heading} />
            {values.length > 0 ? (
              <div class="s-about-5-story">
                {paragraphs.map((paragraph, index) => (
                  <p class="s-about-5-paragraph" key={index} {...isSample(ctx, section.id, 'paragraphs.' + index, paragraph)}>
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
          <div class="s-about-5-main">
            {/*
              * Down the line: the values as numbered steps when the wording has any; else the story as its dated moments.
              * The line is the border of the list, so nothing stands between it and a reader that a check cannot measure.
              */}
            {values.length > 0 ? (
              <ol class="s-about-5-line">
                {values.map((value, index) => {
                  const title = shown(value.title);
                  const text = shown(value.text);
                  return (
                    <li class="s-about-5-step" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                      {/* The number of the step. It is drawn, and says nothing: the list gives the order. */}
                      <span class="s-about-5-number" aria-hidden="true">{number(index + 1)}</span>
                      <h3 class="s-about-5-title" {...isSample(ctx, section.id, 'values.' + index + '.title', title)}>
                        {title}
                      </h3>
                      {text ? (
                        <p class="s-about-5-text" {...isSample(ctx, section.id, 'values.' + index + '.text', text)}>
                          {text}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            ) : paragraphs.length > 0 ? (
              <ol class="s-about-5-line">
                {paragraphs.map((paragraph, index) => {
                  const date = momentDate(about.dates, index);
                  return (
                    <li class="s-about-5-step s-about-5-moment" key={index} data-reveal={index < REVEALED ? '' : undefined}>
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
          </div>
          {quotation ? (
            /* What a client said, in their words, and who said it: under the story at the left, and under the line on a phone. */
            <blockquote class="s-about-5-quote">
              <p class="s-about-5-said" {...isSample(ctx, section.id, 'pullQuote.text', quotation)}>
                {quotation}
              </p>
              {attribution ? <footer class="s-about-5-by">{attribution}</footer> : null}
            </blockquote>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
