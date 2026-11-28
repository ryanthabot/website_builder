import { Card, Container, Photo, Section, SectionHeading, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Contact7({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  /*
   * The photograph behind the form. The content format gives a contact section no photo (B.1), and its row of Appendix
   * L asks for one: the photo is read where the format will carry it, under "photo", and until then none is drawn and
   * the card stands on the band alone. A grey placeholder is never drawn in its place.
   */
  const photo = Reflect.get(contact, 'photo') as PhotoRef | undefined;
  return (
    <Section section={section} meta={meta}>
      {/* The photo runs from edge to edge and the veil lies over it. Both take no pointer, and no word stands on either:
          every word is on the card, which is solid. */}
      {photo ? <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} class="s-contact-7-photo" /> : null}
      {photo ? <div class="s-contact-7-veil" aria-hidden="true" /> : null}
      <Container class="s-contact-7-inner">
        <Card class="s-contact-7-card">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
          <div class="s-contact-7-form" data-action-watch="form">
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
                  <textarea id={id('message')} name="message" rows={3} maxlength={2000}></textarea>
                </div>
              ) : null}
              <button type="submit" class="ui-btn ui-btn-primary">Send request</button>
              <p class="ui-form-note" data-form-note="" role="alert"></p>
            </form>
          </div>
          {phone || email || hours.length > 0 ? (
            <ul class="s-contact-7-ways">
              {phone ? (
                <li>
                  <a class="s-contact-7-link" href={tel(phone)}>
                    {phone}
                  </a>
                </li>
              ) : null}
              {email ? (
                <li>
                  <a class="s-contact-7-link" href={'mailto:' + email}>
                    {email}
                  </a>
                </li>
              ) : null}
              {hours.map((row, index) => (
                <li key={index}>
                  <span>{row.days}: {row.time}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      </Container>
    </Section>
  );
}

export { meta };
