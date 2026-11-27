import { Container, Icon, LegalLinks, NavLinks, Section, isSample } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Footer1({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  const links = footer.links ?? [];
  const hours = site.hours ?? [];
  const social = site.social ?? [];
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-1-grid">
        <div class="s-footer-1-about">
          <p class="s-footer-1-name">{site.businessName}</p>
          {footer.tagline ? (
            <p class="s-footer-1-tagline" {...isSample(ctx, section.id, 'tagline', footer.tagline)}>{footer.tagline}</p>
          ) : null}
        </div>
        <nav class="s-footer-1-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-1-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-1-list" />
          )}
          {footer.legalLinks && footer.legalLinks.length > 0 ? <LegalLinks links={footer.legalLinks} class="s-footer-1-list" /> : null}
        </nav>
        <div class="s-footer-1-contact">
          <ul class="s-footer-1-details">
            {site.phone ? (
              <li>
                <Icon name="phone" />
                <a href={tel(site.phone)}>{site.phone}</a>
              </li>
            ) : null}
            {site.email ? (
              <li>
                <Icon name="mail" />
                <a href={'mailto:' + site.email}>{site.email}</a>
              </li>
            ) : null}
            {hours.map((row, index) => (
              <li key={index}>
                <Icon name="clock" />
                <span>{row.days}: {row.time}</span>
              </li>
            ))}
          </ul>
          {social.length > 0 ? (
            <ul class="s-footer-1-social">
              {social.map((link, index) => (
                <li key={index}>
                  <a href={link.url}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Container>
      <Container>
        <p class="s-footer-1-copy">© {new Date().getFullYear()} {footer.copyrightName ?? site.businessName}</p>
      </Container>
    </Section>
  );
}

export { meta };
