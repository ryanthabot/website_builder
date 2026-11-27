import { Container, Section, SectionHeading, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Contact2({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const steps = contact.steps ?? [];
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  const address = site.address;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  const lines = address
    ? [address.line1, address.line2, address.city, address.region, address.postalCode].flatMap((line) => {
        const shownLine = shown(line);
        return shownLine ? [shownLine] : [];
      })
    : [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-2-grid">
        <div class="s-contact-2-head">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
        </div>
        <div class="s-contact-2-card" data-action-watch="form">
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
        <div class="s-contact-2-details">
          {steps.length > 0 ? (
            <ol class="s-contact-2-steps">
              {steps.map((step, index) => {
                const title = shown(step.title);
                const text = shown(step.text);
                return (
                  <li class="s-contact-2-step" key={index}>
                    <span class="s-contact-2-number" aria-hidden="true">{index + 1}</span>
                    <div class="s-contact-2-step-text">
                      {title ? (
                        <p class="s-contact-2-step-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                          {title}
                        </p>
                      ) : null}
                      {text ? (
                        <p class="s-contact-2-step-line" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                          {text}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
          {phone || email || hours.length > 0 || lines.length > 0 ? (
            <dl class="s-contact-2-list">
              {phone ? (
                <div class="s-contact-2-item s-contact-2-one">
                  <dt>Phone</dt>
                  <dd>
                    <a class="s-contact-2-link" href={tel(phone)}>{phone}</a>
                  </dd>
                </div>
              ) : null}
              {email ? (
                <div class="s-contact-2-item s-contact-2-one">
                  <dt>Email</dt>
                  <dd>
                    <a class="s-contact-2-link" href={'mailto:' + email}>{email}</a>
                  </dd>
                </div>
              ) : null}
              {hours.length > 0 ? (
                <div class="s-contact-2-item">
                  <dt>Hours</dt>
                  <dd>
                    {hours.map((row, index) => (
                      <span class="s-contact-2-line" key={index}>
                        {row.days}: {row.time}
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
              {lines.length > 0 ? (
                <div class="s-contact-2-item">
                  <dt>Address</dt>
                  <dd>
                    {lines.map((line, index) => (
                      <span class="s-contact-2-line" key={index}>
                        {line}
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
