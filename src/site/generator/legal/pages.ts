import notice from '../../icons/LICENSE?raw';
import { consentBanner, heldScripts, type ActiveTool } from '../../consent/banner';
import type { Content, FooterContent } from '../../spec/content';
import type { Design } from '../../spec/design';
import { resolveColourSet } from '../../tokens/presets';
import { getTheme } from '../../themes';
import { relativeTo } from '../head';
import type { GenerateInput, ProjectFile } from '../project';
import { renderDocument, renderSubPage } from '../render';
import { INLINE_CLASS_SCRIPT } from '../scripts';
import type { RenderContext } from '../../contract/section';
import { formFieldsOf } from './fields';
import { LEGAL_PAGES } from './index';
import accessibility from './accessibility.html?raw';
import cookies from './cookies.html?raw';
import privacy from './privacy.html?raw';
import terms from './terms.html?raw';

const TEMPLATES: Record<string, string> = { privacy, terms, cookies, accessibility };

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (parts: string[]): string => (parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** Fills every {{token}}. A token with no value is an error, never an empty string. */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => {
    if (key in values) return values[key]!;
    throw new Error(`A legal page asks for "{{${key}}}", which was not given.`);
  });
}

/**
 * The footer's legal links: what the client typed, then the four pages this site ships with. Nothing is appended when
 * the download is made with `legal: false`: then there are no pages to link to (Task 1.15's test, "can be switched off").
 */
export function appendLegalLinks(design: Design, content: Content, href: (target: string) => string, legal = true): Content {
  const footer = design.sections.find((section) => section.type === 'footer');
  if (!footer || !legal) return content;
  const typed = (content.sections[footer.id] as FooterContent | undefined)?.legalLinks ?? [];
  const made = LEGAL_PAGES.map((page) => ({ label: page.navLabel, url: href(`/${page.slug}/`) }));
  return { ...content, sections: { ...content.sections, [footer.id]: { ...content.sections[footer.id], legalLinks: [...typed, ...made] } } };
}

/** "24 November 2026" from "2026-11-24". */
const dayWords = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A detail only a person can supply: the kit's own mark, with what is missing. It is reported and never filled with something plausible. */
const blank = (name: string, text: string): string => `<span data-sample data-blank="${name}">[SAMPLE: ${text}]</span>`;

/** The sentence that says how to contact the business, or a blank when the client gave no address. */
const writeTo = (email: string): string => (email ? `Write to ${esc(email)}.` : blank('email', 'the address that enquiries and requests are sent to'));

/**
 * A word that only joins two others: in English, and in the few other languages an English business name borrows from.
 * A title cut between words is not left ending in one.
 */
const JOINER = /^(and|or|nor|for|of|the|at|in|on|to|by|from|with|en|et|de|du|des|la|le|les|del|della|di|van|von|der|den|und|&|\+|[-–—/|])$|[,;:]$/i;

/**
 * The title of a legal page. It is never over 60 characters, as the home page's is not (G.2), because
 * `TITLE_TOO_LONG` is an error and a business name may be 60 characters on its own. It is the page's name, a bar and
 * the business's name while the whole fits. Otherwise it is the page's name, a bar and as many whole words of the
 * business's name as fit, and a last word that only joins two others is left off: "Northside Home Services and" is
 * not a name. When not one word of the name fits, it is the page's name alone. It is exported for the test of
 * Task 1.11 that reads the head of the legal pages, which needs the title as the generator writes it.
 */
export function legalTitle(pageTitle: string, businessName: string): string {
  const whole = `${pageTitle} | ${businessName}`;
  if (whole.length <= 60) return whole;
  const room = 60 - pageTitle.length - 3;
  const words: string[] = [];
  for (const word of businessName.split(/\s+/).filter(Boolean)) {
    // The words so far, a space, and this word. The spaces between the words so far are counted once, by `join`.
    if (words.join(' ').length + 1 + word.length > room) break;
    words.push(word);
  }
  while (words.length && JOINER.test(words.at(-1)!)) words.pop();
  return words.length ? `${pageTitle} | ${words.join(' ')}` : pageTitle;
}

/**
 * The four legal pages, each with the site's own header and footer.
 * `home.body` is the rendered home page: what the form asks for is read from it.
 * `home.og` is the link-preview picture the home page was given, when one was drawn. Every legal page is given the same.
 */
