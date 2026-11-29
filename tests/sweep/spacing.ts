/**
 * The spacing of a page, read from its boxes (issue #235, decision D). A number, not a feeling: what is empty on a
 * page is measured, and the sweep holds a page to three numbers.
 *
 * Three readings. `spacingReadings` runs in the page, so it stands alone and names nothing from this file, and
 * `spacingFaults` reads what it gave:
 *
 * 1. `underHeader`: from the bottom of the header to the top of the first thing drawn in the first section.
 * 2. `emptiest`: the tallest empty area inside a section, read column by column. The columns are the runs of width
 *    that the things drawn cover, parted by a gap wider than a word. In each, the empty stretches are measured between
 *    the things drawn in it, from the section's own top and bottom (inside its padding, which is the rhythm of the kit
 *    and not a hole) to the first and the last of them, and between one and the next. So a column that ends long before
 *    the one beside it is read as the void it is, where a reading of whole rows would see nothing: the row is filled
 *    by the other column. And the room a short line of words leaves free at the right of its column is no area, for
 *    the line itself is drawn in that column.
 * 3. `afterHeading`: the blank under a heading of a section, before the next thing drawn in that section after it.
 *    When nothing follows the heading, the blank runs to the end of the section, its padding included.
 *
 * A thing drawn is an element that holds words, or an image, a control, a button, a line or an icon, or a box with a
 * fill or a line of its own, and that takes room on the page. The section itself is left out.
 */

/** What a page gave, in pixels from the top of the window, the page being at its top. */
export interface SpacingReading {
  /** The width of the window the page was read in. */
  width: number;
  /** From the bottom of the header to the top of the first thing drawn in the first section. */
  underHeader: number;
  /** The tallest empty area inside a section: how tall, in which section, and from how far down. */
  emptiest: { section: string; height: number; top: number };
  /** The most blank under a heading of a section, and the section it is in. */
  afterHeading: { section: string; height: number };
}

/** What is drawn without words: an image, a control, a button, a line, an icon, and the placeholder of a photo slot. It is written again inside `spacingReadings`, which stands alone in the page. */

/** The three readings of a page. Runs in the page, at the top of it, and stands alone. */
export function spacingReadings(): SpacingReading {
  const drawnWithoutWords = 'img, input, select, textarea, button, hr, svg, video, canvas, iframe, [role="img"]';
  /** Whether an element takes room on the page and nothing above it hides it. */
  const seen = (el: Element): boolean => {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return false;
    for (let at: Element | null = el; at && at !== document.documentElement; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.display === 'none' || style.visibility === 'hidden' || at.hasAttribute('hidden')) return false;
    }
    return true;
  };
  /** Everything drawn in an element, in the order of the document: the element itself is left out, for a section's own fill would cover every hole in it. */
  const thingsIn = (root: Element): Element[] => {
    const out: Element[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    for (let el = walker.nextNode() as Element | null; el; el = walker.nextNode() as Element | null) {
      const words = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue!.trim() !== '');
      if (words || el.matches(drawnWithoutWords)) {
        if (seen(el)) out.push(el);
        continue;
      }
      // A box with a fill or a line of its own is drawn too: a row of a list with a rule under it is not a hole in the part its short words leave free.
      if (!seen(el)) continue;
      const style = getComputedStyle(el);
      const seeThrough = (colour: string): boolean => colour === '' || /rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(colour);
      const filled = !seeThrough(style.backgroundColor) || style.backgroundImage !== 'none';
      const lined = ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(style.getPropertyValue('border-' + side.toLowerCase() + '-width')) > 0 && style.getPropertyValue('border-' + side.toLowerCase() + '-style') !== 'none' && !seeThrough(style.getPropertyValue('border-' + side.toLowerCase() + '-color')));
      if (filled || lined) out.push(el);
    }
    return out;
  };
  /** The columns of a section, as the things drawn in it stand side by side: runs of width that things cover, parted by a gap wider than a word. */
  const columnsOf = (boxes: DOMRect[]): { left: number; right: number }[] => {
    const out: { left: number; right: number }[] = [];
    for (const [left, right] of boxes.map((box) => [box.left, box.right] as const).sort((one, other) => one[0] - other[0])) {
      const last = out.at(-1);
      if (last && left - last.right <= 24) last.right = Math.max(last.right, right);
      else out.push({ left, right });
    }
    return out;
  };
  /**
   * The tallest empty area of a section: in each column, the empty stretches between the things drawn in it, from the
   * section's own top and bottom (inside its padding, which is the rhythm of the kit and not a hole) to the first and
   * the last of them, and between one and the next. A thing is drawn in a column when more than half of it stands in
   * the column.
   */
  const emptiestIn = (section: Element, things: Element[]): { height: number; top: number } => {
    const style = getComputedStyle(section);
    const rect = section.getBoundingClientRect();
    const top = rect.top + parseFloat(style.paddingTop);
    const bottom = rect.bottom - parseFloat(style.paddingBottom);
    const boxes = things.map((el) => el.getBoundingClientRect());
    let worst = { height: 0, top };
    for (const column of columnsOf(boxes)) {
      const spans = boxes.filter((box) => Math.min(box.right, column.right) - Math.max(box.left, column.left) > (box.right - box.left) / 2).map((box) => [box.top, box.bottom] as const).sort((one, other) => one[0] - other[0]);
      let reach = top;
      for (const [from, to] of spans) {
        if (from - reach > worst.height) worst = { height: from - reach, top: reach };
        reach = Math.max(reach, to);
      }
      if (bottom - reach > worst.height) worst = { height: bottom - reach, top: reach };
    }
    return worst;
  };
  /** The blank under one heading of a section: before the next thing drawn in the section after it, or to the end of the section. */
  const blankUnder = (heading: Element, section: Element, things: Element[]): number => {
    const bottom = heading.getBoundingClientRect().bottom;
    const after = things.find((el) => heading.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (!after) return section.getBoundingClientRect().bottom - bottom;
    const from = after.getBoundingClientRect().top;
    return from >= bottom - 1 ? from - bottom : 0;
  };

  // The header of a site of the library, or of the kit's own page.
  const header = document.querySelector('[data-section="header"], body > header');
  const sections = [...document.querySelectorAll<HTMLElement>('main > section')];
  const drawn = sections.map((section) => thingsIn(section));
  const first = sections[0];
  const firstTop = first ? Math.min(...drawn[0]!.map((el) => el.getBoundingClientRect().top)) : 0;
  let emptiest = { section: '', height: 0, top: 0 };
  let afterHeading = { section: '', height: 0 };
  sections.forEach((section, at) => {
    const empty = emptiestIn(section, drawn[at]!);
    if (empty.height > emptiest.height) emptiest = { section: section.id, height: empty.height, top: empty.top };
    for (const heading of section.querySelectorAll('h1, h2')) {
      const height = blankUnder(heading, section, drawn[at]!);
      if (height > afterHeading.height) afterHeading = { section: section.id, height };
    }
  });
  return {
    width: document.documentElement.clientWidth,
    underHeader: first ? Math.round(firstTop - header!.getBoundingClientRect().bottom) : 0,
    emptiest: { section: emptiest.section, height: Math.round(emptiest.height), top: Math.round(emptiest.top) },
    afterHeading: { section: afterHeading.section, height: Math.round(afterHeading.height) },
  };
}

