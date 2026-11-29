import { resolveBands } from '../../site/contract/bands';
import { getLayout } from '../../site/contract/catalog';
import type { Design, SectionInstance } from '../../site/spec/design';
import { appendLegalLinks } from '../../site/generator/legal/pages';
import { renderSection, type RenderInput } from '../../site/generator/render';
import { rolesAsStyle } from '../../site/generator/styles';
import { resolveColourSet } from '../../site/tokens/presets';
import { getTheme } from '../../site/themes';
import { previewContext, previewDocument, type PreviewInput } from './context';

/** The page as every layout is given it: which sections there are, in what order, and how each is named in the navigation. */
const outlineOf = (design: Design): string => JSON.stringify(design.sections.map((section) => [section.id, section.type, section.navLabel ?? null]));

/** Whether a layout of the design uses the bar for phones, which stands outside the sections (F.4). */
const usesActionBar = (design: Design): boolean => design.sections.some((section) => (getLayout(section.type, section.layout)?.meta.behaviours ?? []).includes('action-bar'));

const inside = (section: SectionInstance): boolean => section.type !== 'header' && section.type !== 'footer';

/** A whole rendering of the preview, in a document of its own that nothing shows: what stands outside the sections is taken from it. */
const renderedApart = (input: PreviewInput): Document => new DOMParser().parseFromString(previewDocument(input), 'text/html');

/**
 * What the client site's script does at its start, for a frame that runs no script (Task 3.8). The stylesheets of the
 * headers read the class `js` on the root, and without it a header on a phone stands with its menu open, because nothing
 * is hidden unless JavaScript is running. The page adds the class, and does then what `nav.js` does at once: each menu
 * of a header is shut, its button says so, and the header is marked as not scrolled. A header drawn again comes the
 * same way. The press of a menu's button is answered by `PreviewFrame`, as `nav.js` answers it.
 */
export function asWithScript(doc: Document): void {
  doc.documentElement.classList.add('js');
  for (const nav of doc.querySelectorAll<HTMLElement>('[data-nav]')) {
    nav.setAttribute('data-scrolled', 'false');
    nav.classList.remove('ui-nav-open');
    nav.querySelector('[data-nav-toggle]')?.setAttribute('aria-expanded', 'false');
    for (const panel of nav.querySelectorAll<HTMLElement>('[data-nav-panel]')) panel.hidden = true;
  }
}

/**
 * Brings the frame's document from `before` to `after`, in place. The frame is never loaded again and its document is
 * never opened again, so where it is scrolled to stays, and its address stays `about:srcdoc`.
 *
 * A theme or colour change sets `data-theme` and the CSS variables on `<html>`. A layout or wording change re-renders
 * that one section and swaps its outer HTML, and with it every section whose band that change moves: a band is worked
 * out from a section's own layout and the band of the section before it (`resolveBands`), so it is not the section's
 * own (issue #286). Adding, removing and moving changes the children of `<main>`. What stands
 * outside the sections, the drawing of every icon and the bar for phones, is taken from a whole rendering when it may
 * have changed, and put in the place of the old one. `before` left out draws everything again.
 */
