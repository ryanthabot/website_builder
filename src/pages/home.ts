import type { Site } from '../../content/site';
import { rolesAsStyle } from '../site/generator/styles';
import { THEMES } from '../site/themes';
import { resolveColourSet } from '../site/tokens/presets';
import { esc, footerOf, headOf, headerOf, markdown, type PageInput } from './render';
import { need, type MarkdownFile, type NavLink } from './read';

/** One question shown on the home page, from content/faq.json. */
export interface Faq {
  question: string;
  answer: string;
}

/**
 * What `scripts/home-plugin.ts` puts around the designer, read from dist-pages/home.json. The home page has no head
 * of the library's own: its theme and its colour roles are written on <html> by the plugin, before any script runs,
 * as every other page has them.
 */
export interface HomePage {
  title: string;
  noindex: boolean;
  theme: string;
  /** The colour roles, as a style attribute's value. */
  roles: string;
  head: string;
  /** The header and the opening, down to the designer's place. */
  before: string;
  /** The rest of the home page, then the footer. */
  after: string;
}

/** The theme of the owner's pages: it stops the build when content/site.ts names one the library has not. */
export function themeOf(site: Site) {
  const theme = THEMES.find((candidate) => candidate.id === site.theme);
  if (!theme) throw new Error(`"${site.theme}" is not a theme. It is \`theme\` in content/site.ts.`);
  return theme;
}

/** The structured data of the home page: the organization, the site and the questions, in one @graph. It repeats what the page shows. */
export function homeData(site: Site, faq: Faq[]): object {
  const at = `${site.url}/`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${at}#organization`,
        name: site.name,
        url: at,
        email: site.contactEmail,
        address: { '@type': 'PostalAddress', streetAddress: site.address, addressRegion: site.region },
      },
      { '@type': 'WebSite', '@id': `${at}#website`, name: site.name, url: at, publisher: { '@id': `${at}#organization` } },
      {
        '@type': 'FAQPage',
        '@id': `${at}#faq`,
        mainEntity: faq.map((one) => ({ '@type': 'Question', name: one.question, acceptedAnswer: { '@type': 'Answer', text: one.answer } })),
      },
    ],
  };
}

/** The questions as a list. Each question is an h3 under the section's h2, so no heading level is skipped. */
function faqSection(faq: Faq[]): string {
  if (faq.length === 0) return '';
  const items = faq.map((one) => [`      <li class="pg-faq-item">`, `        <h3>${esc(one.question)}</h3>`, `        <p>${esc(one.answer)}</p>`, `      </li>`].join('\n'));
  return [
    '  <section class="pg-section pg-faq-section" aria-labelledby="pg-faq-heading">',
    '    <div class="ui-container">',
    '      <div class="ui-section-heading">',
    '        <h2 id="pg-faq-heading">Questions people ask</h2>',
    '      </div>',
    '      <ul class="pg-faq">',
    ...items,
    '      </ul>',
    '    </div>',
    '  </section>',
  ].join('\n');
}

/** A part of the home page's text, in the column a person reads. An empty part is nothing. */
const text = (part: string): string[] => (part.trim() ? [`    <div class="ui-container pg-prose pg-after-text">${markdown(part)}</div>`] : []);

/** The three strings the home page is made of. `home` is content/home.md and `faq` its questions. */
export function homePage(site: Site, home: MarkdownFile, faq: Faq[], nav: NavLink[], legal: NavLink[]): HomePage {
  const title = need(home, 'title');
  const description = need(home, 'description');
  const theme = themeOf(site);
  // The first paragraph is the sentence under the title. What follows is shown after the designer.
  const cut = home.body.indexOf('\n\n');
  const lede = cut === -1 ? home.body : home.body.slice(0, cut);
  const rest = cut === -1 ? '' : home.body.slice(cut).trim();
  // The line {{faq}} gives way to the questions; the text before it and the text after it each keep their own column.
  const [beforeFaq = '', afterFaq = ''] = rest.split(/^{{faq}}$/m);
  // The home page is also the page of every private link and of every admin page: its links and its files are paths from the root.
  const input: PageInput = { site, path: '', address: 'root', title, description, body: '', structuredData: homeData(site, faq), nav, legal };
  return {
    title,
    noindex: !site.launchReady,
    theme: theme.id,
    roles: rolesAsStyle(resolveColourSet(site.colours, theme.base).roles),
    head: headOf(input),
    // The wrapper opens here and closes in the second half, with the designer's balanced section in between: so the
    // page's <main> holds the opening, the designer's place and the rest of the page.
    before: [
      '<div data-route="home">',
      '  <a class="ui-skip-link" href="#content">Skip to content</a>',
      `  ${headerOf(site, '', nav, 'root')}`,
      '  <main id="content" class="pg-home">',
      '    <section class="pg-opening" aria-labelledby="pg-title">',
      '      <div class="ui-container">',
      '        <div class="pg-opening-inner">',
      `        <h1 id="pg-title">${esc(title)}</h1>`,
      `        <div class="pg-lede">${markdown(lede)}</div>`,
      '          <div class="pg-opening-actions"><a class="ui-btn ui-btn-primary" href="#designer">Start designing</a></div>',
      '        </div>',
      '      </div>',
      '    </section>',
    ].join('\n'),
    after: ['    <div class="pg-after">', ...text(beforeFaq), faqSection(faq), ...text(afterFaq), '    </div>', '  </main>', `  ${footerOf(site, '', nav, legal, 'root')}`, '</div>'].join(
      '\n',
    ),
  };
}
