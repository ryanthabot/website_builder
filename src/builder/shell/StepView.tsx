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
 * Where a step is drawn. It is the main region of the page, which a skip link goes to; where the page already has one
 * (the review page, around its steps), it is a plain container (`landmark` left out).
 */
export function Main({ landmark = true, children }: { landmark?: boolean; children?: ComponentChildren }) {
  return landmark ? (
    <main id="main" class="b-main">
      {children}
    </main>
  ) : (
    <div class="b-main">{children}</div>
  );
}
