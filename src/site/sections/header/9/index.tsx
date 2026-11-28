import { Container, Icon, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Header9({ design, section, content, site, ctx }: LayoutProps) {
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so it is asked for before it is drawn.
  const announcement = shown(header.announcement);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-9-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-9-bar">
        {/* The wordmark: the business name in large type, with the logo beside it when the site has one. */}
        <p class="s-header-9-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-9-logo" /> : null}
          <span class="s-header-9-name">{site.businessName}</span>
        </p>
        <nav class="s-header-9-nav" aria-label="Primary">
          {/* The sections in the bar, for a wide screen. */}
          <NavLinks design={design.sections} ctx={ctx} class="s-header-9-inline" />
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away on a phone. It holds the links alone: this header has no button. */}
          <details class="s-header-9-menu">
            <summary class="s-header-9-toggle">
              <span>Menu</span>
              <Icon name="menu" class="s-header-9-menu-icon" />
            </summary>
            <div class="s-header-9-panel">
              <NavLinks design={design.sections} ctx={ctx} class="s-header-9-menu-links" />
            </div>
          </details>
        </nav>
      </Container>
    </Section>
  );
}

export { meta };
