import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STARTERS, type Starter } from '../../src/site/starters';

/**
 * Issue #350. The picture on the card of a starting design shows the design's photographs. That a card has its
 * picture, with its size, is read from the markup (tests/unit/starter-picker.test.tsx); that the picture shows a
 * photograph is read here, in Chromium, from its pixels: the picture is decoded and its distinct colours are counted,
 * at four bits a channel. A flat tint with words on it has few; a photograph has many.
 *
 * One floor for the twenty cannot tell one from the other. Read on this branch, the photographer's card (a dark
 * photograph behind a dark card) holds 245 colours, and the event planner's, which shows none in its top, 528. So the
 * reading is a rise: the picture of each design whose hero shows a sample photograph holds at least a tenth more
 * distinct colours than the picture of the same design drawn with no photograph, as `main` had it (`ON_MAIN`, read on
 * 61c66e7). Measured on this branch, the thirteen rise 1.18 to 4.77 times (the Plumber's, `home-services/1`, 3.17: it
 * joined them with issue #352); the seven that show none in their hero, 0.95 to 1.42.
 *
 * Each reading is given a known-bad: main's own counts, put back in memory, which the rise must report; and a card
 * of one flat colour, which the counting must read as one colour.
 */

const PICTURES = join(process.cwd(), 'src', 'builder', 'starters', 'pictures');

/**
 * The distinct colours of each card's picture on `main` (61c66e7), where no starting design carried a photograph,
 * at four bits a channel. A design that gains its photograph later is read against its own line here.
 */
const ON_MAIN: Record<string, number> = {
  'auto/1': 313, 'auto/2': 286,
  'beauty/1': 258, 'beauty/2': 291,
  'creative-events/1': 207, 'creative-events/2': 372,
  'food/1': 269, 'food/2': 137,
  'health/1': 255, 'health/2': 393,
  'home-services/1': 272, 'home-services/2': 223,
  'pets/1': 266, 'pets/2': 223,
  'professional/1': 260, 'professional/2': 150,
  'retail/1': 343, 'retail/2': 309,
  'teaching/1': 223, 'teaching/2': 318,
};

/** The least a picture must rise over its picture with no photograph. */
const RISE = 1.1;

/** The picture of a design, as the picker shows it. */
const pictureOf = (starter: Starter): Buffer => readFileSync(join(PICTURES, `${starter.id.replace('/', '-')}.webp`));

/** Whether the hero of a design shows a sample photograph: read from its examples, where a photo slot holds a `SampleRef`. */
function heroShows(starter: Starter): boolean {
  const hero = starter.design.sections.find((section) => section.type === 'hero')!;
  const wording = starter.examples.sections[hero.id] as Record<string, unknown> | undefined;
  const shows = (value: unknown): boolean => Array.isArray(value) ? value.some(shows) : typeof value === 'object' && value !== null && (typeof (value as { sample?: unknown }).sample === 'string' || Object.values(value).some(shows));
  return shows(wording?.photo);
}

/**
 * Where a card's picture does not show the photograph its hero holds: for each design whose hero shows one, a picture
 * with fewer distinct colours than a `RISE` over its picture with no photograph. A design whose picture was never read
 * on `main` is said so. Nothing wrong gives an empty list.
 */
function faultsIn(starters: Starter[], colours: Readonly<Record<string, number>>): string[] {
  const out: string[] = [];
  for (const starter of starters) {
    if (!heroShows(starter)) continue;
    const before = ON_MAIN[starter.id];
    const now = colours[starter.id];
    if (before === undefined) out.push(`${starter.id}: its picture with no photograph was never read on main`);
    else if (now === undefined) out.push(`${starter.id}: its picture was not read`);
    else if (now < before * RISE) out.push(`${starter.id}: its card holds ${now} distinct colours, under ${Math.ceil(before * RISE)}, a tenth more than the ${before} of its picture with no photograph`);
  }
  return out;
}

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

/** The distinct colours of a picture, read in Chromium at four bits a channel. */
async function colours(bytes: Buffer): Promise<number> {
  return page.evaluate(async (b64: string) => {
    const img = new Image();
    img.src = `data:image/webp;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const seen = new Set<number>();
    for (let at = 0; at < data.length; at += 4) seen.add(((data[at]! >> 4) << 8) | ((data[at + 1]! >> 4) << 4) | (data[at + 2]! >> 4));
    return seen.size;
  }, bytes.toString('base64'));
}

describe('the picture of a card shows the photographs of its design (issue #350)', () => {
  it('holds, for each design whose hero shows a sample photograph, well more distinct colours than its picture with no photograph', async () => {
    const read: Record<string, number> = {};
    for (const starter of STARTERS) read[starter.id] = await colours(pictureOf(starter));
    // Thirteen designs show a photograph in their hero (the Plumber since issue #352); the reading is made of each.
    expect(STARTERS.filter(heroShows).map((starter) => starter.id).sort()).toEqual(['auto/1', 'auto/2', 'beauty/1', 'creative-events/1', 'food/2', 'health/1', 'home-services/1', 'home-services/2', 'pets/2', 'professional/1', 'professional/2', 'retail/2', 'teaching/2']);
    expect(faultsIn(STARTERS, read)).toEqual([]);
    for (const starter of STARTERS.filter(heroShows)) console.log(`${starter.id}: ${read[starter.id]} distinct colours, ${ON_MAIN[starter.id]} with no photograph, rise ${(read[starter.id]! / ON_MAIN[starter.id]!).toFixed(2)}`);
    // Known-bad for the rise: main's own counts, put back in memory as the pictures, are reported for the thirteen, the Plumber first.
    const reported = faultsIn(STARTERS, ON_MAIN);
    expect(reported).toHaveLength(13);
    expect(reported[0]).toBe('home-services/1: its card holds 272 distinct colours, under 300, a tenth more than the 272 of its picture with no photograph');
    expect(reported[1]).toBe('home-services/2: its card holds 223 distinct colours, under 246, a tenth more than the 223 of its picture with no photograph');
  }, 60_000);

  it('counts what is in a picture: one colour for a card of one colour, and more for a photograph of the set', async () => {
    // Known-bad for the counting: a card of one flat colour is read as one colour, not as a photograph.
    const flat = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 550;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#c7ccce';
      g.fillRect(0, 0, 640, 550);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((one) => done(one!), 'image/webp', 0.78));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    });
    expect(await colours(Buffer.from(flat, 'base64'))).toBeLessThan(8);
    // A photograph of the set, on its own, holds more colours than any card of `main` did.
    const photograph = readFileSync(join(process.cwd(), 'src', 'site', 'starters', 'samples', 'home-services-1.webp'));
    expect(await colours(photograph)).toBeGreaterThan(Math.max(...Object.values(ON_MAIN)));
  }, 60_000);
});
