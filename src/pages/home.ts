import type { Site } from '../../content/site';
import type { ActiveTool } from '../site/consent/banner';
import { THEMES } from '../site/themes';
import { postUrl, type Post } from './blog';
import { esc, markdown, renderPage } from './render';
import { need, type MarkdownFile, type NavLink } from './read';

/** One question shown on the home page, from content/faq.json. */
export interface Faq {
  question: string;
  answer: string;
}

/** A date as a person reads it: "12 November 2026". */
export const dayWord = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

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
    '    <section class="pg-section pg-faq-section" aria-labelledby="pg-faq-heading">',
    '      <div class="ui-container">',
    '        <div class="ui-section-heading">',
    '          <h2 id="pg-faq-heading">Questions people ask</h2>',
    '        </div>',
    '        <ul class="pg-faq">',
    ...items,
    '        </ul>',
    '      </div>',
    '    </section>',
  ].join('\n');
}

/** The newest posts as a list of links with their dates. Each title is an h3 under the section's h2. */
function postsSection(posts: Post[]): string {
  if (posts.length === 0) return '';
  const items = posts.map((post) =>
    [`      <li class="pg-post-item">`, `        <h3 class="pg-post-title"><a href="${postUrl(post)}">${esc(post.title)}</a></h3>`, `        <p class="pg-post-meta"><time datetime="${post.published}">${dayWord(post.published)}</time></p>`, `        <p>${esc(post.description)}</p>`, `      </li>`].join('\n'),
  );
  return [
    '    <section class="pg-section pg-posts-section" aria-labelledby="pg-posts-heading">',
    '      <div class="ui-container">',
    '        <div class="ui-section-heading">',
    '          <h2 id="pg-posts-heading">From the blog</h2>',
    '        </div>',
    '        <ul class="pg-posts">',
    ...items,
    '        </ul>',
    '      </div>',
    '    </section>',
  ].join('\n');
}

/** A part of the home page's text, in the column a person reads. An empty part is nothing. */
const text = (part: string): string[] => (part.trim() ? [`    <div class="ui-container pg-prose pg-after-text">${markdown(part)}</div>`] : []);

/**
 * The designer's place on the home page. Until its code arrives, the visitor sees a picture of it: one for a desk, and
 * on a phone its own, the designer at the width of a phone, whose writing can be read there. `scripts/home-plugin.ts`
 * brings the code to `<div id="app">`, and `src/builder/main.tsx` takes the picture away when the designer is there.
 */
function designerPlace(): string {
  return [
    '  <section class="pg-designer" id="designer" aria-label="The designer">',
    '    <div class="pg-designer-fallback" id="designer-fallback">',
    '      <picture>',
    '        <source media="(max-width: 48rem)" srcset="/designer-phone.webp" width="780" height="1040" />',
    '        <img src="/designer.webp" alt="A website being designed: a page with arrows beside each section to change its look" width="1280" height="800" decoding="async" />',
    '      </picture>',
    '      <noscript><p class="pg-noscript">The designer needs JavaScript. Everything else on this page can be read without it.</p></noscript>',
    '    </div>',
    '    <div id="app"></div>',
    '  </section>',
  ].join('\n');
}

/**
 * The home page, whole: a page `renderPage` writes, as every public page is (issue #298). Its main holds the opening,
 * the designer's place and the rest of the page. `home` is content/home.md, `faq` its questions and `posts` the blog's
 * newest posts. The first paragraph of the file is the sentence under the title; what follows is shown after the
 * designer, where the line {{faq}} gives way to the questions and the line {{posts}} to the posts.
 *
 * `tools`: a tool that is on puts the banner on the page and holds the tool until a choice is made, as on every page.
 * The shell of the private links and of the admin pages is another file, `appShell` (src/pages/shell.ts), and gets none.
 */
export function homePage(site: Site, home: MarkdownFile, faq: Faq[], posts: Post[], nav: NavLink[], legal: NavLink[], tools: ActiveTool[] = []): string {
  const title = need(home, 'title');
  const description = need(home, 'description');
  // The first paragraph is the sentence under the title. What follows is shown after the designer.
  const cut = home.body.indexOf('\n\n');
  const lede = cut === -1 ? home.body : home.body.slice(0, cut);
  const rest = cut === -1 ? '' : home.body.slice(cut).trim();
  // The text around the two lines, and the two sections they stand for, each keep their own room.
  const pieces = rest.split(/^{{(faq|posts)}}$/m).flatMap((piece, at) => (at % 2 === 0 ? text(piece) : [piece === 'faq' ? faqSection(faq) : postsSection(posts)]));
  return renderPage({
    site,
    path: '',
    // The page's links and its files are paths from the root, as the designer's code on this page asks for its own (src/builder/main.tsx).
    address: 'root',
    title,
    description,
    body: [
      '  <section class="pg-opening" aria-labelledby="pg-title">',
      '    <div class="ui-container">',
      '      <div class="pg-opening-inner">',
      `        <h1 id="pg-title">${esc(title)}</h1>`,
      `        <div class="pg-lede">${markdown(lede)}</div>`,
      '        <div class="pg-opening-actions"><a class="ui-btn ui-btn-primary" href="#designer">Start designing</a></div>',
      '      </div>',
      '    </div>',
      '  </section>',
      designerPlace(),
      // Each piece keeps its own room.
      '  <div class="pg-after">',
      ...pieces.map((piece) => `    ${piece}`),
      '  </div>',
    ].join('\n'),
    structuredData: homeData(site, faq),
    nav,
    legal,
    tools,
  });
}
