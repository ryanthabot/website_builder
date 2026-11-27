import { resolveBands } from '../../site/contract/bands';
import { getLayout } from '../../site/contract/catalog';
import type { Design, SectionInstance } from '../../site/spec/design';
import { renderSection, type RenderInput } from '../../site/generator/render';
import { rolesAsStyle } from '../../site/generator/styles';
import { resolveColourSet } from '../../site/tokens/presets';
import { getTheme } from '../../site/themes';
import { previewContext, type PreviewInput } from './context';

/** The page as every layout is given it: which sections there are, in what order, and how each is named in the navigation. */
const outlineOf = (design: Design): string => JSON.stringify(design.sections.map((section) => [section.id, section.type, section.navLabel ?? null]));

/** Whether a layout of the design uses the bar for phones, which stands outside the sections (F.4). */
const usesActionBar = (design: Design): boolean => design.sections.some((section) => (getLayout(section.type, section.layout)?.meta.behaviours ?? []).includes('action-bar'));

const inside = (section: SectionInstance): boolean => section.type !== 'header' && section.type !== 'footer';

/**
 * Brings the frame's document from `before` to `after` without loading the frame again, so where it is scrolled to stays.
 * A theme or colour change sets `data-theme` and the CSS variables on `<html>`. A layout or wording change re-renders that
 * one section and swaps its outer HTML. Adding, removing and moving changes the children of `<main>`. Returns false when
 * something outside the sections changed too, and the whole document is to be written again (`PreviewHandle.refresh`).
 */
export function updateDocument(doc: Document, before: PreviewInput | undefined, after: PreviewInput): boolean {
  const theme = getTheme(after.design.theme);
  if (!theme) throw new Error(`"${after.design.theme}" is not a theme.`);
  // The colours are never in a stylesheet: they are on <html>, in the preview and in a download alike (F.5).
  const { roles } = resolveColourSet(after.design.colours, theme.base);
  doc.documentElement.dataset.theme = theme.id;
  doc.documentElement.setAttribute('style', rolesAsStyle(roles));
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', roles.bg ?? '');

  const outlineChanged = !before || outlineOf(before.design) !== outlineOf(after.design);
  const siteChanged = !before || before.content.site !== after.content.site;
  const sharedChanged = !before || before.examples !== after.examples || before.photoUrl !== after.photoUrl;
  const render: RenderInput = { design: after.design, content: after.content, examples: after.examples, mode: 'preview', ctx: previewContext(after) };
  const bands = resolveBands(after.design.sections.map((section) => getLayout(section.type, section.layout)?.meta.band ?? 'page'));

  // The roots of the sections as they are after the change, by id. One is drawn again only when what it shows changed.
  const roots = new Map<string, Element>();
  const heroChanged = { value: false };
  after.design.sections.forEach((section, at) => {
    const old = doc.getElementById(section.id);
    const was = before?.design.sections.find((one) => one.id === section.id);
    const changed = !old || !was || outlineChanged || siteChanged || sharedChanged
      || was.layout !== section.layout || was.type !== section.type || was.navLabel !== section.navLabel
      || before?.content.sections[section.id] !== after.content.sections[section.id];
    if (!changed) {
      roots.set(section.id, old);
      return;
    }
    if (section.type === 'hero') heroChanged.value = true;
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

  // The bar for phones stands outside the sections. When the design starts or stops using it, or when what it shows may
  // have changed, the whole document is written again.
  const barBefore = before ? usesActionBar(before.design) : false;
  const barAfter = usesActionBar(after.design);
  return barBefore === barAfter && !(barAfter && (heroChanged.value || siteChanged));
}
