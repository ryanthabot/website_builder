import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { library } from '../helpers/vite';

type Catalog = typeof import('../../src/site/contract/catalog');
type Themes = typeof import('../../src/site/themes');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { LAYOUTS } = await library<Catalog>('/src/site/contract/catalog.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');

test.describe.configure({ mode: 'parallel' });

/** The tags of the audit: WCAG 2.2 level AA, as the Global Constraints give them to an automated check. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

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
function measureContrast(target: string): { measured: boolean; minimum: number; ratio: number; text: string; ground: string; where: string; why: string } {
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
async function audit(page: import('@playwright/test').Page): Promise<{ found: string[]; measured: string[] }> {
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

for (const key of LAYOUTS.keys()) {
  for (const theme of THEMES) {
    for (const size of ['default', 'long', 'min', 'many'] as const) {
      test(`${key} on ${theme.id}, ${size} wording: no sideways scroll at ${WIDTHS.length} widths`, async ({ page }) => {
        await serveGallery(page);
        await page.goto(`http://site.test/${key}/${theme.id}/${size}.html`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const result = await page.evaluate(measure);
          expect(result.overflow, `${key} ${theme.id} ${size} at ${width}px: ${result.offenders.join(', ')}`).toBe(0);
        }
      });
    }

    for (const width of [390, 1280]) {
      test(`${key} on ${theme.id} at ${width}px: no accessibility violations`, async ({ page }) => {
        await serveGallery(page);
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`http://site.test/${key}/${theme.id}/default.html`);
        const { found, measured } = await audit(page);
        // What was measured is said, so that a report can quote it.
        for (const one of measured) console.log(`${key} on ${theme.id} at ${width}px, measured: ${one}`);
        expect(found, `${key} ${theme.id} at ${width}px`).toEqual([]);
      });
    }
  }
}

test('the sweep itself reports a layout known to overflow', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://site.test/${[...LAYOUTS.keys()][0]}/${THEMES[0]!.id}/default.html`);
  expect((await page.evaluate(measure)).overflow).toBeGreaterThan(0);
});

// ---------- Task 1.13, after the plan's text (issue #163): the corrections of K.3, each held by its own reading, and a known-bad example for each reading of the sweep and of the audit ----------

type Styles = typeof import('../../src/site/generator/styles');
const { buildPreviewStyles } = await library<Styles>('/src/site/generator/styles.ts');

const firstLayout = [...LAYOUTS.keys()][0]!;
const firstTheme = THEMES[0]!;
const pageOf = (layout: string, theme = firstTheme.id): string => `http://site.test/${layout}/${theme}/default.html`;
/** The styles of a layout page as the page should hold them: the parts of the preview, one on each line. */
const STYLES = buildPreviewStyles().join('\n');

/**
 * How many rules the browser keeps in the page's own <style>, how many the same styles keep when they are parsed on
 * their own, and what two of them give the page: the box model of the body and a token of the theme. Runs in the page.
 */
function rulesKept(styles: string): { page: number; whole: number; boxSizing: string; sectionSpace: string } {
  const probe = document.createElement('style');
  probe.textContent = styles;
  document.head.appendChild(probe);
  const whole = probe.sheet!.cssRules.length;
  probe.remove();
  return {
    page: (document.querySelector('style') as HTMLStyleElement).sheet!.cssRules.length,
    whole,
    boxSizing: getComputedStyle(document.body).boxSizing,
    sectionSpace: getComputedStyle(document.documentElement).getPropertyValue('--space-section').trim(),
  };
}

/** How the font faces of a page stand once its fonts have settled. Runs in the page. */
async function fontsOfPage(): Promise<{ faces: number; loaded: number; failed: number }> {
  await document.fonts.ready;
  const faces = [...document.fonts].map((face) => face.status);
  return { faces: faces.length, loaded: faces.filter((status) => status === 'loaded').length, failed: faces.filter((status) => status === 'error').length };
}

/** What the audit reports of a page, as the known-bad examples below read it. */
const foundOf = (page: import('@playwright/test').Page): Promise<string[]> => audit(page).then((one) => one.found);

/** What a page hides until a script shows it, and how much of it is seen: the items of reveal at full opacity. Runs in the page. */
function itemsSeen(): { scripts: number; items: number; seen: number } {
  const items = [...document.querySelectorAll('[data-reveal]')];
  return { scripts: document.querySelectorAll('script').length, items: items.length, seen: items.filter((el) => getComputedStyle(el).opacity === '1').length };
}

// K.3's `layoutDocument` writes the styles of the preview into one <style>. `buildPreviewStyles()` is a list, and a
// list written with `${...}` is joined with a comma. A comma before a rule goes into that rule's selector, and the
// browser drops the rule: the page then has no token of its theme, no box model and no grid rule for its layout.
for (const key of LAYOUTS.keys()) {
  test(`${key}: its page keeps every rule of the styles it is given`, async ({ page }) => {
    await serveGallery(page);
    await page.goto(pageOf(key));
    const kept = await page.evaluate(rulesKept, STYLES);
    expect(kept.page, `${key}: the page keeps ${kept.page} rules of ${kept.whole}`).toBe(kept.whole);
    expect(kept.boxSizing, `${key}: the rule that gives the page its box model is not kept`).toBe('border-box');
    expect(kept.sectionSpace, `${key}: the tokens of the theme are not kept`).not.toBe('');
  });
}

test('the reading of the rules reports a page that writes its styles as a list, as K.3 first did', async ({ page }) => {
  await serveGallery(page, (html) => html.replace(STYLES, () => buildPreviewStyles().join(',')));
  await page.goto(pageOf(firstLayout));
  const kept = await page.evaluate(rulesKept, STYLES);
  // One rule is lost after each comma, and there is a comma between each two parts.
  expect(kept.whole - kept.page).toBe(buildPreviewStyles().length - 1);
  expect(kept.boxSizing).not.toBe('border-box');
});

