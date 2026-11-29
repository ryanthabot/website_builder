import { useEffect, useRef } from 'preact/hooks';
import type { Marks } from '../../site/contract/section';
import type { Content } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import { previewDocument, type PreviewInput } from './context';
import { asWithScript, updateDocument } from './updates';

/** What the page can ask of the frame once its first document is in it. */
export interface PreviewHandle {
  /** Where each section is, in pixels from the top of the frame's viewport, as `getBoundingClientRect` gives them. */
  sectionRects(): Array<{ id: string; top: number; height: number }>;
  /** Brings a section to the top of the frame, as a link to it would. */
  scrollTo(id: string): void;
  /** Writes the whole document again without loading the frame, and keeps where it is scrolled to. */
  refresh(): void;
}

export interface PreviewFrameProps {
  design: Design;
  content: Content;
  examples?: Content;
  /** The marks of what the design leaves empty (issue #235): given by the builder's steps, and by no demo and no review. */
  marks?: Marks;
  /** What a section with no wording says, by its type (issue #328), where no marks are given: the client's review page gives it for a draft. */
  empty?: Marks['empty'];
  /** `edit` when the page's controls reach into the preview, `view` when it only shows the site (Task 3.3, Task 3.7). */
  mode: 'edit' | 'view';
  /** The frame's width in pixels, or the whole of what holds it. */
  width?: number | 'full';
  /** The address of a photo. Left out, a photo is read from the builder, where it was saved. */
  photoUrl?(photoId: string): string;
  onReady?(handle: PreviewHandle): void;
}

/**
 * The site as a visitor will see it, in a frame. The frame is an `iframe` with `srcdoc`, which makes it same-origin with
 * the page: the page changes its document in place and never loads the frame again, so the scroll position stays. The
 * document is written by the same renderer as a download, and every change goes through that renderer too, so nothing a
 * visitor typed is ever markup.
 *
 * A link or a form in the preview goes nowhere: there is nowhere to go (E.1), and a click that moved the frame would
 * lose its document.
 */
