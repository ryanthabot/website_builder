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
/** The wording of a page: that of one size of the fixture (B.5). */
export type FixtureWording = 'default' | 'long' | 'min' | 'many';
/** A reading that runs in the page: `layout` is the name of the layout, as "header-2". */
export type InPage = (layout: string) => Numbers;
/** What a reading gave before its fix, under one theme, and how many faults `faults` must say of it. */
export interface KnownBad {
  /** The theme the numbers were read under, when they were read under one that is not the default. */
  theme?: string;
  numbers: Numbers;
  /** How many faults `faults` must say of them. */
  faults: number;
}
export interface Probe {
  layout: string;
  width: number;
  /** What the reading holds, as a test's title says it. */
  title: string;
  probe: InPage;
  faults: (numbers: Numbers) => string[];
  /**
   * The numbers the reading gave before the fix, and how many faults `faults` must say of them: those it was written for, and, for a reading that
   * showed a fault under another theme (issue #304), those read under that theme on main before its fix. One, or several.
   */
  knownBad: KnownBad | KnownBad[];
  /** The issue the reading is written for, as the test's title says it. The readings of issue #263 name none. */
  issue?: number;
  /** The wording of the page, when the fault shows with one that is not the default (issue #266: one category alone in a menu). */
  size?: 'default' | 'long' | 'min' | 'many';
  /** The row is read with one, two or three items (issue #283). Two is the page of the minimum; one is kept from it. */
  items?: 1 | 2 | 3;
  /**
   * The reading is taken on a built page, not on the gallery's: the project of the fixture with the layout of the probe in
   * the place of its type, scrolled until the text of a section lies under the header (issue #314, item 30). `look.spec.ts`
   * serves it through `built`.
   */
  built?: boolean;
  /**
   * The reading is taken on the sheet's look of the page (issue #265): the layout as the builder draws it, with the marks of
   * what a slot leaves empty (issue #314, item 37). The gallery serves it at `<size>-sheet.html`.
   */
  sheet?: boolean;
  /**
   * The height of the window the reading is taken in (issue #361): 800 where it is left out. A reading of the first screen of a phone
   * names 844, the height of its screen.
   */
  height?: number;
}

/** Waits for the fonts and the images of the page. Runs in the page. */
export function settle(): Promise<void> {
  const timeout = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return document.fonts.ready
    .then(() => Promise.all([...document.images].map((img) => Promise.race([img.decode().catch(() => undefined), timeout(4000)]))))
    .then(() => undefined);
}

/**
 * The figures of hero-3: the width of each cell, the line that stands at the start of each, and how far each label stands under the last line of
 * its value. Runs in the page.
 */
export function figuresOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const cells: number[] = [];
  const lines: number[] = [];
  const gaps: number[] = [];
  for (const figure of root.querySelectorAll('li.ui-figure')) {
    cells.push(Math.round(figure.getBoundingClientRect().width * 2) / 2);
    lines.push(Math.round(parseFloat(getComputedStyle(figure).borderInlineStartWidth) * 2) / 2);
    const range = document.createRange();
    range.selectNodeContents(figure.querySelector('.ui-figure-value')!);
    gaps.push(Math.round((figure.querySelector('.ui-figure-label')!.getBoundingClientRect().top - range.getBoundingClientRect().bottom) * 2) / 2);
  }
  return { cells, lines, gaps };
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

// ---------- Issue #268: the location and the contact layouts ----------

/** The room the columns of location-4 take of their own on a phone: over its first label and under its last row. Runs in the page. */
export function columnRoom(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const grid = root.querySelector(`.s-${layout}-grid`)!.getBoundingClientRect();
  const first = root.querySelector(`.s-${layout}-label`)!.getBoundingClientRect();
  const last = [...root.querySelectorAll(`.s-${layout}-rows li, .s-${layout}-line`)].pop()!.getBoundingClientRect();
  return { above: round(first.top - grid.top), below: round(grid.bottom - last.bottom) };
}

/** The blank under the last thing each card of a row holds, beyond the room the card gives itself. Runs in the page. */
export function cardRoom(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const blank = [...root.querySelectorAll(`.s-${layout}-card`)].map((card) => {
    const style = getComputedStyle(card);
    const room = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
    return round(card.getBoundingClientRect().bottom - room - card.lastElementChild!.getBoundingClientRect().bottom);
  });
  return { blank };
}

/**
 * The ways to make contact of a contact layout: how many there are, on how many lines they stand, how many on each line, and
 * where each stands across. Runs in the page.
 */
export function waysOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const list = root.querySelector(`.s-${layout}-ways, .s-${layout}-details`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  // Each child of the list is a way: an element, or words the renderer wrote as text, because their link goes nowhere on this page.
  const items: DOMRect[] = [];
  for (const child of list.childNodes) {
    if (child.nodeType === 3) {
      if (child.textContent!.trim() === '') continue;
      const range = document.createRange();
      range.selectNodeContents(child);
      items.push(range.getBoundingClientRect());
    } else if (child.nodeType === 1) items.push((child as Element).getBoundingClientRect());
  }
  // From the top: a way stands on the line before it when it begins before that line has ended.
  const lines: DOMRect[][] = [];
  for (const item of [...items].sort((one, other) => one.top - other.top)) {
    const line = lines.at(-1);
    if (line && item.top < Math.max(...line.map((one) => one.bottom)) - 1) line.push(item);
    else lines.push([item]);
  }
  const ascending = (one: number, other: number): number => one - other;
  return {
    ways: items.length,
    lines: lines.length,
    perLine: lines.map((line) => line.length),
    lefts: items.map((item) => round(item.left)).sort(ascending),
    centres: items.map((item) => round(item.left + item.width / 2)).sort(ascending),
  };
}

/** The send button of a form against its last field: where the one begins and where the other ends. Runs in the page. */
export function sendOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const drawn = [...root.querySelectorAll('input, select, textarea')].filter((field) => field.getBoundingClientRect().height > 0);
  return {
    buttonTop: round(root.querySelector('button[type="submit"]')!.getBoundingClientRect().top),
    lastFieldBottom: round(Math.max(...drawn.map((field) => field.getBoundingClientRect().bottom))),
  };
}

/** The runs of text that wrap onto a last line of three characters or fewer: a lone digit. Runs in the page. */
export function orphansOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  let orphans = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent!;
    if (text.trim() === '') continue;
    // One line for each place a character begins its height at, within 3px.
    const lines: { top: number; text: string }[] = [];
    for (let at = 0; at < text.length; at++) {
      if (/\s/.test(text[at]!)) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const line = lines.find((one) => Math.abs(one.top - rect.top) <= 3);
      if (line) line.text += text[at];
      else lines.push({ top: rect.top, text: text[at]! });
    }
    if (lines.length > 1 && lines.at(-1)!.text.trim().length <= 3) orphans += 1;
  }
  return { orphans };
}

/** The rows of the ways to make contact of contact-9: the room each row holds beyond its own target and its own padding. Runs in the page. */
export function rowRoom(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const extra = [...root.querySelectorAll(`.s-${layout}-details > li`)].map((row) => {
    const style = getComputedStyle(row);
    // The target of the row is its link or its line; a phone written as text has no box of its own, and its row holds a line box.
    const inner = row.firstElementChild ? row.firstElementChild.getBoundingClientRect().height : parseFloat(style.lineHeight);
    const own = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    return round(row.getBoundingClientRect().height - inner - own);
  });
  return { extra };
}

/** The least height of the links and the fields of a contact layout, and the fields a label sits inside. Runs in the page. */
export function targetsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const box = (element: Element): DOMRect => element.getBoundingClientRect();
  const drawn = (selector: string): Element[] => [...root.querySelectorAll(selector)].filter((element) => box(element).height > 0);
  const targets = drawn('a[href], button, input, select, textarea');
  const labels = drawn('label').map(box);
  const inside = drawn('input, select, textarea').filter((field) => {
    const rect = box(field);
    return labels.some((label) => label.left < rect.right && label.right > rect.left && label.top < rect.bottom && label.bottom > rect.top);
  }).length;
  return { targets: targets.length, shortest: targets.length > 0 ? round(Math.min(...targets.map((element) => box(element).height))) : 0, inside };
}

// ---------- Issue #266: the trust, the offers and the features layouts ----------

/**
 * The rows of the grid a layout lays its items in, and what each holds: how many cells, the width of each cell in the order of the
 * page, and how far each row ends short of the grid's right edge. The grid is the one the layout is named for below, and its cells
 * are its element children. Runs in the page.
 */
export function cellsOf(layout: string): Numbers {
  // The last word of the class of the grid: ".s-trust-7-figures" is "figures".
  const grids: Record<string, string> = { 'trust-7': 'figures', 'trust-9': 'grid', 'features-1': 'grid', 'features-4': 'grid', 'features-5': 'rows', 'features-10': 'list' };
  const grid = document.querySelector(`[class^="s-${layout} "] .s-${layout}-${grids[layout]}`)!;
  const edge = grid.getBoundingClientRect().right;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const cells = [...grid.children].map((cell) => cell.getBoundingClientRect());
  // From the top: a cell stands on the row before it when its top is the top of that row's first cell.
  const rows: DOMRect[][] = [];
  for (const cell of cells) {
    const row = rows.at(-1);
    if (row && Math.abs(cell.top - row[0]!.top) <= 1) row.push(cell);
    else rows.push([cell]);
  }
  return {
    cells: cells.length,
    perRow: rows.map((row) => row.length),
    // The widths of the cells in the order of the page: the rows are known by `perRow`.
    widths: rows.flat().map((cell) => round(cell.width)),
    short: rows.map((row) => round(edge - Math.max(...row.map((cell) => cell.right)))),
  };
}

/** What is wrong with the rows of a grid that must be alike: a row that ends short of the grid's edge, cells of different widths, rows of a different make. */
const cellFaults =
  (alike: boolean) =>
  ({ cells, perRow, widths, short }: Numbers): string[] => {
    const wrong: string[] = [];
    const counts = perRow as number[];
    // The widths of the cells of each row, cut out of the flat list by the count of its row.
    let from = 0;
    const rows = counts.map((count) => {
      const row = (widths as number[]).slice(from, from + count);
      from += count;
      return row;
    });
    (short as number[]).forEach((gap, at) => {
      if (gap > 1) wrong.push(`row ${at + 1} ends ${gap}px short of the grid\u2019s right edge: an empty cell stands there (${cells} items on the page, in rows of ${counts.join(', ')})`);
    });
    rows.forEach((row, at) => {
      if (spread(row) > 1) wrong.push(`the cells of row ${at + 1} are not of one width: ${list(row)}`);
    });
    if (!alike) return wrong;
    if (new Set(counts).size > 1) wrong.push(`the rows do not hold the same number of cells: ${counts.join(', ')}`);
    rows.slice(1).forEach((row, at) => {
      if (Math.abs(row[0]! - rows[0]![0]!) > 1) wrong.push(`the cells of row ${at + 2} are ${row[0]}px wide where the first row\u2019s are ${rows[0]![0]}px`);
    });
    return wrong;
  };

/** The strip of trust-10: the width of its row, the room that stands left of its logo, and the room that stands right of the last word of its line. Runs in the page. */
export function stripRoom(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const row = root.querySelector(`.s-${layout}-quote`)!.getBoundingClientRect();
  const logo = root.querySelector(`.s-${layout}-logo`)!.getBoundingClientRect();
  const words = document.createRange();
  words.selectNodeContents(root.querySelector(`.s-${layout}-text`)!);
  const end = Math.max(...[...words.getClientRects()].map((rect) => rect.right));
  return { row: round(row.width), left: round(logo.left - row.left), right: round(row.right - end) };
}

/** The columns of the menu of offers-3: how many the browser lays out, how many hold the start of a category, how tall the menu is, and the room that stands empty in each column under its last category. Runs in the page. */
export function columnsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const menu = root.querySelector(`.s-${layout}-menu`)!;
  const box = menu.getBoundingClientRect();
  const style = getComputedStyle(menu);
  // A column is a place the categories begin: those that share their left edge stand in one column.
  const groups = [...menu.children].map((group) => group.getBoundingClientRect());
  const lefts = [...new Set(groups.map((group) => Math.round(group.left)))].sort((one, other) => one - other);
  const empty = lefts.map((left) => round(box.bottom - Math.max(...groups.filter((group) => Math.round(group.left) === left).map((group) => group.bottom))));
  return { columns: Number(style.columnCount), held: lefts.length, height: round(box.height), empty };
}

/**
 * The logos of trust-7 on the page with the many wording, which holds eight: the eighth is taken away first, so that seven are
 * read. The rows of their grid as `cellsOf` gives them, and the width of one cell with its gap, which is the most that may stand
 * empty beside the last logo. Runs in the page.
 */
export function logosOf(layout: string): Numbers {
  const grid = document.querySelector(`[class^="s-${layout} "] .s-${layout}-logos`) as HTMLElement;
  grid.lastElementChild!.remove();
  const edge = grid.getBoundingClientRect().right;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const cells = [...grid.children].map((cell) => cell.getBoundingClientRect());
  const rows: DOMRect[][] = [];
  for (const cell of cells) {
    const row = rows.at(-1);
    if (row && Math.abs(cell.top - row[0]!.top) <= 1) row.push(cell);
    else rows.push([cell]);
  }
  const last = cells.at(-1)!;
  // The gap between two cells of the first row, or none when the row holds one.
  const gap = cells.length > 1 ? cells[1]!.left - cells[0]!.right : 0;
  return {
    logos: cells.length,
    perRow: rows.map((row) => row.length),
    first: round(cells[0]!.width),
    last: round(last.width),
    empty: round(edge - last.right),
    cell: round(last.width + gap),
  };
}

/** What is wrong with seven logos in a grid of square tiles: a first row of another number than four, or more room beside the last logo than one cell and its gap. */
const logoFaults = ({ logos, perRow, first, last, empty, cell }: Numbers): string[] => [
  ...((perRow as number[])[0] !== 4 ? [`the first row holds ${(perRow as number[])[0]} of ${logos} logos, not four (${first}px each)`] : []),
  ...((empty as number) > (cell as number) + 1 ? [`the last logo stands ${last}px wide with ${empty}px empty beside it, where one cell and its gap is ${cell}px`] : []),
];

/** The two columns of the row of offers-6: how tall the large card is, how many rows stand in the list beside it, how tall the list is, and the room that stands empty under its last row. Runs in the page. */
export function besideOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const card = root.querySelector(`.s-${layout}-card`)!.getBoundingClientRect();
  const list = root.querySelector(`.s-${layout}-main .s-${layout}-list`)!;
  return { cardHeight: round(card.height), rows: list.children.length, listHeight: round(list.getBoundingClientRect().height), underList: round(card.bottom - list.getBoundingClientRect().bottom) };
}

/**
 * The photo that opens hero-2, hero-6 or hero-7 against the top of its section, and the last thing drawn in the section
 * against its end: the band of the section standing over the one and under the other, and the border the theme draws at
 * the top and at the end of the band. Runs in the page.
 */
export function photoAtTheTop(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const section = root.getBoundingClientRect();
  const style = getComputedStyle(root);
  const round = (value: number): number => Math.round(value * 2) / 2;
  const first = root.querySelector('img')!.getBoundingClientRect();
  const last = Math.max(...[...root.querySelectorAll('img, .ui-card, [class$="-bar"]')].map((el) => el.getBoundingClientRect().bottom));
  return { above: round(first.top - section.top), below: round(section.bottom - last), borderTop: parseFloat(style.borderTopWidth), borderBottom: parseFloat(style.borderBottomWidth) };
}

const list = (values: number[]): string => values.map((value) => `${value}px`).join(', ');
const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

