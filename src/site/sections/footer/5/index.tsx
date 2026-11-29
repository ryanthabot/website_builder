import { Container, LegalLinks, NavLinks, Section, isSample, shown } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf, SiteContent } from '../../../spec/content';
import { meta } from './meta';

/** The address a phone dials: the number with nothing in it but digits and a leading plus. */
const tel = (phone: string): string => 'tel:' + phone.replace(/[^\d+]/g, '');

/** The lines of the address as the client typed them. The town stands on one line with the region and the postal code. */
function addressLines(address: SiteContent['address']): string[] {
  if (!address) return [];
  const there = [shown(address.region), shown(address.postalCode)].filter((part): part is string => part !== undefined);
  const region = [shown(address.city), there.join(' ')].filter(Boolean).join(', ');
  return [shown(address.line1), shown(address.line2), region].filter((line): line is string => line !== undefined);
}

export default function Footer5({ design, section, content, site, ctx }: LayoutProps) {
  const footer = content as ContentOf<'footer'>;
  // A link with nowhere to go is left out: the builder's form takes its target away when nothing is chosen for it (issue #328).
  const links = (footer.links ?? []).filter((link) => typeof link.target === 'string');
  const legal = footer.legalLinks ?? [];
  const hours = site.hours ?? [];
  // An optional text that is blank counts as missing (E.4), so each one is asked for before it is drawn, and a blank
  // name in the copyright line gives way to the business name as a missing one does.
  const tagline = shown(footer.tagline);
  const phone = shown(site.phone);
  const email = shown(site.email);
  // Where the address to write to may break: after its @, between the two halves of the address.
  const at = email ? email.indexOf('@') + 1 : 0;
  const copyrightName = shown(footer.copyrightName) ?? site.businessName;
  const lines = addressLines(site.address);
  return (
    <Section section={section} meta={meta}>
      <Container class="s-footer-5-grid">
        <div class="s-footer-5-block">
          <p class="s-footer-5-name">{site.businessName}</p>
          {tagline ? (
            <p class="s-footer-5-tagline" {...isSample(ctx, section.id, 'tagline', tagline)}>
              {tagline}
            </p>
          ) : null}
          {/* The ways to reach the business: where it is, the number to call and the address to write to, in large type.
              Each one has a box of its own, and the link sits inside it: a phone that is not a number to dial is
              written as words without its link (B.3), and the words keep the large type of the others (issue #267). */}
          {lines.length > 0 || phone || email ? (
            <address class="s-footer-5-details">
              {lines.map((line, index) => (
                <span class="s-footer-5-line" key={index}>
                  {line}
                </span>
              ))}
              {phone ? (
                <span class="s-footer-5-line">
                  <a class="s-footer-5-link" href={tel(phone)}>
                    {phone}
                  </a>
                </span>
              ) : null}
              {email ? (
                <span class="s-footer-5-line">
                  {/* An address is one word to a browser, so a long one broke a letter short of its line: it may break after its @. */}
                  <a class="s-footer-5-link" href={'mailto:' + email}>
                    {at > 0 ? (
                      <>
                        {email.slice(0, at)}
                        <wbr />
                        {email.slice(at)}
                      </>
                    ) : (
                      email
                    )}
                  </a>
                </span>
              ) : null}
            </address>
          ) : null}
          {hours.length > 0 ? (
            <ul class="s-footer-5-hours">
              {hours.map((row, index) => (
                <li class="s-footer-5-time" key={index}>
                  <span>
                    {row.days}: {row.time}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <nav class="s-footer-5-links" aria-label="Footer">
          {links.length > 0 ? (
            <ul class="ui-nav s-footer-5-list">
              {links.map((link, index) => (
                <li key={index}>
                  <a href={link.target.startsWith('#') ? ctx.href(link.target) : link.target}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <NavLinks design={design.sections} ctx={ctx} class="s-footer-5-list" />
          )}
          {legal.length > 0 ? <LegalLinks links={legal} class="s-footer-5-list" /> : null}
        </nav>
      </Container>
      <Container>
        <p class="s-footer-5-copy">© {new Date().getFullYear()} {copyrightName}</p>
      </Container>
    </Section>
  );
}

export { meta };
