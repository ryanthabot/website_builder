import { Button, Icon, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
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

export default function Header4(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The button is written twice: in the bar, and in the menu of a phone, which holds it as the kit's card does.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-4-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      {/* The bar runs from edge to edge, as a bar over a hero does, with the gutter at its sides. */}
      <div class="s-header-4-bar">
        <p class="s-header-4-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-4-logo" /> : site.businessName}
        </p>
        <nav class="s-header-4-nav" aria-label="Primary">
          {/* The sections in the bar, for a wide screen. */}
          <NavLinks design={design.sections} ctx={ctx} class="s-header-4-inline" />
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away on a phone. */}
          <details class="s-header-4-menu">
            <summary class="s-header-4-toggle">
              <span>Menu</span>
              <Icon name="menu" class="s-header-4-menu-icon" />
            </summary>
            <div class="s-header-4-panel">
              <NavLinks design={design.sections} ctx={ctx} class="s-header-4-menu-links" />
              {button()}
            </div>
          </details>
        </nav>
        {button()}
      </div>
    </Section>
  );
}

export { meta };