// K.3's `serveGallery` answers a file of public/ as a file. The fonts of a theme are such files, and their path has
// three parts, like the path of a layout page.
for (const theme of THEMES) {
  test(`${theme.id}: a layout page is given the fonts of its theme as files`, async ({ page }) => {
    const answered: string[] = [];
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/fonts/')) answered.push(`${path}: ${response.status()} ${response.headers()['content-type']}`);
    });
    await serveGallery(page);
    await page.goto(pageOf(firstLayout, theme.id));
    const fonts = await page.evaluate(fontsOfPage);
    expect(answered.length, `${theme.id}: the page did not ask for the fonts of its theme`).toBeGreaterThan(0);
    for (const one of answered) expect(one).toMatch(/^\/fonts\/[\w.-]+\/[\w.-]+\.woff2: 200 font\/woff2$/);
    expect(fonts.loaded, `${theme.id}: ${fonts.loaded} of ${fonts.faces} font faces loaded`).toBeGreaterThan(0);
    expect(fonts.failed, `${theme.id}: ${fonts.failed} font faces failed`).toBe(0);
  });
}

test('the reading of the fonts reports a page whose fonts are answered with something else, as K.3 first did', async ({ page }) => {
  await serveGallery(page);
  // A route taken later answers first. The fonts get a page, as they did when a path of three parts was always a layout page.
  await page.route('http://site.test/fonts/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Not a font</title>' }));
  await page.goto(pageOf(firstLayout));
  const fonts = await page.evaluate(fontsOfPage);
  expect(fonts.failed, `${fonts.failed} font faces failed`).toBeGreaterThan(0);
});

test('the gallery answers 404 for a path that is no layout page, no sheet and no file', async ({ page }) => {
  await serveGallery(page);
  const missingTheme = `${firstLayout}/no-such-theme`;
  for (const path of ['nothing/here.txt', 'fonts/inter/no-such-file.woff2', `${missingTheme}/default.html`, 'no-such-layout/sunlit/default.html']) {
    const answer = await page.goto(`http://site.test/${path}`);
    expect(answer?.status(), path).toBe(404);
  }
});

test('the sweep names what sticks out', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div class="s-known-bad" style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  const result = await page.evaluate(measure);
  expect(result.overflow).toBeGreaterThan(0);
  expect(result.offenders).toContain('div.s-known-bad');
});

test('the sweep does not count what a box that scrolls on its own clips', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('</body>', '<div style="width:100%;overflow-x:auto"><div style="width:3000px">wide, inside a box that scrolls</div></div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await page.evaluate(measure)).toEqual({ overflow: 0, offenders: [] });
});

// K.3's `layoutDocument` writes a page that carries no script, and says so: the body has no class "js". With that class
// and no script, what reveal hides until a script shows it was never shown: faq-1 and faq-2 drew their heading alone.
const REVEALING = [...LAYOUTS].filter(([, mod]) => mod.meta.behaviours.includes('reveal'));
expect(REVEALING.length, 'no layout uses reveal, so the reading below reads nothing').toBeGreaterThan(0);
for (const [key, mod] of REVEALING) {
  test(`${key}: a page with no script shows what reveal would reveal, on the gallery page and on a sheet`, async ({ page }) => {
    await serveGallery(page);
    await page.goto(pageOf(key));
    const shown = await page.evaluate(itemsSeen);
    expect(shown.scripts).toBe(0);
    expect(shown.items).toBeGreaterThan(0);
    expect(shown.seen, `${key}: ${shown.seen} of ${shown.items} items seen`).toBe(shown.items);
    await page.goto(`http://site.test/__sheet/${firstTheme.id}/${mod.meta.type}`);
    const frame = await (await page.locator(`iframe[title="${key}"]`).elementHandle()).contentFrame();
    await frame!.waitForSelector('[data-reveal]');
    const inSheet = await frame!.evaluate(itemsSeen);
    expect(inSheet.seen, `${key} in a sheet: ${inSheet.seen} of ${inSheet.items} items seen`).toBe(inSheet.items);
  });
}

test('the reading of what is hidden reports the page with the class "js" put back, as K.3 first wrote it', async ({ page }) => {
  await serveGallery(page, (html) => html.replace('<body>', '<body class="js">'));
  await page.goto(pageOf(REVEALING[0]![0]));
  const shown = await page.evaluate(itemsSeen);
  expect(shown.items).toBeGreaterThan(0);
  expect(shown.scripts).toBe(0);
  expect(shown.seen, `${shown.seen} of ${shown.items} items seen with the class "js" and no script`).toBe(0);
});

/** A page known to be reported by the audit under each tag: what is put at the top of a layout page's body, and what the audit says of it. */
const KNOWN_BAD: [tag: string, what: string, reported: string, html: string][] = [
  ['wcag2a', 'a violation', 'image-alt: 1 nodes', '<img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2740%27 height=%2740%27%3E%3Crect width=%2740%27 height=%2740%27/%3E%3C/svg%3E" />'],
  ['wcag2aa', 'a violation, a sentence at 2.85:1', 'color-contrast: 1 nodes', '<p style="margin:0;padding:16px;color:#999999;background:#ffffff">A sentence known to be too pale on its background</p>'],
  ['wcag21a', 'a violation', 'label-content-name-mismatch: 1 nodes', '<button type="button" aria-label="Another name">Known bad</button>'],
  ['wcag21aa', 'a violation', 'autocomplete-valid: 1 nodes', '<p style="margin:0"><label>Known bad <input autocomplete="emal" /></label></p>'],
  // Two small targets side by side: one alone passes, for the space around it.
  ['wcag22aa', 'a violation', 'target-size: 2 nodes', '<p style="margin:0"><button type="button" aria-label="Known bad" style="display:inline-block;width:12px;height:12px;background:#000;border:0"></button><button type="button" aria-label="Known bad too" style="display:inline-block;width:12px;height:12px;background:#000;border:0"></button></p>'],
  // Axe cannot tell it from text hidden on purpose, so it is an incomplete result; the audit reports it as not measured, and that fails as a violation does.
  ['wcag2aa', 'an incomplete result, a sentence at 1:1 with its background', 'color-contrast: 1 nodes', '<p style="margin:0;padding:16px;color:#767676;background:#767676">A sentence known to be invisible on its background</p>'],
];
for (const [tag, what, reported, html] of KNOWN_BAD) {
  test(`the audit reports a page known to give ${what} under ${tag}`, async ({ page }) => {
    await serveGallery(page, (served) => served.replace('<body>', `<body>${html}`));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(pageOf(firstLayout));
    expect(await foundOf(page)).toEqual([expect.stringMatching(new RegExp(`^${reported}: `))]);
  });
}

