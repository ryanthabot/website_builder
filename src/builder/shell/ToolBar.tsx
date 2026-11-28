import { h, type RefObject } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { backName, type StepDef } from './steps';

/**
 * The bar of the tool, always at the top: the wordmark at the left, the steps in the middle, and the primary action of
 * the step at the right (issue #234). The step that is current is marked, and its name is the heading of the page; an
 * earlier step is a way back; a later step is shown and is not a control. On a phone the steps are one short line,
 * "Step 2 of 4: Your wording", and one button goes back.
 *
 * A page that has steps gives them (the builder, and the review page while a design is being changed); a page that has
 * none draws the bar for its wordmark alone.
 */

/** What a step asks of the bar: the words of its primary action, when it is switched off, and what it does. */
export interface StepAction {
  label: string;
  disabled?: boolean;
  /** The id of what says why the action is switched off, for a reader of the page. */
  describedBy?: string;
  run(): void;
}

/** The primary action of the step that is showing, as the step publishes it (`useStepAction`). */
export const stepAction = signal<StepAction | undefined>(undefined);
/** Whether the page draws a bar of its own: then a shell around it draws none. */
export const pageBar = signal(false);

/**
 * Gives the bar the primary action of the step that called it. Called after every draw of the step, so the bar always
 * holds what the step would do now; and taken back when the step leaves the page.
 */
export function useStepAction(action: StepAction | undefined): void {
  const latest: RefObject<StepAction | undefined> = useRef(action);
  latest.current = action;
  useLayoutEffect(() => {
    stepAction.value = latest.current;
  });
  useLayoutEffect(() => () => {
    stepAction.value = undefined;
  }, []);
}

/** Says that the page draws the bar of the steps itself: a shell around it then draws none, and leaves the page the whole width (`pageBar`). Taken back when the page leaves. */
export function useLayoutEffectBar(): void {
  useLayoutEffect(() => {
    pageBar.value = true;
    return () => {
      pageBar.value = false;
    };
  }, []);
}

/** The level of the heading that names the step: `h2` on the home page, which has an `h1` of its own (Task 3.9), and `h1` on every other route. */
const headingLevel = (): string => (typeof document !== 'undefined' && document.documentElement.dataset.route === 'home' ? 'h2' : 'h1');

export function ToolBar({ steps, current, onGo, action }: {
  /** The steps, in order. Left out on a page that has none. */
  steps?: readonly StepDef[];
  /** The id of the step that is current. */
  current?: string;
  /** Goes to an earlier step. */
  onGo?(id: string): void;
  /** The action of the step. Left out, it is the one the step published (`stepAction`). */
  action?: StepAction;
}) {
  const act = action ?? stepAction.value;
  const now = steps && current !== undefined ? steps.findIndex((one) => one.id === current) : -1;
  const previous = now > 0 ? steps![now - 1]! : undefined;
  const back = (): void => {
    if (previous) onGo?.(previous.id);
  };
  return (
    <header class="b-tool b-bar">
      <a class="b-brand" href="/">
        <span class="b-brand-mark" aria-hidden="true" />
        Website Creator
      </a>
      {now >= 0 ? (
        <nav class="b-steps" aria-label="Steps">
          <ol class="b-step-list">
            {steps!.map((one, at) => (
              <li
                key={one.id}
                class={`b-step${at < now ? ' is-past' : at === now ? ' is-now' : ' is-later'}`}
                aria-current={at === now ? 'step' : undefined}
              >
                {at === now ? (
                  <>
                    <span class="b-step-num" aria-hidden="true">
                      {at + 1}
                    </span>
                    {/* What a phone reads before the name: "Step 2 of 4". The group says the same as its number and its mark. */}
                    <span class="b-step-of" aria-hidden="true">
                      Step {at + 1} of {steps!.length}:
                    </span>
                    {h(headingLevel(), { class: 'b-step-name' }, one.name)}
                  </>
                ) : at < now ? (
                  // What it does is its name, which holds the step it shows (WCAG 2.5.3); the number stands outside the button.
                  <>
                    <span class="b-step-num" aria-hidden="true">
                      {at + 1}
                    </span>
                    <button type="button" class="b-step-go" aria-label={`Back to the ${backName(one.name)}`} onClick={() => onGo?.(one.id)}>
                      {one.name}
                    </button>
                  </>
                ) : (
                  <>
                    <span class="b-step-num" aria-hidden="true">
                      {at + 1}
                    </span>
                    <span class="b-step-name">{one.name}</span>
                  </>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div class="b-bar-actions">
        {previous ? (
          <button type="button" class="b-btn b-back" aria-label={`Back to the ${backName(previous.name)}`} onClick={back}>
            Back
          </button>
        ) : null}
        {act ? (
          <button type="button" class="b-btn b-btn-primary b-bar-action" disabled={act.disabled} aria-describedby={act.describedBy} onClick={act.run}>
            {act.label}
          </button>
        ) : null}
      </div>
    </header>
  );
}
