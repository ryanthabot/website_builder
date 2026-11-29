import type { Page } from '@playwright/test';

/**
 * Readings of the look of the header and hero layouts on their gallery page (issue #263). Each runs in the page, inside
 * the root of its layout alone, and gives numbers; `faults` says what is wrong with them, so that a failure names every
 * fault. `knownBad` is what the reading gave on main before the fix (commit a2daac9, read on 29 November 2026), and what
 * `faults` must say of it: so each reading is proven to report the fault it was written for.
 *
 * The gallery's page runs no script and gives a layout one section. So a header's button has nowhere to go there, and
 * the renderer writes its words as text (B.3); the phone of the fixture, "Test phone 0", is not a number, and its link
 * is written as text too. The readings take the page as it is: a layout stands right with a link and with its words.
 */

/** What one reading gives: its numbers, and its faults. The faults are empty when the layout stands right. */
export interface Reading {
  numbers: Record<string, number | number[]>;
  faults: string[];
}

type Numbers = Record<string, number | number[]>;
/** A reading that runs in the page: `layout` is the name of the layout, as "header-2". */
export type InPage = (layout: string) => Numbers;
export interface Probe {
  layout: string;
  width: number;
  /** The issue the reading was written for: 263, the header and the hero, when it is left out. */
  issue?: number;
  /** What the reading holds, as a test's title says it. */
  title: string;
  probe: InPage;
  faults: (numbers: Numbers) => string[];
  /** The numbers the reading gave before the fix, and how many faults `faults` must say of them. */
  knownBad: { numbers: Numbers; faults: number };
}

/** Waits for the fonts and the images of the page. Runs in the page. */
export function settle(): Promise<void> {
  const timeout = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return document.fonts.ready
    .then(() => Promise.all([...document.images].map((img) => Promise.race([img.decode().catch(() => undefined), timeout(4000)]))))
    .then(() => undefined);
}

/** The figures of hero-3: the width of each cell, and how far each label stands under the last line of its value. Runs in the page. */
export function figuresOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const cells: number[] = [];
  const gaps: number[] = [];
  for (const figure of root.querySelectorAll('li.ui-figure')) {
    cells.push(Math.round(figure.getBoundingClientRect().width * 2) / 2);
    const range = document.createRange();
    range.selectNodeContents(figure.querySelector('.ui-figure-value')!);
    gaps.push(Math.round((figure.querySelector('.ui-figure-label')!.getBoundingClientRect().top - range.getBoundingClientRect().bottom) * 2) / 2);
  }
  return { cells, gaps };
}

/** The two outer zones of header-5 against its brand: the centre of each, and the height of the bar. Runs in the page. */
export function zonesOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const brand = root.querySelector(`.s-${layout}-brand`)!.getBoundingClientRect();
  const end = root.querySelector(`.s-${layout}-end`)!.getBoundingClientRect();
  const centre = (box: DOMRect): number => Math.round((box.top + box.height / 2) * 2) / 2;
  return { brandCentre: centre(brand), endCentre: centre(end), leftCentre: centre(root.querySelector(`.s-${layout}-left`)!.getBoundingClientRect()), barHeight: Math.round(root.querySelector(`.s-${layout}-bar`)!.getBoundingClientRect().height * 2) / 2 };
}

/** The first row of header-8: where the name ends and where the ways to make contact begin. Runs in the page. */
export function firstRowOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const brand = root.querySelector(`.s-${layout}-brand`)!.getBoundingClientRect();
  const info = root.querySelector(`.s-${layout}-info`)!.getBoundingClientRect();
  return { brandBottom: Math.round(brand.bottom * 2) / 2, infoTop: Math.round(info.top * 2) / 2 };
}

/** The panel of the menu of a header while the menu is shut: the page runs no script. Runs in the page. */
export function menuShut(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const menu = root.querySelector(`.s-${layout}-menu`) as HTMLDetailsElement;
  const box = menu.querySelector(':scope > div')!.getBoundingClientRect();
  return { open: menu.open ? 1 : 0, width: Math.round(box.width * 2) / 2, height: Math.round(box.height * 2) / 2 };
}

