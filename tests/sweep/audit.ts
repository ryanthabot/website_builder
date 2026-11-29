import { AxeBuilder } from '@axe-core/playwright';

/**
 * The accessibility audit of a page, as the sweep reads it (Task 1.13, K.3): axe's `violations` and its `incomplete`
 * results, with the contrast of a text over a gradient measured where axe stops for one. It is written once, here,
 * since Task 2.4 (issue #236): the sweep of the layouts and the sweep of the starting designs both read it through
 * `library()`. Each spec that reads it keeps its own known-bad examples of what it reports.
 */

/** The tags of the audit: WCAG 2.2 level AA, as the Global Constraints give them to an automated check. */
export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Measures, in the page, a text that axe could not read for a gradient behind it. The colour of the text is held
 * against every colour that can be behind it, and the lowest ratio is the reading. Those colours are each solid
 * background colour of the element and of its ancestors up to the band, each gradient behind it, by its colour stops
 * and nine points sampled between two stops, and the same of a `::before` or `::after` of the element or of an
 * ancestor that is positioned, as a browser can paint it behind the text. The text is read too, at its own rects: an
 * element that is neither the element nor an ancestor of it, and that has a background or is an image, stands behind
 * the text. What the text needs is what the rule of axe asks of it: 4.5:1, or 3:1 for large text, which is 14pt bold
 * or 18pt. Anything here that is not read is "not measured", and the reading says what. Runs in the page.
 */
