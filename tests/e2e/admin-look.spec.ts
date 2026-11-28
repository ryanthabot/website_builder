import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

// The fixture and the helper need the library, so they come through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases.
const { TEST_WEBP } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { adminSession, createDesign, submitDesign, testKey } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

// Every call goes through `context.request`, which shares the cookies of the page: the `request` fixture is an isolated context, whose cookies never reach it.

/**
 * What the size of one control cannot say: whether two controls share a square. Read in the page, among the controls
 * that are drawn, each cut down to what is seen of it: a control inside a box that scrolls is only the part of it that
 * is in the box, so a link scrolled under another control is not sharing a square with it.
 */
const SHARED_SQUARES = (): string[] => {
  const seen = (one: HTMLElement): DOMRect | null => {
    let box = one.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || one.closest('[hidden]') || one.closest('dialog:not([open])')) return null;
    for (let around = one.parentElement; around; around = around.parentElement) {
      const style = getComputedStyle(around);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const own = around.getBoundingClientRect();
      const left = Math.max(box.left, own.left);
      const right = Math.min(box.right, own.right);
      const top = Math.max(box.top, own.top);
      const bottom = Math.min(box.bottom, own.bottom);
      if (right <= left || bottom <= top) return null;
      box = new DOMRect(left, top, right - left, bottom - top);
    }
    return box;
  };
  const drawn = [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type="radio"]), select, textarea')]
    .map((one) => ({ one, box: seen(one) }))
    .filter((one): one is { one: HTMLElement; box: DOMRect } => one.box !== null);
  const nameOf = (one: HTMLElement): string => (one.getAttribute('aria-label') || one.textContent || one.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const shared: string[] = [];
  drawn.forEach((first, at) => {
    for (const second of drawn.slice(at + 1)) {
      const across = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left);
      const down = Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top);
      if (across > 1 && down > 1) shared.push(`${nameOf(first.one)} and ${nameOf(second.one)}`);
    }
  });
  return shared;
};

/** Windows of a desk that are not tall: a laptop under the browser's own bars, a screen at 125 or 150 per cent. */
const NOT_TALL = [
  [1280, 800],
  [1280, 650],
  [1152, 640],
] as const;
/** What the content of a tab keeps, in pixels, on any of them: the least in which a fact can be read and scrolled. */
const LEAST_CONTENT = 224;
/** What it keeps on a window of 800px, where nothing is short (it was 110px before the review of PR #249). */
const LEAST_AT_800 = 256;
/** What the preview of the edit page keeps on any of them. */
const LEAST_PREVIEW = 240;

test('on a desk that is not tall, the tabs of a design stay usable and their content keeps its room', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  // Four photos, so that the tab "Photos" carries its count: the widest the strip of tabs is.
  for (let at = 0; at < 4; at++) {
    const photoId = `photo-${randomBytes(6).toString('hex')}`;
    const saved = await request.put(`/api/designs/${token}/photos/${photoId}?kind=master&width=1&height=1`, {
      data: Buffer.from(TEST_WEBP),
      headers: { 'content-type': 'image/webp', ...testKey() },
    });
    expect(saved.status(), await saved.text()).toBe(201);
  }
  await adminSession(request);
  for (const [width, height] of NOT_TALL) {
    const window = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto(`/admin/designs/${id}`);
    await expect(page.locator('iframe[name="preview"]')).toBeVisible();
    const tabs = await page.getByRole('tab').all();
    expect(tabs, `${window}: the tabs`).toHaveLength(3);
    for (const tab of tabs) {
      const box = await tab.boundingBox();
      expect(box, `${window}: a tab is not drawn`).not.toBeNull();
      expect(box!.height, `${window}: a tab is under 44px`).toBeGreaterThanOrEqual(44);
    }
    const content = await page.getByRole('tabpanel').boundingBox();
    expect(content, `${window}: the content of a tab is not drawn`).not.toBeNull();
    expect(content!.height, `${window}: the content of a tab is under ${LEAST_CONTENT}px`).toBeGreaterThanOrEqual(LEAST_CONTENT);
    const strip = page.getByRole('tablist');
    expect(await strip.evaluate((one) => one.scrollWidth <= one.clientWidth), `${window}: the strip of tabs scrolls`).toBe(true);
    expect(await page.evaluate(SHARED_SQUARES), `${window}: two controls share a square`).toEqual([]);
  }
});

