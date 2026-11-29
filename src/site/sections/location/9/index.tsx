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
function wayThere(link: string | undefined, lines: string[]): string | undefined {
  const url = shown(link);
  if (url) return url;
  return lines.length > 0 ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lines.join(', ')) : undefined;
}

/** One row of the list: a place with its name, what the client gave for it and the way there. */
type Row = { name: string; lines: string[]; hours: { days: string; time: string }[]; href: string | undefined };

/**
 * The places of the section, as rows (issue #217): each place that has an address or hours. A place with neither is
 * drawn for nobody. The switches of the section hold for each place as they hold for the site's own address and hours.
 * With no place that has something to show, the list is empty, and the section draws the one place the site holds.
 */
function placeRows(location: ContentOf<'location'>, site: SiteContent): Row[] {
  return (location.places ?? []).flatMap((place): Row[] => {
    const lines = location.showAddress === false ? [] : kept([shown(place.address)]);
    const hours = location.showHours === false ? [] : (place.hours ?? []);
    if (lines.length === 0 && hours.length === 0) return [];
    // A place with no name of its own is named with the business name, as the one place of the site is.
    return [{ name: shown(place.name) ?? site.businessName, lines, hours, href: wayThere(place.directionsUrl, lines) }];
  });
}

export default function Location9({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  const places = placeRows(location, site);
  /*
   * A row for a place, as the row of a list of locations: its name, then its address, its hours and the way there,
   * each in a cell of its own. Where the client gave several places, the list holds them; where they gave none, it
   * holds the one place the site carries, named with the business name.
   */
  const rows: Row[] = places.length > 0 ? places : lines.length > 0 || hours.length > 0 ? [{ name: site.businessName, lines, hours, href: wayThere(location.directionsUrl, lines) }] : [];
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-9-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {rows.map((row, at) => (
          <div class="s-location-9-row" key={at}>
            <p class="s-location-9-name">{row.name}</p>
            {row.lines.length > 0 ? (
              <div class="s-location-9-cell">
                <p class="ui-eyebrow">Address</p>
                <p class="s-location-9-lines">
                  {row.lines.map((line, index) => (
                    <span class="s-location-9-line" key={index}>
                      {line}
                    </span>
                  ))}
                </p>
              </div>
            ) : null}
            {row.hours.length > 0 ? (
              <div class="s-location-9-cell">
                <p class="ui-eyebrow">Hours</p>
                <ul class="s-location-9-hours">
                  {row.hours.map((row_, index) => (
                    <li key={index}>
                      <span class="s-location-9-days">{row_.days}</span>
                      <span class="s-location-9-time">{row_.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {row.href ? (
              <div class="s-location-9-cell">
                <Button href={row.href}>Get directions</Button>
              </div>
            ) : null}
          </div>
        ))}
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
