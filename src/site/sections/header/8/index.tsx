import { Button, Container, Icon, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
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

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Header8(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The first row holds the phone number unless the switch of the header is off, and the links to the social networks that have both a name and an address.
  const phone = header.showPhone === false ? undefined : shown(site.phone);
  const social = (site.social ?? []).flatMap((link) => {
    const name = shown(link.label);
    const url = shown(link.url);
    return name && url ? [{ name, url }] : [];
  });
  // The name, or the logo, goes to the first section of the page under the header: a page that shows links always offers a way inside the page.
  const home = design.sections.find((section) => section.type !== 'header' && section.type !== 'footer') ?? design.sections[0];
  // The button is written twice: in the second row, and in the menu of a phone, which holds it as the kit's card does.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-8-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      {/* The first row: the name, then the phone and the social links. */}
      <Container class="s-header-8-top">
        <p class="s-header-8-brand">
          {home ? (
            <a class="s-header-8-home" href={ctx.href('#' + home.id)}>
              {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-8-logo" /> : site.businessName}
            </a>
          ) : site.logo ? (
            <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-8-logo" />
          ) : (
            site.businessName
          )}
        </p>
        {phone || social.length > 0 ? (
          <div class="s-header-8-info">
            {phone ? (
              <p class="s-header-8-phone">
                <a href={tel(phone)}>
                  <Icon name="phone" class="s-header-8-icon" />
                  {phone}
                </a>
              </p>
            ) : null}
            {social.length > 0 ? (
              <ul class="s-header-8-social">
                {social.map((link, index) => (
                  <li key={index}>
                    <a href={link.url}>{link.name}</a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Container>
      {/* The second row: the links, and the button at the end. */}
      <Container class="s-header-8-bar">
        <nav class="s-header-8-nav" aria-label="Primary">
          {/* The sections in the row, for a wide screen. */}
          <NavLinks design={design.sections} ctx={ctx} class="s-header-8-inline" />
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away on a phone. */}
          <details class="s-header-8-menu">
            <summary class="s-header-8-toggle">
              <span>Menu</span>
              <Icon name="menu" class="s-header-8-menu-icon" />
            </summary>
            <div class="s-header-8-panel">
              <NavLinks design={design.sections} ctx={ctx} class="s-header-8-menu-links" />
              {button()}
            </div>
          </details>
        </nav>
        {button()}
      </Container>
    </Section>
  );
}

export { meta };
