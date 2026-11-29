import { Container, LegalLinks, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Footer2({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const legal = footer.legalLinks ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-2-row">
        <div class="s-footer-2-brand">
          {site.logo ? <Photo ctx={ctx} photo={site.logo} shape="avatar" class="s-footer-2-mark" /> : null}
          <div class="s-footer-2-names">
            <p class="s-footer-2-name">{site.businessName}</p>
            {tagline ? (
              <p class="s-footer-2-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>
                {tagline}
              </p>
            ) : null}
          </div>
        </div>
        <nav class="s-footer-2-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-2-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-2-list" />
          )}
          {legal.length > 0 ? <LegalLinks links={legal} class="s-footer-2-list" /> : null}
        </nav>
        <p class="s-footer-2-copy">
          © {new Date().getFullYear()} {copyrightName}
        </p>
      </Container>
    </Section>
  );
}

export { meta };