export function PreviewFrame({ design, content, examples, marks, empty, mode, width = 'full', photoUrl, onReady }: PreviewFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const first = useRef<PreviewInput>({ design, content, examples, marks, empty, photoUrl });
  const shown = useRef<PreviewInput>(first.current);
  const loaded = useRef(false);
  const pending = useRef<PreviewInput | null>(null);

  // The first document is written once the frame is in the page, and the frame is never loaded again. It is not
  // written while the component renders: the renderer is preact-render-to-string, and preact/debug keeps its books
  // on the component being rendered.
  const document = (): Document | undefined => frame.current?.contentDocument ?? undefined;
  // A change is made in the document itself, from what was shown last to what is to be shown now. The document is
  // never opened again, so its address stays `about:srcdoc` and where the frame is scrolled to stays.
  const apply = (input: PreviewInput, before: PreviewInput | undefined): void => {
    const doc = document();
    if (!doc) return;
    updateDocument(doc, before, input);
    shown.current = input;
  };

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const ready = (): void => {
      loaded.current = true;
      const win = element.contentWindow;
      const doc = element.contentDocument;
      if (!win || !doc) return;
      // The frame runs no script. What the client site's script does at its start is done here, once the document is
      // in the frame (Task 3.8): the root is marked as it is on a site with the script, and each menu is shut.
      asWithScript(doc);
      // No link in the preview goes where its address says: there is nowhere to go (E.1), and a click that moved the
      // frame would lose its document. That holds for "#section" too: the document of the frame is about:srcdoc, which
      // is no base for an address, so the browser reads "#section" against the address of the page, and would load the
      // builder itself in the frame. A link to a section of the page moves the scroll of the frame instead.
      // An element of the frame belongs to the window of the frame, so it is that window's Element the target is
      // asked against: asked against the page's own, no element of the frame is ever an Element, and nothing was stopped.
      // The listeners are on the window, in the capture phase, and are attached once for the life of the frame.
      const ElementOfTheFrame = (win as unknown as { Element?: typeof Element } | null)?.Element;
      /** Shuts every menu of the frame's headers, as `nav.js` does, and says so on each button. `focus` gives the focus back to the button of the menu it shut. */
      const shutMenus = (focus: boolean): void => {
        for (const nav of doc.querySelectorAll<HTMLElement>('[data-nav]')) {
          const open = nav.classList.contains('ui-nav-open');
          nav.classList.remove('ui-nav-open');
          for (const panel of nav.querySelectorAll<HTMLElement>('[data-nav-panel]')) panel.hidden = true;
          const toggle = nav.querySelector<HTMLElement>('[data-nav-toggle]');
          toggle?.setAttribute('aria-expanded', 'false');
          if (focus && open) toggle?.focus();
        }
        doc.documentElement.style.removeProperty('overflow');
      };
      /** Marks each header as scrolled or not, as `nav.js` does while the page scrolls: a header may draw itself differently. */
      const markScrolled = (): void => {
        for (const nav of doc.querySelectorAll('[data-nav]')) nav.setAttribute('data-scrolled', String(win.scrollY > 8));
      };
      win.addEventListener('click', (event) => {
        const target = event.target;
        if (!ElementOfTheFrame || !(target instanceof ElementOfTheFrame)) return;
        // The button of a header's menu: what `nav.js` does on its press. The panel opens or shuts, the header says
        // which, so does the button, and the page behind an open menu does not scroll.
        const toggle = target.closest<HTMLElement>('[data-nav-toggle]');
        const nav = toggle?.closest<HTMLElement>('[data-nav]');
        const panel = nav?.querySelector<HTMLElement>('[data-nav-panel]');
        if (toggle && nav && panel) {
          const open = panel.hidden === true;
          shutMenus(false);
          nav.classList.toggle('ui-nav-open', open);
          panel.hidden = !open;
          toggle.setAttribute('aria-expanded', String(open));
          if (open) doc.documentElement.style.setProperty('overflow', 'hidden');
          return;
        }
        // A click anywhere outside the headers shuts an open menu, as `nav.js` does.
        if (!target.closest('[data-nav]')) shutMenus(false);
        const link = target.closest('a[href]');
        if (!link) return;
        event.preventDefault();
        const href = link.getAttribute('href') ?? '';
        if (href.startsWith('#')) element.contentDocument?.getElementById(href.slice(1))?.scrollIntoView({ block: 'start' });
      }, true);
      // Escape shuts an open menu and gives the focus back to its button, as `nav.js` does.
      win.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') shutMenus(true);
      });
      win.addEventListener('scroll', markScrolled, { passive: true });
      markScrolled();
      win.addEventListener('submit', (event) => event.preventDefault(), true);
      onReady?.(handle());
      if (pending.current) {
        apply(pending.current, shown.current);
        pending.current = null;
      }
    };
    element.addEventListener('load', ready);
    element.srcdoc = previewDocument(first.current);
    return () => element.removeEventListener('load', ready);
  }, []);

  useEffect(() => {
    const input = { design, content, examples, marks, empty, photoUrl };
    if (!loaded.current) {
      pending.current = input;
      return;
    }
    apply(input, shown.current);
  }, [design, content, examples, marks, empty, photoUrl]);

  const handle = (): PreviewHandle => ({
    sectionRects() {
      const doc = document();
      if (!doc) return [];
      return [...doc.querySelectorAll<HTMLElement>('[data-section]')].map((root) => {
        const rect = root.getBoundingClientRect();
        return { id: root.id, top: rect.top, height: rect.height };
      });
    },
    scrollTo(id) {
      document()?.getElementById(id)?.scrollIntoView({ block: 'start' });
    },
    refresh() {
      apply(shown.current, undefined);
    },
  });

  return (
    <iframe
      ref={frame}
      name="preview"
      title="Preview of your website"
      class="b-frame"
      style={{ width: width === 'full' ? '100%' : `${width}px` }}
      data-preview-mode={mode}
    />
  );
}
