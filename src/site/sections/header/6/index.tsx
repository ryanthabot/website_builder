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

export default function Header6(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn or written.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The bar holds the phone number unless the switch of the header is off: the links are all in the drawer.
  const phone = header.showPhone === false ? undefined : shown(site.phone);
  // The button is written in the drawer, under the links.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-6-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-6-bar">
        <p class="s-header-6-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-6-logo" /> : site.businessName}
        </p>
        {phone ? (
          <p class="s-header-6-call">
            <a href={tel(phone)}>
              <Icon name="phone" class="s-header-6-call-icon" />
              {phone}
            </a>
          </p>
        ) : null}
        <nav class="s-header-6-nav" aria-label="Primary">
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away. The bar lists no links at any width. */}
          <details class="s-header-6-menu">
            <summary class="s-header-6-toggle">
              <span>Menu</span>
              <Icon name="menu" class="s-header-6-icon" />
            </summary>
            <div class="s-header-6-panel">
              <NavLinks design={design.sections} ctx={ctx} class="s-header-6-links" />
              {button()}
            </div>
          </details>
        </nav>
      </Container>
    </Section>
  );
}

export { meta };
