import { Button, Container, Icon, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
import { DEFAULT_NAV_LABELS, type LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { isBlank, type SectionInstance } from '../../../spec/design';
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

/** One list of links, as the shared part writes it: a layout cannot ask that part for half of a list. */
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

export default function Header5(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const header = content as ContentOf<'header'>;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn.
  const announcement = shown(header.announcement);
  const label = header.button ? shown(header.button.label) : undefined;
  const href = label ? target(props) : undefined;
  // The links are split in two around the brand: the first half ends at it on the left, the rest starts from it on the right.
  const sections = listed(design.sections);
  const mid = Math.ceil(sections.length / 2);
  // The button is written twice: in the bar, and in the menu of a phone, which holds it as the kit's card does.
  const button = () => (href && label ? <Button href={href}>{label}</Button> : null);
  return (
    <Section section={section} meta={meta} data-nav="">
      {announcement ? (
        <p class="s-header-5-announcement" {...isSample(ctx, section.id, 'announcement', announcement)}>
          {announcement}
        </p>
      ) : null}
      <Container class="s-header-5-bar">
        {/* The brand stands in the middle column: the logo over the name, or the name alone. */}
        <p class="s-header-5-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-header-5-logo" /> : null}
          <span class="s-header-5-name">{site.businessName}</span>
        </p>
        <nav class="s-header-5-nav" aria-label="Primary">
          {/* The sections of the bar, for a wide screen: half on the left of the brand and half on the right. */}
          <Links sections={sections.slice(0, mid)} ctx={ctx} class="s-header-5-left" />
          <div class="s-header-5-end">
            <Links sections={sections.slice(mid)} ctx={ctx} class="s-header-5-right" />
            {button()}
          </div>
        </nav>
        {/* A native expand/collapse element: it opens with no script, so every section stays one tap away on a phone. */}
        <details class="s-header-5-menu">
          <summary class="s-header-5-toggle">
            <Icon name="menu" class="s-header-5-icon" />
            <span class="s-header-5-word">Menu</span>
          </summary>
          <div class="s-header-5-panel">
            <NavLinks design={design.sections} ctx={ctx} class="s-header-5-menu-links" />
            {button()}
          </div>
        </details>
      </Container>
    </Section>
  );
}

export { meta };
