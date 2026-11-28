import { Card, Container, Icon, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, SiteContent } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

/** The texts that are there: an optional one that is blank counts as missing (E.4). */
const kept = (parts: (string | undefined)[]): string[] => parts.filter((part): part is string => part !== undefined);

/** The lines of the address as the client typed them. The town stands on one line with the region and the postal code. */
function addressLines(address: SiteContent['address']): string[] {
  if (!address) return [];
  const region = kept([shown(address.region), shown(address.postalCode)]).join(' ');
  return [...kept([shown(address.line1), shown(address.line2)]), [shown(address.city), region].filter(Boolean).join(', ')].filter(Boolean);
}

export default function Contact6({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  const lines = addressLines(site.address);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-6-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
        {/* A card for each way to reach the business. One with nothing the client gave is left out. */}
        {phone || email || lines.length > 0 || hours.length > 0 ? (
          <div class="s-contact-6-cards">
            {phone ? (
              <Card class="s-contact-6-card">
                <span class="s-contact-6-tile">
                  <Icon name="phone" />
                </span>
                <p class="ui-eyebrow">Phone</p>
                <p class="s-contact-6-value">
                  <a class="s-contact-6-link" href={tel(phone)}>
                    {phone}
                  </a>
                </p>
              </Card>
            ) : null}
            {email ? (
              <Card class="s-contact-6-card">
                <span class="s-contact-6-tile">
                  <Icon name="mail" />
                </span>
                <p class="ui-eyebrow">Email</p>
                <p class="s-contact-6-value">
                  <a class="s-contact-6-link" href={'mailto:' + email}>
                    {email}
                  </a>
                </p>
              </Card>
            ) : null}
            {lines.length > 0 || hours.length > 0 ? (
              <Card class="s-contact-6-card">
                <span class="s-contact-6-tile">
                  <Icon name="map-pin" />
                </span>
                <p class="ui-eyebrow">{lines.length > 0 ? 'Address' : 'Hours'}</p>
                {lines.length > 0 ? (
                  <p class="s-contact-6-value s-contact-6-lines">
                    {lines.map((line, index) => (
                      <span class="s-contact-6-line" key={index}>
                        {line}
                      </span>
                    ))}
                  </p>
                ) : null}
                {hours.length > 0 ? (
                  <ul class="s-contact-6-hours">
                    {hours.map((row, index) => (
                      <li key={index}>
                        <span class="s-contact-6-days">{row.days}</span>
                        <span class="s-contact-6-time">{row.time}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            ) : null}
          </div>
        ) : null}
        <div class="s-contact-6-form" data-action-watch="form">
          <form
            class="ui-form ui-form-card"
            data-inquiry=""
            novalidate
            action="/api/inquiry"
            method="post"
            data-email={email ?? ''}
            data-phone={phone}
            data-success-text={successText ?? ''}
          >
            <input type="text" name="website" value="" tabindex={-1} autocomplete="off" aria-hidden="true" hidden />
            {/* The short questions stand two abreast from 760px; the message takes the whole width under them. */}
            <div class="s-contact-6-fields">
              <div class="ui-field">
                <label for={id('name')}>Name</label>
                <input id={id('name')} name="name" type="text" required autocomplete="name" maxlength={80} />
              </div>
              <div class="ui-field">
                <label for={id('email')}>Email</label>
                <input id={id('email')} name="email" type="email" required autocomplete="email" maxlength={120} />
              </div>
              {fields.phone ? (
                <div class="ui-field">
                  <label for={id('phone')}>Phone</label>
                  <input id={id('phone')} name="phone" type="tel" autocomplete="tel" maxlength={30} />
                </div>
              ) : null}
              {fields.service ? (
                <div class="ui-field">
                  <label for={id('service')}>What do you need?</label>
                  <select id={id('service')} name="service">
                    <option value="">Choose</option>
                  </select>
                </div>
              ) : null}
              {fields.date ? (
                <div class="ui-field">
                  <label for={id('date')}>Date</label>
                  <input id={id('date')} name="date" type="date" />
                </div>
              ) : null}
              {fields.time ? (
                <div class="ui-field">
                  <label for={id('time')}>Time</label>
                  <input id={id('time')} name="time" type="time" />
                </div>
              ) : null}
              {fields.partySize ? (
                <div class="ui-field">
                  <label for={id('party')}>How many people?</label>
                  <input id={id('party')} name="party" type="number" min={1} max={99} />
                </div>
              ) : null}
            </div>
            {fields.message ? (
              <div class="ui-field">
                <label for={id('message')}>Message</label>
                <textarea id={id('message')} name="message" rows={3} maxlength={2000}></textarea>
              </div>
            ) : null}
            <button type="submit" class="ui-btn ui-btn-primary">Send request</button>
            <p class="ui-form-note" data-form-note="" role="alert"></p>
          </form>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