/*
 * Issue #304: what a theme itself draws is let through, and nothing else. The line between two cells of hero-3 is a border at the start of the
 * second cell, as wide as the theme's own line (`--border-w`: 1px under six themes, 2px under Bold & Edgy, Playful & Fun, Retro & Nostalgic and
 * Creative & Artistic). It stands inside the box of every cell but the first, so under the four themes the boxes of the cells differ by 2px, as
 * they differ by 1px under Sunlit, where the rule let that through. A visitor sees none of it: the figures stand at one pitch and each text
 * column is as wide as the next (96.66px each under Bold at 390px, 102.66px under Sunlit). So a cell is read without its line. Cells that differ
 * by more than their lines are still not of one width.
 */
const withoutLines = (cells: number[], lines: number[] | undefined): number[] => cells.map((cell, at) => Math.round((cell - (lines?.[at] ?? 0)) * 2) / 2);

/*
 * Issue #304: what the theme itself draws at the edge of a band is let through, and nothing else. Retro & Nostalgic gives every band a border
 * above and below (`src/site/themes/styles/retro.css`, `--border-w`: 2px). The photo of these heroes stands directly under that border and the
 * last thing drawn directly over it: what the reading gave on main under Retro, 2px over the photo and 2px under the last thing, was the border
 * and not an empty band. So `above` is read from under the band's top border and `below` to over its bottom one, each the border as the theme's
 * token draws it on the band. A band with no border is read as before.
 */
const bandFaults = ({ above, below, borderTop, borderBottom }: Numbers): string[] => {
  const over = (above as number) - Number(borderTop ?? 0);
  const under = (below as number) - Number(borderBottom ?? 0);
  return [
    ...(over > 1 ? [`an empty band of the section stands ${over}px over the photo that opens it`] : []),
    ...(under > 1 ? [`an empty band of the section stands ${under}px under the last thing drawn in it`] : []),
  ];
};

/** The ways to make contact that do not stand one under another: on more lines than there are ways, or not across one line (`centres` or `lefts`). */
const wayFaults =
  (across: 'centres' | 'lefts') =>
  ({ ways, lines, perLine, centres, lefts }: Numbers): string[] => {
    const wrong: string[] = [];
    if ((ways as number) > 0 && (lines as number) !== (ways as number)) wrong.push(`the ${ways} ways to make contact stand on ${lines} lines: ${(perLine as number[]).join(', ')}`);
    const apart = spread((across === 'centres' ? (centres as number[]) : (lefts as number[])).filter((one) => Number.isFinite(one)));
    if (apart > 1) wrong.push(`the ways to make contact do not stand one under another: their ${across === 'centres' ? 'centres' : 'left edges'} lie ${apart}px apart`);
    return wrong;
  };

/** What `waysOf` gave on main before the fix of issue #268 (commit b9e8591, read on 29 November 2026): a row that wraps. */
const KNOWN_BAD_WAYS: Record<string, Numbers> = {
  'contact-3': { ways: 5, lines: 3, perLine: [2, 2, 1], lefts: [415.5, 459.5, 538.5, 613.5, 668], centres: [512.5, 517.5, 640, 717, 766] },
  'contact-4': { ways: 6, lines: 2, perLine: [4, 2], lefts: [90, 90, 271.5, 369, 554, 834], centres: [157, 205.5, 388.5, 517.5, 670, 946] },
  'contact-5': { ways: 5, lines: 2, perLine: [4, 1], lefts: [211, 365, 538.5, 620, 872.5], centres: [264, 468.5, 640, 722, 970.5] },
  'contact-7': { ways: 5, lines: 3, perLine: [2, 2, 1], lefts: [337, 337, 337, 491, 589.5], centres: [390, 438.5, 439, 594.5, 688] },
  'contact-8': { ways: 5, lines: 2, perLine: [4, 1], lefts: [90, 90, 244, 499, 751], centres: [143, 191.5, 347.5, 601, 849.5] },
};

/**
 * What is wrong with the columns of a menu: a column that holds nothing, or one that stands more empty under its last category
 * than the fullest one. A browser that lays columns out gives each the same room under its last category; that is not a fault.
 */
const columnFaults = ({ columns, held, height, empty }: Numbers): string[] => {
  const rooms = empty as number[];
  const fullest = Math.min(...rooms);
  return [
    ...((held as number) < (columns as number) ? [`${held} of ${columns} columns hold a category: ${Number(columns) - Number(held)} stand${Number(columns) - Number(held) === 1 ? 's' : ''} empty`] : []),
    ...rooms.flatMap((room, at) => (room - fullest > 1 ? [`column ${at + 1} stands ${room}px empty under its last category, where the fullest column stands ${fullest}px (the menu is ${height}px tall)`] : [])),
  ];
};

/** What is wrong with the list beside the large card: room standing empty under its last row. */
const besideFaults = ({ cardHeight, rows, listHeight, underList }: Numbers): string[] =>
  (underList as number) > 1 ? [`${underList}px of the column stands empty under the last of ${rows} rows: the list is ${listHeight}px tall and the card beside it ${cardHeight}px`] : [];

/** What `cellsOf` gave on main before the fix of issue #266 (commit 55469b8, read on 29 November 2026), at 1280px. */
const KNOWN_BAD_CELLS: Record<string, Numbers> = {
  'trust-7': { cells: 3, perRow: [2, 1], widths: [289.5, 289.5, 289.5], short: [0, 309] },
  'trust-9': { cells: 3, perRow: [3], widths: [260.5, 260.5, 260.5], short: [280] },
  'features-1': { cells: 3, perRow: [3], widths: [260.5, 260.5, 260.5], short: [280] },
  'features-4': { cells: 3, perRow: [3], widths: [260.5, 260.5, 260.5], short: [280] },
  'features-5': { cells: 3, perRow: [2, 1], widths: [550, 550, 1100], short: [0, 0] },
  'features-10': { cells: 3, perRow: [2, 1], widths: [499, 499, 499], short: [0, 601] },
};
/** How many faults `cellFaults(true)` says of each. */
const KNOWN_BAD_CELL_FAULTS: Record<string, number> = { 'trust-7': 2, 'trust-9': 1, 'features-1': 1, 'features-4': 1, 'features-5': 2, 'features-10': 2 };
/** The same at 390px, where the third item stood alone in a row of two cells. */
const KNOWN_BAD_CELLS_PHONE: Record<string, Numbers> = {
  'trust-7': { cells: 3, perRow: [2, 1], widths: [169.5, 169.5, 169.5], short: [0, 180.5] },
  'trust-9': { cells: 3, perRow: [2, 1], widths: [169.5, 169.5, 169.5], short: [0, 180.5] },
  'features-4': { cells: 3, perRow: [2, 1], widths: [169.5, 169.5, 169.5], short: [0, 180.5] },
};
/** What `columnsOf` gave for offers-3 on main before the fix, at 1280px: with the default wording, and with one category alone. */
const KNOWN_BAD_COLUMNS: Record<string, Numbers> = { default: { columns: 2, held: 2, height: 332.5, empty: [0, 190] }, min: { columns: 2, held: 1, height: 27, empty: [0] } };
/** What `cellsOf` gave for features-1 on main before the fix at 600px, where it keeps two columns: the third item alone in the second row. */
const KNOWN_BAD_CELLS_TABLET: Numbers = { cells: 3, perRow: [2, 1], widths: [270.5, 270.5, 270.5], short: [0, 281.5] };
/** What `logosOf` gave on main before the fix, at 1280px with seven logos. */
const KNOWN_BAD_LOGOS: Numbers = { logos: 7, perRow: [3, 3, 1], first: 115, last: 115, empty: 269, cell: 134.5 };

// ---------- Issue #269: the about, the process, the FAQ and the call to action layouts ----------

/**
 * The rows of the grid a layout lays its items in: how many cells each row holds, how wide each cell is, and how far each row begins
 * short of the grid's left edge and ends short of its right edge. The grid is the one the layout is named for below, and its cells are
 * its element children. A row that ends short and begins at the edge leaves an empty cell; one that begins and ends equally short
 * holds a lone item in the middle of the row, as the last person of a team stands on a phone. Runs in the page.
 */
export function rowsOf(layout: string): Numbers {
  // The last word of the class of the grid: ".s-about-4-values" is "values". Since issue #362 about-2 lays its people in a grid of one column on a phone and three from 640px, read here like any grid.
  const grids: Record<string, string> = { 'about-2': 'team', 'about-4': 'values', 'about-7': 'grid', 'faq-4': 'groups', 'features-6': 'groups', 'offers-7': 'grid', 'pricing-9': 'grid' };
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const grid = root.querySelector(`.s-${layout}-${grids[layout]}`)!;
  const box = grid.getBoundingClientRect();
  const round = (value: number): number => Math.round(value * 2) / 2;
  const cells = [...grid.children].map((cell) => cell.getBoundingClientRect());
  // From the top: a cell stands on the row before it when its top is the top of that row's first cell.
  const rows: DOMRect[][] = [];
  for (const cell of cells) {
    const row = rows.at(-1);
    if (row && Math.abs(cell.top - row[0]!.top) <= 1) row.push(cell);
    else rows.push([cell]);
  }
  return {
    items: cells.length,
    perRow: rows.map((row) => row.length),
    widths: rows.flat().map((cell) => round(cell.width)),
    before: rows.map((row) => round(Math.min(...row.map((cell) => cell.left)) - box.left)),
    after: rows.map((row) => round(box.right - Math.max(...row.map((cell) => cell.right)))),
  };
}

/** Each step of process-4: how far its number stands from the words of its own title and text. Runs in the page. */
export function stepsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const gaps: number[] = [];
  for (const step of root.querySelectorAll(`.s-${layout}-step`)) {
    const number = step.querySelector(`.s-${layout}-number`)!.getBoundingClientRect();
    // The words, not the box: the box of a text is as wide as its column, and says nothing of where its lines end.
    const walker = document.createTreeWalker(step.querySelector(`.s-${layout}-body`)!, NodeFilter.SHOW_TEXT);
    const words = document.createRange();
    let left = Infinity;
    let right = -Infinity;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent!.trim() === '') continue;
      words.selectNodeContents(node);
      const rect = words.getBoundingClientRect();
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
    }
    // The room between the number and its words: from the edge of one nearest to the other.
    gaps.push(round(number.right < left ? left - number.right : number.left - right));
  }
  return { gaps };
}

/** Each button of a call to action against the block that holds its words (the block, the box or the card of the layout): how many stand inside it, and how far under it the first of the others stands. Runs in the page. */
export function buttonsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const block = root.querySelector(`.s-${layout}-block, .s-${layout}-box, .ui-card`)!.getBoundingClientRect();
  const within = (box: DOMRect): boolean => box.left >= block.left - 0.5 && box.right <= block.right + 0.5 && box.top >= block.top - 0.5 && box.bottom <= block.bottom + 0.5;
  const buttons = [...root.querySelectorAll('.ui-btn')].map((button) => button.getBoundingClientRect());
  const outside = buttons.filter((box) => !within(box));
  return { buttons: buttons.length, inside: buttons.length - outside.length, under: outside.length > 0 ? round(Math.min(...outside.map((box) => box.top)) - block.bottom) : 0 };
}

/** The second way to go of cta-6 against the large button: whether the two stand on one row, how far under the first the second stands, and the gap of the layout. Runs in the page. */
export function secondWay(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const first = root.querySelector('.ui-btn-primary')!.getBoundingClientRect();
  const second = root.querySelector('.ui-btn-secondary, .ui-btn-ghost')!.getBoundingClientRect();
  const centre = second.top + second.height / 2;
  const gap = parseFloat(getComputedStyle(root.querySelector(`.s-${layout}-inner`)!).rowGap);
  return { sameRow: centre >= first.top && centre <= first.bottom ? 1 : 0, under: round(second.top - first.bottom), gap };
}

/** The box of cta-8: the gap that parts the things in it, and the room it keeps under the last of them. Runs in the page. */
export function boxRoom(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const box = root.querySelector(`.s-${layout}-box`)!;
  const style = getComputedStyle(box);
  return { gap: parseFloat(style.rowGap), under: round(box.getBoundingClientRect().bottom - parseFloat(style.borderBottomWidth) - box.lastElementChild!.getBoundingClientRect().bottom) };
}

/** The veil of cta-4 against the photo it stands over: the photograph that shows unveiled over the veil and under it. Runs in the page. */
export function veilOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const photo = root.querySelector(`.s-${layout}-photo`)!.getBoundingClientRect();
  const veil = root.querySelector(`.s-${layout}-veil`)!.getBoundingClientRect();
  return { above: round(veil.top - photo.top), below: round(photo.bottom - veil.bottom) };
}

/** What is wrong with the rows of a grid: a row that leaves an empty cell at one of its ends, and does not hold its lone item in the middle. */
const rowFaults =
  ({ items, perRow, before, after }: Numbers): string[] => {
    const wrong: string[] = [];
    (after as number[]).forEach((short, at) => {
      const from = (before as number[])[at]!;
      if (short - from > 1) wrong.push(`row ${at + 1} ends ${short}px short of the grid\u2019s right edge and begins ${from}px from its left: an empty cell stands there (${items} items on the page, in rows of ${(perRow as number[]).join(', ')})`);
      else if (from - short > 1) wrong.push(`row ${at + 1} begins ${from}px short of the grid\u2019s left edge and ends ${short}px from its right: an empty cell stands there (${items} items on the page, in rows of ${(perRow as number[]).join(', ')})`);
    });
    return wrong;
  };

/** What is wrong with the steps of process-4: a number that stands further from the words of its step than the nearest number stands from its own. */
const stepFaults =
  ({ gaps }: Numbers): string[] => {
    const least = Math.min(...(gaps as number[]));
    return (gaps as number[]).flatMap((gap, at) => (gap > least + 8 ? [`step ${at + 1}\u2019s number stands ${gap}px from the words of its step, where the nearest stands ${least}px`] : []));
  };

/** What is wrong with the buttons of a call to action: one that stands outside the block that holds the words. */
const buttonFaults =
  ({ buttons, inside, under }: Numbers): string[] =>
    (inside as number) < (buttons as number) ? [`${Number(buttons) - Number(inside)} of ${buttons} buttons stand outside the block, the first ${under}px under it`] : [];

/** What is wrong with the second way to go of cta-6: standing under the large button, further from it than the gap of the layout. */
const secondWayFaults =
  ({ sameRow, under, gap }: Numbers): string[] =>
    (sameRow as number) === 0 && (under as number) > (gap as number) + 1 ? [`the second way to go stands ${under}px under the large button, where the gap of the layout is ${gap}px`] : [];

/** What is wrong with the room of the box of cta-8: more room under its last thing than the room that parts the things in it. */
const roomFaults =
  ({ gap, under }: Numbers): string[] =>
    (under as number) > (gap as number) + 1 ? [`the box keeps ${under}px of room under its last thing, where ${gap}px parts the things in it`] : [];

/** What is wrong with the veil of cta-4: a photograph that shows unveiled over it or under it. */
const veilFaults = ({ above, below }: Numbers): string[] => [
  ...((above as number) > 1 ? [`${above}px of the photograph stands unveiled over the veil`] : []),
  ...((below as number) > 1 ? [`${below}px of the photograph stands unveiled under the veil`] : []),
];

/** What `rowsOf` gave on main before the fix of issue #269 (commit ea1a82b, read on 29 November 2026). */
const KNOWN_BAD_ROWS: Record<string, Numbers> = {
  'about-4 at 1280': { items: 3, perRow: [2, 1], widths: [240, 240, 240], before: [0, 0], after: [0, 259] },
  'about-7 at 1280': { items: 3, perRow: [3], widths: [260.5, 260.5, 260.5], before: [0], after: [280] },
  'about-7 at 390': { items: 3, perRow: [2, 1], widths: [169.5, 169.5, 169.5], before: [0, 0], after: [0, 180.5] },
  'faq-4 at 1280': { items: 1, perRow: [1], widths: [526], before: [0], after: [574] },
};
/** The same for `buttonsOf` on cta-1: the quiet link stood under the block. */
const KNOWN_BAD_BUTTONS: Record<number, Numbers> = { 1280: { buttons: 2, inside: 1, under: 19 }, 390: { buttons: 2, inside: 1, under: 11 } };
/** The same for `secondWay` on cta-6: the quiet link stood under the large button, a room of its own under it. */
const KNOWN_BAD_WAY: Record<number, Numbers> = { 1280: { sameRow: 0, under: 38.5, gap: 19.2 }, 390: { sameRow: 0, under: 22.5, gap: 11.2 } };
/** What `teamOf` gave on 48a7b1c, the head of pull request #289 before its revision (read on 29 November 2026): one person on a phone, four at 768px, five at 1280px. */
const KNOWN_BAD_TEAM: Record<number, Numbers> = {
  390: { items: 1, track: 350, perRow: [1], widths: [169.5], before: [90.5], after: [90.5] },
  768: { items: 4, track: 706.5, perRow: [3, 1], widths: [228, 228, 228, 228], before: [0, 0], after: [0, 478.5] },
  1280: { items: 5, track: 1100, perRow: [4, 1], widths: [260.5, 260.5, 260.5, 260.5, 260.5], before: [0, 0], after: [0, 839.5] },
};