/** The panel of the menu of a header once opened with no script, against the row of the bar. Runs in the page. */
export function menuOpen(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const menu = root.querySelector(`.s-${layout}-menu`) as HTMLDetailsElement;
  menu.open = true;
  const panel = menu.querySelector(':scope > div')!.getBoundingClientRect();
  const bar = root.querySelector(`.s-${layout}-bar`)!;
  const row = bar.getBoundingClientRect();
  const style = getComputedStyle(bar);
  const left = Math.round((row.left + parseFloat(style.paddingLeft)) * 2) / 2;
  const right = Math.round((row.right - parseFloat(style.paddingRight)) * 2) / 2;
  return { panelLeft: Math.round(panel.left * 2) / 2, panelRight: Math.round(panel.right * 2) / 2, rowLeft: left, rowRight: right };
}

/** Where the last thing of the bar of header-2 ends against the end of the bar's own row. Runs in the page. */
export function lastThingOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const bar = root.querySelector(`.s-${layout}-bar`)!;
  let last: Node | null = bar.lastChild;
  // Comments and blank text are nothing on the page.
  while (last && (last.nodeType === 8 || (last.nodeType === 3 && last.textContent!.trim() === ''))) last = last.previousSibling;
  let right = Number.NaN;
  if (last) {
    if (last.nodeType === 3) {
      const range = document.createRange();
      range.selectNodeContents(last);
      right = range.getBoundingClientRect().right;
    } else right = (last as Element).getBoundingClientRect().right;
  }
  const style = getComputedStyle(bar);
  return { lastRight: Math.round(right * 2) / 2, rowRight: Math.round((bar.getBoundingClientRect().right - parseFloat(style.paddingRight)) * 2) / 2 };
}

/** The rows of the hours of header-3 against the icon they stand beside: where each row begins. Runs in the page. */
export function hoursOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const hours = root.querySelector(`.s-${layout}-hours`)!;
  const iconRight = hours.querySelector('svg')!.getBoundingClientRect().right;
  const lefts = [...hours.querySelectorAll(`.s-${layout}-slot`)].map((slot) => Math.round(slot.getBoundingClientRect().left * 2) / 2);
  return { iconRight: Math.round(iconRight * 2) / 2, lefts };
}

/**
 * The phone of a header that draws it: where its icon stands against its words. The box that holds both ends in "phone"
 * or "call". Runs in the page.
 */
export function phoneOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const box = root.querySelector(`[class~="s-${layout}-phone"], [class~="s-${layout}-call"]`);
  // No box of its own: the link alone was the box, and the renderer wrote it as text, so its icon stands loose.
  if (!box) return { missing: 1 };
  const icon = box.querySelector('svg')!.getBoundingClientRect();
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  let left = Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent!.trim() === '') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
  }
  return { iconRight: Math.round(icon.right * 2) / 2, iconCentre: Math.round((icon.top + icon.height / 2) * 2) / 2, wordsLeft: Math.round(left * 2) / 2, wordsCentre: Math.round(((top + bottom) / 2) * 2) / 2, em: parseFloat(getComputedStyle(box).fontSize) };
}

/**
 * The photo that opens hero-2, hero-6 or hero-7 against the top of its section, and the last thing drawn in the section
 * against its end: the band of the section standing empty over the one and under the other. Runs in the page.
 */
export function photoAtTheTop(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const section = root.getBoundingClientRect();
  const round = (value: number): number => Math.round(value * 2) / 2;
  const first = root.querySelector('img')!.getBoundingClientRect();
  const last = Math.max(...[...root.querySelectorAll('img, .ui-card, [class$="-bar"]')].map((el) => el.getBoundingClientRect().bottom));
  return { above: round(first.top - section.top), below: round(section.bottom - last) };
}

const list = (values: number[]): string => values.map((value) => `${value}px`).join(', ');
const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

const bandFaults = ({ above, below }: Numbers): string[] => [
  ...((above as number) > 1 ? [`an empty band of the section stands ${above}px over the photo that opens it`] : []),
  ...((below as number) > 1 ? [`an empty band of the section stands ${below}px under the last thing drawn in it`] : []),
];

