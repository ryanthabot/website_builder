import { Button, Container, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import { DEFAULT_NAV_LABELS } from '../../../contract/section';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/**
 * Where the button goes and what it says: to the first contact section, with the name that section has in the
 * navigation; and when the design has none, to the number to call, or to the address to write to. The words on the
 * button are the client's own either way.
 */
function action({ design, site, ctx }: LayoutProps): { href: string; label: string } | undefined {
  const contact = design.sections.find((section) => section.type === 'contact');
  if (contact) return { href: ctx.href('#' + contact.id), label: shown(contact.navLabel) ?? DEFAULT_NAV_LABELS.contact! };
  const phone = shown(site.phone);
  const digits = phone ? phone.replace(/[^\d+]/g, '') : '';
  if (phone && digits) return { href: 'tel:' + digits, label: phone };
  const email = shown(site.email);
  return email ? { href: 'mailto:' + email, label: email } : undefined;
}

export default function Footer10(props: LayoutProps) {
  const { design, section, content, site, ctx } = props;
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const legal = footer.legalLinks ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  const button = action(props);
  return (
    <Section section={section} meta={meta}>
      {/* The call to action: a line and a button. With neither there is no band to draw. */}
      {tagline || button ? (
        <div class="s-footer-10-cta">
          <Container>
            <div class="s-footer-10-band">
              {tagline ? (
                <p class="s-footer-10-line" {...isSample(ctx, section.id, 'tagline', tagline)}>
                  {tagline}
                </p>
              ) : null}
              {button ? <Button href={button.href}>{button.label}</Button> : null}
            </div>
          </Container>
        </div>
      ) : null}
      <Container class="s-footer-10-simple">
        <div class="s-footer-10-body">
          <p class="s-footer-10-name">{site.businessName}</p>
          <nav class="s-footer-10-links" aria-label="Footer">
            {links.length > 0 ? (
              <ul class="ui-nav s-footer-10-list">
                {links.map((link, index) => (
                  <li key={index}>
                    <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <NavLinks design={design.sections} ctx={ctx} class="s-footer-10-list" />
            )}
            {legal.length > 0 ? <LegalLinks links={legal} class="s-footer-10-list" /> : null}
          </nav>
        </div>
        <p class="s-footer-10-copy">
          © {new Date().getFullYear()} {copyrightName}
        </p>
      </Container>
    </Section>
  );
}

export { meta };