export function legalPages(input: GenerateInput, home: { body: string; tools: ActiveTool[]; today: string; og?: { url: string; width: number; height: number; alt: string } }, remember: (path: string) => void): ProjectFile[] {
  const { design, content, examples } = input;
  const site = content.site;
  const theme = getTheme(design.theme);
  if (!theme) throw new Error(`"${design.theme}" is not a theme.`);
  const { roles } = resolveColourSet(design.colours, theme.base);
  const fields = formFieldsOf(home.body);
  const tools = home.tools;
  const names = tools.map((tool) => tool.name);
  const has = (photoId: string, shapeId: string, width: number): boolean =>
    input.renditions.some((r) => r.photoId === photoId && r.shapeId === shapeId && r.width === width);
  const today = dayWords(home.today);

  return LEGAL_PAGES.map((page) => {
    const from = `${page.slug}/`;
    const at = (target: string): string => relativeTo(from, target);
    const file = (path: string): string => {
      remember(path);
      return at(path);
    };
    const ctx: RenderContext = {
      mode: 'export',
      href: at,
      photoSrc: (photoId, shapeId, width) => file(has(photoId, shapeId, width) ? `images/${photoId}-${shapeId}-${width}.webp` : `images/placeholder-${shapeId}-${width}.webp`),
      placeholderSrc: (shapeId, width) => file(`images/placeholder-${shapeId}-${width}.webp`),
    };
    const policy = `<a href="${at('cookies/')}">Cookie policy</a>`;
    const html = fill(TEMPLATES[page.slug]!, {
      businessName: esc(site.businessName),
      contactEmail: writeTo(site.email ?? ''),
      today,
      formFields: fields.length
        ? `<p>The contact form on this website asks for, and only for:</p>\n<ul class="ui-form-fields">${fields.map((field) => `<li data-field="${esc(field.name)}">${esc(field.asked)}</li>`).join('')}</ul>`
        : '<p>This website has no form. It asks you for nothing.</p>',
      cookieSection: tools.length ? `<p>This website would like to use ${esc(list(names))} to count visits. Until you choose, nothing from it is loaded, and you can say no. See the ${policy}.</p>` : '<p>This website sets no cookies, and it uses no statistics or advertising service.</p>',
      cookieTable: tools.length ? cookieTable(tools) : '<p>This website sets no cookies.</p>',
      cookieChoice: tools.length ? consentBanner(tools, { open: true }) : '<p>Because nothing needs your permission, you are not asked.</p>',
      dnt: tools.length ? 'The statistics on this website do not read that setting. Use the Reject button instead.' : 'There is nothing to track, so the setting makes no difference.',
      otherSites: tools.length ? `<p>This website loads ${esc(list(names))} to count visits. It is loaded only after you say yes. See the ${policy}.</p>` : '<p>This website loads nothing from another website that follows you.</p>',
    });
    const render = { design, content, examples, mode: 'export' as const, ctx };
    const body = renderSubPage(render, { title: page.title, html });
    const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
    const isPolicy = page.slug === 'cookies';
    const document = renderDocument(render, {
      title: legalTitle(page.title, site.businessName),
      description: page.description,
      url: `${input.domain}/${page.slug}/`,
      themeColor: roles.bg,
      icon: '../favicon.svg',
      fonts: '../fonts/',
      styles: ['../styles.css'],
      iconNotice: notice,
      icons,
      inlineScript: INLINE_CLASS_SCRIPT,
      script: '../script.js',
      // The picture the home page was given, so a link to this page shows it too.
      og: home.og,
      // The banner waits on the other three pages. On the Cookie policy page it is part of the text, open.
      bodyStart: tools.length && !isPolicy ? consentBanner(tools, { policyUrl: '../cookies/' }) : undefined,
      // Every page holds its tools, held. The Cookie policy page is where a choice is changed, so it is where "Accept"
      // must find them: without this line a visitor who says yes there never gets the tool (Task 1.16's sweep test).
      heldScripts: tools.length ? heldScripts(tools) : undefined,
      // The page's own header, article and footer. Without it `renderDocument` writes the home page's body (F.4).
      body,
    });
    return { path: `public/${page.slug}/index.html`, data: document };
  });
}

/**
 * The table of every cookie, for the Cookie policy. It is never typed by hand.
 * A table is wider than a phone's column, so it sits in a box that scrolls inside the column (`ui-prose-scroll`, D.3).
 * The box takes the keyboard's focus and is named by the heading of its section (`cookies.html`), so that a visitor
 * who cannot use a touch screen can scroll it too: a box that scrolls and takes no focus is a fault an audit reports.
 */
function cookieTable(tools: ActiveTool[]): string {
  const rows = [
    ['<code>consent</code>', 'Remembers that you said yes.', 'Needed, to remember your choice', 'One year'],
    ...tools.map((tool) => [`none (${esc(tool.name)})`, esc(tool.stores), 'Statistics', 'Nothing is stored on your device']),
  ];
  return [
    '<div class="ui-prose-scroll" role="region" aria-labelledby="cookies-table" tabindex="0">',
    '<table class="ui-prose-table">',
    '  <caption>Cookies this website sets</caption>',
    '  <thead><tr><th scope="col">Cookie</th><th scope="col">What it is for</th><th scope="col">Kind</th><th scope="col">How long it lasts</th></tr></thead>',
    `  <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>`,
    '</table>',
    '</div>',
  ].join('\n');
}
