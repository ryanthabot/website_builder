import { Container, Icon, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** A phone number as a link: only the digits and a leading plus are kept. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Footer1({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const hours = site.hours ?? [];
  const social = site.social ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const phone = shown(site.phone);
  const email = shown(site.email);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-1-grid">
        <div class="s-footer-1-about">
          <p class="s-footer-1-name">{site.businessName}</p>
          {tagline ? (
            <p class="s-footer-1-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>{tagline}</p>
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
            {phone ? (
              <li>
                <Icon name="phone" />
                <a href={tel(phone)}>{phone}</a>
              </li>
            ) : null}
            {email ? (
              <li>
                <Icon name="mail" />
                <a href={'mailto:' + email}>{email}</a>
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
        <p class="s-footer-1-copy">© {new Date().getFullYear()} {copyrightName}</p>
      </Container>
    </Section>
  );
}

export { meta };