export function updateDocument(doc: Document, before: PreviewInput | undefined, after: PreviewInput): void {
  const theme = getTheme(after.design.theme);
  if (!theme) throw new Error(`"${after.design.theme}" is not a theme.`);
  // The colours are never in a stylesheet: they are on <html>, in the preview and in a download alike (F.5).
  const { roles } = resolveColourSet(after.design.colours, theme.base);
  doc.documentElement.dataset.theme = theme.id;
  doc.documentElement.setAttribute('style', rolesAsStyle(roles));
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', roles.bg ?? '');

  const outlineChanged = !before || outlineOf(before.design) !== outlineOf(after.design);
  const siteChanged = !before || before.content.site !== after.content.site;
  const sharedChanged = !before || before.examples !== after.examples || before.marks !== after.marks || before.photoUrl !== after.photoUrl;
  if (siteChanged) {
    // The name of the business is in the head of every page (F.4).
    const name = after.content.site.businessName;
    doc.title = name.trim() || 'Your website';
    doc.querySelector('meta[property="og:site_name"]')?.setAttribute('content', name);
  }
  // The footer lists the four legal pages of the site from Task 1.15 on. `renderBody` appends them to its wording before
  // it draws it, and never changes the wording it is given, so a footer drawn again here is given them the same way.
  const ctx = previewContext(after);
  const render: RenderInput = { design: after.design, content: appendLegalLinks(after.design, after.content, ctx.href), examples: after.examples, mode: 'preview', ctx };
  const bands = resolveBands(after.design.sections.map((section) => getLayout(section.type, section.layout)?.meta.band ?? 'page'));

  // The roots of the sections as they are after the change, by id. One is drawn again only when what it shows changed,
  // the band it stands on included.
  const roots = new Map<string, Element>();
  let heroChanged = false;
  after.design.sections.forEach((section, at) => {
    const old = doc.getElementById(section.id);
    const was = before?.design.sections.find((one) => one.id === section.id);
    const changed = !old || !was || outlineChanged || siteChanged || sharedChanged
      || was.layout !== section.layout || was.type !== section.type || was.navLabel !== section.navLabel
      || before?.content.sections[section.id] !== after.content.sections[section.id]
      // A section's band is not its own: two neighbours never share one, and the second gives way (`resolveBands`). So
      // the band it should have is worked out from its own layout and the one before it, and a change of layout in the
      // section before it moves it to another band. It is drawn again with the band it has now (issue #286).
      || old.dataset.band !== bands[at];
    if (!changed) {
      roots.set(section.id, old);
      return;
    }
    if (section.type === 'hero') heroChanged = true;
    const holder = doc.createElement('template');
    holder.innerHTML = renderSection(render, section, bands[at]);
    const root = holder.content.firstElementChild;
    if (!root) return;
    if (old) old.replaceWith(root);
    roots.set(section.id, root);
  });
  // A section that is gone takes its root with it.
  for (const root of [...doc.querySelectorAll<HTMLElement>('[data-section]')]) if (!roots.has(root.id)) root.remove();

  // Where each root stands: the header before <main>, the other sections inside it in the order of the design, the footer after it.
  const body = doc.body;
  let main = doc.getElementById('main');
  if (!main) {
    main = doc.createElement('main');
    main.id = 'main';
    body.insertBefore(main, body.firstChild);
  }
  const inner = after.design.sections.filter(inside).map((section) => roots.get(section.id)).filter((root): root is Element => root !== undefined);
  const header = after.design.sections.find((section) => section.type === 'header');
  const footer = after.design.sections.find((section) => section.type === 'footer');
  const head = header ? roots.get(header.id) : undefined;
  const foot = footer ? roots.get(footer.id) : undefined;
  if (head && head.parentElement !== body) body.insertBefore(head, main);
  for (const root of inner) if (root.parentElement !== main) main.appendChild(root);
  // The children are set again only when their order changed, so a section that stayed where it was is not moved.
  const wanted = inner.map((root) => root.id).join(' ');
  const current = [...main.children].map((child) => child.id).join(' ');
  if (wanted !== current) main.replaceChildren(...inner);
  if (foot && foot.parentElement !== body) body.insertBefore(foot, main.nextSibling);

  // What stands outside the sections. The bar for phones shows the main button and the phone number, so it is drawn
  // again when the design starts or stops using it, when the hero changes, and when the wording of the site does. The
  // drawing of every icon (F.4) is drawn again when a section drawn again uses one it does not hold.
  const barBefore = before ? usesActionBar(before.design) : false;
  const barAfter = usesActionBar(after.design);
  const barChanged = barBefore !== barAfter || (barAfter && (heroChanged || siteChanged));
  const drawn = [...doc.querySelectorAll('[data-section] use, [data-action-bar] use')].map((use) => use.getAttribute('href') ?? '');
  const held = new Set([...doc.querySelectorAll('body > svg symbol')].map((symbol) => `#${symbol.id}`));
  const spriteChanged = drawn.some((href) => !held.has(href));
  if (barChanged || spriteChanged) {
    const whole = renderedApart(after);
    if (barChanged) {
      // The bar stands after the footer, as `renderDocument` writes it (F.4).
      doc.querySelector('[data-action-bar]')?.remove();
      const bar = whole.querySelector('[data-action-bar]');
      if (bar) body.appendChild(doc.adoptNode(bar));
    }
    if (spriteChanged) {
      const sprite = whole.querySelector('body > svg');
      const old = doc.querySelector('body > svg');
      if (sprite && old) old.replaceWith(doc.adoptNode(sprite));
      else if (sprite) body.insertBefore(doc.adoptNode(sprite), body.firstChild);
    }
  }
  // A header drawn again comes as the renderer writes it, with its menu open: the page shuts it, as the script would.
  asWithScript(doc);
}
