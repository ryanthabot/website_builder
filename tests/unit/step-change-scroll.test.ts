import { afterEach, describe, expect, it, vi } from 'vitest';
import { stepChanged } from '../../src/builder/shell/StepView';

/**
 * What the tool does on a step change (issue #258, item 3). On the owner's home page, where it sits inside a long page, it
 * comes to the top of the window. On no other page: there the tool is the whole page and starts at its top, and the window
 * is left where it is. (No page is left where the tool is the whole page, so that half is read here alone.)
 */

/** The tool's root, with the call that brings it into view written down. */
function tool(): { root: { scrollIntoView: ReturnType<typeof vi.fn> }; ref: { current: unknown } } {
  const root = { scrollIntoView: vi.fn() };
  return { root, ref: { current: root } };
}

/** The root of the document on a page of the given route. */
function page(route?: string): { documentElement: { dataset: Record<string, string> } } {
  const document = { documentElement: { dataset: {} as Record<string, string> } };
  if (route) document.documentElement.dataset.route = route;
  vi.stubGlobal('document', document);
  return document;
}

afterEach(() => vi.unstubAllGlobals());

describe('what the tool does on a step change', () => {
  it('on the home page, where it sits inside a long page, it comes to the top of the window', () => {
    const document = page('home');
    const { root, ref } = tool();
    stepChanged(true, ref as { current: HTMLElement | null });
    expect(document.documentElement.dataset.design).toBe('open');
    // The tool's own root is brought to the top edge of the window, at once.
    expect(root.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(root.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
  });

  it('on any other page the tool is the whole page and starts at its top: the window is not moved', () => {
    for (const route of ['app', undefined]) {
      const document = page(route);
      const { root, ref } = tool();
      stepChanged(true, ref as { current: HTMLElement | null });
      expect(root.scrollIntoView, String(route)).not.toHaveBeenCalled();
      // The root of the document still says that a design is open.
      expect(document.documentElement.dataset.design, String(route)).toBe('open');
    }
  });

  it('on the start screen nothing is brought, and the root of the document says the design is closed', () => {
    const document = page('home');
    const { root, ref } = tool();
    stepChanged(false, ref as { current: HTMLElement | null });
    expect(root.scrollIntoView).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.design).toBe('closed');
  });
});