/**
 * The team of about-7 on the page with the many wording, which holds eight people: people are taken away from the end of the page until
 * the first count that cannot fill its row where the page is read, as `logosOf` takes the eighth logo away. On a phone, where two stand side by
 * side, that is one person alone; from 640px, where three do, it is four; from 1024px, where four do, it is five. What is read of them is what
 * `rowsOf` reads of a grid, and the width of the grid itself. Changes the page, so each page is read once. Runs in the page.
 */
export function teamOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const grid = root.querySelector(`.s-${layout}-grid`) as HTMLElement;
  const tracks = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const keep = document.documentElement.clientWidth < 640 ? 1 : tracks + 1;
  while (grid.children.length > keep) grid.lastElementChild!.remove();
  const box = grid.getBoundingClientRect();
  const round = (value: number): number => Math.round(value * 2) / 2;
  const cells = [...grid.children].map((cell) => cell.getBoundingClientRect());
  const rows: DOMRect[][] = [];
  for (const cell of cells) {
    const row = rows.at(-1);
    if (row && Math.abs(cell.top - row[0]!.top) <= 1) row.push(cell);
    else rows.push([cell]);
  }
  return {
    items: cells.length,
    track: round(box.width),
    perRow: rows.map((row) => row.length),
    widths: rows.flat().map((cell) => round(cell.width)),
    before: rows.map((row) => round(Math.min(...row.map((cell) => cell.left)) - box.left)),
    after: rows.map((row) => round(box.right - Math.max(...row.map((cell) => cell.right)))),
  };
}

/** The buttons and links of a layout: how many, the least width of one, and the least height. Runs in the page. */
export function sizedOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const boxes = [...root.querySelectorAll('.ui-btn')].map((button) => button.getBoundingClientRect());
  return { targets: boxes.length, narrowest: boxes.length > 0 ? round(Math.min(...boxes.map((box) => box.width))) : 0, shortest: boxes.length > 0 ? round(Math.min(...boxes.map((box) => box.height))) : 0 };
}

/** What is wrong with the team of about-7: one person that does not take the whole track, or a row that leaves an empty cell at one of its ends. */
const teamFaults =
  (numbers: Numbers): string[] => {
    const { items, track, widths } = numbers;
    if ((items as number) === 1) return (widths as number[])[0]! + 1 < (track as number) ? [`one person stands ${(widths as number[])[0]}px wide in a track of ${track}px`] : [];
    return rowFaults(numbers);
  };

/** What is wrong with the buttons of a layout: one narrower or shorter than a target of 44px. */
const sizeFaults =
  ({ targets, narrowest, shortest }: Numbers): string[] => [
    ...((targets as number) === 0 ? ['0 buttons were found under the layout'] : []),
    ...((narrowest as number) < 44 ? [`a button is ${narrowest}px wide, under the least target of 44px`] : []),
    ...((shortest as number) < 44 ? [`a button is ${shortest}px tall, under the least target of 44px`] : []),
  ];

// ---------- Issue #267: the footer layouts ----------

/**
 * The links of a footer by row: how many there are, on how many rows, how many on each row, the width of the last one and
 * the width of the nav they stand in. Runs in the page.
 */
export function linkRowsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const nav = root.querySelector('nav')!;
  const links = [...nav.querySelectorAll('a')].map((link) => link.getBoundingClientRect()).filter((box) => box.width > 0);
  const rows: DOMRect[][] = [];
  for (const link of links.sort((one, other) => one.top - other.top || one.left - other.left)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.top - link.top) <= 1) row.push(link);
    else rows.push([link]);
  }
  const last = rows.at(-1)?.at(-1);
  return { links: links.length, rows: rows.length, perRow: rows.map((row) => row.length), lastWidth: last ? round(last.width) : 0, width: round(nav.getBoundingClientRect().width) };
}

/** What is wrong with the rows of links of a footer: a link alone on the last row, where it is narrow enough to have stood beside another. */
const linkRowFaults = ({ links, rows, perRow, lastWidth, width }: Numbers): string[] =>
  (rows as number) > 1 && (perRow as number[]).at(-1) === 1 && (lastWidth as number) < (width as number) / 2
    ? [`a link ${lastWidth}px wide stands alone on the last of ${rows} rows (${(perRow as number[]).join(', ')}) in a nav ${width}px wide, with ${links} links`]
    : [];

/**
 * The ways to reach the business of footer-5, in the order of the page: the size and the weight each is set in. A way is a
 * child of the address block: an element, or words the renderer wrote as text because their link goes nowhere, as the
 * fixture's phone does ("Test phone 0" is not a number). Runs in the page.
 */
export function waysTypeOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const styles: CSSStyleDeclaration[] = [];
  for (const child of root.querySelector('address')!.childNodes) {
    if (child.nodeType === 3) {
      if (child.textContent!.trim() === '') continue;
      styles.push(getComputedStyle(child.parentElement!));
    } else if (child.nodeType === 1) styles.push(getComputedStyle(child as Element));
  }
  return { ways: styles.length, sizes: styles.map((style) => parseFloat(style.fontSize)), weights: styles.map((style) => Number(style.fontWeight)) };
}

/** What is wrong with the ways to reach the business: not one size, or not one weight. */
const wayTypeFaults = ({ ways, sizes, weights }: Numbers): string[] => [
  ...(spread(sizes as number[]) > 0.1 ? [`the ${ways} ways to reach the business are not set in one size: ${list(sizes as number[])}`] : []),
  ...(spread(weights as number[]) > 0 ? [`the ${ways} ways to reach the business are not set in one weight: ${(weights as number[]).join(', ')}`] : []),
];

/**
 * The columns of footer-6 that start at the top of the footer, in the order of the page: the page links, the ways to
 * reach the business and the legal links. Where the first row of each begins under the top of its column, how tall that
 * row is, and at what pitch its rows follow one another (0 where the list holds one row). Runs in the page.
 */
export function columnRowsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const columns = ['page', 'contact', 'legal'].map((part) => {
    const column = root.querySelector(`.s-${layout}-${part}`)!.getBoundingClientRect();
    const rows = [...root.querySelectorAll(`.s-${layout}-${part} li`)].map((row) => row.getBoundingClientRect()).filter((row) => row.width > 0).sort((one, other) => one.top - other.top);
    return { top: round(rows[0]!.top - column.top), height: round(rows[0]!.height), pitch: rows.length > 1 ? round(rows[1]!.top - rows[0]!.top) : 0 };
  });
  return { tops: columns.map((column) => column.top), heights: columns.map((column) => column.height), pitches: columns.map((column) => column.pitch) };
}

/** What is wrong with the rows of the columns of footer-6: a first row that begins elsewhere, a row under the least target, rows at more than one pitch. */
const columnRowFaults = ({ tops, heights, pitches }: Numbers): string[] => [
  ...(spread(tops as number[]) > 1 ? [`the first rows of the columns do not begin at one place under the top of their column: ${list(tops as number[])}`] : []),
  ...((heights as number[]).some((height) => height < 44) ? [`a first row of a column is ${Math.min(...(heights as number[]))}px tall, under the least target of 44px`] : []),
  ...(spread(pitches as number[]) > 1 ? [`the rows of the columns do not follow one another at one pitch: ${list(pitches as number[])}`] : []),
];

/** The band of the call to action of footer-10: how tall it is, how tall the tallest thing it holds is, and its own side room. Runs in the page. */
export function bandOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const band = root.querySelector(`.s-${layout}-band`)!;
  return {
    band: round(band.getBoundingClientRect().height),
    held: round(Math.max(0, ...[...band.children].map((child) => child.getBoundingClientRect().height))),
    side: parseFloat(getComputedStyle(band).paddingLeft),
  };
}

/** What is wrong with the band of the call to action: more room above and below what it holds than two times its own side room. */
const ctaBandFaults = ({ band, held, side }: Numbers): string[] =>
  (band as number) - (held as number) > 2 * (side as number) + 1
    ? [`the band is ${band}px tall around what is ${held}px tall: ${Number(band) - Number(held)}px stand above and below it, where its side room is ${side}px`]
    : [];

