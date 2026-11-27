import { Container, Icon, Section, SectionHeading, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Contact1({ section, content, site, ctx }: LayoutProps) {
  const contact = content as ContentOf<'contact'>;
  const id = (name: string): string => section.id + '-' + name;
  const steps = contact.steps ?? [];
  const fields = contact.fields ?? { message: true };
  const hours = site.hours ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-1-grid">
        <div class="s-contact-1-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
          {steps.length > 0 ? (
            <ol class="s-contact-1-steps">
              {steps.map((step, index) => (
                <li class="s-contact-1-step" key={index}>
                  <span class="s-contact-1-number" aria-hidden="true">{index + 1}</span>
                  <div>
                    <p class="s-contact-1-step-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', step.title)}>
                      {step.title}
                    </p>
                    <p class="s-contact-1-step-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', step.text)}>
                      {step.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
          <ul class="s-contact-1-details">
            {site.phone ? (
              <li>
                <Icon name="phone" />
                <a href={tel(site.phone)}>{site.phone}</a>
              </li>
            ) : null}
            {site.email ? (
              <li>
                <Icon name="mail" />
                <a href={'mailto:' + site.email}>{site.email}</a>
              </li>
            ) : null}
            {hours.map((row, index) => (
              <li key={index}>
                <Icon name="clock" />
                <span>{row.days}: {row.time}</span>
              </li>
            ))}
          </ul>
        </div>
        <div class="s-contact-1-card" data-action-watch="form">
          <form
            class="ui-form ui-form-card"
            data-inquiry=""
            novalidate
            action="/api/inquiry"
            method="post"
            data-email={site.email ?? ''}
            data-phone={site.phone || undefined}
            data-success-text={contact.successText ?? ''}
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
      </Container>
    </Section>
  );
}

export { meta };
