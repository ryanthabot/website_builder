import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact-render-to-string';
import { StartPage } from '../../src/builder/pages/StartPage';
import { all, parse, text } from './builder-markup';

/**
 * The level of the designer's headings depends on the route (Task 3.9). On the home page the page's own h1 stands above
 * the designer, so the start page's title is an h2 there; on a private link or an admin page it is the h1. StepShell
 * does the same for a step (tests/unit/review-page.test.tsx reads it); before this the start page's title was written
 * as an h1 on every route, a second one on the home page.
 */

const title = 'Design your one-page website';
const headings = (level: number): string[] => all(parse(render(<StartPage />)), (one) => one.name === `h${level}`).map(text);

afterEach(() => vi.unstubAllGlobals());

describe('the start page, by route', () => {
  it('on the home page its title is an h2, under the h1 of the page, and there is no other h1', () => {
    vi.stubGlobal('document', { documentElement: { dataset: { route: 'home' } } });
    expect(headings(1)).toEqual([]);
    expect(headings(2)).toEqual([title]);
  });

  it('on any other page its title is the h1', () => {
    for (const route of ['app', undefined]) {
      vi.stubGlobal('document', { documentElement: { dataset: route ? { route } : {} } });
      expect(headings(1), String(route)).toEqual([title]);
      expect(headings(2), String(route)).toEqual([]);
    }
  });
});