export const PROBES: Probe[] = [
  // hero-2, hero-6 and hero-7 kept the room of a section above their photo "so a header that lies over the hero stands on the band": but no header lies over a hero (header-4 stands in the flow above it since issue #192), so the band stood empty.
  ...[2, 6, 7].map((number): Probe => ({
    layout: `hero-${number}`, width: 1280, title: 'the photo that opens it stands at the top of the section, and no empty band stands under the last thing drawn', probe: photoAtTheTop, faults: bandFaults,
    knownBad: [
      { numbers: { above: 102.5, below: number === 7 ? 102.5 : 0 }, faults: number === 7 ? 2 : 1 },
      // Issue #304: the same reading under Retro & Nostalgic on main (36a841f). The 2px were that theme's own border above and below the band; `bandFaults` says what it lets through.
      { theme: 'retro', numbers: { above: 2, below: 2 }, faults: 2 },
    ],
  })),
  {
    layout: 'hero-3', width: 390, title: 'each figure\u2019s label stands under its value, and the cells are of one width', probe: figuresOf,
    faults: ({ cells, lines, gaps }) => [
      ...(gaps as number[]).flatMap((gap, at) => (gap > 8 ? [`the label of figure ${at + 1} stands ${gap}px under the last line of its value`] : [])),
      // Each cell without the theme's line at its start (`withoutLines`).
      ...(spread(withoutLines(cells as number[], lines as number[] | undefined)) > 1 ? [`the cells of the figures are not of one width: ${list(cells as number[])}`] : []),
    ],
    knownBad: [
      { numbers: { cells: [105.5, 122.5, 122.5], gaps: [142, 174, 142] }, faults: 4 },
      /*
       * Issue #304: the same reading at 390px under the four themes whose line is 2px, on main (36a841f). Their cells' boxes differ by that line, which
       * stands inside the box of every cell but the first; `figuresOf` says what it lets through.
       */
      { theme: 'bold', numbers: { cells: [128.5, 130.5, 130.5], gaps: [3, 3, 3] }, faults: 1 },
      { theme: 'playful', numbers: { cells: [126, 128, 128], gaps: [-5, -5, -5] }, faults: 1 },
      { theme: 'retro', numbers: { cells: [126, 128, 128], gaps: [-1.5, -1.5, -1.5] }, faults: 1 },
      { theme: 'creative', numbers: { cells: [126, 128, 128], gaps: [2, 2, 2] }, faults: 1 },
    ],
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
    knownBad: [
      { numbers: { iconRight: 37, lefts: [42, 20, 20] }, faults: 2 },
      // Issue #304: the same reading at 390px under the three themes whose small type lets two rows share a line, on main (36a841f): the second row stood beside the first, and the third wrapped with its dot.
      { theme: 'luxury', numbers: { iconRight: 40.5, lefts: [47, 195.5, 47] }, faults: 1 },
      { theme: 'bold', numbers: { iconRight: 33, lefts: [39.5, 201, 39.5] }, faults: 1 },
      { theme: 'corporate', numbers: { iconRight: 36.5, lefts: [43, 203.5, 43] }, faults: 1 },
    ],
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

  // ---------- Issue #268: the location and the contact layouts, each on the gallery's page at the width its note names ----------
  {
    layout: 'location-4', width: 390, issue: 268, title: 'the columns take no room of their own over the first label and under the last row', probe: columnRoom,
    faults: ({ above, below }) => [
      ...((above as number) > 1 ? [`${above}px of a column\u2019s own room stands over the first label, under the gap that follows the heading`] : []),
      ...((below as number) > 1 ? [`${below}px of a column\u2019s own room stands under the last row, over the gap that precedes the note`] : []),
    ],
    // Before the fix each column had a block padding of its own on a phone, which stood twice at the top of the first and at the bottom of the last.
    knownBad: { numbers: { above: 32, below: 32 }, faults: 2 },
  },
  {
    // The lone digit shows where the type is the widest: under Warm at 1280px, "Test street address 0" broke before its 0.
    layout: 'location-8', width: 1280, issue: 268, title: 'no line of the address ends on a line of its own that holds a lone digit', probe: orphansOf,
    faults: ({ orphans }) => ((orphans as number) > 0 ? [`${orphans} runs of text wrap onto a last line of three characters or fewer`] : []),
    knownBad: { theme: 'warm', numbers: { orphans: 1 }, faults: 1 },
  },
  ...['contact-6', 'location-8'].map((layout): Probe => ({
    layout, width: 1280, issue: 268, title: 'each card closes around what it holds: no blank stands under the last thing in a card', probe: cardRoom,
    faults: ({ blank }) => (blank as number[]).flatMap((room, at) => (room > 1 ? [`card ${at + 1} holds ${room}px of blank under the last thing in it`] : [])),
    // Before the fix the cards of a row were stretched to the tallest of them, and what they held stood at their top.
    knownBad: { numbers: { blank: layout === 'contact-6' ? [251.5, 234.5, 0] : [0, 282, 101.5] }, faults: 2 },
  })),
  ...([['contact-3', 'centres'], ['contact-4', 'lefts'], ['contact-5', 'centres'], ['contact-7', 'lefts'], ['contact-8', 'lefts']] as [string, 'centres' | 'lefts'][]).map(([layout, across]): Probe => ({
    layout, width: 1280, issue: 268, title: 'the ways to make contact stand one under another, as the kit\u2019s own contact block draws them', probe: waysOf, faults: wayFaults(across),
    // Before the fix the ways stood in a row that wraps, and its last lines held fewer than the first.
    knownBad: { numbers: KNOWN_BAD_WAYS[layout]!, faults: 2 },
  })),
  ...['contact-8', 'contact-10'].map((layout): Probe => ({
    layout, width: 1280, issue: 268, title: 'the send button stands under the last field of the form, never beside it', probe: sendOf,
    faults: ({ buttonTop, lastFieldBottom }) =>
      (buttonTop as number) < (lastFieldBottom as number) - 1 ? [`the send button stands at y=${buttonTop}, beside the form: its last field ends at y=${lastFieldBottom}`] : [],
    knownBad: { numbers: layout === 'contact-8' ? { buttonTop: 384.5, lastFieldBottom: 442 } : { buttonTop: 482.5, lastFieldBottom: 714 }, faults: 1 },
  })),
  {
    layout: 'contact-9', width: 1280, issue: 268, title: 'each row of the ways to make contact is as tall as its own target', probe: rowRoom,
    faults: ({ extra }) => {
      const rooms = extra as number[];
      const least = Math.min(...rooms);
      const most = Math.max(...rooms);
      if (most <= 1) return [];
      return [`${rooms.length} rows hold ${least === most ? `${most}px` : `${least}px to ${most}px`} of blank under their target`];
    },
    // Before the fix the list of rows was stretched to the height of the form card beside it, and its rows shared the room.
    knownBad: { numbers: { extra: [64.5, 64.5, 64.5, 64.5, 64.5] }, faults: 1 },
  },
  // The rule of the issue for every contact layout, held as it stands: contact-1 is issue #235's and is not read here.
  ...['contact-2', 'contact-3', 'contact-4', 'contact-5', 'contact-6', 'contact-7', 'contact-8', 'contact-9', 'contact-10'].map((layout): Probe => ({
    layout, width: 390, issue: 268, title: 'each link and each field is a target of the least size, and no label sits inside its field', probe: targetsOf,
    faults: ({ targets, shortest, inside }) => [
      ...((targets as number) === 0 ? ['0 links and fields were found under the layout'] : []),
      ...((shortest as number) < 44 ? [`a link or a field is ${shortest}px tall, under the least target of 44px`] : []),
      ...((inside as number) > 0 ? [`${inside} fields have a label inside them`] : []),
    ],
    // This reading held nothing to fix: its known-bad is planted, a link 19.5px tall and one field with its label inside.
    knownBad: { numbers: { targets: 9, shortest: 19.5, inside: 1 }, faults: 2 },
  })),
];

/**
 * Issue #266: the trust, the offers and the features layouts, as PR #285 wrote each reading. They stand in their own list, so that
 * they run after the readings of issue #264: 263, 268, 264, 266, then those of issue #283.
 */
const LOOK_266: Probe[] = [
  // ---------- Issue #266: the trust, the offers and the features layouts, each on the gallery's page at 1280px under the default theme ----------
  /*
   * Decision A of the issue: a layout closes around what it is given, so no cell, quarter or half is left empty. Before the fix each
   * grid kept its widest row with three items: a fourth cell stood empty (trust-9, features-1, features-4), or the third item stood
   * alone under two (trust-7, features-5, features-10). The numbers are what `cellsOf` gave on main before the fix (commit 55469b8,
   * read on 29 November 2026 by artifacts/look-266/pictures.mjs).
   */
  ...(['trust-7', 'trust-9', 'features-1', 'features-4', 'features-5', 'features-10'] as const).map((layout): Probe => ({
    layout, width: 1280, issue: 266, title: 'the items close around what the layout is given: every row of its grid is filled, and the rows are alike', probe: cellsOf, faults: cellFaults(true),
    knownBad: { numbers: KNOWN_BAD_CELLS[layout]!, faults: KNOWN_BAD_CELL_FAULTS[layout]! },
  })),
  // On a phone the same grids hold two cells to a row: the last item alone left the second cell of its row empty. It now takes the whole row.
  ...(['trust-7', 'trust-9', 'features-4'] as const).map((layout): Probe => ({
    layout, width: 390, issue: 266, title: 'no cell of a row of its grid stands empty', probe: cellsOf, faults: cellFaults(false),
    knownBad: { numbers: KNOWN_BAD_CELLS_PHONE[layout]!, faults: 1 },
  })),
  {
    // The one line of the strip stood beside its logo at the start of a row 1100px wide, and the rest of the row stood empty.
    layout: 'trust-10', width: 1280, issue: 266, title: 'the logo and its line stand in the middle of the strip: no more room stands right of the line than left of the logo', probe: stripRoom,
    faults: ({ row, left, right }) => ((right as number) - (left as number) > 1 ? [`${right}px of a row ${row}px wide stands empty right of the line, and ${left}px left of the logo`] : []),
    knownBad: { numbers: { row: 1100, left: 0, right: 645.5 }, faults: 1 },
  },
  ...(['default', 'min'] as const).map((size): Probe => ({
    // With the default wording three categories stood in two columns, the third alone in the second; with one category the second column stood empty.
    layout: 'offers-3', width: 1280, size, issue: 266, title: 'every column of the menu holds a category, and none stands empty under its last one', probe: columnsOf, faults: columnFaults,
    knownBad: { numbers: KNOWN_BAD_COLUMNS[size]!, faults: size === 'default' ? 1 : 1 },
  })),
  {
    // The two rows of the list stood 103px tall beside a card 652.5px tall: 549.5px of their column stood empty.
    layout: 'offers-6', width: 1280, issue: 266, title: 'the list beside the large card takes the height of the row: no room stands empty under its last row', probe: besideOf, faults: besideFaults,
    knownBad: { numbers: { cardHeight: 652.5, rows: 2, listHeight: 103, underList: 549.5 }, faults: 1 },
  },
  {
    // features-1 keeps two columns from 480px to 879px: there too the third item stood alone, and the second cell of its row empty.
    layout: 'features-1', width: 600, issue: 266, title: 'no cell of a row of its grid stands empty: the last odd item takes the whole row', probe: cellsOf, faults: cellFaults(false),
    knownBad: { numbers: KNOWN_BAD_CELLS_TABLET, faults: 1 },
  },
  {
    // Seven logos stood in three columns, 3, 3 and 1: the seventh 115px wide with 269px empty beside it.
    layout: 'trust-7', width: 1280, size: 'many', issue: 266, title: 'seven logos stand in four columns: four in the first row, and no more than one cell empty beside the last', probe: logosOf, faults: logoFaults,
    knownBad: { numbers: KNOWN_BAD_LOGOS, faults: 2 },
  },
];

/**
 * Issue #269: the about, the process, the FAQ and the call to action layouts, as PR #289 wrote each reading. They stand in their own list, so
 * that they run after the readings of issue #283: 263, 268, 264, 266, 283, 269.
 */
const LOOK_269: Probe[] = [
  // ---------- Issue #269: the about, the process, the FAQ and the call to action layouts, each on the gallery's page at the width its note names ----------

  /*
   * Decision A of the issue: a layout closes around what it is given, so no cell, quarter or half is left empty. Before the fix each grid
   * kept its widest row with fewer items: the third of three values stood alone beside an empty cell (about-4), three people stood in
   * a row of four (about-7), and one group of questions took the left half of the page (faq-4). The numbers are what `rowsOf` gave on
   * main before the fix (commit ea1a82b, read on 29 November 2026 by artifacts/look-269/readings.mjs).
   */
  ...([['about-4', 1280], ['about-7', 1280], ['about-7', 390], ['faq-4', 1280]] as [string, number][]).map(([layout, width]): Probe => ({
    layout, width, issue: 269, title: 'the items close around what the layout is given: no row leaves an empty cell at one of its ends', probe: rowsOf, faults: rowFaults,
    knownBad: { numbers: KNOWN_BAD_ROWS[`${layout} at ${width}`]!, faults: 1 },
  })),
  ...([1280, 390] as const).map((width): Probe => ({
    layout: 'process-4', width, issue: 269, title: 'the number of each step stands as near to the words of its step as the nearest number does', probe: stepsOf, faults: stepFaults,
    // Before the fix the number of each even step stood in a column at the far end of the row from its words: at 1280px across the line, 156px from them where the
    // first number stood 16px; on a phone 44.5px from them, where they stop short of their column.
    knownBad: { numbers: width === 1280 ? { gaps: [16, 156, 16] } : { gaps: [16, 44.5, 16] }, faults: 1 },
  })),
  ...([1280, 390] as const).map((width): Probe => ({
    // Before the fix the second way to go, a quiet link, stood under the block in the highlight colour, on the page itself.
    layout: 'cta-1', width, issue: 269, title: 'each button stands inside the block that holds the words', probe: buttonsOf, faults: buttonFaults,
    knownBad: { numbers: KNOWN_BAD_BUTTONS[width]!, faults: 1 },
  })),
  ...([1280, 390] as const).map((width): Probe => ({
    // Before the fix the second way to go stood under the large button, a room of its own under it.
    layout: 'cta-6', width, issue: 269, title: 'the second way to go stands beside the large button, or on a phone no further under it than the layout\u2019s own gap', probe: secondWay, faults: secondWayFaults,
    knownBad: { numbers: KNOWN_BAD_WAY[width]!, faults: 1 },
  })),
  {
    // Before the fix the box kept the room of a whole section (102px) under its buttons, where 48px parted the things in it.
    layout: 'cta-8', width: 1280, issue: 269, title: 'the box keeps no more room under its last thing than the room that parts the things in it', probe: boxRoom, faults: roomFaults,
    knownBad: { numbers: { gap: 48, under: 102.5 }, faults: 1 },
  },
  /*
   * The photo of cta-4 fills the section, but the veil stood over the content of the section alone: the room the band keeps above and under
   * its content showed the photograph as it is, 102px of it at 1280px and 52px on a phone. The flat stand-in of the sweep is one grey, so no
   * sweep saw it; it was seen with a photograph in the slot. The numbers are what `veilOf` gave on main before the fix (commit ea1a82b, read
   * on 29 November 2026).
   */
  ...([1280, 390] as const).map((width): Probe => ({
    layout: 'cta-4', width, issue: 269, title: 'the veil covers the photo from edge to edge: none of the photograph stands unveiled over or under it', probe: veilOf, faults: veilFaults,
    knownBad: { numbers: width === 1280 ? { above: 102.5, below: 102.5 } : { above: 52, below: 52 }, faults: 2 },
  })),
  /*
   * The same grid of about-7 with the many wording, which holds eight people (review of pull request #289). People are taken away from the end
   * of the page until the first count that cannot fill its row at the width read: on a phone one person alone, from 640px one more than a row
   * of three, from 1024px one more than a row of four. Before this revision a lone last person stood in the middle only on a phone: from 640px the
   * fourth stood at the left beside two thirds of the row, from 1024px the fifth beside three quarters; and one person on a phone was caught by
   * that rule and stood 169.5px wide in a track of 350px. The numbers are what `teamOf` gave on 48a7b1c, the head before this revision
   * (read on 29 November 2026 by artifacts/look-269/readings.mjs).
   */
  ...([390, 768, 1280] as const).map((width): Probe => ({
    layout: 'about-7', width, size: 'many', issue: 269, title: 'one person takes the whole track, and a last person alone under a full row stands in the middle of it', probe: teamOf, faults: teamFaults,
    knownBad: [
      { numbers: KNOWN_BAD_TEAM[width]!, faults: 1 },
      /*
       * Issue #304: on a phone under Bold & Edgy on main (36a841f), the one person stood 352px wide in a track of 358px. The track was capped at 22rem for a wide page, and that theme's narrower
       * gutter left the track of a phone wider than the cap.
       */
      ...(width === 390 ? [{ theme: 'bold', numbers: { items: 1, track: 358, perRow: [1], widths: [352], before: [3], after: [3] }, faults: 1 }] : []),
    ],
  })),
  /*
   * The quiet way to go of cta-1 and cta-6, a link of two letters in the fixture: 39px wide. A target is 44px at least (the kit's own rule,
   * `--tap-min`); it is held at 390px, where a finger finds it. The numbers are what `sizedOf` gave on 48a7b1c.
   */
  ...(['cta-1', 'cta-6'].map((layout): Probe => ({
    layout, width: 390, issue: 269, title: 'each button and link is a target of 44px in width and in height at least', probe: sizedOf, faults: sizeFaults,
    knownBad: { numbers: { targets: 2, narrowest: 39, shortest: 57.5 }, faults: 1 },
  }))),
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
  // The part of pricing-6 is the panel of the period that is open. It is not always the first period: since issue #299 the
  // page writes open the period that holds the marked plan, and the first period's panel is shut and has no box to read.
  const part = { 'gallery-1': 'grid', 'gallery-2': 'cols', 'gallery-6': 'sets', 'gallery-10': 'grid', 'pricing-3': 'grid', 'pricing-6': 'view[open] > .s-pricing-6-plans', 'pricing-9': 'grid', 'reviews-10': 'rest' }[layout];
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

/** Every reading of the look of the library, in the order of its issue: those of issue #263 and of issue #268 in the list above, then those of issue #264, of issue #266 and of issue #283, then those of issue #269, of the footer layouts (issue #267) and of hero-1's crop (issue #287). */
PROBES.push(...LOOK_264);
PROBES.push(...LOOK_266);

/**
 * Issue #283, the review of the carry of PR #280: a row that closes by a count class keeps as many columns as it has
 * items at every width, and one item is never narrower than a column of its row. A count class written before the base
 * rule of a wider screen lost to it there. The rules ask for two photos and two plans at the least, so the page of the
 * minimum holds two: a reading of one keeps the first item and gives the row the class its layout gives one, which is
 * what the layout draws for one. `knownBad` is what each reading gave on 3bef2db, the head of PR #280, read by
 * `artifacts/look-283/counts.mjs`; two readings held nothing to fix at their width, and theirs is planted.
 */

/** Keeps the first item of the row of a layout that closes around its items, and gives the row, or the item, the class its layout gives one. The tables are written inside, as the page runs the function alone. Runs in the page. */
export function keepFirst(layout: string): void {
  const root = (part: string): Element => document.querySelector(`[class^="s-${layout} "] .s-${layout}-${part}`)!;
  // gallery-4 holds pairs: with one photo the second photo of the first pair goes, and the pair is a pair with no after, alone on its row.
  if (layout === 'gallery-4') {
    const pair = root('pairs').querySelector('.s-gallery-4-pair')!;
    pair.querySelectorAll('.s-gallery-4-shot')[1]!.remove();
    pair.classList.add('s-gallery-4-single', 's-gallery-4-lone');
    return;
  }
  const counted: Record<string, [string, string, string]> = {
    'gallery-1': ['grid', '', ''], 'gallery-2': ['cols', 'few-1', 'few-2'], 'gallery-6': ['sets', '', ''], 'gallery-10': ['grid', '', ''],
    'pricing-3': ['grid', 'wide', ''], 'pricing-6': ['plans', 'one', ''], 'pricing-9': ['grid', 'few-1', 'few-2'], 'reviews-10': ['rest', '', ''],
  };
  const [part, one, two] = counted[layout]!;
  const row = root(part);
  [...row.children].slice(1).forEach((child) => child.remove());
  if (two) row.classList.remove(`s-${layout}-${two}`);
  // pricing-3 gives the class to the card that stands alone; the others give it to the row.
  if (one) (layout === 'pricing-3' ? row.firstElementChild! : row).classList.add(`s-${layout}-${one}`);
}

/** Writes the last plan of the list of pricing-6 once more, so that the list holds three plans with no period. Runs in the page. */
export function writeAgain(): void {
  const list = document.querySelector('[class^="s-pricing-6 "] .s-pricing-6-plans')!;
  list.appendChild(list.lastElementChild!.cloneNode(true));
}

/**
 * The lists of a layout (pricing-3, pricing-6, gallery-4) and what each of their rows leaves empty: the share of the row that no item covers, and whether what is left empty stands round one item in the middle of the row, as a lone pair does by design. Runs in the page.
 */
export function listsOf(layout: string): Numbers {
  const part = { 'pricing-3': 'grid', 'pricing-6': 'plans', 'gallery-4': 'pairs' }[layout]!;
  const lists = [...document.querySelectorAll(`[class^="s-${layout} "] .s-${layout}-${part}`)];
  const items: number[] = [];
  const empty: number[] = [];
  const middle: number[] = [];
  for (const list of lists) {
    const box = list.getBoundingClientRect();
    // What the list holds is read inside its own padding.
    const style = getComputedStyle(list);
    const edge = { left: box.left + parseFloat(style.paddingLeft), right: box.right - parseFloat(style.paddingRight) };
    const rows: DOMRect[][] = [];
    for (const item of [...list.querySelectorAll(':scope > li')].map((one) => one.getBoundingClientRect()).filter((one) => one.width > 0).sort((a, b) => a.top - b.top)) {
      const row = rows.at(-1);
      if (row && item.top < Math.max(...row.map((one) => one.bottom)) - 1) row.push(item);
      else rows.push([item]);
    }
    let most = 0;
    let round = 1;
    for (const row of rows) {
      const left = Math.min(...row.map((one) => one.left)) - edge.left;
      const right = edge.right - Math.max(...row.map((one) => one.right));
      const room = Math.round(((left + right) / (edge.right - edge.left)) * 1000) / 10;
      most = Math.max(most, room);
      if (room > 2 && !(row.length === 1 && Math.abs(left - right) <= 1)) round = 0;
    }
    items.push(rows.reduce((sum, row) => sum + row.length, 0));
    empty.push(most);
    middle.push(round);
  }
  return { lists: lists.length, items, empty, middle };
}

const listFaults =
  (what: string): Probe['faults'] =>
  ({ lists, items, empty, middle }: Numbers): string[] => {
    if ((lists as number) === 0) return [`no list of ${what} was found in the layout (0 read)`];
    return (empty as number[]).flatMap((room, at) => (room > 2 && (middle as number[])[at] === 0 ? [`a row of list ${at + 1}, which holds ${(items as number[])[at]} ${what}, leaves ${room}% of its width empty beside what it holds`] : []));
  };

/** A row that closes by a count: its items, the columns it keeps with a width, the share of the row its first item takes, the share of one column of the row when it is full, and how much of the row stands empty. Runs in the page. */
export function countOf(layout: string): Numbers {
  const part = { 'gallery-1': 'grid', 'gallery-2': 'cols', 'gallery-6': 'sets', 'gallery-10': 'grid', 'pricing-9': 'grid', 'reviews-10': 'rest' }[layout]!;
  // The columns the row keeps when it has enough items, from each width it changes at: the widest first.
  const full = ({ 'gallery-2': [[1024, 4], [640, 3], [0, 2]], 'pricing-9': [[1240, 4], [880, 3], [560, 2], [0, 1]] } as Record<string, [number, number][]>)[layout] ?? [[0, 1]];
  const row = document.querySelector(`[class^="s-${layout} "] .s-${layout}-${part}`)!;
  const style = getComputedStyle(row);
  // A grid lists the tracks it collapsed too: only a track with a width is a column.
  const columns = style.display === 'grid' ? style.gridTemplateColumns.split(' ').filter((track) => parseFloat(track) > 0).length : parseInt(style.columnCount, 10);
  const width = row.getBoundingClientRect().width;
  const gap = parseFloat(style.columnGap) || 0;
  const items = row.children.length;
  const enough = full.find(([from]) => window.innerWidth >= from)![1];
  const share = (px: number): number => Math.round((px / width) * 1000) / 10;
  return {
    items,
    columns,
    share: share(row.firstElementChild!.getBoundingClientRect().width),
    column: share((width - gap * (enough - 1)) / enough),
    // The share of the row that stands empty: its columns that hold no item.
    free: columns > items ? Math.round((1 - items / columns) * 1000) / 10 : 0,
  };
}

const countFaults =
  (what: string): Probe['faults'] =>
  ({ items, columns, share, column, free }: Numbers): string[] => {
    const wrong: string[] = [];
    if ((columns as number) > (items as number)) wrong.push(`the row keeps ${columns} columns for ${items} ${what}, so ${free}% of it stands empty`);
    if ((items as number) === 1 && (share as number) < (column as number) - 1) wrong.push(`the one ${what.replace(/s$/, '')} takes ${share}% of its row, and a column of the row ${column}%`);
    return wrong;
  };

/** What each reading of issue #283 gave on 3bef2db, the head of PR #280, and how many faults `faults` must say of it. */
const KNOWN_BAD_283: Record<string, Probe['knownBad']> = {
  'gallery-2-one-1280': { numbers: { items: 1, columns: 4, share: 4.6, column: 23.7, free: 75 }, faults: 2 },
  'gallery-2-one-700': { numbers: { items: 1, columns: 3, share: 15.2, column: 32.2, free: 66.7 }, faults: 2 },
  'pricing-9-one-1280': { numbers: { items: 1, columns: 4, share: 23.7, column: 23.7, free: 75 }, faults: 1 },
  'pricing-9-one-900': { numbers: { items: 1, columns: 3, share: 32.2, column: 32.2, free: 66.7 }, faults: 1 },
  'gallery-2-two-1280': { numbers: { items: 2, columns: 4, share: 23.7, column: 23.7, free: 50 }, faults: 1 },
  // Under 880px one plan of pricing-9 already took the row before the fix, and two plans keep two columns at every width: these two readings held nothing
  // to fix there, and their known-bad is planted, with what the reading would give if the count class lost at that width.
  'pricing-9-one-700': { numbers: { items: 1, columns: 2, share: 48.8, column: 48.8, free: 50 }, faults: 1 },
  'pricing-9-two-1280': { numbers: { items: 2, columns: 4, share: 23.7, column: 23.7, free: 50 }, faults: 1 },
};

/** What the readings of gallery-4, pricing-3 and pricing-6 gave on 3bef2db's layouts where they held a fault. Elsewhere these rows stood right, and theirs is planted. */
const KNOWN_BAD_LISTS: Record<string, Probe['knownBad']> = {
  'gallery-4-1-1280': { numbers: { lists: 1, items: [1], empty: [50.9], middle: [0] }, faults: 1 },
  'gallery-4-2-1280': { numbers: { lists: 1, items: [1], empty: [50.9], middle: [0] }, faults: 1 },
  'pricing-6-3-1280': { numbers: { lists: 1, items: [3], empty: [51.4], middle: [0] }, faults: 1 },
  'pricing-6-3-768': { numbers: { lists: 1, items: [3], empty: [50.9], middle: [0] }, faults: 1 },
};

const LOOK_283: Probe[] = [
  ...[1280, 700].map((width): Probe => ({
    layout: 'gallery-2', width, items: 1, issue: 283, title: 'with one photo, the row keeps one column, and the photo is as wide as a column of its row', probe: countOf,
    faults: countFaults('photos'), knownBad: KNOWN_BAD_283[`gallery-2-one-${width}`]!,
  })),
  // From 880px the row of pricing-9 keeps three columns and then four; under that, one plan already took the row.
  ...[1280, 900].map((width): Probe => ({
    layout: 'pricing-9', width, items: 1, issue: 283, title: 'with one plan, the row closes around it, and no quarter of it stands empty', probe: countOf,
    faults: countFaults('plans'), knownBad: KNOWN_BAD_283[`pricing-9-one-${width}`]!,
  })),
  // Held as they stand, with a planted known-bad: under 880px one plan already took the row, and two plans keep two columns at every width.
  {
    layout: 'pricing-9', width: 700, items: 1, issue: 283, title: 'with one plan, the row closes around it, and no half of it stands empty', probe: countOf,
    faults: countFaults('plans'), knownBad: KNOWN_BAD_283['pricing-9-one-700']!,
  },
  {
    layout: 'pricing-9', width: 1280, items: 2, issue: 283, title: 'with two plans, the row closes around them, and no half of it stands empty', probe: countOf,
    faults: countFaults('plans'), knownBad: KNOWN_BAD_283['pricing-9-two-1280']!,
  },
  {
    layout: 'gallery-2', width: 1280, items: 2, issue: 283, title: 'with two photos, the row closes around them, and no half of it stands empty', probe: countOf,
    faults: countFaults('photos'), knownBad: KNOWN_BAD_283['gallery-2-two-1280']!,
  },
  // The three layouts that close by a compound or positional selector, where a count cannot lose the cascade: read with one, two and three items at 1280px and at 768px.
  // Where the row stood right before the fix, the known-bad is planted: a row that leaves half its width empty beside one item.
  ...(['gallery-4', 'pricing-3', 'pricing-6'] as const).flatMap((layout): Probe[] =>
    [1280, 768].flatMap((width): Probe[] =>
      ([1, 2, 3] as const).map((items): Probe => ({
        layout, width, items, issue: 283,
        title: `with ${['one', 'two', 'three'][items - 1]} ${layout === 'gallery-4' ? (items === 1 ? 'photo' : 'photos') : `${items === 1 ? 'plan' : 'plans'}${layout === 'pricing-6' ? ' and no period' : ''}`}, no row leaves a cell empty: one item alone stands in the middle or takes the row`,
        probe: listsOf, faults: listFaults(layout === 'gallery-4' ? 'photos' : 'plans'),
        knownBad: KNOWN_BAD_LISTS[`${layout}-${items}-${width}`] ?? { numbers: { lists: 1, items: [items], empty: [50.7], middle: [0] }, faults: 1 },
      })),
    ),
  ),
];
PROBES.push(...LOOK_283);
PROBES.push(...LOOK_269);

/**
 * Issue #267: the footer layouts. They stand in their own list, so that they run after every reading of main's: those of issue #263
 * and of issue #268, then those of issues #264, #266, #283 and #269, then these.
 */
const LOOK_267: Probe[] = [
  // ---------- Issue #267: the footer layouts, each on the gallery's page at the width its note names ----------
  /*
   * Decision C of the issue: nothing alone on a row of its own unless the layout means it. Before the fix each list of links
   * wrapped on its own and left its last link alone wherever the row was one link short: at 1280px in footer-8 (the note of
   * the issue), at 560px and 1024px, and in every footer but footer-3 with the four legal pages alone on a phone, which is
   * what a site has when the client typed no legal link of their own. The numbers are what `linkRowsOf` gave on main before the
   * fix (commit 3401976, read on 29 November 2026 by artifacts/look-267/pictures.mjs).
   */
  ...(['footer-2', 'footer-4', 'footer-7', 'footer-8', 'footer-9', 'footer-10'] as const).map((layout): Probe => ({
    layout, width: 390, size: 'min', issue: 267, title: 'no link stands alone on the last row of the links', probe: linkRowsOf, faults: linkRowFaults,
    knownBad: { numbers: { links: 4, rows: 2, perRow: [3, 1], lastWidth: 103.5, width: 350 }, faults: 1 },
  })),
  {
    layout: 'footer-3', width: 1024, issue: 267, title: 'no link stands alone on the last row of the links', probe: linkRowsOf, faults: linkRowFaults,
    knownBad: { numbers: { links: 10, rows: 3, perRow: [3, 6, 1], lastWidth: 103.5, width: 539 }, faults: 1 },
  },
  {
    // Under Sunlit at 1280px the legal links broke six over one, and the one stood at the right edge of the page.
    layout: 'footer-8', width: 1280, issue: 267, title: 'no link stands alone on the last row of the links', probe: linkRowsOf, faults: linkRowFaults,
    knownBad: { numbers: { links: 10, rows: 3, perRow: [3, 6, 1], lastWidth: 103.5, width: 631 }, faults: 1 },
  },
  {
    layout: 'footer-2', width: 560, issue: 267, title: 'no link stands alone on the last row of the links', probe: linkRowsOf, faults: linkRowFaults,
    knownBad: { numbers: { links: 10, rows: 4, perRow: [3, 3, 3, 1], lastWidth: 103.5, width: 322 }, faults: 1 },
  },
  {
    // The type of a way hung on its link, and the renderer writes a phone that is not a number as words without their link.
    layout: 'footer-5', width: 1280, issue: 267, title: 'the ways to reach the business are set in one size and in one weight, with a link and with their words', probe: waysTypeOf, faults: wayTypeFaults,
    knownBad: { numbers: { ways: 5, sizes: [28.8, 28.8, 28.8, 17, 28.8], weights: [580, 580, 580, 400, 580] }, faults: 2 },
  },
  {
    // The lists of links took a gap and the lists of details none, and a phone written as words had a row shorter than a target.
    layout: 'footer-6', width: 1280, issue: 267, title: 'the columns lay their rows at one pitch, and the first row of each is a target', probe: columnRowsOf, faults: columnRowFaults,
    knownBad: { numbers: { tops: [0, 0, 0], heights: [44, 27, 44], pitches: [63, 27, 63] }, faults: 2 },
  },
  {
    // The band took the room of a section, 104px above and under a line of 36px, for a side room of 48px.
    layout: 'footer-10', width: 1280, issue: 267, title: 'the band of the call to action stands no taller than what it holds and two times its side room', probe: bandOf, faults: ctaBandFaults,
    knownBad: { numbers: { band: 241, held: 36, side: 48 }, faults: 1 },
  },
  ...([['footer-2', 1280, 'bold'], ['footer-5', 1280, 'creative'], ['footer-5', 1024, 'creative']] as [string, number, string][]).map(([layout, width, theme]): Probe => ({
    // Under Bold the copyright of footer-2 ended on a lone "0"; under Creative an address line of footer-5 ended on a lone "0" at 1280px, and the address to write to broke a letter short of its line at 1024px.
    layout: layout!, width: width!, issue: 267, title: 'no run of text wraps onto a last line of three characters or fewer', probe: orphansOf,
    faults: ({ orphans }) => ((orphans as number) > 0 ? [`${orphans} runs of text wrap onto a last line of three characters or fewer`] : []),
    knownBad: { theme: theme!, numbers: { orphans: 1 }, faults: 1 },
  })),
];
PROBES.push(...LOOK_267);

/**
 * Issue #287: hero-1, the hero of a blank design. Its photo comes at two shapes (`hero-phone` under 880px, `hero-tall` from 880px), so it is a
 * picture that holds the image, and the layout set its crop on the picture: `aspect-ratio` and `border-radius` on `.ui-photo`. A browser crops
 * an image through those on the image itself; on the picture they only sized and rounded the box around it. So no photograph was cropped: a
 * wide one stood whole at the top of the box with a blank band under it, a tall one stood whole and stretched the box (the picture is a grid
 * item, so its least height is its image), the corners of the photograph stayed square, and the two sliders of the photo picker, which set
 * `object-position` on the image, moved nothing. The reading is `cropOf`, as it reads gallery-6 and gallery-7 (issue #264, decision B): with
 * the harness's square stand-in the photograph stands a quarter of the box's width off the box's foot. The numbers are what `cropOf` gave on
 * main before the fix (commit 472d6f9). It stands last, so that it runs after every reading of main's.
 */
/** What `cropOf` gave for hero-1 on main before the fix, at each width: the photograph stands a quarter of the box's width off its foot. */
const KNOWN_BAD_287: Record<number, Probe['knownBad']> = { 1280: { numbers: { photos: 1, off: [124] }, faults: 1 }, 390: { numbers: { photos: 1, off: [87.5] }, faults: 1 } };
const LOOK_287: Probe[] = [
  ...[1280, 390].map((width): Probe => ({
    layout: 'hero-1', width, issue: 287, title: 'the photograph fills the box of its slot, so the crop reaches the photo', probe: cropOf, faults: cropFaults,
    knownBad: KNOWN_BAD_287[width]!,
  })),
];
PROBES.push(...LOOK_287);

/**
 * Issue #314, item 30 of #245: the bar of a header that sticks lets the text under it show through. Seven themes filled the
 * header with a see-through step of a role (`--bg-90`, `--surface-90`, `--bg-85`), as the kit's own bar is filled, and the kit
 * blurs what stands behind its bar; no rule of the library did. So on a page that scrolled, the words of a section that passed
 * under the bar stayed readable behind the business name. It was seen on a BUILT page (`artifacts/layout-holes/pictures.mjs`,
 * item 30): the same as in the builder's preview, so the cure is where the fault is, in the token of the theme: the fill is opaque.
 * The reading is taken on a built page because only there does something pass under the bar: on the gallery's page the layout
 * is alone. Header-3 and header-8 stand on the surface band and never paint the token, and three themes fill it with an opaque
 * role already: for them the reading held nothing to fix, and their known-bad is planted.
 */

/**
 * The bar of a header that sticks, on a page scrolled until the text of a section lies under it: how many lines of text lie
 * under the bar, where its top stands (0 at the top of the window), the share of its computed background that is opaque (1 when
 * it hides what is under it), and the blur behind it in px (0 when none). Runs in the page.
 */
export function barOf(layout: string): Numbers {
  const bar = document.querySelector(`[class^="s-${layout} "]`)!;
  const box = bar.getBoundingClientRect();
  let under = 0;
  for (const el of document.querySelectorAll('main *, footer *')) {
    if (el.children.length > 0 || (el.textContent ?? '').trim() === '') continue;
    const one = el.getBoundingClientRect();
    if (one.width > 0 && one.height > 0 && one.bottom > box.top + 2 && one.top < box.bottom - 2 && one.right > box.left && one.left < box.right) under++;
  }
  const style = getComputedStyle(bar);
  // A colour with a share, as "color(srgb 0.98 0.98 0.97 / 0.9)" or "rgba(0, 0, 0, 0)", gives its share; one without is opaque.
  const share = /\/\s*([\d.]+)\s*\)$/.exec(style.backgroundColor);
  const blur = /blur\(([\d.]+)px\)/.exec(style.backdropFilter);
  return { under, top: Math.round(box.top * 2) / 2, alpha: share ? Number(share[1]) : 1, blur: blur ? Number(blur[1]) : 0 };
}

/** What is wrong with a bar that sticks while text lies under it: nothing read under it, a bar that is not stuck, and a fill that lets it show through. */
const barFaults =
  ({ under, top, alpha, blur }: Numbers): string[] => [
    ...((under as number) === 0 ? ['nothing lies under the bar: 0 lines of text were read under it'] : []),
    ...((top as number) !== 0 ? [`the bar is not stuck at the top of the window: its top stands at ${top}px`] : []),
    ...((alpha as number) < 1 && (blur as number) < 8 ? [`the bar\u2019s fill is see-through (alpha ${alpha}) and no blur stands behind it (${blur}px), with ${under} lines of text under it`] : []),
  ];

/** What `barOf` gave on main before the fix (349d9a3, read on 29 November 2026 by artifacts/layout-holes/pictures.mjs): header-1 under Sunlit, at 1280px. */
const KNOWN_BAD_BAR: Numbers = { under: 9, top: 0, alpha: 0.9, blur: 0 };
/** The headers that paint the token of the theme, and so showed the fault under those themes. */
const PAINTING = ['header-1', 'header-2', 'header-4', 'header-5', 'header-6', 'header-7', 'header-9', 'header-10'];

/**
 * The lines of the fields of a form's row: how many lines, how many fields on each, and how far the last field of each line ends
 * short of the row's right edge. Runs in the page.
 */
export function fieldLinesOf(layout: string): Numbers {
  const row = document.querySelector(`[class^="s-${layout} "] .s-${layout}-row`)!;
  const box = row.getBoundingClientRect();
  const round = (value: number): number => Math.round(value * 2) / 2;
  const fields = [...row.querySelectorAll(':scope > .ui-field')].map((field) => field.getBoundingClientRect());
  const lines: DOMRect[][] = [];
  for (const field of fields) {
    const line = lines.at(-1);
    if (line && Math.abs(field.top - line[0]!.top) <= 1) line.push(field);
    else lines.push([field]);
  }
  return { fields: fields.length, lines: lines.length, perLine: lines.map((line) => line.length), empty: lines.map((line) => round(box.right - Math.max(...line.map((field) => field.right)))) };
}

/** What is wrong with the lines of a row of fields: a line that ends short of the row, which leaves an empty cell beside its last field. */
const fieldLineFaults =
  ({ fields, lines, perLine, empty }: Numbers): string[] =>
    (empty as number[]).flatMap((room, at) => (room > 1 ? [`line ${at + 1} of the fields ends ${room}px short of the row: an empty cell stands beside its last field (${fields} fields on ${lines} lines of ${(perLine as number[]).join(', ')})`] : []));

/** What is wrong with the texts of a layout: a run of text that wraps onto a last line of three characters or fewer. */
const orphanFaults =
  ({ orphans }: Numbers): string[] =>
    ((orphans as number) > 0 ? [`${orphans} runs of text wrap onto a last line of three characters or fewer`] : []);

/**
 * The two halves of the split colour block of hero-4 while its photo slot stands empty, on the sheet's look of its page: whether the
 * slot is marked as empty, how far the fill of the empty half stands from the fill of the half with the words (a contrast of two
 * colours, 1 when they are one colour), and how far its words stand from their fill. Runs in the page.
 */
export function halvesOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const slot = root.querySelector('.ui-photo-placeholder');
  if (!slot) return { marked: 0, split: 0, words: 0 };
  // The relative luminance of a colour as the browser computes it: "rgb(251, 250, 247)", "rgba(...)" or "color(srgb 0.98 0.98 0.97 / 1)".
  const luminance = (colour: string): number => {
    const modern = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(colour);
    const [red, green, blue] = modern ? [modern[1], modern[2], modern[3]].map(Number) : /rgba?\(([^)]+)\)/.exec(colour)![1]!.split(',').slice(0, 3).map((one) => Number(one) / 255);
    const channel = (one: number): number => (one <= 0.03928 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channel(red!) + 0.7152 * channel(green!) + 0.0722 * channel(blue!);
  };
  const contrast = (one: string, other: string): number => {
    const [light = 0, dark = 0] = [luminance(one), luminance(other)].sort((x, y) => y - x);
    return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
  };
  const style = getComputedStyle(slot);
  const fill = getComputedStyle(root.querySelector('.s-hero-4-text')!).backgroundColor;
  return { marked: 1, split: contrast(style.backgroundColor, fill), words: contrast(style.color, style.backgroundColor) };
}

