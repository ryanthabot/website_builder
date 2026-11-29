import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { StartPage } from '../../src/builder/pages/StartPage';

/**
 * The level of the designer's headings depends on the route (Task 3.9). On the home page the page's own h1 stands above
 * the designer, so the start screen's title is an h2 there; on a private link or an admin page it is the h1. The bar
 * does the same for the name of a step (`headingLevel` of ToolBar; tests/unit/review-page.test.tsx reads it); before
 * this the start screen's title was written as an h1 on every route, a second one on the home page.
 *
 * The title is read from the rendered page as it stands, with the markup the start screen gives it (its look is issue
 * #234's: a word kept whole in a span of its own), not through a reader of the markup: a reader that joins an element's
 * own text before its children's put that span after the sentence's last word.
 */

const TITLE = 'Design your <span class="b-nowrap">one-page</span> website';
const page = (): string => render(<StartPage />);
const headings = (html: string, level: number): string[] => [...html.matchAll(new RegExp(`<h${level}>([\\s\\S]*?)</h${level}>`, 'g'))].map((one) => one[1]!);

afterEach(() => vi.unstubAllGlobals());

describe('the start page, by route', () => {
  it('on the home page its title is an h2, under the h1 of the page, and there is no other h1', () => {
    vi.stubGlobal('document', { documentElement: { dataset: { route: 'home' } } });
    const html = page();
    expect(headings(html, 1)).toEqual([]);
    expect(headings(html, 2)).toEqual([TITLE]);
  });

  it('on any other page its title is the h1', () => {
    for (const route of ['app', undefined]) {
      vi.stubGlobal('document', { documentElement: { dataset: route ? { route } : {} } });
      expect(headings(page(), 1), String(route)).toEqual([TITLE]);
      expect(headings(page(), 2), String(route)).toEqual([]);
    }
  });
});
