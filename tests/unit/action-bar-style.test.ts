import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { projectInput } from '../fixtures/input';
import { blocks, readPlan, section } from './plan-read';

/**
 * Issue #137, item 5. `.ui-action-bar` had no rule anywhere: not in `base.css`, not in `parts.css`, not in `plan.md`.
 * So the bar that the page's script reveals (F.2) showed as a plain block under the footer: in the page's flow, with two
 * bare links in it.
 *
 * The rules are the kit's own for its action bar (the starter's `styles.css`, 1210 to 1237), written in tokens in
 * `parts.css`, where D.3 puts the styles of a shared part, and in selectors the colour checks can read. This reads the
 * stylesheet, and measures the bar in Chromium on a site the generator makes, served from memory, at a phone width and
 * at a desktop width. The same is measured with the rules taken out of the stylesheet, and must be reported: so the
 * reading passes on nothing.
 *
 * The site is written to `artifacts/issue-137/action-bar-390.png` at the phone width, with the bar shown.
 *
 * The scrolls are instant and are waited for. A client page scrolls smoothly (D.1), and the browser on CI animates a
 * plain `scrollTo`: the first run of #166 read the end of the page one frame after asking for it, found the page where
 * it was left, and reported the footer as covered. One test keeps every scroll 400 ms late, so that is never read too
 * early again.
 */

/** `src/site/parts/parts.css`, with LF line endings. */
const PARTS = readFileSync(join(process.cwd(), 'src/site/parts/parts.css'), 'utf8').replaceAll('\r\n', '\n');
/** The first line of the comment that opens the rules of the bar, as `parts.css` and D.3 hold it. */
const OPENING = '/* The bar for phones (F.2), drawn as the kit draws its own action bar';
const IN_THE_FLOW = 'in the page’s flow it shows as a plain block';

/** The rules of the bar, as a stylesheet of the plan gives them: from the opening comment to the end, without the last line break. Undefined when there is none. */
function rulesOf(css: string): string | undefined {
  const at = css.indexOf(OPENING);
  return at === -1 ? undefined : css.slice(at).trimEnd();
}