/**
 * What is wrong with the halves of hero-4 while its slot is empty: a slot that is not marked (nothing was read), two halves that are
 * not told apart (under 1.1:1, what a white surface stands from a tint under the light themes), and words that cannot be read.
 */
const halfFaults =
  ({ marked, split, words }: Numbers): string[] => [
    ...((marked as number) === 0 ? ['the photo slot is not marked as empty on this page (0 read): the halves were not read'] : []),
    ...((marked as number) === 1 && (split as number) < 1.1 ? [`the empty half of the photo stands ${(split as number).toFixed(2)}:1 from the half with the words: the two halves are not told apart`] : []),
    ...((marked as number) === 1 && (words as number) < 4.5 ? [`the words of the empty half stand ${words}:1 on its fill, under 4.5:1`] : []),
  ];

/** What is wrong with the rows of plans: a row that leaves an empty cell, and plans not of one width, as a last one alone must be as wide as the others. */
const planRowFaults =
  (numbers: Numbers): string[] =>
    [...rowFaults(numbers), ...(spread(numbers.widths as number[]) > 1 ? [`the plans are not of one width: ${list(numbers.widths as number[])}`] : [])];

const LOOK_314: Probe[] = [
  // Item 24: three groups of features-6 stood two and one, the third 526px wide with 574px of its row empty at 1280px, under the ten themes.
  {
    layout: 'features-6', width: 1280, issue: 314, title: 'the groups close around what the layout is given: no row leaves an empty cell at one of its ends', probe: rowsOf, faults: rowFaults,
    knownBad: { numbers: { items: 3, perRow: [2, 1], widths: [526, 526, 526], before: [0, 0], after: [0, 574] }, faults: 1 },
  },
  // Item 28: with three plans from 560px the third stood alone in a row of two, and with four from 880px the fourth under three, under the ten themes.
  ...([['default', 768], ['many', 1024]] as [FixtureWording, number][]).map(([size, width]): Probe => ({
    layout: 'pricing-9', width, size, issue: 314, title: 'a last plan alone under a full row stands in the middle of its row, as wide as the others', probe: rowsOf, faults: planRowFaults,
    knownBad: { numbers: size === 'default' ? { items: 3, perRow: [2, 1], widths: [347.5, 347.5, 347.5], before: [0, 0], after: [0, 359.5] } : { items: 4, perRow: [3, 1], widths: [304.5, 304.5, 304.5, 304.5], before: [0, 0], after: [0, 639.5] }, faults: 1 },
  })),
  // Item 21: the message of contact-8 wrapped alone onto a second line of a grid of four, with three cells empty beside it (837px of 1100px), under the ten themes.
  {
    layout: 'contact-8', width: 1280, issue: 314, title: 'the fields close around what the content asks for: no line of the row leaves a cell empty', probe: fieldLinesOf, faults: fieldLineFaults,
    knownBad: { numbers: { fields: 5, lines: 2, perLine: [4, 1], empty: [0, 837] }, faults: 1 },
  },
  /*
   * Item 20: a line broke before the digit of an example. location-9 broke the name of a place under Sunlit, Warm & Inviting and Nature &
   * Organic at 1280px (three places, three orphans), and under Luxury & Elegant every row of its hours broke into three lines, because the
   * cell of the hours had 43px for its words; location-10 broke a line of the address under Warm & Inviting and under Creative & Artistic.
   */
  {
    layout: 'location-9', width: 1280, issue: 314, title: 'no name, no line of the address and no row of the hours ends on a line of its own that holds a lone digit', probe: orphansOf, faults: orphanFaults,
    knownBad: [
      { theme: 'sunlit', numbers: { orphans: 3 }, faults: 1 },
      { theme: 'luxury', numbers: { orphans: 18 }, faults: 1 },
    ],
  },
  {
    layout: 'location-10', width: 1280, issue: 314, title: 'no line of the address ends on a line of its own that holds a lone digit', probe: orphansOf, faults: orphanFaults,
    knownBad: { theme: 'warm', numbers: { orphans: 1 }, faults: 1 },
  },
  // Item 37: with its slot empty, the two halves of hero-4 were one colour under the ten themes (1:1), and the split did not show.
  {
    layout: 'hero-4', width: 1280, sheet: true, issue: 314, title: 'with its photo slot empty, the half of the photo is a block of its own, and its words can be read on it', probe: halvesOf, faults: halfFaults,
    knownBad: { theme: 'sunlit', numbers: { marked: 1, split: 1, words: 4.96 }, faults: 1 },
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((number): Probe => {
    const layout = `header-${number}`;
    // What the reading gave on main under a theme: the fault where the theme's token was see-through and the header paints it; the numbers of the fault where it stood right, so that its known-bad is planted.
    const seen = PAINTING.includes(layout);
    return {
      layout, width: 1280, built: true, issue: 314, title: 'the bar that sticks hides the text that passes under it: its fill is opaque, or a blur stands behind it', probe: barOf, faults: barFaults,
      // Red on main under Sunlit, Warm & Inviting, Luxury & Elegant, Playful & Fun and Nature & Organic (alpha 0.9) and under Bold & Edgy and Creative & Artistic (0.85); held as they stood under the other three themes, and by header-3 and header-8 under all ten.
      knownBad: seen
        ? [{ theme: 'sunlit', numbers: { ...KNOWN_BAD_BAR, alpha: 0.9 }, faults: 1 }, { theme: 'bold', numbers: { ...KNOWN_BAD_BAR, alpha: 0.85 }, faults: 1 }]
        : { numbers: KNOWN_BAD_BAR, faults: 1 },
    };
  }),
];
PROBES.push(...LOOK_314);

/*
 * Issue #314, item 27 of #245: the quiet button (`.ui-btn-ghost`, whose side room is half a button's) stood 39px wide with a label of two
 * letters, and PR #289 gave cta-1 and cta-6 a least width of their own. On main (349d9a3) only three layouts draw that button: cta-1
 * and cta-6, 44px to 45.5px, and hero-9, whose two quiet buttons carry an arrow and stand 62.7px to 73.1px under the ten themes; no
 * other `.ui-btn` of the library is under 44px wide at 390px (artifacts/layout-holes/pictures.mjs, item 27b). So the least width is
 * given to the shared button (D.3), where no layout has to remember it, and held by ONE reading across the library: every button and
 * link of every layout, at 390px, is 44px in width and in height at least. The reading found three faults of the same rule on main,
 * each cured at its cause: the link of the logo in header-8, 32px square; the legal link "Terms" of every footer, 43px wide under
 * Luxury & Elegant; and the links to write of contact-1 and footer-1, 25px to 33px tall in a row of 44px. It stands in look.spec.ts,
 * as one test for each theme that visits every layout: a reading of one layout cannot hold the library.
 */

/**
 * Every button and link of the page that has a box as the page stands (a menu shut, a box closed): how many were read, the least
 * width of one and the least height of one. Runs in the page.
 */
export function targetSize(): Numbers {
  // What a shut box holds has a box of its own in a browser, and nobody can reach it until the box opens: the summary that opens it stays.
  const shut = (el: Element): boolean => {
    for (let p = el.parentElement; p; p = p.parentElement) if (p instanceof HTMLDetailsElement && !p.open && !el.closest('summary')) return true;
    return false;
  };
  const boxes = [...document.querySelectorAll('.ui-btn, a[href], button, summary')].filter((el) => !shut(el)).map((el) => el.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
  const round = (value: number): number => Math.round(value * 2) / 2;
  return { targets: boxes.length, narrowest: boxes.length > 0 ? round(Math.min(...boxes.map((box) => box.width))) : 0, shortest: boxes.length > 0 ? round(Math.min(...boxes.map((box) => box.height))) : 0 };
}

/** The buttons and links under the least size, each named by its tag, its classes and its words: for a report to quote. Runs in the page. */
export function narrowOnes(): string[] {
  return [...document.querySelectorAll('.ui-btn, a[href], button, summary')]
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.height > 0 && (box.width < 44 || box.height < 44))
    .map(({ el, box }) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.') || '-'} "${(el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(box.width * 10) / 10}x${Math.round(box.height * 10) / 10}`);
}

/** What is wrong with the targets of a page: one narrower than 44px, one shorter than 44px. A layout that draws no button and no link has nothing to hold: the reading of the library holds that it read many, not that each layout has one. */
export const targetFaults =
  ({ targets, narrowest, shortest }: Numbers): string[] => [
    ...((targets as number) > 0 && (narrowest as number) < 44 ? [`a button or a link is ${narrowest}px wide, under the least target of 44px (the narrowest of ${targets})`] : []),
    ...((targets as number) > 0 && (shortest as number) < 44 ? [`a button or a link is ${shortest}px tall, under the least target of 44px (the shortest of ${targets})`] : []),
  ];

/** What `targetSize` gave for header-8 on main before the fix, at 390px under Sunlit: the link of the logo alone, 32px square. */
export const KNOWN_BAD_TARGETS: Numbers = { targets: 9, narrowest: 32, shortest: 32 };

/**
 * Prepares the built page of a reading that needs one (issue #314): serves the project of the fixture with the layout of the
 * probe in the place of its type, under the theme, and opens it. Given by `look.spec.ts`, which loads the generator through Vite.
 */
export type Built = (page: Page, layout: string, theme: string) => Promise<void>;

/** What the reading of one probe gives on the page it names: the page of its layout on the gallery, at its width and with its wording; or its built page. */
export async function read(page: Page, probe: Probe, theme: string, built?: Built): Promise<Reading> {
  await page.setViewportSize({ width: probe.width, height: probe.height ?? 800 });
  if (probe.built) {
    await built!(page, probe.layout, theme);
    await page.evaluate(settle);
    // The page is scrolled until the heading of the contact section lies under the bar, and the page is given two frames to draw: the script of a header marks it as scrolled on the scroll event, which comes with the next frame.
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          const heading = document.querySelector('main > section:nth-of-type(3) h2')!;
          window.scrollTo({ top: heading.getBoundingClientRect().top + window.scrollY - 24, behavior: 'instant' });
          requestAnimationFrame(() =>
            // A header that changes its fill once the page has scrolled (header-4) draws that change as a transition: the reading waits until the transitions of the header have run, never a fixed time. An animation is not waited for: a drawer's may never start while its panel is shut.
            Promise.all(
              [...document.querySelectorAll('header')]
                .flatMap((one) => one.getAnimations({ subtree: true }))
                .filter((animation) => animation instanceof CSSTransition)
                .map((animation) => animation.finished.catch(() => undefined)),
            ).then(() => done()),
          );
        }),
    );
  } else {
    // The page of the wording the reading names, the default one otherwise; the page of the minimum when it names one or two items. Three
    // plans of pricing-6 with no period are read on the page of the minimum too, with its last plan written once more.
    const least = probe.items === 1 || probe.items === 2 || (probe.items === 3 && probe.layout === 'pricing-6');
    await page.goto(`http://site.test/${probe.layout}/${theme}/${probe.sheet ? `${probe.size ?? 'default'}-sheet` : least ? 'min' : (probe.size ?? 'default')}.html`);
    if (probe.items === 1) await page.evaluate(keepFirst, probe.layout);
    if (probe.layout === 'pricing-6' && probe.items === 3) await page.evaluate(writeAgain);
    await page.evaluate(settle);
  }
  const numbers = (await page.evaluate(probe.probe, probe.layout)) as Numbers;
  return { numbers, faults: probe.faults(numbers) };
}