export function measureContrast(target: string): { measured: boolean; minimum: number; ratio: number; text: string; ground: string; where: string; why: string } {
  type Rgba = { r: number; g: number; b: number; a: number };
  const none = { measured: false, minimum: 0, ratio: 0, text: '', ground: '', where: '', why: '' };
  const el = document.querySelector(target);
  if (!el) return { ...none, why: 'no element answers its selector' };
  const style = getComputedStyle(el);
  // As the rule of axe defines large text: 14pt bold or 18pt, with the size in points as axe works it out, 72 times the size in px, rounded up to a whole number and divided by 96.
  const weight = style.fontWeight;
  const bold = parseFloat(weight) >= 700 || weight === 'bold';
  const points = Math.ceil(parseFloat(style.fontSize) * 72) / 96;
  const minimum = bold ? (points < 14 ? 4.5 : 3) : points < 18 ? 4.5 : 3;
  // A colour as a browser writes it in a computed value: rgb(), rgba(), color(srgb ... / a) or transparent.
  const colour = (css: string): Rgba | null => {
    if (css === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const srgb = /^color\(srgb\s+([^)]+)\)$/.exec(css);
    const body = srgb?.[1] ?? /^rgba?\(([^)]+)\)$/.exec(css)?.[1];
    if (body === undefined) return null;
    const [r, g, b, a = '1'] = body.split(/[\s,/]+/).filter((part) => part !== '');
    if (r === undefined || g === undefined || b === undefined) return null;
    // rgb() writes each channel from 0 to 255, and color(srgb ...) from 0 to 1.
    const scale = srgb ? 1 : 255;
    const numbers = [Number(r) / scale, Number(g) / scale, Number(b) / scale, Number(a)];
    if (numbers.some((n) => Number.isNaN(n))) return null;
    return { r: numbers[0]!, g: numbers[1]!, b: numbers[2]!, a: numbers[3]! };
  };
  // A list as CSS writes it, with a comma inside parentheses kept: the images of a background, the arguments of a gradient.
  const list = (value: string): string[] => {
    const out: string[] = [];
    let depth = 0;
    let start = 0;
    for (let at = 0; at <= value.length; at++) {
      const ch = value[at];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      else if ((ch === ',' && depth === 0) || ch === undefined) {
        const part = value.slice(start, at).trim();
        if (part !== '') out.push(part);
        start = at + 1;
      }
    }
    return out;
  };
  // The colours a gradient paints, or null when it is not read here: a colour space other than srgb, or a stop that is not a colour and a place.
  const gradient = (image: string): Rgba[] | null => {
    const open = /^(?:repeating-)?(?:linear|radial|conic)-gradient\((.*)\)$/.exec(image);
    if (!open) return null;
    const args = list(open[1]!);
    let first = 0;
    if (/^in\s/.test(args[0] ?? '')) {
      if (!/^in\s+srgb(?:\s|$)/.test(args[0]!)) return null;
      first = 1;
    }
    // Where a gradient has no colour space, its first argument may be its geometry, as "90deg" or "to right".
    const head = args[first];
    if (head !== undefined && !/^(?:color\(|rgba?\(|#|[a-z]+$)/.test(head)) first += 1;
    const stops: Rgba[] = [];
    const places: (number | null)[] = [];
    for (const arg of args.slice(first)) {
      const stop = /^(color\([^)]*\)|rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|[a-z]+)\s*(.*)$/.exec(arg);
      const paint = stop ? colour(stop[1]!) : null;
      if (!stop || !paint) return null;
      const where = stop[2] ?? '';
      const place = where === '' ? null : /^(-?[\d.]+)(?:px|%)?$/.exec(where);
      if (where !== '' && !place) return null;
      stops.push(paint);
      places.push(place ? Number(place[1]) : null);
    }
    if (stops.length === 0) return null;
    // Between two stops that are not at one point, nine points as CSS interpolates them: in srgb, with the alpha carried.
    const paint = [...stops];
    stops.forEach((two, at) => {
      const one = stops[at - 1];
      const from = places[at - 1];
      const to = places[at];
      if (!one || (from !== null && from !== undefined && to !== null && to !== undefined && from === to)) return;
      for (let step = 1; step < 10; step++) {
        const t = step / 10;
        const alpha = one.a + (two.a - one.a) * t;
        if (alpha === 0) continue;
        paint.push({
          r: (one.r * one.a * (1 - t) + two.r * two.a * t) / alpha,
          g: (one.g * one.a * (1 - t) + two.g * two.a * t) / alpha,
          b: (one.b * one.a * (1 - t) + two.b * two.a * t) / alpha,
          a: alpha,
        });
      }
    });
    return paint;
  };
  const name = (at: Element): string => `${at.tagName.toLowerCase()}${typeof at.className === 'string' && at.className.trim() !== '' ? `.${at.className.trim().split(/\s+/).join('.')}` : ''}`;
  const text = colour(style.color);
  if (!text) return { ...none, why: `its colour is written as "${style.color}"` };
  // What stands behind the text, from the element up to the band: the topmost layer of the element first. Beneath the
  // fill of a band nothing shows, so the walk ends there. A layer carries the opacity of the box that paints it.
  const layers: { paint: Rgba[]; where: string }[] = [];
  const ancestors = new Set<Element>();
  for (let at = el.parentElement; at; at = at.parentElement) ancestors.add(at);
  let opacity = 1;
  let unreadable = '';
  // What one box paints behind the text of the element: its images, then its fill. A colour that is not read is said.
  const painted = (own: CSSStyleDeclaration, whose: string): Rgba | null => {
    const alpha = parseFloat(own.opacity);
    for (const image of own.backgroundImage === 'none' ? [] : list(own.backgroundImage)) {
      const paint = gradient(image);
      if (paint) layers.push({ paint: paint.map((part) => ({ ...part, a: part.a * alpha })), where: `a gradient on ${whose}` });
      else unreadable = `${whose} draws a background image that is not read here: "${image.slice(0, 40)}"`;
    }
    const fill = colour(own.backgroundColor);
    if (fill === null) unreadable = `${whose} fills with a colour that is not read here: "${own.backgroundColor}"`;
    else if (fill.a > 0) layers.push({ paint: [{ ...fill, a: fill.a * alpha }], where: `the fill of ${whose}` });
    return fill;
  };
  for (let at: Element | null = el; at && unreadable === ''; at = at.parentElement) {
    const own = getComputedStyle(at);
    opacity *= parseFloat(own.opacity);
    // A browser paints the last image first and the first on top, and the colour beneath them all.
    const fill = painted(own, name(at));
    // A ::before or ::after that a browser can paint behind the text: one that is positioned. One in the flow is painted beside the text.
    for (const pseudo of ['::before', '::after']) {
      const box = getComputedStyle(at, pseudo);
      if (unreadable !== '' || box.content === 'none' || box.content === 'normal' || box.display === 'none' || box.visibility === 'hidden') continue;
      if (box.position === 'absolute' || box.position === 'fixed' || (box.position === 'relative' && parseFloat(box.zIndex) < 0)) painted(box, `the ${pseudo} of ${name(at)}`);
    }
    if (fill !== null && fill.a === 1) break;
  }
  if (unreadable !== '') return { ...none, why: unreadable };
  // What stands behind the text and the walk never visits, read at the text itself: the elements a browser stacks at
  // the rects of the text, from the top down. One that is neither the element nor an ancestor of it, and that has a
  // background or is an image, an svg, a canvas, a video, an object or an iframe, is named. A line is brought into the
  // viewport to be read, and the page is scrolled back after.
  const behind = (): string[] => {
    const rectsOf = (): DOMRect[] => {
      const range = document.createRange();
      const rects: DOMRect[] = [];
      for (const child of el.childNodes) {
        if (child.nodeType === 3 && (child.nodeValue ?? '').trim() !== '') {
          range.selectNodeContents(child);
          rects.push(...range.getClientRects());
        }
      }
      return rects;
    };
    const hasABackground = (at: Element): boolean => {
      for (const pseudo of [null, '::before', '::after']) {
        const own = getComputedStyle(at, pseudo);
        const fill = colour(own.backgroundColor);
        if (pseudo !== null && own.content === 'none') continue;
        if (own.backgroundImage !== 'none' || fill === null || fill.a > 0) return true;
      }
      return false;
    };
    const graphic = (at: Element): boolean => at instanceof SVGElement || ['IMG', 'CANVAS', 'VIDEO', 'OBJECT', 'IFRAME'].includes(at.tagName);
    const said: string[] = [];
    const seen = new Set<Element>();
    const was = { left: window.scrollX, top: window.scrollY };
    try {
      const count = rectsOf().length;
      for (let line = 0; line < count; line++) {
        let rect = rectsOf()[line]!;
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          window.scrollTo({ left: was.left, top: was.top + rect.top - window.innerHeight / 2, behavior: 'instant' });
          rect = rectsOf()[line]!;
        }
        for (const part of [0.02, 0.25, 0.5, 0.75, 0.98]) {
          for (const other of document.elementsFromPoint(rect.left + rect.width * part, rect.top + rect.height / 2)) {
            if (seen.has(other) || other === el || ancestors.has(other)) continue;
            seen.add(other);
            if (graphic(other) || hasABackground(other)) said.push(`${name(other)}${graphic(other) ? ', an image,' : ''} stands behind the text, and it is neither the element nor an ancestor of it`);
          }
        }
      }
    } finally {
      window.scrollTo({ left: was.left, top: was.top, behavior: 'instant' });
    }
    return said;
  };
  const stray = behind();
  if (stray.length > 0) return { ...none, why: stray.join(', and ') };
  const over = (top: Rgba, bottom: Rgba): Rgba => {
    const alpha = top.a + bottom.a * (1 - top.a);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (one: number, two: number): number => (one * top.a + two * bottom.a * (1 - top.a)) / alpha;
    return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a: alpha };
  };
  // The page beneath everything is the canvas, which a browser paints white.
  let grounds: { paint: Rgba; where: string }[] = [{ paint: { r: 1, g: 1, b: 1, a: 1 }, where: 'the canvas' }];
  for (let at = layers.length - 1; at >= 0; at--) {
    const layer = layers[at]!;
    const next: { paint: Rgba; where: string }[] = [];
    for (const paint of layer.paint) {
      for (const ground of grounds) {
        const made = over(paint, ground.paint);
        if (!next.some((one) => one.paint.r === made.r && one.paint.g === made.g && one.paint.b === made.b && one.paint.a === made.a)) {
          next.push({ paint: made, where: paint.a > 0 ? layer.where : ground.where });
        }
      }
    }
    grounds = next;
  }
  const luminance = (c: Rgba): number => {
    const f = (n: number): number => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const hex = (c: Rgba): string =>
    [c.r, c.g, c.b].map((n) => Math.round(n * 255).toString(16).padStart(2, '0')).join('');
  let lowest = none;
  for (const ground of grounds) {
    // The text as it shows on that ground: its own colour at the opacity of its element and of those above it, over the ground.
    const ink = over({ ...text, a: text.a * opacity }, ground.paint);
    const ratio = (Math.max(luminance(ink), luminance(ground.paint)) + 0.05) / (Math.min(luminance(ink), luminance(ground.paint)) + 0.05);
    if (!lowest.measured || ratio < lowest.ratio) {
      lowest = { measured: true, minimum, ratio, text: `#${hex(ink)}`, ground: `#${hex(ground.paint)}`, where: ground.where, why: '' };
    }
  }
  return lowest;
}

/**
 * What the audit reports of a page: `found`, which must be empty, and what it measured. Every violation is in `found`,
 * as "rule: how many nodes: the elements", and so is an incomplete result of any rule but `color-contrast`: text at
 * 1:1 with its background is one, and it is invisible. That rule it measures where the page is, and only where axe
 * stopped for a gradient on the node or on an ancestor, as its result says. A node whose incomplete result is about
 * anything else is reported as "not measured", and that fails the audit as an incomplete result does. A node under
 * what the rule asks of it is in `found`, with its reading; one at or above it is in `measured`, with the same.
 */
export async function audit(page: import('@playwright/test').Page): Promise<{ found: string[]; measured: string[] }> {
  const scan = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const found = scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`);
  const measured: string[] = [];
  const under: string[] = [];
  const unreadable: string[] = [];
  for (const rule of scan.incomplete) {
    if (rule.id !== 'color-contrast') {
      found.push(`${rule.id}: ${rule.nodes.length} nodes: ${rule.nodes.map((node) => node.target.join(' ')).join(', ')}`);
      continue;
    }
    for (const node of rule.nodes) {
      const target = node.target.join(' ');
      // What made axe stop, as its result says it. "bgGradient" is a gradient on the node or on an ancestor, which is read here. Anything else is not.
      const check = node.any.find((one: { id: string }) => one.id === 'color-contrast');
      const key = (check?.data as { messageKey?: string } | undefined)?.messageKey;
      const message: string = check?.message ?? key ?? 'no reason';
      const forAGradient = key === 'bgGradient' || (key === undefined && /background gradient/.test(message));
      const one = forAGradient
        ? await page.evaluate(measureContrast, target)
        : { measured: false, minimum: 0, ratio: 0, text: '', ground: '', where: '', why: `axe stopped for another reason: "${message}"` };
      if (!one.measured) unreadable.push(`${target}: ${one.why}`);
      else {
        const reading = `${target}: ${one.ratio.toFixed(2)}:1, ${one.text} on ${one.ground} (${one.where}), the least ${one.minimum}:1`;
        if (one.ratio < one.minimum) under.push(reading);
        else measured.push(reading);
      }
    }
  }
  if (unreadable.length > 0) found.push(`color-contrast: ${unreadable.length} nodes: not measured: ${unreadable.join('; ')}`);
  if (under.length > 0) found.push(`color-contrast: ${under.length} nodes: under what the rule asks, measured: ${under.join('; ')}`);
  return { found, measured };
}
