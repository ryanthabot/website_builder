import type { ComponentChildren } from 'preact';

/**
 * What stands around a step (issue #234): the toolbar row of the step's controls and one sentence of help under it.
 * The step's name is not here: it is in the bar.
 */
export function StepView({ help, toolbar, toolbarEnd = false }: {
  help: ComponentChildren;
  /** The controls of the step, in one row under the bar. */
  toolbar?: ComponentChildren;
  /** The row's controls stand at its right end, beside the preview. */
  toolbarEnd?: boolean;
}) {
  return (
    <>
      {toolbar ? <div class={`b-toolbar${toolbarEnd ? ' b-toolbar-end' : ''}`}>{toolbar}</div> : null}
      <p class="b-help">{help}</p>
    </>
  );
}

/**
 * Whether this is the owner's home page, where the tool is one part of the page (plan.md O.6): the page has a `main` of
 * its own there, and the tool stands inside it, in the designer's region. The route says which page it is
 * (`scripts/home-plugin.ts`).
 */
export const onHomePage = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.route === 'home';

/**
 * What the tool does when the step changes, or when a design opens (src/builder/app.tsx). While a design is open the root
 * of the document says so (`data-design="open"`): the owner's home page reads it, and the tool's stylesheet makes the
 * document keep the bar's height for what is scrolled into view. And on the home page, where the tool sits inside a long
 * page, the tool comes to the very top of the window: a step began under the page's opening, and on a phone three buttons
 * of the page stood above a sliver of the canvas. On no other page: where the tool is the whole page it starts at its
 * top, and there is nothing to bring (issue #258, item 3).
 */
export function stepChanged(open: boolean, tool?: { current: { getBoundingClientRect(): DOMRect } | null }): void {
  document.documentElement.dataset.design = open ? 'open' : 'closed';
  if (!open || !onHomePage()) return;
  // By an absolute place of the window, and not by `scrollIntoView`: that stops short of the top by the room the document
  // keeps for the bar (`scroll-padding-top`, tool.css), and the bar must stand at the top of the window.
  const root = tool?.current;
  if (root) window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
}

/**
 * Where a step is drawn. Where the tool is the page (a private link, an admin page), it is the main region of the page,
 * which a skip link goes to. Where the page already has one, it is a plain container (`landmark` left out): the review
 * page, around its steps, and the owner's home page, whose one `main` holds the designer's region, a region landmark.
 * A `main` may not stand inside another.
 */
export function Main({ landmark = !onHomePage(), children }: { landmark?: boolean; children?: ComponentChildren }) {
  return landmark ? (
    <main id="main" class="b-main">
      {children}
    </main>
  ) : (
    <div class="b-main">{children}</div>
  );
}