export const PROBES: Probe[] = [
  // hero-2, hero-6 and hero-7 kept the room of a section above their photo "so a header that lies over the hero stands on the band": but no header lies over a hero (header-4 stands in the flow above it since issue #192), so the band stood empty.
  ...[2, 6, 7].map((number): Probe => ({
    layout: `hero-${number}`, width: 1280, title: 'the photo that opens it stands at the top of the section, and no empty band stands under the last thing drawn', probe: photoAtTheTop, faults: bandFaults,
    knownBad: { numbers: { above: 102.5, below: number === 7 ? 102.5 : 0 }, faults: number === 7 ? 2 : 1 },
  })),
  {
    layout: 'hero-3', width: 390, title: 'each figure\u2019s label stands under its value, and the cells are of one width', probe: figuresOf,
    faults: ({ cells, gaps }) => [
      ...(gaps as number[]).flatMap((gap, at) => (gap > 8 ? [`the label of figure ${at + 1} stands ${gap}px under the last line of its value`] : [])),
      ...(spread(cells as number[]) > 1 ? [`the cells of the figures are not of one width: ${list(cells as number[])}`] : []),
    ],
    knownBad: { numbers: { cells: [105.5, 122.5, 122.5], gaps: [142, 174, 142] }, faults: 4 },
  },
  {
    layout: 'header-5', width: 1280, title: 'the two halves of the links and the button stand in the row of the brand', probe: zonesOf,
    faults: ({ brandCentre, endCentre, leftCentre, barHeight }) => {
      const wrong: string[] = [];
      const end = (endCentre as number) - (brandCentre as number);
      const left = (leftCentre as number) - (brandCentre as number);
      if (Math.abs(end) > 2) wrong.push(`the end zone stands ${Math.abs(end)}px ${end > 0 ? 'under' : 'over'} the brand\u2019s centre (bar ${barHeight}px tall)`);
      if (Math.abs(left) > 2) wrong.push(`the left list stands ${Math.abs(left)}px ${left > 0 ? 'under' : 'over'} the brand\u2019s centre (bar ${barHeight}px tall)`);
      return wrong;
    },
    knownBad: { numbers: { brandCentre: 78, endCentre: 141, leftCentre: 141, barHeight: 123 }, faults: 2 },
  },
  {
    layout: 'header-8', width: 390, title: 'the ways to make contact do not touch the name when they wrap under it', probe: firstRowOf,
    faults: ({ brandBottom, infoTop }) => ((infoTop as number) - (brandBottom as number) < 8 ? [`the ways to make contact stand ${infoTop as number - (brandBottom as number)}px under the name`] : []),
    knownBad: { numbers: { brandBottom: 330, infoTop: 330 }, faults: 1 },
  },
  ...[2, 3, 4].map((number): Probe => ({
    layout: `header-${number}`, width: 390, title: 'with no script the shut menu gives its panel no box, and open it takes the row of the bar', probe: menuShut,
    faults: ({ width, height }) => ((width as number) > 0 || (height as number) > 0 ? [`the shut menu keeps a box for its panel (${width} x ${height}px)`] : []),
    knownBad: { numbers: { open: 0, width: number === 2 ? 210.5 : 34, height: number === 2 ? 77 : 104.5 }, faults: 1 },
  })),
  ...[2, 3, 4].map((number): Probe => ({
    layout: `header-${number}`, width: 390, title: 'with no script the open menu takes the whole row of the bar', probe: menuOpen,
    faults: ({ panelLeft, panelRight, rowLeft, rowRight }) =>
      Math.abs((panelLeft as number) - (rowLeft as number)) > 1 || Math.abs((panelRight as number) - (rowRight as number)) > 1
        ? [`the open panel stands from ${panelLeft}px to ${panelRight}px, and the row of the bar from ${rowLeft}px to ${rowRight}px`]
        : [],
    // Before the fix the open panel takes 210px of the row in header-2 and 127px in header-3 and header-4: the browser's own box is the item, and the panel's basis reaches nothing.
    knownBad: { numbers: number === 2 ? { panelLeft: 20, panelRight: 230.5, rowLeft: 20, rowRight: 370 } : { panelLeft: 243, panelRight: 370, rowLeft: 20, rowRight: 370 }, faults: 1 },
  })),
  {
    layout: 'header-2', width: 1280, title: 'the last thing of the bar ends at the end of the bar\u2019s row', probe: lastThingOf,
    faults: ({ lastRight, rowRight }) => ((rowRight as number) - (lastRight as number) > 2 ? [`the last thing of the bar ends ${rowRight as number - (lastRight as number)}px short of the end of the row`] : []),
    knownBad: { numbers: { lastRight: 752.5, rowRight: 1190 }, faults: 1 },
  },
  {
    layout: 'header-3', width: 390, title: 'every row of the hours begins at one place, beside the icon', probe: hoursOf,
    faults: ({ iconRight, lefts }) => [
      ...(spread(lefts as number[]) > 1 ? [`the rows of the hours do not begin at one place: ${list(lefts as number[])}`] : []),
      ...((lefts as number[]).some((left) => left < (iconRight as number)) ? [`a row of the hours begins under its icon (the icon ends at ${iconRight}px)`] : []),
    ],
    knownBad: { numbers: { iconRight: 37, lefts: [42, 20, 20] }, faults: 2 },
  },
  ...[['header-3'], ['header-6'], ['header-8']].map(([layout]): Probe => ({
    layout: layout!, width: 1280, title: 'the icon of the phone stands beside its words', probe: phoneOf,
    faults: ({ missing, iconRight, wordsLeft, iconCentre, wordsCentre, em }) => {
      if (missing) return ['the phone has no box of its own around its icon and its words (0 found), so its icon stands loose when its link is written as text'];
      const wrong: string[] = [];
      if ((wordsLeft as number) - (iconRight as number) > (em as number)) wrong.push(`the words of the phone stand ${wordsLeft as number - (iconRight as number)}px right of its icon (1em is ${em}px)`);
      if (Math.abs((iconCentre as number) - (wordsCentre as number)) > 4) wrong.push(`the icon of the phone stands ${Math.abs((iconCentre as number) - (wordsCentre as number))}px above or under the line of its words`);
      return wrong;
    },
    // Before the fix: at 1280px header-3 and header-8 had no box of their own (the link alone was the box, written as text), and in header-6 the icon stood above its words.
    knownBad: { numbers: layout === 'header-6' ? { iconRight: 107, wordsLeft: 107, iconCentre: 56, wordsCentre: 74, em: 14.6 } : { missing: 1 }, faults: 1 },
  })),
];

