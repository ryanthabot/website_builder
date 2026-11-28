// The renditions of a download (Task 4.11): each master of a photo, cut to the shapes and widths of Appendix E.1 and
// written as WebP.
//
// The cut is the one the preview showed. A photo in the preview is drawn with `object-fit: cover` and `object-position`,
// so `cssCrop` is that arithmetic, as a pure function: the rectangle of the master that stays in frame. `crop` then draws
// that rectangle on a canvas and writes the canvas as WebP, in the owner's browser: what leaves is pixels alone, and no
// metadata of the master (where a camera was, when, who) travels with it.
import { PHOTO_SHAPES, type PhotoShape } from '../../site/contract/section';

/** A rectangle of the master, in its own pixels. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the visitor dragged the photo to: percentages from the left and from the top, as `object-position` takes them. */
export type Focus = { x: number; y: number };

/** Where the photo sits when the visitor dragged nothing: the middle, as a browser draws it. */
export const CENTRE: Focus = { x: 50, y: 50 };

const between = (value: number, low: number, high: number): number => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : (low + high) / 2);

/**
 * The rectangle of a photo of `sourceWidth` by `sourceHeight` that a box of `boxWidth` by `boxHeight` shows under
 * `object-fit: cover` and `object-position: <x>% <y>%. `cover` draws the photo at the least size that hides the box, so
 * one axis has room to spare; the percentages say how that room is shared on each side of the box. The answer is in the
 * pixels of the master, whole, and never outside it.
 */
export function cssCrop(sourceWidth: number, sourceHeight: number, boxWidth: number, boxHeight: number, focus: Focus): Crop {
  if (!(sourceWidth > 0 && sourceHeight > 0 && boxWidth > 0 && boxHeight > 0)) throw new Error('A photo and its box need a width and a height above zero.');
  const scale = Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight);
  // What the box shows, in pixels of the master.
  const shown = { width: boxWidth / scale, height: boxHeight / scale };
  const x = Math.round((sourceWidth - shown.width) * between(focus.x, 0, 100) / 100);
  const y = Math.round((sourceHeight - shown.height) * between(focus.y, 0, 100) / 100);
  // Whole pixels, and never a pixel past the edge once they are rounded.
  const right = Math.min(sourceWidth, x + Math.round(shown.width));
  const bottom = Math.min(sourceHeight, y + Math.round(shown.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** The box a shape makes at a width: the width, and the height of the shape's own proportions. */
export const boxOf = (shape: PhotoShape, width: number): { width: number; height: number } => ({ width, height: Math.round((width * shape.height) / shape.width) });

/**
 * Cuts a master to a shape of E.1, at one of the widths that shape is written at, and writes it as WebP. Needs a
 * browser: the photo is decoded, drawn on a canvas, and the canvas is written. Nothing is read from the master but its
 * pixels, so nothing the master carries besides them is in the answer.
 */
export async function crop(bytes: Uint8Array, shape: PhotoShape | string, focus: Focus | undefined, width: number): Promise<Uint8Array> {
  const one = typeof shape === 'string' ? PHOTO_SHAPES[shape] : shape;
  if (!one) throw new Error(`"${String(shape)}" is not a shape a photo of this library has.`);
  if (!one.srcset.includes(width)) throw new Error(`A photo of the shape ${one.id} is not written at ${width}.`);
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
  try {
    const box = boxOf(one, width);
    const kept = cssCrop(bitmap.width, bitmap.height, box.width, box.height, focus ?? CENTRE);
    const canvas = document.createElement('canvas');
    canvas.width = box.width;
    canvas.height = box.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw a photo.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, kept.x, kept.y, kept.width, kept.height, 0, 0, box.width, box.height);
    const written = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    // A browser that cannot write WebP writes something else and says so in the type: it is refused, never shipped under a wrong name.
    if (!written || written.type !== 'image/webp') throw new Error('This browser cannot write a photo as WebP.');
    return new Uint8Array(await written.arrayBuffer());
  } finally {
    bitmap.close();
  }
}
