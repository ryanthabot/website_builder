import { Chip, Container, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Location3({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  // The towns this section names. When it names none, the areas the site names.
  const areas = location.areas && location.areas.length > 0 ? location.areas : (site.areas ?? []);
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-3-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {note ? (
          <p class="s-location-3-line" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
        {areas.length > 0 ? (
          <ul class="s-location-3-pills">
            {areas.map((area, index) => (
              <li key={index}>
                <Chip class="s-location-3-pill">{area}</Chip>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