/**
 * Issue #264: the look of the gallery, pricing and reviews layouts, on the same page. Each reading is written from the
 * parts of its layout, by their class names, and gives numbers; `faults` says what is wrong with them. `knownBad` is what
 * the reading gave on main before the fix (commit 2ba34ec, read on 29 November 2026).
 */

const spreadOf = (values: number[]): number => Math.max(...values) - Math.min(...values);

/**
 * How much of a grid or a row stands empty: its width, what its items leave free at its end, and the share of its area
 * that no item covers. The part read is the grid of each layout: its name is in the table. Runs in the page.
 */
export function freeOf(layout: string): Numbers {
  const part = { 'gallery-1': 'grid', 'gallery-2': 'cols', 'gallery-6': 'sets', 'gallery-10': 'grid', 'pricing-3': 'grid', 'pricing-6': 'plans', 'pricing-9': 'grid', 'reviews-10': 'rest' }[layout];
  const half = (value: number): number => Math.round(value * 2) / 2;
  const row = document.querySelector(`[class^="s-${layout} "] .s-${layout}-${part}`);
  if (!row) return { missing: 1 };
  const style = getComputedStyle(row);
  const frame = row.getBoundingClientRect();
  // The room inside the row's own padding: what it holds is read there.
  const box = { left: frame.left + parseFloat(style.paddingLeft), right: frame.right - parseFloat(style.paddingRight), top: frame.top + parseFloat(style.paddingTop), bottom: frame.bottom - parseFloat(style.paddingBottom) };
  const items = [...row.children].map((el) => el.getBoundingClientRect()).filter((one) => one.width > 0 && one.height > 0);
  // The area is read on cells 8px square, and a cell is covered when it lies in an item or in a gutter: half a gap and
  // 2px beyond an item's edge. A row of columns (CSS columns, gallery-2) is read across its width alone: its columns
  // are as tall as their tallest photo, and photos of two heights leave room under a short one by design.
  const columns = style.columnCount !== 'auto' && style.display !== 'grid';
  const aside = (parseFloat(style.columnGap) || 0) / 2 + 2;
  const below = (parseFloat(style.rowGap) || 0) / 2 + 2;
  const step = 8;
  let cells = 0;
  let covered = 0;
  for (let y = box.top + step / 2; y < box.bottom; y += step) {
    for (let x = box.left + step / 2; x < box.right; x += step) {
      cells++;
      if (items.some((item) => x >= item.left - aside && x < item.right + aside && (columns || (y >= item.top - below && y < item.bottom + below)))) covered++;
    }
  }
  return { width: half(box.right - box.left), end: half(box.right - Math.max(...items.map((item) => item.right))), free: half(((cells - covered) / cells) * 100) };
}

