import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * A floating bar of a section takes the pointer only when it is shown (issue #279). The bar is always in the page, out
 * of sight at `opacity: 0`, and `opacity` keeps an element hit-testable. The rule of `barTop` keeps a section's bar
 * inside the frame, so while the frame scrolls the hero's bar stands over the row of the header, where the header's
 * menu button stands: a press meant for the button landed on the bar, and the menu never opened.
 */

const css = readFileSync(join(process.cwd(), 'src/builder/tool/tool.css'), 'utf8').replaceAll('\r\n', '\n');

/** The body of the rule whose selector is given, exactly as it is written in front of ` {`. */
function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`tool.css has no rule for ${selector}.`);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
}

it('a floating bar of a section takes the pointer only when it is shown', () => {
  expect(rule('.b-sec-float')).toContain('pointer-events: none;');
  expect(rule('.b-sec-float.is-hover,\n.b-sec-float:focus-within')).toContain('pointer-events: auto;');
});