/*
 * Issue #365: the Event planner (creative-events/2) redesigned five layouts in place: hero-10, process-5, gallery-8, pricing-7 and about-5. None of them
 * held a reading here before, so each reading below is given a known-bad that is planted: the numbers the reading gives for the fault it was
 * written to report. They stand last, so that they run after every reading that came before.
 */

/**
 * The photograph of hero-10 against its section and the first screen: whether one was found, whether the page is a phone,
 * how far an empty band stands over it, how far it stands from the left edge of the page, what share of the first screen it
 * takes, whether it runs under the words, whether the label stands on it, and whether the label is filled with the highlight
 * colour as the page draws it. Runs in the page.
 */
export function photoAtTheEdge(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const phone = window.innerWidth < 880 ? 1 : 0;
  const photo = root.querySelector('.s-hero-10-media img');
  // The line a theme itself draws at the top of a band, which is let through where the room over the photograph is read.
  const border = parseFloat(getComputedStyle(root).borderTopWidth);
  if (!photo) return { missing: 1, phone, above: 0, border, left: 0, share: 0, under: 0, label: 0, marked: 0 };
  const section = root.getBoundingClientRect();
  const box = photo.getBoundingClientRect();
  const words = root.querySelector('.s-hero-10-words')!.getBoundingClientRect();
  const label = root.querySelector('.s-hero-10-label');
  const mark = label?.getBoundingClientRect();
  // The highlight as the page draws it, read on an element of the page's own that is filled with the role.
  const probe = document.createElement('span');
  probe.style.background = 'var(--highlight)';
  root.appendChild(probe);
  const highlight = getComputedStyle(probe).backgroundColor;
  probe.remove();
  // The words stand beside the photograph on a wide page and under it on a phone: the photograph runs under them only where the two share a line.
  const sharesALine = box.bottom > words.top + 1;
  return {
    missing: 0,
    phone,
    above: round(box.top - section.top),
    border,
    left: round(box.left - section.left),
    share: Math.round((box.height / window.innerHeight) * 100),
    under: sharesALine && box.right > words.left + 1 ? 1 : 0,
    label: mark && mark.left >= box.left - 0.5 && mark.right <= box.right + 0.5 && mark.top >= box.top - 0.5 && mark.bottom <= box.bottom + 0.5 ? 1 : 0,
    marked: label && getComputedStyle(label).backgroundColor === highlight ? 1 : 0,
  };
}

