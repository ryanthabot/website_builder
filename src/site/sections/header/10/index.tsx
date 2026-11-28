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

export default function Header10(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The button is written in the panel alone: the bar holds the name and the control of the menu, and nothing else.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-10-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-10-bar">
        <p class="s-header-10-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-10-logo" /> : site.businessName}
        </p>
        <nav class="s-header-10-nav" aria-label="Primary">
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away, at every width. The bar lists no links. */}
          <details class="s-header-10-menu">
            <summary class="s-header-10-toggle">
              <Icon name="menu" class="s-header-10-menu-icon" />
              <span>Menu</span>
            </summary>
            <div class="s-header-10-panel">
              <NavLinks design={design.sections} ctx={ctx} class="s-header-10-menu-links" />
              {button()}
            </div>
          </details>
        </nav>
      </Container>
    </Section>
  );
}

export { meta };
