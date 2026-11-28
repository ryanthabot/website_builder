import { Container, LegalLinks, NavLinks, Photo, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, PhotoRef } from '../../../spec/content';
import { meta } from './meta';

export default function Footer9({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  const links = footer.links ?? [];
  const legal = footer.legalLinks ?? [];
  /*
   * The photograph of the strip. The content format gives a footer no photo (B.1), and its row of Appendix L asks for
   * one: the photo is read where the format will carry it, under "photo", and until then none is drawn and the footer
   * stands on the band alone. A grey placeholder is never drawn in its place.
   */
  const photo = (footer as { photo?: PhotoRef }).photo;
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  return (
    <Section section={section} meta={meta}>
      {photo ? <Photo ctx={ctx} photo={photo} slot={meta.slots[0]} class="s-footer-9-photo" /> : null}
      <Container class="s-footer-9-inner">
        <p class="s-footer-9-name">{site.businessName}</p>
        {tagline ? (
          <p class="s-footer-9-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>
            {tagline}
          </p>
        ) : null}
        <nav class="s-footer-9-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-9-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-9-list" />
          )}
          {legal.length > 0 ? <LegalLinks links={legal} class="s-footer-9-list" /> : null}
        </nav>
      </Container>
      <Container>
        <p class="s-footer-9-copy">
          © {new Date().getFullYear()} {copyrightName}
        </p>
      </Container>
    </Section>
  );
}

export { meta };
