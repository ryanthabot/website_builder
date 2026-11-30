/**
 * The five layouts of Task 1.9, written the way plan.md tells a builder to write them: from the table of Task 1.9
 * and the table of Appendix E.5, each with the three files and the shape of Appendix E.4.
 *
 * The plan gives no code for them, because writing them is that task's own work. A test of the plan needs them all
 * the same. Without them the contract test of Task 1.9 has one layout to look at, and cannot reach the 52 tests the
 * plan promises.
 *
 * They are kept as text and not as files, because they import parts that exist only in a copy of the plan. A test
 * copies each one into that copy unchanged. No template literal is written inside them, so nothing here needs an
 * escape. Where a layout needs the whole design, it takes `design` from `LayoutProps`, as the table asks.
 */
export const REFERENCE_LAYOUTS: Record<string, string> = {
  'src/site/sections/header/1/meta.ts': String.raw`import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'header',
  layout: 1,
  name: 'Sticky bar with a pill menu',
  description: 'A sticky bar with the business name, the links and a menu button on a phone.',
  band: 'page',
  behaviours: ['nav'],
  slots: [],
  density: 'many',
};
`,

  'src/site/sections/header/1/index.tsx': String.raw`import { Button, Container, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** Where the button goes: to the first contact section, or to the phone when the design has none. */
function target({ design, site, ctx }: LayoutProps): string | undefined {
  const contact = design.sections.find((section) => section.type === 'contact');
  if (contact) return ctx.href('#' + contact.id);
  const digits = (site.phone ?? '').replace(/[^\d+]/g, '');
  return digits ? 'tel:' + digits : undefined;
}

export default function Header1(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  const href = header.button ? target(props) : undefined;
  const menuId = section.id + '-menu';
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const announcement = shown(header.announcement);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-1-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-1-bar">
        <p class="s-header-1-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-1-logo" /> : site.businessName}
        </p>
        <nav class="s-header-1-nav" aria-label="Primary">
          <NavLinks design={design.sections} ctx={ctx} />
        </nav>
        {href && header.button ? <Button href={href}>{header.button.label}</Button> : null}
        <button type="button" class="s-header-1-toggle" data-nav-toggle="" aria-expanded="false" aria-controls={menuId}>
          Menu
        </button>
        <div class="s-header-1-panel" id={menuId} data-nav-panel="">
          <NavLinks design={design.sections} ctx={ctx} />
        </div>
      </Container>
    </Section>
  );
}

export { meta };
`,

  'src/site/sections/header/1/style.css': String.raw`.s-header-1 { position: sticky; top: 0; z-index: 50; background: var(--header-bg); color: var(--header-ink); }
.s-header-1-announcement { padding-block: 0.5rem; background: var(--action); color: var(--on-action); font-size: var(--text-sm); font-weight: var(--weight-medium); text-align: center; }
.s-header-1-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-gap); min-height: 4.5rem; padding-block: 0.5rem; }
.s-header-1-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0;
  margin-inline-end: auto;
  font-family: var(--font-display);
  font-weight: var(--weight-display);
  font-size: var(--text-lg);
  line-height: var(--leading-tight);
  color: var(--header-ink);
}
.s-header-1-logo { width: 2.25rem; height: 2.25rem; border-radius: var(--radius-pill); }

/* The menu button is for a phone, and only does something when the script runs. The panel is shut by the script. */
.s-header-1-toggle {
  display: none;
  align-items: center;
  min-height: var(--tap-min);
  padding-inline: var(--pad-btn-x);
  border: var(--btn-border-w) solid var(--input-border);
  border-radius: var(--btn-radius);
  font-weight: var(--btn-weight);
}
.s-header-1-panel[hidden] { display: none; }

@media (min-width: 880px) {
  .s-header-1-panel { display: none; }
}

@media (max-width: 879px) {
  /* With the script the button opens the panel on a phone alone: from 880px the links stand in the bar, and a button that opens a shut panel beside them said "Menu" for a menu that was already there (issue #235). */
  .js .s-header-1-toggle { display: inline-flex; }
  .s-header-1-nav, .s-header-1 .ui-btn { display: none; }
  /* With no script no button opens the panel, and nothing is hidden unless JavaScript is running: the list stands under the bar as the kit's dropdown card does on a phone, and the button stays beside the name. The header does not stick then: the card takes its own height, the header scrolls away with the page, and nothing of the page's content is covered (issue #196). */
  html:not(.js) .s-header-1 { position: static; }
  html:not(.js) .s-header-1 .ui-btn { display: inline-flex; }
  html:not(.js) .s-header-1-panel { display: contents; }
  html:not(.js) .s-header-1-panel .ui-nav { flex-basis: 100%; flex-direction: column; align-items: flex-start; padding: var(--pad-item); background: var(--surface); border: var(--border-w) var(--border-style) var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow-lg); }
  html:not(.js) .s-header-1-panel .ui-nav:empty { flex-basis: auto; padding: 0; border: 0; box-shadow: none; }
  .s-header-1.ui-nav-open .s-header-1-panel {
    position: absolute;
    inset-inline: 0;
    top: 100%;
    padding: var(--pad-item) var(--gutter) var(--space-content);
    background: var(--surface);
    border-bottom: var(--border-w) var(--border-style) var(--line);
    box-shadow: var(--shadow-lg);
  }
  .s-header-1.ui-nav-open .s-header-1-panel .ui-nav { flex-direction: column; align-items: flex-start; }
}
`,

  'src/site/sections/hero/1/meta.ts': String.raw`import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'hero',
  layout: 1,
  name: 'Text beside a photo',
  description: 'The headline, two buttons and up to three figures on the left, and one photo on the right.',
  band: 'page',
  behaviours: ['action-bar'],
  slots: [
    {
      name: 'photo',
      shapes: [
        { shape: 'hero-phone', media: '(max-width: 879px)', sizes: '100vw' },
        { shape: 'hero-tall', sizes: '(min-width: 880px) 45vw' },
      ],
    },
  ],
  density: 'many',
};
`,

  'src/site/sections/hero/1/index.tsx': String.raw`import { Button, Container, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address of a button. A section goes through the context, so the link is also right from a legal page. */
function address(ctx: LayoutProps['ctx'], target: string): string {
  return target.startsWith('#') ? ctx.href(target) : target;
}

export default function Hero1({ section, content, ctx }: LayoutProps) {
  const hero = content as ContentOf<'hero'>;
  const facts = (hero.facts ?? []).slice(0, 3);
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const eyebrow = shown(hero.eyebrow);
  const subheadline = shown(hero.subheadline);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-hero-1-grid">
        <div class="s-hero-1-text">
          {eyebrow ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrow)}>{eyebrow}</p> : null}
          <h1 id={section.id + '-heading'} class="s-hero-1-title" {...isSample(ctx, section.id, 'headline', hero.headline)}>
            {hero.headline}
          </h1>
          {subheadline ? (
            <p class="s-hero-1-lede" {...isSample(ctx, section.id, 'subheadline', subheadline)}>{subheadline}</p>
          ) : null}
          {hero.primaryButton ? (
            <div class="s-hero-1-actions" data-action-watch="button">
              <Button href={address(ctx, hero.primaryButton.target)}>{hero.primaryButton.label}</Button>
              {hero.secondaryButton ? (
                <Button variant="secondary" href={address(ctx, hero.secondaryButton.target)}>{hero.secondaryButton.label}</Button>
              ) : null}
            </div>
          ) : null}
          {facts.length > 0 ? (
            <ul class="s-hero-1-facts">
              {facts.map((fact, index) => (
                <li class="ui-figure" key={index}>
                  <span class="ui-figure-value">{fact.value}</span>
                  <span class="ui-figure-label" {...isSample(ctx, section.id, 'facts.' + index + '.label', fact.label)}>
                    {fact.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div class="s-hero-1-media">
          <Photo ctx={ctx} photo={hero.photo} slot={meta.slots[0]} />
        </div>
      </Container>
    </Section>
  );
}

export { meta };
`,

  'src/site/sections/hero/1/style.css': String.raw`/* The hero stands close under the header, as the kit's own hero does (01-design-system.md, section 5): a section's room above is for the sections that follow, and under the header it read as nothing before the page began (issue #235). */
.s-hero-1 { padding-block: var(--space-gap) var(--space-content); }
.s-hero-1-grid { display: grid; gap: var(--space-content); align-items: center; }
.s-hero-1-text { display: grid; gap: var(--space-gap); justify-items: start; }
.s-hero-1-title { max-width: 18ch; }
.s-hero-1-lede { max-width: 55ch; font-size: var(--text-lg); color: var(--body); }
/* The one thing the highlight colour marks in this layout: the small label, as a sticker in the colour of the highlight. */
.s-hero-1 .ui-eyebrow { padding: 0.3rem 0.85rem; border-radius: var(--radius-pill); background: var(--highlight); color: var(--on-highlight); }
/* In the builder the label may still be the example: its mark takes the colour of its words, which can be read on the highlight. */
.s-hero-1 .ui-eyebrow[data-sample] { text-decoration-color: var(--on-highlight); }
.s-hero-1-actions { display: flex; flex-wrap: wrap; gap: var(--space-gap); }
/*
 * The figures stand on a hairline, each in a column of one width, so a last one never stands alone under the others while it fits. A value is
 * a fact a client types, and is never broken inside a word (issue #352, its adoption: the columns took the room of a line between two figures,
 * and held a value that did not fit by breaking it). Each figure takes a share of the row and grows to fill it with the others, parted by
 * the small gap of the theme so that three keep the most room for their words; its value asks for its longest word (the base stylesheet
 * gives everything in a container no least width, and a column of a grid takes its least size from what it holds), and its label wraps inside
 * it. When that word alone is wider than a share, the figure takes that width, and the last one that no longer fits stands under the
 * others. The numbers share one line and the labels one top edge on their row, whatever a label's length and whatever lines a value takes:
 * the value stands at the top of its figure and the label at its foot. They are numbers a visitor compares, so they line up.
 */
.s-hero-1-facts { display: flex; flex-wrap: wrap; gap: var(--pad-item) var(--space-gap); width: 100%; padding-block-start: var(--space-gap); border-block-start: var(--border-w) var(--border-style) var(--line-strong); }
.s-hero-1-facts .ui-figure { flex: 1 1 calc((100% - 2 * var(--space-gap)) / 3); min-width: min-content; grid-template-rows: 1fr auto; gap: var(--space-gap); }
.s-hero-1-facts .ui-figure-value { min-width: min-content; font-variant-numeric: tabular-nums; overflow-wrap: normal; }
.s-hero-1-facts .ui-figure-label { min-width: 0; overflow-wrap: anywhere; }
.s-hero-1-media { display: grid; }
/*
 * The photo comes at two shapes, so it is a picture that holds the image. The crop is written on the image, which is what a browser
 * crops: on the picture it only sized and rounded the box, and the photograph stood in it whole, with a blank band under a wide one
 * (issue #287). The box takes the ratio of each shape as the slot names it, four by three on a phone and four by five from 880px, so a
 * download shows each of its files as it was cut. The picture keeps the radius for a slot left empty in the builder, whose mark wraps
 * the picture and carries the class of the photo.
 */
.s-hero-1-media .ui-photo { border-radius: var(--radius-lg); }
.s-hero-1-media .ui-photo > img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius-lg); }

@media (min-width: 880px) {
  .s-hero-1-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 45%); }
  /* From 880px the photo is a tall arch: the corner of a pill of the theme at the top, and its large corner at the foot. */
  .s-hero-1-media .ui-photo { border-radius: var(--radius-pill) var(--radius-pill) var(--radius-lg) var(--radius-lg); }
  .s-hero-1-media .ui-photo > img { aspect-ratio: 4 / 5; border-radius: var(--radius-pill) var(--radius-pill) var(--radius-lg) var(--radius-lg); }
}
`,

  'src/site/sections/faq/2/meta.ts': String.raw`import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'faq',
  layout: 2,
  name: 'Two columns, heading stays in view',
  description: 'The heading stays on the left from 900px while the list of questions is on the right.',
  band: 'surface',
  behaviours: ['reveal'],
  slots: [],
  density: 'many',
};
`,

  'src/site/sections/faq/2/index.tsx': String.raw`import { Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Faq2({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-2-grid">
        <div class="s-faq-2-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        </div>
        <div class="s-faq-2-list">
          {faq.items.map((item, index) => (
            <details class="s-faq-2-item" key={index} data-reveal={index < 6 ? '' : undefined}>
              <summary class="s-faq-2-question">
                <span>{item.question}</span>
                <Icon name="plus" class="s-faq-2-icon" />
              </summary>
              <div class="s-faq-2-answer">
                <p>{item.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
`,

  'src/site/sections/faq/2/style.css': String.raw`.s-faq-2-grid { display: grid; gap: var(--space-content); }
.s-faq-2-list { border-top: var(--border-w) var(--border-style) var(--line); }
.s-faq-2-item { border-bottom: var(--border-w) var(--border-style) var(--line); }
.s-faq-2-question {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-gap);
  min-height: var(--tap-min);
  padding-block: var(--pad-item);
  color: var(--ink);
  font-weight: var(--weight-bold);
  cursor: pointer;
  list-style: none;
}
.s-faq-2-question::-webkit-details-marker { display: none; }
.s-faq-2-question:focus-visible { outline-offset: -3px; }
.s-faq-2-icon { flex: none; color: var(--action-text); transition: rotate 0.3s var(--ease-out); }
.s-faq-2-item[open] .s-faq-2-icon { rotate: 45deg; }
.s-faq-2-answer { padding-block-end: var(--pad-item); max-width: 65ch; }

@media (min-width: 900px) {
  .s-faq-2-grid { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); align-items: start; }
  .s-faq-2-side { position: sticky; top: 6rem; }
}
`,

  'src/site/sections/contact/1/meta.ts': String.raw`import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'contact',
  layout: 1,
  name: 'Dark band with a form card',
  description: 'The heading, the steps and the contact details on a dark band, beside a light form card.',
  band: 'dark',
  behaviours: ['form', 'action-bar'],
  slots: [],
  density: 'many',
};
`,

  'src/site/sections/contact/1/index.tsx': String.raw`import { Container, Icon, Section, SectionHeading, isSample, shown } from '../../../parts';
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
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const phone = shown(site.phone);
  const email = shown(site.email);
  const successText = shown(contact.successText);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-contact-1-grid">
        <div class="s-contact-1-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={contact.heading} intro={contact.intro} />
          {steps.length > 0 ? (
            <ol class="s-contact-1-steps">
              {steps.map((step, index) => {
                const title = shown(step.title);
                const text = shown(step.text);
                return (
                  <li class="s-contact-1-step" key={index}>
                    <span class="s-contact-1-number" aria-hidden="true">{index + 1}</span>
                    <div>
                      {title ? (
                        <p class="s-contact-1-step-title" {...isSample(ctx, section.id, 'steps.' + index + '.title', title)}>
                          {title}
                        </p>
                      ) : null}
                      {text ? (
                        <p class="s-contact-1-step-text" {...isSample(ctx, section.id, 'steps.' + index + '.text', text)}>
                          {text}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
          <ul class="s-contact-1-details">
            {phone ? (
              <li>
                <Icon name="phone" />
                <a href={tel(phone)}>{phone}</a>
              </li>
            ) : null}
            {email ? (
              <li>
                <Icon name="mail" />
                <a href={'mailto:' + email}>{email}</a>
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
      </Container>
    </Section>
  );
}

export { meta };
`,

  'src/site/sections/contact/1/style.css': String.raw`.s-contact-1-grid { display: grid; gap: var(--space-content); align-items: start; }
/* The column of text is as tall as the card beside it, and what it holds is spread from its heading to its details: a short column beside a tall card is a void (issue #235). When the column is the taller one, it stands as it is. */
.s-contact-1-side { display: grid; gap: var(--space-content); align-self: stretch; align-content: space-between; }

.s-contact-1-steps { display: grid; gap: var(--pad-item); }
.s-contact-1-step { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--pad-item); align-items: start; }
.s-contact-1-number {
  display: inline-grid;
  place-items: center;
  min-width: 2rem;
  min-height: 2rem;
  padding-inline: 0.35rem;
  border-radius: var(--radius-pill);
  background: var(--action);
  color: var(--on-action);
  font-weight: var(--weight-bold);
}
.s-contact-1-step > div { display: grid; gap: 0.25rem; }
.s-contact-1-step-title { color: var(--ink); font-size: var(--text-lg); font-weight: var(--weight-bold); }
.s-contact-1-step-text { color: var(--body); }

.s-contact-1-details { display: grid; gap: var(--space-gap); }
.s-contact-1-details li { display: inline-flex; align-items: center; gap: 0.5rem; min-height: var(--tap-min); color: var(--body); font-size: var(--text-lg); }
/* The link itself is the target, as tall as its row: a finger on the row beside the words follows it too (issue #314, item 27 of #245). */
.s-contact-1-details a { display: inline-flex; align-items: center; min-height: var(--tap-min); }
.s-contact-1-details a:hover { color: var(--action-text); }

/* A form card on a dark band is a light card, and sets its own text colours. The card's room is inside the card: over its first label stands at least the label's own height and the gap under it, so the label is never cut by the card's top edge (issue #235). From 560px two short fields share a row, as the kit's form does; the message, the button and the note take the whole width. */
.s-contact-1 .ui-form-card { display: grid; gap: var(--pad-item); padding: max(var(--pad-card), calc(var(--text-sm) * var(--leading-normal) + var(--pad-item))); background: var(--surface); color: var(--body); border-radius: var(--radius-lg); box-shadow: var(--shadow-card); }
.s-contact-1 select, .s-contact-1 textarea {
  width: 100%;
  padding: var(--field-pad);
  border: var(--border-w) var(--border-style) var(--input-border);
  border-radius: var(--field-radius);
  background: var(--field);
  color: var(--ink);
}
.s-contact-1 select { min-height: var(--tap-min); }
.s-contact-1 textarea { resize: vertical; }
.s-contact-1 .ui-form-note { min-height: 1.5em; font-size: var(--text-sm); color: var(--body); }

@media (min-width: 560px) {
  .s-contact-1 .ui-form-card { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .s-contact-1 .ui-form-card > .ui-field:last-of-type, .s-contact-1 .ui-form-card > .ui-btn, .s-contact-1 .ui-form-note { grid-column: 1 / -1; }
}

@media (min-width: 880px) {
  /* The card takes a little more than its half: the form is what the band is for. */
  .s-contact-1-grid { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
}

/* The section asks for the dark band, and the rhythm gives it the page band when the section above is dark (E.2). So
   the colours above are those of a page band, and those of the dark band are written under that band alone. */
.ui-band-dark .s-contact-1-number { background: var(--action-light); color: var(--dark); }
.ui-band-dark .s-contact-1-step-title { color: var(--on-dark); }
.ui-band-dark .s-contact-1-step-text { color: var(--on-dark-soft); }
.ui-band-dark .s-contact-1-details li { color: var(--on-dark-soft); }
.ui-band-dark .s-contact-1-details a:hover { color: var(--action-light); }
`,

  'src/site/sections/footer/1/meta.ts': String.raw`import type { LayoutMeta } from '../../../contract/section';

export const meta: LayoutMeta = {
  type: 'footer',
  layout: 1,
  name: 'Three columns',
  description: 'The business name and tagline, the links and the contact details in three columns.',
  band: 'dark',
  behaviours: [],
  slots: [],
  density: 'many',
};
`,

  'src/site/sections/footer/1/index.tsx': String.raw`import { Container, Icon, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Footer1({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const hours = site.hours ?? [];
  const social = site.social ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const phone = shown(site.phone);
  const email = shown(site.email);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-1-grid">
        <div class="s-footer-1-about">
          <p class="s-footer-1-name">{site.businessName}</p>
          {tagline ? (
            <p class="s-footer-1-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>{tagline}</p>
          ) : null}
        </div>
        <nav class="s-footer-1-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-1-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-1-list" />
          )}
          {footer.legalLinks && footer.legalLinks.length > 0 ? <LegalLinks links={footer.legalLinks} class="s-footer-1-list" /> : null}
        </nav>
        <div class="s-footer-1-contact">
          <ul class="s-footer-1-details">
            {phone ? (
              <li>
                <Icon name="phone" />
                <a href={tel(phone)}>{phone}</a>
              </li>
            ) : null}
            {email ? (
              <li>
                <Icon name="mail" />
                <a href={'mailto:' + email}>{email}</a>
              </li>
            ) : null}
            {hours.map((row, index) => (
              <li key={index}>
                <Icon name="clock" />
                <span>{row.days}: {row.time}</span>
              </li>
            ))}
          </ul>
          {social.length > 0 ? (
            <ul class="s-footer-1-social">
              {social.map((link, index) => (
                <li key={index}>
                  <a href={link.url}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Container>
      <Container>
        <p class="s-footer-1-copy">© {new Date().getFullYear()} {copyrightName}</p>
      </Container>
    </Section>
  );
}

export { meta };
`,

  'src/site/sections/footer/1/style.css': String.raw`.s-footer-1-grid { display: grid; gap: var(--space-content); padding-block: var(--space-section) var(--space-content); }
.s-footer-1-about { display: grid; gap: var(--space-gap); align-content: start; }
.s-footer-1-name { font-family: var(--font-display); font-weight: var(--weight-display); font-size: var(--text-xl); color: var(--ink); }
.s-footer-1-tagline { color: var(--body); }

/* A link in the footer is body text. The shared part gives a link in the header a colour of its own. On a phone the
   links stand one under the other. */
.s-footer-1 .ui-nav { flex-direction: column; flex-wrap: nowrap; align-items: flex-start; }
.s-footer-1 .ui-nav a { color: var(--body); }
.s-footer-1 .ui-nav a:hover { color: var(--action-text); }

.s-footer-1-contact { display: grid; gap: var(--space-gap); align-content: start; }
/* Each detail stands on a line of its own, on a phone as on a desk: three run together on one line read as one address that cannot be tapped. The link itself is the target, as tall as its row: a finger on the row beside the words follows it too (issue #314, item 27 of #245). */
.s-footer-1-details { display: grid; }
.s-footer-1-details li, .s-footer-1-details a, .s-footer-1-social a { display: inline-flex; align-items: center; gap: 0.5rem; min-height: var(--tap-min); color: var(--body); overflow-wrap: anywhere; }
.s-footer-1-details a:hover, .s-footer-1-social a:hover { color: var(--action-text); }
.s-footer-1-copy {
  margin-top: var(--space-gap);
  padding-block: var(--space-gap) var(--space-section);
  border-top: var(--border-w) var(--border-style) var(--line);
  font-size: var(--text-sm);
  color: var(--body);
}

/* From 560px the links of the page and the legal links flow as one row that wraps, as the kit's footer does: a column
   of five links under a name is a list, not a footer, and two lists each wrapped on their own broke them one over four
   (issue #235). The two lists stay two lists to a reader; only their items share the row, close enough together to
   break three over two on a desk. */
@media (min-width: 560px) {
  .s-footer-1-links { display: flex; flex-wrap: wrap; column-gap: var(--space-gap); }
  .s-footer-1 .ui-nav { display: contents; }
}

@media (min-width: 880px) {
  .s-footer-1-grid { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); }
}

/* The footer asks for the dark band, and the rhythm gives it the page band when the section above is dark (E.2). So
   the colours above are those of a page band, and those of the dark band are written under that band alone. The band
   and the layout are the same element, so a rule that names both writes them as one. */
.ui-band-dark .s-footer-1-name { color: var(--on-dark); }
.ui-band-dark .s-footer-1-tagline { color: var(--on-dark-soft); }
.s-footer-1.ui-band-dark .ui-nav a { color: var(--on-dark-soft); }
.s-footer-1.ui-band-dark .ui-nav a:hover { color: var(--action-light); }
.ui-band-dark .s-footer-1-details li, .ui-band-dark .s-footer-1-details a, .ui-band-dark .s-footer-1-social a { color: var(--on-dark-soft); }
.ui-band-dark .s-footer-1-details a:hover, .ui-band-dark .s-footer-1-social a:hover { color: var(--action-light); }
.ui-band-dark .s-footer-1-copy { border-top-color: var(--on-dark-15); color: var(--on-dark-soft); }
`,
};
