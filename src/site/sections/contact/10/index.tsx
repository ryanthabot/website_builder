import { Container, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Contact10({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  const ways = Boolean(phone || email || hours.length > 0);
  // The numbers of the parts that are on the page, two digits each, so a part keeps its number when one before it is left out.
  let count = 0;
  const number = (): string => String(++count).padStart(2, '0');
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-10-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
        <div class="s-contact-10-form" data-action-watch="form">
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
            {/* The contact details. A part with nothing the client gave is left out. */}
            {ways ? (
              <div class="s-contact-10-part">
                <h3 class="s-contact-10-title">
                  <span class="s-contact-10-number" aria-hidden="true">
                    {number()}
                  </span>
                  Contact details
                </h3>
                <ul class="s-contact-10-ways">
                  {phone ? (
                    <li>
                      <a class="s-contact-10-link" href={tel(phone)}>
                        {phone}
                      </a>
                    </li>
                  ) : null}
                  {email ? (
                    <li>
                      <a class="s-contact-10-link" href={'mailto:' + email}>
                        {email}
                      </a>
                    </li>
                  ) : null}
                  {hours.map((row, index) => (
                    <li key={index}>
                      <span class="s-contact-10-hours">{row.days}: {row.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {/* The request: every question the content asks for, with the name and the email first. */}
            <div class="s-contact-10-part">
              <h3 class="s-contact-10-title">
                <span class="s-contact-10-number" aria-hidden="true">
                  {number()}
                </span>
                Your request
              </h3>
              <div class="s-contact-10-fields">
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
            </div>
            {/* The message, when the content asks for it: the part is left out with its field. */}
            {fields.message ? (
              <div class="s-contact-10-part">
                <h3 class="s-contact-10-title">
                  <span class="s-contact-10-number" aria-hidden="true">
                    {number()}
                  </span>
                  Your message
                </h3>
                <div class="s-contact-10-message">
                  <div class="ui-field">
                    <label for={id('message')}>Message</label>
                    <textarea id={id('message')} name="message" rows={3} maxlength={2000}></textarea>
                  </div>
                </div>
              </div>
            ) : null}
            {/* The button that sends the request, and the note of the form: under the last field of the form at every width.
                They stood in the part of the message, beside the request (issue #268, decision B). */}
            <div class="s-contact-10-actions">
              <button type="submit" class="ui-btn ui-btn-primary s-contact-10-send">
                Send request
              </button>
              <p class="ui-form-note" data-form-note="" role="alert"></p>
            </div>
          </form>
        </div>
      </Container>
    </Section>
  );
}

export { meta };
