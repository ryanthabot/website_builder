import { Container, Icon, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, SiteContent } from '../../../spec/content';
import { meta } from './meta';

/** The texts that are there: an optional one that is blank counts as missing (E.4). */
const kept = (parts: (string | undefined)[]): string[] => parts.filter((part): part is string => part !== undefined);

/** The lines of the address as the client typed them. The town stands on one line with the region and the postal code. */
function addressLines(address: SiteContent['address']): string[] {
  if (!address) return [];
  const region = kept([shown(address.region), shown(address.postalCode)]).join(' ');
  return [...kept([shown(address.line1), shown(address.line2)]), [shown(address.city), region].filter(Boolean).join(', ')].filter(Boolean);
}

export default function Location4({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-4-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {lines.length > 0 || hours.length > 0 ? (
          <div class="s-location-4-grid">
            {lines.length > 0 ? (
              <div class="s-location-4-col">
                <p class="ui-eyebrow s-location-4-label">
                  <Icon name="map-pin" class="s-location-4-icon" />
                  Address
                </p>
                <p class="s-location-4-lines">
                  {lines.map((line, index) => (
                    <span class="s-location-4-line" key={index}>
                      {line}
                    </span>
                  ))}
                </p>
              </div>
            ) : null}
            {hours.length > 0 ? (
              <div class="s-location-4-col">
                <p class="ui-eyebrow s-location-4-label">
                  <Icon name="clock" class="s-location-4-icon" />
                  Hours
                </p>
                <ul class="s-location-4-rows">
                  {hours.map((row, index) => (
                    <li key={index}>
                      <span class="s-location-4-days">{row.days}</span>
                      <span class="s-location-4-time">{row.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
        {note ? (
          <p class="s-location-4-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