test('the Status select shows the whole of its longest option, on a desk and on a phone', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  // The client approves version 1: the option that says so is the longest the Status select holds.
  const approved = await request.post(`/api/designs/${token}/approve`, { data: { version: 1, confirmFacts: true, confirmPhotos: true }, headers: testKey() });
  expect(approved.status(), await approved.text()).toBe(200);
  await adminSession(request);
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/admin/designs/${id}`);
    await expect(page.locator('iframe[name="preview"]')).toBeVisible();
    // What the select shows, and how much room it has beyond what its widest option needs. The need is read from a select of its own, drawn nowhere, that holds that option's text alone.
    const read = await page.evaluate(() => {
      // The page's elements, by the few members this reads. Cast through the page's own shapes: the Worker's types, which this file also sees, shadow the browser's document.
      interface Drawn {
        text: string;
        options: ArrayLike<{ text: string }>;
        selectedOptions: ArrayLike<{ text: string }>;
        // The probe is told to be as wide as its content: a field's select is 100% of its box, which here would be the page.
        style: { position: string; visibility: string; width: string };
        append(child: unknown): void;
        after(node: unknown): void;
        remove(): void;
        getBoundingClientRect(): { width: number };
      }
      const drawn = (one: unknown): Drawn => one as Drawn;
      const select = drawn(document.querySelector('#a-status'));
      const need = (text: string): number => {
        const probe = drawn(document.createElement('select'));
        const option = drawn(document.createElement('option'));
        option.text = text;
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.width = 'max-content';
        probe.append(option);
        select.after(probe);
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        return width;
      };
      // The options of a select are a collection, not an array: read one by one.
      const widest = Math.max(...Array.from(select.options, (one) => need(one.text)));
      return { shown: select.selectedOptions[0]!.text, room: select.getBoundingClientRect().width - widest };
    });
    expect(read.shown, `${width}x${height}`).toBe('Approved by the client');
    expect(read.room, `${width}x${height}: the Status select is narrower than its longest option, so it cuts its text`).toBeGreaterThanOrEqual(0);
  }
});

test('on a window of 800px the design page is the window: it does not scroll by itself', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/admin/designs/${id}`);
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  const room = await page.evaluate(() => ({ beyond: document.documentElement.scrollHeight - document.documentElement.clientHeight, content: document.querySelector('[role="tabpanel"]')!.getBoundingClientRect().height }));
  expect(room.beyond, 'the page scrolls by itself').toBeLessThanOrEqual(0);
  expect(room.content, `the content of a tab at 1280x800 is under ${LEAST_AT_800}px`).toBeGreaterThanOrEqual(LEAST_AT_800);
});

test('on a phone no button sits on its text area, and no two controls share a square', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/designs/${id}`);
  await page.getByLabel('Write to the client').waitFor();
  const boxes: [string, string][] = [
    ['Write to the client', 'Send'],
    ['Note for the team only', 'Add note'],
  ];
  for (const [label, button] of boxes) {
    const area = await page.getByLabel(label).boundingBox();
    const box = await page.getByRole('button', { name: button, exact: true }).boundingBox();
    expect(area, label).not.toBeNull();
    expect(box, button).not.toBeNull();
    const { x, y, width, height } = area!;
    const apart = y + height <= box!.y || box!.y + box!.height <= y || x + width <= box!.x || box!.x + box!.width <= x;
    expect(apart, `${button} sits on ${label}`).toBe(true);
  }
  expect(await page.evaluate(SHARED_SQUARES)).toEqual([]);
});

test('on the dashboard no two controls share a square', async ({ page, context }) => {
  const request = context.request;
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  await adminSession(request);
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/admin');
    await page.getByRole('heading', { name: 'New' }).waitFor();
    await page.locator('a[href^="/admin/designs/"]').first().waitFor();
    expect(await page.evaluate(SHARED_SQUARES), `${width}x${height}`).toEqual([]);
  }
});

test('on a desk that is not tall, the edit page keeps its preview and its save', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  for (const [width, height] of NOT_TALL) {
    const window = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto(`/admin/designs/${id}/edit`);
    const preview = page.locator('iframe[name="preview"]');
    await expect(preview).toBeVisible();
    const box = await preview.boundingBox();
    expect(box, `${window}: the preview is not drawn`).not.toBeNull();
    expect(box!.height, `${window}: the preview is under ${LEAST_PREVIEW}px`).toBeGreaterThanOrEqual(LEAST_PREVIEW);
    await expect(page.getByRole('button', { name: 'Save as a new version' }), `${window}: the save`).toBeInViewport();
    await preview.scrollIntoViewIfNeeded();
    await expect(preview, `${window}: the preview`).toBeInViewport();
  }
});
