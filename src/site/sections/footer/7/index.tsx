import { Button, Container, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, SiteContent } from '../../../spec/content';
import { meta } from './meta';

/** The button of the footer: the number to call, or when there is none the address to write to. Its words are the client's own. */
function action(site: SiteContent): { href: string; label: string } | undefined {
  const phone = shown(site.phone);
  const digits = phone ? phone.replace(/[^\d+]/g, '') : '';
  if (phone && digits) return { href: 'tel:' + digits, label: phone };
  const email = shown(site.email);
  return email ? { href: 'mailto:' + email, label: email } : undefined;
}

export default function Footer7({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const legal = footer.legalLinks ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  const button = action(site);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-7-inner">
        <p class="s-footer-7-name">{site.businessName}</p>
        {tagline ? (
          <p class="s-footer-7-line" {...isSample(ctx, section.id, 'tagline', tagline)}>
            {tagline}
          </p>
        ) : null}
        {button ? <Button href={button.href}>{button.label}</Button> : null}
        <nav class="s-footer-7-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-7-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-7-list" />
          )}
          {legal.length > 0 ? <LegalLinks links={legal} class="s-footer-7-list" /> : null}
        </nav>
        <p class="s-footer-7-copy">
          © {new Date().getFullYear()} {copyrightName}
        </p>
      </Container>
    </Section>
  );
}

export { meta };
