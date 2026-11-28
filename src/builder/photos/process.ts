/**
 * What the browser does with a photo the visitor adds (Task 3.5). All of it runs in the visitor's browser: a photo
 * is sent only when the visitor saves or sends the design. It is read the right way up, shrunk so that its longest
 * side is at most 1600px, and written as WebP at 0.82; while the file is over 400 KB the quality drops in steps to
 * 0.6. Where the browser cannot write WebP it is written as JPEG. A thumbnail whose longest side is 320px is made the
 * same way.
 *
 * The reading and the writing stand behind `Encoder`, so every step can be run without a browser.
 */

/** The most a photo's longest side is kept at, and the most a thumbnail's. */
export const LONGEST_SIDE = 1600;
export const THUMB_SIDE = 320;
/** Below this on its shorter side a photo is small: that is said, and it is not refused. */
export const SMALLEST_SIDE = 320;
/** The most that is taken before shrinking, and the most that is written. */
export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_BYTES = 400 * 1024;
/** The quality a photo is written at, and the steps it drops through while the file is over `MAX_BYTES`. The last is never gone below. */
export const QUALITIES: readonly number[] = [0.82, 0.74, 0.66, 0.6];
/** The most a thumbnail may hold, as the server refuses one above it with 413 `too-large` (PR #218: 300 KB). */
export const THUMB_MAX_BYTES = 300 * 1024;
export const WEBP = 'image/webp';
export const JPEG = 'image/jpeg';

export interface PreparedPhoto {
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  bytes: number;
}

/** A photo that cannot be added. `message` is one of `PHOTO_MESSAGES`, for the visitor. */
export class PhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoError';
  }
}

/** The plan's five messages, each one sentence a visitor understands. */
export const PHOTO_MESSAGES = {
  notPhoto: 'That file is not a photo. Please choose a JPG, PNG or WebP.',
  cannotRead: "This photo's format can't be read here. Please export it as JPG and try again.",
  tooLarge: 'Please choose a photo under 12 MB.',
  small: 'This photo is small. It may look blurry on a wide screen.',
  tooMany: 'That is the most photos one website can hold. Remove one to add another.',
} as const;