/**
 * A photo that comes at two shapes is a `<picture>` around an `<img>` with no class of its own. How far the photograph
 * stands off the box its slot asks for, for each: the box of the picture, or, where the layout gives the picture a ratio,
 * the box of that ratio. With the harness's square stand-in a picture whose crop reached no photo grows to the stand-in's
 * own shape, so the fault is read without a photograph too. Runs in the page.
 */
export function cropOf(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  const off = [...document.querySelectorAll(`[class^="s-${layout} "] picture.ui-photo`)].map((picture) => {
    const box = picture.getBoundingClientRect();
    const [wide = 0, high = 0] = getComputedStyle(picture).aspectRatio.split('/').map(parseFloat);
    const bottom = wide > 0 && high > 0 ? box.top + (box.width * high) / wide : box.bottom;
    const photo = picture.querySelector('img')!.getBoundingClientRect();
    return half(Math.max(Math.abs(photo.left - box.left), Math.abs(photo.top - box.top), Math.abs(photo.right - box.right), Math.abs(photo.bottom - bottom)));
  });
  return { photos: off.length, off };
}

/** Where the heading of a gallery stands over the strip of its photos. Runs in the page. */
export function headingGap(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  const part = (name: string): DOMRect => document.querySelector(`[class^="s-${layout} "] .s-${layout}-${name}`)!.getBoundingClientRect();
  // From the last line of the heading itself: the box that holds it may carry the room under it.
  const head = document.querySelector(`[class^="s-${layout} "] .s-${layout}-head .ui-heading`)!.getBoundingClientRect();
  return { under: half(part('strip').top - head.bottom) };
}

/**
 * The price of each plan of a pricing layout: how many lines it takes, the room between its words that is no word space,
 * and its size. The words are read as their boxes, leaving out the period. Runs in the page.
 */
