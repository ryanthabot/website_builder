import { iconSymbols } from '../../src/site/icons';
import { LAYOUTS } from '../../src/site/contract/catalog';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';
import { buildPreviewStyles, rolesAsStyle } from '../../src/site/generator/styles';
import { renderBody } from '../../src/site/generator/render';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { SECTION_NAMES } from '../../src/site/contract/section';
import { getTheme, THEMES } from '../../src/site/themes';

export { type ProjectFile } from '../../src/site/generator/project';

export const WIDTHS = [320, 340, 360, 375, 390, 414, 480, 600, 768, 1024, 1280, 1440, 1920];
export { LAYOUTS, THEMES, SECTION_NAMES, type FixtureSize };

/**
 * The phone of the wording a sheet shows (issue #265): a number, so that what stands as a link on a real page is a link
 * on the sheet, as the call button of footer-7 and of footer-10. 555 0100 to 555 0199 are reserved for fiction, so no
 * business is called by it. The fixture of the sweep keeps "Test phone 0", which a test of main holds it to.
 */
export const SHEET_PHONE = '+1 416 555 0134';

/** A stand-in photo the browser can draw, so a sweep needs no photo file. */
const STAND_IN = (width: number): string =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8a99"/></svg>`);

export function layoutDocument(layout: string, themeId: string, size: FixtureSize): string {
  const mod = LAYOUTS.get(layout)!;
  const theme = getTheme(themeId)!;
  const design = {
    v: 1 as const,
    theme: themeId,
    colours: { preset: theme.colours.preset } as const,
    sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }],
  };
  const body = renderBody({
    design,
    content: buildFixtureContent(design, size),
    mode: 'preview',
    ctx: { mode: 'preview', href: (target: string) => target, photoSrc: (_id, shape, width) => STAND_IN(width), placeholderSrc: (shape, width) => STAND_IN(width) },
  });
  const icons = [...new Set([...body.matchAll(/<use href="#i-([a-z0-9-]+)"/g)].map((m) => m[1]!))];
  const roles = rolesAsStyle(resolveColourSet(design.colours, theme.base).roles);
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="${themeId}" style="${roles}">`,
    '<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${layout} on ${themeId}</title><style>${buildPreviewStyles().join('\n')}</style></head>`,
    `<body><svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${iconSymbols(icons)}</svg>`,
    body,
    '</body></html>',
  ].join('\n');
}

/** One page that stacks every layout of a section type, with its name above it. */
export function sheetDocument(themeId: string, type: string): string {
  const layouts = [...LAYOUTS.keys()].filter((key) => key.startsWith(`${type}-`));
  const blocks = layouts.map((key) => {
    const page = layoutDocument(key, themeId, 'default').replace(/"/g, '&quot;');
    return `<section style="padding:24px 0"><h2 style="font:600 18px system-ui;padding:0 16px 8px">${key}: ${LAYOUTS.get(key)!.meta.name}</h2><iframe title="${key}" srcdoc="${page}" style="width:100%;height:1400px;border:1px solid #ccc"></iframe></section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${themeId} ${type}</title></head><body style="margin:0;background:#fff">${blocks.join('\n')}</body></html>`;
}

/**
 * What is wrong with a sheet as its page shows it, one line per fault. Runs in the sheet page, which holds each of its
 * layouts in a frame of its own origin. Empty when every layout is whole, and drawn after the sheet waited for the
 * fonts and for every image (issue #265).
 */
export function sheetFaults(): string[] {
  const faults: string[] = [];
  const frames = [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')];
  if (frames.length === 0) return ['the sheet holds no layout'];
  for (const frame of frames) {
    const key = frame.title;
    const doc = frame.contentDocument;
    if (!doc) {
      faults.push(`${key}: its frame holds no document`);
      continue;
    }
    if (!frame.hasAttribute('data-ready')) faults.push(`${key}: the sheet did not wait for its fonts and its images`);
    if (doc.fonts.status !== 'loaded') faults.push(`${key}: its fonts are ${doc.fonts.status}`);
    for (const img of doc.images) {
      if (!img.complete || img.naturalWidth === 0) faults.push(`${key}: an image is not drawn: ${img.getAttribute('src')}`);
    }
    const content = Math.ceil(Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight));
    if (frame.clientHeight < content) faults.push(`${key}: the frame is ${frame.clientHeight}px tall and the layout ${content}px, so its bottom is cut off`);
  }
  return faults;
}

/** What `bareWords` is given: the example links of a menu, the digits of the phone, the words of a header's button, and the layouts whose call button needs that phone. */
export interface SheetWords {
  links: string[];
  phone: string;
  button: string;
  call: string[];
}

/**
 * What stands as bare words on a sheet where a link stands on a real page (issue #265): one line per fault, empty when
 * all is right. Runs in the sheet page. A header's menu lists the example links of `links`, in page order; a button is
 * a `<button>` or a link with its `href`; the phone is a link that dials it; and each layout of `call` holds one.
 */
export function bareWords(given: SheetWords): string[] {
  const faults: string[] = [];
  const digits = (text: string): string => text.replace(/\D/g, '');
  for (const frame of [...document.querySelectorAll<HTMLIFrameElement>('iframe[title]')]) {
    const key = frame.title;
    const doc = frame.contentDocument;
    if (!doc) continue;
    for (const el of doc.querySelectorAll('.ui-btn')) {
      if (el.tagName !== 'BUTTON' && !(el.tagName === 'A' && el.getAttribute('href'))) faults.push(`${key}: a button is neither a button nor a link`);
    }
    if (!doc.querySelector('.ui-btn') && (doc.body.textContent ?? '').includes(given.button)) faults.push(`${key}: the words of its button stand as bare words`);
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      if (digits(text).includes(given.phone) && !(node.parentElement?.closest('a[href^="tel:"]'))) faults.push(`${key}: its phone number stands as bare words`);
    }
    if (key.startsWith('header-')) {
      const nav = doc.querySelector('nav[aria-label="Primary"]');
      if (nav) {
        const labels = [...new Set([...nav.querySelectorAll('a')].map((a) => (a.textContent ?? '').trim()))];
        if (labels.join('|') !== given.links.join('|')) faults.push(`${key}: its menu lists ${labels.length} links (${labels.join(', ')}), and not the ${given.links.length} example links`);
      }
    }
    if (given.call.includes(key) && !doc.querySelector('a[href^="tel:"]')) faults.push(`${key}: its call button is not a link, so its phone is not a number`);
  }
  return faults;
}

/** How far the page scrolls sideways, and what sticks out. Runs in the page. */
export function measure(): { overflow: number; offenders: string[] } {
  const width = document.documentElement.clientWidth;
  const clipped = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };
  const offenders: string[] = [];
  for (const el of document.querySelectorAll('body *')) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.right > width + 0.5 && !clipped(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
  }
  return { overflow: document.documentElement.scrollWidth - width, offenders: [...new Set(offenders)].slice(0, 5) };
}