// ---------- Issue #165: nothing is hidden unless JavaScript is running (vision.md). Under 880px the stylesheet of header-1 hid its links and its button, and drew the menu button only with the class "js": a visitor with no script had no way to navigate from the header ----------

type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
const { serveProject } = await library<Serve>('/tests/helpers/serve.ts');

/**
 * What a layout hides on a page, and whether each place its links go to can still be reached: by a link to it that is
 * seen, or by a button that is seen and opens what holds a link to it. A link and a control are seen when they take
 * room on the page, and no box around them is `display: none`, `visibility: hidden` or `hidden`. `hidden` names each
 * one that is not seen, as `tag.class "text"`. Runs in the page.
 */
function withoutScript(selector: string): { scripts: number; js: boolean; hidden: string[]; places: string[]; unreached: string[] } {
  const seen = (el: Element): boolean => {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return false;
    for (let p: Element | null = el; p && p !== document.documentElement; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (style.display === 'none' || style.visibility === 'hidden' || p.hasAttribute('hidden')) return false;
    }
    return Number(getComputedStyle(el).opacity) > 0;
  };
  const name = (el: Element): string => {
    const cls = (el.getAttribute('class') ?? '').split(' ')[0];
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`;
  };
  const controls = [...document.querySelector(selector)!.querySelectorAll<Element>('a[href], button, input, select, textarea, summary')];
  const links = controls.filter((el): el is HTMLAnchorElement => el.tagName === 'A');
  const openers = controls.filter((el): el is HTMLButtonElement => el.tagName === 'BUTTON' && seen(el));
  const reached = (place: string): boolean =>
    links.some((a) => a.getAttribute('href') === place && seen(a)) ||
    openers.some((button) => {
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
      return panel !== null && [...panel.querySelectorAll('a[href]')].some((a) => a.getAttribute('href') === place);
    });
  const places = [...new Set(links.map((a) => a.getAttribute('href')!))];
  return {
    scripts: document.scripts.length,
    js: document.documentElement.classList.contains('js') || document.body.classList.contains('js'),
    hidden: controls.filter((el) => !seen(el)).map(name),
    places,
    unreached: places.filter((place) => !reached(place)),
  };
}

/**
 * What each layout may hide on a page with no script, and why. A layout that is not here hides nothing a visitor can
 * use. Every other layout was read on its gallery page at 390px with no script on 2026-11-27 (issue #165): hero-1,
 * faq-1, faq-2 and footer-1 hide no link and no control.
 */
const HIDDEN_WITHOUT_SCRIPT: Record<string, string[]> = {
  // The menu button does nothing without a script, so it is drawn only with the class "js". On a phone the inline list is hidden too, with or without a script: the panel holds the same links.
  'header-1': ['button.s-header-1-toggle "Menu"'],
  // The spam trap of the form is hidden from sight and from assistive technology, script or no script (the kit's baseline). It is no link.
  'contact-1': ['input ""'],
  // The same trap (E.6), in the contact layouts of Task 2.2.
  'contact-2': ['input ""'],
  'contact-3': ['input ""'],
  'contact-4': ['input ""'],
  // And in the six of wave 2, batch E (issue #202), which carry the same form of E.6.
  'contact-5': ['input ""'],
  'contact-6': ['input ""'],
  'contact-7': ['input ""'],
  'contact-8': ['input ""'],
  'contact-9': ['input ""'],
  'contact-10': ['input ""'],
  // The picker of pricing-6 (the same batch): each period is a native expand/collapse element, and a browser that reads
  // their shared name keeps one open at a time. The buttons of the two closed periods wait behind their controls, which
  // need no script.
  'pricing-6': ['a.ui-btn "Choose"', 'a.ui-btn "Choose"'],
};

for (const key of LAYOUTS.keys()) {
  test(`${key}: a page with no script at 390px hides only what it says it hides`, async ({ page }) => {
    await serveGallery(page);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(pageOf(key));
    const read = await page.evaluate(withoutScript, 'body');
    expect([read.scripts, read.js], `${key}: the gallery page is not a page with no script`).toEqual([0, false]);
    expect(read.hidden, `${key} hides this with no script`).toEqual(HIDDEN_WITHOUT_SCRIPT[key] ?? []);
    expect(read.unreached, `${key}: places its links go to that no seen link reaches`).toEqual([]);
  });
}

/**
 * The page of `header-1` with a link to a section in each of its two lists, as a whole design gives it. The gallery
 * page gives the header a design with one section, so its lists are empty; with the long wording its button is a link
 * to the phone. So the page holds both kinds of link of the header.
 */
const WITH_A_SECTION_LINK = (html: string): string =>
  html.replaceAll('<ul class="ui-nav"></ul>', '<ul class="ui-nav"><li><a href="#header">Services</a></li></ul>');
const HEADER_PAGE = `http://site.test/header-1/${firstTheme.id}/long.html`;

test('header-1: a page with no script at 390px shows every link, or a button seen that opens it', async ({ page }) => {
  await serveGallery(page, WITH_A_SECTION_LINK);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(HEADER_PAGE);
  const read = await page.evaluate(withoutScript, '.s-header-1');
  expect([read.scripts, read.js]).toEqual([0, false]);
  // Both kinds of link were read: one to a section and the button's.
  expect(read.places).toEqual(['#header', expect.stringMatching(/^tel:/)]);
  expect(read.unreached, 'header-1 with no script: places its links go to that no seen link reaches').toEqual([]);
});

test('the reading of what is hidden reports header-1 with its rules for a page with no script taken away', async ({ page }) => {
  let taken = 0;
  await serveGallery(page, (html) => {
    const out = html.replace(/^[ \t]*html:not\(\.js\) \.s-header-1[^\n]*\n/gm, () => {
      taken += 1;
      return '';
    });
    return WITH_A_SECTION_LINK(out);
  });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(HEADER_PAGE);
  const read = await page.evaluate(withoutScript, '.s-header-1');
  // The rules were in the page's styles, so each one was taken.
  expect(taken).toBeGreaterThan(0);
  // With them gone the list still stands bare, as before the fix, and the button to the phone is hidden.
  expect(read.unreached).toEqual([expect.stringMatching(/^tel:/)]);
});

test('header-1 on a site a download writes: with no script every place is reached at 390px, and with the script the menu is as F.2 says', async ({ page, browser }) => {
  const files = await generateProject(projectInput());
  // The page as a visitor whose browser runs no script gets it: its inline line never adds the class "js".
  const noScript = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage();
  try {
    await serveProject(noScript, files);
    await noScript.goto('http://site.test/');
    const read = await noScript.evaluate(withoutScript, '.s-header-1');
    expect(read.scripts).toBeGreaterThan(0);
    expect(read.js).toBe(false);
    expect(read.places.length).toBeGreaterThan(1);
    expect(read.unreached, 'header-1 with no script: places its links go to that no seen link reaches').toEqual([]);
    // Hidden: one copy of each link, in the inline list a phone never shows, and the menu button. The button to the contact section is seen.
    expect(read.hidden).toEqual([...read.places.map(() => expect.stringMatching(/^a "/)), 'button.s-header-1-toggle "Menu"']);
  } finally {
    await noScript.context().close();
  }
  await serveProject(page, files);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('http://site.test/');
  const shut = await page.evaluate(withoutScript, '.s-header-1');
  expect(shut.js).toBe(true);
  // The menu button is seen, the panel it opens is shut, and the list and the button of a phone are hidden as before.
  expect(shut.hidden.filter((one) => one.startsWith('button'))).toEqual([]);
  expect(shut.hidden.length).toBe(shut.places.length * 2 + 1);
  await page.getByRole('button', { name: 'Menu' }).click();
  const open = await page.evaluate(withoutScript, '.s-header-1');
  expect(open.unreached).toEqual([]);
  // Opening the panel shows one copy of each link, and nothing else changes.
  expect(shut.hidden.length - open.hidden.length).toBe(open.places.length);
});

// ---------- Issue #196: with no script on a phone the header holds its card, and it sticks: so it stands over the page's content while the visitor scrolls ----------

type ProjectFile = import('./sweep').ProjectFile;

/**
 * Where the header stands against the first section, as the visitor sees the page now: how far the page is scrolled,
 * and, in pixels from the top of the window, the bottom of the card of the header, the bottom of the header (the box
 * that covers: its bar, and the card under it) and the top of the first thing the first section holds. The content is
 * below the card when its top is at or after the card's bottom. Runs in the page.
 */
function headerAgainstFirst(): { js: boolean; position: string; scrolled: number; cardBottom: number; headerBottom: number; contentTop: number } {
  const header = document.querySelector<HTMLElement>('header[data-nav]')!;
  const card = header.querySelector('[data-nav-panel] .ui-nav')!;
  const content = document.querySelector('main > section')!.querySelector('.ui-container > *')!;
  return {
    js: document.documentElement.classList.contains('js'),
    position: getComputedStyle(header).position,
    scrolled: Math.round(window.scrollY),
    cardBottom: card.getBoundingClientRect().bottom,
    headerBottom: header.getBoundingClientRect().bottom,
    contentTop: content.getBoundingClientRect().top,
  };
}

/** The page scrolled to `top` at once: the base gives the page a smooth scroll, and a reading waits for no animation. Runs in the page. */
const scrollTo = (top: number): void => window.scrollTo({ top, behavior: 'instant' });

/** A site a download writes with every rule taken away that gives the header its place in the flow (`position: static`), and how many were taken. */
function withoutTheHeaderInTheFlow(files: ProjectFile[]): { files: ProjectFile[]; taken: number } {
  let taken = 0;
  const out = files.map((file) =>
    file.path === 'public/styles.css'
      ? {
          ...file,
          data: String(file.data).replace(/[^{}]+\{[^{}]*\}/g, (rule) => {
            if (!/^[^{}]*\{[^{}]*\bposition:\s*static\b/.test(rule)) return rule;
            taken += 1;
            return '';
          }),
        }
      : file,
  );
  return { files: out, taken };
}

/** How far the page is scrolled for the second reading of a header: more than the header is tall with its card, so a header that stuck would stand still there, over the content. */
const SCROLLED = 400;

/** A site a download writes in a browser that runs no script, read by `headerAgainstFirst` at the top of its page and scrolled by `SCROLLED`. */
async function readHeaderWithoutScript(browser: import('@playwright/test').Browser, files: ProjectFile[], width: number): Promise<{ top: Awaited<ReturnType<typeof headerAgainstFirst>>; scrolled: Awaited<ReturnType<typeof headerAgainstFirst>> }> {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 800 } });
  try {
    const page = await context.newPage();
    await serveProject(page, files);
    await page.goto('http://site.test/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.evaluate(scrollTo, 0);
    const top = await page.evaluate(headerAgainstFirst);
    await page.evaluate(scrollTo, SCROLLED);
    return { top, scrolled: await page.evaluate(headerAgainstFirst) };
  } finally {
    await context.close();
  }
}

test('header-1 with no script at 320px, 390px and 767px: the header and its card stand over none of the first section, at the top and scrolled', async ({ browser }) => {
  const files = await generateProject(projectInput());
  for (const width of [320, 390, 767]) {
    const { top, scrolled } = await readHeaderWithoutScript(browser, files, width);
    // The page is one with no script, the page was scrolled, and nothing of the page moved under the header by itself.
    expect([top.js, scrolled.js, top.scrolled, scrolled.scrolled], `${width}px: the page and its scroll`).toEqual([false, false, 0, SCROLLED]);
    for (const [when, read] of [['at the top', top], [`scrolled by ${SCROLLED}px`, scrolled]] as const) {
      expect(read.cardBottom, `${width}px, ${when}: the bottom of the header's card, which must come before the top of the first section's content at ${read.contentTop}`).toBeLessThanOrEqual(read.contentTop);
      expect(read.headerBottom, `${width}px, ${when}: the bottom of the header, which must come before the top of the first section's content at ${read.contentTop}`).toBeLessThanOrEqual(read.contentTop);
    }
  }
  // With the script the page has the class "js", and the header sticks as before.
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  try {
    const page = await context.newPage();
    await serveProject(page, files);
    await page.goto('http://site.test/');
    const read = await page.evaluate(headerAgainstFirst);
    expect([read.js, read.position]).toEqual([true, 'sticky']);
  } finally {
    await context.close();
  }
});

test('the reading of what the header covers reports header-1 with its rule for a page with no script taken away', async ({ browser }) => {
  const { files, taken } = withoutTheHeaderInTheFlow(await generateProject(projectInput()));
  // The rule was in the site's stylesheet, so it was taken.
  expect(taken).toBeGreaterThan(0);
  const { top, scrolled } = await readHeaderWithoutScript(browser, files, 390);
  // Without the rule the header sticks again. At the top its card is in the flow as before, so that reading alone cannot tell the two apart: it is the scrolled page that shows the header standing over the first section's content.
  expect([top.js, top.position, scrolled.position, scrolled.scrolled]).toEqual([false, 'sticky', 'sticky', SCROLLED]);
  expect(top.cardBottom).toBeLessThanOrEqual(top.contentTop);
  expect(scrolled.cardBottom, 'scrolled: the bottom of the header\'s card against the top of the first section\'s content').toBeGreaterThan(scrolled.contentTop);
  expect(scrolled.headerBottom, 'scrolled: the bottom of the header against the top of the first section\'s content').toBeGreaterThan(scrolled.contentTop);
});

// ---------- Task 2.2, wave 1, batch C (issue #192): the headers whose menu is a native expand/collapse element, on a phone ----------

type Fixtures = typeof import('../../src/site/spec/fixtures');
const { buildFixtureContent } = await library<Fixtures>('/src/site/spec/fixtures.ts');
/** The design a fixture is built for, as the builder of fixtures takes it. */
type Design = Parameters<typeof buildFixtureContent>[0];

/** The links the menu of the header holds on the site read below. */
const NINE = 9;
/** The heights of the window the menu is read at, in pixels: a phone held upright, with the bars of its browser showing. */
const PHONE_HEIGHTS = [553, 664] as const;

/**
 * Where the open menu of a header stands against the window and the first section, as the visitor sees the page now:
 * whether the page runs a script, how the header is positioned and how far the page is scrolled, how tall the window
 * is, and, in pixels from the top of the window, the bottom of the header, the top and the bottom of its open panel,
 * the top of the first thing the first section holds, and the top and the bottom of the last link of the panel. With
 * them, how far the panel can scroll, and how many links to sections it holds. Runs in the page.
 */
function menuAgainstPage(): {
  js: boolean;
  position: string;
  scrolled: number;
  windowHeight: number;
  headerBottom: number;
  panelTop: number;
  panelBottom: number;
  contentTop: number;
  lastLinkTop: number;
  lastLinkBottom: number;
  panelScrolls: number;
  links: number;
} {
  const header = document.querySelector<HTMLElement>('header[data-nav]')!;
  const panel = header.querySelector<HTMLElement>('details[open] > div')!;
  const box = (el: Element): DOMRect => el.getBoundingClientRect();
  const last = box([...panel.querySelectorAll('a')].at(-1)!);
  return {
    js: document.documentElement.classList.contains('js'),
    position: getComputedStyle(header).position,
    scrolled: Math.round(window.scrollY),
    windowHeight: window.innerHeight,
    headerBottom: box(header).bottom,
    panelTop: box(panel).top,
    panelBottom: box(panel).bottom,
    contentTop: box(document.querySelector('main > section')!.querySelector('.ui-container > *')!).top,
    lastLinkTop: last.top,
    lastLinkBottom: last.bottom,
    panelScrolls: panel.scrollHeight - panel.clientHeight,
    links: panel.querySelectorAll('.ui-nav a[href^="#"]').length,
  };
}

/** Opens the menu of the header, and scrolls its panel to its end when `toEnd`. Runs in the page. */
function openMenu(toEnd: boolean): void {
  const menu = document.querySelector<HTMLDetailsElement>('header[data-nav] details')!;
  const panel = menu.querySelector<HTMLElement>(':scope > div')!;
  menu.open = true;
  if (toEnd) panel.scrollTop = panel.scrollHeight;
}

/** A site a download writes whose header is in the layout given, and lists nine sections in its navigation. */
async function siteWithNineLinks(layout: number): Promise<ProjectFile[]> {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: [
      { id: 'header', type: 'header', layout },
      { id: 'hero', type: 'hero', layout: 1 },
      { id: 'offers', type: 'offers', layout: 1 },
      { id: 'about', type: 'about', layout: 1 },
      { id: 'process', type: 'process', layout: 1 },
      { id: 'features', type: 'features', layout: 1 },
      { id: 'gallery', type: 'gallery', layout: 1 },
      { id: 'pricing', type: 'pricing', layout: 1 },
      { id: 'reviews', type: 'reviews', layout: 1 },
      { id: 'faq', type: 'faq', layout: 1 },
      { id: 'contact', type: 'contact', layout: 1 },
      { id: 'footer', type: 'footer', layout: 1 },
    ],
  };
  const input = projectInput();
  input.design = design;
  input.content = buildFixtureContent(design);
  input.examples = buildFixtureContent(design);
  return generateProject(input);
}

type MenuReading = ReturnType<typeof menuAgainstPage>;

/**
 * What is wrong with a page read with no script and its menu open, at the top and scrolled: the header must stand in
 * the flow, and neither it nor its open panel may stand over the first section's content. Empty when all holds.
 */
function flowFaults(layout: number, height: number, top: MenuReading, scrolled: MenuReading): string[] {
  const wrong: string[] = [];
  const where = `header-${layout} at 390px by ${height}px`;
  if (top.js || scrolled.js) wrong.push(`${where}, with no script: the page has the class "js"`);
  if (top.position !== 'static' || scrolled.position !== 'static') wrong.push(`${where}, with no script: the header does not stand in the flow (${top.position} at the top, ${scrolled.position} scrolled)`);
  if (scrolled.scrolled !== SCROLLED) wrong.push(`${where}, with no script: the page is scrolled by ${scrolled.scrolled}px, not ${SCROLLED}`);
  if (top.links !== NINE || scrolled.links !== NINE) wrong.push(`${where}: the menu holds ${top.links} links to sections, not ${NINE}`);
  for (const [when, read] of [['at the top', top], [`scrolled by ${SCROLLED}px`, scrolled]] as const) {
    if (read.headerBottom > read.contentTop) wrong.push(`${where}, with no script, ${when}: the header stands over the first section's content (its bottom at ${read.headerBottom}px, the content from ${read.contentTop}px)`);
    if (read.panelBottom > read.contentTop) wrong.push(`${where}, with no script, ${when}: the open panel stands over the first section's content (its bottom at ${read.panelBottom}px, the content from ${read.contentTop}px)`);
  }
  return wrong;
}

/**
 * What is wrong with a page read with the script and its menu open, at the start of the panel and at its end: the
 * header must stick, the panel must end inside the window, and its last link must be whole inside it at its end, so
 * that it can be reached. Empty when all holds.
 */
function windowFaults(layout: number, height: number, start: MenuReading, end: MenuReading): string[] {
  const wrong: string[] = [];
  const where = `header-${layout} at 390px by ${height}px`;
  if (!start.js) wrong.push(`${where}, with the script: the page has not the class "js"`);
  if (start.position !== 'sticky') wrong.push(`${where}, with the script: the header is ${start.position}, and does not stick`);
  if (start.links !== NINE) wrong.push(`${where}: the menu holds ${start.links} links to sections, not ${NINE}`);
  if (start.panelBottom > start.windowHeight + 1) wrong.push(`${where}, with the script: the open panel runs past the window (its bottom at ${start.panelBottom}px, the window ${start.windowHeight}px)`);
  if (end.lastLinkTop < end.panelTop - 1 || end.lastLinkBottom > end.panelBottom + 1) wrong.push(`${where}, with the script: the last link of the menu is not whole inside the panel at its end (the link from ${end.lastLinkTop}px to ${end.lastLinkBottom}px, the panel from ${end.panelTop}px to ${end.panelBottom}px)`);
  return wrong;
}

test('header-2 to header-10 with nine links in the menu, on a phone: with no script the header and its open panel stand in the flow over none of the first section, and with the script the panel ends inside the window and scrolls to its last link', async ({ browser }) => {
  const wrong: string[] = [];
  for (const layout of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const files = await siteWithNineLinks(layout);
    for (const height of PHONE_HEIGHTS) {
      const withoutScript = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height } });
      try {
        const page = await withoutScript.newPage();
        await serveProject(page, files);
        await page.goto('http://site.test/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await page.evaluate(openMenu, false);
        await page.evaluate(scrollTo, 0);
        const top = await page.evaluate(menuAgainstPage);
        await page.evaluate(scrollTo, SCROLLED);
        wrong.push(...flowFaults(layout, height, top, await page.evaluate(menuAgainstPage)));
      } finally {
        await withoutScript.close();
      }
      const withScript = await browser.newContext({ viewport: { width: 390, height } });
      try {
        const page = await withScript.newPage();
        await serveProject(page, files);
        await page.goto('http://site.test/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await page.evaluate(openMenu, false);
        const start = await page.evaluate(menuAgainstPage);
        await page.evaluate(openMenu, true);
        wrong.push(...windowFaults(layout, height, start, await page.evaluate(menuAgainstPage)));
      } finally {
        await withScript.close();
      }
    }
  }
  // Every fault is said, so that a failure names all of them.
  expect(wrong).toEqual([]);
});

test('the reading of the menu of a header (nine links in the menu, on a phone) reports one that sticks with no script, and one whose open panel runs past the window with the script', async ({ browser }) => {
  const layout = 3;
  // No script: with the rules taken away that give the header and its panel their place in the flow, the header sticks and stands over the first section's content once the page is scrolled.
  const { files, taken } = withoutTheHeaderInTheFlow(await siteWithNineLinks(layout));
  expect(taken).toBeGreaterThan(0);
  const withoutScript = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: PHONE_HEIGHTS[0] } });
  try {
    const page = await withoutScript.newPage();
    await serveProject(page, files);
    await page.goto('http://site.test/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.evaluate(openMenu, false);
    await page.evaluate(scrollTo, 0);
    const top = await page.evaluate(menuAgainstPage);
    await page.evaluate(scrollTo, SCROLLED);
    const wrong = flowFaults(layout, PHONE_HEIGHTS[0], top, await page.evaluate(menuAgainstPage));
    // The header does not stand in the flow; once scrolled, it and its panel stand over the first section's content; and at the top its panel, which now hangs over the page, does too.
    expect(wrong.filter((one) => one.includes('does not stand in the flow'))).toEqual([expect.stringMatching(/^header-3 at 390px by 553px, with no script: the header does not stand in the flow \(/)]);
    expect(wrong.filter((one) => one.includes('scrolled by') && one.includes('stands over the first section'))).toEqual([
      expect.stringMatching(/^header-3 at 390px by 553px, with no script, scrolled by 400px: the header stands over the first section's content /),
      expect.stringMatching(/^header-3 at 390px by 553px, with no script, scrolled by 400px: the open panel stands over the first section's content /),
    ]);
    expect(wrong.filter((one) => one.includes(', at the top:'))).toEqual([expect.stringMatching(/^header-3 at 390px by 553px, with no script, at the top: the open panel stands over the first section's content /)]);
    // Nothing else is wrong: the page runs no script and holds nine links.
    expect(wrong).toHaveLength(4);
  } finally {
    await withoutScript.close();
  }
  // The script: with the rules taken away that bound the height of the panel, it runs past the window.
  let cut = 0;
  const unbounded = (await siteWithNineLinks(layout)).map((file) =>
    file.path === 'public/styles.css'
      ? { ...file, data: String(file.data).replace(/max-height:\s*calc\(100[a-z]+ - 100%\)/g, () => { cut += 1; return 'max-height: none'; }) }
      : file,
  );
  // The rule was written twice in the stylesheet (for a window of 100vh and one of 100dvh), so two were cut.
  expect(cut).toBe(2);
  const withScript = await browser.newContext({ viewport: { width: 390, height: PHONE_HEIGHTS[0] } });
  try {
    const page = await withScript.newPage();
    await serveProject(page, unbounded);
    await page.goto('http://site.test/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.evaluate(openMenu, false);
    const start = await page.evaluate(menuAgainstPage);
    await page.evaluate(openMenu, true);
    const wrong = windowFaults(layout, PHONE_HEIGHTS[0], start, await page.evaluate(menuAgainstPage));
    expect(wrong).toHaveLength(1);
    expect(wrong[0]).toMatch(/^header-3 at 390px by 553px, with the script: the open panel runs past the window /);
  } finally {
    await withScript.close();
  }
});

// ---------- Task 1.14, after the plan's text (issue #169): the grid of D.4 behind the text of the page band, which axe reports as incomplete and the audit measures ----------

/** The grid that D.4 gives Bold, as bold.css writes it, drawn whatever the theme is, so that a reading reads the same on a tree that has not Bold yet. */
const GRID = '<style>.ui-band-page{background-image:linear-gradient(var(--line-15) 1px,transparent 1px),linear-gradient(90deg,var(--line-15) 1px,transparent 1px);background-size:48px 48px}</style>';
/** The opening tag of the first element on the page band, where the grid is drawn. */
const THE_BAND = /<[a-z]+[^>]*class="[^"]*\bui-band-page\b[^"]*"[^>]*>/;
/** The layouts that stand on the page band. */
const ON_THE_PAGE = [...LAYOUTS].filter(([, mod]) => mod.meta.band === 'page').map(([key]) => key);
expect(ON_THE_PAGE.length, 'no layout stands on the page band, so the readings below read nothing').toBeGreaterThan(0);
/** A page with the grid drawn, and `put` as the first thing on its page band, so that the grid is behind it. */
const onTheGrid = (put: string) => (html: string): string => {
  const band = THE_BAND.exec(html)?.[0];
  return html.replace('</head>', `${GRID}</head>`).replace(band ?? '</body>', `${band ?? '</body>'}${put}`);
};

test('the audit reports a text at 1:1 on the grid, which axe reports as incomplete and no more', async ({ page }) => {
  // The colour of a grid line, --line at 15 percent on --bg, as the colour of a text on the band where the grid is drawn.
  const line = '<p class="s-known-bad" style="margin:0;padding:16px;color:color-mix(in srgb,var(--line) 15%,var(--bg))">A sentence in the colour of a grid line</p>';
  await serveGallery(page, onTheGrid(line));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(ON_THE_PAGE[0]!));
  const { found, measured } = await audit(page);
  // The text of the layout over the grid passes and is measured; the sentence on the line is at 1.00:1 with it.
  expect(measured.length).toBeGreaterThan(0);
  expect(found).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: under what the rule asks, measured: \.s-known-bad: 1\.00:1, (#[0-9a-f]{6}) on \1 \(/)]);
});

test('the audit reports a gradient whose stop gives too little contrast under a text that passes elsewhere', async ({ page }) => {
  // #767676 is 4.54:1 on the first stop of the gradient, white, which passes, and 1.50:1 on the second, #949494, which does not.
  const fade = '<p class="s-known-bad" style="margin:0;padding:16px;color:#767676;background-image:linear-gradient(#ffffff 0 60%,#949494 60%)">A sentence that passes on the first stop of its gradient and not on the second</p>';
  await serveGallery(page, (html) => html.replace('<body>', `<body>${fade}`));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: under what the rule asks, measured: \.s-known-bad: 1\.50:1, #767676 on #949494 \(/)]);
});

// The themes whose stylesheet draws a gradient behind text. Bold is the first: D.4 gives it a grid on the page band.
const OVER_A_GRADIENT = THEMES.filter((theme) => /gradient\(/.test(theme.css));
expect(OVER_A_GRADIENT.length, 'no theme draws a gradient behind text, so the reading below reads nothing').toBeGreaterThan(0);

/**
 * What one layout costs the reading below: its page, and the audit of it. On 2026-11-28 that was about 0.5 s on the
 * runner of CI, and twice that where several agents share a machine.
 */
const GRID_READING_MS_PER_LAYOUT = 1500;

/**
 * The audit of the layouts given, each on the page band, under one theme: every fault it reports, with the name of the
 * layout it stands on, and how many texts it measured over the grid. `keys` are the layouts on the page band unless a
 * reading gives others, as the known-bad below gives one.
 */
async function readOnTheGrid(page: import('@playwright/test').Page, themeId: string, keys: readonly string[] = ON_THE_PAGE): Promise<{ faults: string[]; measured: number }> {
  const faults: string[] = [];
  let measuredOverTheGrid = 0;
  for (const key of keys) {
    await page.goto(pageOf(key, themeId));
    const { found, measured } = await audit(page);
    faults.push(...found.map((one) => `${key} on ${themeId}: ${one}`));
    measuredOverTheGrid += measured.length;
    for (const one of measured) if (!/^.+: \d+\.\d\d:1, #[0-9a-f]{6} on #[0-9a-f]{6} \(.+\), the least (?:4\.5|3):1$/.test(one)) faults.push(`${key} on ${themeId}: ${one}`);
  }
  return { faults, measured: measuredOverTheGrid };
}

for (const theme of OVER_A_GRADIENT) {
  test(`${theme.id}: the text of the layouts on the page band passes over the grid, and the audit says it measured it`, async ({ page }) => {
    /*
     * The test reads every layout on the page band, one page and one audit each, and their number grows with every batch of
     * Task 2.2: batch H took them from 51 to 60, and the thirty seconds Playwright gives a test ran out on the runner of CI,
     * before the last layouts were read. So the limit of the test grows with what it reads. The limit hides no layout: the
     * reading is the same one the known-bad test after this loop gives a sentence that does not pass, and the sweep itself
     * fails on a fault wherever in the list it stands.
     */
    test.setTimeout(ON_THE_PAGE.length * GRID_READING_MS_PER_LAYOUT);
    await serveGallery(page);
    await page.setViewportSize({ width: 390, height: 800 });
    const { faults, measured } = await readOnTheGrid(page, theme.id);
    // A layout may hold every word of it on a surface of its own, as hero-4 holds its words in its block of tint and a card would. Then no word of it stands over the grid, and there is nothing to measure on that page. So the reading is held to having measured something over the layouts of the page band as a whole, and not over each one.
    expect(faults).toEqual([]);
    // So that this does not pass on nothing: the layouts on the page band put text over the grid, and the audit measured it.
    expect(measured, `${theme.id}: the audit measured no text of the layouts on the page band over the grid`).toBeGreaterThan(0);
  });
}

test('the reading of the layouts on the page band reports a text that does not pass over the grid, whatever limit the test has', async ({ page }) => {
  // A limit that grows with the number of layouts must hide none of them: a sentence at 1:1 with a grid line, put first on
  // the page band of one layout, is reported by the reading the test above is made of, with the name of the layout.
  const theme = OVER_A_GRADIENT[0]!;
  const layout = ON_THE_PAGE[0]!;
  // The colour of a grid line, --line at 15 percent on --bg, as the colour of a text on the band where the grid is drawn.
  const line = '<p class="s-known-bad" style="margin:0;padding:16px;color:color-mix(in srgb,var(--line) 15%,var(--bg))">A sentence in the colour of a grid line</p>';
  await serveGallery(page, onTheGrid(line));
  await page.setViewportSize({ width: 390, height: 800 });
  const { faults } = await readOnTheGrid(page, theme.id, [layout]);
  // The sentence is held to 4.5:1 and reads at about 1:1 with what is behind it. The two colours need not be one colour: a
  // grid line of the theme is a mix, and the lowest ratio may be read a step off the line itself.
  expect(faults).toEqual([expect.stringMatching(new RegExp(`^${layout} on ${theme.id}: color-contrast: 1 nodes: under what the rule asks, measured: \\.s-known-bad: [01]\\.\\d\\d:1, (#[0-9a-f]{6}) on (#[0-9a-f]{6}) \\(.+\\), the least 4\\.5:1$`))]);
});

// ---------- The review of PR #168: a text over something the walk never visited was measured against the wrong ground, and passed ----------

/** A grey image, 10 by 10, as a file in the page itself. */
const GREY_IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#949494"/></svg>')}`;

test('the audit reports as not measured a text over an image, which it once measured against the fill behind the image', async ({ page }) => {
  // #767676 is 4.54:1 on the white fill of the div, and 1.50:1 on the grey of the image the text stands on.
  const overAnImage = `<div class="s-known-bad" style="position:relative;background:#ffffff"><img alt="" src="${GREY_IMAGE}" style="position:absolute;inset:0;width:100%;height:100%" /><p style="position:relative;margin:0;padding:16px;color:#767676">A sentence over an image</p></div>`;
  await serveGallery(page, (html) => html.replace('<body>', `<body>${overAnImage}`));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: not measured: \.s-known-bad > p: /)]);
});

test('the audit reports as not measured a text over the gradient of its own ::before, which it once measured against the ground behind it', async ({ page }) => {
  // The ::before is #ffffff for 60 percent of its height and #949494 after: #767676 is 4.54:1 on the first and 1.50:1 on the second.
  const rule = '<style>.s-known-bad{position:relative;z-index:0;margin:0;padding:16px;color:#767676}.s-known-bad::before{content:"";position:absolute;inset:0;z-index:-1;background-image:linear-gradient(#ffffff 0 60%,#949494 60%)}</style>';
  await serveGallery(page, (html) => html.replace('</head>', `${rule}</head>`).replace('<body>', '<body><p class="s-known-bad">A sentence over the gradient of its own ::before</p>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: not measured: \.s-known-bad: /)]);
});

test('the audit reports as not measured a text over an image under a gradient, where axe stops for the gradient alone', async ({ page }) => {
  // The gradient of the inner div is white at 60 percent, so axe stops there and reads no further down. The text stands on the image, under 4.5:1; over the white fill alone it would be 4.54:1.
  const underAGradient = `<div class="s-known-bad" style="position:relative;background:#ffffff"><img alt="" src="${GREY_IMAGE}" style="position:absolute;inset:0;width:100%;height:100%" /><div style="position:relative;background-image:linear-gradient(rgba(255,255,255,0.6),rgba(255,255,255,0.6))"><p style="margin:0;padding:16px;color:#767676">A sentence over an image, under a gradient that lets it show</p></div></div>`;
  await serveGallery(page, (html) => html.replace('<body>', `<body>${underAGradient}`));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(firstLayout));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: not measured: \.s-known-bad > div > p: img, an image, stands behind the text/)]);
});

test('the audit measures a positioned ::before behind the text, which it once left out', async ({ page }) => {
  // Fixed and not absolute, the ::before is not one the rule of axe reads: axe stops for the grid of the band, and the walk reads the ::before. #767676 on its #949494 is 1.50:1.
  const rule = '<style>.s-known-bad{position:relative;z-index:0;transform:translate(0);margin:0;padding:16px;color:#767676}.s-known-bad::before{content:"";position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;background:#949494}</style>';
  const itsBefore = '<p class="s-known-bad">A sentence over the ::before of its own paragraph</p>';
  await serveGallery(page, onTheGrid(`${rule}${itsBefore}`));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(ON_THE_PAGE[0]!));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: under what the rule asks, measured: \.s-known-bad: 1\.50:1, #767676 on #949494 \(the fill of the ::before of p\.s-known-bad\)/)]);
});

test('the audit reports as not measured a text on a colour the reader does not read, which it once left out of the reading', async ({ page }) => {
  // Half transparent, the colour lets axe read on to the grid of the band, where axe stops. The reader reads no oklch.
  const oklch = '<p class="s-known-bad" style="margin:0;padding:16px;color:#000000;background:oklch(0.4 0.1 200 / 0.5)">A sentence on a colour written in oklch</p>';
  await serveGallery(page, onTheGrid(oklch));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pageOf(ON_THE_PAGE[0]!));
  expect(await foundOf(page)).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: not measured: \.s-known-bad: p\.s-known-bad fills with a colour that is not read here: "oklch\(/)]);
});