/**
 * What is wrong with the photograph of hero-10: none found, an empty band over it beyond the line the theme draws at the edge
 * of a band (issue #304), room at the left edge, more than half of a phone's first screen, under the words it shares a line
 * with, a label off it or not in the highlight colour.
 */
const edgeFaults =
  ({ missing, phone, above, border, left, share, under, label, marked }: Numbers): string[] => [
    ...((missing as number) === 1 ? ['no photograph was found in the hero (0 read)'] : []),
    ...((above as number) - (border as number) > 1 ? [`an empty band of the section stands ${above}px over the photograph, where the theme's own line is ${border}px`] : []),
    ...((left as number) > 1 ? [`the photograph stands ${left}px from the left edge of the page`] : []),
    ...((phone as number) === 1 && (share as number) > 50 ? [`the photograph takes ${share}% of the first screen on a phone, more than half`] : []),
    ...((under as number) === 1 ? [`the photograph runs under the words (${under} read, where 0 is right)`] : []),
    ...((label as number) === 0 ? [`the label stands off the photograph (${label} found on it of 1)`] : []),
    ...((marked as number) === 0 ? [`the label is not filled with the highlight colour (${marked} of 1)`] : []),
  ];

/**
 * The rows of the ledger of process-5: whether a rule opens it, how many steps there are, where each hour starts, how
 * many lines each takes, whether each is set in tabular figures, where each title starts, whether each hour stands on the
 * line of the words of its title, and whether each is larger than them. An hour or a title that is not there is read as
 * -1, never as a number that is not one. Runs in the page.
 */
export function hoursLedgerOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const list = root.querySelector('.s-process-5-rows');
  const rows = [...root.querySelectorAll('.s-process-5-step')];
  const read = rows.map((row) => {
    const when = row.querySelector('.s-process-5-when');
    const title = row.querySelector('.s-process-5-title');
    if (!when || !title) return { left: -1, lines: 0, tabular: 0, title: -1, together: 0, larger: 0 };
    const range = document.createRange();
    range.selectNodeContents(when);
    // One line for each place a character begins its height at.
    const tops = new Set([...range.getClientRects()].filter((one) => one.width > 0).map((one) => Math.round(one.top)));
    const hour = when.getBoundingClientRect();
    const words = title.getBoundingClientRect();
    const oneLine = Math.min(hour.bottom, words.bottom) - Math.max(hour.top, words.top) > Math.min(hour.height, words.height) / 2;
    const larger = parseFloat(getComputedStyle(when).fontSize) > parseFloat(getComputedStyle(title).fontSize);
    return { left: round(hour.left), lines: tops.size, tabular: getComputedStyle(when).fontVariantNumeric.includes('tabular-nums') ? 1 : 0, title: round(words.left), together: oneLine ? 1 : 0, larger: larger ? 1 : 0 };
  });
  return {
    rule: list ? parseFloat(getComputedStyle(list).borderTopWidth) : 0,
    steps: rows.length,
    lefts: read.map((one) => one.left),
    lines: read.map((one) => one.lines),
    tabular: read.map((one) => one.tabular),
    titles: read.map((one) => one.title),
    together: read.map((one) => one.together),
    larger: read.map((one) => one.larger),
  };
}

/** What is wrong with the ledger: no rule over it, no step, hours or titles that do not start at one place, an hour on more than one line or not in tabular figures, an hour off the line of its title's words or no larger than them. */
const hoursLedgerFaults =
  ({ rule, steps, lefts, lines, tabular, titles, together, larger }: Numbers): string[] => {
    if ((steps as number) === 0) return ['no step was found in the layout (0 read)'];
    const wrong: string[] = [];
    if ((rule as number) < 1) wrong.push(`no rule stands over the ledger: its line is ${rule}px wide`);
    if (spread(lefts as number[]) > 1) wrong.push(`the hours do not start at one place: ${list(lefts as number[])}`);
    if (spread(titles as number[]) > 1) wrong.push(`the titles do not start at one place: ${list(titles as number[])}`);
    (lines as number[]).forEach((count, at) => { if (count !== 1) wrong.push(`the hour of step ${at + 1} takes ${count} lines`); });
    (tabular as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the hour of step ${at + 1} is not set in tabular figures`); });
    (together as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the hour of step ${at + 1} does not stand on the line of the words of its title`); });
    (larger as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the hour of step ${at + 1} is no larger than the words of its title (1 is larger, ${one} read)`); });
    return wrong;
  };

/**
 * The plates of gallery-8 by row: how many plates and rows there are, how far the photographs of a row are apart in height,
 * how far each row ends short of its right edge, how many captions there are, and how many stand under a rule and with
 * the number of their plate. Runs in the page.
 */
export function platesOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const rows = [...root.querySelectorAll('.s-gallery-8-pair')];
  const heights: number[] = [];
  const ends: number[] = [];
  for (const row of rows) {
    const photos = [...row.querySelectorAll('.s-gallery-8-plate img')].map((one) => one.getBoundingClientRect());
    heights.push(photos.length > 0 ? round(Math.max(...photos.map((one) => one.height)) - Math.min(...photos.map((one) => one.height))) : 0);
    ends.push(photos.length > 0 ? round(row.getBoundingClientRect().right - Math.max(...photos.map((one) => one.right))) : 0);
  }
  const captions = [...root.querySelectorAll('.s-gallery-8-caption')];
  return {
    plates: root.querySelectorAll('.s-gallery-8-plate').length,
    rows: rows.length,
    heights,
    ends,
    captions: captions.length,
    ruled: captions.filter((one) => parseFloat(getComputedStyle(one).borderTopWidth) > 0).length,
    numbered: captions.filter((one) => one.querySelector('.s-gallery-8-number') !== null).length,
  };
}

/** What is wrong with the plates: none found, photographs of one row apart in height, a row that ends short, a caption with no rule or with no number. */
const plateFaults =
  ({ plates, heights, ends, captions, ruled, numbered }: Numbers): string[] => [
    ...((plates as number) === 0 ? ['no plate was found in the layout (0 read)'] : []),
    ...(heights as number[]).flatMap((gap, at) => (gap > 1 ? [`the photographs of row ${at + 1} stand ${gap}px apart in height`] : [])),
    ...(ends as number[]).flatMap((room, at) => (room > 1 ? [`row ${at + 1} ends ${room}px short of its right edge`] : [])),
    ...((ruled as number) < (captions as number) ? [`${Number(captions) - Number(ruled)} of ${captions} captions stand with no rule above them`] : []),
    ...((numbered as number) < (captions as number) ? [`${Number(captions) - Number(numbered)} of ${captions} captions stand with no number`] : []),
  ];

/**
 * The rows of the fee ledger of pricing-7: how many there are, whether the page is wide (760px and over), where each name
 * and each line starts, how many lines each price takes, whether each is set in tabular figures, and where each button
 * ends, each from the left edge of the list. A thing that is not there is read as -1, never as a number that is not one.
 * Runs in the page.
 */
export function feeRowsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const list = root.querySelector('.s-pricing-7-list')!.getBoundingClientRect().left;
  const rows = [...root.querySelectorAll('.s-pricing-7-row')].map((row) => {
    const name = row.querySelector('.s-pricing-7-name');
    const text = row.querySelector('.s-pricing-7-text');
    const amount = row.querySelector('.s-pricing-7-amount');
    const button = row.querySelector('.ui-btn');
    let lines = 0;
    if (amount) {
      const range = document.createRange();
      range.selectNodeContents(amount);
      lines = new Set([...range.getClientRects()].filter((one) => one.width > 0).map((one) => Math.round(one.top))).size;
    }
    return {
      name: name ? round(name.getBoundingClientRect().left - list) : -1,
      text: text ? round(text.getBoundingClientRect().left - list) : -1,
      lines,
      tabular: amount ? (getComputedStyle(amount).fontVariantNumeric.includes('tabular-nums') ? 1 : 0) : 1,
      end: button ? round(button.getBoundingClientRect().right - list) : -1,
    };
  });
  return { rows: rows.length, wide: window.innerWidth >= 760 ? 1 : 0, names: rows.map((one) => one.name), texts: rows.map((one) => one.text), lines: rows.map((one) => one.lines), tabular: rows.map((one) => one.tabular), ends: rows.map((one) => one.end) };
}

/** What is wrong with the fee ledger: no row, names or lines that do not start at one place, a price on more than one line or not in tabular figures, and on a wide page buttons that do not end at one place. */
const feeFaults =
  ({ rows, wide, names, texts, lines, tabular, ends }: Numbers): string[] => {
    if ((rows as number) === 0) return ['no row was found in the layout (0 read)'];
    const wrong: string[] = [];
    if (spread(names as number[]) > 1) wrong.push(`the names of the rows do not start at one place: ${list(names as number[])}`);
    const textLefts = (texts as number[]).filter((one) => one >= 0);
    if (textLefts.length > 1 && spread(textLefts) > 1) wrong.push(`the lines of the plans do not start at one place: ${list(textLefts)}`);
    (lines as number[]).forEach((count, at) => { if (count !== 1) wrong.push(`the price of row ${at + 1} takes ${count} lines`); });
    (tabular as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the price of row ${at + 1} is not set in tabular figures`); });
    const buttonEnds = (ends as number[]).filter((one) => one >= 0);
    if ((wide as number) === 1 && buttonEnds.length > 1 && spread(buttonEnds) > 1) wrong.push(`the buttons of the rows do not end at one place: ${list(buttonEnds)}`);
    return wrong;
  };

/**
 * The steps of the numbered line of about-5: how many there are, whether the line is drawn, where each number and each
 * title starts, how many digits each number is written with, whether each is set in tabular figures, and whether each
 * number stands on the line of its title. A thing that is not there is read as -1, never as a number that is not one.
 * Runs in the page.
 */
export function stepsOnALineOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const round = (value: number): number => Math.round(value * 2) / 2;
  const line = root.querySelector('.s-about-5-line');
  const rows = [...root.querySelectorAll('.s-about-5-line > .s-about-5-step')];
  const read = rows.map((row) => {
    const number = row.querySelector('.s-about-5-number');
    const title = row.querySelector('.s-about-5-title');
    if (!number || !title) return { left: -1, digits: 0, tabular: 0, title: -1, together: 0 };
    const one = number.getBoundingClientRect();
    const words = title.getBoundingClientRect();
    const oneLine = Math.min(one.bottom, words.bottom) - Math.max(one.top, words.top) > Math.min(one.height, words.height) / 2;
    return { left: round(one.left), digits: (number.textContent ?? '').trim().length, tabular: getComputedStyle(number).fontVariantNumeric.includes('tabular-nums') ? 1 : 0, title: round(words.left), together: oneLine ? 1 : 0 };
  });
  return {
    steps: rows.length,
    line: line ? (parseFloat(getComputedStyle(line).borderInlineStartWidth) > 0 ? 1 : 0) : 0,
    numbers: read.map((one) => one.left),
    digits: read.map((one) => one.digits),
    tabular: read.map((one) => one.tabular),
    titles: read.map((one) => one.title),
    together: read.map((one) => one.together),
  };
}