/** The most each reading may be, in pixels, at the two widths the sweep reads. An empty area is held at 1280px alone, as issue #235 asks. */
export const SPACING_LIMITS = {
  1280: { underHeader: 48, emptiest: 160, afterHeading: 48 },
  390: { underHeader: 24, emptiest: Infinity, afterHeading: 48 },
} as const;
export type SpacingLimits = { underHeader: number; emptiest: number; afterHeading: number };

/** What is wrong with the readings of a page at a width, when something is. Nothing wrong gives an empty list. */
export function spacingFaults(reading: SpacingReading, limits: SpacingLimits): string[] {
  const wrong: string[] = [];
  if (reading.underHeader > limits.underHeader) wrong.push(`at ${reading.width}px, ${Math.round(reading.underHeader)}px of nothing stand between the header and the first thing drawn in the first section, and at most ${limits.underHeader}px may.`);
  if (reading.emptiest.height > limits.emptiest) wrong.push(`at ${reading.width}px, the emptiest area inside a section is ${Math.round(reading.emptiest.height)}px tall in "#${reading.emptiest.section}", and at most ${limits.emptiest}px may be.`);
  if (reading.afterHeading.height > limits.afterHeading) wrong.push(`at ${reading.width}px, ${Math.round(reading.afterHeading.height)}px of blank stand under a heading in "#${reading.afterHeading.section}", and at most ${limits.afterHeading} may.`);
  return wrong;
}

/** The room over the first label of the first form card of a page, and what the label needs: its height and the gap under it. Runs in the page, and stands alone. */
export function cardRoom(): { room: number; needed: number } {
  const card = document.querySelector<HTMLElement>('main .ui-form-card')!;
  const label = card.querySelector('label')!;
  const room = label.getBoundingClientRect().top - card.getBoundingClientRect().top;
  return { room, needed: label.getBoundingClientRect().height + parseFloat(getComputedStyle(card).rowGap) };
}

/** What is wrong with the room over a form card's first label at a width, when something is. Nothing wrong gives an empty list. */
export function cardRoomFault(room: { room: number; needed: number }, width: number): string[] {
  return room.room + 0.5 >= room.needed ? [] : [`at ${width}px, the form card has ${Math.round(room.room)}px of room over its first label, which needs ${Math.round(room.needed)}px: the label is cut by the card's top edge.`];
}
