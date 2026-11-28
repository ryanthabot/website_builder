import { Button, Container, Icon, Photo, Section, isSample, shown } from '../../../parts';
import { DEFAULT_NAV_LABELS, type LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { isBlank, type SectionInstance, type SectionType } from '../../../spec/design';
import { meta } from './meta';

/** Where the button goes: to the first contact section, or to the phone when the design has none. */
function target({ design, site, ctx }: LayoutProps): string | undefined {
  const contact = design.sections.find((section) => section.type === 'contact');
  if (contact) return ctx.href('#' + contact.id);
  const digits = (site.phone ?? '').replace(/[^\d+]/g, '');
  return digits ? 'tel:' + digits : undefined;
}

/** The sections a header lists: those that have a name in the navigation (E.1). */
const listed = (sections: SectionInstance[]): SectionInstance[] =>
  sections.filter((section) => Boolean(section.navLabel !== undefined && !isBlank(section.navLabel) ? section.navLabel : DEFAULT_NAV_LABELS[section.type]));

/** What a section is called in the navigation: its own label, or the default name of its type. */
const labelOf = (section: SectionInstance): string =>
  section.navLabel !== undefined && !isBlank(section.navLabel) ? section.navLabel : (DEFAULT_NAV_LABELS[section.type] ?? '');

/** One list of links: a layout cannot ask the shared part for part of a list, as the tab bar needs. */
function Links({ sections, ctx, class: extra }: { sections: SectionInstance[]; ctx: LayoutProps['ctx']; class?: string }) {
  return (
    <ul class={`ui-nav${extra ? ` ${extra}` : ''}`}>
      {sections.map((section) => (
        <li key={section.id}>
          <a href={ctx.href('#' + section.id)}>{labelOf(section)}</a>
        </li>
      ))}
    </ul>
  );
}

/** How many tabs the bar at the foot of a phone holds (Appendix L). */
const TABS = 4;

/** The icon of a tab, by the type of its section. A type left out has the arrow. */
const TAB_ICON: Partial<Record<SectionType, string>> = {
  offers: 'shopping-bag',
  about: 'users',
  process: 'check',
  features: 'sparkles',
  gallery: 'camera',
  pricing: 'award',
  reviews: 'star',
  location: 'map-pin',
  faq: 'plus',
  contact: 'mail',
};

export default function Header7(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The tab bar shows the first sections of the page; the menu lists them all.
  const tabs = listed(design.sections).slice(0, TABS);
  // The button is written twice: in the bar, and in the menu of a phone, which holds it as the kit's card does.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-7-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-7-bar">
        <p class="s-header-7-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-7-logo" /> : site.businessName}
        </p>
        <nav class="s-header-7-nav" aria-label="Primary">
          {/* The sections in the bar, for a wide screen. */}
          <Links sections={listed(design.sections)} ctx={ctx} class="s-header-7-inline" />
          {/* A native expand/collapse element: it opens with no script, so every section stays one tap away on a phone. */}
          <details class="s-header-7-menu">
            <summary class="s-header-7-toggle">
              <span>Menu</span>
              <Icon name="menu" class="s-header-7-menu-icon" />
            </summary>
            <div class="s-header-7-panel">
              <Links sections={listed(design.sections)} ctx={ctx} class="s-header-7-menu-links" />
              {button()}
            </div>
          </details>
        </nav>
        {button()}
      </Container>
      {/* The tab bar of a phone: four sections, each an icon and its name. It is left out when the page has no section with a name. */}
      {tabs.length > 0 ? (
        <nav class="s-header-7-tabs" aria-label="Sections">
          <ul class="ui-nav s-header-7-tab-list">
            {tabs.map((tab) => (
              <li class="s-header-7-tab" key={tab.id}>
                <a href={ctx.href('#' + tab.id)}>
                  <Icon name={TAB_ICON[tab.type] ?? 'chevron-right'} class="s-header-7-tab-icon" />
                  <span>{labelOf(tab)}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </Section>
  );
}

export { meta };
