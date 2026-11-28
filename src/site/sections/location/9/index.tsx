import { Button, Container, Section, isSample, shown } from '../../../parts';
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

/** Where the button goes: the link the client gave, or a search for the address they typed, which a phone opens in its maps app. */
function directions(location: ContentOf<'location'>, lines: string[]): string | undefined {
  const url = shown(location.directionsUrl);
  if (url) return url;
  return lines.length > 0 ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lines.join(', ')) : undefined;
}

export default function Location9({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  const href = directions(location, lines);
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-9-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {/*
          * A row for a place, as the row of a list of locations: its name, then its address, its hours and the way there,
          * each in a cell of its own. The content carries one address and one set of hours (B.1), so today the list holds
          * the one place the client gave, named with the business name.
          */}
        {lines.length > 0 || hours.length > 0 ? (
          <div class="s-location-9-row">
            <p class="s-location-9-name">{site.businessName}</p>
            {lines.length > 0 ? (
              <div class="s-location-9-cell">
                <p class="ui-eyebrow">Address</p>
                <p class="s-location-9-lines">
                  {lines.map((line, index) => (
                    <span class="s-location-9-line" key={index}>
                      {line}
                    </span>
                  ))}
                </p>
              </div>
            ) : null}
            {hours.length > 0 ? (
              <div class="s-location-9-cell">
                <p class="ui-eyebrow">Hours</p>
                <ul class="s-location-9-hours">
                  {hours.map((row, index) => (
                    <li key={index}>
                      <span class="s-location-9-days">{row.days}</span>
                      <span class="s-location-9-time">{row.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {href ? (
              <div class="s-location-9-cell">
                <Button href={href}>Get directions</Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {note ? (
          <p class="s-location-9-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