/** What is wrong with the numbered line: no step or no line, numbers or titles that do not start at one place, a number not written with two digits or not in tabular figures, a number off the line of its title. */
const onALineFaults =
  ({ steps, line, numbers, digits, tabular, titles, together }: Numbers): string[] => {
    if ((steps as number) === 0) return ['no step was found on the line (0 read)'];
    const wrong: string[] = [];
    if ((line as number) !== 1) wrong.push('the steps do not stand down a line: no line is drawn');
    if (spread(numbers as number[]) > 1) wrong.push(`the numbers do not start at one place: ${list(numbers as number[])}`);
    if (spread(titles as number[]) > 1) wrong.push(`the titles do not start at one place: ${list(titles as number[])}`);
    (digits as number[]).forEach((count, at) => { if (count !== 2) wrong.push(`the number of step ${at + 1} is written with ${count} digits, not two`); });
    (tabular as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the number of step ${at + 1} is not set in tabular figures`); });
    (together as number[]).forEach((one, at) => { if (one !== 1) wrong.push(`the number of step ${at + 1} does not stand on the line of the words of its title`); });
    return wrong;
  };

/** What each reading of issue #365 gives for the fault it was written to report: planted, as none of the five layouts held a reading before. */
const KNOWN_BAD_365 = {
  edge: { numbers: { missing: 0, phone: 1, above: 48, border: 0, left: 24, share: 62, under: 0, label: 0, marked: 0 }, faults: 5 },
  edgeWide: { numbers: { missing: 0, phone: 0, above: 48, border: 0, left: 24, share: 60, under: 0, label: 0, marked: 0 }, faults: 4 },
  crop: { numbers: { photos: 1, off: [62] }, faults: 1 },
  // What the first picture of round 1 showed at 1280px: no rule over the ledger, and each hour on two lines, its words off its line.
  ledger: { numbers: { rule: 0, steps: 3, lefts: [60, 60, 60], lines: [2, 2, 2], tabular: [1, 1, 1], titles: [264, 264, 264], together: [0, 0, 0], larger: [1, 1, 1] }, faults: 7 },
  // What main drew: three cards of different heights in one row, their captions with no rule and no number.
  plates: { numbers: { plates: 3, rows: 1, heights: [40], ends: [0], captions: 3, ruled: 0, numbered: 0 }, faults: 3 },
  fees: { numbers: { rows: 3, wide: 1, names: [60, 60, 260], texts: [60, 60, 60], lines: [1, 2, 1], tabular: [1, 1, 1], ends: [1100, 900, 1100] }, faults: 3 },
  feesPhone: { numbers: { rows: 3, wide: 0, names: [16, 16, 180], texts: [16, 16, 16], lines: [1, 2, 1], tabular: [1, 1, 1], ends: [150, 230, 150] }, faults: 2 },
  onALine: { numbers: { steps: 3, line: 1, numbers: [60, 76, 60], digits: [2, 1, 2], tabular: [1, 0, 1], titles: [100, 100, 140], together: [1, 1, 0] }, faults: 5 },
};

const LOOK_365: Probe[] = [
  ...[390, 1280].map((width): Probe => ({
    layout: 'hero-10', width, issue: 365, title: 'the photograph opens the hero at its left edge, takes no more than half of a phone\u2019s first screen, never runs under the words, and the label stands on it in the highlight colour', probe: photoAtTheEdge, faults: edgeFaults,
    knownBad: width === 390 ? KNOWN_BAD_365.edge : KNOWN_BAD_365.edgeWide,
  })),
  ...[390, 1280].map((width): Probe => ({
    layout: 'hero-10', width, issue: 365, title: 'the photograph fills the box of its slot, so the crop reaches the photo', probe: cropOf, faults: cropFaults, knownBad: KNOWN_BAD_365.crop,
  })),
  ...[390, 1280].map((width): Probe => ({
    layout: 'process-5', width, issue: 365, title: 'a rule opens the ledger, and each hour starts at one place, on one line, in tabular figures, larger than its title and on the line of its words', probe: hoursLedgerOf, faults: hoursLedgerFaults, knownBad: KNOWN_BAD_365.ledger,
  })),
  {
    layout: 'gallery-8', width: 1280, issue: 365, title: 'the plates of a row are of one height and close on the right edge, and every caption stands under a rule with the number of its plate', probe: platesOf, faults: plateFaults, knownBad: KNOWN_BAD_365.plates,
  },
  ...[390, 1280].map((width): Probe => ({
    layout: 'pricing-7', width, issue: 365, title: 'the names and the lines of the fee ledger start at one place, each price is on one line in tabular figures, and on a wide page the buttons end at one place', probe: feeRowsOf, faults: feeFaults,
    knownBad: width === 390 ? KNOWN_BAD_365.feesPhone : KNOWN_BAD_365.fees,
  })),
  ...[390, 1280].map((width): Probe => ({
    layout: 'about-5', width, issue: 365, title: 'the steps stand down a line, their numbers of two digits in tabular figures at one place, on the line of the words of their titles', probe: stepsOnALineOf, faults: onALineFaults, knownBad: KNOWN_BAD_365.onALine,
  })),
];
PROBES.push(...LOOK_365);

/**
 * Issue #362, the redesign of the law office (professional/2): the readings of the layouts it changed in place, and of the hero it
 * uses. Each is given first the numbers of its fault, and must report it; then the page as it is must stand right, under the ten themes.
 */

/**
 * The first screen of a phone, on the BUILT page, at the top of the page: where the headline of the hero ends, where its first button ends, how many
 * pixels of its photograph stand inside the screen, and the height of the screen. Runs in the page.
 */
export function phoneScreenOf(layout: string): Numbers {
  window.scrollTo(0, 0);
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const half = (value: number): number => Math.round(value * 2) / 2;
  const found = [root.querySelector('h1'), root.querySelector('.ui-btn'), root.querySelector('.ui-photo')];
  const [headline, button, photo] = found.map((element) => (element ? element.getBoundingClientRect() : null));
  const screen = window.innerHeight;
  const shown = photo ? Math.max(0, Math.min(photo.bottom, screen) - Math.max(photo.top, 0)) : 0;
  return {
    screen,
    read: found.filter((element) => element !== null).length,
    headline: headline ? half(headline.bottom) : 0,
    button: button ? half(button.bottom) : 0,
    photo: half(shown),
  };
}

/** What is wrong with the first screen of a phone: something not read; the headline or the first button under the foot of the screen; a photograph that takes more than half of it. */
const phoneScreenFaults =
  ({ screen, read, headline, button, photo }: Numbers): string[] => [
    ...((read as number) !== 3 ? [`the headline, the first button or the photograph was not found (${read} of 3 read)`] : []),
    ...((headline as number) > (screen as number) ? [`the headline ends at ${headline}px, under the foot of the first screen (${screen}px)`] : []),
    ...((button as number) > (screen as number) ? [`the first button ends at ${button}px, under the foot of the first screen (${screen}px)`] : []),
    ...((photo as number) > (screen as number) / 2 ? [`the photograph takes ${photo}px of the first screen (${screen}px), more than half of it`] : []),
  ];

/** The people of about-2 by row: how many rows, how many on each, and the height at which each name begins under its portrait, in the order of the page. Runs in the page. */
export function nameHeightsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const half = (value: number): number => Math.round(value * 2) / 2;
  const people = [...root.querySelectorAll('.s-about-2-person')].map((person) => ({ top: half(person.getBoundingClientRect().top), name: half(person.querySelector('.s-about-2-name')!.getBoundingClientRect().top) }));
  // From the top: a person stands on the row before them when their tops are one.
  const rows: { top: number; name: number }[][] = [];
  for (const person of people) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.top - person.top) <= 1) row.push(person);
    else rows.push([person]);
  }
  return { rows: rows.length, perRow: rows.map((row) => row.length), names: rows.flat().map((one) => one.name) };
}

/** What is wrong with the names of a row of about-2: a name that begins at another height than the others of its row, because its portrait is not as tall as theirs. */
const nameHeightFaults =
  ({ rows, perRow, names }: Numbers): string[] => {
    const wrong: string[] = (rows as number) === 0 ? ['no person was found (0 read)'] : [];
    let from = 0;
    (perRow as number[]).forEach((count, at) => {
      const heights = (names as number[]).slice(from, from + count);
      from += count;
      if (heights.length > 1 && spread(heights) > 1) wrong.push(`in row ${at + 1} the names do not begin at one height: they spread ${spread(heights)}px`);
    });
    return wrong;
  };

/** The large cell of offers-7 at a wide page: whether its words stand beside its photograph, and the size of its price beside the largest price of the small cells. Runs in the page. */
export function leadOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const half = (value: number): number => Math.round(value * 2) / 2;
  const photo = root.querySelector('.s-offers-7-photo-large');
  const body = root.querySelector('.s-offers-7-lead-body');
  if (!photo || !body) return { read: 0, beside: 0, large: 0, small: 0 };
  const picture = photo.getBoundingClientRect();
  const words = body.getBoundingClientRect();
  const beside = words.left >= picture.right + 1 && words.bottom > picture.top + 1 && words.top < picture.bottom - 1 ? 1 : 0;
  const size = (element: Element | null): number => (element ? half(parseFloat(getComputedStyle(element).fontSize) * 10) / 10 : 0);
  return { read: 2, beside, large: size(root.querySelector('.s-offers-7-price-large')), small: Math.max(0, ...[...root.querySelectorAll('.s-offers-7-price:not(.s-offers-7-price-large)')].map(size)) };
}

/** What is wrong with the large cell of offers-7: nothing read; its words under its photograph on a wide page; its price no larger than the prices of the small cells. */
const leadFaults =
  ({ read, beside, large, small }: Numbers): string[] => [
    ...((read as number) !== 2 ? [`the photograph or the words of the large cell were not found (${read} of 2 read)`] : []),
    ...((read as number) === 2 && (beside as number) === 0 ? ['the words of the large cell stand under its photograph: beside reads 0, where 1 is beside'] : []),
    ...((read as number) === 2 && (large as number) <= (small as number) ? [`the price of the large cell is ${large}px, and a price of the small cells ${small}px`] : []),
  ];

/**
 * The ledger of process-5: the rule over its first step, and the size of each numeral beside the size of its title. Since issue #365 the
 * numeral of a row is its hour, in the cell of the hours (`.s-process-5-when`), or the number of its step where its title begins with no hour.
 * Runs in the page.
 */
export function numeralsOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  const rows = root.querySelector('.s-process-5-rows')!;
  const steps = [...root.querySelectorAll('.s-process-5-step')];
  return {
    rule: parseFloat(getComputedStyle(rows).borderTopWidth),
    numbers: steps.map((step) => parseFloat(getComputedStyle(step.querySelector('.s-process-5-when')!).fontSize)),
    titles: steps.map((step) => parseFloat(getComputedStyle(step.querySelector('.s-process-5-title')!).fontSize)),
  };
}

/** What is wrong with the ledger: no rule over the first step; a numeral no larger than the title of its step. */
const numeralFaults =
  ({ rule, numbers, titles }: Numbers): string[] => [
    ...((rule as number) < 1 ? [`no rule stands over the first step: its line is ${rule}px wide`] : []),
    ...((numbers as number[]).flatMap((size, at) => (size <= (titles as number[])[at]! ? [`the numeral of step ${at + 1} is ${size}px, and its title ${(titles as number[])[at]!}px`] : []))),
  ];

/** The list of features-2: how many columns the browser lays out, which is none (0): each thing is a row. Runs in the page. */
export function rowListOf(layout: string): Numbers {
  const list = document.querySelector(`[class^="s-${layout} "] .s-features-2-list`);
  if (!list) return { columns: 0, drawn: 0 };
  const count = parseInt(getComputedStyle(list).columnCount, 10);
  return { columns: Number.isNaN(count) ? 0 : count, drawn: 1 };
}

/** What is wrong with the list of features-2: set in columns, where a thing is split between two. */
const rowListFaults =
  ({ columns, drawn }: Numbers): string[] =>
    (drawn as number) === 1 && (columns as number) > 0 ? [`the list is set in ${columns} columns, and each thing to bring is a row`] : [];

/** The questions of faq-6 on a wide page: whether each answer stands beside its question, or under it. Runs in the page. */
export function answersOf(layout: string): Numbers {
  const root = document.querySelector(`[class^="s-${layout} "]`)!;
  return {
    items: [...root.querySelectorAll('.s-faq-6-item')].map((item) => {
      const question = item.querySelector('.s-faq-6-question')!.getBoundingClientRect();
      const answer = item.querySelector('.s-faq-6-answer')!.getBoundingClientRect();
      return answer.left >= question.right && answer.top < question.bottom ? 1 : 0;
    }),
  };
}

/** What is wrong with the answers of faq-6 on a wide page: one that stands under its question. */
const answerFaults =
  ({ items }: Numbers): string[] => [
    ...((items as number[]).length === 0 ? ['no question was found (0 read)'] : []),
    ...((items as number[]).flatMap((beside, at) => (beside === 0 ? [`the answer of question ${at + 1} stands under its question`] : []))),
  ];

/** The announcement of header-9: how tall it is. Runs in the page. */
export function lineOf(layout: string): Numbers {
  const line = document.querySelector(`[class^="s-${layout} "] .s-header-9-announcement`);
  return line ? { height: Math.round(line.getBoundingClientRect().height * 2) / 2, size: parseFloat(getComputedStyle(line).fontSize) } : { height: 0, size: 0 };
}

/** What is wrong with the announcement of header-9: a bar taller than a thin line. */
const lineFaults =
  ({ height, size }: Numbers): string[] =>
    (size as number) > 0 && (height as number) > 48 ? [`the announcement stands ${height}px tall, where a thin line is at most 48px`] : [];

/** Planted: what `phoneScreenOf` gives for a hero whose photograph opens the page and pushes its first button under the foot of the screen. */
const KNOWN_BAD_362_SCREEN: Numbers = { screen: 844, read: 3, headline: 300, button: 870, photo: 460 };
/** Planted: what `rowsOf` gives for a row of two with the third alone at its start, at 1280px and at 390px. */
const KNOWN_BAD_362_ROWS: Record<number, Numbers> = { 1280: { items: 3, perRow: [2, 1], widths: [360, 360, 360], before: [0, 0], after: [0, 380] }, 390: { items: 3, perRow: [2, 1], widths: [169.5, 169.5, 169.5], before: [0, 0], after: [0, 180.5] } };
/** Planted: what `rowsOf` gives for the small cells of offers-7 with five cells left in rows of three and two. */
const KNOWN_BAD_362_CELLS: Numbers = { items: 5, perRow: [3, 2], widths: [340, 340, 340, 340, 340], before: [0, 0], after: [0, 362] };
/** Planted: what `nameHeightsOf` gives for a row whose portraits are not as tall as one another. */
const KNOWN_BAD_362_NAMES: Numbers = { rows: 1, perRow: [3], names: [760, 820, 760] };
/** Planted: what `leadOf` gives for a large cell whose words stand under its photograph and whose price is no larger than the others. */
const KNOWN_BAD_362_LEAD: Numbers = { read: 2, beside: 0, large: 18, small: 28.8 };
/** Planted: what `numeralsOf` gives for a ledger with no rule over it and numerals no larger than their titles. */
const KNOWN_BAD_362_NUMERALS: Numbers = { rule: 0, numbers: [18, 18, 18], titles: [18, 18, 18] };
/** Planted: what `rowListOf` gives for a list set in two columns. */
const KNOWN_BAD_362_LIST: Numbers = { columns: 2, drawn: 1 };
/** Planted: what `answersOf` gives for a page where the second answer stands under its question. */
const KNOWN_BAD_362_ANSWERS: Numbers = { items: [1, 0, 1] };
/** Planted: what `lineOf` gives for an announcement the height of a bar. */
const KNOWN_BAD_362_LINE: Numbers = { height: 64, size: 16 };

const LOOK_362: Probe[] = [
  {
    layout: 'hero-4', width: 390, height: 844, built: true, issue: 362, title: 'on a phone, the headline and the first button stand inside the first screen, and the photograph takes at most half of it', probe: phoneScreenOf, faults: phoneScreenFaults,
    knownBad: { numbers: KNOWN_BAD_362_SCREEN, faults: 2 },
  },
  ...[1280, 390].map((width): Probe => ({
    layout: 'about-2', width, issue: 362, title: 'the people close around what the layout is given: no row leaves an empty cell at one of its ends', probe: rowsOf, faults: rowFaults,
    knownBad: { numbers: KNOWN_BAD_362_ROWS[width]!, faults: 1 },
  })),
  ...[1280, 390].map((width): Probe => ({
    layout: 'about-2', width, issue: 362, title: 'the names of a row begin at one height under their portraits', probe: nameHeightsOf, faults: nameHeightFaults,
    knownBad: { numbers: KNOWN_BAD_362_NAMES, faults: 1 },
  })),
  {
    layout: 'offers-7', width: 1280, issue: 362, title: 'the words of the large cell stand beside its photograph, and its price is the largest on the page', probe: leadOf, faults: leadFaults,
    knownBad: { numbers: KNOWN_BAD_362_LEAD, faults: 2 },
  },
  ...(['default', 'many'] as const).map((size): Probe => ({
    layout: 'offers-7', width: 1280, size, issue: 362, title: 'the small cells close around what the layout is given: no row leaves an empty cell at one of its ends', probe: rowsOf, faults: rowFaults,
    knownBad: { numbers: KNOWN_BAD_362_CELLS, faults: 1 },
  })),
  ...[1280, 390].map((width): Probe => ({
    layout: 'process-5', width, issue: 362, title: 'a rule stands over the ledger, and each numeral is larger than the title of its step', probe: numeralsOf, faults: numeralFaults,
    knownBad: { numbers: KNOWN_BAD_362_NUMERALS, faults: 4 },
  })),
  ...[1280, 390].map((width): Probe => ({
    layout: 'features-2', width, issue: 362, title: 'the list is never set in columns: each thing to bring is a row', probe: rowListOf, faults: rowListFaults,
    knownBad: { numbers: KNOWN_BAD_362_LIST, faults: 1 },
  })),
  {
    layout: 'faq-6', width: 1280, issue: 362, title: 'each answer stands beside its question on a wide page', probe: answersOf, faults: answerFaults,
    knownBad: { numbers: KNOWN_BAD_362_ANSWERS, faults: 1 },
  },
  {
    layout: 'header-9', width: 1280, issue: 362, title: 'the announcement is a thin line, never a bar', probe: lineOf, faults: lineFaults,
    knownBad: { numbers: KNOWN_BAD_362_LINE, faults: 1 },
  },
];
PROBES.push(...LOOK_362);
