import { Container, Section, SectionHeading, isSample, shown } from '../../../parts';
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

export default function Contact9({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const fields = contact.fields ?? { message: true };
  const steps = contact.steps ?? [];
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  const lines = addressLines(site.address);
  return (
    <Section section={section} meta={meta}>
      {/*
        On a phone: the heading, then the form, then what happens after it is sent and the ways to make contact. From 880px the narrow form
        stands on one side, and the heading with the steps and the ways under it on the other, in the wider column: a long heading has room.
        The steps are written after the form, so a phone reads the form first; the stylesheet sets each in its place.
      */}
      <Container class="s-contact-9-grid">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
        <div class="s-contact-9-card" data-action-watch="form">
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
        <div class="s-contact-9-aside">
          {steps.length > 0 ? (
            // What happens after the form is sent: one numbered row a step. The list gives the order; the number is drawn, and says nothing.
            <ol class="s-contact-9-steps">
              {steps.map((step, index) => {
                const title = shown(step.title);
                const text = shown(step.text);
                return (
                  <li class="s-contact-9-step" key={index}>
                    <span class="s-contact-9-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <div class="s-contact-9-step-body">
                      {title ? (
                        <p class="s-contact-9-step-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                          {title}
                        </p>
                      ) : null}
                      {text ? (
                        <p class="s-contact-9-step-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                          {text}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
          {phone || email || lines.length > 0 || hours.length > 0 ? (
            <ul class="s-contact-9-details">
              {phone ? (
                <li>
                  <a class="s-contact-9-link" href={tel(phone)}>
                    {phone}
                  </a>
                </li>
              ) : null}
              {email ? (
                <li>
                  <a class="s-contact-9-link" href={'mailto:' + email}>
                    {email}
                  </a>
                </li>
              ) : null}
              {lines.length > 0
                ? lines.map((line, index) => (
                    // Each line of the address is a row of its own, as tall as its own line: a row that held two lines held room under the first (issue #268).
                    <li key={index}>
                      <span class="s-contact-9-line">{line}</span>
                    </li>
                  ))
                : null}
              {hours.map((row, index) => (
                <li key={index}>
                  <span class="s-contact-9-hours">{row.days}: {row.time}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
