// The picture of a link preview (Task 4.11): the 1200 by 630 picture a chat or a social network shows beside a link to
// the site. The generator ships it as `public/og.jpg` and names it in the head of the home page (F.4).
//
// It is drawn in the owner's browser, on a canvas, from the business name, its tagline and the colours of the design
// alone. The name is drawn as text, so nothing a client typed can become anything else. The colours are the roles of the
// colour set and the font is the one the page itself is drawn in: no colour and no font is written here.
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** The most characters of the name or of the tagline that are drawn. A longer one is cut, with an ellipsis. */
const MOST = 120;

const cut = (text: string): string => {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > MOST ? `${one.slice(0, MOST - 1).trimEnd()}…` : one;
};

/** Breaks a text into lines that each fit a width. A word too long for a line of its own is broken by characters. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word;
    while (rest) {
      const line = lines.at(-1) ?? '';
      const joined = line ? `${line} ${rest}` : rest;
      if (context.measureText(joined).width <= width) {
        lines[lines.length ? lines.length - 1 : 0] = joined;
        rest = '';
      } else if (line) {
        // The line is full: what is left of the word starts the next one.
        lines.push('');
      } else {
        let at = rest.length;
        while (at > 1 && context.measureText(rest.slice(0, at)).width > width) at--;
        lines.push(rest.slice(0, at));
        rest = rest.slice(at);
      }
    }
  }
  return lines;
}

/**
 * Draws the picture: a band of the action colour along the left edge, the name as large as two lines allow, and the
 * tagline under it in two lines at most. It answers the bytes of a JPEG, 1200 by 630.
 */
export async function ogImage(businessName: string, tagline: string, roles: Record<string, string>): Promise<Uint8Array> {
  const background = roles.bg;
  const ink = roles.ink;
  const body = roles.body;
  const action = roles.action;
  if (!background || !ink || !body || !action) throw new Error('The colours of this design are not all here, so its picture cannot be drawn.');
  const canvas = document.createElement('canvas');
  canvas.width = OG_WIDTH;
  canvas.height = OG_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the picture of a link preview.');
  context.fillStyle = background;
  context.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
  context.fillStyle = action;
  context.fillRect(0, 0, 24, OG_HEIGHT);

  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const left = 104;
  const width = OG_WIDTH - left - 72;
  // The name, as large as it can be in two lines.
  let size = 112;
  let names: string[] = [];
  for (; size > 40; size -= 4) {
    context.font = `700 ${size}px ${family}`;
    names = wrap(context, cut(businessName), width);
    if (names.length <= 2) break;
  }
  context.font = `700 ${size}px ${family}`;
  const leading = Math.round(size * 1.12);
  const tag = cut(tagline);
  context.font = `400 40px ${family}`;
  const lines = tag ? wrap(context, tag, width).slice(0, 2) : [];
  // The whole block stands in the middle of the height.
  let top = Math.round((OG_HEIGHT - (names.length * leading + (lines.length ? 28 + lines.length * 54 : 0))) / 2);
  context.textBaseline = 'top';
  context.fillStyle = ink;
  context.font = `700 ${size}px ${family}`;
  for (const one of names) {
    context.fillText(one, left, top, width);
    top += leading;
  }
  context.fillStyle = body;
  context.font = `400 40px ${family}`;
  top += 28;
  for (const one of lines) {
    context.fillText(one, left, top, width);
    top += 54;
  }
  const written = await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9));
  // A browser that cannot write JPEG writes something else and says so in the type: it is refused, never shipped under a wrong name.
  if (!written || written.type !== 'image/jpeg') throw new Error('This browser cannot write the picture of a link preview.');
  return new Uint8Array(await written.arrayBuffer());
}
