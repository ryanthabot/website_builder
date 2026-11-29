import type { Page, Route } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { catalog } from '../../src/site/contract/catalog';
import { seed } from '../fixtures/seed';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { installApiMock, lastApiState } from '../helpers/api';

/**
 * Issue #312, item 26. The double answers a save through `contentRefusal`, which needs the catalog, and Vite loaded the
 * catalog when the first save asked for it: every layout, its component and its stylesheet. Alone that is a moment. With
 * eight workers of Playwright on one machine, each loading the same through a server of its own, it took longer than the
 * five seconds the page gives the answer of a save or of a send, and `tests/e2e/journey.spec.ts:11`,
 * `tests/e2e/phone.spec.ts:174` and three tests of `tests/e2e/send.spec.ts` failed where alone they passed (the output
 * attached to pull request #300).
 *
 * What is held here: the double asks for the catalog before it is installed, while no page can send it anything. So
 * when a test's page first saves, the answer waits on nothing. `library` is replaced by a double that writes down each
 * path it is asked for, and answers the catalog of the project.
 */

/** The module the double needs to answer a save. */
const CATALOG = '/src/site/contract/catalog.ts';

const { asked } = vi.hoisted(() => ({ asked: [] as string[] }));
vi.mock('../helpers/vite', () => ({
  library: async <T>(path: string): Promise<T> => {
    asked.push(path);
    return { catalog } as T;
  },
}));

type Handler = (route: Route) => Promise<void>;
type Answer = { status: number; body: Record<string, unknown> };

/** A page that is no page: it keeps the handler the double gives `page.route`, for a request to be sent to it. */
const handlers: Handler[] = [];
const page = { route: async (_pattern: string, handler: Handler) => void handlers.push(handler) } as unknown as Page;

/** Sends a request to the double, as the page of a test would, and gives back what it answered. */
async function send(method: string, path: string, body?: unknown): Promise<Answer> {
  const handler = handlers.at(-1);
  if (!handler) throw new Error('The double is not installed: installApiMock gave no handler.');
  let answer: Answer | undefined;
  await handler({
    request: () => ({ url: () => `http://localhost${path}`, method: () => method, postData: () => (body === undefined ? '' : JSON.stringify(body)), allHeaders: async () => ({}) }),
    fulfill: async (response: { status?: number; json?: unknown; body?: string }) => void (answer = { status: response.status ?? 200, body: JSON.parse(response.body ?? '{}') as Record<string, unknown> }),
  } as unknown as Route);
  if (!answer) throw new Error('The double answered nothing.');
  return answer;
}

/** The first save of a page: a design never saved, behind the bot check (J.1). */
const firstSave = (): Promise<Answer> => {
  const { design, content } = seed('default');
  return send('POST', '/api/designs', { design, content, starterId: null, industry: 'food', turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' });
};

/**
 * What is wrong when the double is installed and the list of what it asked Vite for so far is `askedBeforeAnyRequest`, as
 * a report says it. Nothing wrong gives an empty list.
 */
function wrongWhenInstalled(askedBeforeAnyRequest: string[]): string[] {
  return askedBeforeAnyRequest.includes(CATALOG)
    ? []
    : [
        `installApiMock has returned, and the double has not asked Vite for ${CATALOG}. The first save a page sends is answered only once Vite has loaded the catalog, every layout of it: with eight workers on one machine that took longer than the five seconds the page gives the answer, and the test failed (issue #312, item 26).`,
      ];
}

beforeAll(async () => {
  await installApiMock(page);
});

describe('the double of the server, as a test installs it', () => {
  it('has the catalog before it is installed, so the first save of a page is answered at once', async () => {
    expect(wrongWhenInstalled(asked)).toEqual([]);
    // So that the reading is not made on nothing: the double was installed above, and asks through Vite as before.
    expect(handlers).toHaveLength(1);
    const before = asked.length;
    const started = performance.now();
    const answer = await firstSave();
    const took = performance.now() - started;
    expect(answer.status, JSON.stringify(answer.body)).toBe(201);
    expect(lastApiState().designs).toHaveLength(1);
    // Nothing was loaded to answer the save: the catalog was there.
    expect(asked.slice(before)).toEqual([]);
    console.log(`The first save of a page is answered by the double in ${took.toFixed(1)} ms, with nothing loaded to answer it.`);
  });

  it('reports a double that would load the catalog when the first save asks for it', () => {
    // Known-bad for the reading above: the double of main, which asks for the catalog inside its first answer.
    expect(wrongWhenInstalled([])).toEqual([
      `installApiMock has returned, and the double has not asked Vite for ${CATALOG}. The first save a page sends is answered only once Vite has loaded the catalog, every layout of it: with eight workers on one machine that took longer than the five seconds the page gives the answer, and the test failed (issue #312, item 26).`,
    ]);
    // Another module asked for, and not the catalog, is the same fault.
    expect(wrongWhenInstalled(['/tests/fixtures/input.ts'])).toHaveLength(1);
  });
});
