import { Button, Card, Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef, SiteContent } from '../../../spec/content';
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

export default function Location10({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  const phone = shown(site.phone);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  const href = directions(location, lines);
  /*
   * The photograph of the shop. The content format gives a location section no photo (B.1), and its row of Appendix L
   * asks for one: the photo is read where the format will carry it, under "photo", and until then none is drawn and the
   * card stands on the band alone. A grey placeholder is never drawn in its place.
   */
  const photo = (location as { photo?: PhotoRef }).photo;
  // With nothing the client gave there is no card: an empty card is drawn for nobody.
  const filled = Boolean(heading) || lines.length > 0 || Boolean(href || phone) || hours.length > 0 || Boolean(note);
  const actions = href || phone;
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      {/* The photo runs from edge to edge and the veil lies over it. Both take no pointer, and no word stands on either: every word is on the card. */}
      {photo ? <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} class="s-location-10-photo" /> : null}
      {photo ? <div class="s-location-10-veil" aria-hidden="true" /> : null}
      {filled ? (
        <Container class="s-location-10-inner">
          <Card class="s-location-10-card">
            {heading ? (
              <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
                {heading}
              </h2>
            ) : null}
            {lines.length > 0 ? (
              <p class="s-location-10-lines">
                {lines.map((line, index) => (
                  <span class="s-location-10-line" key={index}>
                    {line}
                  </span>
                ))}
              </p>
            ) : null}
            {actions ? (
              <div class="s-location-10-actions">
                {href ? <Button href={href}>Get directions</Button> : null}
                {phone ? <Button variant="secondary" href={tel(phone)}>{phone}</Button> : null}
              </div>
            ) : null}
            {hours.length > 0 ? (
              <div class="s-location-10-hours">
                <p class="ui-eyebrow">Hours</p>
                <ul class="s-location-10-rows">
                  {hours.map((row, index) => (
                    <li key={index}>
                      <span class="s-location-10-days">{row.days}</span>
                      <span class="s-location-10-time">{row.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {note ? (
              <p class="s-location-10-note" {...isSample(ctx, section.id, 'note', note)}>
                {note}
              </p>
            ) : null}
          </Card>
        </Container>
      ) : null}
    </Section>
  );
}

export { meta };
