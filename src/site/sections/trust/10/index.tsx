import { Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Trust10({ section, content, ctx }: LayoutProps) {
  const trust = content as ContentOf<'trust'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const heading = shown(trust.heading);
  /*
   * The one short line of the strip is the heading. When there is none, the first thing people can trust the business
   * for stands in its place: the content carries no other line a newspaper or a partner could have written.
   */
  const badges = trust.badges ?? [];
  const line = heading ?? badges[0]?.text;
  const logo = (trust.logos ?? [])[0];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-trust-10-inner">
        {/* With no line and no logo the strip holds nothing. */}
        {line || logo ? (
          <figure class="s-trust-10-quote">
            {line ? (
              <blockquote class="s-trust-10-text">
                {heading ? (
                  <h2 id={`${section.id}-heading`} class="ui-heading s-trust-10-heading" {...isSample(ctx, section.id, 'heading', heading)}>
                    {heading}
                  </h2>
                ) : (
                  <p class="s-trust-10-line">{line}</p>
                )}
              </blockquote>
            ) : null}
            {logo ? <Photo ctx={ctx} photo={logo} slot={meta.slots[0]} class="s-trust-10-logo" /> : null}
          </figure>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
