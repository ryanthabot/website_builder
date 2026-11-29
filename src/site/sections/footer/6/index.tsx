import { Container, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** The address a phone dials: the number with nothing in it but digits and a leading plus. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

export default function Footer6({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const legal = footer.legalLinks ?? [];
  const hours = site.hours ?? [];
  const social = site.social ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const phone = shown(site.phone);
  const email = shown(site.email);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  const details = phone || email || hours.length > 0;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-6-grid">
        <div class="s-footer-6-brand">
          <p class="s-footer-6-name">{site.businessName}</p>
          {tagline ? (
            <p class="s-footer-6-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>
              {tagline}
            </p>
          ) : null}
        </div>
        <nav class="s-footer-6-page" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-6-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-6-list" />
          )}
        </nav>
        {/* A column with nothing in it is drawn for nobody. */}
        {details || social.length > 0 ? (
          <div class="s-footer-6-contact">
            {details ? (
              <ul class="s-footer-6-details">
                {phone ? (
                  <li>
                    <a class="s-footer-6-link" href={tel(phone)}>
                      {phone}
                    </a>
                  </li>
                ) : null}
                {email ? (
                  <li>
                    <a class="s-footer-6-link" href={'mailto:' + email}>
                      {email}
                    </a>
                  </li>
                ) : null}
                {hours.map((row, index) => (
                  <li class="s-footer-6-hours" key={index}>
                    <span>
                      {row.days}: {row.time}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {social.length > 0 ? (
              <ul class="s-footer-6-social">
                {social.map((link, index) => (
                  <li key={index}>
                    <a class="s-footer-6-link" href={link.url}>
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {legal.length > 0 ? (
          <nav class="s-footer-6-legal" aria-label="Legal">
            <LegalLinks links={legal} class="s-footer-6-list" />
          </nav>
        ) : null}
      </Container>
      <Container>
        <p class="s-footer-6-copy">© {new Date().getFullYear()} {copyrightName}</p>
      </Container>
    </Section>
  );
}

export { meta };
