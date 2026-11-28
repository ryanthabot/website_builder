import { Container, Section, isSample, shown } from '../../../parts';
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

export default function Location5({ section, content, site, ctx }: LayoutProps) {
  const location = content as ContentOf<'location'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const heading = shown(location.heading);
  const note = shown(location.note);
  const phone = shown(site.phone);
  // A switch the client did not touch is on, as a blank design starts with it on.
  const lines = location.showAddress === false ? [] : addressLines(site.address);
  const hours = location.showHours === false ? [] : (site.hours ?? []);
  return (
    <Section section={section} meta={meta} aria-labelledby={heading ? `${section.id}-heading` : undefined}>
      <Container class="s-location-5-inner">
        {heading ? (
          <h2 id={`${section.id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>
            {heading}
          </h2>
        ) : null}
        {/* A definition list: each detail is a row, its name and then what the client gave. */}
        {lines.length > 0 || phone || hours.length > 0 ? (
          <dl class="s-location-5-list">
            {lines.length > 0 ? (
              <div class="s-location-5-row">
                <dt class="s-location-5-term">Address</dt>
                <dd class="s-location-5-value">
                  <p class="s-location-5-lines">
                    {lines.map((line, index) => (
                      <span class="s-location-5-line" key={index}>
                        {line}
                      </span>
                    ))}
                  </p>
                </dd>
              </div>
            ) : null}
            {phone ? (
              <div class="s-location-5-row">
                <dt class="s-location-5-term">Phone</dt>
                <dd class="s-location-5-value">
                  <a class="s-location-5-phone" href={tel(phone)}>
                    {phone}
                  </a>
                </dd>
              </div>
            ) : null}
            {hours.length > 0 ? (
              <div class="s-location-5-row">
                <dt class="s-location-5-term">Hours</dt>
                <dd class="s-location-5-value">
                  <ul class="s-location-5-hours">
                    {hours.map((row, index) => (
                      <li key={index}>
                        <span class="s-location-5-days">{row.days}</span>
                        <span class="s-location-5-time">{row.time}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {note ? (
          <p class="s-location-5-note" {...isSample(ctx, section.id, 'note', note)}>
            {note}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
