import { describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { stepAction, ToolBar, type StepAction } from '../../src/builder/shell/ToolBar';
import { STEPS } from '../../src/builder/shell/steps';
import { all, named, parse, roles, text, type Markup } from './builder-markup';

/**
 * The bar of the tool, as tests/e2e/look.spec.ts finds it in a browser, read from the markup in Node (issue #234): the
 * four steps in one line, the current one marked and named as the heading of the page, the earlier ones a way back,
 * the later ones no control; and the primary action of the step at the right.
 */

const bar = (current: string | undefined, action?: StepAction): Markup => parse(render(<ToolBar steps={current === undefined ? undefined : STEPS} current={current} action={action} />));
const steps = (root: Markup): Markup[] => all(root, (one) => one.name === 'li');
const buttons = (node: Markup): string[] => roles(node, 'button').map((one) => named(one));
/** The name of each step as its item shows it, without its number and without what a phone reads before the name. */
const names = (root: Markup): string[] => steps(root).map((one) => text(one).replace(/\d+$/, '').replace(/^\d+/, '').replace(/^Step \d of \d:/, ''));

describe('the bar of the tool', () => {
  it('shows the four steps in order, and the current one is the heading of the page, marked', () => {
    const root = bar('wording');
    expect(steps(root)).toHaveLength(4);
    expect(names(root)).toEqual(['Design', 'Your wording', 'Your photos', 'Review and send']);
    expect(all(root, (one) => one.name === 'h1').map(text)).toEqual(['Your wording']);
    expect(all(root, (one) => one.attrs['aria-current'] === 'step').map((one) => text(one))).toEqual(['2Step 2 of 4:Your wording']);
    expect(all(root, (one) => one.name === 'nav').map((one) => one.attrs['aria-label'])).toEqual(['Steps']);
  });

  it('makes each earlier step a way back, by its name, and each later step no control', () => {
    const root = bar('photos');
    expect(buttons(root)).toEqual(['Back to the design', 'Back to the wording', 'Back to the wording']);
    const [design, wording, photos, review] = steps(root);
    expect(buttons(design!)).toEqual(['Back to the design']);
    expect(buttons(wording!)).toEqual(['Back to the wording']);
    for (const later of [photos!, review!]) expect(roles(later, 'button')).toHaveLength(0);
    expect(named(roles(review!, 'button')[0] ?? { name: '', attrs: {}, children: [], text: '' })).toBe('');
  });

  it('has one button that goes back to the step before, and none on the first step', () => {
    const back = (root: Markup): string[] => all(root, (one) => one.attrs.class === 'b-btn b-back').map((one) => named(one));
    expect(back(bar('design'))).toEqual([]);
    expect(back(bar('wording'))).toEqual(['Back to the design']);
    expect(back(bar('review'))).toEqual(['Back to the photos']);
    expect(all(bar('review'), (one) => one.attrs.class === 'b-step-of').map(text)).toEqual(['Step 4 of 4:']);
  });

  it('shows the primary action the step gave the bar, at the right, switched off and described as the step says', () => {
    stepAction.value = { label: 'Send my design', disabled: true, describedBy: 'why', run: () => undefined };
    try {
      const root = bar('review');
      const action = all(root, (one) => one.attrs.class === 'b-btn b-btn-primary b-bar-action')[0]!;
      expect([text(action), 'disabled' in action.attrs, action.attrs['aria-describedby']]).toEqual(['Send my design', true, 'why']);
      // Or the one the page gives it, as the review page does.
      const own = bar('design', { label: 'Save as a new version', run: () => undefined });
      expect(all(own, (one) => one.attrs.class === 'b-btn b-btn-primary b-bar-action').map(text)).toEqual(['Save as a new version']);
    } finally {
      stepAction.value = undefined;
    }
    expect(all(bar('design'), (one) => one.attrs.class === 'b-bar-action')).toHaveLength(0);
  });

  it('on a page that has no steps, keeps its wordmark and draws no step', () => {
    const root = bar(undefined);
    expect(all(root, (one) => one.name === 'a').map((one) => [text(one), one.attrs.href])).toEqual([['Website Creator', '/']]);
    expect(all(root, (one) => one.name === 'nav' || one.name === 'h1')).toHaveLength(0);
  });
});

describe('the steps of the builder', () => {
  it('are four, named as the tests look them up, and each has one sentence of help', () => {
    expect(STEPS.map((one) => one.id)).toEqual(['design', 'wording', 'photos', 'review']);
    expect(STEPS.map((one) => one.name)).toEqual(['Design', 'Your wording', 'Your photos', 'Review and send']);
    for (const one of STEPS) {
      expect(one.help.endsWith('.'), one.id).toBe(true);
      expect(one.help.includes('. '), one.id).toBe(false);
      expect(one.help.length, one.id).toBeLessThan(140);
    }
  });
});