/** The size a photo of `width` by `height` is kept at when its longest side may be at most `max`. A photo that fits is left alone: nothing is enlarged. */
export function targetSize(width: number, height: number, max: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  if (Math.max(width, height) <= max) return { width, height };
  const scale = max / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const ascii = (head: Uint8Array, at: number, length: number): string => String.fromCharCode(...head.subarray(at, at + length));
const starts = (head: Uint8Array, ...bytes: number[]): boolean => bytes.every((byte, at) => head[at] === byte);

/**
 * Whether a file is a photo at all, by what the browser says of it and, when it says nothing, by its first bytes:
 * a JPEG, a PNG, a WebP, a GIF, a BMP, or a HEIF file (HEIC, AVIF). Whether the browser can read it is another
 * question, which `preparePhoto` asks next: a photo this answers yes of and the browser cannot read is one whose
 * format "can't be read here".
 */
export function looksLikePhoto(type: string, head: Uint8Array): boolean {
  if (type.toLowerCase().startsWith('image/')) return true;
  return (
    starts(head, 0xff, 0xd8, 0xff) ||
    starts(head, 0x89, 0x50, 0x4e, 0x47) ||
    starts(head, 0x42, 0x4d) ||
    ascii(head, 0, 4) === 'GIF8' ||
    (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') ||
    ascii(head, 4, 4) === 'ftyp'
  );
}

/** A photo is small when its shorter side is under `SMALLEST_SIDE`. */
export function isSmallPhoto(size: { width: number; height: number }): boolean {
  return Math.min(size.width, size.height) < SMALLEST_SIDE;
}

/** How a browser reads a file as a photo and writes it again. `encode` answers a file of the type asked for, or nothing when the browser cannot write that type. */
export interface Encoder {
  decode(file: Blob, options?: ImageBitmapOptions): Promise<ImageBitmap>;
  /** The type this browser writes a photo as. */
  format(): Promise<string>;
  encode(source: ImageBitmap, width: number, height: number, type: string, quality: number): Promise<Blob | null>;
}

function canvasOf(source: CanvasImageSource, width: number, height: number, fill: string | undefined): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new PhotoError(PHOTO_MESSAGES.cannotRead);
  // JPEG has no transparency: what is transparent in the photo would come out black, so the canvas is white first.
  if (fill) {
    g.fillStyle = fill;
    g.fillRect(0, 0, width, height);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, width, height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

let written: string | undefined;

/** Whether this browser writes WebP: asked once, with a canvas of one pixel. A browser that cannot answers a PNG. */
function writesWebP(): boolean {
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    return probe.toDataURL(WEBP).startsWith('data:image/webp');
  } catch {
    return false;
  }
}

export const browserEncoder: Encoder = {
  decode: (file, options) => createImageBitmap(file, options),
  async format() {
    return (written ??= writesWebP() ? WEBP : JPEG);
  },
  async encode(source, width, height, type, quality) {
    const blob = await toBlob(canvasOf(source, width, height, type === JPEG ? '#ffffff' : undefined), type, quality);
    // A browser that cannot write a type answers a file of another type, or nothing.
    return blob && blob.type === type ? blob : null;
  },
};

/**
 * The thumbnail of a photo, its longest side at `THUMB_SIDE`, written as the photo is (Task 3.5: "made the same way"):
 * while the file is over `THUMB_MAX_BYTES` it is written again at a lower quality, through the steps of `QUALITIES`,
 * and the last is kept when none fits. Where the server then refuses it, the page says the photo is too large.
 */
async function thumbOf(source: ImageBitmap, width: number, height: number, type: string, encoder: Encoder): Promise<Blob> {
  const size = targetSize(width, height, THUMB_SIDE);
  for (const quality of QUALITIES) {
    const thumb = await encoder.encode(source, size.width, size.height, type, quality);
    if (!thumb) throw new PhotoError(PHOTO_MESSAGES.cannotRead);
    // The last quality is never gone below: what it writes is kept, over the most or not.
    if (thumb.size <= THUMB_MAX_BYTES || quality === QUALITIES.at(-1)) return thumb;
  }
  // Not reached while `QUALITIES` holds a quality.
  throw new PhotoError(PHOTO_MESSAGES.cannotRead);
}

/**
 * Prepares a file the visitor chose: read, shrunk and written, with a thumbnail. Refuses, with one of the plan's
 * messages, a file that is not a photo and one over 12 MB, before anything is read; and one the browser cannot read.
 */
export async function preparePhoto(file: Blob, encoder: Encoder = browserEncoder): Promise<PreparedPhoto> {
  if (!looksLikePhoto(file.type, new Uint8Array(await file.slice(0, 12).arrayBuffer()))) throw new PhotoError(PHOTO_MESSAGES.notPhoto);
  if (file.size > MAX_FILE_BYTES) throw new PhotoError(PHOTO_MESSAGES.tooLarge);
  let source: ImageBitmap;
  try {
    source = await encoder.decode(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError(PHOTO_MESSAGES.cannotRead);
  }
  try {
    const { width, height } = targetSize(source.width, source.height, LONGEST_SIDE);
    if (width < 1 || height < 1) throw new PhotoError(PHOTO_MESSAGES.cannotRead);
    const type = await encoder.format();
    let blob: Blob | null = null;
    for (const quality of QUALITIES) {
      blob = await encoder.encode(source, width, height, type, quality);
      if (blob && blob.size <= MAX_BYTES) break;
    }
    if (!blob) throw new PhotoError(PHOTO_MESSAGES.cannotRead);
    return { blob, thumb: await thumbOf(source, width, height, type, encoder), width, height, bytes: blob.size };
  } finally {
    source.close();
  }
}

/**
 * What the browser keeps of a master it already wrote, as a draft kept it: the master as it is, never written again,
 * with a thumbnail and its size. Read with no option: the master is the right way up already.
 */
export async function photoOf(master: Blob, encoder: Encoder = browserEncoder): Promise<PreparedPhoto> {
  let source: ImageBitmap;
  try {
    source = await encoder.decode(master);
  } catch {
    throw new PhotoError(PHOTO_MESSAGES.cannotRead);
  }
  try {
    return { blob: master, thumb: await thumbOf(source, source.width, source.height, await encoder.format(), encoder), width: source.width, height: source.height, bytes: master.size };
  } finally {
    source.close();
  }
}
