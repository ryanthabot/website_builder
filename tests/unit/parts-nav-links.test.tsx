import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { DEFAULT_NAV_LABELS, type RenderContext } from '../../src/site/contract/section';
import { NavLinks } from '../../src/site/parts';
import type { SectionInstance } from '../../src/site/spec/design';

/**
 * What a section is called in the navigation when its own label is blank (issue #64). `tests/unit/parts.test.tsx` is
 * the test the plan gives Task 1.6, so it is left as the plan gives it, with its count. This file sits beside it.
 *
 * Appendix D.3 says the part asks `isBlank`, the one rule for a blank text (Appendix A), as `validateDesign` does.
 * Before pull request #61 the helper asked `trim()`, which keeps a zero-width space: a label made only of that counted
 * as a name, and the navigation got a link with no visible text. No visitor can reach that today, because
 * `validateDesign` refuses such a label (design-nav-label.test.ts). The part still holds to the plan's rule on its own.
 *
 * The first block shows it on the file for the three labels of the issue: the default name of the type, and no link
 * without text. The second block makes sure that nothing else moved. The third reads the file: the helper asks
 * `isBlank`, and no `trim()` of its own decides.
 */

const ctx: RenderContext = { mode: 'export', href: (target) => target, photoSrc: () => '', placeholderSrc: () => '' };

/** A design of three sections. The header and the footer have no default name, so the FAQ is the section that is named. */
const designWith = (navLabel?: string): SectionInstance[] => [
  { id: 'header', type: 'header', layout: 1 },
  { id: 'faq', type: 'faq', layout: 1, ...(navLabel === undefined ? {} : { navLabel }) },
  { id: 'footer', type: 'footer', layout: 1 },
];

/** Every link the part writes: its address and its text. */
function linksIn(html: string): [href: string, text: string][] {
  return [...html.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map((found) => [found[1]!, found[2]!]);
}

/**
 * Whether a text has a character a reader can see: one that is neither a space nor a format, control or private
 * character. Read here on its own and not through `isBlank`, so that the rule under test is not its own judge.
 */
const visible = (text: string): boolean => /[^\s\p{C}]/u.test(text);

/** The three ways a navigation label can be blank, each with what it is. The third is a zero-width space. */
const BLANK: [kind: string, label: string][] = [
  ['empty', ''],
  ['only spaces', '   '],
  ['made only of a zero-width space', '\u200B'],
];

describe('NavLinks: a section whose own navigation label is blank', () => {
  // One test for each kind, so that a kind which stops being named is named.
  for (const [kind, label] of BLANK) {
    it(`gives the default name of its type to a section whose label is ${kind}`, () => {
      const toFaq = linksIn(render(<NavLinks design={designWith(label)} ctx={ctx} />)).filter(([href]) => href === '#faq');
      expect(toFaq).toEqual([['#faq', DEFAULT_NAV_LABELS.faq]]);
    });

    it(`writes no link without text when a label is ${kind}`, () => {
      const links = linksIn(render(<NavLinks design={designWith(label)} ctx={ctx} />));
      // The premise: the part wrote a link.
      expect(links.length).toBeGreaterThan(0);
      for (const [href, text] of links) expect(visible(text), `the text of the link to ${href}`).toBe(true);
    });
  }

  it('is built on a zero-width space, which trim() keeps, so the third label above was a name before the rule', () => {
    for (const [kind, label] of BLANK) expect(visible(label), kind).toBe(false);
    // trim() empties a label that is empty and one of only spaces, and keeps a zero-width space.
    expect(BLANK.map(([, label]) => label.trim().length)).toEqual([0, 0, 1]);
  });
});

describe('everything else is as it was', () => {
  it('names a section with no label of its own by the default name of its type', () => {
    expect(linksIn(render(<NavLinks design={designWith()} ctx={ctx} />))).toEqual([['#faq', 'FAQ']]);
  });

  it('keeps a label that was typed as the name of its section', () => {
    expect(linksIn(render(<NavLinks design={designWith('Questions')} ctx={ctx} />))).toEqual([['#faq', 'Questions']]);
  });

  it('keeps a label with an invisible character beside visible ones, as it was typed, as validateDesign keeps it', () => {
    const typed = 'Que\u200Bstions';
    expect(linksIn(render(<NavLinks design={designWith(typed)} ctx={ctx} />))).toEqual([['#faq', typed]]);
  });

  it('writes no link for a section whose type has no default name and that has no label of its own', () => {
    const html = render(<NavLinks design={designWith()} ctx={ctx} />);
    expect(linksIn(html).map(([href]) => href)).toEqual(['#faq']);
    expect(html).not.toMatch(/<a [^>]*><\/a>/);
  });
});

describe('the file: the helper asks isBlank, and no trim() of its own decides', () => {
  const source = readFileSync(join(process.cwd(), 'src/site/parts/index.tsx'), 'utf8');

  /** The helper, from the line that declares it to the end of its body. */
  const helper = (): string => {
    const start = source.indexOf('function navLabelOf(');
    expect(start, 'navLabelOf is a function declaration in src/site/parts/index.tsx').toBeGreaterThan(-1);
    return source.slice(start, source.indexOf('\n}', start));
  };

  it('imports isBlank from src/site/spec/design.ts', () => {
    expect(source.split(/\r?\n/)).toContain("import { isBlank, type SectionInstance } from '../spec/design';");
  });

  it('navLabelOf asks isBlank for the label of a section', () => {
    expect(helper()).toContain('!isBlank(own)');
  });

  it('navLabelOf holds no trim() of its own', () => {
    expect(helper()).not.toContain('trim(');
  });
});
