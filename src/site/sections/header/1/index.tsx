import { Button, Container, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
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
