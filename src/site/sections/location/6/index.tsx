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

/** The address a phone dials: the number with nothing in it but digits and a leading plus. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Location6({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  const phone = shown(site.phone);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  const address = lines.length > 0;
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-6-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {/* One line, and it wraps: where, how to call, and when. An icon tells each from the next. */}
        {address || phone || hours.length > 0 ? (
          <p class="s-location-6-line">
            {address ? (
              <span class="s-location-6-piece">
                <Icon name="map-pin" class="s-location-6-icon" />
                <span class="s-location-6-text">{lines.join(', ')}</span>
              </span>
            ) : null}
            {phone ? (
              <span class="s-location-6-piece">
                <Icon name="phone" class="s-location-6-icon" />
                <a class="s-location-6-link" href={tel(phone)}>
                  {phone}
                </a>
              </span>
            ) : null}
            {hours.length > 0 ? (
              <span class="s-location-6-piece">
                <Icon name="clock" class="s-location-6-icon" />
                <span class="s-location-6-text">{hours.map((row) => [row.days, row.time].filter(Boolean).join(' ')).join(', ')}</span>
              </span>
            ) : null}
          </p>
        ) : null}
        {note ? (
          <p class="s-location-6-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
