import { Button, Card, Container, Icon, Section, isSample, shown } from '../../../parts';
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

/** The address a phone dials: the number with nothing in it but digits and a leading plus. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Location8({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  const phone = shown(site.phone);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  const href = directions(location, lines);
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-8-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {/* A card for each way to find the business. One with nothing the client gave is left out. */}
        {lines.length > 0 || phone || hours.length > 0 ? (
          <div class="s-location-8-cards">
            {lines.length > 0 ? (
              <Card class="s-location-8-card">
                <span class="s-location-8-tile">
                  <Icon name="map-pin" />
                </span>
                <p class="ui-eyebrow">Address</p>
                <p class="s-location-8-lines">
                  {lines.map((line, index) => (
                    <span class="s-location-8-line" key={index}>
                      {line}
                    </span>
                  ))}
                </p>
                {href ? (
                  <div class="s-location-8-more">
                    <Button href={href}>Get directions</Button>
                  </div>
                ) : null}
              </Card>
            ) : null}
            {phone ? (
              <Card class="s-location-8-card">
                <span class="s-location-8-tile">
                  <Icon name="phone" />
                </span>
                <p class="ui-eyebrow">Phone</p>
                <p class="s-location-8-lines">
                  <a class="s-location-8-phone" href={tel(phone)}>
                    {phone}
                  </a>
                </p>
              </Card>
            ) : null}
            {hours.length > 0 ? (
              <Card class="s-location-8-card">
                <span class="s-location-8-tile">
                  <Icon name="clock" />
                </span>
                <p class="ui-eyebrow">Hours</p>
                <ul class="s-location-8-hours">
                  {hours.map((row, index) => (
                    <li key={index}>
                      <span class="s-location-8-days">{row.days}</span>
                      <span class="s-location-8-time">{row.time}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
        ) : null}
        {note ? (
          <p class="s-location-8-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
