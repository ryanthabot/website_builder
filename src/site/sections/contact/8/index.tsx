import { Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Contact8({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-8-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
        {/* No card: the fields and the button share one row on a wide screen, and stand one under another on a phone. */}
        <div class="s-contact-8-form" data-action-watch="form">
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
            <div class="s-contact-8-row">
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
              {fields.message ? (
                <div class="ui-field">
                  <label for={id('message')}>Message</label>
                  {/* One line in the row: the message starts as one line and grows as the visitor writes. */}
                  <textarea id={id('message')} name="message" rows={1} maxlength={2000}></textarea>
                </div>
              ) : null}
              <button type="submit" class="ui-btn ui-btn-primary s-contact-8-send">
                Send request
              </button>
            </div>
            <p class="ui-form-note" data-form-note="" role="alert"></p>
          </form>
        </div>
        {phone || email || hours.length > 0 ? (
          <p class="s-contact-8-ways">
            {phone ? (
              <a class="s-contact-8-link" href={tel(phone)}>
                {phone}
              </a>
            ) : null}
            {email ? (
              <a class="s-contact-8-link" href={'mailto:' + email}>
                {email}
              </a>
            ) : null}
            {hours.map((row, index) => (
              <span class="s-contact-8-hours" key={index}>
                {row.days}: {row.time}
              </span>
            ))}
          </p>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