/** What is wrong with the rules of the bar, read as text. Nothing wrong gives an empty list. */
function wrongInTheRules(css: string): string[] {
  const rules = rulesOf(css);
  if (rules === undefined) return ['The stylesheet gives no rules for the bar: no comment opens with "/* The bar for phones (F.2)".'];
  const out: string[] = [];
  const wants: [RegExp, string][] = [
    [/^\.ui-action-bar \{/m, 'a rule for .ui-action-bar'],
    [/^ {2}position: sticky;$/m, 'the bar at the bottom of the window while the page is scrolled, and in the page’s flow after the footer when it ends, so that no line of the footer lies under it'],
    [/^ {2}bottom: 0;$/m, 'the bar at the bottom of the window'],
    [/^ {2}display: flex;$/m, 'the kit’s two columns: the call link as wide as its number, the main button taking the rest'],
    [/^ {2}background: var\(--surface-90\);$/m, 'the kit’s see-through fill, in a token'],
    [/^ {2}border-block-start: var\(--border-w\) var\(--border-style\) var\(--line-strong\);$/m, 'the kit’s line above the bar, in tokens'],
    [/^ {2}z-index: 55;$/m, 'the bar under the cookie banner of M.4 (z-index 60)'],
    [/^\.ui-action-bar \.ui-btn-primary \{ flex: 1 1 auto; background: var\(--action\); color: var\(--on-action\); border-color: transparent; \}$/m, 'the main button taking the rest of the width, in its own look'],
    [/@media \(min-width: 60rem\) \{\n {2}\.ui-action-bar \{ display: none; \}\n\}/, 'no bar from a tablet’s width up, as the kit hides its own'],
  ];
  for (const [want, said] of wants) {
    if (!want.test(rules)) out.push(`The rules of the bar do not hold ${said}.`);
  }
  // Tokens only, as everywhere: no colour and no font written out. A comment is not read: "#137" is an issue, not a colour.
  if (/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|font-family:\s*(?!var\()/i.test(rules.replace(/\/\*[\s\S]*?\*\//g, ''))) out.push('The rules of the bar hold a colour or a font written out, and not a token.');
  // A selector the colour checks can read: a tag, a class, an attribute, a state, and a space or ">" (tests/unit/focus-ring-colour.test.ts).
  for (const line of rules.split('\n')) {
    if (/\{\s*$/.test(line) && !line.startsWith('@') && /[()~+#]/.test(line)) out.push(`The selector ${line.trim()} cannot be read by the colour checks: it holds "(", ")", "~", "+" or "#".`);
  }
  return out;
}

type Site = ProjectFile[];

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

const TYPES: [RegExp, string][] = [
  [/\.html$/, 'text/html; charset=utf-8'],
  [/\.css$/, 'text/css'],
  [/\.js$/, 'text/javascript'],
  [/\.webp$/, 'image/webp'],
  [/\.svg$/, 'image/svg+xml'],
];

/** What the browser draws of the bar on a site served from memory, at `width`: once the main button has left the screen, and at the end of the page. With `afterADelay`, every scroll happens 400 ms after it was asked for. */
async function drawn(site: Site, width: number, picture?: string, afterADelay = false): Promise<Record<string, unknown>> {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  try {
    const page = await context.newPage();
    await page.route('http://site.test/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      const name = path === '/' ? 'index.html' : path.slice(1);
      const file = site.find((one) => one.path === `public/${name}`);
      if (!file) return route.fulfill({ status: 404, body: '' });
      const type = TYPES.find(([test]) => test.test(name))?.[1] ?? 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: type, body: typeof file.data === 'string' ? file.data : Buffer.from(file.data as Uint8Array<ArrayBuffer>) });
    });
    await page.goto('http://site.test/');
    // Stands in for a browser that takes its time over a scroll, as the one on CI does (#166's first run): every scroll
    // happens 400 ms after it was asked for.
    if (afterADelay) {
      await page.evaluate(() => {
        const scroll = window.scrollTo.bind(window);
        window.scrollTo = (options?: ScrollToOptions) => setTimeout(() => scroll(options), 400);
      });
    }
    // The bar is shown once the main button has left the screen, and hidden again when the form comes into view. The
    // scroll is instant on purpose: a client page scrolls smoothly (D.1), and an animation is not over when read.
    await page.evaluate(() => {
      const button = document.querySelector('[data-action-watch="button"]');
      if (button) window.scrollTo({ top: Math.ceil(button.getBoundingClientRect().bottom + window.scrollY + 24), behavior: 'instant' });
    });
    await page.locator('.ui-action-bar').waitFor({ state: 'visible', timeout: 5_000 }).catch(() => undefined);
    const read = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('.ui-action-bar');
      const style = bar ? getComputedStyle(bar) : undefined;
      const box = bar?.getBoundingClientRect();
      return {
        shown: bar !== null && !bar.hidden,
        position: style?.position,
        bottom: style?.bottom,
        zIndex: style?.zIndex,
        display: style?.display,
        background: style?.backgroundColor,
        borderWidth: style?.borderTopWidth,
        boxShadow: style?.boxShadow,
        box: box ? { left: box.left, bottom: box.bottom, width: box.width, height: box.height } : undefined,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        linkHeights: bar ? [...bar.querySelectorAll('a')].map((one) => Math.round(one.getBoundingClientRect().height)) : [],
        linkWidths: bar ? [...bar.querySelectorAll('a')].map((one) => Math.round(one.getBoundingClientRect().width)) : [],
      };
    });
    if (picture) {
      mkdirSync(join(process.cwd(), 'artifacts/issue-137'), { recursive: true });
      await page.screenshot({ path: join(process.cwd(), 'artifacts/issue-137', picture) });
    }
    // The end of the page, reached before it is read: where the footer ends and where the bar begins. The position is
    // waited for and never assumed, or the page is read where it was left, and the footer looks covered.
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    const reached = await page
      .waitForFunction(() => window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 1, undefined, { timeout: 5_000 })
      .then(() => true, () => false);
    const atEnd = await page.evaluate(() => {
      const bar = document.querySelector('.ui-action-bar')?.getBoundingClientRect();
      const footer = document.querySelector('footer')?.getBoundingClientRect();
      return { barTop: bar?.top ?? -1, footerBottom: footer?.bottom ?? -1 };
    });
    return { ...read, atEnd: { ...atEnd, reached } };
    return { ...read, atEnd };
  } finally {
    await context.close();
  }
}

/** What is wrong with what the browser draws of the bar at a phone width. Nothing wrong gives an empty list. */
function wrongAtPhone(read: Record<string, unknown>): string[] {
  const out: string[] = [];
  const box = read.box as { left: number; bottom: number; width: number; height: number } | undefined;
  const viewport = read.viewport as { width: number; height: number };
  if (read.shown !== true) out.push('The bar is not shown once the main button has left the screen.');
  if (read.position !== 'sticky') out.push(`The bar is ${read.position}, and it sticks to the bottom of the window: ${IN_THE_FLOW}.`);
  if (read.bottom !== '0px') out.push(`The bar stands at bottom ${read.bottom}, and the kit’s at the bottom of the window.`);
  if (box && (box.left !== 0 || Math.abs(box.width - viewport.width) > 1)) out.push(`The bar is ${box.width}px wide at ${box.left}px, and not the whole width of the window.`);
  if (box && Math.abs(box.bottom - viewport.height) > 1) out.push(`The bar ends at ${box.bottom}px, and not at the bottom of the window (${viewport.height}px).`);
  if (read.zIndex !== '55') out.push(`The bar is at z-index ${read.zIndex}, and not at 55, under the cookie banner of M.4.`);
  if (read.background === 'rgba(0, 0, 0, 0)') out.push('The bar has no fill of its own: the page shows through its links.');
  if (read.borderWidth === '0px') out.push('The bar has no line above it.');
  if (read.boxShadow === 'none') out.push('The bar has no shadow, and the kit’s casts one upwards.');
  const heights = read.linkHeights as number[];
  if (heights.length === 0 || heights.some((height) => height < 44)) out.push(`The links of the bar are ${heights.join('px, ')}px high, and a target is 44px at least.`);
  const end = read.atEnd as { barTop: number; footerBottom: number; reached: boolean } | undefined;
  if (!end?.reached) out.push('The end of the page was not reached, so where the footer ends was not read.');
  else if (end.barTop < end.footerBottom - 1) out.push(`At the end of the page the bar begins at ${end.barTop}px and the footer ends at ${end.footerBottom}px: its last lines lie under the bar.`);
  return out;
}

describe('the action bar has the kit’s own rules, in tokens, in parts.css (#137)', () => {
  it('parts.css and the block of D.3 hold them, and hold the same text', () => {
    expect(wrongInTheRules(PARTS)).toEqual([]);
    const block = blocks(section(readPlan(), /^### D\.3 /)).find((one) => one.lang === 'css');
    if (!block) throw new Error('plan.md gives no stylesheet under D.3.');
    expect(block.body.join('\n').includes(rulesOf(PARTS) ?? 'NO RULES'), 'the block of D.3 does not hold the rules of the bar as parts.css does').toBe(true);
  });

  it('Chromium, 390px: the bar is at the bottom of the window, the call link and the wider button, filled, and after the footer at the end', async () => {
    // A business that gives a phone number: the bar holds the call link and the main button, as the kit's bar does.
    const input = projectInput();
    const site = await generateProject({ ...input, content: { ...input.content, site: { ...input.content.site, phone: '416 555 0134' } } });
    expect(String(site.find((one) => one.path === 'public/index.html')!.data)).toContain('class="ui-action-bar"');
    const read = await drawn(site, 390, 'action-bar-390.png');
    expect(wrongAtPhone(read)).toEqual([]);
    // Two links: the call link as wide as its number, and the main button wider, taking the rest.
    const widths = read.linkWidths as number[];
    expect(widths).toHaveLength(2);
    expect(widths[1]!).toBeGreaterThan(widths[0]!);
  }, 60_000);

  it('Chromium, 390px: with no phone number the main button alone takes the whole width of the bar', async () => {
    const read = await drawn(await generateProject(projectInput()), 390);
    expect(wrongAtPhone(read)).toEqual([]);
    const box = read.box as { width: number };
    const widths = read.linkWidths as number[];
    expect(widths).toHaveLength(1);
    // The bar’s own padding at each side, the theme’s gutter at 390px (1.25rem), is all the button leaves free.
    expect(Math.abs(box.width - widths[0]!)).toBeLessThanOrEqual(48);
  }, 60_000);

  it('Chromium, 1280px: no bar, as the kit hides its own from a tablet’s width up', async () => {
    const read = await drawn(await generateProject(projectInput()), 1280);
    expect(read.display).toBe('none');
  }, 60_000);

  it('and when the browser takes its time over a scroll, as the one on CI does, the end of the page is read once it is reached', async () => {
    // CI's first run of #166 read the page where it was left, one frame after asking for the end of it, and reported the
    // footer as covered. So this is kept: every scroll happens 400 ms late.
    const input = projectInput();
    const site = await generateProject({ ...input, content: { ...input.content, site: { ...input.content.site, phone: '416 555 0134' } } });
    expect(wrongAtPhone(await drawn(site, 390, undefined, true))).toEqual([]);
  }, 60_000);

  it('and with the rules taken out of the stylesheet, as the bar was before #137, each is reported', async () => {
    // The stylesheet of a download is the stylesheets joined as they are (F.5), so the bar's rules are in it as one text.
    const rules = rulesOf(PARTS);
    if (rules === undefined) throw new Error('parts.css gives no rules for the bar.');
    const site = (await generateProject(projectInput())).map((one): ProjectFile =>
      one.path === 'public/styles.css' && typeof one.data === 'string' ? { ...one, data: one.data.replace(rules, '') } : one,
    );
    const stylesheet = String(site.find((one) => one.path === 'public/styles.css')!.data);
    expect(stylesheet.includes('ui-action-bar')).toBe(false);
    const wrong = wrongAtPhone(await drawn(site, 390));
    expect(wrong.some((one) => one.includes(IN_THE_FLOW))).toBe(true);
    expect(wrong.length).toBeGreaterThan(4);
    expect(wrongInTheRules('')).toHaveLength(1);
  }, 60_000);
});
