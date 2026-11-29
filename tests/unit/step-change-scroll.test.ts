import { afterEach, describe, expect, it, vi } from 'vitest';
import { stepChanged } from '../../src/builder/shell/StepView';

/**
 * What the tool does on a step change (issue #258, item 3). On the owner's home page, where it sits inside a long page, it
 * comes to the very top of the window. On no other page: there the tool is the whole page and starts at its top, and the
 * window is left where it is. (No page is left where the tool is the whole page, so that half is read here alone.) The
 * move is made by an absolute place of the window, not by `scrollIntoView`: with the room the document keeps for the
 * tool's bar, that stops short of the top.
 */

/** The tool's root, standing 300px below the top of the window. */
const tool = () => ({ current: { getBoundingClientRect: () => ({ top: 300 }) as DOMRect } });

/** The root of the document on a page of the given route, and a window that has not been moved. */
function page(route?: string): { document: { documentElement: { dataset: Record<string, string> } }; scrollTo: ReturnType<typeof vi.fn> } {
  const document = { documentElement: { dataset: {} as Record<string, string> } };
  if (route) document.documentElement.dataset.route = route;
  const scrollTo = vi.fn();
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', { scrollY: 1200, scrollTo });
  return { document, scrollTo };
}

afterEach(() => vi.unstubAllGlobals());

describe('what the tool does on a step change', () => {
  it('on the home page, where it sits inside a long page, it comes to the very top of the window', () => {
    const { document, scrollTo } = page('home');
    stepChanged(true, tool());
    expect(document.documentElement.dataset.design).toBe('open');
    // The tool stands 300px below the top of a window that is scrolled 1200px down: the window goes to 1500px, at once.
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 1500, behavior: 'instant' });
  });

  it('on any other page the tool is the whole page and starts at its top: the window is not moved', () => {
    for (const route of ['app', undefined]) {
      const { document, scrollTo } = page(route);
      stepChanged(true, tool());
      expect(scrollTo, String(route)).not.toHaveBeenCalled();
      // The root of the document still says that a design is open.
      expect(document.documentElement.dataset.design, String(route)).toBe('open');
    }
  });

  it('on the start screen nothing is brought, and the root of the document says the design is closed', () => {
    const { document, scrollTo } = page('home');
    stepChanged(false, tool());
    expect(scrollTo).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.design).toBe('closed');
  });
});