export function priceOf(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  // Whether two boxes stand on one line: they share more than half of the shorter one's height.
  const sameLine = (a: DOMRect, b: DOMRect): boolean => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2;
  const prices = [...document.querySelectorAll(`[class^="s-${layout} "] .s-${layout}-price`)].map((price) => {
    const rects: DOMRect[] = [];
    const walker = document.createTreeWalker(price, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent!.trim() === '' || node.parentElement!.closest('[class*="-period"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...[...range.getClientRects()].filter((one) => one.width > 0));
    }
    const lines: DOMRect[][] = [];
    for (const rect of rects.sort((a, b) => a.top - b.top)) {
      const line = lines.find((one) => one.some((other) => sameLine(other, rect)));
      if (line) line.push(rect);
      else lines.push([rect]);
    }
    // The most that one line leaves between its first and its last word, beyond the words themselves.
    const across = lines.map((line) => [...line].sort((a, b) => a.left - b.left));
    const room = Math.max(0, ...across.map((line) => line.at(-1)!.right - line[0]!.left - line.reduce((sum, one) => sum + one.width, 0)));
    const em = parseFloat(getComputedStyle(price.firstElementChild!).fontSize);
    return { lines: lines.length, room: half(room), em: half(em * 10) / 10 };
  });
  return { lines: prices.map((one) => one.lines), room: prices.map((one) => one.room), em: prices.map((one) => one.em) };
}

/** A ledger of rows: where the name of each row starts, and where its price ends, from the edge of the list. Runs in the page. */
export function ledgerOf(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  const list = document.querySelector(`[class^="s-${layout} "] .s-${layout}-list`)!;
  const left = list.getBoundingClientRect().left;
  return {
    names: [...list.querySelectorAll('.s-pricing-4-name')].map((name) => half(name.getBoundingClientRect().left - left)),
    priceEnds: [...list.querySelectorAll('.s-pricing-4-amount')].map((amount) => half(amount.getBoundingClientRect().right - left)),
  };
}

/** The size of the price in the spotlight, and of the largest price under the card. Runs in the page. */
export function spotPriceOf(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  const em = (element: Element): number => half(parseFloat(getComputedStyle(element).fontSize) * 10) / 10;
  return {
    spot: em(document.querySelector(`[class^="s-${layout} "] .s-${layout}-amount`)!),
    under: Math.max(...[...document.querySelectorAll(`[class^="s-${layout} "] .s-${layout}-other-amount`)].map(em)),
  };
}

/** The card of the one quotation: its width. Runs in the page. */
export function cardOf(layout: string): Numbers {
  return { card: Math.round(document.querySelector(`[class^="s-${layout} "] .s-${layout}-slide`)!.getBoundingClientRect().width * 2) / 2 };
}

/** The quotation mark of each card: its width. Runs in the page. */
export function marksOf(layout: string): Numbers {
  return { marks: [...document.querySelectorAll(`[class^="s-${layout} "] .s-${layout}-mark`)].map((mark) => Math.round(mark.getBoundingClientRect().width * 2) / 2) };
}

/** A before-and-after gallery: the photos that stand as a before with no after, and how far one stands off the middle of its row. Runs in the page. */
export function loneOf(layout: string): Numbers {
  const half = (value: number): number => Math.round(value * 2) / 2;
  const row = document.querySelector(`[class^="s-${layout} "] .s-${layout}-pairs`)!;
  const middle = row.getBoundingClientRect().left + row.getBoundingClientRect().width / 2;
  const lone = [...row.querySelectorAll('.s-gallery-4-pair')].filter((pair) => pair.querySelector('.s-gallery-4-label') && !pair.querySelector('.s-gallery-4-after'));
  const first = lone[0]?.querySelector('img')?.getBoundingClientRect();
  return { lone: lone.length, offMiddle: first ? half(Math.abs(first.left + first.width / 2 - middle)) : 0 };
}

const cropFaults = ({ photos, off }: Numbers): string[] => [
  ...((photos as number) === 0 ? ['no photo at two shapes was found in the layout (0 read)'] : []),
  ...(((off as number[] | undefined) ?? []).flatMap((one, at) => (one > 1 ? [`the photograph inside photo ${at + 1} stands ${one}px off the box of its slot: the crop reaches no photo`] : []))),
];

const priceFaults = ({ lines, room, em }: Numbers): string[] =>
  (lines as number[]).length === 0
    ? ['no price was found in the layout (0 read)']
    : (lines as number[]).flatMap((count, at) => [
        ...((room as number[])[at]! > (em as number[])[at]! * 1.5 ? [`the price of plan ${at + 1} is set in pieces, with ${(room as number[])[at]}px between its words (1em is ${(em as number[])[at]}px)`] : []),
        ...(count > 1 ? [`the price of plan ${at + 1} breaks over ${count} lines`] : []),
      ]);
const priceSizesFault = ({ em }: Numbers): string[] =>
  (em as number[]).length === 0 ? ['no price was found in the layout (0 read)'] : spreadOf(em as number[]) > 1 ? [`the prices of the row are not of one size: ${(em as number[]).join('px, ')}px`] : [];
const ledgerFaults = ({ names, priceEnds }: Numbers): string[] =>
  (names as number[]).length === 0
    ? ['no row was found in the layout (0 read)']
    : [
        ...(spreadOf(names as number[]) > 1 ? [`the names of the rows do not start at one place: ${(names as number[]).join('px, ')}px from the edge of the list`] : []),
        // The column of the prices ends at one place, within the room the mark of a highlighted plan gives its words (0.4rem).
  ...(spreadOf(priceEnds as number[]) > 8 ? [`the prices do not end at one place: ${(priceEnds as number[]).join('px, ')}px from the edge of the list`] : []),
      ];
const marksFaults = ({ marks }: Numbers): string[] =>
  (marks as number[]).length === 0
    ? ['no quotation mark was found in the layout (0 read)']
    : spreadOf(marks as number[]) > 1
      ? [`the quotation marks are not of one size: ${(marks as number[]).join('px, ')}px`]
      : [];

/**
 * What each reading of issue #264 gave on main before the fix, and how many faults `faults` must say of it: read by
 * `artifacts/look-264/red-green.mjs` on commit 2ba34ec, the layout's page under the default theme.
 */
const KNOWN_BAD: Record<string, Probe['knownBad']> = {
  'gallery-1': { numbers: { width: 1100, end: 280, free: 24 }, faults: 1 },
  'gallery-2': { numbers: { width: 1100, end: 280, free: 24 }, faults: 1 },
  'gallery-6': { numbers: { width: 1100, end: 559.5, free: 49.5 }, faults: 1 },
  'gallery-10': { numbers: { width: 796, end: 558, free: 69.5 }, faults: 1 },
  'pricing-3': { numbers: { width: 1100, end: 1, free: 24 }, faults: 1 },
  'pricing-6': { numbers: { width: 670, end: 344.5, free: 50 }, faults: 1 },
  'pricing-9': { numbers: { width: 1100, end: 280, free: 24 }, faults: 1 },
  'reviews-10': { numbers: { width: 1100, end: 401, free: 31.5 }, faults: 1 },
  'gallery-4-lone': { numbers: { lone: 1, offMiddle: 140 }, faults: 2 },
  'gallery-6-crop': { numbers: { photos: 1, off: [52.5] }, faults: 1 },
  'gallery-7-crop': { numbers: { photos: 3, off: [481.5, 481.5, 481.5] }, faults: 3 },
  'gallery-5': { numbers: { under: 0 }, faults: 1 },
  'pricing-9-1280': { numbers: { lines: [1, 1, 1], room: [0, 87.5, 0], em: [28.8, 28.8, 18] }, faults: 2 },
  'pricing-9-390': { numbers: { lines: [1, 1, 1], room: [0, 221.5, 0], em: [22.4, 22.4, 18] }, faults: 2 },
  'pricing-4': { numbers: { names: [119, 296.5, 259], priceEnds: [71, 254.5, 211] }, faults: 2 },
  'pricing-10-1280': { numbers: { spot: 17, under: 18 }, faults: 1 },
  'pricing-10-390': { numbers: { spot: 17, under: 18 }, faults: 1 },
  'reviews-3': { numbers: { card: 973.5 }, faults: 1 },
  'reviews-4': { numbers: { marks: [25.5, 17.5, 25.5] }, faults: 1 },
};

const LOOK_264: Probe[] = [
  // A layout closes around what it is given: with fewer items than its widest row, no cell, quarter or half is left empty (decision A of the issue).
  ...(
    [
      ['gallery-1', 'grid', 'row of photos'],
      ['gallery-2', 'cols', 'row of photos'],
      ['gallery-6', 'sets', 'row of sets'],
      ['gallery-10', 'grid', 'row of thumbnails'],
      ['pricing-3', 'grid', 'panel of plans'],
      ['pricing-6', 'plans', 'panel of the open period'],
      ['pricing-9', 'grid', 'row of plans'],
      ['reviews-10', 'rest', 'row of the other reviews'],
    ] as [string, string, string][]
  ).map(([layout, , what]): Probe => ({
    layout, width: 1280, issue: 264, title: 'with fewer items than its widest row, it closes around them, and no cell, quarter or half stands empty', probe: freeOf,
    faults: ({ missing, width, end, free }) => (missing ? [`the ${what} was not found (0 boxes read)`] : (free as number) > 2 ? [`${free}% of the ${what} stands empty (${width}px wide, ${end}px free at its end)`] : []),
    knownBad: KNOWN_BAD[`${layout}`]!,
  })),
  {
    layout: 'gallery-4', width: 1280, issue: 264, title: 'a photo on its own takes no label of half a pair, and stands in the middle of its row', probe: loneOf,
    faults: ({ lone, offMiddle }) => [
      ...((lone as number) > 0 ? [`${lone} photo stands as a before with no after`] : []),
      ...((lone as number) > 0 && (offMiddle as number) > 1 ? [`a photo on its own stands ${offMiddle}px off the middle of its row`] : []),
    ],
    knownBad: KNOWN_BAD['gallery-4-lone']!,
  },
  // A photograph keeps its crop: the crop is set where the photo is, never on a wrapper (decision B of the issue).
  ...['gallery-6', 'gallery-7'].map((layout): Probe => ({
    layout, width: 1280, issue: 264, title: 'the photograph fills the box of its slot, so the crop reaches the photo', probe: cropOf, faults: cropFaults, knownBad: KNOWN_BAD[`${layout}-crop`]!,
  })),
  {
    layout: 'gallery-5', width: 390, issue: 264, title: 'the heading does not touch the strip of photos', probe: headingGap,
    faults: ({ under }) => ((under as number) < 8 ? [`the heading stands ${under}px over the strip of photos`] : []),
    knownBad: KNOWN_BAD['gallery-5']!,
  },
  // A price is a fact a client typed: it is one text, on one line, never set in pieces.
  ...[1280, 390].map((width): Probe => ({
    layout: 'pricing-9', width, issue: 264, title: 'a price is one text on one line, and the prices of a row are of one size', probe: priceOf, faults: (numbers) => [...priceFaults(numbers), ...priceSizesFault(numbers)],
    knownBad: KNOWN_BAD[`pricing-9-${width}`]!,
  })),
  {
    layout: 'pricing-4', width: 1280, issue: 264, title: 'the words of every row start at one place, and the prices end at one place', probe: ledgerOf, faults: ledgerFaults,
    knownBad: KNOWN_BAD['pricing-4']!,
  },
  ...[1280, 390].map((width): Probe => ({
    layout: 'pricing-10', width, issue: 264, title: 'the price in the spotlight is larger than the prices under the card', probe: spotPriceOf,
    faults: ({ spot, under }) => ((spot as number) <= (under as number) ? [`the price in the spotlight is ${spot}px, and a price under the card ${under}px`] : []),
    knownBad: KNOWN_BAD[`pricing-10-${width}`]!,
  })),
  {
    layout: 'reviews-3', width: 1280, issue: 264, title: 'the card of the one quotation is as wide as a measure, not as the whole width', probe: cardOf,
    faults: ({ card }) => ((card as number) > 800 ? [`the card of the quotation is ${card}px wide`] : []),
    knownBad: KNOWN_BAD['reviews-3']!,
  },
  {
    layout: 'reviews-4', width: 1280, issue: 264, title: 'every quotation mark is of one size', probe: marksOf, faults: marksFaults, knownBad: KNOWN_BAD['reviews-4']!,
  },
];

/** Every reading of the look of the library: those of issue #263 above, then those of issue #264. */
PROBES.push(...LOOK_264);

/** What the reading of one probe gives on the page it names: the page of its layout on the gallery, at its width. */
export async function read(page: Page, probe: Probe, theme: string): Promise<Reading> {
  await page.setViewportSize({ width: probe.width, height: 800 });
  await page.goto(`http://site.test/${probe.layout}/${theme}/default.html`);
  await page.evaluate(settle);
  const numbers = (await page.evaluate(probe.probe, probe.layout)) as Numbers;
  return { numbers, faults: probe.faults(numbers) };
}
